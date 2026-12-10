import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BRICK_CATALOG_BY_KIND,
  applyReplayEventToBricks,
  computeReplayBaselineBricks,
  computeReplayStepDelayMs,
  type BrickKind,
  type BuilderCursorState,
  type BuilderPlotView,
  type BuilderSlot,
  type EmoteKind,
  type GetPlotResponse,
  type GridCoord,
  type PlacedBrick,
  type PlotCommand,
  type PlotEvent,
  type RotationDeg,
  type WsClientMessage,
  type WsServerMessage,
} from '@gingerbread/domain';
import {
  ackReplay,
  claimPlotSlot,
  dismissSaveBanner,
  executePlotCommand,
  fetchSurprisePhotoObjectUrl,
  getPlot,
  getPlotWebSocketUrl,
  isSaveBannerDismissed,
  loadBuilderSlot,
  publishPlot,
  saveBuilderSlot,
  uploadSurprisePhoto,
} from '../lib/api';
import { cozyAudio } from '../lib/audio';
import {
  ChooseBuilderModal,
  JoinPartnerModal,
  SharePairLinkModal,
} from '../components/PairOnboardingOverlay';
import { PlotWorkspace } from '../components/PlotWorkspace';
import { gridToWorldCenter } from '../three/coords';
import type { JuiceBurst } from '../three/BakingJuice';
import type { ActiveFloatingEmote, ActiveSpotPing } from '../three/PartnerPresence';

interface PlotPageProps {
  pairKey: string;
  freshlyCreated?: boolean;
  isNight: boolean;
  onToggleNight: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onNavigateVillage: () => void;
}

