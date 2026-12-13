import { useEffect, useRef, useState } from 'react';
import { useThree } from '@react-three/fiber';
import {
  Box3, type ShaderMaterial, Group, OrthographicCamera,
  Scene, SRGBColorSpace, Vector3, WebGLRenderTarget, type Object3D, type WebGLRenderer,
} from 'three';
import type { BlueprintTarget } from '@gingerbread/domain';
import { planBook, type HousePlan } from '../lib/housePlans';
import { lightPortrait } from './printInk';
import { BrickMesh } from './BrickMesh';
import { height, width, portrait, printKey, savePortrait } from './piecePrints';
import { uprightPixels } from './uprightPixels';

function cameraFor(model: Object3D, kind: BlueprintTarget['brickKind']) {
  const camera = new OrthographicCamera(-.6, .6, .5, -.5, .1, 100);
  if (kind.startsWith('heart')) camera.position.set(0, 3, 24);
  else if (kind === 'peppermint_candy_cane') camera.position.set(-10, 10, 22);
  else camera.position.set(13, 10, 22);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const bounds = new Box3().setFromObject(model).applyMatrix4(camera.matrixWorldInverse);
  const size = bounds.getSize(new Vector3());
  const center = bounds.getCenter(new Vector3());
  camera.left += center.x;
  camera.right += center.x;
  camera.top += center.y;
  camera.bottom += center.y;
  camera.zoom = .91 / Math.max(size.x / 1.2, size.y);
  camera.updateProjectionMatrix();
  return camera;
}

async function print(gl: WebGLRenderer, piece: BlueprintTarget, holder: Group, inks: ShaderMaterial[]) {
  const model = holder.children[0]?.clone();
  if (!model || gl.getContext().isContextLost()) return;
  model.position.set(0, 0, 0);
  const scene = new Scene();
  lightPortrait(model, inks);
  scene.add(model);
  const camera = cameraFor(model, piece.brickKind);
  const target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace, samples: 4 });
  const before = gl.getRenderTarget();
  const alpha = gl.getClearAlpha();
  const shadows = gl.shadowMap.needsUpdate;
  const pixels = new Uint8Array(width * height * 4);
  try {
    let read;
    try {
      gl.setClearAlpha(0);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      read = gl.readRenderTargetPixelsAsync(target, 0, 0, width, height, pixels);
    } finally {
      gl.setRenderTarget(before);
      gl.setClearAlpha(alpha);
      gl.shadowMap.needsUpdate = shadows;
    }
    await read;
  } finally {
    target.dispose();
  }
  if (gl.getContext().isContextLost()) return;
  savePortrait(piece, uprightPixels(pixels, width, height));
}

export function PrintAhead({ plan, page }: { plan: HousePlan; page: number }) {
  const getScene = useThree(state => state.get);
  const model = useRef<Group>(null);
  const [piece, setPiece] = useState<BlueprintTarget>();
  const attempted = useRef(new Set<string>());
  const inks = useRef<ShaderMaterial[]>([]);
  useEffect(() => () => {
    inks.current.forEach(ink => ink.dispose());
    inks.current.length = 0;
  }, []);
  const book = planBook(plan);

  // A fast turn or a fresh visit can open a page before its prints exist.
  // Keep the pending timer when the same drawing is still needed.
  const next = piece ? undefined : book.slice(2 * (page - 1), 2 * (page + 5))
    .find(t => !portrait(t) && !attempted.current.has(printKey(t)));
  useEffect(() => {
    if (!next) return;
    const timer = window.setTimeout(() => setPiece(next), 80);
    return () => clearTimeout(timer);
  }, [next]);

  useEffect(() => {
    if (!piece || !model.current) return;
    const { gl, camera, scene } = getScene();
    attempted.current.add(printKey(piece));
    // The book keeps the bundled print if this device cannot read back an offscreen frame.
    const done = () => setPiece(undefined);
    void print(gl, piece, model.current, inks.current).then(done, done);
    // The print uses its own tiny shader. Ask the driver to start linking
    // the same model for the real table while it is still off screen.
    if (!gl.getContext().isContextLost()) gl.compile(model.current, camera, scene);
  }, [getScene, piece]);

  if (!piece) return null;
  return (
    <group ref={model} visible={false}>
      <BrickMesh brickKind={piece.brickKind} layer={piece.layer} grid={piece.grid}
        rotation={0} colorVariant={piece.defaultColorVariant} isNight={false} />
    </group>
  );
}
