export type DecodedTexture = HTMLImageElement | ImageBitmap;

export function releaseTexture(image?: DecodedTexture | null) {
  if (image && 'close' in image) image.close();
}

export async function decodeTexture(url: string, signal: AbortSignal, width?: number): Promise<DecodedTexture> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(url);
  const blob = await response.blob();
  if (typeof createImageBitmap === 'function') {
    try {
      // Bitmap uploads ignore WebGL's unpack flags. Match Phaser's HTML image path.
      return await createImageBitmap(blob, {
        imageOrientation: 'flipY',
        premultiplyAlpha: 'premultiply',
        ...(width && width < 4096
          ? { resizeWidth: width, resizeHeight: width / 2, resizeQuality: 'high' as const }
          : {}),
      });
    } catch {
      // Some browsers implement image bitmaps without the required decode options.
      if (signal.aborted) throw signal.reason;
    }
  }
  const image = new Image();
  image.src = URL.createObjectURL(blob);
  try {
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(image.src);
  }
}
