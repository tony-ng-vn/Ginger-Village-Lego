import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { recordedTake } from '../lib/brickFeedback';

function recordedBank() {
  const wav = readFileSync('src/assets/brick-foley.wav');
  const start = wav.indexOf('data') + 8;
  const samples = Float32Array.from(
    { length: wav.readUInt32LE(start - 4) / 2 },
    (_, frame) => wav.readInt16LE(start + frame * 2) / 32768,
  );
  return { sampleRate: wav.readUInt32LE(24), getChannelData: () => samples };
}

function audioParam() {
  return {
    value: 1,
    setValueAtTime: vi.fn(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

class TestAudioContext {
  static latest: TestAudioContext;
  static initialState: AudioContextState;

  currentTime = 2;
  state = TestAudioContext.initialState;
  onstatechange?: () => void;
  destination = {};
  decodeAudioData = vi.fn(async () => recordedBank());
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {});

  createGain = vi.fn(() => ({
    context: this,
    gain: audioParam(),
    connect: vi.fn((_destination: object) => {}),
    disconnect: vi.fn(),
  }));

  createBufferSource = vi.fn(() => ({
    buffer: null,
    playbackRate: { value: 1 },
    connect: vi.fn(),
    start: vi.fn(),
  }));

  createOscillator = vi.fn(() => ({
    frequency: audioParam(),
    connect: vi.fn(),
    start: vi.fn(),
    stop: vi.fn(),
  }));

  constructor() {
    TestAudioContext.latest = this;
  }

  changeState(state: AudioContextState) {
    this.state = state;
    this.onstatechange?.();
  }
}

class TestOfflineAudioContext {
  decodeAudioData = async () => recordedBank();
}

let cozyAudio: (typeof import('../lib/audio'))['cozyAudio'];

beforeEach(async () => {
  vi.resetModules();
  TestAudioContext.initialState = 'running';
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.stubGlobal('AudioContext', TestAudioContext);
  vi.stubGlobal('OfflineAudioContext', TestOfflineAudioContext);
  vi.stubGlobal('fetch', vi.fn(async () => ({
    ok: true,
    arrayBuffer: async () => new ArrayBuffer(0),
  })));
  ({ cozyAudio } = await import('../lib/audio'));
});

afterEach(() => {
  cozyAudio.dispose();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('brick cue playback', () => {
  it('plays the recorded pick on a phone that only exposes a prefixed offline decoder', async () => {
    vi.stubGlobal('OfflineAudioContext', undefined);
    vi.stubGlobal('webkitOfflineAudioContext', TestOfflineAudioContext);
    await cozyAudio.preload();

    cozyAudio.playContact('pickup', 1);
    expect(TestAudioContext.latest.createBufferSource).toHaveBeenCalledOnce();
    const source = TestAudioContext.latest.createBufferSource.mock.results[0]?.value;
    expect(source?.start).toHaveBeenCalledExactlyOnceWith(0, 0, 0.14);
    expect(source?.playbackRate.value).toBe(1.04);
  });

  it('uses the live decoder if the phone has no offline decoder', async () => {
    vi.stubGlobal('OfflineAudioContext', undefined);
    cozyAudio.unlock();
    cozyAudio.playContact('pickup');
    const ctx = TestAudioContext.latest;
    await vi.waitFor(() => expect(ctx.createBufferSource).toHaveBeenCalledOnce());
    expect(ctx.decodeAudioData).toHaveBeenCalledOnce();
  });

  it('keeps the latest recent pick on resume and skips a pick the builder already released', async () => {
    vi.useFakeTimers();
    TestAudioContext.initialState = 'suspended';
    await cozyAudio.preload();

    cozyAudio.unlock();
    const ctx = TestAudioContext.latest;
    expect(ctx.resume).toHaveBeenCalledOnce();
    cozyAudio.playContact('pickup', 1, { variant: 0 });
    cozyAudio.playContact('pickup', 1, { variant: 1 });
    cozyAudio.playContact('pickup', 1, { partner: true });
    vi.advanceTimersByTime(40);
    ctx.changeState('running');
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
    expect(ctx.createBufferSource.mock.results[0]?.value.start)
      .toHaveBeenCalledExactlyOnceWith(0, 0.14, 0.14);

    ctx.changeState('suspended');
    cozyAudio.playContact('pickup', 1);
    cozyAudio.playContact('snap', 1);
    ctx.changeState('running');
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();

    ctx.changeState('suspended');
    cozyAudio.playContact('pickup', 1);
    vi.advanceTimersByTime(80);
    ctx.changeState('running');
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
  });

  it('cuts the old mix on mute and page hide and preserves placement timing while silent', async () => {
    vi.useFakeTimers();
    await cozyAudio.preload();
    cozyAudio.playLightsOnFinale();
    const ctx = TestAudioContext.latest;
    const firstMix = ctx.createGain.mock.results.find(result =>
      result.type === 'return' && result.value.connect.mock.calls.some(([destination]) =>
        destination === ctx.destination,
      ),
    )?.value;

    cozyAudio.setMuted(true);
    const take = recordedTake('snap', 5, 4);
    expect(cozyAudio.playContact('snap', 4, { variant: 5 })).toBe(take.lockMs);
    expect(ctx.createBufferSource).not.toHaveBeenCalled();
    expect(firstMix?.gain.setTargetAtTime).toHaveBeenCalledWith(0, ctx.currentTime, expect.any(Number));
    expect(vi.getTimerCount()).toBe(0);

    cozyAudio.setMuted(false);
    cozyAudio.playContact('snap', 4, { variant: 5 });
    const secondMix = ctx.createGain.mock.results.at(-1)?.value;
    expect(secondMix).not.toBe(firstMix);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    cozyAudio.onVisibilityChange();
    cozyAudio.playContact('pickup');
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
    expect(secondMix?.gain.setTargetAtTime).toHaveBeenCalledWith(0, ctx.currentTime, expect.any(Number));
  });
});
