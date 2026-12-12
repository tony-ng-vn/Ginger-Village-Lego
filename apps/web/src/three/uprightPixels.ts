export function uprightPixels(pixels: Uint8Array, width: number, height: number) {
  // WebGL counts rows upwards. Canvas starts at the top of the page.
  const image = new ImageData(width, height);
  const row = width * 4;
  for (let y = 0; y < height; y++) {
    image.data.set(pixels.subarray(y * row, (y + 1) * row), (height - y - 1) * row);
  }
  return image;
}
