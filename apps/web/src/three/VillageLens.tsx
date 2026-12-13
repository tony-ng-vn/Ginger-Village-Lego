import { useLayoutEffect, useRef, type ComponentRef, type MutableRefObject } from 'react';
import { OrbitControls } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { MathUtils, PerspectiveCamera, Spherical, Vector3 } from 'three';
import { useReducedMotion } from '../lib/useReducedMotion';
import { photograph } from './Postcard';
import { frameVillage, type SceneFrame } from './coords';

export type Shutter = MutableRefObject<null | (() => void)>;

export function VillageLens({ frame, shot, shutter, placement, tall }: {
  frame: SceneFrame;
  shot: number;
  shutter: Shutter;
  placement: { position: [number, number, number]; yaw: number };
  tall: boolean;
}) {
  const { camera, size, gl, scene } = useThree();
  const orbit = useRef<ComponentRef<typeof OrbitControls>>(null);
  const still = useReducedMotion();
  const move = useRef<((dt: number) => boolean) | null>(null);
  const { width, height } = size;
  useLayoutEffect(() => {
    const controls = orbit.current;
    if (!controls || !(camera instanceof PerspectiveCamera)) return;
    const { top, bottom } = frame;
    const [x, , z] = placement.position;
    const origin = new Vector3(x, tall ? 7.35 : 3.7, z + .5);
    const guide = camera.clone();
    frameVillage(guide, origin, width, height, top, bottom, tall);
    const aim = origin.clone();
    const end = new Spherical().setFromVector3(guide.position.sub(aim));
    if (shot) {
      const focal = height / (2 * Math.tan(MathUtils.degToRad(camera.fov / 2)));
      // Span the facade, the open room, then the back of the model.
      const close = shot === 1, inside = shot === 2;
      const span = close ? 9.6 : inside ? 11.2 : tall ? 20 : 17;
      const rise = close ? 7.5 : inside ? 12.3 : tall ? 21 : 15;
      const forward = close ? 3.4 : 0;
      aim.set(x + forward * Math.sin(placement.yaw), close ? 3.04 : inside ? 1.23 : origin.y,
        z + forward * Math.cos(placement.yaw));
      end.radius = 3 + Math.max(10, focal * span / width, focal * rise / Math.max(90, bottom - top));
      end.phi = Math.PI / 2 - (close ? .115 : inside ? 1.22 : .56);
      end.theta = placement.yaw + (close ? -.22 : inside ? -.07 : -2.45);
    }
    camera.setViewOffset(width, height, 0, (height - top - bottom) / 2, width, height);
    // Orbit around the house. A straight line between opposite views crosses the roof.
    const from = controls.target.clone();
    const start = new Spherical().setFromVector3(camera.position.clone().sub(from));
    const turn = Math.atan2(Math.sin(end.theta - start.theta), Math.cos(end.theta - start.theta));
    let time = 0;
    move.current = dt => {
      time += Math.min(.06, dt);
      const t = still ? 1 : MathUtils.smoothstep(time, 0, .94);
      controls.target.lerpVectors(from, aim, t);
      camera.position.setFromSphericalCoords(MathUtils.lerp(start.radius, end.radius, t),
        MathUtils.lerp(start.phi, end.phi, t), start.theta + turn * t).add(controls.target);
      controls.update();
      return t === 1;
    };
    shutter.current = () => {
      const crop = Math.max(1, bottom - top);
      const scale = 1600 / Math.max(width, crop);
      const print = camera.clone();
      print.setViewOffset(width, height, 0, (height - crop) / 2, width, crop);
      const sheet = document.createElement('canvas');
      sheet.width = Math.max(1, Math.round(width * scale));
      sheet.height = Math.max(1, Math.round(crop * scale));
      const ctx = sheet.getContext('2d');
      if (!ctx) throw new Error('No photo canvas');
      ctx.putImageData(photograph(gl, scene, print, sheet.width, sheet.height), 0, 0);
      const link = document.createElement('a');
      link.download = 'gingerbread-village.png';
      link.href = sheet.toDataURL('image/png');
      link.click();
    };
    return () => { shutter.current = null; };
  }, [camera, scene, gl, frame, width, height, placement, shot, tall, still, shutter]);

  useFrame((_, dt) => { if (move.current?.(dt)) move.current = null; });
  return <OrbitControls ref={orbit} target={[placement.position[0], tall ? 7.35 : 3.7, placement.position[2] + .5]}
    makeDefault enablePan={false} enableDamping={!still} dampingFactor={.09}
    minDistance={11} maxDistance={125} minPolarAngle={.08} maxPolarAngle={1.51}
    onStart={() => { move.current = null; }} />;
}
