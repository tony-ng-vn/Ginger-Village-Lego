import { contactSound, type Contact } from './brickFeedback';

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
  private variation = 0;
  private readonly buffers = new Map<string, AudioBuffer>();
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

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): boolean {
    this.muted = nextMuted;
    if (this.muted) {
      this.stopMusicBox();
    } else {
      this.ensureContext();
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
    endFreq?: number,
  ): void {
    const ctx = this.ensureContext();
    if (!ctx) return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (endFreq !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  public playContact(kind: Contact, studs = 2, partner = false): void {
    const ctx = this.ensureContext();
    if (!ctx || document.hidden) return;
    const take = this.variation++ % 7;
    const key = [kind, studs, take].join('/');
    let buffer = this.buffers.get(key);
    if (!buffer) {
      const samples = contactSound(kind, ctx.sampleRate, studs, 431 + take * 977);
      buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      this.buffers.set(key, buffer);
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = partner ? 0.55 : 1;
    source.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      pan.pan.value = partner ? 0.32 : -0.08;
      gain.connect(pan).connect(ctx.destination);
    } else {
      gain.connect(ctx.destination);
    }
    source.start();
  }

  public playWindowNote(left: boolean): void {
    const note = midiToHz(left ? 72 : 79);
    this.playTone(note, 1, 'sine', 0.049, 0.065);
    this.playTone(note * 2.01, 0.35, 'sine', 0.013, 0.065);
  }

  /** Gentle un-snap pop when removing a Brick */
  public playBrickRemove(): void {
    this.playTone(520, 0.07, 'triangle', 0.07, 0, 260);
  }

  /** Crisp 90-degree rotation ratchet tick */
  public playRotateTick(): void {
    this.playTone(720, 0.03, 'square', 0.035, 0, 880);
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
    if (!this.muted) this.startMusicBox();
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

  private stopMusicBox(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.stopMusicBox();
    this.buffers.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const cozyAudio = new CozyAudioEngine();
