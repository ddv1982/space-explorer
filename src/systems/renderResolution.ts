import Phaser from 'phaser';
import { densityRange, getVisualQualityProfile, renderScale, type VisualQualityTier } from '@/config/visualQuality';
import { RuntimePerformanceBudget, runtimePerformanceBudget } from './RuntimePerformanceBudget';
import { photoDensity, photoResolution } from './photo';

type Camera = Phaser.Cameras.Scene2D.Camera;
const Matrix = Phaser.GameObjects.Components.TransformMatrix;

function readDevicePixelRatio(): number {
  const ratio = typeof window !== 'undefined' ? window.devicePixelRatio : 1;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
}

/**
 * Phaser 4 sizes the game, input and canvas together. Keep ScaleManager in CSS pixels
 * and enlarge only the WebGL target. Its RESIZE handler runs before ours and restores
 * the canvas to 1x even on a focus refresh with identical logical bounds.
 */
export function installRenderResolution(
  game: Phaser.Game,
  options?: { budget?: RuntimePerformanceBudget; tier?: VisualQualityTier }
) {
  const { renderer, canvas, scale } = game;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  const tier = options?.tier ?? getVisualQualityProfile().tier;
  if (tier === 'low') return;
  const budget = options?.budget ?? runtimePerformanceBudget;
  const gl = renderer.gl;
  const maxTexture = renderer.getMaxTextureSize();
  const maxRenderbuffer = Number(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const maxEdge = Math.min(
    4096,
    Number.isFinite(maxTexture) && maxTexture > 0 ? maxTexture : 4096,
    Number.isFinite(maxRenderbuffer) && maxRenderbuffer > 0 ? maxRenderbuffer : 4096
  );
  const projection = new Matrix();
  let dpr = readDevicePixelRatio();
  let sx = 1,
    sy = 1;

  let photo = false;
  function setPhoto(active: boolean) {
    photo = active;
    resize();
  }
  const resize = () => {
    if (renderer.contextLost || scale.width <= 0 || scale.height <= 0) return;
    const { base, steps } = densityRange(scale, dpr, maxEdge);
    budget.fitDensity(steps);
    const density = photo ? photoDensity(scale, maxEdge) : renderScale(base, budget.getSnapshot());
    const width = Math.max(1, Math.round(scale.width * density)),
      height = Math.max(1, Math.round(scale.height * density));
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    if (renderer.width !== width || renderer.height !== height) renderer.resize(width, height);
    sx = width / scale.width;
    sy = height / scale.height;
    projection.loadIdentity().scale(sx, sy);
  };

  // Phaser has already culled in world space and included scroll and shake. Scale both
  // view matrices (direct draw and filtered frames) and zoom for the light uniforms.
  // Cameras render serially, so one scratch pair covers all scenes without allocations.
  const view = new Matrix(),
    combined = new Matrix();
  const bound = new WeakSet<Camera>();
  let projected = false;
  let width = 0,
    height = 0,
    zoomX = 1,
    zoomY = 1;
  function project(_scene: Phaser.Scene, camera: Camera) {
    if (sx === 1 && sy === 1) {
      projected = false;
      return;
    }
    if (!bound.has(camera)) {
      camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, restore);
      bound.add(camera);
    }
    projected = true;
    width = camera.width;
    height = camera.height;
    zoomX = camera.zoomX;
    zoomY = camera.zoomY;
    view.copyFrom(camera.getViewMatrix(true));
    combined.copyFrom(camera.matrixCombined);
    projection.multiply(view, camera.getViewMatrix(true));
    projection.multiply(combined, camera.matrixCombined);
    camera.setSize(Math.round(width * sx), Math.round(height * sy)).setZoom(zoomX * sx, zoomY * sy);
  }
  function restore(camera: Camera) {
    if (!projected) return;
    projected = false;
    camera.setSize(width, height).setZoom(zoomX, zoomY);
    camera.getViewMatrix(true).copyFrom(view);
    camera.matrixCombined.copyFrom(combined);
    camera.dirty = false;
  }

  // Moving between displays can change density without a resize or media-query event.
  function checkDisplay() {
    const nextDpr = readDevicePixelRatio();
    if (nextDpr === dpr) return;
    dpr = nextDpr;
    resize();
  }
  resize();
  renderer.on(Phaser.Renderer.Events.PRE_RENDER_CLEAR, checkDisplay);
  scale.on(Phaser.Scale.Events.RESIZE, resize);
  renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, resize);
  renderer.on(Phaser.Renderer.Events.RENDER, project);
  const unsubscribe = budget.subscribe(resize);
  game.events.on(photoResolution, setPhoto);
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    game.events.off(photoResolution, setPhoto);
    unsubscribe();
    renderer.off(Phaser.Renderer.Events.PRE_RENDER_CLEAR, checkDisplay);
    scale.off(Phaser.Scale.Events.RESIZE, resize);
    renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, resize);
    renderer.off(Phaser.Renderer.Events.RENDER, project);
  });
}