export function PlotPage({
  pairKey,
  freshlyCreated = false,
  isNight,
  onToggleNight,
  isMuted,
  onToggleMute,
  onNavigateVillage,
}: PlotPageProps) {
  const [plotMeta, setPlotMeta] = useState<GetPlotResponse | null>(null);
  const [plot, setPlot] = useState<BuilderPlotView | null>(null);
  const [viewerSlot, setViewerSlot] = useState<BuilderSlot | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [showShareModal, setShowShareModal] = useState(freshlyCreated);
  const [saveBannerDismissed, setSaveBannerDismissed] = useState(false);

  // Realtime WebSocket state
  const wsRef = useRef<WebSocket | null>(null);
  const plotRef = useRef<BuilderPlotView | null>(null);
  plotRef.current = plot;
  const lastCursorSentRef = useRef(0);
  const [onlineSlots, setOnlineSlots] = useState<readonly BuilderSlot[]>([]);
  const [partnerCursor, setPartnerCursor] = useState<BuilderCursorState | null>(null);
  const [activePings, setActivePings] = useState<ActiveSpotPing[]>([]);
  const [activeEmotes, setActiveEmotes] = useState<ActiveFloatingEmote[]>([]);

  // Baking juice & animation timestamps
  const [justPlacedMap, setJustPlacedMap] = useState<Record<string, number>>({});
  const [bursts, setBursts] = useState<JuiceBurst[]>([]);

  // Async Stop-Motion Replay state
  const [replayQueue, setReplayQueue] = useState<readonly PlotEvent[]>([]);
  const [isReplaying, setIsReplaying] = useState(false);
  const [replayBricks, setReplayBricks] = useState<readonly PlacedBrick[] | null>(null);
  const [replayStepIndex, setReplayStepIndex] = useState(0);
  const [canRewatchReplay, setCanRewatchReplay] = useState(false);
  const replayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const replayInitializedRef = useRef(false);

  const addBurst = useCallback((burst: Omit<JuiceBurst, 'id' | 'createdAt'>) => {
    const id = `pb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setBursts((prev) => [...prev, { ...burst, id, createdAt: performance.now() }]);
    setTimeout(() => {
      setBursts((prev) => prev.filter((b) => b.id !== id));
    }, 1400);
  }, []);

  const markBrickJustPlaced = useCallback((brickId: string) => {
    const now = performance.now();
    setJustPlacedMap((prev) => ({ ...prev, [brickId]: now }));
    setTimeout(() => {
      setJustPlacedMap((prev) => {
        const next = { ...prev };
        delete next[brickId];
        return next;
      });
    }, 500);
  }, []);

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
    if (plot?.title) {
      document.title = `${plot.title} — Private Plot | Gingerbread Village`;
    } else {
      document.title = 'Private Plot | Gingerbread Village';
    }
  }, [plot?.title]);

  // Initial Plot discovery & slot restoration from localStorage
  const loadPlotForSlot = useCallback(
    async (slot: BuilderSlot) => {
      const resp = await getPlot(pairKey, slot);
      setPlotMeta(resp);
      if (resp.plot) {
        saveBuilderSlot(resp.plotId, slot);
        setViewerSlot(slot);
        setPlot(resp.plot);
        setSaveBannerDismissed(isSaveBannerDismissed(resp.plotId));
      }
    },
    [pairKey],
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    replayInitializedRef.current = false;

    void getPlot(pairKey)
      .then(async (meta) => {
        if (!active) return;
        setPlotMeta(meta);
        setSaveBannerDismissed(isSaveBannerDismissed(meta.plotId));
        const saved = loadBuilderSlot(meta.plotId);
        if (saved && meta.builders[saved]) {
          const withView = await getPlot(pairKey, saved);
          if (!active) return;
          setPlotMeta(withView);
          if (withView.plot) {
            setViewerSlot(saved);
            setPlot(withView.plot);
          }
        }
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(
          err instanceof Error ? err.message : 'Unable to open this Pair Link. Check the URL.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [pairKey]);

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
      if (viewerSlot && ackLatestSeq !== undefined) {
        void ackReplay(pairKey, viewerSlot, ackLatestSeq).catch(() => {});
      }
    },
    [stopReplayTimer, replayQueue.length, viewerSlot, pairKey],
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
          if (viewerSlot) {
            void ackReplay(pairKey, viewerSlot, latestSeqToAck).catch(() => {});
          }
          return;
        }

        const ev = visualEvents[idx]!;
        idx += 1;
        workingBricks = applyReplayEventToBricks(workingBricks, ev);
        setReplayBricks(workingBricks);
        setReplayStepIndex(idx);

        if (ev.kind === 'brick_placed') {
          markBrickJustPlaced(ev.brick.brickId);
          cozyAudio.playBrickSnap();
          const def = BRICK_CATALOG_BY_KIND[ev.brick.brickKind];
          addBurst({
            kind: 'snap',
            position: gridToWorldCenter(ev.brick.grid, def.footprint, ev.brick.rotation),
          });
        } else if (ev.kind === 'surprise_placed') {
          cozyAudio.playUnwrapSparkle();
          addBurst({ kind: 'sparkle', position: [0, 3.2, 0] });
        }

        replayTimerRef.current = setTimeout(tick, stepDelay);
      };

      replayTimerRef.current = setTimeout(tick, 450);
    },
    [stopReplayTimer, viewerSlot, pairKey, markBrickJustPlaced, addBurst],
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

  // WebSocket Live Co-Play Connection with Exponential Backoff Reconnect
  useEffect(() => {
    if (!plot || !viewerSlot) return;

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
      wsRef.current = ws;

      ws.onopen = () => {
        reconnectAttempt = 0;
        const currentPlot = plotRef.current;
        const acknowledgedSeq = currentPlot?.builders[viewerSlot]?.lastSeenSeq ?? 0;
        const hello: WsClientMessage = {
          type: 'hello',
          slot: viewerSlot,
          lastSeenSeq: acknowledgedSeq,
        };
        ws.send(JSON.stringify(hello));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as WsServerMessage;
          if (msg.type === 'snapshot') {
            setPlot(msg.plot);
            setOnlineSlots(msg.onlineSlots);
          } else if (msg.type === 'event_applied') {
            setPlot(msg.plot);
            for (const ev of msg.events) {
              if (ev.actorSlot !== viewerSlot) {
                if (ev.kind === 'brick_placed') {
                  markBrickJustPlaced(ev.brick.brickId);
                  cozyAudio.playBrickSnap();
                  const def = BRICK_CATALOG_BY_KIND[ev.brick.brickKind];
                  addBurst({
                    kind: 'snap',
                    position: gridToWorldCenter(ev.brick.grid, def.footprint, ev.brick.rotation),
                  });
                } else if (ev.kind === 'surprise_placed' || ev.kind === 'surprise_unwrapped') {
                  cozyAudio.playUnwrapSparkle();
                }
              }
            }
            void ackReplay(pairKey, viewerSlot, msg.plot.latestSeq).catch(() => {});
          } else if (msg.type === 'presence_update') {
            setOnlineSlots(msg.onlineSlots);
            const partnerSlot: BuilderSlot = viewerSlot === 'A' ? 'B' : 'A';
            setPartnerCursor(msg.cursors[partnerSlot] ?? null);
          } else if (msg.type === 'spot_ping') {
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
            const actorName =
              plotRef.current?.builders[msg.actorSlot]?.nickname ?? `Builder ${msg.actorSlot}`;
            const em: ActiveFloatingEmote = {
              emoteId: msg.emoteId,
              emote: msg.emote,
              actorName,
              createdAtMs: performance.now(),
            };
            setActiveEmotes((prev) => [...prev, em]);
            setTimeout(() => {
              setActiveEmotes((prev) => prev.filter((e) => e.emoteId !== em.emoteId));
            }, 3200);
          }
        } catch {
          // Ignore malformed WS message
        }
      };

      ws.onclose = () => {
        if (wsRef.current === ws) wsRef.current = null;
        if (!disposed) {
          reconnectAttempt += 1;
          const delay = Math.min(10000, 1000 * Math.pow(1.8, reconnectAttempt - 1));
          reconnectTimer = setTimeout(connect, delay);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [pairKey, viewerSlot, Boolean(plot), addBurst, markBrickJustPlaced]);

  const sendWs = useCallback((msg: WsClientMessage) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(msg));
    }
  }, []);

  const handleCursorMove = useCallback(
    (
      brickKind: BrickKind | null,
      grid: GridCoord | null,
      rotation: RotationDeg,
      targetId: string | null,
    ) => {
      if (!viewerSlot) return;
      const now = performance.now();
      if (now - lastCursorSentRef.current < 65) return; // ~15 Hz throttle
      lastCursorSentRef.current = now;
      sendWs({
        type: 'cursor_move',
        slot: viewerSlot,
        brickKind,
        grid,
        rotation,
        targetId,
      });
    },
    [viewerSlot, sendWs],
  );

  const handleExecuteCommand = useCallback(
    async (command: PlotCommand): Promise<{ ok: boolean; errorMessage?: string }> => {
      if (!viewerSlot) return { ok: false, errorMessage: 'Select a Builder slot first.' };
      try {
        const res = await executePlotCommand(pairKey, viewerSlot, command);
        setPlot(res.plot);
        for (const ev of res.emittedEvents) {
          if (ev.kind === 'brick_placed') {
            markBrickJustPlaced(ev.brick.brickId);
          }
        }
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          errorMessage: err instanceof Error ? err.message : 'Action could not be completed.',
        };
      }
    },
    [pairKey, viewerSlot, markBrickJustPlaced],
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
      setPlot(res.plot);
    },
    [pairKey, viewerSlot],
  );

  const pairUrl = useMemo(
    () => `${window.location.origin}/plot/${encodeURIComponent(pairKey)}`,
    [pairKey],
  );

  if (loading) {
    return (
      <div className="modal-backdrop">
        <div className="modal-card" style={{ textAlign: 'center' }}>
          <h2 className="modal-title">Warming up the gingerbread oven...</h2>
          <p className="helper-text">Opening your private Plot.</p>
        </div>
      </div>
    );
  }

  if (loadError || !plotMeta) {
    return (
      <div className="modal-backdrop">
        <div className="modal-card">
          <h2 className="modal-title">Pair Link Not Found</h2>
          <p className="error-text">{loadError ?? 'This Pair Link could not be opened.'}</p>
          <div className="modal-actions">
            <button type="button" className="btn btn-primary" onClick={onNavigateVillage}>
              Return to Snowy Village
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Zero-Login Onboarding: Slot B unclaimed -> warm join prompt
  if (!plot || !viewerSlot) {
    if (plotMeta.builders.A && !plotMeta.builders.B) {
      return (
        <JoinPartnerModal
          slotAName={plotMeta.builders.A.nickname}
          houseTitle={plotMeta.title}
          onClaimB={async (nickname) => {
            const claimed = await claimPlotSlot(pairKey, { slot: 'B', nickname });
            saveBuilderSlot(claimed.plot.plotId, claimed.slot);
            setViewerSlot(claimed.slot);
            setPlot(claimed.plot);
          }}
          onSelectExistingA={() => {
            void loadPlotForSlot('A');
          }}
        />
      );
    }

    // Both slots claimed on a fresh browser -> "Which Builder are you?" two-button picker (zero 3rd slot)
    if (plotMeta.builders.A && plotMeta.builders.B) {
      return (
        <ChooseBuilderModal
          houseTitle={plotMeta.title}
          builderA={plotMeta.builders.A}
          builderB={plotMeta.builders.B}
          onChoose={(slot) => {
            void loadPlotForSlot(slot);
          }}
        />
      );
    }

    return null;
  }

  const partnerSlot: BuilderSlot = viewerSlot === 'A' ? 'B' : 'A';
  const partnerOnline = onlineSlots.includes(partnerSlot);
  const partnerJoined = plot.builders.B !== null;
  const displayedBricks = isReplaying && replayBricks ? replayBricks : plot.placedBricks;

  return (
    <>
      <PlotWorkspace
        plot={plot}
        displayedBricks={displayedBricks}
        isNight={isNight}
        onToggleNight={onToggleNight}
        isMuted={isMuted}
        onToggleMute={onToggleMute}
        isSoloDemo={false}
        partnerOnline={partnerOnline}
        partnerCursor={partnerCursor}
        activePings={activePings}
        activeEmotes={activeEmotes}
        isReplaying={isReplaying}
        replayStepIndex={replayStepIndex}
        replayTotalSteps={replayQueue.length}
        canRewatchReplay={canRewatchReplay}
        onSkipReplay={() => finishReplay(plot.latestSeq)}
        onRewatchReplay={() => startReplaySequence(plot.placedBricks, replayQueue, plot.latestSeq)}
        showSaveLinkBanner={!partnerJoined && !saveBannerDismissed}
        onDismissSaveLinkBanner={() => {
          dismissSaveBanner(plot.plotId);
          setSaveBannerDismissed(true);
        }}
        onOpenShareModal={() => setShowShareModal(true)}
        onExecuteCommand={handleExecuteCommand}
        onUploadPhoto={handleUploadPhoto}
        onLoadPhotoUrl={handleLoadPhotoUrl}
        onTogglePublish={handleTogglePublish}
        onSendSpotPing={(grid, targetId) => {
          sendWs({ type: 'spot_ping', slot: viewerSlot, grid, targetId, label: 'Put one here!' });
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
          sendWs({ type: 'emote', slot: viewerSlot, emote });
        }}
        onCursorMove={handleCursorMove}
        onNavigateVillage={onNavigateVillage}
        justPlacedMap={justPlacedMap}
        bursts={bursts}
        onTriggerBurst={addBurst}
      />

      {showShareModal && (
        <SharePairLinkModal
          pairUrl={pairUrl}
          partnerJoined={partnerJoined}
          onClose={() => setShowShareModal(false)}
          onCopied={() => {}}
        />
      )}
    </>
  );
}
