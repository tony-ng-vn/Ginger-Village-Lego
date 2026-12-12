import { BRICK_CATALOG_BY_KIND, getRotatedFootprint, type BlueprintTarget } from '@gingerbread/domain';
import { Box3, MathUtils, Matrix4, Ray, Vector2, Vector3, Vector4, WebGPUCoordinateSystem, type Camera } from 'three';
import { gridToWorldCenter } from './coords';

type Viewport = { left: number; top: number; width: number; height: number };

const edgeSlopSq = 6 ** 2;
const boxFaces = [
  [0, 2, 6, 4], [1, 3, 7, 5],
  [0, 1, 5, 4], [2, 3, 7, 6],
  [0, 1, 3, 2], [4, 5, 7, 6],
];

function createEnvelope() {
  const center = new Vector3();
  const size = new Vector3();
  const box = new Box3();
  let previous: BlueprintTarget | undefined;
  return {
    center,
    box,
    set(target: BlueprintTarget) {
      if (previous === target) return;
      const { footprint } = BRICK_CATALOG_BY_KIND[target.brickKind];
      const { grid, requiredRotation } = target;
      const { w, h, d } = getRotatedFootprint(footprint, requiredRotation);
      center.set(...gridToWorldCenter(grid, footprint, requiredRotation));
      box.setFromCenterAndSize(center, size.set(w, h, d));
      previous = target;
    },
  };
}

function clipDepth(input: Vector4[], count: number, output: Vector4[], z: number, w: number) {
  let length = 0;
  let from = input[count - 1]!;
  let fromDepth = from.z * z + from.w * w;
  for (let i = 0; i < count; i++) {
    const to = input[i]!;
    const toDepth = to.z * z + to.w * w;
    if ((fromDepth < 0) !== (toDepth < 0)) {
      output[length++]!.lerpVectors(from, to, fromDepth / (fromDepth - toDepth));
    }
    if (toDepth >= 0) output[length++]!.copy(to);
    from = to;
    fromDepth = toDepth;
  }
  return length;
}

function segmentDistanceSq(from: Vector2, to: Vector2) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const t = MathUtils.clamp(-(from.x * dx + from.y * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return (from.x + t * dx) ** 2 + (from.y + t * dy) ** 2;
}

export function createTargetPicker() {
  const ownEnvelope = createEnvelope();
  const otherEnvelope = createEnvelope();
  const ray = new Ray();
  const rayEnd = new Vector3();
  const hit = new Vector3();
  const worldToClip = new Matrix4();
  const pointer = new Vector2();
  const halfSize = new Vector2();
  const projectedCenter = new Vector4();
  const corners = Array.from({ length: 8 }, () => new Vector4());
  const faces = boxFaces.map(face => face.map(index => corners[index]!));
  const nearFace = Array.from({ length: 6 }, () => new Vector4());
  const farFace = Array.from({ length: 6 }, () => new Vector4());
  const from = new Vector2();
  const to = new Vector2();

  function toPointerOffset(point: Vector4, offset: Vector2) {
    return offset.set(point.x / point.w, point.y / point.w).sub(pointer).multiply(halfSize);
  }

  function centerDistanceSq(center: Vector3, nearZ: number) {
    const { x, y, z, w } = projectedCenter.set(center.x, center.y, center.z, 1).applyMatrix4(worldToClip);
    if (w <= 0 || Math.abs(x) > w || Math.abs(y) > w || z < nearZ * w || z > w) return Infinity;
    return toPointerOffset(projectedCenter, to).lengthSq();
  }

  function hitDistanceSq(box: Box3, rayLengthSq: number) {
    if (box.containsPoint(ray.origin)) return 0;
    if (!ray.intersectBox(box, hit)) return Infinity;
    const distanceSq = ray.origin.distanceToSquared(hit);
    return distanceSq <= rayLengthSq ? distanceSq : Infinity;
  }

  function edgeDistanceSq({ min, max }: Box3, nearZ: number) {
    for (let i = 0; i < corners.length; i++) {
      corners[i]!.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z, 1)
        .applyMatrix4(worldToClip);
    }

    // Once the ray misses, the closest projected face edge lies on the silhouette.
    // Clip before dividing by w so a face behind the camera cannot create a false edge.
    let best = Infinity;
    for (const face of faces) {
      const nearCount = clipDepth(face, face.length, nearFace, 1, -nearZ);
      if (nearCount === 0) continue;
      const count = clipDepth(nearFace, nearCount, farFace, -1, 1);
      if (count === 0) continue;

      toPointerOffset(farFace[count - 1]!, from);
      for (let i = 0; i < count; i++) {
        toPointerOffset(farFace[i]!, to);
        best = Math.min(best, segmentDistanceSq(from, to));
        from.copy(to);
      }
    }
    return best;
  }

  return (x: number, y: number, camera: Camera, size: Viewport,
    own: BlueprintTarget, other: BlueprintTarget | null, aligned: boolean): BlueprintTarget | null => {
    const px = x - size.left;
    const py = y - size.top;
    if (!(px >= 0 && px < size.width && py >= 0 && py < size.height)) return null;

    camera.updateWorldMatrix(true, false);
    halfSize.set(size.width / 2, size.height / 2);
    pointer.set(px / halfSize.x - 1, 1 - py / halfSize.y);
    const nearZ = camera.coordinateSystem === WebGPUCoordinateSystem ? 0 : -1;
    ray.origin.set(pointer.x, pointer.y, nearZ).unproject(camera);
    rayEnd.set(pointer.x, pointer.y, 1).unproject(camera);
    const rayLengthSq = rayEnd.distanceToSquared(ray.origin);
    ray.direction.subVectors(rayEnd, ray.origin).normalize();

    ownEnvelope.set(own);
    if (other) otherEnvelope.set(other);
    const ownHit = hitDistanceSq(ownEnvelope.box, rayLengthSq);
    const otherHit = other ? hitDistanceSq(otherEnvelope.box, rayLengthSq) : Infinity;
    if (ownHit < otherHit) return own;
    if (otherHit < ownHit) return other;

    worldToClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const ownCenter = centerDistanceSq(ownEnvelope.center, nearZ);
    const otherCenter = other ? centerDistanceSq(otherEnvelope.center, nearZ) : Infinity;
    if (ownHit < Infinity) return otherCenter < ownCenter ? other : own;

    const ownEdge = edgeDistanceSq(ownEnvelope.box, nearZ);
    const otherEdge = other ? edgeDistanceSq(otherEnvelope.box, nearZ) : Infinity;
    if (Math.min(ownEdge, otherEdge) <= edgeSlopSq) {
      return otherEdge < ownEdge || (otherEdge === ownEdge && otherCenter < ownCenter) ? other : own;
    }

    const ownCatch = ownCenter < (aligned ? 46 : 36) ** 2 ? ownCenter : Infinity;
    const otherCatch = otherCenter < 36 ** 2 ? otherCenter : Infinity;
    if (otherCatch < ownCatch) return other;
    return ownCatch < Infinity ? own : null;
  };
}
