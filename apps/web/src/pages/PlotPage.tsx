import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyReplayEventToBricks,
  computeReplayBaselineBricks,
  computeReplayStepDelayMs,
  type BuilderCursorState,
  type BuilderPlotView,
  type BuilderSlot,
  type EmoteKind,
  type GetPlotResponse,
  type PlacedBrick,
  type PlotEvent,
  type WsClientMessage,
  type WsServerMessage,
} from '@gingerbread/domain';
import {
  type BrowserCommand,
  ackReplay,
  ApiClientError,
  claimPlotSlot,
  executePlotCommand,
  fetchSurprisePhotoObjectUrl,
  getPlot,
  forgetBuilderSlot,
  getPlotWebSocketUrl,
  loadBuilderSlot,
  publishPlot,
  saveBuilderSlot,
  uploadSurprisePhoto,
} from '../lib/api';
import { clueSignal } from '../lib/puzzles';
import { rememberBook, forgetBook } from '../lib/recentHouse';
import { recordFinish } from '../lib/album';
import { cottage, planForRoom } from '../lib/housePlans';
import type { MovingBricks } from '../lib/brickFeedback';
import { ReplayReceipts } from '../lib/replayReceipts';
import { latestView, RoomUpdates } from '../lib/roomUpdates';
import { RoomClock } from '../lib/roomClock';
import { usePartnerHand } from '../lib/usePartnerHand';
import { browserSync } from '../lib/browserSync';
import { cozyAudio } from '../lib/audio';
import {
  BuilderKeyModal,
  ChooseBuilderModal,
  JoinPartnerModal,
  SharePairLinkModal,
} from '../components/PairOnboardingOverlay';
import { Arrival, InvitationHelp } from '../components/Arrival';
import { PlotWorkspace } from '../components/PlotWorkspace';
import { useBursts } from '../lib/bursts';
import { reactionDurationMs, type ActiveEmote } from '../three/builderReaction';
import type { ActiveSpotPing } from '../three/PartnerPresence';

interface PlotPageProps {
  onOpenTown?: (path: string) => void;
  pairKey: string;
  initialPlot?: BuilderPlotView;
  initialPersonal?: boolean;
  isMuted: boolean;
  onToggleMute: () => void;
  onNavigateVillage: () => void;
  onLeaveHouse: () => void;
  onReopen: () => void;
}

