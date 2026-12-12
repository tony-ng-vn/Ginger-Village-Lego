import type { BuilderSlot, WsClientMessage, WsServerMessage } from '@gingerbread/domain';

type Gesture = Extract<WsServerMessage, { type: 'spot_ping' | 'emote' }>;

// Hosts without a socket binding still use the same server-authoritative command stream.
export function browserSync(
  pairKey: string, slot: BuilderSlot, initialSeq: number, receive: (message: WsServerMessage) => void,
) {
  let after = initialSeq;
  let version: string | undefined;
  let lastPresence = '';
  let lastGesture = '';
  let cursor: Extract<WsClientMessage, { type: 'cursor_move' }> | null = null;
  let gesture: Gesture | null = null;
  let revision = 0;
  let sent = -1;
  let nextHeartbeat = 0;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout>;
  let active: AbortController | null = null;
  let failures = 0;

  function schedule(delay: number) {
    clearTimeout(timer);
    if (!stopped && !active && !document.hidden) timer = setTimeout(poll, delay);
  }

  async function poll() {
    const controller = new AbortController();
    active = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    const sending = revision;
    const heartbeat = sending !== sent || Date.now() >= nextHeartbeat;
    try {
      const result = await fetch('/api/plots/' + encodeURIComponent(pairKey) + '/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          slot, after, version, heartbeat, hand: heartbeat ? { cursor, gesture } : undefined,
        }),
      });
      if (!result.ok) throw new Error('Room unavailable');
      const data: { version: string; messages: WsServerMessage[] } = await result.json();
      if (stopped) return;
      if (heartbeat) {
        sent = sending;
        nextHeartbeat = Date.now() + 6000;
        if (sent === revision) gesture = null;
      }
      for (const message of data.messages) {
        if (message.type === 'snapshot' || message.type === 'event_applied') {
          after = message.plot.latestSeq;
        } else if (message.type === 'presence_update') {
          const key = JSON.stringify(message);
          if (key === lastPresence) continue;
          lastPresence = key;
        } else if (message.type === 'emote' || message.type === 'spot_ping') {
          const key = message.type === 'emote' ? message.emoteId : message.pingId;
          if (key === lastGesture) continue;
          lastGesture = key;
        }
        receive(message);
      }
      version = data.version;
      failures = 0;
    } catch {
      if (!stopped && ++failures === 2) {
        lastPresence = '';
        receive({ type: 'presence_update', cursors: {}, onlineSlots: [slot] });
      }
    } finally {
      clearTimeout(timeout);
      active = null;
      schedule(failures ? Math.min(8000, 500 * 2 ** failures) : sent === revision ? 420 : 80);
    }
  }

  function resume() {
    nextHeartbeat = 0;
    schedule(0);
  }
  document.addEventListener('visibilitychange', resume);
  window.addEventListener('online', resume);
  resume();

  return {
    send(message: WsClientMessage) {
      if (message.type === 'cursor_move') {
        if (JSON.stringify(cursor) === JSON.stringify(message)) return;
        cursor = message;
      } else {
        const common = { actorSlot: slot, createdAt: new Date().toISOString() };
        if (message.type === 'emote') {
          gesture = { ...common, type: 'emote', emoteId: crypto.randomUUID(), emote: message.emote };
        } else if (message.type === 'spot_ping') {
          gesture = { ...common, type: 'spot_ping', pingId: crypto.randomUUID(), grid: message.grid,
            label: message.label, targetId: message.targetId ?? null };
        } else return;
        receive(gesture);
      }
      revision++;
      schedule(30);
    },
    close() {
      stopped = true;
      clearTimeout(timer);
      active?.abort();
      window.removeEventListener('online', resume);
      document.removeEventListener('visibilitychange', resume);
    },
  };
}
