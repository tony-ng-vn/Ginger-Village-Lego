// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

class TestAudioContext {
  static latest: TestAudioContext | undefined;
  currentTime = 2;
  state: AudioContextState = 'running';
  onstatechange?: () => void;
  destination = {};
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {});

  createGain = vi.fn(() => ({
    context: this,
    gain: { setTargetAtTime: vi.fn() },
    connect: vi.fn((_destination: object) => {}),
    disconnect: vi.fn(),
  }));

  createBuffer = vi.fn((channels: number, frames: number, sampleRate: number) => {
    const samples = new Float32Array(frames);
    return { duration: frames / sampleRate, sampleRate, numberOfChannels: channels, getChannelData: () => samples };
  });

  createBufferSource = vi.fn(() => ({
    buffer: null as ReturnType<TestAudioContext['createBuffer']> | null,
    playbackRate: { value: 1 },
    connect: vi.fn((_destination: object) => {}),
    start: vi.fn<(_when: number, offset: number, duration: number) => void>(),
  }));

  createStereoPanner = vi.fn(() => ({
    pan: { value: 0 },
    connect: vi.fn((_destination: object) => {}),
  }));

  constructor() {
    TestAudioContext.latest = this;
  }

  changeState(state: AudioContextState) {
    this.state = state;
    this.onstatechange?.();
  }
}

let cozyAudio: (typeof import('../lib/audio'))['cozyAudio'];
const fetchAudio = vi.fn(async () => ({ ok: false }));

beforeEach(async () => {
  vi.resetModules();
  TestAudioContext.latest = undefined;
  fetchAudio.mockClear();
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.stubGlobal('AudioContext', TestAudioContext);
  vi.stubGlobal('OfflineAudioContext', undefined);
  vi.stubGlobal('fetch', fetchAudio);
  ({ cozyAudio } = await import('../lib/audio'));
});

