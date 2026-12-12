import { useEffect, useRef, useState } from 'react';
import {
  BRICK_CATALOG_BY_KIND,
  type BlueprintTarget,
  type BuilderSlot,
  type getBuildStep,
} from '@gingerbread/domain';

interface BookProps {
  step: NonNullable<ReturnType<typeof getBuildStep>>;
  slot: BuilderSlot;
  partner: string | undefined;
  partnerHolding: boolean;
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
};

export function fittingClue(step: BookProps['step'], slot: BuilderSlot) {
  if (!step.A || !step.B || step.A.brickKind === step.B.brickKind) return null;
  if (!clues[step.A.brickKind] || !clues[step.B.brickKind]) return null;
  return clues[step[slot]!.brickKind];
}

function Piece({ target }: { target: BlueprintTarget }) {
  return (
    <img
      src={`/pieces/${target.brickKind}_${target.defaultColorVariant}.webp`}
      alt={BRICK_CATALOG_BY_KIND[target.brickKind].label}
      draggable={false}
    />
  );
}

export function BuildingBook({
  step,
  slot,
  partner,
  partnerHolding,
  held,
  onPick,
  onInvite,
}: BookProps) {
  const mine = step[slot];
  const theirs = step[slot === 'A' ? 'B' : 'A'];
  const pickup = useRef<HTMLButtonElement>(null);
  const press = useRef<{ x: number; y: number } | null>(null);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const matching = fittingClue(step, slot);

  function release() {
    setDrag(null);
    press.current = null;
  }

  useEffect(release, [mine]);

  useEffect(() => {
    if (document.activeElement === document.body) pickup.current?.focus({ preventScroll: true });
  }, [mine, held]);

  return (
    <section className="book hud-interactive" aria-label="Building instructions" aria-live="polite">
      <div className="leaf">
        <span className="step" data-testid="book-step">
          Step {step.number} of {step.total}
        </span>
        <h2>{step.title}</h2>
        {mine && (
          <span className="partner-action">
            {!partner
              ? 'One piece each.'
              : !theirs
                ? `${partner} is ready.`
                : partnerHolding
                  ? `${partner} has a piece in hand.`
                  : `Building with ${partner}.`}
          </span>
        )}
        {!mine && <span className="partner-action">Your part is in.</span>}
      </div>
      <div
        className="leaf action"
        key={mine?.targetId ?? 'wait'}
        onPointerDown={(event) => {
          if (!mine || event.button !== 0 || !event.isPrimary) return;
          press.current = { x: event.clientX, y: event.clientY };
          // The page owns the pointer while the pickup button turns into an illustration.
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!mine || !press.current || !event.isPrimary) return;
          const x = event.clientX;
          const y = event.clientY;
          if (!drag && Math.hypot(x - press.current.x, y - press.current.y) < 7) return;
          if (!held) onPick(mine);
          setDrag({ x, y });
        }}
        onPointerUp={(event) => {
          if (!mine || !press.current || !event.isPrimary) return;
          if (!held) onPick(mine);
          if (drag) {
            const hit = document.elementFromPoint(event.clientX, event.clientY);
            hit?.closest<HTMLButtonElement>('button[data-fit]')?.click();
          }
          release();
        }}
        onLostPointerCapture={release}
        onPointerCancel={release}
      >
        {mine && drag && (
          <div aria-hidden className="carried" style={{ left: drag.x, top: drag.y }}>
            <Piece target={mine} />
          </div>
        )}
        {mine ? (
          held ? (
            <div className="holding">
              <Piece target={mine} />
              <strong>{matching ? 'Match the shape' : drag ? 'Drop on the glow' : 'Tap the glow'}</strong>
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
