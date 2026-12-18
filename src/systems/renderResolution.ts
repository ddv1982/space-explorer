import Phaser from 'phaser';
import { densityRange, getVisualQualityProfile, renderScale } from '@/config/visualQuality';
import { runtimePerformanceBudget } from './RuntimePerformanceBudget';

type Camera = Phaser.Cameras.Scene2D.Camera;
const Matrix = Phaser.GameObjects.Components.TransformMatrix;

/**
 * Phaser 4 sizes the game, input and canvas together. Keep ScaleManager in CSS pixels
 * and enlarge only the WebGL target. Its RESIZE handler runs before ours and restores
 * the canvas to 1x even on a focus refresh with identical logical bounds.
 */
export function installRenderResolution(game: Phaser.Game) {
  const { renderer, canvas, scale } = game;
  if (!(renderer instanceof Phaser.Renderer.WebGL.WebGLRenderer)) return;
  if (getVisualQualityProfile().tier === 'low') return;
  const gl = renderer.gl;
  const maxEdge = Math.min(4096, renderer.getMaxTextureSize(), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE));
  const projection = new Matrix();
  let dpr = window.devicePixelRatio;
  let sx = 1,
    sy = 1;

  const resize = () => {
    if (renderer.contextLost || !scale.width || !scale.height) return;
    const { base, steps } = densityRange(scale, dpr, maxEdge);
    runtimePerformanceBudget.fitDensity(steps);
    const density = renderScale(base, runtimePerformanceBudget.getSnapshot());
    const width = Math.round(scale.width * density),
      height = Math.round(scale.height * density);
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
  let width = 0,
    height = 0,
    zoomX = 1,
    zoomY = 1;
  function project(_scene: Phaser.Scene, camera: Camera) {
    if (sx === 1 && sy === 1) return;
    if (!bound.has(camera)) {
      camera.on(Phaser.Cameras.Scene2D.Events.POST_RENDER, restore);
      bound.add(camera);
    }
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
    if (sx === 1 && sy === 1) return;
    camera.setSize(width, height).setZoom(zoomX, zoomY);
    camera.getViewMatrix(true).copyFrom(view);
    camera.matrixCombined.copyFrom(combined);
    camera.dirty = false;
  }

  // Moving between displays can change density without a resize or media-query event.
  function checkDisplay() {
    if (window.devicePixelRatio === dpr) return;
    dpr = window.devicePixelRatio;
    resize();
  }
  resize();
  renderer.on(Phaser.Renderer.Events.PRE_RENDER_CLEAR, checkDisplay);
  scale.on(Phaser.Scale.Events.RESIZE, resize);
  renderer.on(Phaser.Renderer.Events.RESTORE_WEBGL, resize);
  renderer.on(Phaser.Renderer.Events.RENDER, project);
  const unsubscribe = runtimePerformanceBudget.subscribe(resize);
  game.events.once(Phaser.Core.Events.DESTROY, () => {
    unsubscribe();
    renderer.off(Phaser.Renderer.Events.PRE_RENDER_CLEAR, checkDisplay);
    scale.off(Phaser.Scale.Events.RESIZE, resize);
    renderer.off(Phaser.Renderer.Events.RESTORE_WEBGL, resize);
    renderer.off(Phaser.Renderer.Events.RENDER, project);
  });
}
