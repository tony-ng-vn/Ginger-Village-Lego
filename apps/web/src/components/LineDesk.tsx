import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Flag, Plus, TrainFront, Undo2, X } from 'lucide-react';
import { choices, departure, destination, lineCode, readLine } from '../lib/drawLine';
import { cozyAudio } from '../lib/audio';

interface DeskProps {
  initial?: number[];
  play: (path: number[]) => void;
  close: () => void;
}

export function LineDesk({ initial, play, close }: DeskProps) {
  const [path, setPath] = useState(initial ?? [departure]);
  const [entry, setEntry] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const desk = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const panel = desk.current!;
    panel.showModal();
    return () => panel.close();
  }, []);
  const code = lineCode(path);
  const open = choices(path);
  const points = path.map(n => (n % 5 * 20 + 10) + ',' + (Math.floor(n / 5) * 20 + 10)).join(' ');
  const change = (line: number[]) => {
    setCopied(false);
    setManual(false);
    setPath(line);
    if (line.at(-1) === destination) cozyAudio.playSpotPing();
    else cozyAudio.playTownNote((line.length - 1) % 21);
  };
  return <dialog ref={desk} className="line-desk" onCancel={close} aria-labelledby="desk-name">
    <button className="close-line" aria-label="Close designer" onClick={close}><X size={21} /></button>
    <div className="line-heading">
      <h2 id="desk-name">Make a line</h2>
      <p role="status">{code ? 'Give the code to a friend, or try it yourself.' :
        'Tap a gold spot to reach the red flag.'}</p>
    </div>
    <div className="line-paper" role="group" aria-label="Draw a railway">
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <polyline points={'0,70 ' + points} stroke="#513324" strokeWidth="5" />
        <polyline points={'0,70 ' + points} stroke="#ffe9b8" strokeWidth="3" />
        <polyline points={'0,70 ' + points} stroke="#7d3e25" strokeWidth="2.5" strokeDasharray=".9 2" />
      </svg>
      {Array.from({ length: 25 }, (_, cell) => {
        const index = path.indexOf(cell);
        const available = open.includes(cell);
        const back = index >= 0 && index < path.length - 1;
        const end = cell === destination;
        const label = (back ? 'Return to' : available ? 'Lay track at' : 'Square') +
          ' row ' + (Math.floor(cell / 5) + 1) + ', column ' + (cell % 5 + 1);
        return <button type="button" key={cell} data-cell={cell} disabled={!available && !back}
          aria-label={label + (end ? ', destination' : '')}
          onClick={() => change(back ? path.slice(0, index + 1) : [...path, cell])}>
          {end ? <span className="flag"><Flag /></span> : index === path.length - 1 ?
            <span className="engine"><TrainFront /></span> : available ? <span className="step"><Plus /></span> :
              back ? <span className="joint" /> : null}
        </button>;
      })}
    </div>
    <div className="line-tools">
      <div className="line-actions">
        <button disabled={path.length === 1} onClick={() => change(path.slice(0, -1))}><Undo2 size={18} />Undo</button>
        <button disabled={!code} onClick={() => play(path)}>Play line</button>
      </div>
      {code ? <div>
        <label htmlFor="share-code">Your line code</label>
        <div className="line-code">
          <input id="share-code" readOnly ref={field} value={code} onFocus={e => e.target.select()} />
          <button onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
            } catch {
              field.current?.select();
              setManual(true);
            }
          }}>{copied ? <Check size={16} /> : <Copy size={16} />}{copied ? 'Copied' : 'Copy'}</button>
        </div>
        {manual && <small role="status">Select Copy on your device.</small>}
      </div> : <form onSubmit={event => {
        event.preventDefault();
        const result = readLine(entry);
        if (result) play(result);
        else setInvalid(true);
      }}>
        <label htmlFor="enter-code">Enter a line code</label>
        <div className="line-code">
          <input id="enter-code" placeholder="GB-" autoComplete="off" maxLength={18} spellCheck={false}
            value={entry} onChange={e => { setEntry(e.target.value); setInvalid(false); }} />
          <button type="submit" disabled={!entry.trim()}>Open</button>
        </div>
        {invalid && <small role="alert">Check the letters and numbers after GB-.</small>}
      </form>}
    </div>
  </dialog>;
}
