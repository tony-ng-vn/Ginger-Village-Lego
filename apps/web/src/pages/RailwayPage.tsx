import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Gift, Lightbulb, PencilLine, RotateCcw, TrainFront, Volume2, VolumeX } from 'lucide-react';
import { LineDesk } from '../components/LineDesk';
import { lineCode, puzzle } from '../lib/drawLine';
import { CanvasErrorBoundary } from '../components/CanvasErrorBoundary';
import { deliveries, districts, recordDelivery } from '../lib/album';
import { cozyAudio } from '../lib/audio';
import { connections, nextTurn, route, stations, type Station } from '../lib/railway';
import { useReducedMotion } from '../lib/useReducedMotion';
import { RailwayScene, boardAspect, tileRect, type Phase } from '../three/RailwayScene';
import { visitors } from '../three/WinterVisitor';
import '../styles/railway.css';

const sides = ['north', 'east', 'south', 'west'];

// Keep the controls and puzzle available on devices that cannot start WebGL.
function PaperMap({ stop, turns, visited, phase, arrive }: {
  stop: Station; turns: number[]; visited: number[]; phase: Phase; arrive: () => void;
}) {
  useEffect(() => { if (phase === 'riding') arrive(); }, [phase, arrive]);
  return <div className="paper-map" aria-hidden="true">
    <span style={tileRect(-1, stop.start)}><TrainFront /></span>
    <span style={tileRect(5, stop.end)}><Gift /></span>
    {stop.tiles.map(t => <span key={t.id} style={tileRect(t.x, t.z)}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none">
        <path transform={'rotate(' + turns[t.id]! * 90 + ' 50 50)'}
          d={t.bend ? 'M50 0 A50 50 0 0 0 100 50' : 'M50 0 V100'}
          stroke={visited.includes(t.id) ? '#b94a1e' : '#283445'} fill="none" strokeWidth="15" />
      </svg>
    </span>)}
  </div>;
}

