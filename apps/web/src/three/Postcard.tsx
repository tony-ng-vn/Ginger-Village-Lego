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

function names(ink: CanvasRenderingContext2D, first: string, second: string) {
  const line = first + ' & ' + second;
  const font = (size: number) => '800 ' + size + 'px "Fraunces Variable", Georgia, serif';
  ink.font = font(72);
  const size = Math.min(72, Math.floor(72 * 1090 / ink.measureText(line).width));
  if (size >= 42) {
    ink.font = font(size);
    ink.fillText(line, 68, 993);
  } else {
    ink.font = font(44);
    ink.fillText(first + ' &', 68, 950, 1090);
    ink.fillText(second, 68, 1002, 1090);
  }
}

function postmark(ink: CanvasRenderingContext2D) {
  ink.save();
  ink.translate(1342, 1006);
  ink.rotate(-.14);
  ink.strokeStyle = ink.fillStyle = '#a62c37';
  for (const radius of [79, 87]) {
    ink.lineWidth = radius === 79 ? 2 : 4;
    ink.beginPath();
    ink.arc(0, 0, radius, 0, Math.PI * 2);
    ink.stroke();
  }

  ink.font = '900 18px "Nunito Variable", sans-serif';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  function around(word: string, spacing: number, side: number) {
    Array.from(word).forEach((letter, i) => {
      ink.save();
      ink.rotate((i - (word.length - 1) / 2) * spacing * side);
      ink.fillText(letter, 0, -62 * side);
      ink.restore();
    });
  }
  around('GINGERBREAD', .232, 1);
  around('VILLAGE', .26, -1);

  // The seal echoes the two panes the builders brought together.
  ink.beginPath();
  ink.moveTo(0, 38);
  ink.bezierCurveTo(-76, -9, -31, -57, 0, -24);
  ink.bezierCurveTo(31, -57, 76, -9, 0, 38);
  ink.fill();
  ink.strokeStyle = '#fff6e3';
  ink.lineWidth = 4;
  ink.beginPath();
  ink.moveTo(0, -30);
  ink.lineTo(0, 42);
  ink.moveTo(-45, -6);
  ink.lineTo(45, -6);
  ink.stroke();
  ink.restore();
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
  names(ink, first, second);
  ink.font = '750 32px "Nunito Variable", sans-serif';
  ink.fillStyle = pine;
  ink.fillText('We built this home together. ' + count + ' pieces each.', 70, 1056);

  postmark(ink);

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
