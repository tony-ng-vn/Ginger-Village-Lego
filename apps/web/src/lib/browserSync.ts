import { RoomUpdates } from './roomUpdates';
import { handLink } from './handLink';
import type { BuilderCursorState, BuilderSlot, HandSignal, WsClientMessage, WsServerMessage } from '@gingerbread/domain';

type Cursor = Extract<WsClientMessage, { type: 'cursor_move' }>;
type Gesture = Extract<WsServerMessage, { type: 'spot_ping' | 'emote' }>;

// Reserve the nil UUID for a paused seat. Unlike a browser session it can never
// receive an offer, and existing room servers can relay it without a migration.
const pausedSession = '00000000-0000-0000-0000-000000000000';

// Hosts without a socket binding still use the same server-authoritative command stream.
export function browserSync(
  pairKey: string, slot: BuilderSlot, initialSeq: number, receive: (message: WsServerMessage) => void,
  onReconnecting?: (waiting: boolean) => void,
) {
  const updates = new RoomUpdates();
  let after = initialSeq;
  let version: string | undefined;
  let lastPresence = '';
  const recentGestures = new Set<string>();
  let cursor: Cursor | null = null;
  let lift: { pose: Cursor; at: number; revision: number } | undefined;
  let gesture: Gesture | null = null;
  // A connection update can overwrite a ping before the other phone reads it.
  // Keep its original id across nearby writes so the receiver still plays it once.
  let lastPing: Extract<Gesture, { type: 'spot_ping' }> | null = null;
  let revision = 0;
  let sent = -1;
  let nextHeartbeat = 0;
  let stopped = false;
  let suspended = document.hidden;
  let peerAway = false;
  let timer: ReturnType<typeof setTimeout>;
  let active: AbortController | null = null;
  let reading = false;
  let failures = 0;
  let reconnecting = false;
  let due = Infinity;
  let paired = false;
  let lastPoll = 0;
  let fastChecksUntil = 0;
  let peerSession: string | undefined;
  let partner: BuilderCursorState | null = null;
  let placing: {
    target: string;
    checking?: AbortController;
    saved?: boolean;
    released?: ReturnType<typeof setTimeout>;
  } | undefined;
  let release: ReturnType<typeof setTimeout> | undefined;
  let refreshPending = false;

  function reportConnection(waiting: boolean) {
    if (stopped || waiting === reconnecting) return;
    reconnecting = waiting;
    onReconnecting?.(waiting);
  }

  function offline() {
    reportConnection(true);
    active?.abort('offline');
  }

  function refresh(hint: 'refresh' | 'placing' = 'refresh') {
    if (stopped || suspended) return;
    if (hint === 'placing') {
      if (!partner?.targetId || !partner.carry || !link?.connected) return;
      // Give the write a short head start while its receipt travels back.
      placing = { target: partner.targetId };
      if (!failures) schedule(Math.max(12, lastPoll + 65 - Date.now()));
      return;
    }
    refreshPending = true;
    if (!failures) schedule(Math.max(0, lastPoll + 65 - Date.now()));
  }

  function deliverGesture(message: Gesture) {
    const id = message.type === 'emote' ? `emote/${message.emoteId}` : `ping/${message.pingId}`;
    if (recentGestures.has(id)) return;
    recentGestures.add(id);
    // A delayed room reply can echo an emote after several newer ones have arrived.
    if (recentGestures.size > 256) {
      const oldest = recentGestures.values().next().value;
      if (oldest !== undefined) recentGestures.delete(oldest);
    }
    receive(message);
  }

  const other = slot === 'A' ? 'B' : 'A';
  function cancelRelease() {
    clearTimeout(release);
    release = undefined;
  }

  function finishRelease() {
    cancelRelease();
    receive({ type: 'presence_update', onlineSlots: ['A', 'B'], cursors: {} });
  }

  const link = handLink(pairKey, slot, () => {
    lastPresence = '';
    revision++;
    schedule(0);
  }, (hand, away = false) => {
    if (stopped) return;
    peerAway = away;
    paired = !away;
    const previous = partner;
    partner = hand;
    const press = placing;
    placing = undefined;
    cancelRelease();
    if (away) {
      receive({ type: 'presence_update', onlineSlots: [slot], cursors: {} });
      return;
    }
    if (previous && !hand && !press?.saved) {
      // Keep the pose across the read. A release can also be a cancellation.
      if (previous.targetId && previous.carry) {
        release = setTimeout(() => {
          if (reading && active && press?.checking === active) {
            active.abort('superseded');
            refresh();
          }
          finishRelease();
        }, 550);
      }
      if (active && press?.checking === active) {
        press.released = release;
      } else {
        if (reading) active?.abort('superseded');
        refresh();
      }
      if (release !== undefined) return;
    }
    receive({ type: 'presence_update', onlineSlots: ['A', 'B'], cursors: hand ? { [other]: hand } : {} });
  }, refresh, (emoteId, emote) => {
    if (stopped || suspended) return;
    deliverGesture({ type: 'emote', emoteId, emote, actorSlot: other, createdAt: new Date().toISOString() });
  });

  function schedule(delay: number) {
    // A stream of pointer moves can bring the next send forward, never postpone it.
    const next = Date.now() + delay;
    if (stopped || active || suspended || next >= due) return;
    clearTimeout(timer);
    due = next;
    timer = setTimeout(poll, delay);
  }

  function checkRoom(body: object, options: RequestInit) {
    return fetch('/api/plots/' + encodeURIComponent(pairKey) + '/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      ...options,
    });
  }

  async function poll() {
    due = Infinity;
    lastPoll = Date.now();
    refreshPending = false;
    const controller = new AbortController();
    active = controller;
    const timeout = setTimeout(() => controller.abort(), 6000);
    // A fast tap can start and end behind a single write. Keep one recent lift
    // ahead of the release, but never play old gestures after a network stall.
    const pending = !cursor?.grid && lift && lastPoll - lift.at < 250 ? lift : undefined;
    lift = undefined;
    const sending = pending?.revision ?? revision;
    const sentGesture = gesture;
    if (lastPing && Date.now() - Date.parse(lastPing.createdAt) > 3000) lastPing = null;
    const releasing = release;
    const press = placing;
    if (press) press.checking = controller;
    const heartbeat = sending !== sent || Date.now() >= nextHeartbeat;
    reading = !heartbeat;
    try {
      const result = await checkRoom({
        slot, after, version, changes: updates.ready || undefined, revision: updates.revision,
        heartbeat,
        ...(link?.connected && peerSession ? { direct: peerSession } : { session: link?.signal.id }),
        hand: heartbeat ? { cursor: pending?.pose ?? cursor, gesture: sentGesture ?? lastPing, signal: link?.signal } : undefined,
      }, { signal: controller.signal });
      if (!result.ok) throw new Error('Room unavailable');
      const data: { version: string; signal?: HandSignal; messages: WsServerMessage[] } = await result.json();
      if (stopped || suspended || controller.signal.aborted) return;
      if (heartbeat) {
        sent = sending;
        nextHeartbeat = Date.now() + 6000;
        if (sentGesture) link?.notify();
        if (gesture === sentGesture) gesture = null;
      }
      const parked = data.signal?.id === pausedSession;
      if (link && !parked && data.signal && data.signal.id !== peerSession) {
        // Keep the first few moves responsive while the phones exchange offers.
        peerSession = data.signal.id;
        fastChecksUntil = Date.now() + 2200;
      }
      if (!parked) link?.discover(data.signal);
      for (const raw of data.messages) {
        let message = updates.read(raw);
        if (!message) {
          version = undefined;
          refreshPending = true;
          return;
        }
        if ((message.type === 'snapshot' || message.type === 'presence_update') &&
          (link?.connected ? peerAway : parked)) {
          message = { ...message, onlineSlots: [slot] };
        }
        if (message.type === 'snapshot' || message.type === 'event_applied') {
          after = message.plot.latestSeq;
          if (press) press.saved = message.plot.placedBricks.some(
            b => b.placedBy === other && b.targetId === press.target);
        } else if (message.type === 'presence_update') {
          // Room reads can arrive long after the direct channel has moved on.
          if (link?.connected) continue;
          cancelRelease();
          partner = null;
          placing = undefined;
          const key = JSON.stringify(message);
          if (key === lastPresence) continue;
          lastPresence = key;
          paired = message.onlineSlots.length > 1;
          if (message.cursors[other]?.grid) fastChecksUntil = Math.max(fastChecksUntil, Date.now() + 900);
        } else if (message.type === 'emote' || message.type === 'spot_ping') {
          deliverGesture(message);
          continue;
        }
        receive(message);
      }
      if (releasing !== undefined && release === releasing) finishRelease();
      version = data.version;
      failures = 0;
      reportConnection(false);
    } catch {
      if (stopped || ['superseded', 'pause', 'offline'].includes(controller.signal.reason)) return;
      // The room may be unreachable while the two hands still have a direct link.
      failures++;
      if (failures >= 2 || controller.signal.aborted) reportConnection(true);
    } finally {
      clearTimeout(timeout);
      active = null;
      reading = false;
      if (press?.released !== undefined) {
        if (!press.saved) refreshPending = true;
        else if (release === press.released) finishRelease();
      }
      const busy = sent !== revision || refreshPending;
      const fallback = Date.now() < fastChecksUntil ? 65 : paired ? 190 : 460;
      const interval = lift ? 0 : busy ? 65 : link?.connected ? 1100 : fallback;
      schedule(failures ? Math.min(8000, 500 * 2 ** failures)
        : Math.max(0, lastPoll + interval - Date.now()));
    }
  }

  function pause() {
    if (suspended || stopped) return;
    suspended = true;
    placing = undefined;
    lift = undefined;
    clearTimeout(timer);
    due = Infinity;
    active?.abort('pause');
    link?.setAway(true);
    // Only the ephemeral hand is parked. An accepted placement can still finish.
    if (sent !== -1) {
      void checkRoom({
        slot, after, version, heartbeat: true,
        hand: { cursor: null, signal: { id: pausedSession } },
      }, { keepalive: true }).then(() => {
        // A fast app switch can let the old pause overtake the new pose.
        if (stopped || suspended) return;
        revision++;
        refresh();
      }).catch(() => {});
    }
  }

  function resume() {
    if (document.hidden || stopped) return;
    if (suspended) {
      suspended = false;
      link?.setAway(false);
    }
    failures = 0;
    lastPoll = nextHeartbeat = 0;
    clearTimeout(timer);
    due = Infinity;
    schedule(0);
  }

  function visibility() {
    if (document.hidden) pause();
    else if (suspended) resume();
  }

  document.addEventListener('visibilitychange', visibility);
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', visibility);
  window.addEventListener('offline', offline);
  window.addEventListener('online', resume);
  resume();

  return {
    notify: (hint?: 'placing') => link?.notify(hint),
    send(message: WsClientMessage) {
      if (message.type === 'cursor_move') {
        if (JSON.stringify(cursor) === JSON.stringify(message)) return;
        link?.send(message);
        if (link?.connected) {
          cursor = message;
          return;
        }
        // A read has no side effects. Interrupt it once at pickup, never during a write or a drag.
        if (message.grid && (!cursor?.grid || message.targetId !== cursor.targetId)) {
          lift = { pose: message, at: Date.now(), revision: revision + 1 };
          if (reading) active?.abort('superseded');
        }
        if (message.carry?.grip === 'drag' && cursor?.targetId === message.targetId &&
            cursor.carry?.grip === 'drag') {
          // Keep tight turns that happen during an in-flight request.
          const points = [...cursor.carry.points, ...message.carry.points].slice(-8);
          cursor = { ...message, carry: { grip: 'drag', points } };
        } else {
          cursor = message;
        }
        if (message.grid) fastChecksUntil = Math.max(fastChecksUntil, Date.now() + 900);
      } else {
        const common = { actorSlot: slot, createdAt: new Date().toISOString() };
        if (message.type === 'emote') {
          gesture = { ...common, type: 'emote', emoteId: crypto.randomUUID(), emote: message.emote };
          link?.sendEmote(gesture.emoteId, gesture.emote);
        } else if (message.type === 'spot_ping') {
          gesture = { ...common, type: 'spot_ping', pingId: crypto.randomUUID(), grid: message.grid,
            label: message.label, targetId: message.targetId ?? null };
        } else return;
        lastPing = gesture.type === 'spot_ping' ? gesture : null;
        deliverGesture(gesture);
      }
      revision++;
      if (!failures) schedule(lift ? 0 : Math.max(0, lastPoll + 65 - Date.now()));
    },
    close() {
      pause();
      stopped = true;
      cancelRelease();
      link?.close();
      clearTimeout(timer);
      active?.abort();
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', pause);
      window.removeEventListener('pageshow', visibility);
    },
  };
}
