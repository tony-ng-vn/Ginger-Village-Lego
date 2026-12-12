import { useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Color, UniformsLib, UniformsUtils, type IUniform } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';

interface SnowfallProps {
  count?: number;
  spreadX?: number;
  spreadZ?: number;
  height?: number;
  centerX?: number;
  isNight?: boolean;
}

const vertexShader = /* glsl */ `
  attribute vec4 flake;
  uniform float time, height, halfViewportHeight, pixelRatio, glintEnabled, opacity;
  varying float flakeOpacity;
  #include <fog_pars_vertex>

  void main() {
    float life = fract(position.y - time * flake.x / max(height, 0.001));
    vec3 center = vec3(position.x, life * height, position.z);
    center.x += 0.38 * sin(time * 0.92 + flake.y) + 0.22 * sin(time * 0.43);
    center.z += 0.28 * cos(time * 0.61 + flake.y);
    vec4 mvPosition = modelViewMatrix * vec4(center, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float diameter = flake.z * length(modelMatrix[0].xyz);
    float screenSize = diameter * projectionMatrix[1][1] * halfViewportHeight;
    float depth = -mvPosition.z;
    if (!isOrthographic) screenSize /= max(depth, 0.01);

    // Camera-relative depth works from either side of the house.
    float groundDepth = max(-modelViewMatrix[3].z, 0.01);
    float foreground = 1.0 - smoothstep(0.66, 0.93, depth / groundDepth);

    // Two device pixels leave room for a soft edge on 1x screens.
    float pixelSize = min(screenSize, 5.0) * pixelRatio;
    gl_PointSize = max(pixelSize, 2.0);
    float smallFlakeFade = min(pixelSize * 0.5, 1.0);
    float wrapFade = smoothstep(0.0, 0.045, min(life, 1.0 - life));
    float glint = glintEnabled * step(0.90, flake.w)
      * smoothstep(0.94, 1.0, sin(time * 0.55 + flake.y));
    flakeOpacity = (opacity * mix(0.68, 1.0, flake.w) + glint * 0.14)
      * mix(1.0, 0.42, foreground) * wrapFade * smallFlakeFade;
    #include <fog_vertex>
  }
`;

const fragmentShader = /* glsl */ `
  uniform vec3 flakeColor;
  varying float flakeOpacity;
  #include <fog_pars_fragment>

  void main() {
    vec2 offset = gl_PointCoord * 2.0 - 1.0;
    float edge = 1.0 - smoothstep(0.16, 1.0, dot(offset, offset));
    gl_FragColor = vec4(flakeColor, flakeOpacity * edge);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }
`;

function SnowfallClock({ time }: { time: IUniform<number> }) {
  useFrame((_, delta) => {
    time.value += Math.min(delta, 0.05);
  });
  return null;
}

export function Snowfall({
  count = 260,
  spreadX = 36,
  spreadZ = 36,
  height = 24,
  centerX = 0,
  isNight = false,
}: SnowfallProps) {
  const reducedMotion = useReducedMotion();
  const viewportHeight = useThree(state => state.size.height);
  const pixelRatio = useThree(state => state.viewport.dpr);
  const uniforms = useMemo(() => ({
    ...UniformsUtils.clone(UniformsLib.fog),
    time: { value: 0 },
    height: { value: 0 },
    halfViewportHeight: { value: 0 },
    pixelRatio: { value: 1 },
    glintEnabled: { value: 0 },
    opacity: { value: 1 },
    flakeColor: { value: new Color() },
  }), []);

  const { positions, flakes } = useMemo(() => {
    const positions = new Float32Array(count * 3);
    const flakes = new Float32Array(count * 4);
    let seed = 1337;
    const rand = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    for (let i = 0; i < count; i += 1) {
      positions.set([(rand() - 0.5) * spreadX, rand(), (rand() - 0.5) * spreadZ], i * 3);
      flakes.set([0.72 + rand() * 0.96, rand() * Math.PI * 2, 0.054 + rand() ** 3 * 0.10, rand()], i * 4);
    }
    return { positions, flakes };
  }, [count, spreadX, spreadZ]);

  return (
    <points position-x={centerX} frustumCulled={false} raycast={() => null}>
      <bufferGeometry drawRange-count={reducedMotion ? Math.min(60, count) : count}>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
        <bufferAttribute attach="attributes-flake" args={[flakes, 4]} />
      </bufferGeometry>
      <shaderMaterial
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        uniforms-height-value={height}
        uniforms-halfViewportHeight-value={viewportHeight * 0.5}
        uniforms-pixelRatio-value={pixelRatio}
        uniforms-glintEnabled-value={reducedMotion ? 0 : 1}
        uniforms-opacity-value={isNight ? 0.73 : 0.81}
        uniforms-flakeColor-value={isNight ? '#e8f3ff' : '#ffffff'}
        fog
        transparent
        depthWrite={false}
      />
      {!reducedMotion && <SnowfallClock time={uniforms.time} />}
    </points>
  );
}
