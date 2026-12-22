import { trails } from '@/config/trails';
import { circumference, westEdge, offsetTo } from '@/systems/exploration/survey';
import { mixColor } from '@/utils/colorUtils';
import Phaser from 'phaser';
import { terrain as surfaceHeight } from '@/systems/exploration/terrain';

import type { Rover } from '@/systems/exploration/rover';
import { BUCKET_SPAN, bucketAt, buildTerrain, CHUNK_SPAN } from './terrainMesh';
import { runtimePerformanceBudget } from '@/systems/RuntimePerformanceBudget';
import { PARTICLE_ATLAS, PARTICLE } from '@/systems/effects/particleTextureFactory';
import type { Light } from './light';
import { verge } from './verge';
import { air } from '@/config/surfaceLighting';

// The hue of the air at a chosen strength.
function tinted(color: number, level: number) {
  const r = color >> 16,
    g = (color >> 8) & 255,
    b = color & 255;
  const gain = level / (0.3 * r + 0.59 * g + 0.11 * b);
  return Phaser.Display.Color.GetColor(Math.min(255, r * gain), Math.min(255, g * gain), Math.min(255, b * gain));
}

export function relief(scene: Phaser.Scene, rover: Rover, pads: number[]) {
  const surface = rover.world;
  // Low bypasses World3D entirely in ground(). Keep Auto light on tablets.
  const fine =
    scene.game.canvas.width >= 2560 &&
    !window.matchMedia('(pointer: coarse)').matches &&
    runtimePerformanceBudget.pressure === 0;
  const pixelLimit = fine ? 3840 * 2160 : 5000000;
  let detail = runtimePerformanceBudget.pressure < 2;

  function renderRatio(w: number, h: number) {
    return Math.min(scene.game.canvas.width / w, Math.sqrt((detail ? pixelLimit : 1600000) / (w * h)));
  }
  const { width, height: viewHeight } = scene.scale;
  const initial = width && viewHeight ? renderRatio(width, viewHeight) : 1;
  const world = scene.add
    .world3D(0, 0, Math.max(1, Math.round(width * initial)), Math.max(1, Math.round(viewHeight * initial)))
    .setOrigin(0)
    .setDepth(1)
    .setDisplaySize(width, viewHeight);
  const syncShadows = () => world.setShadows(13, detail ? 1024 : 512, 0.69);
  syncShadows();
  world.setCulling(10);
  const target = (world.shadowTarget = new Phaser.Math.Vector3());
  const lamp = world.addSpotLight(0, 0, 0, 2.1, 0xffd692, 1.8, 1.55, 0.76);
  const { wet } = surface.strata;
  const ash = surface.event === 'embers';
  // Drive the emitter from the surface clock. Pausing an instrument, opening
  // the camera or using Still mode must also pause the GPU simulation.
  const spray = world.addParticles(0, 0, 0, PARTICLE_ATLAS, {
    frame: ash ? PARTICLE.glow : PARTICLE.smoke,
    active: false,
    maxParticles: 44,
    frequency: 42,
    lifespan: 870,
    speed: { min: 0.15, max: 0.46 },
    spread: 39,
    gravityY: ash ? 0.43 : -0.6,
    size: { start: ash ? 0.06 : 0.12, end: ash ? 0.015 : 0.32 },
    alpha: { start: ash ? 0.93 : 0.37, end: 0 },
    tint: ash ? 0xff9637 : mixColor(surface.strata.palette[0], wet ? 0xb7eaff : 0xe6ba97, 0.48),
    zone: { x: 0.23, y: 0.04, z: 0.13 },
  });
  // Compile the particle program during descent, before the first thrust.
  if (!rover.spec.lift) spray.emitParticle(1, 0, -200, 0);
  let then = 0;
  const protectedSites =
    surface.event === 'shoal'
      ? [...pads, rover.wonder.centre]
      : surface.event === 'choir'
        ? [...pads, ...trails.choir.steps.map(([offset]) => rover.wonder.centre + offset)]
        : pads;
  const { chunks, minRoad, maxTop, height, attach } = buildTerrain(
    world,
    surface,
    protectedSites,
    fine,
    scene.textures.exists('surface-bank')
  );
  const roadside = verge(scene, world, rover, pads, height, attach);
  // The first mesh in each strip is the road. Keep outcrops matte.
  const roads = wet || surface.event === 'migration' ? chunks.map((chunk) => chunk.meshes[0]) : undefined;
  let film = -1;
  // Only solid architecture casts a local pool of light. Seams and
  // weather signals are lit by the surface effects at their real depth.
  const site = trails[surface.event].landmark;
  const beacon =
    site === undefined
      ? undefined
      : world.addLight(0, surfaceHeight(surface, pads[site]) * 0.01 + 0.28, -0.15, 1.05, surface.colour, 0.1);
  let sector = -1;
  const projection = { left: 0, base: 0, z: 0, deep: true };
  // Reuse the existing colour target for the slow daylight cycle when
  // parked. Weather, sky and wildlife continue at the display cadence.
  const stillFrame = scene.add.image(0, 0, world.texture).setDepth(1).setOrigin(0).setVisible(false);
  let quiet = 0,
    lastX = NaN,
    lastY = NaN,
    lastScale = NaN,
    lastLeft = NaN,
    lastBase = NaN,
    lastEmission = -1,
    lastHour = 0,
    held = 0,
    lastCropY = 0,
    lastCovered = 1,
    sprayTop = -Infinity,
    sprayUntil = -Infinity;

  const q = new Phaser.Math.Vector3();
  let lastWidth = width,
    lastHeight = viewHeight,
    lastCanvasWidth = scene.game.canvas.width,
    lastCanvasHeight = scene.game.canvas.height,
    pendingResize = false;
  return (left: number, base: number, z: number, lighting: Light, deploy: number, mask = 0) => {
    const { width: w, height: h } = scene.scale;
    if (!w || !h) return projection;
    if (detail !== lighting.detail) {
      detail = lighting.detail;
      syncShadows();
      quiet = 0;
    }
    const canvasWidth = scene.game.canvas.width,
      canvasHeight = scene.game.canvas.height;
    const canvasResized = canvasWidth !== lastCanvasWidth || canvasHeight !== lastCanvasHeight;
    lastCanvasWidth = canvasWidth;
    lastCanvasHeight = canvasHeight;
    const ratio = renderRatio(w, h);
    const tw = Math.round(w * ratio),
      th = Math.round(h * ratio);
    const viewportChanged = lastWidth !== w || lastHeight !== h;
    const targetChanged = world.width !== tw || world.height !== th;
    if (viewportChanged || targetChanged) {
      // Stagger an Auto density step-up by one frame so the 3D render target
      // does not reallocate on the same frame as the main WebGL backbuffer.
      if (!viewportChanged && canvasResized && world.width > 0 && world.height > 0 && !pendingResize) {
        pendingResize = true;
      } else {
        pendingResize = false;
        if (targetChanged) world.resize(tw, th);
        world.setDisplaySize(w, h);
        quiet = 0;
        lastWidth = w;
        lastHeight = h;
      }
    } else {
      pendingResize = false;
    }
    const rw = world.width > 0 ? world.width : tw;
    const rh = world.height > 0 ? world.height : th;
    const emission = site === undefined ? 0 : mask & (1 << site) ? 2 : 1;
    // Compare with the last redraw. Normal clock drift over a 65 ms hold
    // stays below 0.01 h. A manual noon-to-midnight change keeps the same sun X.
    const settled =
      !pendingResize &&
      lastX === rover.x &&
      lastY === rover.y &&
      lastScale === z &&
      lastLeft === left &&
      lastBase === base &&
      deploy === 1 &&
      lastEmission === emission &&
      lighting.flash < 0.001 &&
      Math.abs(lastHour - lighting.hour) < 0.01;
    const now = scene.time.now;
    if (!settled || !quiet) quiet = now;
    // At reduced detail there's no tyre spray to finish before holding the frame.
    if (now - quiet > (detail ? 2500 : 600) && now - held < 65) {
      if (!stillFrame.visible) {
        world.setVisible(false);
        stillFrame.setDisplaySize(w, h).setVisible(true);
        if (lastCropY > 0) stillFrame.setCrop(0, lastCropY, rw, rh - lastCropY);
        else if (stillFrame.isCropped) stillFrame.setCrop();
      }
      lighting.coverGround?.(lastCovered);
      return projection;
    }
    held = now;
    if (stillFrame.visible) {
      stillFrame.setVisible(false);
      world.setVisible(true);
    }
    lastX = rover.x;
    lastY = rover.y;
    lastScale = z;
    lastLeft = left;
    lastBase = base;
    lastEmission = emission;
    lastHour = lighting.hour;
    const index = Math.floor((rover.x - westEdge) / CHUNK_SPAN);
    if (index !== sector) {
      sector = index;
      const anchor = chunks[index].center;
      for (const chunk of chunks) {
        const shift = Math.round((anchor - chunk.center) / circumference) * circumference;
        if (shift === chunk.shift) continue;
        for (const mesh of chunk.meshes) mesh.x += (shift - chunk.shift) * 0.01;
        chunk.shift = shift;
      }
      if (beacon && site !== undefined) beacon.x = (anchor + offsetTo(anchor, pads[site])) * 0.01;
    }
    const x = rover.x * 0.01,
      y = surfaceHeight(surface, rover.x) * 0.01;
    const span = h / (z * 100);
    const cam = world.camera;
    const elevation = 0.236;
    const distance = span / (2 * Math.tan(0.292));
    const dx = (left + (w * 0.5) / z) * 0.01;
    const center = (base - h * 0.5) / (100 * z);
    const camZ = distance * Math.cos(elevation);
    cam
      .setPerspective((0.584 * 180) / Math.PI, 0.1, 95)
      .setPosition(dx, center + distance * Math.sin(elevation), camZ)
      .lookAt(dx, center, 0)
      .update();
    // Bound the visible 3D terrain vertically to skip compositing empty sky
    // above the ridges and skip shading sky pixels behind the opaque ground.
    const viewRight = left + w / z;
    const startX = left - 256;
    const endX = viewRight + 256;
    let topY = (rover.y + 120) * 0.01;
    if (lighting.time <= sprayUntil && sprayTop > topY) topY = sprayTop;
    let floorY = Infinity;
    for (let px = startX; px <= endX + BUCKET_SPAN; px += BUCKET_SPAN) {
      const sample = Math.min(px, endX);
      const b = bucketAt(sample);
      if (maxTop[b] > topY) topY = maxTop[b];
      if (sample >= left - BUCKET_SPAN && sample <= viewRight + BUCKET_SPAN && minRoad[b] < floorY) floorY = minRoad[b];
      if (px >= endX) break;
    }
    let cropY = 0;
    if (Number.isFinite(topY)) {
      cam.project(dx, topY, -1.8, q);
      const farTop = q.z > 0 ? q.y : NaN;
      cam.project(dx, topY, 1.8, q);
      const nearTop = q.z > 0 ? q.y : NaN;
      const highest = Math.min(farTop, nearTop);
      if (Number.isFinite(highest)) cropY = Math.max(0, Math.min(rh - 1, Math.floor(highest) - 8));
    }
    lastCropY = cropY;
    if (cropY > 0) world.setCrop(0, cropY, rw, rh - cropY);
    else if (world.isCropped) world.setCrop();
    let covered = 1;
    if (Number.isFinite(floorY)) {
      let skirtCoversBottom = camZ <= 15.7;
      if (!skirtCoversBottom) {
        // Use the highest terrain in view minus the minimum near-skirt drop (~7.83 - 0.33).
        cam.project(dx, topY - 7.5, 15.8, q);
        skirtCoversBottom = q.z > 0 && q.y >= rh;
      }
      if (skirtCoversBottom) {
        cam.project(dx, floorY, 0, q);
        const roadY = q.z > 0 ? q.y : NaN;
        cam.project(dx, floorY, 0.42, q);
        const shoulderY = q.z > 0 ? q.y : NaN;
        const opaqueTop = Math.max(roadY, shoulderY);
        if (Number.isFinite(opaqueTop) && opaqueTop > 0) covered = Math.min(1, (opaqueTop + 8) / rh);
      }
    }
    lastCovered = covered;
    lighting.coverGround?.(covered);
    const { day, dusk, sun } = lighting;
    if (roads) {
      const shine = Math.round(lighting.wetness * 48);
      if ((wet || shine) && world.environment?.texture !== lighting.reflection)
        world.setEnvironment(lighting.reflection);
      if (shine !== film) {
        film = shine;
        // Reflection also covers the cliff faces. Keep the sky from
        // overpowering the bedrock when the forecast peaks.
        for (const road of roads) road.setReflection((wet ? 0.085 : 0) + 0.0025 * film);
      }
    }
    // Reduce relief on subpixel strata as the camera pulls back. The
    // terrain remains lit while the tyre contact and ship sill stay clear.
    const pixelsPerUnit = (z * rw) / w;
    world.normalStrength = lighting.detail ? surface.strata.normal * Math.min(1, pixelsPerUnit * 0.72) : 0;
    const dt = (lighting.time - then) * 1000;
    then = lighting.time;
    spray.visible = !rover.inverted && !rover.spec.lift && lighting.detail && then > 0;
    if (spray.visible && dt > 0) {
      const bank = rover.wheels[1 - rover.direction] * 0.01;
      spray.setPosition(x - rover.direction * 0.34, bank + 0.04, 0.07);
      spray.emitting = deploy === 1 && Math.abs(rover.speed) > 40 && !rover.bridge && rover.y < rover.wheels[1] + 10;
      if (spray.emitting) {
        sprayTop = Math.max(lighting.time <= sprayUntil ? sprayTop : -Infinity, bank + 1.2);
        sprayUntil = lighting.time + 0.9;
      }
      spray.active = true;
      spray.update(dt);
      spray.active = false;
    }
    const rgb = Phaser.Display.Color.GetColor;
    // Radial fog should begin beyond the road, including its widescreen edges.
    const fog = Math.max(distance + 1.6, Math.hypot(distance, w / (200 * z)) + 0.18);
    const [noon, night, moon] = air[surface.event];
    const haze = mixColor(night, noon, day);
    world.setFog(haze, fog, fog + 6.1);
    const ambient = rgb(
      58 + day * 68 + lighting.heat * 84,
      76 + day * 89 + lighting.heat * 17,
      132 + day * 58 + lighting.flash * 48
    );
    world.setAmbientColor(mixColor(ambient, tinted(mixColor(moon, noon, day), 100 + 60 * day), 0.85 - 0.4 * day));
    world.setDirectionalLight(
      (0.5 - sun) * 2.1 - 0.23,
      -0.52 - lighting.angle * 0.68,
      0.4,
      mixColor(0x94bcff, mixColor(0xffe4bd, 0xffab68, dusk), Math.min(1, day * 2)),
      0.43 + day * 0.87 * lighting.shade
    );
    target.set(x, y, 0);
    lamp
      .setPosition(x + rover.direction * 0.45, rover.y * 0.01 + 0.34, 0.06)
      .setDirection(rover.direction, rover.direction * rover.tilt - 0.63, -0.04)
      // A black spotlight contributes nothing during descent and keeps the same shader on touchdown.
      .setColor(deploy && !rover.inverted ? 0xffd692 : 0)
      .setIntensity(deploy ? deploy * (0.5 + 2.35 * (1 - day)) : 1);

    // Mute the source behind a tunnel without changing the shader variant.
    beacon?.setColor(emission ? surface.colour : 0).setIntensity(emission === 2 ? 1.1 - 0.6 * day : 0.14);
    roadside?.(left + (w * 0.5) / z, w / 2 / z, w / rw, lighting);
    cam.project(x, y, 0, q);
    const zoom = (z * distance) / q.z;

    projection.base = (q.y * h) / rh + y * 100 * zoom;
    projection.left = rover.x - (q.x * w) / rw / zoom;
    projection.z = zoom;
    return projection;
  };
}
