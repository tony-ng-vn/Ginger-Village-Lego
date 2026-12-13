import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  BRICK_CATALOG_BY_KIND,
  type BlueprintTarget,
  type BuilderSlot,
  type getBuildStep,
} from '@gingerbread/domain';
import { portrait, subscribePortrait } from '../three/piecePrints';
import fullPieces from '../assets/full-pieces.json';
import type { Hand } from '../three/CarriedBrick';
import { cottage, type HousePlan } from '../lib/housePlans';
import { piecePuzzle, puzzleSize } from '../lib/puzzles';
import { cozyAudio } from '../lib/audio';

export type TakeBrick = (event: React.PointerEvent<HTMLDivElement>) => void;

export type FitAt = (x: number, y: number, own: BlueprintTarget, other: BlueprintTarget | null,
  aligned: boolean) => BlueprintTarget | null;

interface BookProps {
  plan?: HousePlan;
  hint?: string | null;
  onHelp?: (piece: BlueprintTarget) => void;
  fit?: React.RefObject<FitAt | null>;
  take?: React.Ref<TakeBrick>;
  hand: Hand;
  heart?: boolean;
  firstFire?: boolean;
  step: NonNullable<ReturnType<typeof getBuildStep>>;
  slot: BuilderSlot;
  partner: string | undefined;
  partnerHolding: boolean;
  partnerAway?: boolean;
  reconnecting?: boolean;
  placement?: 'checking' | 'retry';
  held: boolean;
  onPick: (piece: BlueprintTarget) => void;
  onInvite?: () => void;
}

// These pairs have distinct silhouettes even on a small screen.
const clues: Partial<Record<BlueprintTarget['brickKind'], string>> = {
  festive_rug: 'Find the flat square.',
  hearth_fireplace: 'Find the taller space against the back wall.',
  window_wall_long: 'Look along the side of the house.',
  window_wall: 'Look for the short space at the front.',
  roof_gable_peak: 'Find the long ridge.',
  brick_chimney: 'Look for the square on the roof.',
  pixel_snowman: 'Look for the wider space near the front.',
  snowy_pine_tree: 'Look for a narrow space beside the house.',
  yard_lantern: 'Find the little post on the right.',
  candy_mailbox: 'Look for the post near the path.',
  snow_bench: 'Look behind the cottage.',
  cozy_armchair: 'Find the chair by the front window.',
  mini_christmas_tree: 'Look beside the fireplace.',
  interior_candlestick: 'Find the single stud beside the fire.',
  cocoa_table: 'Find two studs by the right wall.',
};

export function fittingClue(step: BookProps['step'], slot: BuilderSlot) {
  if (!step.A || !step.B || step.A.brickKind === step.B.brickKind) return null;
  if (!clues[step.A.brickKind] || !clues[step.B.brickKind]) return null;
  return clues[step[slot]!.brickKind];
}

function Piece({ target }: { target: BlueprintTarget }) {
  const file = `${target.brickKind}_${target.defaultColorVariant}.webp`;
  const medium = fullPieces.includes(file) ? '' : `/pieces/216/${file} 216w, `;
  const current = useRef<HTMLCanvasElement>(null);
  // A local drawing can finish after the download fails, even while both players wait.
  const tile = useSyncExternalStore(subscribePortrait, () => portrait(target));
  useLayoutEffect(() => {
    if (!tile) return;
    current.current?.getContext('2d')?.putImageData(tile, 0, 0);
  }, [tile]);
  if (tile) return <canvas ref={current} width={tile.width} height={tile.height}
    role="img" aria-label={BRICK_CATALOG_BY_KIND[target.brickKind].label} />;
  return (
    <img
      sizes="(max-height: 560px) 58px, clamp(82px, 12vh, 118px)"
      srcSet={`/pieces/144/${file} 144w, ${medium}/pieces/${file} 288w`}
      src={`/pieces/${file}`}
      alt={BRICK_CATALOG_BY_KIND[target.brickKind].label}
      draggable={false}
    />
  );
}

