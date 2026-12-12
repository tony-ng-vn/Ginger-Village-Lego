import { useEffect, useLayoutEffect, useRef } from 'react';
import {
  BRICK_CATALOG,
  BRICK_CATALOG_BY_KIND,
  type BrickKind,
  type RotationDeg,
} from '@gingerbread/domain';
import tiles from '../assets/decorations.json';
import { cozyAudio } from '../lib/audio';
import '../styles/decoration.css';

type Tool = 'build' | 'recolor' | 'remove';

export interface DecorationDrag {
  move: (x: number, y: number, bookTop: number) => void;
  drop: (x: number, y: number) => void;
  cancel: () => void;
}

interface Props {
  drag: React.RefObject<DecorationDrag>;
  kind: BrickKind;
  color: string;
  rotation: RotationDeg;
  tool: Tool;
  onChoose: (kind: BrickKind) => void;
  onColor: (color: string) => void;
  onRotate: () => void;
  onTool: (tool: Tool) => void;
  onDone: () => void;
}

const yard: BrickKind[] = [
  'gift_pile', 'snowy_pine_tree', 'pixel_snowman', 'candy_mailbox', 'yard_lantern',
  'peppermint_candy_cane', 'snow_bench', 'chocolate_fence', 'butter_brick',
];
const pieces = [
  ...yard.map(kind => BRICK_CATALOG_BY_KIND[kind]),
  ...BRICK_CATALOG.filter(piece => !yard.includes(piece.brickKind) && piece.availableInFreeRemix),
];

// The sheet holds 12 by 17 renders. The index stays stable when we reorder the tray.
function tilePosition(kind: BrickKind, color: string) {
  const colors: Record<string, number> = tiles[kind];
  const index = colors[color] ?? colors[BRICK_CATALOG_BY_KIND[kind].defaultColorVariant]!;
  return `${index % 12 * 100 / 11}% ${Math.floor(index / 12) * 100 / 16}%`;
}

export function DecorationBook({ drag, kind, color, rotation, tool, onChoose, onColor, onRotate, onTool, onDone }: Props) {
  const book = useRef<HTMLElement>(null);
  const press = useRef<{ id: number; x: number; y: number; top: number } | null>(null);
  const lifted = useRef(false);
  useEffect(() => {
    function stop() {
      press.current = null;
      drag.current?.cancel();
    }
    window.addEventListener('pagehide', stop);
    window.addEventListener('blur', stop);
    return () => {
      stop();
      window.removeEventListener('pagehide', stop);
      window.removeEventListener('blur', stop);
    };
  }, [drag]);
  const selected = useRef<HTMLButtonElement>(null);
  const active = BRICK_CATALOG_BY_KIND[kind];
  useLayoutEffect(() => {
    selected.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [kind]);

  function pick(next: BrickKind) {
    const { w, d } = BRICK_CATALOG_BY_KIND[next].footprint;
    cozyAudio.playContact('pickup', w * d);
    if (next !== kind || tool === 'remove') onChoose(next);
  }

  return (
    <section ref={book} className="book decoration-book hud-interactive" aria-label="Decorate together">
      <div className="leaf decoration-details">
        <div aria-live="polite">
          <h2>{tool === 'remove' ? 'Tap a decoration to put it away.' :
            tool === 'recolor' ? 'Tap a piece to recolor it.' : active.label}</h2>
          {tool === 'build' && <span>Tap the snow to place it.</span>}
        </div>
        {tool !== 'remove' && (
          <div className="decoration-colors" role="group" aria-label="Colors">
            {active.colorVariants.map(variant => (
              <button
                key={variant.key}
                type="button"
                aria-label={variant.label}
                aria-pressed={color === variant.key}
                title={variant.label}
                onClick={() => {
                  cozyAudio.playRotateTick();
                  onColor(variant.key);
                }}
              >
                <span style={{ backgroundColor: variant.primaryHex }} />
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="leaf decoration-kit">
        <div
          className="decoration-rail"
          role="group"
          aria-label="Pieces"
          onWheel={event => {
            if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
              event.currentTarget.scrollLeft += event.deltaY;
            }
          }}
        >
          {pieces.map(({ brickKind, label, defaultColorVariant }, i) => {
            const current = kind === brickKind;
            return (
              <button
                key={brickKind}
                type="button"
                data-testid={`kit-brick-${brickKind}`}
                aria-label={label}
                aria-pressed={current}
                title={label}
                tabIndex={current ? 0 : -1}
                ref={current ? selected : undefined}
                onPointerDown={event => {
                  if (!event.isPrimary || event.button !== 0) return;
                  lifted.current = false;
                  if (tool !== 'build' || !book.current) return;
                  press.current = {
                    id: event.pointerId, x: event.clientX, y: event.clientY,
                    top: book.current.getBoundingClientRect().top,
                  };
                  event.currentTarget.setPointerCapture(event.pointerId);
                }}
                onPointerMove={event => {
                  const start = press.current;
                  if (start?.id !== event.pointerId) return;
                  if (!lifted.current) {
                    // Leave a sideways swipe to the native scrolling strip.
                    if (start.y - event.clientY < Math.max(7, Math.abs(start.x - event.clientX))) return;
                    lifted.current = true;
                    pick(brickKind);
                  }
                  drag.current?.move(event.clientX, event.clientY, start.top);
                }}
                onPointerUp={event => {
                  const start = press.current;
                  if (start?.id !== event.pointerId) return;
                  press.current = null;
                  if (!lifted.current) return;
                  if (event.clientY >= start.top) drag.current?.cancel();
                  else drag.current?.drop(event.clientX, event.clientY);
                }}
                onLostPointerCapture={event => {
                  if (press.current?.id !== event.pointerId) return;
                  press.current = null;
                  drag.current?.cancel();
                }}
                onClick={event => {
                  if (!lifted.current || event.detail === 0) pick(brickKind);
                }}
                onKeyDown={event => {
                  if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
                  event.preventDefault();
                  const shift = event.key === 'ArrowRight' ? 1 : -1;
                  const next = (i + shift + pieces.length) % pieces.length;
                  const buttons = event.currentTarget.parentElement!.children;
                  (buttons[next] as HTMLButtonElement).focus();
                  pick(pieces[next]!.brickKind);
                }}
              >
                <span style={{ backgroundPosition: tilePosition(brickKind, current ? color : defaultColorVariant) }} />
              </button>
            );
          })}
        </div>
        <div className="decoration-tools">
          <button type="button" data-testid="rotate-brick-btn" onClick={onRotate}
            disabled={tool !== 'build'} title="Rotate 90 degrees with R">
            Rotate{rotation > 0 && ` ${rotation}`}
          </button>
          <button type="button" data-testid="recolor-mode-btn" aria-pressed={tool === 'recolor'}
            onClick={() => onTool(tool === 'recolor' ? 'build' : 'recolor')}>Recolor</button>
          <button type="button" data-testid="remove-mode-btn" aria-pressed={tool === 'remove'}
            onClick={() => onTool(tool === 'remove' ? 'build' : 'remove')}>Remove</button>
          <button type="button" className="finish" onClick={onDone}>Done</button>
        </div>
      </div>
    </section>
  );
}
