import { useStore } from '@react-three/fiber';
import type { ColorVariantSpec } from '@gingerbread/domain';

// Only catalog options can index a mold. Keep geometry and textures local to
// one canvas so unloading a house cannot dispose a neighbor's shared buffers.
export function catalogMold<A extends (string | boolean | ColorVariantSpec)[], T>(make: (...args: A) => T) {
  const stores = new WeakMap<ReturnType<typeof useStore>, Map<string, T>>();
  return function useMold(...args: A) {
    const root = useStore();
    let shapes = stores.get(root);
    if (!shapes) {
      shapes = new Map();
      stores.set(root, shapes);
    }
    const key = JSON.stringify(args);
    let shape = shapes.get(key);
    if (shape === undefined) {
      shape = make(...args);
      shapes.set(key, shape);
    }
    return shape;
  };
}
