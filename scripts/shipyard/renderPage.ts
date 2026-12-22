import { edgeLight } from './edgeLight';
import { SHIP_HULL_IDS } from '../../src/config/shipHulls';
import { buildCrawler, buildWheel } from '../../src/shipyard/crawlers';
import { GATE_MODELS } from '../../src/shipyard/gates';
import { lightsOnly } from '../../src/shipyard/gates/kit';
import { buildVerge, VERGE_KINDS, VERGES } from '../../src/shipyard/verge';
import { buildDeck } from '../../src/shipyard/deck';
import { buildPassage, rearView } from '../../src/shipyard/passage';
import * as THREE from 'three';
import { createHullBake, createSurfacePass, orbitalSky } from './orbitalLighting';
import { sheetLayout, type ShipyardSpriteSpec } from '../../src/config/shipyardSprites';
import { MODEL_BUILDERS } from '../../src/shipyard';
import { HULL_PARTS } from '../../src/shipyard/capital';

/**
 * Runs inside headless Chromium (bundled by renderShips.ts). Renders each pose with a depth and emission prepass,
 * an albedo pass with baked key light from the upper left, and a view-space normal pass that
 * Phaser's lighting decodes green-up. Frames are supersampled 2× and downsampled for clean edges.
 */

const SUPERSAMPLE = 2;
/** Transparent border kept around every frame, in logical pixels. */
export const FRAME_MARGIN = 2;

const BUILDERS: Record<string, (frame: number) => THREE.Object3D> = {
  ...MODEL_BUILDERS,
  deck: buildDeck,
  ...Object.fromEntries(
    Object.entries(GATE_MODELS).map(([event, gate]) => [
      'gate-' + event,
      (i: number) => {
        const model = i % 2 ? gate.near() : gate.far();
        return i < 2 ? model : lightsOnly(model);
      },
    ])
  ),
  ...Object.fromEntries(
    Object.entries(GATE_MODELS).flatMap(([event, { parts }]) =>
      parts ? [['parts-' + event, (i: number) => parts[i]!()]] : []
    )
  ),
  ...Object.fromEntries(
    VERGES.map((event) => [
      'verge-' + event,
      (i: number) => (i < VERGE_KINDS ? buildVerge(event)(i) : lightsOnly(buildVerge(event)(i))),
    ])
  ),
  rovers: buildCrawler,
  wheel: buildWheel,
  'passage-falcon': (i) => rearView(i, 'falcon'),
  'passage-spectre': (i) => rearView(i, 'spectre'),
  'passage-tempest': (i) => rearView(i, 'tempest'),
  'passage-leviathan': (i) => rearView(i, 'leviathan'),
  'passage-oriole': (i) => rearView(i, 'oriole'),
  'passage-eclipse': (i) => rearView(i, 'eclipse'),

  passage: buildPassage,
  profiles: (frame) => {
    const ship = rearView(1, SHIP_HULL_IDS[frame]);
    // Let each wing read in silhouette while keeping the lower door clear.
    ship.rotation.set(-1.24, 0, -Math.PI / 2);
    return ship;
  },
  'passage-kestrel': (i) => rearView(i, 'kestrel'),
  'passage-bastion': (i) => rearView(i, 'bastion'),
  harbour: () => buildPassage(4),
  probe: () => {
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(14, 64, 32, 0, Math.PI * 2, 0, Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: '#808080' })
    );
    dome.rotation.x = Math.PI / 2;
    // Banking sets the root's rotation, so the dome's own orientation lives one level down.
    const root = new THREE.Group();
    root.add(dome);
    return root;
  },
};

interface RenderRequest {
  spec: ShipyardSpriteSpec;
  density: number;
  /** Measure the turned model itself, not the boxes around its parts. */
  precise?: boolean;
}

interface RenderResult {
  albedo: string;
  normal: string;
  borderClear: boolean;
}

function createRenderer(width: number, height: number): THREE.WebGLRenderer {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error(
      [gl.getProgramInfoLog(program), gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment)].join('\n')
    );
  };
  renderer.setPixelRatio(1);
  renderer.setSize(width, height, false);
  renderer.setClearColor(0x000000, 0);
  return renderer;
}

/**
 * Ships fly upright, so their albedo bakes a strong upper-left key. Variant sheets (asteroids) spin
 * in game, so they get a softer key and more ambient: the normal map supplies directional shading.
 */
function createLitScene(renderer: THREE.WebGLRenderer, spinning: boolean): THREE.Scene {
  const scene = new THREE.Scene();
  scene.environment = orbitalSky();
  scene.environmentIntensity = spinning ? 0.88 : 0.74;
  // Bake contact shadows into the albedo. In flight only the moving lights need to run.
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  scene.add(new THREE.HemisphereLight('#b8c8ff', '#1c232c', spinning ? 0.83 : 0.36));
  const key = new THREE.DirectionalLight('#fff4e6', spinning ? 1.45 : 3.7);
  key.position.set(-60, 48, 48);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -52, right: 52, top: 52, bottom: -52, near: 1, far: 180 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.radius = 4;
  key.shadow.normalBias = 0.07;
  key.shadow.bias = -0.00015;
  const rim = new THREE.DirectionalLight('#66caff', 1.55);
  rim.position.set(45, -45, 5);
  scene.add(rim);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#6f86ff', 0.45);
  fill.position.set(60, -40, 50);
  scene.add(fill);
  return scene;
}

