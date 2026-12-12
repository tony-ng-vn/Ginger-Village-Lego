import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { ColorVariantSpec } from '@gingerbread/domain';
import { biscuit, clay, flour, paint, randomSequence, type Bead } from './miniatures';
import { Steam } from './Steam';

type FiresideProps = {
  variant: ColorVariantSpec;
  night: boolean;
  raycast: THREE.Mesh['raycast'];
};

const cream = '#fff4dd';
const tau = 2 * Math.PI;

function tint(base: string, color: string, amount: number) {
  return '#' + new THREE.Color(base).lerp(new THREE.Color(color), amount).getHexString();
}

function softBox(w: number, h: number, d: number, radius: number, segments = 1) {
  return mergeVertices(new RoundedBoxGeometry(w, h, d, segments, radius));
}

function turn(profile: [number, number][], segments = 20) {
  return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments);
}

function useModel<T extends Record<string, { dispose(): void }>>(
  build: (variant: ColorVariantSpec) => T, variant: ColorVariantSpec,
) {
  const model = useMemo(() => build(variant), [build, variant]);
  useEffect(() => () => {
    Object.values(model).forEach(resource => resource.dispose());
  }, [model]);
  return model;
}

// Keep the yarn in the texture so the weave softens as the camera pulls back.
function cloth(size: number, sample: (u: number, v: number) => THREE.Color) {
  const pixels = new Uint8Array(size * size * 4);
  const next = randomSequence(481);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const tone = sample((x + .5) / size, (y + .5) / size).getHex();
      const warp = (x >> 1) % 2 === (y >> 2) % 2;
      const thread = (warp ? x : y) % 2;
      const shade = .89 + thread * .08 + next() * .045;
      const index = (x + y * size) * 4;
      pixels[index] = (tone >> 16) * shade;
      pixels[index + 1] = ((tone >> 8) & 255) * shade;
      pixels[index + 2] = (tone & 255) * shade;
      pixels[index + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function rugModel(variant: ColorVariantSpec) {
  const icing = variant.icingHex ?? cream;
  const field = new THREE.Color(variant.primaryHex);
  const checks = new THREE.Color(variant.accentHex);
  const stripe = field.clone().multiplyScalar(.58);
  const stitch = new THREE.Color(icing);
  const weave = cloth(128, (u, v) => {
    const edge = Math.min(u, v, 1 - u, 1 - v);
    if (edge < .036) return stitch;
    if (edge < .067) return stripe;
    const x = (u - .067) * 8;
    const y = (v - .067) * 8;
    return (Math.floor(x) + Math.floor(y)) % 2 ? checks : field;
  });

  const tassels: Bead[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i += 1) {
      tassels.push([
        i % 3 === 1 ? variant.accentHex : icing,
        (i - 6) * .129, -.395, side * (.924 + .012 * (i % 2)), .039, .037, .061,
      ]);
    }
  }
  const backing = mergeGeometries([
    paint(softBox(1.85, .16, 1.83, .077).translate(0, -.42, 0), tint(variant.primaryHex, '#381b1b', .44)),
    paint(softBox(1.88, .082, 1.85, .039).translate(0, -.366, 0), icing),
    clay(tassels),
  ])!;
  const top = softBox(1.83, .114, 1.8, .055, 2).translate(0, -.321, 0);
  return { backing, top, weave };
}

export function Rug({ variant, raycast }: FiresideProps) {
  const { backing, top, weave } = useModel(rugModel, variant);
  return (
    <>
      <mesh geometry={backing} receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.92} />
      </mesh>
      <mesh geometry={top} receiveShadow raycast={raycast}>
        <meshStandardMaterial map={weave} roughness={.91} />
      </mesh>
    </>
  );
}

