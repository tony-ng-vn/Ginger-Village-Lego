// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { EMOTE_KINDS } from '@gingerbread/domain';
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

function peak(samples: Float32Array) {
  let frame = 0;
  for (let i = 1; i < samples.length; i++) {
    if (Math.abs(samples[i]!) > Math.abs(samples[frame]!)) frame = i;
  }
  return { frame, level: Math.abs(samples[frame]!) };
}

function audioParam() {
  return {
    value: 1,
    setValueAtTime: vi.fn<(value: number, startTime: number) => void>(),
    setTargetAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn<(value: number, endTime: number) => void>(),
    exponentialRampToValueAtTime: vi.fn(),
  };
}

class TestAudioContext {
  static latest: TestAudioContext;
  static initialState: AudioContextState;

  currentTime = 2;
  sampleRate = 48000;
  state = TestAudioContext.initialState;
  onstatechange?: () => void;
  destination = {};
  decodeAudioData = vi.fn(async () => recordedBank());
  resume = vi.fn(async () => {});
  close = vi.fn(async () => {});

  createGain = vi.fn(() => ({
    context: this,
    gain: audioParam(),
    connect: vi.fn((destination: object) => destination),
    disconnect: vi.fn(),
  }));

  createStereoPanner = vi.fn(() => ({
    pan: { ...audioParam(), value: 0 },
    connect: vi.fn((destination: object) => destination),
  }));

  createBuffer = vi.fn((_channels: number, frames: number, sampleRate: number) => {
    const samples = new Float32Array(frames);
    return { sampleRate, getChannelData: () => samples };
  });

  createBufferSource = vi.fn(() => ({
    buffer: null as ReturnType<typeof recordedBank> | null,
    loop: false,
    playbackRate: { value: 1 },
    connect: vi.fn(),
    start: vi.fn(),
  }));

