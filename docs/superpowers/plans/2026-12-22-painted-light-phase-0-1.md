# Painted light, phases 0 and 1: implementation plan

**Goal:** Prove the rebuild with a complete 3D opening and a complete Cinderreach, then continue with phases 2–8. Douwe lifted the stop on 22 December 2026.

**Architecture:** A `spectacle` chunk loads with `GameScene` and holds the low pass and capital-ship parts. Films run in a separate Three.js canvas above Phaser and below the DOM interface. The shipyard models move from `scripts/` to `src/shipyard/`, so the sprite baker and the films build the same ships.

**Tech stack:** Phaser 4.3, Three.js 0.187, TypeScript, Vite, Bun, Playwright.

**Spec:** [2026-12-22-spectacle-rebuild-design.md](../specs/2026-12-22-spectacle-rebuild-design.md)

**Execution:** Opus 5.6 implements in this session and judges every capture. Gemini 4 Neon reviews the code before merge.

## Global constraints

- Core JavaScript stays within 534 KiB raw / 197 KiB gzip. New chunks have their own limits in `scripts/bundle-report.ts`.
- Film code, Three.js included: at most 260 KiB gzip. Film art: at most 3 MiB per film.
- New combat art: at most 900 KiB per sector and 9 MiB overall. Whole build: at most 120 MiB.
- Size limits may rise when the gain is visible and frame time, load time and memory stay within limits. Record every raise in the PR (Douwe, 22 December 2026).
- At most 38 draws per frame, no shader compiled during play, GPU p95 at most 8.33 ms.
- `FLIGHT_CONFIG`, hull flight values, story text, voice lines, storage keys and all sector, section and upgrade IDs do not change.
- Solid boss parts stay in the upper 45% of the view. Enemy shots, warnings and pickups win contrast in the flight lane.
- Median Pyre Herald fight time stays within 10% of baseline on Pilot and Veteran.
- Old paths are replaced, not kept behind a toggle.

## Review focus

1. Retry or checkpoint load during the pass: the terrain and boss return in the correct pose.
2. Film chunk fails, or its WebGL context is lost: voices and captions finish over a still and the campaign continues.
3. Resize from landscape to portrait during the boss: vulnerable parts stay on screen and hits match what is drawn.
4. A pickup the Magpie is carrying when the sector ends, the player dies or the Magpie is pooled: no orphaned or duplicated pickup.
5. Still, Low and reduced motion: the pass uses one fixed pose, with no flash and no missing texture.

## Tasks

### 1. Load boundaries and budgets

**Files:** `vite.config.ts`, `scripts/bundle-report.ts`, `package.json`, `scripts/shipyard/models/*` → `src/shipyard/*`.

**Produces:** chunks `Spectacle-*.js` and `Film-*.js`; report lines and limits for both.

- [ ] Move the models and update the baker's imports. A probe render must match the existing file.
- [ ] Group `src/scenes/gameScene/spectacle/` as `Spectacle`; group `three`, `src/shipyard/` and `src/films/` as `Film`. Only a dynamic import may reach `src/films/`.
- [ ] `three` becomes a runtime dependency. Add an architecture test that nothing outside `src/films/` and `src/shipyard/` imports it.
- [ ] Build, run `bundle:check`, commit.

### 2. Low pass

**Files:** create `src/scenes/gameScene/spectacle/{lowPass,terrainShader}.ts`, `src/systems/flight/setPiece.ts`; modify `orbitalPassage.ts`, `flightLandscape.ts`, `GameScene.ts`. Test `tests/setPiece.test.ts`.

**Produces:**

```ts
interface SetPieceState {
  cover: number;
  ground: number;
  travel: number;
  boss: boolean;
}
function setPieceAt(
  route: { seconds: number; start: number; bossSeconds: number; ended: number },
  still: boolean
): SetPieceState;
function createLowPass(
  scene,
  level,
  sky
): { layout(state, delta): void; flash(x, y, colour, strength): void; destroy(): void };
```

- [ ] Test: cover is 0 before the climax, 1 at the middle of a 3 s descent and 0 at its end; ground is 1 through the boss; `travel` never decreases; Still returns one travel value; the climb mirrors the descent.
- [ ] Draw terrain, lava river, crater walls, ash and heat haze in one full-view quad. Hide the orbital objects while `ground` is 1.
- [ ] Low uses albedo only. Muzzle flashes and explosions reach the shader as up to four lights.

