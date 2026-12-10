// Pure Web Audio API winter music-box & tactile baking/LEGO SFX synthesizer.
// Zero external audio assets; safe no-op in environments without Web Audio.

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
  private muted = true; // Respectful default: muted until toggled on
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private stepIndex = 0;

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor =
        window.AudioContext ?? (window as WebAudioWindow).webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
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
      this.startMusicBox();
    }
    return this.muted;
  }

  public toggleMute(): boolean {
    return this.setMuted(!this.muted);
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

  /** Crisp LEGO stud click + soft icing squish pop */
  public playBrickSnap(): void {
    // Tactile plastic click
    this.playTone(980, 0.045, 'triangle', 0.11, 0, 520);
    // Soft whipped icing squish
    this.playTone(260, 0.09, 'sine', 0.09, 0.02, 420);
    // Warm cozy overtone
    this.playTone(660, 0.08, 'sine', 0.045, 0.03);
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
    if (this.ctx) {
      void this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const cozyAudio = new CozyAudioEngine();