function chairModel(variant: ColorVariantSpec) {
  const primary = variant.primaryHex;
  const icing = variant.icingHex ?? cream;
  const base = tint(primary, '#261b1f', .34);
  const seat = tint(primary, icing, .13);
  const foot = turn([[0, -1], [.071, -1], [.093, -.976], [.093, -.928], [.075, -.884], [0, -.884]], 12);
  const parts = [
    paint(softBox(.878, .358, .839, .124, 2).translate(0, -.734, .019), base),
    paint(softBox(.824, 1.263, .281, .132, 2).rotateX(-.1).translate(0, .045, -.28), primary),
    paint(softBox(.656, .927, .144, .07, 2).rotateX(-.1).translate(0, .132, -.174), seat),
    paint(softBox(.644, .217, .679, .107, 2).translate(0, -.481, .08), seat),
  ];
  for (const side of [-1, 1]) {
    const x = side * .358;
    parts.push(
      paint(softBox(.212, .433, .783, .103, 2).translate(x, -.432, .041), primary),
      paint(softBox(.256, .267, .799, .124, 2).translate(x, -.217, .039), primary),
      paint(foot.clone().translate(side * .303, 0, .31), '#874525'),
      paint(foot.clone().translate(side * .303, 0, -.28), '#874525'),
    );
  }

  const width = .507;
  const height = .405;
  const depth = .245;
  const rounding = .121;
  const squash = .82;
  const pillow = softBox(width, height, depth, rounding, 2).scale(1, 1, squash);
  const positions = pillow.getAttribute('position');
  const uv = pillow.getAttribute('uv');
  for (let i = 0; i < uv.count; i += 1) {
    uv.setXY(i, .5 + positions.getX(i) / width, .5 + positions.getY(i) / height);
  }

  const outline = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => {
    const angle = i / 24 * tau;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const x = .239 * Math.sign(cos) * Math.abs(cos) ** .77;
    const y = .186 * Math.sign(sin) * Math.abs(sin) ** .77;
    // Follow the curved face so the piping stays visible around the corners.
    const dx = Math.max(0, Math.abs(x) - width / 2 + rounding);
    const dy = Math.max(0, Math.abs(y) - height / 2 + rounding);
    const z = depth / 2 - rounding + Math.sqrt(Math.max(0, rounding ** 2 - dx ** 2 - dy ** 2));
    return new THREE.Vector3(x, y, z * squash - .009);
  }), true);
  const seam = new THREE.TubeGeometry(outline, 32, .018, 6, true);
  for (const part of [pillow, seam]) part.rotateX(-.49).translate(0, -.079, .099);
  parts.push(paint(seam, icing));

  const linen = new THREE.Color(icing).lerp(new THREE.Color(variant.accentHex), .12);
  const ink = new THREE.Color(variant.primaryHex).multiplyScalar(.73);
  const print = cloth(64, (u, v) => {
    const x = u - .5;
    const y = (v - .5) * height / width;
    const radius = Math.hypot(x, y);
    const angle = Math.atan2(y, x);
    const spoke = Math.abs(Math.sin(angle * 3)) * radius;
    if (radius < .054 || (radius < .262 && spoke < .051)) return ink;
    if (Math.abs(radius - .29) + spoke < .049) return ink;
    return linen;
  });
  return { chair: mergeGeometries(parts)!, pillow, print };
}

export function Armchair({ variant, raycast }: FiresideProps) {
  const { chair, pillow, print } = useModel(chairModel, variant);
  return (
    <>
      <mesh geometry={chair} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors bumpMap={flour} bumpScale={.014} roughness={.91} />
      </mesh>
      <mesh geometry={pillow} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial map={print} roughness={.86} />
      </mesh>
    </>
  );
}

function cocoaModel(variant: ColorVariantSpec) {
  const accent = variant.accentHex;
  const icing = variant.icingHex ?? cream;
  const wafer = [
    paint(softBox(.912, .091, 1.884, .045, 2).translate(0, .173, 0), variant.primaryHex),
    paint(softBox(.886, .057, 1.854, .027).translate(0, .116, 0), tint(icing, accent, .39)),
    paint(softBox(.895, .074, 1.872, .037, 2).translate(0, .064, 0), tint(variant.primaryHex, accent, .58)),
  ];
  for (const x of [-.315, .315]) {
    for (const z of [-.707, .707]) {
      wafer.push(paint(softBox(.176, .579, .194, .075, 2).translate(x, -.21, z), accent));
    }
  }
  const score = tint(variant.primaryHex, accent, .62);
  for (const slope of [-1, 1]) {
    for (let i = -6; i <= 6; i += 1) {
      const offset = i * .176;
      const start = Math.max(-.413, -.879 - slope * offset);
      const end = Math.min(.413, .879 - slope * offset);
      const midpoint = (start + end) / 2;
      wafer.push(paint(new THREE.PlaneGeometry(Math.SQRT2 * (end - start), .014)
        .rotateX(-Math.PI / 2).rotateY(-slope * Math.PI / 4)
        .translate(midpoint, .219 + .0002 * slope, slope * midpoint + offset), score));
    }
  }

  const cup = turn([
    [0, .239], [.097, .239], [.118, .244], [.123, .261], [.146, .28], [.168, .327],
    [.175, .391], [.17, .424], [.16, .436], [.145, .436], [.137, .424], [.131, .34],
    [.105, .275], [0, .275],
  ]);
  const mugs: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const z = .38 * side;
    const glaze = side < 0 ? '#bb1239' : '#087e77';
    wafer.push(paint(turn([
      [0, .211], [.172, .211], [.206, .218], [.226, .229], [.217, .24], [.196, .249], [0, .249],
    ]).translate(0, 0, z), tint(variant.primaryHex, icing, .6)));
    const handle = new THREE.TorusGeometry(.071, .023, 6, 14)
      .scale(1, .96, 1).rotateX(-.42).translate(.164, .343, 0).rotateY(side < 0 ? 2.66 : -.55);
    mugs.push(
      paint(cup.clone().translate(0, 0, z), glaze),
      paint(handle.translate(0, 0, z), glaze),
      paint(new THREE.TorusGeometry(.152, .01, 5, 20).rotateX(Math.PI / 2).translate(0, .431, z),
        tint(glaze, icing, .27)),
      paint(new THREE.CylinderGeometry(.138, .129, .019, 20).translate(0, .411, z), '#592a21'),
      paint(softBox(.086, .061, .078, .029).rotateY(.36).translate(-.043, .441, z - .025), icing),
      paint(softBox(.067, .052, .066, .025).rotateY(-.28).translate(.044, .433, z + .037), '#ffd2c9'),
    );
  }
  return { table: mergeGeometries(wafer)!, mugs: mergeGeometries(mugs)! };
}

