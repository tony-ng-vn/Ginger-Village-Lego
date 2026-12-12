import type { EmoteKind } from '@gingerbread/domain';
import bankUrl from '../assets/brick-foley.wav?url';
import { recordedTake, type Contact } from './brickFeedback';
import { shapeBrickFoley } from './brickFoley';
import { createFirstFireBuffer } from './firstFire';
import { createSnowStepBank, snowStepSeconds, snowStepTakeCount } from './snowStep';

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

// Pitch, volume, and decay give the melody a little phrasing on a fixed beat.
const MUSIC_BOX_NOTES = [
  null, [76, 0.037, 0.66], [79, 0.040, 0.68], [84, 0.034, 0.74], null,
  [79, 0.033, 0.62], [76, 0.035, 0.65], [74, 0.029, 0.59],
  [69, 0.033, 0.68], [72, 0.036, 0.72], [74, 0.027, 0.61], null,
] as const;
const beatMs = 460;
export const homeChordMs = beatMs * (MUSIC_BOX_NOTES.length + 1);
const snowVoiceInterval = 0.16;

const WINDOW_VOICES = {
  ruby: { midi: 72, pan: -0.27, level: 0.042, glass: 0.065 },
  mint: { midi: 79, pan: 0.27, level: 0.038, glass: 0.1 },
} as const;

type ReactionNote = readonly [midiA: number, midiB: number, delaySec: number, decaySec: number];

