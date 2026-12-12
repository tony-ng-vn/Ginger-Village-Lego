import { createRoot, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { vi } from 'vitest';

extend(THREE);

export function testRoot(width = 390, height = 780, position?: [number, number, number]) {
  const gl = { render: vi.fn(), setSize: vi.fn(), setPixelRatio: vi.fn() };
  return createRoot(document.createElement('canvas')).configure({
    gl: gl as unknown as THREE.WebGLRenderer,
    size: { width, height, top: 0, left: 0 },
    ...(position && { camera: { position } }),
    frameloop: 'never',
  });
}