export function PlotPage({
  pairKey,
  initialPlot,
  initialPersonal,
  isMuted,
  onToggleMute,
  onNavigateVillage,
  onLeaveHouse,
  onReopen,
  onOpenTown,
}: PlotPageProps) {
  // A returning player can tap a piece immediately, with no cover gesture.
  useEffect(() => { void cozyAudio.preload(); }, []);

  const [plotMeta, setPlotMeta] = useState<GetPlotResponse | null>(null);
  const [plot, setPlot] = useState<BuilderPlotView | null>(initialPlot ?? null);
  const personal = initialPersonal ?? plotMeta?.personal ?? false;
  const viewerSlot = plot?.viewerSlot ?? null;
  const [joining, setJoining] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [loadError, setLoadError] = useState<'link' | 'connection' | null>(null);

  const [showKey, setShowKey] = useState(false);
  const [showShareModal, setShowShareModal] = useState(Boolean(initialPlot));

  const notifyPeer = useRef<ReturnType<typeof browserSync>['notify'] | null>(null);
  const sendRef = useRef<((msg: WsClientMessage) => void) | null>(null);
  const plotRef = useRef<BuilderPlotView | null>(null);
  plotRef.current = plot;
  const lastCursor = useRef<Extract<WsClientMessage, { type: 'cursor_move' }> | null>(null);
  const [reconnecting, setReconnecting] = useState(false);
  const [onlineSlots, setOnlineSlots] = useState<readonly BuilderSlot[]>([]);
  const { cursor: partnerCursor, update: setPartnerCursor } = usePartnerHand();
  const [hint, setHint] = useState<string | null>(null);
  const [activePings, setActivePings] = useState<ActiveSpotPing[]>([]);
  const [activeEmotes, setActiveEmotes] = useState<ActiveEmote[]>([]);

  // Baking juice & animation timestamps
  const [justPlacedMap, setJustPlacedMap] = useState<MovingBricks>({});
  const { bursts, addBurst } = useBursts();

  // Async Stop-Motion Replay state
  const [replayQueue, setReplayQueue] = useState<readonly PlotEvent[]>([]);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayBricks, setReplayBricks] = useState<readonly PlacedBrick[] | null>(null);
  const [replayStepIndex, setReplayStepIndex] = useState(0);
  const [canRewatchReplay, setCanRewatchReplay] = useState(false);
  const replayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const replayInitializedRef = useRef(false);

  const animateBrick = useCallback((brick: PlacedBrick, { replay = false, delay = 0 } = {}) => {
    const { brickId } = brick;
    const timing = { at: performance.now(), delay };
    setJustPlacedMap((prev) => ({ ...prev, [brickId]: timing }));
    // Keep the individual model until the longest trip and the press have both finished.
    setTimeout(() => {
      setJustPlacedMap((prev) => {
        if (prev[brickId] !== timing) return prev;
        const next = { ...prev };
        delete next[brickId];
        return next;
      });
    }, replay || !brick.targetId ? 500 : 2630);
  }, []);

  // A returning phone can receive an entire floor in one update. Start with
  // those bricks seated and give each builder only their latest delivery.
  const [roomClock] = useState(() => new RoomClock());
  const delivered = useRef({ A: 0, B: 0 });
  const deliverBrick = useCallback((brick: PlacedBrick, current: BuilderPlotView, delay = 0) => {
    // The reply, a recovery read and the room can all report the same placement.
    if (brick.placedAtSeq <= delivered.current[brick.placedBy]) return;
    delivered.current[brick.placedBy] = brick.placedAtSeq;
    if (current.placedBricks.some(b => b.placedAtSeq === brick.placedAtSeq)) animateBrick(brick, { delay });
  }, [animateBrick]);

  const deliver = useCallback((events: readonly PlotEvent[], current: BuilderPlotView, sent?: number) => {
    for (let i = events.length - 1; i >= 0; i--) {
      const event = events[i]!;
      if (event.kind !== 'brick_placed') continue;
      roomClock.record(event.brick, event.createdAt, sent);
      const ours = event.brick.placedBy === current.viewerSlot;
      deliverBrick(event.brick, current, ours ? 0 : roomClock.deliveryDelay(event.createdAt));
    }
  }, [deliverBrick, roomClock]);

  // Privacy hygiene: <meta name="robots" content="noindex, nofollow"> + title
  useEffect(() => {
    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    let created = false;
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
      created = true;
    }
    const prevContent = robotsMeta.content;
    robotsMeta.content = 'noindex, nofollow';

    return () => {
      if (created && robotsMeta?.parentNode) {
        robotsMeta.parentNode.removeChild(robotsMeta);
      } else if (robotsMeta) {
        robotsMeta.content = prevContent;
      }
    };
  }, []);

  useEffect(() => {
    const previous = document.title;
    if (plot?.title) {
      document.title = `${plot.title} / Private Plot | Gingerbread Village`;
    } else {
      document.title = 'Private Plot | Gingerbread Village';
    }
    return () => { document.title = previous; };
  }, [plot?.title]);

  const loadPlotForSlot = useCallback(async (slot: BuilderSlot) => {
    const resp = await getPlot(pairKey, slot);
    setPlotMeta(resp);
    if (!resp.plot) throw new Error('This seat is unavailable.');
    saveBuilderSlot(resp.plotId, slot);
    setPlot(resp.plot);
  }, [pairKey]);

  async function joinHouse(nickname: string) {
    setJoining(true);
    try {
      const claimed = await claimPlotSlot(pairKey, { slot: 'B', nickname });
      if (!personal) saveBuilderSlot(claimed.plot.plotId, claimed.slot);
      setPlot(claimed.plot);
    } catch (error) {
      const conflict = error instanceof ApiClientError && error.status === 409;
      if (!conflict && error instanceof ApiClientError && error.status < 500) throw error;
      // A lost reply can hide a successful join. Read the room before offering
      // another attempt, but never infer identity from a rejected claim.
      const meta = await getPlot(pairKey);
      if (!meta.builders.B) throw error;
      if (meta.personal) {
        setPlotMeta(meta);
        if (meta.plot) setPlot(meta.plot);
      } else if (conflict || meta.builders.B.nickname !== nickname) setPlotMeta(meta);
      else await loadPlotForSlot('B');
    } finally {
      setJoining(false);
    }
  }

  const retry = useCallback(() => {
    setLoadError(null);
    setAttempt(n => n + 1);
  }, []);

  useEffect(() => {
    if (loadError !== 'connection') return;
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [loadError, retry]);

  useEffect(() => {
    if (initialPlot) return;
    let active = true;
    async function open() {
      try {
        const meta = await getPlot(pairKey);
        if (!active) return;
        if (meta.personal && !meta.plot) forgetBook(pairKey);
        const saved = !meta.personal && loadBuilderSlot(meta.plotId);
        // Wait for the remembered seat before offering the other builder's place.
        const room = saved && meta.builders[saved] ? await getPlot(pairKey, saved) : meta;
        if (!active) return;
        setPlotMeta(room);
        if (room.plot) setPlot(room.plot);
      } catch (error) {
        if (!active) return;
        const invalid = error instanceof ApiClientError && [400, 401, 403, 404, 410].includes(error.status);
        setLoadError(invalid ? 'link' : 'connection');
      }
    }
    void open();
    return () => { active = false; };
  }, [pairKey, attempt, initialPlot]);

  const choosing = !viewerSlot && !joining && !!plotMeta;
  useEffect(() => {
    if (!choosing || personal) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (!document.hidden) {
        const meta = await getPlot(pairKey).catch(() => null);
        if (active && meta) setPlotMeta(meta);
      }
      if (active) timer = setTimeout(refresh, 1800);
    }
    timer = setTimeout(refresh, 1400);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [choosing, pairKey, personal]);

  const receipts = useMemo(() => viewerSlot && new ReplayReceipts(
    async seq => (await ackReplay(pairKey, viewerSlot, seq)).lastSeenSeq,
  ), [pairKey, viewerSlot]);

  // Stop-motion Replay runner
  const stopReplayTimer = useCallback(() => {
    if (replayTimerRef.current) {
      clearTimeout(replayTimerRef.current);
      replayTimerRef.current = null;
    }
  }, []);

  const finishReplay = useCallback(
    (ackLatestSeq?: number) => {
      stopReplayTimer();
      setIsReplaying(false);
      setReplayBricks(null);
      setCanRewatchReplay(replayQueue.length > 0);
      if (ackLatestSeq !== undefined) receipts?.finish(ackLatestSeq);
    },
    [stopReplayTimer, replayQueue.length, receipts],
  );

  const startReplaySequence = useCallback(
    (
      currentBricks: readonly PlacedBrick[],
      events: readonly PlotEvent[],
      latestSeqToAck: number,
    ) => {
      stopReplayTimer();
      const visualEvents = events.filter(
        (ev) =>
          ev.kind === 'brick_placed' ||
          ev.kind === 'brick_removed' ||
          ev.kind === 'brick_recolored' ||
          ev.kind === 'surprise_placed',
      );
      if (visualEvents.length === 0) return;

      const baseline = computeReplayBaselineBricks(currentBricks, visualEvents);
      const stepDelay = computeReplayStepDelayMs(visualEvents.length);

      receipts?.pause();
      setReplayQueue(visualEvents);
      setReplayBricks(baseline);
      setReplayStepIndex(0);
      setIsReplaying(true);

      let workingBricks = baseline;
      let idx = 0;

      const tick = () => {
        if (idx >= visualEvents.length) {
          stopReplayTimer();
          setIsReplaying(false);
          setReplayBricks(null);
          setCanRewatchReplay(true);
          receipts?.finish(latestSeqToAck);
          return;
        }

        const ev = visualEvents[idx]!;
        idx += 1;
        workingBricks = applyReplayEventToBricks(workingBricks, ev);
        setReplayBricks(workingBricks);
        setReplayStepIndex(idx);

        if (ev.kind === 'brick_placed') {
          animateBrick(ev.brick, { replay: true });
        } else if (ev.kind === 'surprise_placed') {
          cozyAudio.playUnwrapSparkle();
          addBurst({ kind: 'sparkle', position: [0, 3.2, 0] });
        }

        replayTimerRef.current = setTimeout(tick, stepDelay);
      };

      replayTimerRef.current = setTimeout(tick, 450);
    },
    [stopReplayTimer, receipts, animateBrick, addBurst],
  );

  // Trigger Async Stop-Motion Replay once on arrival when partner placed Bricks while away
  useEffect(() => {
    if (!plot || !viewerSlot || replayInitializedRef.current) return;
    replayInitializedRef.current = true;
    if (plot.unseenReplayEvents.length > 0) {
      startReplaySequence(plot.placedBricks, plot.unseenReplayEvents, plot.latestSeq);
    }
  }, [plot, viewerSlot, startReplaySequence]);

  useEffect(() => () => stopReplayTimer(), [stopReplayTimer]);

  // Observe the view React accepted, including a recovery read after a lost reply.
  useEffect(() => {
    if (!receipts || !plot) return;
    receipts.confirm(plot.builders[plot.viewerSlot]?.lastSeenSeq ?? 0);
    if (!document.hidden) receipts.saw(plot.latestSeq);
  }, [receipts, plot]);

  useEffect(() => {
    if (!receipts) return;
    const flush = () => receipts.flush();
    const visibility = () => {
      if (document.hidden) flush();
      else if (plotRef.current) receipts.saw(plotRef.current.latestSeq);
    };
    document.addEventListener('visibilitychange', visibility);
    window.addEventListener('pagehide', flush);
    window.addEventListener('online', flush);
    return () => {
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('online', flush);
      flush();
    };
  }, [receipts]);

  useEffect(() => {
    if (!plot || !viewerSlot) return;
    const expiry: Partial<Record<BuilderSlot, ReturnType<typeof setTimeout>>> = {};
    function stopGestures() {
      clearTimeout(expiry.A);
      clearTimeout(expiry.B);
    }
    const receive = (msg: WsServerMessage) => {
      if (msg.type === 'snapshot') {
        setReconnecting(false);
        setPlot((prev) => latestView(prev, msg.plot));
        setOnlineSlots(msg.onlineSlots);
      } else if (msg.type === 'event_applied') {
        setPlot((prev) => latestView(prev, msg.plot));
        deliver(msg.events, msg.plot);
        if (msg.events.some(ev => ev.actorSlot !== viewerSlot &&
          (ev.kind === 'surprise_placed' || ev.kind === 'surprise_unwrapped'))) {
          cozyAudio.playUnwrapSparkle();
        }
      } else if (msg.type === 'presence_update') {
        setOnlineSlots(previous => previous.join() === msg.onlineSlots.join() ? previous : msg.onlineSlots);
        const partnerSlot: BuilderSlot = viewerSlot === 'A' ? 'B' : 'A';
        setPartnerCursor(msg.cursors[partnerSlot] ?? null);
      } else if (msg.type === 'spot_ping') {
        if (msg.label === clueSignal && msg.targetId) {
          if (msg.actorSlot !== viewerSlot) {
            setHint(msg.targetId);
            cozyAudio.playSpotPing();
          }
          return;
        }
        const ping: ActiveSpotPing = {
          pingId: msg.pingId,
          grid: msg.grid,
          label: msg.label ?? 'Put one here!',
          createdAtMs: performance.now(),
        };
        setActivePings((prev) => [...prev, ping]);
        if (msg.actorSlot !== viewerSlot) {
          cozyAudio.playSpotPing();
        }
        setTimeout(() => {
          setActivePings((prev) => prev.filter((p) => p.pingId !== ping.pingId));
        }, 4200);
      } else if (msg.type === 'emote') {
        const { actorSlot, emote } = msg;
        const next = { actorSlot, emote, createdAtMs: performance.now() };
        setActiveEmotes(prev => [...prev.filter(e => e.actorSlot !== actorSlot), next]);
        cozyAudio.playReaction(emote, actorSlot);
        clearTimeout(expiry[actorSlot]);
        expiry[actorSlot] = setTimeout(() => {
          setActiveEmotes(prev => prev.filter(e => e !== next));
        }, reactionDurationMs);
      }
    };
    if (import.meta.env.MODE === 'site') {
      const sync = browserSync(pairKey, viewerSlot, plot.latestSeq, receive, setReconnecting);
      sendRef.current = sync.send;
      notifyPeer.current = sync.notify;
      return () => {
        sendRef.current = null;
        notifyPeer.current = null;
        stopGestures();
        sync.close();
      };
    }

    let socket: WebSocket | null = null;
    let disposed = false;
    let reconnectAttempt = 0;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    const connect = () => {
      if (disposed) return;
      const wsUrl = getPlotWebSocketUrl(pairKey, viewerSlot);
      let ws: WebSocket;
      try {
        ws = new WebSocket(wsUrl);
      } catch {
        return;
      }
      socket = ws;
      const updates = new RoomUpdates();
      sendRef.current = msg => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
      };

      ws.onopen = () => {
        reconnectAttempt = 0;
        const currentPlot = plotRef.current;
        const acknowledgedSeq = currentPlot?.builders[viewerSlot]?.lastSeenSeq ?? 0;
        const hello: WsClientMessage = {
          type: 'hello', changes: true, placementRows: true,
          slot: viewerSlot,
          lastSeenSeq: acknowledgedSeq,
        };
        ws.send(JSON.stringify(hello));
        const hand = lastCursor.current;
        if (hand?.slot === viewerSlot) ws.send(JSON.stringify(hand));
      };

      ws.onmessage = (event) => {
        try {
          if (disposed) return;
          const msg = updates.read(JSON.parse(String(event.data)) as WsServerMessage);
          if (msg) receive(msg);
          else sendRef.current?.({ type: 'hello', slot: viewerSlot, changes: true, placementRows: true });
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (!disposed) {
          sendRef.current = null;
          setReconnecting(true);
          setPartnerCursor(null);
          setOnlineSlots([]);
          reconnectAttempt += 1;
          const delay = Math.min(10000, 1000 * Math.pow(1.8, reconnectAttempt - 1));
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      stopGestures();
      if (reconnectTimer) clearTimeout(reconnectTimer);
      sendRef.current = null;
      socket?.close();
    };
  }, [pairKey, viewerSlot, Boolean(plot), deliver, setPartnerCursor]);

  const sendLive = useCallback((msg: WsClientMessage) => sendRef.current?.(msg), []);

  const handleCursorMove = useCallback(
    (hand: Omit<BuilderCursorState, 'slot' | 'updatedAt'>) => {
      if (!viewerSlot) return;
      const message = { ...hand, type: 'cursor_move' as const, slot: viewerSlot };
      lastCursor.current = message;
      sendLive(message);
    },
    [viewerSlot, sendLive],
  );

  const handleExecuteCommand = useCallback(
    async (command: BrowserCommand): Promise<{ ok: boolean; errorMessage?: string }> => {
      if (!viewerSlot) return { ok: false, errorMessage: 'Select a Builder slot first.' };
      try {
        const sent = Date.now();
        const pending = executePlotCommand(pairKey, viewerSlot, command, plotRef.current, receipts?.next);
        // A guided piece already sends an empty hand when its save finishes.
        const guided = command.type === 'place_brick' && command.targetId;
        if (guided) notifyPeer.current?.('placing');
        const res = await pending;
        if (!guided) notifyPeer.current?.();
        setPlot((prev) => latestView(prev, res.plot));
        deliver(res.emittedEvents, res.plot, sent);
        return { ok: true };
      } catch (err) {
        const uncertain = !(err instanceof ApiClientError) || err.status >= 500 || err.status === 408;
        if (command.type === 'place_brick' && uncertain) {
          // Never resend a placement when its acknowledgement might be the only thing missing.
          const matches = (brick: PlacedBrick) => brick.brickId === command.brickId && brick.placedBy === viewerSlot;
          if (plotRef.current?.placedBricks.some(matches)) return { ok: true };
          const room = await getPlot(pairKey, viewerSlot, 3000).catch(() => null);
          const saved = room?.plot;
          const brick = saved?.placedBricks.find(matches);
          if (saved && brick) {
            setPlot(prev => latestView(prev, saved));
            deliverBrick(brick, saved);
            if (!command.targetId) notifyPeer.current?.();
            return { ok: true };
          }
          if (plotRef.current?.placedBricks.some(matches)) return { ok: true };
          if (command.targetId) return { ok: false };
          return { ok: false, errorMessage: 'Could not confirm that piece. Try again.' };
        }
        return {
          ok: false,
          errorMessage: err instanceof ApiClientError && err.code === 'CELL_OCCUPIED'
            ? 'That spot just filled up. Try an open stud.'
            : err instanceof Error ? err.message : 'Action could not be completed.',
        };
      }
    },
    [pairKey, viewerSlot, deliver, deliverBrick, receipts],
  );

  const handleUploadPhoto = useCallback(
    async (blob: Blob) => {
      const uploaded = await uploadSurprisePhoto(pairKey, blob);
      return uploaded.photoObjectKey;
    },
    [pairKey],
  );

  const handleLoadPhotoUrl = useCallback(
    async (surpriseId: string) => {
      if (!viewerSlot) return null;
      return fetchSurprisePhotoObjectUrl(pairKey, surpriseId, viewerSlot);
    },
    [pairKey, viewerSlot],
  );

  const handleTogglePublish = useCallback(
    async (nextPublished: boolean) => {
      if (!viewerSlot) return;
      const res = await publishPlot(pairKey, viewerSlot, nextPublished);
      notifyPeer.current?.();
      setPlot((prev) => latestView(prev, res.plot));
    },
    [pairKey, viewerSlot],
  );

  const plan = planForRoom(plot?.placedBricks ?? [], new URLSearchParams(window.location.search).get('plan'));
  const finished = plot?.lightsOnFinaleTriggered && plot.builders.B && !plot.isSoloDemo;
  useEffect(() => {
    if (finished) recordFinish(plan);
  }, [finished, plan]);

  const pairUrl = useMemo(
    () => window.location.origin + '/plot/' + encodeURIComponent(pairKey) + (plan === cottage ? '' : '?plan=' + plan.id),
    [pairKey, plan],
  );

  const paired = personal && !!plot?.builders.B;
  useEffect(() => {
    if (paired) rememberBook(pairUrl);
  }, [paired, pairUrl]);

  if (loadError) {
    return <InvitationHelp onBack={onNavigateVillage} onRetry={loadError === 'connection' ? retry : undefined} />;
  }
  if (!plot || !viewerSlot) {
    if (!plotMeta) {
      return <Arrival title="Gingerbread Village" instruction="Opening your house..." />;
    }
    if (plotMeta.builders.A && !plotMeta.builders.B) {
      return (
        <JoinPartnerModal
          slotAName={plotMeta.builders.A.nickname}
          houseTitle={plotMeta.title}
          onClaimB={joinHouse}
          onBack={onNavigateVillage}
          onSelectExistingA={personal ? undefined : () => loadPlotForSlot('A')}
        />
      );
    }

    if (personal) {
      return (
        <Arrival title={plotMeta.title} instruction="Both builders have joined.">
          <div className="invitation-note join-note">
            <p>Open this invitation on the phone or computer you used before, or use your private builder link.</p>
            <button className="brick-button" onClick={onNavigateVillage}>Back to clearing</button>
          </div>
        </Arrival>
      );
    }
    if (plotMeta.builders.A && plotMeta.builders.B) {
      return (
        <ChooseBuilderModal
          houseTitle={plotMeta.title}
          builderA={plotMeta.builders.A}
          builderB={plotMeta.builders.B}
          online={plotMeta.onlineSlots ?? []}
          onChoose={loadPlotForSlot}
        />
      );
    }

    return <InvitationHelp onBack={onNavigateVillage} />;
  }

  const partnerSlot: BuilderSlot = viewerSlot === 'A' ? 'B' : 'A';
  const partnerOnline = onlineSlots.includes(partnerSlot);
  const partnerJoined = plot.builders.B !== null;
  const displayedBricks = isReplaying && replayBricks ? replayBricks : plot.placedBricks;

  return (
    <>
      <PlotWorkspace
        plan={plan}
        onOpenTown={onOpenTown}
        plot={plot}
        displayedBricks={displayedBricks}
        roomClock={roomClock}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
        partnerOnline={partnerOnline}
        reconnecting={reconnecting}
        partnerCursor={partnerCursor}
        activePings={activePings}
        activeEmotes={activeEmotes}
        isReplaying={isReplaying}
        replayStepIndex={replayStepIndex}
        replayTotalSteps={replayQueue.length}
        canRewatchReplay={canRewatchReplay}
        onSkipReplay={() => finishReplay(plot.latestSeq)}
        onRewatchReplay={() => startReplaySequence(plot.placedBricks, replayQueue, plot.latestSeq)}
        onOpenShareModal={() => setShowShareModal(true)}
        onExecuteCommand={handleExecuteCommand}
        onUploadPhoto={handleUploadPhoto}
        onLoadPhotoUrl={handleLoadPhotoUrl}
        onTogglePublish={handleTogglePublish}
        hint={hint}
        onHelp={piece => sendLive({ type: 'spot_ping', slot: viewerSlot, grid: piece.grid,
          targetId: piece.targetId, label: clueSignal })}
        onSendSpotPing={(grid, targetId) => {
          sendLive({ type: 'spot_ping', slot: viewerSlot, grid, targetId, label: 'Put one here!' });
          const localPing: ActiveSpotPing = {
            pingId: `local_${Date.now()}`,
            grid,
            label: 'Put one here!',
            createdAtMs: performance.now(),
          };
          setActivePings((prev) => [...prev, localPing]);
          setTimeout(() => {
            setActivePings((prev) => prev.filter((p) => p.pingId !== localPing.pingId));
          }, 4200);
        }}
        onSendEmote={(emote: EmoteKind) => {
          sendLive({ type: 'emote', slot: viewerSlot, emote });
        }}
        onCursorMove={handleCursorMove}
        onBuilderOptions={personal ? { label: 'My builder key', open: () => setShowKey(true) } : {
          label: 'Change builder',
          open() {
            forgetBuilderSlot(plot.plotId);
            onReopen();
          },
        }}
        onNavigateVillage={onLeaveHouse}
        justPlacedMap={justPlacedMap}
        bursts={bursts}
        onTriggerBurst={addBurst}
      />

      {showKey && (
        <BuilderKeyModal pairKey={pairKey} pairUrl={pairUrl} slot={viewerSlot}
          name={plot.builders[viewerSlot]!.nickname} onClose={() => setShowKey(false)} onLeave={() => {
            forgetBook(pairKey);
            onReopen();
          }} />
      )}

      {showShareModal && (
        <SharePairLinkModal
          pairUrl={pairUrl}
          personal={personal}
          partnerJoined={partnerJoined}
          onClose={() => setShowShareModal(false)}
        />
      )}
    </>
  );
}