afterEach(() => {
  cozyAudio.dispose();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function peak(samples: Float32Array) {
  return samples.reduce((max, sample) => Math.max(max, Math.abs(sample)), 0);
}

describe('snow step audio', () => {
  it('uses a single bank of quiet, short cuts and pans lightly through the shared mix', () => {
    cozyAudio.unlock();
    const ctx = TestAudioContext.latest!;

    cozyAudio.playSnowStep(-1.2);
    cozyAudio.playSnowStep(0.75);

    const [left, right] = ctx.createBufferSource.mock.results.map(({ value }) => value);
    const [leftPan, rightPan] = ctx.createStereoPanner.mock.results.map(({ value }) => value);
    const mix = ctx.createGain.mock.results[0]!.value;
    expect(ctx.createBuffer).toHaveBeenCalledOnce();
    expect(left!.buffer).toBe(right!.buffer);
    expect(left!.connect).toHaveBeenCalledExactlyOnceWith(leftPan);
    expect(right!.connect).toHaveBeenCalledExactlyOnceWith(rightPan);
    expect(leftPan!.connect).toHaveBeenCalledExactlyOnceWith(mix);
    expect(rightPan!.connect).toHaveBeenCalledExactlyOnceWith(mix);
    expect(mix.connect).toHaveBeenCalledExactlyOnceWith(ctx.destination);
    expect(leftPan!.pan.value).toBeLessThan(-0.25);
    expect(leftPan!.pan.value).toBeGreaterThan(-0.65);
    expect(rightPan!.pan.value).toBeCloseTo(-0.75 * leftPan!.pan.value);

    const buffer = left!.buffer!;
    const offsets = new Set<number>();
    for (const step of [left!, right!]) {
      expect(step.start).toHaveBeenCalledOnce();
      const [when, offset, duration] = step.start.mock.calls[0]!;
      expect(when).toBe(ctx.currentTime);
      expect(duration).toBeGreaterThan(0.07);
      expect(duration / step.playbackRate.value).toBeLessThan(0.14);
      expect(offset + duration).toBeLessThanOrEqual(buffer.duration);
      offsets.add(offset);

      const cut = buffer.getChannelData().subarray(
        Math.round(offset * buffer.sampleRate),
        Math.round((offset + duration) * buffer.sampleRate),
      );
      expect(peak(cut)).toBeGreaterThan(0.012);
      expect(peak(cut)).toBeLessThan(0.027);
      const edge = Math.round(0.004 * buffer.sampleRate);
      expect(peak(cut.subarray(0, edge))).toBeLessThan(0.002);
      expect(peak(cut.subarray(-edge))).toBeLessThan(0.002);
    }
    expect(offsets.size).toBe(2);
  });

  it('allows a pair of steps and drops excess steps without building a queue', () => {
    cozyAudio.unlock();
    const ctx = TestAudioContext.latest!;
    for (let step = 0; step < 20; step++) cozyAudio.playSnowStep(step % 2 ? -1 : 1);
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);

    ctx.currentTime += 0.1;
    cozyAudio.playSnowStep(0);
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
    ctx.currentTime += 0.1;
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
    cozyAudio.playSnowStep(0);
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(3);
    expect(ctx.createBuffer).toHaveBeenCalledOnce();
  });

  it('plays in mono when stereo panning is unavailable', () => {
    cozyAudio.unlock();
    const ctx = TestAudioContext.latest!;
    Reflect.deleteProperty(ctx, 'createStereoPanner');

    cozyAudio.playSnowStep(1);

    const source = ctx.createBufferSource.mock.results[0]!.value;
    expect(source.connect).toHaveBeenCalledExactlyOnceWith(ctx.createGain.mock.results[0]!.value);
    expect(source.start).toHaveBeenCalledOnce();
  });

  it('never opens, resumes, or preloads audio for a snow step', () => {
    cozyAudio.playSnowStep(0);
    expect(TestAudioContext.latest).toBeUndefined();
    expect(fetchAudio).not.toHaveBeenCalled();

    cozyAudio.unlock();
    const ctx = TestAudioContext.latest!;
    fetchAudio.mockClear();
    ctx.changeState('suspended');
    cozyAudio.playSnowStep(0);
    ctx.changeState('running');

    expect(ctx.resume).not.toHaveBeenCalled();
    expect(fetchAudio).not.toHaveBeenCalled();
    expect(ctx.createBuffer).not.toHaveBeenCalled();
    expect(ctx.createBufferSource).not.toHaveBeenCalled();
  });

  it('fades in-flight steps on mute and only plays new steps after unmuting', () => {
    cozyAudio.unlock();
    const ctx = TestAudioContext.latest!;
    cozyAudio.playSnowStep(0);
    const firstMix = ctx.createGain.mock.results[0]!.value;

    cozyAudio.setMuted(true);
    cozyAudio.playSnowStep(-1);
    expect(firstMix.gain.setTargetAtTime).toHaveBeenCalledWith(0, ctx.currentTime, expect.any(Number));
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();

    cozyAudio.setMuted(false);
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
    cozyAudio.playSnowStep(1);
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
    expect(ctx.createGain).toHaveBeenCalledTimes(2);
    expect(ctx.createBuffer).toHaveBeenCalledOnce();
  });

  it('drops steps in hidden tabs and disconnects the mix on interruption', () => {
    cozyAudio.unlock();
    const ctx = TestAudioContext.latest!;
    cozyAudio.playSnowStep(0);
    const mix = ctx.createGain.mock.results[0]!.value;

    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    cozyAudio.playSnowStep(0);
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();

    hidden.mockReturnValue(false);
    ctx.changeState('interrupted' as AudioContextState);
    expect(mix.disconnect).toHaveBeenCalledOnce();
    cozyAudio.playSnowStep(0);
    ctx.changeState('running');
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
    cozyAudio.playSnowStep(0);
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(2);
  });

  it.each(['closed', 'disposed'] as const)('discards steps after audio is %s and starts fresh on unlock', state => {
    cozyAudio.unlock();
    const oldContext = TestAudioContext.latest!;
    cozyAudio.playSnowStep(-1);
    cozyAudio.playSnowStep(1);

    if (state === 'closed') oldContext.changeState('closed');
    else {
      cozyAudio.dispose();
      expect(oldContext.close).toHaveBeenCalledOnce();
    }
    cozyAudio.playSnowStep(0);
    expect(TestAudioContext.latest).toBe(oldContext);
    expect(oldContext.createBufferSource).toHaveBeenCalledTimes(2);

    cozyAudio.unlock();
    const newContext = TestAudioContext.latest!;
    expect(newContext).not.toBe(oldContext);
    expect(newContext.createBufferSource).not.toHaveBeenCalled();
    cozyAudio.playSnowStep(0);
    expect(newContext.createBufferSource).toHaveBeenCalledOnce();
    expect(newContext.createBuffer).toHaveBeenCalledOnce();
  });
});
