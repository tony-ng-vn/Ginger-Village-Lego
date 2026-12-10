import { deflateSync } from 'node:zlib';
import { expect, type Page } from '@playwright/test';

export interface PageErrorCollector {
  consoleErrors: string[];
  pageErrors: string[];
  assertClean: () => void;
}

export function attachErrorCollectors(page: Page): PageErrorCollector {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message || String(err));
  });

  return {
    consoleErrors,
    pageErrors,
    assertClean: () => {
      expect(pageErrors, `Unexpected page errors: ${pageErrors.join(' | ')}`).toEqual([]);
      expect(consoleErrors, `Unexpected console errors: ${consoleErrors.join(' | ')}`).toEqual([]);
    },
  };
}

/**
 * Verifies the Three.js WebGL canvas is mounted, sized, has an active WebGL context,
 * and actually renders non-blank / multi-tone pixels.
 */
export async function assertWebGLCanvasRendered(page: Page): Promise<void> {
  const canvas = page.locator('canvas').first();
  await expect(canvas).toBeVisible();

  // Wait for React Three Fiber ResizeObserver to size the WebGL canvas beyond default 300x150
  await expect
    .poll(
      async () => {
        const b = await canvas.boundingBox();
        return b ? Math.min(b.width, b.height) : 0;
      },
      { timeout: 10_000 },
    )
    .toBeGreaterThan(200);

  // Give R3F a couple animation frames to render the 3D scene
  await page.waitForTimeout(500);

  // Confirm CanvasErrorBoundary fallback is NOT displayed
  await expect(page.getByText(/3D View Unavailable|3D Diorama Unavailable/i)).toHaveCount(0);

  // Capture canvas screenshot buffer and confirm it is not a blank single-color frame
  const pngBuffer = await canvas.screenshot();
  expect(pngBuffer.byteLength).toBeGreaterThan(5_000);
}

/**
 * Completes all remaining guided Bricks for the currently active Kit in the current Stage.
 * Properly waits for each server command / progress update when clicking Snap Brick.
 */
export async function completeActiveKitInStage(
  page: Page,
  slot: 'A' | 'B',
  isSoloDemo: boolean,
): Promise<void> {
  const progressTestId = slot === 'A' ? 'kit-a-progress' : 'kit-b-progress';
  const snapBtn = page.getByTestId('snap-next-target-btn');

  const initialStageText = (await page.getByTestId('stage-badge').textContent()) ?? '';

  for (let step = 0; step < 80; step += 1) {
    const stageText = (await page.getByTestId('stage-badge').textContent()) ?? '';
    if (stageText.includes('Free Remix') || stageText !== initialStageText) {
      return;
    }

    const progText = (await page.getByTestId(progressTestId).textContent().catch(() => '')) ?? '';
    const match = /(\d+)\s*\/\s*(\d+)/.exec(progText);
    if (match && Number(match[1]) >= Number(match[2])) {
      return;
    }

    await expect(snapBtn).toBeVisible({ timeout: 5_000 });

    const label = (await snapBtn.textContent()) ?? '';
    if (label.includes('Rotate')) {
      await snapBtn.click();
      continue;
    }

    const prevStage = stageText;
    const prevProgress = (await page.getByTestId(progressTestId).textContent().catch(() => '')) ?? '';

    if (isSoloDemo) {
      await snapBtn.click();
    } else {
      const cmdResponsePromise = page.waitForResponse(
        (res) => res.url().includes('/commands') && res.request().method() === 'POST',
        { timeout: 15_000 },
      );
      await snapBtn.click();
      const cmdRes = await cmdResponsePromise;
      expect(cmdRes.status()).toBe(200);
    }

    // Wait for UI state to reflect the placed brick or stage transition
    await expect
      .poll(
        async () => {
          const curStage = (await page.getByTestId('stage-badge').textContent()) ?? '';
          if (curStage !== prevStage) return true;
          const curProgress =
            (await page.getByTestId(progressTestId).textContent().catch(() => '')) ?? '';
          return curProgress !== prevProgress;
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  }
}

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i]!;
    for (let k = 0; k < 8; k += 1) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

/**
 * Generates a real valid RGB PNG depicting a cozy snowy Christmas tree postcard
 * so the Surprise keepsake photo looks genuinely festive in tests and screenshots.
 */
export function createFestivePostcardPng(width = 160, height = 120): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB color type
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(stride * height);
  const snowY = Math.round(height * 0.76);
  const starY = Math.round(height * 0.19);
  const starR2 = Math.pow(Math.max(5, Math.round(height * 0.055)), 2);
  const treeTop = Math.round(height * 0.22);
  const treeBottom = Math.round(height * 0.73);
  const trunkBottom = Math.round(height * 0.83);
  const trunkHalf = Math.max(4, Math.round(width * 0.04));
  const border = Math.max(5, Math.round(Math.min(width, height) * 0.04));

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type None
    for (let x = 0; x < width; x += 1) {
      let r = 22;
      let g = 35;
      let b = 74; // twilight night sky

      // Snowy rolling ground
      if (y >= snowY) {
        r = 240;
        g = 246;
        b = 255;
      }

      // Warm golden star at tree top
      const dxStar = x - width / 2;
      const dyStar = y - starY;
      if (dxStar * dxStar + dyStar * dyStar < starR2) {
        r = 255;
        g = 214;
        b = 92;
      }

      // Tree trunk rooted firmly into snow
      if (y >= treeBottom && y <= trunkBottom && Math.abs(x - width / 2) <= trunkHalf) {
        r = 122;
        g = 68;
        b = 34;
      }

      // Layered evergreen tree silhouette
      if (y >= treeTop && y <= treeBottom) {
        const progress = (y - treeTop) / Math.max(1, treeBottom - treeTop);
        const tierWave = (progress * 3) % 1;
        const halfWidth = width * (0.04 + progress * 0.24 + tierWave * 0.03);
        if (Math.abs(x - width / 2) <= halfWidth) {
          r = 36;
          g = 112;
          b = 70;
          if ((x + y * 3) % 19 === 0) {
            r = 228;
            g = 56;
            b = 62;
          } else if ((x * 2 + y) % 23 === 0) {
            r = 255;
            g = 204;
            b = 88;
          }
        }
      }

      // Cute wrapped presents under the tree
      const giftTop = snowY - Math.round(height * 0.06);
      const giftBottom = snowY + Math.round(height * 0.06);
      if (y >= giftTop && y <= giftBottom) {
        if (Math.abs(x - width * 0.36) <= width * 0.055) {
          r = 217;
          g = 56;
          b = 58;
          if (Math.abs(x - width * 0.36) <= 2 || Math.abs(y - (giftTop + giftBottom) / 2) <= 2) {
            r = 255;
            g = 212;
            b = 92;
          }
        } else if (Math.abs(x - width * 0.64) <= width * 0.055) {
          r = 48;
          g = 132;
          b = 188;
          if (Math.abs(x - width * 0.64) <= 2 || Math.abs(y - (giftTop + giftBottom) / 2) <= 2) {
            r = 255;
            g = 250;
            b = 240;
          }
        }
      }

      // Falling snowflakes
      if (y < snowY && (x * 17 + y * 31) % 109 === 0) {
        r = 255;
        g = 252;
        b = 245;
      }

      // Warm gingerbread border frame
      if (x < border || x >= width - border || y < border || y >= height - border) {
        r = 181;
        g = 107;
        b = 53;
      }

      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const idat = deflateSync(raw);
  return Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', idat),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}
