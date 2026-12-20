import type Phaser from 'phaser';

type Texture = Pick<
  Phaser.Renderer.WebGL.Wrappers.WebGLTextureWrapper,
  'webGLTexture' | 'width' | 'height' | 'format' | 'isRenderTexture' | 'isMipmap'
> & { pixels?: object | null };
type BufferObject = Pick<Phaser.Renderer.WebGL.Wrappers.WebGLBufferWrapper, 'webGLBuffer' | 'dataBuffer'>;
type Target = Pick<
  Phaser.Renderer.WebGL.Wrappers.WebGLFramebufferWrapper,
  'webGLFramebuffer' | 'width' | 'height' | 'attachments'
>;

const powerOfTwo = (n: number) => n > 0 && (n & (n - 1)) === 0;

/** Phaser wrappers exclude the browser swap chain, transient allocations and driver overhead. */
export function residency(
  gl: WebGLRenderingContext,
  textures: readonly Texture[],
  targets: readonly Target[],
  buffers: readonly BufferObject[] = []
) {
  const seen = new Set<WebGLTexture>();
  const sources = new Set<object>();
  const liveBuffers = new Set<WebGLBuffer>();
  let bufferBytes = 0,
    decodedBytes = 0;
  for (const { webGLBuffer, dataBuffer } of buffers) {
    if (!webGLBuffer || liveBuffers.has(webGLBuffer)) continue;
    liveBuffers.add(webGLBuffer);
    bufferBytes += dataBuffer.byteLength;
  }
  let textureBytes = 0,
    targetTextureBytes = 0,
    targetTextures = 0,
    renderbufferBytes = 0,
    framebuffers = 0;
  for (const texture of textures) {
    const { webGLTexture, format } = texture;
    // Phaser may wrap an existing texture instead of allocating another copy.
    if (!webGLTexture || seen.has(webGLTexture)) continue;
    seen.add(webGLTexture);
    let { width, height } = texture;
    const source = texture.pixels;
    if (source && !sources.has(source) && !('webGLTexture' in source) && 'width' in source && 'height' in source) {
      sources.add(source);
      // Restoration sources may share storage with the driver. Never add them to the GL total.
      decodedBytes += Number(source.width) * Number(source.height) * 4;
    }
    let pixels = width * height;
    if (powerOfTwo(width) && powerOfTwo(height) && texture.isMipmap()) {
      while (width > 1 || height > 1) {
        width = Math.max(1, width / 2);
        height = Math.max(1, height / 2);
        pixels += width * height;
      }
    }
    const channels =
      format === gl.ALPHA || format === gl.LUMINANCE
        ? 1
        : format === gl.LUMINANCE_ALPHA
          ? 2
          : format === gl.RGB
            ? 3
            : 4;
    const bytes = pixels * channels;
    textureBytes += bytes;
    if (texture.isRenderTexture) {
      targetTextures++;
      targetTextureBytes += bytes;
    }
  }
  for (const target of targets) {
    if (!target.webGLFramebuffer) continue;
    framebuffers++;
    // Color attachments are already in the texture list.
    for (const { renderbuffer, internalFormat } of target.attachments) {
      if (!renderbuffer) continue;
      const bytes = internalFormat === gl.STENCIL_INDEX8 ? 1 : internalFormat === gl.DEPTH_COMPONENT16 ? 2 : 4;
      renderbufferBytes += target.width * target.height * bytes;
    }
  }
  return {
    textures: seen.size,
    textureBytes,
    targetTextures,
    targetTextureBytes,
    framebuffers,
    renderbufferBytes,
    decodedBytes,
    sources: sources.size,
    buffers: liveBuffers.size,
    bufferBytes,
    estimatedBytes: textureBytes + renderbufferBytes + bufferBytes,
  };
}
