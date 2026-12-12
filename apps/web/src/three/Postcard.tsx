import { useEffect, useRef } from 'react';
import type { BuilderTrack } from './builderTrack';
import type { PlacedBrick } from '@gingerbread/domain';
import { postcardCamera, postcardSize } from './coords';
import { useFrame } from '@react-three/fiber';
import { SRGBColorSpace, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three';

export interface PostcardPrinter {
  save: (first: string, second: string, count: number, bricks: readonly PlacedBrick[]) => void;
}

const { width, height } = postcardSize;

// Render one frame at print resolution. The player's camera and the live drawing
// buffer stay untouched, and neither the invitation nor the interface is in the shot.
function photograph(renderer: WebGLRenderer, scene: Scene, bricks: readonly PlacedBrick[]) {
  const camera = postcardCamera(bricks);
  const target = new WebGLRenderTarget(width, height, { colorSpace: SRGBColorSpace, samples: 4 });
  const previous = renderer.getRenderTarget();
  const pixels = new Uint8Array(width * height * 4);
  try {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, width, height, pixels);
  } finally {
    renderer.setRenderTarget(previous);
    target.dispose();
  }
  // WebGL counts rows upwards. Canvas starts at the top of the page.
  const image = new ImageData(width, height);
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    image.data.set(pixels.subarray(y * row, (y + 1) * row), (height - y - 1) * row);
  }
  return image;
}

function printCard(image: ImageData, first: string, second: string, count: number) {
  const paper = document.createElement('canvas');
  paper.width = width + 100;
  paper.height = height + 292;
  const ink = paper.getContext('2d');
  if (!ink) throw new Error('Canvas unavailable');
  const stock = '#fff6e3';
  const pine = '#205750';
  const berry = '#ac2837';
  ink.fillStyle = stock;
  ink.fillRect(0, 0, paper.width, paper.height);
  ink.lineWidth = 27;
  for (let i = -20; i <= 26; i++) {
    ink.strokeStyle = i % 2 ? berry : pine;
    ink.beginPath();
    ink.moveTo(i * 68, 0);
    ink.lineTo(i * 68 + 770, paper.height);
    ink.stroke();
  }
  ink.fillStyle = stock;
  ink.fillRect(16, 16, paper.width - 32, paper.height - 32);
  ink.putImageData(image, 50, 50);
  ink.lineWidth = 2;
  ink.strokeStyle = '#c39b62';
  ink.strokeRect(44, 44, width + 12, height + 12);

  ink.fillStyle = '#4d2318';
  ink.font = '800 72px "Fraunces Variable", Georgia, serif';
  ink.fillText(first + ' & ' + second, 68, 993, 1090);
  ink.font = '750 32px "Nunito Variable", sans-serif';
  ink.fillStyle = pine;
  ink.fillText('We built this home together. ' + count + ' pieces each.', 70, 1056);

  ink.translate(1343, 996);
  ink.rotate(-.08);
  ink.strokeStyle = berry;
  ink.fillStyle = berry;
  ink.lineWidth = 3;
  ink.textAlign = 'center';
  for (const radius of [85, 94]) {
    ink.beginPath();
    ink.arc(0, 0, radius, 0, Math.PI * 2);
    ink.stroke();
  }
  ink.font = '800 19px "Nunito Variable", sans-serif';
  ink.fillText('GINGERBREAD', 0, -23);
  ink.fillText('VILLAGE', 0, 52);
  ink.beginPath();
  ink.moveTo(0, 25);
  ink.bezierCurveTo(-57, -13, -11, -22, 0, -3);
  ink.bezierCurveTo(11, -22, 57, -13, 0, 25);
  ink.fill();

  const link = document.createElement('a');
  link.href = paper.toDataURL('image/jpeg', .95);
  link.download = 'gingerbread-village.jpg';
  link.click();
}

export function Postcard({ tracks, onReady }: {
  tracks: { A: BuilderTrack; B: BuilderTrack };
  onReady: (printer: PostcardPrinter | null) => void;
}) {
  const ready = useRef(false);
  useFrame(({ gl, scene }) => {
    // A slow phone may still be walking when the music ends.
    const together = tracks.A.atDoor && tracks.B.atDoor;
    if (ready.current === together) return;
    ready.current = together;
    onReady(together ? {
      save: (first, second, count, bricks) => printCard(photograph(gl, scene, bricks), first, second, count),
    } : null);
  });
  useEffect(() => () => {
    ready.current = false;
    onReady(null);
  }, [onReady]);
  return null;
}