export function BuildingBook({
  plan = cottage,
  hint,
  onHelp,
  take,
  fit,
  hand,
  heart,
  firstFire,
  step,
  slot,
  partner,
  partnerHolding,
  partnerAway = false,
  reconnecting = false,
  placement,
  held,
  onPick,
  onInvite,
}: BookProps) {
  const mine = step[slot];
  const theirs = step[slot === 'A' ? 'B' : 'A'];
  const [missed, setMissed] = useState<string[]>([]);
  const [sent, setSent] = useState(false);
  const puzzle = mine && !held ? piecePuzzle(plan, step.number, mine) : null;
  const helping = onHelp && theirs && partner && !partnerAway && !partnerHolding && puzzleSize(plan, step.number) > 0;
  const revealed = Boolean(mine && (hint === mine.targetId || missed.length >= 2));
  const completedPages = step.number - (mine && theirs ? 1 : .5);
  const pickup = useRef<HTMLButtonElement>(null);
  const press = useRef<{ x: number; y: number; pointerId: number } | null>(null);
  const [drag, setDrag] = useState(false);
  const aligned = useRef<HTMLButtonElement | null>(null);
  const matching = fittingClue(step, slot);

  function placementHint() {
    if (reconnecting) return 'Hold on';
    if (placement === 'checking') return 'Checking...';
    if (matching) return 'Match the shape';
    if (drag) return 'Drop on the glow';
    return placement === 'retry' ? 'Tap again' : 'Tap the glow';
  }

  function partnerAction() {
    if (!mine) return heart ? 'Your half is ready.' : 'Your part is in.';
    if (held && (reconnecting || placement === 'retry')) return 'Still in hand.';
    if (reconnecting || !partner) return 'One piece each.';
    if (!theirs) return `${partner} is ready.`;
    if (partnerAway) return heart ? 'One half each.' : 'You can place yours.';
    if (partnerHolding) {
      return heart ? `${partner} is holding their half.` : `${partner} has a piece in hand.`;
    }
    if (firstFire && !held) return 'The fire is lit.';
    return heart ? 'One half each.' : `Building with ${partner}.`;
  }

  const release = useCallback(() => {
    if (aligned.current) delete aligned.current.dataset.aligned;
    aligned.current = null;
    if (hand.current && press.current) hand.current.releasedAt = performance.now();
    setDrag(false);
    press.current = null;
  }, [hand]);

  const cancelDrag = useCallback(() => {
    if (!press.current) return;
    // Preserve the pickup, but a delayed pointer-up must not place the brick.
    release();
    hand.current = null;
  }, [hand, release]);

  useEffect(() => {
    const pause = () => { if (document.hidden) cancelDrag(); };
    window.addEventListener('pagehide', cancelDrag);
    document.addEventListener('visibilitychange', pause);
    return () => {
      window.removeEventListener('pagehide', cancelDrag);
      document.removeEventListener('visibilitychange', pause);
    };
  }, [cancelDrag]);

  useEffect(() => {
    release();
    hand.current = null;
  }, [mine, hand, release]);

  function fitAt(x: number, y: number) {
    if (!mine) return null;
    const target = fit?.current?.(x, y, mine, matching ? theirs ?? null : null, Boolean(aligned.current));
    if (target) {
      return document.querySelector<HTMLButtonElement>(`button[data-fit="${target.targetId}"]`);
    }
    return document.elementFromPoint(x, y)?.closest<HTMLButtonElement>('button[data-fit]') ?? null;
  }

  useLayoutEffect(() => {
    if (document.activeElement === document.body) pickup.current?.focus({ preventScroll: true });
  }, [mine, held]);

  const leaf = useRef<HTMLDivElement>(null);
  const begin = (event: React.PointerEvent<HTMLElement>) => {
    if (!leaf.current || !mine || press.current || event.button !== 0 || !event.isPrimary) return;
    const { clientX: x, clientY: y, pointerId } = event;
    press.current = { x, y, pointerId };
    hand.current = {
      x, y, dragged: false, aligned: false, releasedAt: null,
      bookTop: leaf.current.getBoundingClientRect().top,
    };
    // Capture on the page because the loose piece disappears on contact.
    leaf.current.setPointerCapture(pointerId);
    if (!held) onPick(mine);
  };
  useImperativeHandle(take, () => begin);

  return (
    <section className="book hud-interactive" data-seat={slot} aria-label="Building instructions" aria-live="polite">
      <div className={puzzle ? "leaf puzzle-clue" : "leaf"} key={step.number}>
        <span className="step" data-testid="book-step">
          Step {step.number} of {step.total}
        </span>
        {puzzle && mine ? (
          puzzle.picture
            ? <div className="sample"><Piece target={mine} /><strong>Find this piece</strong></div>
            : <h2>{puzzle.clue}</h2>
        ) : <h2>{step.title}</h2>}
        <div className="book-edge" aria-hidden="true">
          <div style={{ width: (100 * completedPages / step.total) + '%' }} />
        </div>
        {helping ? (
          <button className="help-piece" disabled={sent} onClick={() => {
            onHelp(theirs);
            setSent(true);
          }}>{sent ? 'Hint sent' : 'Help ' + partner}</button>
        ) : <span className="partner-action">{partnerAction()}</span>}
      </div>
      <div
        className="leaf action"
        key={mine?.targetId ?? 'wait'}
        ref={leaf}
        onPointerDown={puzzle ? undefined : begin}
        onPointerMove={(event) => {
          if (!mine || press.current?.pointerId !== event.pointerId || !hand.current) return;
          const x = event.clientX;
          const y = event.clientY;
          if (!drag && Math.hypot(x - press.current.x, y - press.current.y) < 7) return;
          const hit = fitAt(x, y);
          const spot = hit?.dataset.fit === mine.targetId ? hit : null;
          if (spot !== aligned.current) {
            if (aligned.current) delete aligned.current.dataset.aligned;
            aligned.current = spot;
            if (spot) {
              spot.dataset.aligned = 'true';
              cozyAudio.playContact('align');
            }
          }
          hand.current.dragged = true;
          hand.current.x = x;
          hand.current.y = y;
          hand.current.aligned = Boolean(spot);
          if (!drag) setDrag(true);
        }}
        onPointerUp={(event) => {
          if (!mine || press.current?.pointerId !== event.pointerId || !hand.current) return;
          if (drag) {
            const hit = fitAt(event.clientX, event.clientY);
            if (hit) hit.click();
            else cozyAudio.playContact('miss');
          }
          release();
        }}
        onLostPointerCapture={cancelDrag}
        onPointerCancel={cancelDrag}
      >
        {puzzle && mine ? (
          <div className="piece-puzzle" role="group" aria-label="Choose a piece">
            {puzzle.choices.map(t => (
              <button key={t.targetId} type="button" className="piece-choice"
                disabled={missed.includes(t.targetId)}
                data-hint={revealed && t === mine}
                aria-description={revealed && t === mine ? 'Try this piece' : undefined}
                onPointerDown={t === mine ? event => begin(event) : undefined}
                onClick={() => {
                  if (t === mine) onPick(mine);
                  else {
                    cozyAudio.playContact('miss');
                    setMissed(prev => [...prev, t.targetId]);
                  }
                }}><Piece target={t} /></button>
            ))}
            <strong>{revealed ? BRICK_CATALOG_BY_KIND[mine.brickKind].label : missed.length ? 'Try again' : 'Pick one'}</strong>
          </div>
        ) : mine ? (
          held ? (
            <div className="holding">
              <Piece target={mine} />
              <strong>{placementHint()}</strong>
            </div>
          ) : (
            <button
              ref={pickup}
              type="button"
              className="pickup"
              data-testid="pick-brick"
              onClick={() => onPick(mine)}
            >
              <Piece target={mine} />
              <strong>Pick up</strong>
            </button>
          )
        ) : (
          <div data-testid="waiting" className="waiting">
            {theirs && <Piece target={theirs} />}
            {partner ? (
              <strong>{partner}&apos;s turn</strong>
            ) : (
              <button className="invite" onClick={onInvite}>
                Invite a partner
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
