import { useEffect, useRef } from 'react';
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
      <div className="leaf action" key={mine?.targetId ?? 'wait'}>
        {mine ? (
          held ? (
            <div className="holding">
              <Piece target={mine} />
              <strong>Tap the glow</strong>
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
