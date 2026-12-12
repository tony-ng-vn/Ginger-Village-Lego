import { useLoader } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import valleyUrl from '../assets/valley.webp';
import { biscuit, randomSequence } from './miniatures';

// Only the distant ridge is painted. The player can look all the way around the clearing.
export function Valley({ dusk }: { dusk: THREE.Uniform<number> }) {
  const texture = useLoader(THREE.TextureLoader, valleyUrl);
  const uniforms = useMemo(() => {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.MirroredRepeatWrapping;
    return { ridge: { value: texture }, dusk };
  }, [texture, dusk]);
  return (
    <mesh frustumCulled={false} raycast={() => null} renderOrder={-1}>
      <sphereGeometry args={[135, 48, 32]} />
      <shaderMaterial side={THREE.BackSide} depthWrite={false} uniforms={uniforms}
        vertexShader={`
          varying vec3 aim;
          void main() {
            aim = normal;
            // Keep the ridge at infinity for both the live and postcard cameras.
            gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.);
          }
        `}
        fragmentShader={`
          uniform sampler2D ridge;
          uniform float dusk;
          varying vec3 aim;
          void main() {
            vec3 ray = normalize(aim);
            float u = .5 + atan(ray.x, -ray.z) / 3.14159265 * 2.;
            float pitch = asin(viewMatrix[1][2]);
            float altitude = asin(ray.y) + .85 * pitch;
            float v = .53 + altitude * 1.54;
            vec3 rgb = texture2D(ridge, vec2(u, v)).rgb;
            rgb = mix(rgb, vec3(.025,.046,.115), smoothstep(.92,1.15,v));
            // The afterglow recedes behind the ridge as the two panes meet.
            float horizon = smoothstep(.76,.925,v) * (1. - smoothstep(.92,1.08,v));
            float rose = horizon * (.65 + .35 * max(0., -ray.z));
            vec3 twilight = vec3(.063,.042,.109) * smoothstep(.62,1.04,v);
            rgb += dusk * (twilight + rose * vec3(.34,.101,.048));
            gl_FragColor = vec4(rgb, 1.);
            #include <colorspace_fragment>
          }
        `}
      />
    </mesh>
  );
}

export function createSnowbankGeometry() {
  const geo = new THREE.PlaneGeometry(34, 34, 144, 144).rotateX(-Math.PI / 2);
  const p = geo.getAttribute('position');
  const uv = geo.getAttribute('uv');
  const colors = new THREE.BufferAttribute(new Float32Array(p.count * 4), 4);
  const next = randomSequence(628);
  const blue = new THREE.Color('#748aca');
  const powder = new THREE.Color('#f0eaff');
  const color = new THREE.Color();
  const smooth = THREE.MathUtils.smoothstep;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    const r = Math.hypot(x, z);
    const edge = Math.max(Math.abs(x), Math.abs(z));
    const billow = .26 * Math.sin(z * 1.63 + x) + .33 * Math.sin(x * 2.4 - z * .87)
      + .32 * Math.cos(z * 3.11) + .08 * next();
    const bank = smooth(edge, 7.6, 10.4);
    const contact = 1 - smooth(edge, 4.18, 4.8);
    const drift = bank * (.54 + billow * .55) + .046 * billow * smooth(edge, 4, 5);
    p.setY(i, drift - .012);
    uv.setXY(i, x / 3, z / 3);
    color.copy(powder).lerp(blue, smooth(r, 3.8, 9.8));
    color.multiplyScalar((1 - contact * .57) * (.9 + .11 * billow + next() * .045));
    colors.setXYZW(i, color.r, color.g, color.b, 1 - smooth(r, 9, 16));
  }
  geo.setAttribute('color', colors);
  geo.computeVertexNormals();

  // Keep the whole fade and its normals. The vertices past it have zero opacity.
  const index = geo.index!.array;
  const visible: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!, b = index[i + 1]!, c = index[i + 2]!;
    if (colors.getW(a) > 0 || colors.getW(b) > 0 || colors.getW(c) > 0) {
      visible.push(a, b, c);
    }
  }
  geo.setIndex(visible);
  return geo;
}

const banks = createSnowbankGeometry();

export function Snowbanks() {
  return (
    <mesh geometry={banks} renderOrder={-4} receiveShadow raycast={() => null}>
      <meshStandardMaterial transparent vertexColors roughness={.84} bumpMap={biscuit} bumpScale={.021} />
    </mesh>
  );
}