function drawDownsampled(source: HTMLCanvasElement, target: CanvasRenderingContext2D, x: number, w: number, h: number) {
  target.imageSmoothingEnabled = true;
  target.imageSmoothingQuality = 'high';
  target.drawImage(source, 0, 0, source.width, source.height, x, 0, w, h);
}

function borderIsClear(context: CanvasRenderingContext2D, x: number, w: number, h: number, border: number): boolean {
  const pixels = context.getImageData(x, 0, w, h).data;
  for (let py = 0; py < h; py++) {
    for (let px = 0; px < w; px++) {
      const inside = px >= border && px < w - border && py >= border && py < h - border;
      if (!inside && pixels[(py * w + px) * 4 + 3]! > 8) return false;
    }
  }
  return true;
}

/**
 * Uniformly scales a model so its level pose fits the logical frame minus the transparent margin,
 * and returns a root whose rotation is free for banking.
 */
function fitToFrame(model: THREE.Object3D, spec: ShipyardSpriteSpec, precise = false): THREE.Group {
  const bounds = new THREE.Box3().setFromObject(model, precise);
  const halfX = Math.max(Math.abs(bounds.min.x), Math.abs(bounds.max.x));
  const halfY = Math.max(Math.abs(bounds.min.y), Math.abs(bounds.max.y));
  const scale = Math.min(
    1,
    (spec.width / 2 - FRAME_MARGIN - 0.25) / halfX,
    (spec.height / 2 - FRAME_MARGIN - 0.25) / halfY
  );
  model.scale.multiplyScalar(scale);
  const root = new THREE.Group();
  root.add(model);
  return root;
}

function renderShipSheet({ spec, density, precise }: RenderRequest): RenderResult {
  const layout = sheetLayout(spec, density);
  const renderer = createRenderer(layout.frameWidth * SUPERSAMPLE, layout.frameHeight * SUPERSAMPLE);
  const scene = createLitScene(renderer, spec.pose === 'variant');
  const camera = new THREE.OrthographicCamera(
    -spec.width / 2,
    spec.width / 2,
    spec.height / 2,
    -spec.height / 2,
    0.1,
    400
  );
  camera.position.set(0, 0, 200);
  camera.up.set(0, 1, 0);
  camera.lookAt(0, 0, 0);

  const bake = createHullBake(renderer, camera);
  const build = BUILDERS[spec.file];
  if (!build) throw new Error(`No shipyard model for "${spec.file}"`);
  // Bank sheets roll one model; variant sheets build a fresh shape per frame.
  const shared = spec.pose === 'variant' ? null : fitToFrame(build(0), spec);
  const renderSurface = createSurfacePass(renderer, camera);

  const sheets = { albedo: document.createElement('canvas'), normal: document.createElement('canvas') };
  for (const canvas of Object.values(sheets)) {
    canvas.width = layout.sheetWidth;
    canvas.height = layout.sheetHeight;
  }
  const albedoContext = sheets.albedo.getContext('2d', { willReadFrequently: true })!;
  const normalContext = sheets.normal.getContext('2d')!;
  let borderClear = true;

  for (let frame = 0; frame < spec.frames; frame++) {
    const bankDeg =
      spec.pose !== 'bank' || spec.frames === 1
        ? 0
        : -spec.maxBankDeg + (frame * 2 * spec.maxBankDeg) / (spec.frames - 1);
    const model = shared ?? fitToFrame(build(frame), spec, precise);
    // Every part keeps the whole ship's framing, so the frames stack back into one hull.
    if (spec.pose === 'parts')
      for (const [index, name] of HULL_PARTS.entries()) model.getObjectByName(name)!.visible = index === frame;
    model.traverse((part) => {
      part.castShadow = true;
      part.receiveShadow = true;
    });
    scene.add(model);
    // Banking right dips the right wing away from the camera: roll about the forward (Y) axis.
    model.rotation.set(0, THREE.MathUtils.degToRad(bankDeg), 0);
    const x = frame * layout.frameWidth;

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    bake(scene, model);
    renderer.render(scene, camera);
    drawDownsampled(renderer.domElement, albedoContext, x, layout.frameWidth, layout.frameHeight);

    // Normals must stay linear and untoned: they are data, not colour.
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderSurface(scene, model);
    drawDownsampled(renderer.domElement, normalContext, x, layout.frameWidth, layout.frameHeight);

    borderClear &&= borderIsClear(
      albedoContext,
      x,
      layout.frameWidth,
      layout.frameHeight,
      FRAME_MARGIN * (spec.density ?? density)
    );
    if (spec.edge) edgeLight(albedoContext, x, layout.frameWidth, layout.frameHeight, density, spec.edge);
    scene.remove(model);
  }

  renderer.dispose();
  return { albedo: sheets.albedo.toDataURL('image/png'), normal: sheets.normal.toDataURL('image/png'), borderClear };
}

declare global {
  interface Window {
    renderShipSheet: typeof renderShipSheet;
    shipyardReady: boolean;
  }
}

window.renderShipSheet = renderShipSheet;
window.shipyardReady = true;