// Both voices use the same chord so different gestures can sound together.
const REACTION_NOTES = {
  wave: [[72, 67, 0, 0.12], [76, 72, 0.085, 0.20]],
  sparkle: [[79, 76, 0, 0.09], [84, 79, 0.045, 0.12], [88, 84, 0.095, 0.18]],
  cheer: [[72, 64, 0, 0.10], [72, 64, 0.06, 0.10], [79, 76, 0.125, 0.21]],
  heart: [[76, 67, 0, 0.20], [72, 64, 0.12, 0.23]],
  cocoa: [[67, 64, 0, 0.16], [60, 55, 0.10, 0.24]],
} satisfies Record<EmoteKind, readonly ReactionNote[]>;

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function scheduleTone(
  ctx: AudioContext, output: AudioNode, freq: number, start: number,
  duration: number, level: number, attack: number, type: OscillatorType = 'sine',
): void {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(level, start + Math.min(attack, duration * 0.25));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(output);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

function ringWindowVoice(
  ctx: AudioContext, output: AudioNode, midi: number, start: number,
  level: number, duration: number, glass = 0.08,
): void {
  const pitch = midiToHz(midi);
  // The upper partials die away first, leaving the round pitched tail of a struck tine.
  scheduleTone(ctx, output, pitch, start, duration, level, 0.023);
  scheduleTone(ctx, output, pitch * 2, start, 0.32, level * 0.2, 0.014);
  scheduleTone(ctx, output, pitch * 2.73, start, 0.18, level * glass, 0.01);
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
  private reactionUntil = { A: 0, B: 0 };
  private snowStepBank?: AudioBuffer;
  private snowStepIndex = 0;
  private readonly snowVoiceReadyAt: [number, number] = [0, 0];

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined' || document.hidden) return null;
    if (!this.ctx || this.ctx.state === 'closed') {
      const Ctor =
        window.AudioContext ?? (window as WebAudioWindow).webkitAudioContext;
      if (!Ctor) return null;
      try {
        const ctx = new Ctor({ latencyHint: 'interactive' });
        this.ctx = ctx;
        this.reactionUntil = { A: 0, B: 0 };
        this.snowStepBank = undefined;
        this.snowStepIndex = 0;
        this.snowVoiceReadyAt.fill(0);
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
    this.reactionUntil = { A: 0, B: 0 };
    this.snowVoiceReadyAt.fill(0);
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
    attackSec = 0.015,
  ): void {
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;

    const start = ctx.currentTime + delaySec;
    scheduleTone(ctx, this.output(ctx), freq, start, durationSec, gainPeak, attackSec, type);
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

  public playReaction(emote: EmoteKind, actorSlot: 'A' | 'B'): void {
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;
    const start = ctx.currentTime;
    if (start < this.reactionUntil[actorSlot]) return;

    let duration = 0;
    for (const [midiA, midiB, delay, decay] of REACTION_NOTES[emote]) {
      const pitch = midiToHz(actorSlot === 'A' ? midiA : midiB);
      this.playTone(pitch, decay, 'sine', 0.018, delay, 0.010);
      this.playTone(pitch * 2.01, 0.07, 'sine', 0.003, delay, 0.006);
      duration = Math.max(duration, delay + decay);
    }
    this.reactionUntil[actorSlot] = start + duration;
  }

  public playFirstFire(): void {
    // The snaps already opened the context. Skip the cue if that beat has passed.
    if (this.ctx?.state !== 'running') return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    const source = ctx.createBufferSource();
    source.buffer = createFirstFireBuffer(ctx);
    source.connect(this.output(ctx));
    source.start();
  }

  public playSnowStep(screenX: number): void {
    const ctx = this.ctx;
    if (this.muted || ctx?.state !== 'running' || typeof document === 'undefined' || document.hidden) return;

    const start = ctx.currentTime;
    // Leave room for both builders to land together without stacking more voices.
    if (start < this.snowVoiceReadyAt[0]) return;

    this.snowStepBank ??= createSnowStepBank(ctx);
    const source = ctx.createBufferSource();
    source.buffer = this.snowStepBank;
    const mix = this.output(ctx);
    if (ctx.createStereoPanner) {
      const pan = ctx.createStereoPanner();
      const position = Number.isFinite(screenX) ? Math.max(-1, Math.min(1, screenX)) : 0;
      pan.pan.value = position * 0.48;
      source.connect(pan);
      pan.connect(mix);
    } else {
      source.connect(mix);
    }
    source.start(start, this.snowStepIndex * snowStepSeconds, snowStepSeconds);
    this.snowStepIndex = (this.snowStepIndex + 1) % snowStepTakeCount;
    this.snowVoiceReadyAt[0] = this.snowVoiceReadyAt[1];
    this.snowVoiceReadyAt[1] = start + snowVoiceInterval;
  }

  public playWindowNote(left: boolean): void {
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;

    const voice = left ? WINDOW_VOICES.ruby : WINDOW_VOICES.mint;
    const start = ctx.currentTime + 0.065;
    const mix = this.output(ctx);
    const pan = ctx.createStereoPanner?.();
    if (pan) {
      pan.pan.value = voice.pan;
      pan.connect(mix);
    }
    ringWindowVoice(ctx, pan ?? mix, voice.midi, start, voice.level, 0.98, voice.glass);
  }

  public playWindowChord(): void {
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;

    const mix = this.output(ctx);
    // With reduced motion the snap and light can share a frame. Give the click the first beat.
    const start = ctx.currentTime + 0.06;
    scheduleTone(ctx, mix, midiToHz(48), start, 1.64, 0.024, 0.068);
    // The quiet upper octave carries the bass pitch on small speakers.
    scheduleTone(ctx, mix, midiToHz(60), start, 0.88, 0.008, 0.047);
    const { ruby, mint } = WINDOW_VOICES;
    ringWindowVoice(ctx, mix, ruby.midi, start + 0.018, 0.033, 1.43, ruby.glass);
    ringWindowVoice(ctx, mix, mint.midi, start + 0.043, 0.026, 1.32, mint.glass);
    ringWindowVoice(ctx, mix, 64, start + 0.14, 0.013, 1.21);
    ringWindowVoice(ctx, mix, 67, start + 0.33, 0.009, 1.08);
  }

  private playHomeCadence(): void {
    if (document.hidden) return;
    // The two window pitches return over the C from the start of the walk.
    for (const [midi, volume, delay] of [[48, 0.047, 0], [72, 0.035, 0], [79, 0.026, 0.02],
      [64, 0.033, 0.14], [67, 0.020, 0.34]] as const) {
      const pitch = midiToHz(midi);
      this.playTone(pitch, 1.8, 'sine', volume, delay, 0.032);
      this.playTone(pitch * 2.01, 0.45, 'sine', volume * 0.17, delay, 0.022);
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
    const opening = [[48, 0.048, 0.018, 0.96], [55, 0.042, 0.014, 0.90],
      [64, 0.046, 0.009, 0.88], [67, 0.037, 0.007, 0.82]] as const;
    opening.forEach(([midi, volume, overtone, decay], i) => {
      const pitch = midiToHz(midi);
      this.playTone(pitch, decay, 'sine', volume, i * 0.14, 0.027);
      this.playTone(pitch * 2, 0.32, 'sine', overtone, i * 0.14 + 0.02, 0.018);
    });
    let beat = 0;
    this.musicTimer = setInterval(() => {
      if (this.muted || document.hidden) return this.stopMusicBox();
      if (beat === MUSIC_BOX_NOTES.length) {
        this.stopMusicBox();
        this.playHomeCadence();
        return;
      }
      const note = MUSIC_BOX_NOTES[beat++];
      if (note != null) {
        const [midi, volume, decay] = note;
        const pitch = midiToHz(midi);
        this.playTone(pitch, decay, 'sine', volume, 0, 0.024);
        this.playTone(pitch * 2, 0.25, 'sine', volume * 0.20, 0.01, 0.018);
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
    this.snowStepBank = undefined;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const cozyAudio = new CozyAudioEngine();
