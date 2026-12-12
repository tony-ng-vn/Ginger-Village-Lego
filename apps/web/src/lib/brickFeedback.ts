export type Contact = 'pickup' | 'align' | 'snap' | 'miss';

const CONTACT_MS = 103;
const LATCH_MS = 21;
export const HOVER_HEIGHT = 0.72;

export function seatPose(elapsed: number, still: boolean) {
  const t = still ? CONTACT_MS + LATCH_MS : Math.max(0, elapsed);
  if (t < CONTACT_MS) {
    const fall = (t / CONTACT_MS) ** 2;
    return { height: HOVER_HEIGHT * (1 - fall) + 0.18 * fall, contact: false };
  }
  return { height: 0.18 * Math.max(0, 1 - (t - CONTACT_MS) / LATCH_MS), contact: true };
}

// A short scrape excites the shell, then the studs catch. Bigger shells ring lower.
export function contactSound(kind: Contact, rate: number, studs: number, seed: number) {
  const samples = new Float32Array(Math.ceil(rate * 0.12));
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const size = Math.min(8, Math.max(1, studs));
  const tuning = (0.96 + random() * 0.08) / size ** 0.16;

  function strike(ms: number, level: number, pitch: number, decay: number) {
    const start = Math.round(ms * rate / 1000);
    const modes = [525, 1290, 2390, 3910, 5760].map((hz, i) => ({
      frequency: Math.PI * 2 * hz * pitch * tuning * (0.97 + 0.06 * random()),
      gain: [0.28, 0.54, 0.63, 0.48, 0.29][i]!,
      damping: (80 + i * 70) / decay,
    }));
    let last = 0;
    for (let i = start; i < samples.length; i++) {
      const t = (i - start) / rate;
      const noise = random() * 2 - 1;
      let value = (noise - last * 0.48) * Math.exp(-t * 440 / decay);
      last = noise;
      for (const mode of modes) {
        value += mode.gain * Math.sin(mode.frequency * t) * Math.exp(-mode.damping * t);
      }
      samples[i] = samples[i]! + level * value;
    }
  }
  switch (kind) {
    case 'pickup':
      strike(0, 0.6, 0.94, 0.63);
      strike(12, 0.34, 1.36, 0.54);
      strike(32, 0.13, 1.16, 0.46);
      break;
    case 'align':
      strike(0, 0.4, 1.46, 0.43);
      break;
    case 'miss':
      strike(0, 0.45, 0.55, 0.68);
      strike(29, 0.26, 0.42, 0.61);
      break;
    case 'snap':
      strike(0, 0.36, 1.25, 0.58);
      strike(LATCH_MS, 1, 1, 1);
      strike(LATCH_MS + 3 + random() * 3, 0.42, 0.73, 0.85);
      strike(LATCH_MS + 9, 0.17, 0.46, 1.15);
      break;
  }
  const peak = samples.reduce((max, value) => Math.max(max, Math.abs(value)), 0);
  const amplitude = { snap: 0.47, pickup: 0.24, align: 0.1, miss: 0.18 }[kind];
  for (let i = 0; i < samples.length; i++) samples[i] = samples[i]! * amplitude / peak;
  return samples;
}
