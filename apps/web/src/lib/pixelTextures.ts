import * as THREE from 'three';

export type PixelPatternKind =
  | 'gingerbread'
  | 'icing'
  | 'peppermint'
  | 'window_day'
  | 'window_night'
  | 'woven_rug'
  | 'chimney_brick'
  | 'snow_roof'
  | 'pine_foliage'
  | 'gift_wrap'
  | 'snow_ground';

const textureCache = new Map<string, THREE.CanvasTexture>();

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function makeRng(seedStr: string): () => number {
  let state = hashString(seedStr) || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  if (Number.isNaN(num)) return [181, 107, 53];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function shadeHex(hex: string, delta: number): string {
  const [r, g, b] = hexToRgb(hex);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v + delta)));
  return `rgb(${clamp(r)}, ${clamp(g)}, ${clamp(b)})`;
}

function createPixelCanvas(size: number): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D | null;
} {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }
  return { canvas, ctx };
}

function drawPattern(
  ctx: CanvasRenderingContext2D,
  size: number,
  kind: PixelPatternKind,
  primaryHex: string,
  accentHex: string,
  icingHex: string,
): void {
  const rand = makeRng(`${kind}:${primaryHex}:${accentHex}:${icingHex}`);
  const px = (x: number, y: number, color: string) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  };

  switch (kind) {
    case 'gingerbread': {
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const r = rand();
          if (r < 0.14) {
            px(x, y, shadeHex(primaryHex, -26));
          } else if (r < 0.25) {
            px(x, y, shadeHex(primaryHex, 20));
          } else if (r < 0.29) {
            px(x, y, accentHex);
          }
          // Subtle toasted edge darkening
          if (x === 0 || y === 0 || x === size - 1 || y === size - 1) {
            if (rand() < 0.55) px(x, y, shadeHex(primaryHex, -18));
          }
        }
      }
      break;
    }

    case 'icing': {
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if ((x + y) % 4 === 0) {
            px(x, y, shadeHex(primaryHex, -8));
          }
          // Scalloped royal-icing highlight pearls
          if (y % 4 === 1 && x % 4 === 2) {
            px(x, y, '#FFFFFF');
          }
          if (y === size - 2 && x % 2 === 0) {
            px(x, y, accentHex);
          }
        }
      }
      break;
    }

    case 'peppermint': {
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const band = Math.floor((x + y) / 3) % 2;
          if (band === 0) {
            px(x, y, primaryHex);
          } else {
            px(x, y, accentHex);
          }
          // Glossy sugar highlight pixel
          if ((x + y) % 6 === 1 && x % 2 === 0) {
            px(x, y, shadeHex(band === 0 ? primaryHex : accentHex, 28));
          }
        }
      }
      break;
    }

    case 'window_day':
    case 'window_night': {
      const isNight = kind === 'window_night';
      const paneBase = isNight ? '#FFBE4F' : '#8CC5E8';
      const paneWarm = isNight ? '#FFE499' : '#BFE4FA';
      const mullion = icingHex;
      ctx.fillStyle = paneBase;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if ((x + y) % 5 === 0 || (isNight && y > size * 0.45 && rand() < 0.35)) {
            px(x, y, paneWarm);
          }
          // Crisp cross mullions + frosted frame
          const mid = Math.floor(size / 2);
          if (
            x <= 1 ||
            x >= size - 2 ||
            y <= 1 ||
            y >= size - 2 ||
            x === mid ||
            x === mid - 1 ||
            y === mid ||
            y === mid - 1
          ) {
            px(x, y, mullion);
          }
        }
      }
      break;
    }

    case 'woven_rug': {
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const border = x === 0 || x === size - 1 || y === 0 || y === size - 1;
          if (border) {
            px(x, y, icingHex);
          } else if (((x >> 1) + (y >> 1)) % 2 === 0) {
            px(x, y, (x + y) % 2 === 0 ? primaryHex : shadeHex(primaryHex, -16));
          } else {
            px(x, y, (x + y) % 2 === 0 ? accentHex : shadeHex(accentHex, 14));
          }
        }
      }
      break;
    }

    case 'chimney_brick': {
      ctx.fillStyle = icingHex;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        const row = Math.floor(y / 4);
        const isMortarRow = y % 4 === 0;
        const offset = (row % 2) * 3;
        for (let x = 0; x < size; x += 1) {
          const isMortarCol = (x + offset) % 6 === 0;
          if (!isMortarRow && !isMortarCol) {
            const tint = rand() < 0.3 ? shadeHex(primaryHex, -18) : primaryHex;
            px(x, y, tint);
          }
        }
      }
      break;
    }

    case 'snow_roof': {
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          // Scalloped cookie shingles
          const shingleRow = y % 4;
          const shift = Math.floor(y / 4) % 2 === 0 ? 0 : 2;
          if (shingleRow === 3 && (x + shift) % 4 !== 0) {
            px(x, y, shadeHex(primaryHex, -24));
          } else if (rand() < 0.16) {
            px(x, y, shadeHex(primaryHex, 16));
          }
          // Snow frosting along upper crest & random snow specks
          if (y < 3 || (y === 3 && x % 2 === 0) || rand() < 0.08) {
            px(x, y, icingHex);
          }
        }
      }
      break;
    }

    case 'pine_foliage': {
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const r = rand();
          if (r < 0.25) {
            px(x, y, shadeHex(primaryHex, -22));
          } else if (r < 0.38) {
            px(x, y, shadeHex(primaryHex, 18));
          } else if (r < 0.48 && y < size * 0.45) {
            px(x, y, icingHex);
          } else if (r < 0.51) {
            px(x, y, accentHex);
          }
        }
      }
      break;
    }

    case 'gift_wrap': {
      ctx.fillStyle = primaryHex;
      ctx.fillRect(0, 0, size, size);
      const mid = Math.floor(size / 2);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          if ((x + y) % 4 === 0) {
            px(x, y, shadeHex(primaryHex, 18));
          }
          if (x === mid || x === mid - 1 || y === mid || y === mid - 1) {
            px(x, y, accentHex);
          }
        }
      }
      break;
    }

    case 'snow_ground': {
      ctx.fillStyle = '#F2F8FF';
      ctx.fillRect(0, 0, size, size);
      for (let y = 0; y < size; y += 1) {
        for (let x = 0; x < size; x += 1) {
          const r = rand();
          if (r < 0.12) {
            px(x, y, '#DCEBFF');
          } else if (r < 0.19) {
            px(x, y, '#FFFFFF');
          }
        }
      }
      break;
    }
  }
}

/**
 * Generates and caches a crisp NearestFilter procedural pixel-art CanvasTexture.
 */
export function getPixelTexture(
  kind: PixelPatternKind,
  primaryHex: string = '#B66B36',
  accentHex: string = '#8E4B20',
  icingHex: string = '#FFF8EC',
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const key = `${kind}:${primaryHex}:${accentHex}:${icingHex}:${repeatX}x${repeatY}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const size = kind === 'window_day' || kind === 'window_night' ? 16 : 16;
  const { canvas, ctx } = createPixelCanvas(size);
  if (ctx) {
    drawPattern(ctx, size, kind, primaryHex, accentHex, icingHex);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.needsUpdate = true;

  textureCache.set(key, texture);
  return texture;
}

export function clearPixelTextureCache(): void {
  for (const tex of textureCache.values()) {
    tex.dispose();
  }
  textureCache.clear();
}
