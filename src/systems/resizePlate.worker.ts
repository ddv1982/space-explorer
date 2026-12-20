self.onmessage = async ({ data: { blob, options } }: MessageEvent<{ blob: Blob; options: ImageBitmapOptions }>) => {
  try {
    const image = await createImageBitmap(blob, options);
    self.postMessage(image, { transfer: [image] });
  } catch {
    self.postMessage(null);
  }
};