export function CocoaTable({ variant, raycast }: FiresideProps) {
  const { table, mugs } = useModel(cocoaModel, variant);
  return (
    <>
      <mesh geometry={table} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.74} bumpMap={biscuit} bumpScale={.024} />
      </mesh>
      <mesh geometry={mugs} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.32} />
      </mesh>
      <group position={[0, .51, 0]}><Steam cocoa /></group>
    </>
  );
}

const flame = turn([
  [0, .248], [.041, .257], [.071, .292], [.079, .329], [.066, .373],
  [.047, .407], [.027, .438], [.014, .461], [0, .487],
], 14);
const flamePoints = flame.getAttribute('position');
const flameColors = new THREE.BufferAttribute(new Float32Array(flamePoints.count * 3), 3);
const orange = new THREE.Color('#f57224');
const gold = new THREE.Color('#ffe67a');
const gradient = new THREE.Color();
for (let i = 0; i < flamePoints.count; i += 1) {
  const y = flamePoints.getY(i);
  const height = THREE.MathUtils.smoothstep(y, .248, .41);
  flamePoints.setX(i, flamePoints.getX(i) + .043 * ((y - .248) / .239) ** 2);
  gradient.copy(orange).lerp(gold, height);
  flameColors.setXYZ(i, gradient.r, gradient.g, gradient.b);
}
flame.setAttribute('color', flameColors);
flame.computeVertexNormals();

function candleModel(variant: ColorVariantSpec) {
  const icing = variant.icingHex ?? cream;
  const brass = mergeGeometries([
    paint(turn([
      [0, -.5], [.236, -.5], [.29, -.492], [.316, -.469], [.318, -.444], [.303, -.418],
      [.259, -.4], [.184, -.389], [.118, -.366], [.089, -.333], [.092, -.303], [.124, -.277],
      [.17, -.26], [.194, -.235], [.198, -.213], [.185, -.2], [.147, -.206], [.112, -.225], [0, -.225],
    ], 24), tint('#ae672b', variant.accentHex, .48)),
    paint(new THREE.TorusGeometry(.294, .014, 6, 24).rotateX(Math.PI / 2).translate(0, -.428, 0),
      tint('#ffe59d', variant.accentHex, .36)),
    paint(new THREE.TorusGeometry(.182, .015, 6, 20).rotateX(Math.PI / 2).translate(0, -.217, 0),
      tint('#ffe59d', variant.accentHex, .36)),
  ])!;
  const wax = mergeGeometries([
    paint(turn([
      [0, -.232], [.117, -.232], [.132, -.211], [.126, -.129], [.124, .1], [.13, .172],
      [.126, .21], [.106, .226], [.063, .221], [.034, .209], [0, .209],
    ]), tint(icing, variant.primaryHex, .065)),
    clay([
      [icing, .025, .132, .107, .042, .09, .04, .1],
      [icing, -.107, .097, .053, .039, .124, .042, -.09],
      [icing, .071, .158, -.087, .053, .065, .041, .12],
    ]),
    paint(new THREE.CylinderGeometry(.012, .017, .063, 8).rotateZ(-.18).translate(0, .236, 0), '#412820'),
  ])!;
  return { brass, wax };
}

export function Candlestick({ variant, night, raycast }: FiresideProps) {
  const { brass, wax } = useModel(candleModel, variant);
  return (
    <>
      <mesh geometry={brass} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors metalness={.43} roughness={.36} />
      </mesh>
      <mesh geometry={wax} castShadow receiveShadow raycast={raycast}>
        <meshStandardMaterial vertexColors roughness={.53} />
      </mesh>
      <mesh geometry={flame} raycast={raycast}>
        <meshStandardMaterial vertexColors emissive={variant.emissiveHex ?? '#ffae39'}
          emissiveIntensity={night ? 1.18 : .52} roughness={.57} />
      </mesh>
    </>
  );
}
