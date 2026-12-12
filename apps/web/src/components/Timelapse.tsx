import { useEffect, useRef, useState, type RefObject } from 'react';
import type { PlacedBrick } from '@gingerbread/domain';
import { useReducedMotion } from '../lib/useReducedMotion';
import { cozyAudio } from '../lib/audio';
import '../styles/film.css';

function videoFormat() {
  if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) return;
  // Some browsers default to VP9 even inside MP4. Prefer a phone-friendly H.264 movie.
  return ['video/mp4;codecs=avc3.4d002a', 'video/mp4;codecs=avc1.4d002a', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp8', 'video/webm']
    .find(type => MediaRecorder.isTypeSupported(type));
}

function stop(recorder?: MediaRecorder) {
  if (!recorder) return;
  if (recorder.state !== 'inactive') recorder.stop();
  recorder.stream.getTracks().forEach(track => track.stop());
}

export function Timelapse({ bricks, canvas, onFrame, onClose }: {
  bricks: readonly PlacedBrick[];
  canvas: RefObject<HTMLDivElement>;
  onFrame: (pieces: readonly PlacedBrick[]) => void;
  onClose: () => void;
}) {
  // A partner can still decorate during playback. Keep one cut until we close it.
  const [shots] = useState(() => [...bricks].sort((a, b) => a.placedAtSeq - b.placedAtSeq));
  const [index, setIndex] = useState(0);
  const still = useReducedMotion();
  const [playing, setPlaying] = useState(!still);
  const [mime] = useState(videoFormat);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const recording = useRef<MediaRecorder>();
  const atEnd = index === shots.length;

  function cancelSave() {
    const active = recording.current;
    recording.current = undefined;
    stop(active);
  }

  useEffect(() => {
    const hide = () => {
      if (!document.hidden) return;
      setPlaying(false);
      if (recording.current) {
        cancelSave();
        setSaving(false);
        setMessage('Save paused. Try again with this tab open.');
      }
    };
    document.addEventListener('visibilitychange', hide);
    return () => {
      document.removeEventListener('visibilitychange', hide);
      cancelSave();
    };
  }, []);

  useEffect(() => {
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [onClose]);

  useEffect(() => {
    onFrame(shots.slice(0, index));
  }, [index, shots, onFrame]);

  useEffect(() => {
    if (!playing) return;
    const last = shots[index - 1];
    const pair = last?.brickKind === 'heart_right' || last?.brickKind === 'heart_left';
    const milestone = pair && !shots[index]?.brickKind.startsWith('heart_') ||
      last?.brickKind === 'rooftop_gumdrop' && shots[index]?.brickKind !== 'rooftop_gumdrop';
    if (milestone) cozyAudio.playWindowChord();
    else if (index && index % 8 === 0) cozyAudio.playContact('snap', 2, { variant: index });
    // Playback uses placement order. A night between two turns costs the same as a second.
    const delay = atEnd ? 1450 : !index ? 420 : milestone ? 760 : Math.max(35, 15300 / shots.length);
    const timer = window.setTimeout(() => {
      if (atEnd) {
        setPlaying(false);
        stop(recording.current);
      } else setIndex(index + 1);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [playing, index, shots, atEnd, saving]);

  function save() {
    const scene = canvas.current?.querySelector('canvas');
    if (!scene || !mime || saving) return;
    let stream: MediaStream | undefined;
    try {
      // Only the game canvas goes into the movie. No microphone or browser UI.
      stream = scene.captureStream(24);
      const recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4500000 });
      const parts: Blob[] = [];
      recorder.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      recorder.onerror = () => {
        if (recording.current !== recorder) return;
        cancelSave();
        setSaving(false);
        setMessage('Video unavailable. You can still watch here.');
      };
      recorder.onstop = () => {
        if (recording.current !== recorder) return;
        recording.current = undefined;
        setSaving(false);
        if (!parts.length) {
          setMessage('Could not save this video.');
          return;
        }
        const url = URL.createObjectURL(new Blob(parts, { type: mime }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'our-house.' + (mime.startsWith('video/mp4') ? 'mp4' : 'webm');
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 30000);
      };
      recording.current = recorder;
      setMessage('');
      setIndex(0);
      setSaving(true);
      setPlaying(true);
    } catch {
      stream?.getTracks().forEach(track => track.stop());
      setMessage('Video unavailable. You can still watch here.');
    }
  }

  useEffect(() => {
    if (!saving) return;
    // Let the empty lot render before we open the recorder.
    const timer = window.setTimeout(() => {
      try { recording.current?.start(); }
      catch {
        cancelSave();
        setSaving(false);
        setMessage('Video unavailable. You can still watch here.');
      }
    }, 140);
    return () => window.clearTimeout(timer);
  }, [saving]);

  return (
    <section className="film-controls hud-interactive" aria-label="Build timelapse">
      <div>
        <strong>Our house</strong>
        <span>{index} of {shots.length} pieces</span>
      </div>
      <input type="range" aria-label="Bricks in view" min={0} max={shots.length} value={index}
        disabled={saving} onChange={e => { setPlaying(false); setIndex(e.target.valueAsNumber); }} />
      <div>
        <button autoFocus disabled={saving} onClick={() => {
          if (atEnd) setIndex(0);
          setPlaying(atEnd || !playing);
        }}>{atEnd ? 'Replay' : playing ? 'Pause' : 'Play'}</button>
        {mime && <button disabled={saving} onClick={save}>{saving ? 'Saving...' : 'Save video'}</button>}
        <button onClick={onClose}>{saving ? 'Cancel' : 'Close'}</button>
      </div>
      {message && <span role="status">{message}</span>}
    </section>
  );
}
