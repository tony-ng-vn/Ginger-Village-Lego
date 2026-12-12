// Observe actual calls to Web Audio. Walking and placing a piece both use sample banks.
type Cue = { at: number; pan: number; offset: number; duration: number; bank: number };

declare global {
  interface Window {
    tableSounds: { bricks: Cue[]; steps: Cue[] };
  }
}

export function listenToTable() {
  const sounds: Window['tableSounds'] = { bricks: [], steps: [] };
  window.tableSounds = sounds;
  const start = AudioBufferSourceNode.prototype.start;
  const create = AudioContext.prototype.createStereoPanner;
  let pan: StereoPannerNode | undefined;
  AudioContext.prototype.createStereoPanner = function () {
    pan = create.call(this);
    return pan;
  };
  AudioBufferSourceNode.prototype.start = function (...args) {
    const [, offset, duration] = args;
    if (duration === .14 || duration === .112) {
      const cues = duration === .14 ? sounds.bricks : sounds.steps;
      cues.push({
        at: performance.timeOrigin + performance.now(),
        pan: pan?.pan.value ?? 0, offset: offset ?? -1, duration, bank: this.buffer?.duration ?? 0,
      });
    }
    pan = undefined;
    return start.apply(this, args);
  };
}
