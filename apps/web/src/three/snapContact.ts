import type { JuiceBurst } from '../lib/bursts';

const grains = [
  { across: -0.086, y: 0.006, speed: 1.08, drift: -0.62, lift: 1.04, size: 0.124, color: '#fff1cd' },
  { across: 0.003, y: -0.01, speed: 1.32, drift: 0.18, lift: 1.19, size: 0.112, color: '#ffd594' },
  { across: 0.074, y: -0.024, speed: 0.95, drift: 0.78, lift: 0.94, size: 0.096, color: '#fff7df' },
];

export const snapGrainCount = grains.length;

export function snapContact(base: JuiceBurst['base'], viewX: number, viewZ: number) {
  const sideX = viewX < 0 ? -1 : 1;
  const sideZ = viewZ < 0 ? -1 : 1;
  const xFace = Math.abs(viewX) > Math.abs(viewZ);
  const nx = xFace ? sideX : 0;
  const nz = xFace ? 0 : sideZ;
  const studX = sideX * ((base?.w ?? 1) - 1) / 2;
  const studZ = sideZ * ((base?.d ?? 1) - 1) / 2;
  // The molded stud foot ends at .408. The glint clears the seated brick's side.
  const rim = 0.42;
  const seam = 0.512;
  return {
    glint: { x: studX + nx * seam, z: studZ + nz * seam, yaw: Math.atan2(nx, nz) },
    grains: grains.map(({ across, y, speed, drift, lift, size, color }) => ({
      x: studX + nx * rim + nz * across,
      y,
      z: studZ + nz * rim - nx * across,
      vx: nx * speed + nz * drift,
      vz: nz * speed - nx * drift,
      lift,
      size,
      color,
    })),
  };
}

export function snapGrainHeight(y: number, lift: number, seconds: number) {
  return y + seconds * (lift - 4.9 * seconds);
}
