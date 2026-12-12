import bankUrl from '../assets/brick-foley.wav?url';
import { recordedTake, type Contact } from './brickFeedback';

function savedMute() {
  try {
    return window.localStorage.getItem('ginger-sound') === 'off';
  } catch {
    return false;
  }
}

type WebAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

// Gentle winter music-box melody (MIDI notes -> Hz)
const MUSIC_BOX_NOTES: readonly (number | null)[] = [
  76, 79, 84, null, 83, 79, 76, null,
  74, 79, 83, null, 81, 79, 74, null,
  72, 76, 79, 84, 86, 84, 79, null,
  77, 81, 84, 79, 76, null, 72, null,
];

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = savedMute();
  private readonly variations = new Map<Contact, number>();
  private recordings: AudioBuffer | null = null;
  private loading = false;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private stepIndex = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ?? (window as WebAudioWindow).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor({ latencyHint: 'interactive' });
      } catch {
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async preload(): Promise<void> {
    if (this.loading || this.recordings || typeof OfflineAudioContext === 'undefined') return;
    this.loading = true;
    try {
      const response = await fetch(bankUrl);
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      this.recordings = await new OfflineAudioContext(1, 1, 44100).decodeAudioData(data);
    } catch {
      // A missing sound must never interrupt a move or play late over the next one.
    } finally {
      this.loading = false;
    }
  }

  public unlock(): void {
    this.ensureContext();
    void this.preload();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): boolean {
    this.muted = nextMuted;
    if (this.muted) {
      this.stopMusicBox();
    } else {
      this.unlock();
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    const muted = this.setMuted(!this.muted);
    try {
      window.localStorage.setItem('ginger-sound', muted ? 'off' : 'on');
    } catch {
      // Private browsing may limit this preference to the current tab.
    }
    return muted;
  }

  private playTone(
    freq: number,
    durationSec: number,
    type: OscillatorType = 'sine',
    gainPeak = 0.08,
    delaySec = 0,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  public playContact(kind: Contact, studs = 2, partner = false): number {
    const index = this.variations.get(kind) ?? 0;
    this.variations.set(kind, index + 1);
    const take = recordedTake(kind, index, studs);
    const ctx = this.ensureContext();
    if (!ctx || document.hidden || !this.recordings) return take.lockMs;

    const source = ctx.createBufferSource();
    source.buffer = this.recordings;
    source.playbackRate.value = take.rate;
    const gain = ctx.createGain();
    gain.gain.value = take.gain * (partner ? 0.55 : 1);
    source.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = kind === 'join' ? 0 : partner ? 0.32 : -0.08;
      gain.connect(pan).connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }
    source.start(0, take.offset, take.duration);
    return take.lockMs;
  }

  public playWindowNote(left: boolean): void {
    if (document.hidden) return;
    const note = midiToHz(left ? 72 : 79);
    this.playTone(note, 1, 'sine', 0.049, 0.065);
    this.playTone(note * 2.01, 0.35, 'sine', 0.013, 0.065);
  }

  public playWindowChord(): void {
    if (document.hidden) return;
    // The two pickup pitches return over a lower C as the window lights.
    for (const [midi, volume, delay] of [[60, 0.048, 0], [72, 0.042, 0], [79, 0.034, 0.02],
      [76, 0.032, 0.14], [86, 0.017, 0.34]] as const) {
      const pitch = midiToHz(midi);
      this.playTone(pitch, 1.8, 'sine', volume, delay);
      this.playTone(pitch * 2.01, 0.48, 'sine', volume * 0.17, delay);
    }
  }

  /** Gentle un-snap pop when removing a Brick */
  public playBrickRemove(): void {
    this.playContact('remove');
  }

  /** Crisp 90-degree rotation ratchet tick */
  public playRotateTick(): void {
    this.playContact('align');
  }

  /** Shimmering music-box unwrap arpeggio */
  public playUnwrapSparkle(): void {
    const notes = [72, 76, 79, 84, 88, 91];
    notes.forEach((midi, i) => {
      this.playTone(midiToHz(midi), 0.34, 'sine', 0.07, i * 0.065);
      this.playTone(midiToHz(midi + 12), 0.22, 'triangle', 0.025, i * 0.065);
    });
  }

  /** Classic warm two-tone holiday Doorbell chime */
  public playDoorbell(): void {
    this.playTone(midiToHz(76), 0.38, 'sine', 0.09, 0);
    this.playTone(midiToHz(88), 0.28, 'triangle', 0.03, 0);
    this.playTone(midiToHz(72), 0.55, 'sine', 0.09, 0.22);
    this.playTone(midiToHz(84), 0.4, 'triangle', 0.03, 0.22);
  }

  /** Glistening snow sparkle cascade */
  public playSnowSparkles(): void {
    const notes = [84, 88, 91, 96, 91, 98];
    notes.forEach((midi, i) => {
      this.playTone(midiToHz(midi), 0.22, 'sine', 0.045, i * 0.045);
    });
  }

  /** Friendly candy-cane spot ping chime */
  public playSpotPing(): void {
    this.playTone(midiToHz(81), 0.16, 'sine', 0.075, 0);
    this.playTone(midiToHz(86), 0.24, 'sine', 0.075, 0.11);
  }

  /** Cheerful chime when advancing a Stage */
  public playStageComplete(): void {
    const notes = [67, 72, 76, 79, 84];
    notes.forEach((midi, i) => {
      this.playTone(midiToHz(midi), 0.35, 'triangle', 0.07, i * 0.08);
    });
  }

  /** Grand Cozy Night Lights On finale fanfare */
  public playLightsOnFinale(): void {
    if (this.muted || typeof document === 'undefined' || document.hidden) return;
    this.startMusicBox();
    const notes = [60, 64, 67, 72, 76, 79, 84, 88];
    notes.forEach((midi, i) => {
      this.playTone(midiToHz(midi), 0.55, 'sine', 0.075, i * 0.075);
      this.playTone(midiToHz(midi + 12), 0.35, 'triangle', 0.025, i * 0.075 + 0.02);
    });
  }

  private startMusicBox(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    this.musicTimer = setInterval(() => {
      if (this.muted) return;
      const note = MUSIC_BOX_NOTES[this.stepIndex % MUSIC_BOX_NOTES.length];
      this.stepIndex = (this.stepIndex + 1) % MUSIC_BOX_NOTES.length;
      if (note !== null && note !== undefined) {
        this.playTone(midiToHz(note), 0.42, 'sine', 0.028, 0);
        this.playTone(midiToHz(note + 12), 0.22, 'triangle', 0.009, 0.01);
      }
    }, 460);
  }

  public stopMusicBox(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopMusicBox();
    this.recordings = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const cozyAudio = new CozyAudioEngine();
