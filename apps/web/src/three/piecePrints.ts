import type { BlueprintTarget } from '@gingerbread/domain';

// Only public parts go in this cache. A sheet holds at most 10 MiB of RGBA pixels.
export const width = 288;
export const height = 240;
const pictures = new Map<string, ImageData>();
const readers = new Set<() => void>();

export function subscribePortrait(refresh: () => void) {
  readers.add(refresh);
  return () => { readers.delete(refresh); };
}

export const printKey = (piece: BlueprintTarget) => piece.brickKind + '_' + piece.defaultColorVariant;
export const portrait = (piece: BlueprintTarget) => pictures.get(printKey(piece));

export function savePortrait(piece: BlueprintTarget, image: ImageData) {
  pictures.set(printKey(piece), image);
  if (pictures.size > 36) pictures.delete(pictures.keys().next().value!);
  readers.forEach(refresh => refresh());
}
