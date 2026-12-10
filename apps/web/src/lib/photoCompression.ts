import { MAX_SURPRISE_PHOTO_BYTES, isAllowedPhotoMimeType } from '@gingerbread/domain';

export const MAX_PHOTO_EDGE_PX = 1280;
export const DEFAULT_PHOTO_QUALITY = 0.82;

export interface CompressedPhotoResult {
  readonly blob: Blob;
  readonly width: number;
  readonly height: number;
  readonly mimeType: 'image/webp' | 'image/jpeg';
  readonly bytes: number;
}

/**
 * Computes aspect-ratio-preserving target dimensions with longest edge capped at `maxEdge`.
 */
export function computeScaledDimensions(
  width: number,
  height: number,
  maxEdge: number = MAX_PHOTO_EDGE_PX,
): { width: number; height: number } {
  if (width <= 0 || height <= 0) {
    throw new Error('Image dimensions must be positive numbers.');
  }
  const longest = Math.max(width, height);
  if (longest <= maxEdge) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function loadImageFromBlob(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected image file.'));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/webp' | 'image/jpeg',
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Client-side photo compression via offscreen <canvas>:
 * - Validates input image type (JPEG, PNG, WebP)
 * - Scales longest edge to <= 1280px
 * - Re-encodes through canvas (stripping all EXIF GPS/device metadata)
 * - Targets WebP ~0.82 (falling back to JPEG) and steps down quality to stay <= 1.5 MiB.
 */
export async function compressSurprisePhoto(
  file: Blob,
  maxEdge: number = MAX_PHOTO_EDGE_PX,
): Promise<CompressedPhotoResult> {
  if (file.type && !isAllowedPhotoMimeType(file.type)) {
    throw new Error('Please choose a JPEG, PNG, or WebP photo.');
  }

  const img = await loadImageFromBlob(file);
  const { width, height } = computeScaledDimensions(
    img.naturalWidth || img.width,
    img.naturalHeight || img.height,
    maxEdge,
  );

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context is unavailable for photo compression.');
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, width, height);

  const qualities = [DEFAULT_PHOTO_QUALITY, 0.72, 0.6, 0.48];
  const preferredFormats: readonly ('image/webp' | 'image/jpeg')[] = ['image/webp', 'image/jpeg'];

  for (const format of preferredFormats) {
    for (const quality of qualities) {
      const blob = await canvasToBlob(canvas, format, quality);
      if (blob && blob.type === format && blob.size <= MAX_SURPRISE_PHOTO_BYTES) {
        return {
          blob,
          width,
          height,
          mimeType: format,
          bytes: blob.size,
        };
      }
    }
  }

  throw new Error('Photo could not be compressed under the 1.5 MB limit. Please try a smaller image.');
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode photo preview.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read photo blob.'));
    reader.readAsDataURL(blob);
  });
}
