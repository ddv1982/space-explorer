export type DecodedTexture = HTMLImageElement | ImageBitmap;

export function releaseTexture(image?: DecodedTexture | null) {
  if (image && 'close' in image) image.close();
}

// Chromium can finish a large bitmap resize on the rendering thread even
// though createImageBitmap returns a promise. Only Auto downsamples HD art.
async function resizePlate(blob: Blob, options: ImageBitmapOptions, signal: AbortSignal) {
  const worker = new Worker(new URL('./resizePlate.worker.ts', import.meta.url), { type: 'module' });
  let stop: () => void;
  let timeout: number;
  try {
    return await new Promise<ImageBitmap | null>((resolve) => {
      stop = () => resolve(null);
      signal.addEventListener('abort', stop, { once: true });
      timeout = window.setTimeout(stop, 4000);
      worker.onmessage = ({ data }) => resolve(data);
      worker.onmessageerror = stop;
      worker.onerror = (event) => {
        event.preventDefault();
        stop();
      };
      worker.postMessage({ blob, options });
    });
  } finally {
    window.clearTimeout(timeout!);
    signal.removeEventListener('abort', stop!);
    worker.terminate();
  }
}

export async function decodeTexture(url: string, signal: AbortSignal, width?: number): Promise<DecodedTexture> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(url);
  const blob = await response.blob();
  if (typeof createImageBitmap === 'function') {
    // Bitmap uploads ignore WebGL's unpack flags. Match Phaser's HTML image path.
    const options: ImageBitmapOptions = { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' };
    if (width && width < 4096) {
      options.resizeWidth = width;
      options.resizeHeight = width / 2;
      options.resizeQuality = 'high';
      if (!signal.aborted && typeof Worker !== 'undefined') {
        const resized = await resizePlate(blob, options, signal).catch(() => null);
        if (resized) return resized;
      }
      if (signal.aborted) throw signal.reason;
    }
    try {
      return await createImageBitmap(blob, options);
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
