import bankUrl from '../assets/brick-foley.wav?url';
import { recordedTake, type Contact } from './brickFeedback';
import { shapeBrickFoley } from './brickFoley';

function savedMute() {
  try {
    return window.localStorage.getItem('ginger-sound') === 'off';
  } catch {
    return false;
  }
}

interface ContactSource {
  partner?: boolean;
  screenX?: number;
  variant?: number;
}

type WebAudioWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
  webkitOfflineAudioContext?: typeof OfflineAudioContext;
};

// A rest at each end leaves room for the last two snaps and the window chord.
const MUSIC_BOX_NOTES = [null, 76, 79, 84, null, 79, 76, 74, 69, 72, 74, null] as const;
const beatMs = 460;
export const homeChordMs = beatMs * (MUSIC_BOX_NOTES.length + 1);

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private mix?: GainNode;
  private muted = savedMute();
  private readonly variations = new Map<Contact, number>();
  private recordings: AudioBuffer | null = null;
  private loading = false;
  private waitingPickup?: { at: number; studs: number; source: ContactSource };
  private musicTimer: ReturnType<typeof setInterval> | null = null;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined' || document.hidden) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const Ctor =
        window.AudioContext ?? (window as WebAudioWindow).webkitAudioContext;
      if (!Ctor) return null;
      try {
        const ctx = new Ctor({ latencyHint: 'interactive' });
        this.ctx = ctx;
        ctx.onstatechange = () => {
          if (ctx !== this.ctx) return;
          if (ctx.state !== 'running') return this.silence();
          this.playWaitingPickup();
        };
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  private playWaitingPickup(): void {
    if (this.ctx?.state !== 'running' || !this.recordings) return;
    const touch = this.waitingPickup;
    this.waitingPickup = undefined;
    if (touch && performance.now() - touch.at < 70) {
      this.playContact('pickup', touch.studs, touch.source);
    }
  }

  private output(ctx: AudioContext) {
    if (this.mix?.context !== ctx) {
      this.mix = ctx.createGain();
      this.mix.connect(ctx.destination);
    }
    return this.mix;
  }

  public silence(): void {
    this.waitingPickup = undefined;
    this.stopMusicBox();
    if (!this.mix) return;
    // Fade notes already in flight. New sounds get a fresh mix so unmuting
    // never brings back the second half of a chime.
    const { context, gain } = this.mix;
    if (context.state === 'running') gain.setTargetAtTime(0, context.currentTime, .002);
    else this.mix.disconnect();
    this.mix = undefined;
  }

  public onVisibilityChange(): void {
    if (document.hidden) this.silence();
    else if (this.ctx) this.unlock();
  }

  public async preload(): Promise<void> {
    if (this.loading || this.recordings || typeof window === 'undefined') return;
    const Offline = window.OfflineAudioContext ?? (window as WebAudioWindow).webkitOfflineAudioContext;
    this.loading = true;
    try {
      const decoder = Offline ? new Offline(1, 1, 44100) : this.ctx;
      if (!decoder || decoder.state === 'closed') return;
      const response = await fetch(bankUrl);
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      const bank = await decoder.decodeAudioData(data);
      shapeBrickFoley(bank.getChannelData(0), bank.sampleRate);
      this.recordings = bank;
      this.playWaitingPickup();
    } catch {
      // A missing sound must never interrupt a move or play late over the next one.
    } finally {
      this.loading = false;
    }
  }

  public unlock(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (ctx && ctx.state !== 'running') void ctx.resume().catch(() => {});
    void this.preload();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(nextMuted: boolean): boolean {
    this.muted = nextMuted;
    if (this.muted) this.silence();
    else this.unlock();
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
    if (ctx?.state !== 'running') return;

    const start = ctx.currentTime + delaySec;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(gainPeak, start + Math.min(0.015, durationSec * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(this.output(ctx));

    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  }

  public playContact(kind: Contact, studs = 2, origin: ContactSource = {}): number {
    const { partner, screenX = 0, variant } = origin;
    // A shared placement uses the same cut and press duration on both devices.
    const index = variant ?? this.variations.get(kind) ?? 0;
    const take = recordedTake(kind, index, studs);
    const ctx = this.ensureContext();
    if (!ctx) return take.lockMs;
    // A fresh local lift can survive startup, but a later local contact supersedes it.
    if (!this.recordings || ctx.state !== 'running') {
      if (!partner) {
        this.waitingPickup = kind === 'pickup' ? { at: performance.now(), studs, source: origin } : undefined;
      }
      return take.lockMs;
    }
    if (!partner) this.waitingPickup = undefined;
    if (variant === undefined) this.variations.set(kind, index + 1);

    const source = ctx.createBufferSource();
    source.buffer = this.recordings;
    source.playbackRate.value = take.rate;
    const gain = ctx.createGain();
    gain.gain.value = take.gain * (partner ? 0.55 : 1);
    source.connect(gain);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      // A piece at the screen edge should still be audible in both ears.
      pan.pan.value = Math.max(-1, Math.min(1, screenX)) * .72;
      gain.connect(pan).connect(this.output(ctx));
    } else {
      gain.connect(this.output(ctx));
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

  public playLightsOnFinale(): void {
    if (this.muted || this.musicTimer !== null || typeof document === 'undefined' || document.hidden) return;
    [60, 67, 76, 79].forEach((midi, i) => {
      this.playTone(midiToHz(midi), .86, 'sine', .054, i * .14);
      this.playTone(midiToHz(midi + 12), .32, 'triangle', .012, i * .14 + .02);
    });
    let beat = 0;
    this.musicTimer = setInterval(() => {
      if (this.muted || document.hidden) return this.stopMusicBox();
      if (beat === MUSIC_BOX_NOTES.length) {
        this.stopMusicBox();
        this.playWindowChord();
        return;
      }
      const note = MUSIC_BOX_NOTES[beat++];
      if (note != null) {
        this.playTone(midiToHz(note), .63, 'sine', .036);
        this.playTone(midiToHz(note + 12), .25, 'triangle', .008, .01);
      }
    }, beatMs);
  }

  private stopMusicBox(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.silence();
    this.recordings = null;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const cozyAudio = new CozyAudioEngine();