  createOscillator = vi.fn(() => ({
    frequency: audioParam(),
    connect: vi.fn((destination: ReturnType<TestAudioContext['createGain']>) => destination),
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
let homeChordMs: number;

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
  ({ cozyAudio, homeChordMs } = await import('../lib/audio'));
});

it('schedules the closing low C at the window beat without waiting for a timer tick', () => {
  vi.useFakeTimers();
  cozyAudio.playLightsOnFinale();
  const ctx = TestAudioContext.latest;
  const lowCs = ctx.createOscillator.mock.results.flatMap(({ value }) =>
    value.frequency.setValueAtTime.mock.calls.filter(([pitch]: [number, number]) => Math.abs(pitch - 130.81) < 0.01),
  );
  expect(homeChordMs).toBe(5980);
  expect(lowCs).toEqual([[expect.closeTo(130.81), ctx.currentTime], [expect.closeTo(130.81), ctx.currentTime + 5.98]]);

  const scheduled = ctx.createOscillator.mock.calls.length;
  cozyAudio.playLightsOnFinale();
  expect(ctx.createOscillator).toHaveBeenCalledTimes(scheduled);

  ctx.currentTime += 7;
  vi.advanceTimersByTime(7000);
  expect(ctx.createOscillator).toHaveBeenCalledTimes(scheduled);
  expect(vi.getTimerCount()).toBe(0);
});

it('trades the original melody between Ruby and Mint and centers both at the house', () => {
  vi.useFakeTimers();
  cozyAudio.playLightsOnFinale();
  const ctx = TestAudioContext.latest;
  expect(ctx.createStereoPanner).toHaveBeenCalledTimes(2);
  const ruby = ctx.createStereoPanner.mock.results[0]!.value;
  const mint = ctx.createStereoPanner.mock.results[1]!.value;
  expect(ruby.pan.setValueAtTime.mock.calls[0]?.[0]).toBeLessThan(-0.2);
  expect(mint.pan.setValueAtTime.mock.calls[0]?.[0]).toBeGreaterThan(0.2);
  for (const voice of [ruby, mint]) {
    expect(voice.pan.setValueAtTime).toHaveBeenCalledWith(expect.any(Number), ctx.currentTime);
    expect(voice.pan.linearRampToValueAtTime).toHaveBeenCalledWith(0, ctx.currentTime + 5.98);
  }

  const tones = ctx.createOscillator.mock.results.map(({ value }) => {
    const [pitch, start] = value.frequency.setValueAtTime.mock.calls[0]!;
    const envelope = value.connect.mock.calls[0]![0];
    const output = envelope.connect.mock.calls[0]![0];
    return { pitch, age: start - ctx.currentTime, output };
  });
  const melody = tones.filter(({ age }) => age >= 0.9 && age < 5.98 - 0.001);
  for (const [beat, midi, voice] of [
    [2, 76, ruby], [3, 79, ruby], [4, 84, ruby], [6, 79, mint], [7, 76, mint],
    [8, 74, mint], [9, 69, ruby], [10, 72, mint], [11, 74, ruby],
  ] as const) {
    const strike = melody.filter(({ age }) => Math.abs(age - beat * 0.46) < 0.001);
    expect(strike).toHaveLength(2);
    expect(strike).toEqual(expect.arrayContaining([
      { pitch: expect.closeTo(440 * 2 ** ((midi - 69) / 12)), age: expect.any(Number), output: voice },
    ]));
  }
  expect(melody).toHaveLength(18);
  const mix = ctx.createGain.mock.results.find(({ value }) =>
    value.connect.mock.calls.some(([destination]: [object]) => destination === ctx.destination),
  )?.value;
  for (const tone of tones.filter(({ age }) => age >= 5.98 - 0.001)) {
    expect(tone.output).toBe(mix);
  }
});

afterEach(() => {
  cozyAudio.dispose();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it.each([
  ['ruby', true, 523.25, -1],
  ['mint', false, 783.99, 1],
] as const)('lets the %s half ring softly from its side of the window', (_half, left, pitch, side) => {
  vi.useFakeTimers();
  cozyAudio.playWindowNote(left);
  const ctx = TestAudioContext.latest;
  const tones = ctx.createOscillator.mock.results.map(({ value }) => value);
  const fundamental = tones.find(voice => Math.abs(voice.frequency.setValueAtTime.mock.calls[0]![0] - pitch) < 0.01);
  expect(fundamental).toBeDefined();
  const onset = fundamental!.frequency.setValueAtTime.mock.calls[0]![1] - ctx.currentTime;
  expect(onset).toBeGreaterThan(0.05);
  expect(onset).toBeLessThan(0.09);

  const pan = ctx.createStereoPanner.mock.results[0]?.value;
  expect(pan).toBeDefined();
  expect(pan!.pan.value * side).toBeGreaterThan(0.1);
  expect(pan!.pan.value * side).toBeLessThan(0.45);
  expect(ctx.createGain.mock.results.some(({ value }) =>
    value.connect.mock.calls.some(([destination]: [object]) => destination === pan),
  )).toBe(true);

  const glass = tones.find(voice => voice.frequency.setValueAtTime.mock.calls[0]![0] > pitch * 2.2);
  expect(glass).toBeDefined();
  expect(glass!.stop.mock.calls[0]?.[0]).toBeLessThan(fundamental!.stop.mock.calls[0]![0]);
  expect(ctx.createBufferSource).not.toHaveBeenCalled();
  expect(vi.getTimerCount()).toBe(0);
});

it('centers the two pitches over a soft low C after the recorded window snap', async () => {
  await cozyAudio.preload();
  vi.useFakeTimers();

  const take = recordedTake('join', 0, 4);
  expect(cozyAudio.playContact('join', 4)).toBe(take.lockMs);
  const ctx = TestAudioContext.latest;
  const gainsBeforeChord = ctx.createGain.mock.calls.length;
  const pansBeforeChord = ctx.createStereoPanner.mock.calls.length;
  cozyAudio.playWindowChord();

  expect(ctx.createBufferSource).toHaveBeenCalledOnce();
  expect(ctx.createBufferSource.mock.results[0]?.value.start)
    .toHaveBeenCalledExactlyOnceWith(0, take.offset, take.duration);
  expect(vi.getTimerCount()).toBe(0);

  const notes = ctx.createOscillator.mock.results.map(({ value }) => value.frequency.setValueAtTime.mock.calls[0]!);
  const [bass, ruby, mint, third, fifth] = [130.81, 523.25, 783.99, 329.63, 392].map(pitch =>
    notes.find(([frequency]) => Math.abs(frequency - pitch) < 0.01)?.[1] ?? 0,
  );
  expect(bass).toBeGreaterThanOrEqual(ctx.currentTime + take.lockMs / 1000);
  expect(ruby).toBeGreaterThan(bass!);
  expect(mint).toBeGreaterThan(ruby!);
  expect(mint).toBeLessThan(ctx.currentTime + 0.13);
  expect(third).toBeGreaterThan(mint!);
  expect(fifth).toBeGreaterThan(third!);
  expect(ctx.createStereoPanner.mock.results.slice(pansBeforeChord).every(({ value }) => value.pan.value === 0))
    .toBe(true);

  // The sum of the voice peaks bounds the level even when the chord folds down to mono.
  const peaks = ctx.createGain.mock.results.slice(gainsBeforeChord).flatMap(({ value }) => {
    const node = value as ReturnType<TestAudioContext['createGain']>;
    return node.gain.linearRampToValueAtTime.mock.calls.map(([level]) => level);
  });
  expect(peaks.reduce((sum, level) => sum + level, 0)).toBeLessThan(0.145);
});

it.each(['muted', 'interrupted'] as const)(
  'skips window cues while %s and waits for a fresh cue when audio returns',
  state => {
    cozyAudio.playWindowNote(true);
    const ctx = TestAudioContext.latest;
    const firstVoice = ctx.createOscillator.mock.calls.length;
    const mix = ctx.createGain.mock.results.find(({ value }) =>
      value.connect.mock.calls.some(([destination]: [object]) => destination === ctx.destination),
    )?.value;

    if (state === 'muted') {
      cozyAudio.setMuted(true);
      expect(mix?.gain.setTargetAtTime).toHaveBeenCalledWith(0, ctx.currentTime, expect.any(Number));
    } else {
      ctx.changeState('interrupted' as AudioContextState);
      expect(mix?.disconnect).toHaveBeenCalledOnce();
    }
    cozyAudio.playWindowNote(false);
    cozyAudio.playWindowChord();
    expect(ctx.createOscillator).toHaveBeenCalledTimes(firstVoice);
    expect(ctx.resume).not.toHaveBeenCalled();

    if (state === 'muted') cozyAudio.setMuted(false);
    else ctx.changeState('running');
    expect(ctx.createOscillator).toHaveBeenCalledTimes(firstVoice);
    cozyAudio.playWindowChord();
    expect(ctx.createOscillator.mock.calls.length).toBeGreaterThan(firstVoice);
  },
);

it('gives each gesture a short, quiet musical reply in both builder voices', () => {
  cozyAudio.unlock();
  const ctx = TestAudioContext.latest;
  const motifs = { A: new Set<string>(), B: new Set<string>() };

  for (const emote of EMOTE_KINDS) {
    cozyAudio.silence();
    const [voiceA, voiceB] = (['A', 'B'] as const).map(slot => {
      ctx.createOscillator.mockClear();
      cozyAudio.playReaction(emote, slot);
      const notes = ctx.createOscillator.mock.results.map(({ value: oscillator }) => {
        expect(oscillator.stop.mock.calls[0]?.[0]).toBeLessThanOrEqual(ctx.currentTime + 0.4);
        return oscillator.frequency.setValueAtTime.mock.calls[0];
      });
      expect(notes.length).toBeGreaterThanOrEqual(2);
      const motif = JSON.stringify(notes);
      motifs[slot].add(motif);
      return motif;
    });
    expect(voiceA).not.toBe(voiceB);
  }

  expect(motifs.A.size).toBe(EMOTE_KINDS.length);
  expect(motifs.B.size).toBe(EMOTE_KINDS.length);
  const peaks = ctx.createGain.mock.results.flatMap(({ value }) => {
    const node = value as ReturnType<TestAudioContext['createGain']>;
    return node.gain.linearRampToValueAtTime.mock.calls.map(([peak]) => peak);
  });
  expect(Math.max(...peaks)).toBeGreaterThan(0);
  expect(Math.max(...peaks)).toBeLessThan(0.025);
  expect(ctx.createBufferSource).not.toHaveBeenCalled();
});

it('lets both builders reply together and limits rapid taps separately', () => {
  cozyAudio.playReaction('wave', 'A');
  const ctx = TestAudioContext.latest;
  const firstVoice = ctx.createOscillator.mock.calls.length;

  for (let tap = 0; tap < 10; tap++) cozyAudio.playReaction('cheer', 'A');
  expect(ctx.createOscillator).toHaveBeenCalledTimes(firstVoice);

  cozyAudio.playReaction('cocoa', 'B');
  const bothVoices = ctx.createOscillator.mock.calls.length;
  expect(bothVoices).toBeGreaterThan(firstVoice);
  cozyAudio.playReaction('cheer', 'B');
  expect(ctx.createOscillator).toHaveBeenCalledTimes(bothVoices);

  ctx.currentTime += 0.31;
  cozyAudio.playReaction('heart', 'A');
  const afterWave = ctx.createOscillator.mock.calls.length;
  expect(afterWave).toBeGreaterThan(bothVoices);
  cozyAudio.playReaction('heart', 'B');
  expect(ctx.createOscillator).toHaveBeenCalledTimes(afterWave);

  ctx.currentTime += 0.1;
  cozyAudio.playReaction('heart', 'B');
  expect(ctx.createOscillator.mock.calls.length).toBeGreaterThan(afterWave);
});

it.each(['muted', 'hidden', 'suspended'] as const)(
  'drops gestures while %s and accepts a fresh one when sound returns',
  state => {
    cozyAudio.playReaction('wave', 'A');
    const ctx = TestAudioContext.latest;
    const voice = ctx.createOscillator.mock.calls.length;
    const hidden = vi.spyOn(document, 'hidden', 'get');
    const setBlocked = {
      muted: (blocked: boolean) => cozyAudio.setMuted(blocked),
      hidden: (blocked: boolean) => {
        hidden.mockReturnValue(blocked);
        cozyAudio.onVisibilityChange();
      },
      suspended: (blocked: boolean) => ctx.changeState(blocked ? 'suspended' : 'running'),
    }[state];

    setBlocked(true);
    cozyAudio.playReaction('sparkle', 'B');
    expect(ctx.createOscillator).toHaveBeenCalledTimes(voice);
    expect(ctx.resume).not.toHaveBeenCalled();

    setBlocked(false);
    expect(ctx.createOscillator).toHaveBeenCalledTimes(voice);
    cozyAudio.playReaction('wave', 'A');
    expect(ctx.createOscillator.mock.calls.length).toBeGreaterThan(voice);
  },
);

describe('first fire playback', () => {
  it('plays one quiet clip through the game mix with room for the preceding clicks', () => {
    vi.useFakeTimers();
    cozyAudio.unlock();
    const ctx = TestAudioContext.latest;

    cozyAudio.playFirstFire();

    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    const source = ctx.createBufferSource.mock.results[0]!.value;
    const mix = ctx.createGain.mock.results[0]!.value;
    expect(source.connect).toHaveBeenCalledExactlyOnceWith(mix);
    expect(mix.connect).toHaveBeenCalledExactlyOnceWith(ctx.destination);
    expect(source.start).toHaveBeenCalledOnce();
    expect(source.loop).toBe(false);

    const buffer = source.buffer!;
    const samples = buffer.getChannelData();
    expect(samples.length / buffer.sampleRate).toBeLessThan(0.55);
    expect(peak(samples).level).toBeGreaterThan(0.012);
    expect(peak(samples).level).toBeLessThan(0.06);
    expect(peak(samples.subarray(0, 0.035 * buffer.sampleRate)).level).toBeLessThan(0.009);
    expect(peak(samples.subarray(-0.035 * buffer.sampleRate)).level).toBeLessThan(0.001);
  });

  it.each(['muted', 'hidden', 'suspended', 'closed', 'disposed'] as const)(
    'drops the cue while %s and plays only a new cue once audio is ready',
    state => {
      cozyAudio.unlock();
      const ctx = TestAudioContext.latest;
      const hidden = vi.spyOn(document, 'hidden', 'get');
      const setBlocked = {
        muted: (blocked: boolean) => cozyAudio.setMuted(blocked),
        hidden: (blocked: boolean) => {
          hidden.mockReturnValue(blocked);
          cozyAudio.onVisibilityChange();
        },
        suspended: (blocked: boolean) => ctx.changeState(blocked ? 'suspended' : 'running'),
        closed: (blocked: boolean) => blocked ? ctx.changeState('closed') : cozyAudio.unlock(),
        disposed: (blocked: boolean) => blocked ? cozyAudio.dispose() : cozyAudio.unlock(),
      }[state];

      setBlocked(true);
      cozyAudio.playFirstFire();
      expect(TestAudioContext.latest).toBe(ctx);
      expect(ctx.createBufferSource).not.toHaveBeenCalled();
      expect(ctx.resume).not.toHaveBeenCalled();

      setBlocked(false);
      const ready = TestAudioContext.latest;
      expect(ready.createBufferSource).not.toHaveBeenCalled();
      cozyAudio.playFirstFire();
      expect(ready.createBufferSource).toHaveBeenCalledOnce();
    },
  );
});

describe('brick cue playback', () => {
it('avoids a muted download and still plays the recording after unmuting', async () => {
    cozyAudio.setMuted(true);
    await cozyAudio.preload();
    expect(fetch).not.toHaveBeenCalled();

    cozyAudio.setMuted(false);
    await cozyAudio.preload();
    cozyAudio.playContact('snap', 4);
    expect(fetch).toHaveBeenCalledOnce();
    expect(TestAudioContext.latest.createBufferSource).toHaveBeenCalledOnce();
  });

  it('recovers the same recorded take if the device cannot decode compressed audio', async () => {
    let attempts = 0;
    class WavDecoder extends TestOfflineAudioContext {
      decodeAudioData = async () => {
        attempts++;
        if (attempts === 1) throw new Error('Format not supported');
        return recordedBank();
      };
    }
    vi.stubGlobal('OfflineAudioContext', WavDecoder);
    await Promise.all([cozyAudio.preload(), cozyAudio.preload()]);
    cozyAudio.playContact('snap', 4, { variant: 2 });
    expect(TestAudioContext.latest.createBufferSource).toHaveBeenCalledOnce();
    const source = TestAudioContext.latest.createBufferSource.mock.results[0]?.value;
    const take = recordedTake('snap', 2, 4);
    expect(source?.start).toHaveBeenCalledExactlyOnceWith(0, take.offset, take.duration);
    expect(vi.mocked(fetch).mock.calls.map(([url]) => String(url).split('?')[0]?.split('.').pop()))
      .toEqual(['flac', 'wav']);
  });

  it('never reinstates a recording decoded after the table closed', async () => {
    let finish!: () => void;
    class SlowDecoder extends TestOfflineAudioContext {
      decodeAudioData = () => new Promise<ReturnType<typeof recordedBank>>(done => {
        finish = () => done(recordedBank());
      });
    }
    vi.stubGlobal('OfflineAudioContext', SlowDecoder);
    const opening = cozyAudio.preload();
    await vi.waitFor(() => expect(finish).toBeDefined());
    cozyAudio.dispose();
    finish();
    await opening;
    cozyAudio.playContact('snap');
    expect(TestAudioContext.latest.createBufferSource).not.toHaveBeenCalled();
  });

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
    // Module loading and WAV parsing on a busy test host can take longer than
    // a real tap's 70 ms deadline. The next test checks both sides of it.
    vi.useFakeTimers();
    vi.stubGlobal('OfflineAudioContext', undefined);
    cozyAudio.unlock();
    cozyAudio.playContact('pickup');
    const ctx = TestAudioContext.latest;
    await vi.advanceTimersByTimeAsync(0);
    expect(ctx.createBufferSource).toHaveBeenCalledOnce();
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

  it('keeps one recorded attack per tap and gives the quiet pickup a short moving tail', async () => {
    await cozyAudio.preload();
    for (let tap = 0; tap < 4; tap++) cozyAudio.playContact('pickup', 1, { variant: 1 });

    const ctx = TestAudioContext.latest;
    expect(ctx.createBufferSource).toHaveBeenCalledTimes(4);
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    for (const { value: source } of ctx.createBufferSource.mock.results) {
      expect(source.start).toHaveBeenCalledExactlyOnceWith(0, 0.14, 0.14);
      expect(source.playbackRate.value).toBe(1.04);
    }

    const raw = recordedBank();
    const first = ctx.createBufferSource.mock.results[0];
    const samples = first?.type === 'return' ? first.value.buffer?.getChannelData() : undefined;
    const frameAt = (seconds: number) => Math.round(seconds * raw.sampleRate);
    const attack = peak(samples!.subarray(frameAt(0.14), frameAt(0.15)));
    const original = peak(raw.getChannelData().subarray(frameAt(0.14), frameAt(0.15)));
    expect(attack.frame).toBe(original.frame);
    expect(attack.level).toBeGreaterThan(original.level * 0.85);

    const rush = samples!.subarray(frameAt(0.19), frameAt(0.225));
    const rms = Math.sqrt(rush.reduce((energy, sample) => energy + sample ** 2, 0) / rush.length);
    expect(rms).toBeGreaterThan(0.003);
    expect(peak(rush).level).toBeLessThan(0.06);
    expect(peak(samples!.subarray(frameAt(0.27), frameAt(0.28))).level).toBeLessThan(0.002);
  });

  it('matches the six recorded snaps without shifting the click or replaying a source', async () => {
    await cozyAudio.preload();
    const raw = recordedBank();
    const levels = [];
    for (let variant = 0; variant < 6; variant++) {
      const take = recordedTake('snap', variant, 4);
      expect(cozyAudio.playContact('snap', 4, { partner: true, variant })).toBe(take.lockMs);
      const source = TestAudioContext.latest.createBufferSource.mock.results[variant]?.value;
      expect(source?.start).toHaveBeenCalledExactlyOnceWith(0, take.offset, take.duration);
      expect(source?.playbackRate.value).toBe(take.rate);

      const start = Math.round(take.offset * raw.sampleRate);
      const end = Math.round((take.offset + take.duration) * raw.sampleRate);
      const cut = source!.buffer!.getChannelData().subarray(start, end);
      const strongest = peak(cut);
      const original = peak(raw.getChannelData().subarray(start, end));
      expect(strongest.frame).toBe(original.frame);
      levels.push(strongest.level);

      if (variant === 5) {
        const earlyKnock = peak(cut.subarray(0, strongest.frame - Math.round(0.015 * raw.sampleRate)));
        expect(earlyKnock.level).toBeLessThan(strongest.level * 0.65);
      }
    }
    expect(Math.max(...levels) - Math.min(...levels)).toBeLessThan(0.02);
    expect(TestAudioContext.latest.createBufferSource).toHaveBeenCalledTimes(6);
  });

  it('cuts the old mix on mute and page hide and preserves placement timing while silent', async () => {
    vi.useFakeTimers();
    await cozyAudio.preload();
    cozyAudio.playLightsOnFinale();
    const ctx = TestAudioContext.latest;
    const scheduled = ctx.createOscillator.mock.calls.length;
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
    ctx.currentTime += homeChordMs / 1000;
    vi.advanceTimersByTime(homeChordMs);
    expect(ctx.createOscillator).toHaveBeenCalledTimes(scheduled);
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