export default function RailwayPage({ muted, toggleMute }: { muted: boolean; toggleMute: () => void }) {
  const [done, setDone] = useState(deliveries);
  const [level, setLevel] = useState(() => Math.max(0, done.indexOf(false)));
  const [editing, setEditing] = useState(false);
  const [custom, setCustom] = useState<number[]>();
  const [trip, setTrip] = useState(0);
  useEffect(() => {
    const previous = document.title;
    document.title = 'Gingerbread Express | Gingerbread Village';
    return () => { document.title = previous; cozyAudio.silence(); };
  }, []);
  const complete = useCallback(() => {
    if (custom) return;
    recordDelivery(level);
    setDone(prev => prev.map((value, i) => i === level || value));
  }, [level, custom]);
  const stop = useMemo(() => custom ? puzzle(custom) : stations[level]!, [custom, level]);
  const still = useReducedMotion();
  const [turns, setTurns] = useState(() => stop.tiles.map(t => t.turn));
  const [phase, setPhase] = useState<Phase>('building');
  const [wide, setWide] = useState(false);
  const [hint, setHint] = useState<number | undefined>(level === 0 ? nextTurn(stop, turns) : undefined);
  const { visited, arrived } = useMemo(() => route(stop, turns), [stop, turns]);
  const stage = useRef<HTMLDivElement>(null);
  const sent = useRef(-1);
  const arrive = useCallback(() => {
    if (sent.current >= trip) return;
    sent.current = trip;
    setPhase('delivered');
    complete();
    cozyAudio.playUnwrapSparkle();
  }, [complete, trip]);
  const riding = phase === 'riding';
  const delivered = phase === 'delivered';
  const showHint = (id: number | undefined) => {
    setHint(id);
    if (id !== undefined) stage.current?.querySelector<HTMLButtonElement>('[data-rail="' + id + '"]')?.focus();
  };
  const turn = (id: number) => {
    if (phase !== 'building') return;
    cozyAudio.unlock();
    const changed = turns.map((value, i) => i === id ? value + 1 : value);
    const connected = route(stop, changed);
    if (connected.arrived) cozyAudio.playSpotPing();
    else if (connected.visited.length > visited.length) cozyAudio.playTownNote(connected.visited.length % 21);
    else cozyAudio.playRotateTick();
    setTurns(changed);
    if (hint !== undefined) setHint(nextTurn(stop, changed) === hint ? hint : undefined);
  };
  const scene = { stop, turns, visited, phase, arrive };
  const fallback = <PaperMap {...scene} />;
  const animal = visitors[level]!;
  const marker = hint === undefined ? undefined : stop.tiles[hint];
  const status = delivered ? 'The ' + animal + ' got a present!' + (!custom && done.every(Boolean) ? ' All eight are home.' : '') :
    riding ? 'Next stop, ' + districts[level]!.name + '!' :
    arrived ? 'The tracks join up. All aboard!' :
    !marker ? 'Join the gold track to the ' + animal + '.' : level === 0 ? 'Turn the marked track to join the rails.' :
    'Turn row ' + (marker.z + 1) + ', column ' + (marker.x + 1) + ' clockwise.';
  useEffect(() => { if (still && riding) arrive(); }, [still, riding, arrive]);
  const go = (i: number, path?: number[]) => {
    const target = path ? puzzle(path) : stations[i]!;
    setCustom(path);
    setEditing(false);
    const start = target.tiles.map(t => t.turn);
    setTurns(start);
    setHint(!path && i === 0 ? nextTurn(target, start) : undefined);
    setLevel(i);
    setTrip(n => n + 1);
    setPhase('building');
  };
  return <main className="railway">
    <nav aria-label="Gingerbread Express">
      <a href="/village?town"><ArrowLeft size={18} />Our town</a>
      <span>Gingerbread Express</span>
      <div className="rail-options">
        <button className="make-line" aria-label="Make a line" disabled={riding} onClick={() => setEditing(true)}>
          <PencilLine size={17} />Make a line
        </button>
        <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={toggleMute}>
          {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
        </button>
      </div>
    </nav>
    <section className="rail-table">
      <header className="rail-destination">
        <p>{custom ? lineCode(custom) : `Delivery ${level + 1} of ${stations.length}`}</p>
        <h1>{custom ? 'Custom line' : districts[level]!.name}</h1>
        <div role="status" aria-live="polite">{status}</div>
      </header>
      <div ref={stage} className="rail-board" style={{ aspectRatio: boardAspect }}
        role="group" aria-label="Railway tracks">
        <CanvasErrorBoundary fallback={fallback}>
          <RailwayScene editing={editing} trip={trip} {...scene} level={level} wide={wide} />
        </CanvasErrorBoundary>
        {phase === 'building' && stop.tiles.map(tile => {
          const { x, z, id } = tile;
          const ports = connections(tile, turns[id]!).map(direction => sides[direction]).join(' to ');
          return <button type="button" key={id} style={tileRect(x, z)} className="rail-hit" data-rail={id}
            aria-label={'Turn row ' + (z + 1) + ', column ' + (x + 1) + ', ' + ports +
              (visited.includes(id) ? ', connected to train' : '')}
            data-hint={hint === id || undefined} onClick={() => turn(id)}
            onKeyDown={event => {
              const side = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(event.key);
              if (side < 0) return;
              event.preventDefault();
              for (let n = 1; n < 5; n++) {
                const col = x + [0, 1, 0, -1][side]! * n;
                const row = z + [-1, 0, 1, 0][side]! * n;
                if (col < 0 || col >= 5 || row < 0 || row >= 5) break;
                const target = stop.cells.get(row * 5 + col);
                if (target === undefined) continue;
                stage.current?.querySelector<HTMLButtonElement>('[data-rail="' + target + '"]')?.focus();
                break;
              }
            }}>
            {hint === id && <RotateCcw size={19} aria-hidden="true" />}
          </button>;
        })}
      </div>
      <footer className="rail-controls">
        {phase === 'building' && <button onClick={() => {
          setTurns(stop.tiles.map(t => t.turn));
          setHint(undefined);
        }}><RotateCcw size={18} />Reset</button>}
        {riding && !still && <button onClick={() => setWide(value => !value)}>{wide ? 'Ride along' : 'Wide view'}</button>}
        <button className="rail-go" disabled={!arrived} onClick={() => {
          if (delivered) {
            if (custom) go(level, custom);
            else go((level + 1) % stations.length);
          }
          else if (riding) arrive();
          else {
            cozyAudio.unlock();
            cozyAudio.playTrainWhistle();
            setPhase('riding');
          }
        }}>
          {delivered ? <Check size={20} /> : <TrainFront size={20} />}
          {delivered ? custom || level === stations.length - 1 ? 'Ride again' : 'Next stop' : riding ? 'Skip ride' : 'Send train'}
        </button>
        {phase === 'building' && <button disabled={arrived} onClick={() => showHint(nextTurn(stop, turns))}>
          <Lightbulb size={18} />Hint
        </button>}
      </footer>
      {custom ? <button disabled={riding} onClick={() => go(level)}>Town routes</button> :
      <div className="rail-stops" role="group" aria-label="Destinations">
        {districts.map((d, i) => <button key={d.name} onClick={() => go(i)}
          aria-label={d.name + (done[i] ? ', delivered' : '')} title={d.name} disabled={riding || (!done[i] && i > 0 && !done[i - 1])}
          aria-current={level === i ? 'step' : undefined}>
          <span>{done[i] ? <Check size={15} strokeWidth={3} /> : i + 1}</span>
        </button>)}
      </div>}
    </section>
    {editing && <LineDesk initial={custom} close={() => setEditing(false)} play={path => go(level, path)} />}
  </main>;
}