### 3. Pyre Herald

**Files:** create `src/shipyard/pyreHerald.ts`, `src/entities/enemies/boss/hullParts.ts`; modify `Boss.ts`, `BossVisualRig.ts`, `CollisionManager.ts`, `bossEntrance.ts`, `hullFragments.ts`, the sprite catalogue. Test `tests/bossParts.test.ts`.

**Produces:**

```ts
interface HullPart {
  id: 'core' | 'port' | 'starboard';
  outline: readonly (readonly [number, number])[];
}
function partAt(
  parts: readonly HullPart[],
  x: number,
  y: number,
  lost: ReadonlySet<HullPart['id']>
): HullPart['id'] | null;
```

- [ ] Test: a shot between the wing and the core passes through; a shot on a wing damages that wing; a lost wing no longer stops shots; the hull spans 28–35% at 1280 × 720 and its lowest solid point is above 45% of the height; portrait keeps the core and both batteries on screen.
- [ ] Bake core and wing sheets at displayed density. The Arcade body stays a broad-phase box and `partAt` decides hits.
- [ ] The Herald climbs from the crater, sheds each wing into the lava and breaks up in 2–3 s. Enter skips.
- [ ] Tune hull points with `balance:bosses` until the median is within 10%.

### 4. 3D opening

**Files:** create `src/films/{stage,opening,materials,sky}.ts`, `src/scenes/shared/filmHost.ts`; modify `PrologueScene.ts`. Test `tests/filmHost.test.ts`.

**Produces:**

```ts
interface Film {
  frame(t: number, dt: number): void;
  resize(w: number, h: number, dpr: number): void;
  dispose(): void;
}
function playFilm(scene: Phaser.Scene, load: () => Promise<FilmFactory>, options): FilmHost;
```

- [ ] Test: a failed import offers Retry and Continue; Continue still reaches the end of the script; Skip ends once; dispose releases the context once.
- [ ] Storyboard before building: storm and scale; Kestrel's bridge light; the fold; the signal arrives; the pilot turns; settle behind the ship.
- [ ] Hold the last frame over `GameScene` until its first draw, then dissolve. Ship position, light and colour match.

### 5. Phase 0 gate

- [ ] Capture combat, surface and film frames next to v42.4.4. Look at them together.
- [ ] Measure draws, GPU p95 and film frame rate. If a limit is missed after reducing shader, terrain and film resolution, stop and report.

### 6. Cinderreach in full

**Files:** `ionStormSector.ts`, `flightPaths` for sector 3, `terrainMechanics.ts`, `bossSupport.ts`, `Magpie.ts`, `EnemyPool.ts`, `WaveManager.ts`, `powerUps.ts`. Test `tests/magpie.test.ts`.

- [ ] Give the orbital view one dominant subject and drop the previous planet from the corner.
- [ ] Vents on the lava river light up before they erupt. They replace the climax energy storm at equal pressure.
- [ ] Magpie: takes one loose pickup, runs for the nearest side edge, never fires, drops the same pickup when shot, ignores `recoveryDrops`. Test each rule, plus death, retry and pooling while carrying.
- [ ] The boss break leads into the crossing without a cut.

### 7. Ships, enemies and effects

- [ ] Rebuild Vanguard, Kestrel and the sector 3 enemies from new models: fighter, sower, swarm, diver, courier, gunship, scout. These enemies are the **Foundry** make; phase 2 adds Blockade and Veil. Keep roles recognisable and hitboxes unchanged. Judge each at play size and close up in the film renderer.
- [ ] Rebuild shots, impacts, explosions, engine and shield as one family.
- [ ] Check shots, warnings and pickups in grayscale over the brightest lava.

### 8. Cinderreach surface

- [ ] Rebuild ground, vehicle light, shadow, weather and the dark lower third to sit inside the painting, day and night.

### 9. Release

- [ ] Update art direction, architecture, README, changelog and version.
- [ ] Run the spec's nine checks and the README verification list.
- [ ] Neon reviews the full diff. Fix blocking findings and review again.
- [ ] Open the PR with before and after images. Merge when the gate passes, then plan phase 2.
