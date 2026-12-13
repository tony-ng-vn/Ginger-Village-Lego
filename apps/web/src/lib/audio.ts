import type { EmoteKind } from '@gingerbread/domain';
import bankUrl from '../assets/brick-foley.flac?url';
import originalUrl from '../assets/brick-foley.wav?url';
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

const WALK_VOICES = {
  ruby: { pan: -0.4, attack: 0.009, decayScale: 1, partial: 2.01, partialLevel: 0.28, partialDecay: 0.18 },
  mint: { pan: 0.4, attack: 0.006, decayScale: 0.86, partial: 2.73, partialLevel: 0.24, partialDecay: 0.13 },
} as const;
type WalkVoice = keyof typeof WALK_VOICES;

// Each pluck keeps its original pitch and beat as the builders trade phrases.
const MUSIC_BOX_NOTES = [
  null, ['ruby', 76, 0.037, 0.66], ['ruby', 79, 0.040, 0.68], ['ruby', 84, 0.034, 0.74], null,
  ['mint', 79, 0.033, 0.62], ['mint', 76, 0.035, 0.65], ['mint', 74, 0.029, 0.59],
  ['ruby', 69, 0.033, 0.68], ['mint', 72, 0.036, 0.72], ['ruby', 74, 0.027, 0.61], null,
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

function pluckWalkNote(
  ctx: AudioContext, output: AudioNode, voice: WalkVoice, midi: number,
  start: number, level: number, decay: number,
): void {
  const pitch = midiToHz(midi);
  const tine = WALK_VOICES[voice];
  // A brief upper mode carries the strike on a phone, then leaves the soft pitched tail.
  scheduleTone(ctx, output, pitch, start, decay * tine.decayScale, level, tine.attack);
  scheduleTone(ctx, output, pitch * tine.partial, start, tine.partialDecay, level * tine.partialLevel, 0.005);
}

function panWalkVoice(ctx: AudioContext, output: AudioNode, voice: WalkVoice, start: number, home: number): AudioNode {
  const pan = ctx.createStereoPanner?.();
  if (!pan) return output;
  const position = WALK_VOICES[voice].pan;
  pan.pan.setValueAtTime(position, start);
  pan.pan.setValueAtTime(position, start + beatMs * 8 / 1000);
  pan.pan.linearRampToValueAtTime(0, home);
  pan.connect(output);
  return pan;
}

class CozyAudioEngine {
  private ctx: AudioContext | null = null;
  private mix?: GainNode;
  private muted = savedMute();
  private readonly variations = new Map<Contact, number>();
  private recordings: AudioBuffer | null = null;
  private loading?: { controller: AbortController; ready: Promise<void> };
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
    if (this.muted || this.recordings || typeof window === 'undefined') return;
    if (this.loading) return this.loading.ready;
    const controller = new AbortController();
    const ready = this.loadRecordings(controller.signal);
    this.loading = { controller, ready };
    await ready;
    if (this.loading?.controller === controller) this.loading = undefined;
  }

  private async loadRecordings(signal: AbortSignal) {
    const Offline = window.OfflineAudioContext ?? (window as WebAudioWindow).webkitOfflineAudioContext;
    try {
      const decoder = Offline ? new Offline(1, 1, 44100) : this.ctx;
      if (!decoder || decoder.state === 'closed') return;
      const response = await fetch(bankUrl, { signal });
      if (!response.ok) return;
      const data = await response.arrayBuffer();
      // Only a decoder failure warrants fetching the larger original recording.
      const bank = await decoder.decodeAudioData(data).catch(async () => {
        if (signal.aborted) return;
        const original = await fetch(originalUrl, { signal });
        if (original.ok) return decoder.decodeAudioData(await original.arrayBuffer());
      });
      if (!bank || signal.aborted) return;
      shapeBrickFoley(bank.getChannelData(0), bank.sampleRate);
      this.recordings = bank;
      this.playWaitingPickup();
    } catch {
      // A missing sound must never interrupt a move or play late over the next one.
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

  public playTownNote(index: number): void {
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;
    const midi = [72, 79, 76, 74, 72, 67, 69, 72, 76, 79, 81, 79, 76, 74, 72, 67, 74, 76, 72, 79, 84][index];
    if (midi !== undefined) ringWindowVoice(ctx, this.output(ctx), midi, ctx.currentTime + .01, .049, 1.1);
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

  private playHomeCadence(ctx: AudioContext, mix: AudioNode, start: number): void {
    // The two window pitches return over the C from the start of the walk.
    scheduleTone(ctx, mix, midiToHz(48), start, 1.8, 0.040, 0.032);
    scheduleTone(ctx, mix, midiToHz(60), start, 0.65, 0.012, 0.022);
    pluckWalkNote(ctx, mix, 'ruby', 72, start, 0.034, 1.7);
    pluckWalkNote(ctx, mix, 'mint', 79, start + 0.02, 0.028, 1.62);
    scheduleTone(ctx, mix, midiToHz(64), start + 0.14, 1.55, 0.022, 0.019);
    scheduleTone(ctx, mix, midiToHz(67), start + 0.34, 1.32, 0.013, 0.017);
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

  public playTrainWhistle(): void {
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;
    const output = this.output(ctx);
    // Steam pressure rises into a two-pipe chord, then trails off at the platform.
    for (const [delay, length] of [[0, .24], [.29, .43]] as const) {
      const start = ctx.currentTime + delay;
      const end = start + length;
      for (const hz of [523.25, 659.25]) {
        const pipe = ctx.createOscillator();
        const volume = ctx.createGain();
        pipe.frequency.setValueAtTime(hz * .91, start);
        pipe.frequency.exponentialRampToValueAtTime(hz, start + .049);
        pipe.frequency.setValueAtTime(hz, end - .085);
        pipe.frequency.exponentialRampToValueAtTime(hz * .94, end);
        volume.gain.setValueAtTime(0, start);
        volume.gain.linearRampToValueAtTime(.034, start + .054);
        volume.gain.linearRampToValueAtTime(.024, end - .084);
        volume.gain.linearRampToValueAtTime(0, end);
        pipe.connect(volume).connect(output);
        pipe.start(start);
        pipe.stop(end);
      }
    }
  }

  /** Classic warm two-tone holiday doorbell chime. */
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
    // The timer only guards against replay. The mix fade cancels the queued notes on silence.
    this.musicTimer = setInterval(() => this.stopMusicBox(), homeChordMs);
    const ctx = this.ensureContext();
    if (ctx?.state !== 'running') return;

    const mix = this.output(ctx);
    const start = ctx.currentTime;
    const home = start + homeChordMs / 1000;
    const voices = {
      ruby: panWalkVoice(ctx, mix, 'ruby', start, home),
      mint: panWalkVoice(ctx, mix, 'mint', start, home),
    };
    scheduleTone(ctx, mix, midiToHz(48), start, 0.96, 0.039, 0.026);
    scheduleTone(ctx, mix, midiToHz(60), start, 0.36, 0.015, 0.011);
    pluckWalkNote(ctx, mix, 'ruby', 55, start + 0.14, 0.034, 0.90);
    pluckWalkNote(ctx, voices.ruby, 'ruby', 64, start + 0.28, 0.040, 0.88);
    pluckWalkNote(ctx, voices.mint, 'mint', 67, start + 0.42, 0.034, 0.82);

    MUSIC_BOX_NOTES.forEach((note, index) => {
      if (!note) return;
      const [voice, midi, level, decay] = note;
      const beat = start + (index + 1) * beatMs / 1000;
      pluckWalkNote(ctx, voices[voice], voice, midi, beat, level, decay);
    });
    this.playHomeCadence(ctx, mix, home);
  }

  private stopMusicBox(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  public dispose(): void {
    this.silence();
    this.loading?.controller.abort();
    this.loading = undefined;
    this.recordings = null;
    this.snowStepBank = undefined;
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const cozyAudio = new CozyAudioEngine();
