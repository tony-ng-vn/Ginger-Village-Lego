export function snapContact(_base: { w: number; d: number } | undefined, _viewX: number, _viewZ: number) {
  return {
    glint: { x: 0, z: 0 },
    grains: Array.from({ length: 6 }, () => ({ x: 0, y: 0, z: 0, vx: 3.6, vz: 0, lift: 1.5 })),
  };
}

export function snapGrainHeight(y: number, lift: number, seconds: number) {
  return y + lift * seconds - 2.6 * seconds * seconds;
}
