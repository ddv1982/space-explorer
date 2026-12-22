# Performance

How the game is measured, what the numbers were, and which guardrails keep them there.

## Guardrails

- `tests/e2e/renderBudget.spec.ts` fails if a busy fight draws more than 38 times in one frame or compiles a shader during play. See "Draw-call budget" in `architecture-guidelines.md` for the rules behind it.
- Auto and Ultra sample 120 active frames per window. Slow windows close after 2.4 seconds with at least 20 frames, or after at least 40 frames averaging 25 ms or more. Gaps over 250 ms are ignored. A 600 ms settling period follows a density change.
- Low renders at 1×. Auto starts at up to 2× and 5 megapixels. Two healthy windows earn 0.25× until a failure, then recovery takes at least four. Ultra starts at the highest supported step. Both respect DPR, 3×, 8.3 megapixels and the smaller of the hardware limit and 4096 pixels per edge when supersampling. Existing 1× viewports stay at full size.
- Pressure 1 trims effects. Pressure 2 drops below base density, capped at 1.5×, and halves dynamic lights. Pressure 3 uses 1× and baked light. Repeated failures limit subsequent climbs. A change in quality during Pause takes effect on restart.
- The sky target stays fixed during a visit. Low uses 1024 × 512. Auto ranges from 1776 × 888 to 3072 × 1536, and Ultra can reach 4096 × 2048. Standard scenery remains usable while a higher-resolution painting decodes. Auto asks the bitmap decoder to reduce the upload to 3072 pixels. Optional uploads wait for density changes to settle. Save-Data and undersized texture limits select standard art. Coarse-pointer devices use standard landscapes on Auto and a 2560-pixel dome on Ultra. Vehicle sheets follow projected size independently of the sky.
- Photo saves the canvas without HTML controls. Auto and Ultra can raise the output to 3× within the 4K pixel budget for one frame. Existing scene textures retain their visit resolution. Low captures at 1×.
- The [visual audit](../scripts/visual/README.md) runs in disposable browser contexts. Include `--scope surface,storm` to add weather to the four clock settings, and `--scope cave,travel` for moving checks. Use `--dpr 2` to test high-density screens.

The budget uses the faster quartile of the raw browser intervals, bounded to 60–144 Hz. One window retains the previous faster cadence when delivery slows. A sustained change of display then settles on its new rate. The physics simulation stays at 60 Hz. At higher refresh rates the camera draws between completed positions, which can add up to one physics tick of visual delay.

## Painted light (v43.0.0)

Size budgets rose where the gain is visible. Frame time, load time and memory limits did not move.

| Budget | Before | Now |
| --- | ---: | ---: |
| Ship art downloaded per sector | 1,450 KiB | 2,175 KiB |
| Core JavaScript, raw / gzip | 534 / 197 KiB | 568 / 210 KiB |
| Surface JavaScript, raw / gzip | 170 / 75 KiB | 200 / 90 KiB |
| 3D films, raw / gzip | – | 960 / 260 KiB |
| Set pieces, raw / gzip | – | 110 / 40 KiB |
| All JavaScript, raw | 2,108 KiB | 3,150 KiB |
| Base files | 29,600 KiB | 50 MiB |
| Whole build | 80 MiB | 120 MiB |

Ground art has its own allowance: 900 KiB per sector and 9 MiB for all fourteen. Lumen Gate is the heaviest at 870 KiB, because thousands of small ice blocks compress badly.

At 3840 × 2160 on an M4, GPU p95 was 4.97 ms inside the aurora and 6.82 ms in the eye of the storm, at 17 draws or fewer and without a shader compile. Driving Lumen Gate measured 9.4–10.8 ms before and after its new gate.

The final pass added no drawing to play. A drive through Lumen Gate at 4K still costs 9.5 ms of GPU time and up to 63 draws. That holds 60 Hz, but it is the heaviest view in the game and the first place to look for savings. The command deck now loads one hangar portrait (about 80 KB with its normal map) and a 28 KB moon in place of a 154 KB planet.

Each signature adds one full-screen shader for up to 900 ms. The sector compiles it while loading, and only for the hull in flight. At 3840 × 2160 on an M4 in Sector 12, the most expensive ones added 1–3 ms and peaked at a GPU p95 of 7.9 ms in the 0.9 seconds after firing, with 35 draws or fewer and no shader compile. Test distance before sampling noise: Arc storm fell from 14 ms that way. The parts share one sheet and one depth. Ship art rose from 2,150 to 2,175 KiB for that sheet. The combat atlas now fills the gaps beside short sheets, because plain shelves ran out of room at 88% full and would have stopped batching without a word.

The command deck loads no film code. Pressing Skip on a machine that renders in software used to wait for the film's shaders. `filmHost.ts` now checks for a graphics chip first and tells the story over a still picture.

## Measuring

```bash
bun run perf:profile -- --level 9 --seconds 60          # desktop 1280×720
bun run perf:profile -- --level 9 --phone --throttle 4  # 390×844 at 3×, CPU slowed 4×
```

The profiler starts its own dev server and plays the sector with autofire on. Per 5-second window it prints frames over 20 ms and 33 ms, the longest frame, draw calls, and the current effects step (0 is full effects). It runs headed, so frame times come from the real GPU. CPU throttling slows JavaScript but not the GPU, so it approximates a phone's CPU, not its graphics.

The dev server compiles modules on first use, so the first 5 seconds of a profile include hitches that a production build does not have.

### Interplanetary transfers

`bun run perf:transfer --level 3 --repeat 3` measures Continue through the next active combat session, including loading and the first rendered frames. The first run starts from sector clear. Repeats re-enter the same bay with warm assets. Use `--skip` to measure an early exit or `--mobile` for a 390 × 844 touch viewport. `--webkit` selects WebKit. Resource bytes include development requests, not just art.

On macOS add `--metal` for Chromium hardware rendering. Check `gpu` in `report.json` before comparing timings: the default can be SwiftShader, and a browser can withhold the renderer name. Keep `--capture` off when measuring pacing.

In the Foundation check (Chromium 160, Apple M4, sector 3, seed 1, `--mobile --repeat 3`), p95 was 18.2–18.5 ms on Metal and 18.3–18.4 ms on SwiftShader. The cold Metal handoff peaked at 55.3 ms at frame 389 (1.7 ms measured CPU, 66 uploads, no compiles). Warm Metal peaks were 28.3 and 19.1 ms. SwiftShader peaked at 31.7 ms cold, 18.9 and 18.7 ms warm. Both renderers peaked at 18 draws with no shader compiles. The cold stall coincides with uploads; these counters do not establish its cause. This is a separate transfer probe, not the matched traces below or a physical phone test.

Eight Mira Shoal return cycles (`perf:memory --world 2 --seed 1 --metal --cycles 8`) held at 27 textures, 359 DOM nodes and 186 listeners on return, versus 185 listeners on v42.3.3. Estimated GL allocation was stable at 64.12 MiB. Post-GC heap grew by 1,072,632 bytes versus 1,071,056 bytes on v42.3.3. Eight returns do not establish a long-session plateau.

`bun run perf:transfer --all --mobile --capture` saves five frames per route and checks which planets are visible. The screenshots perturb timing, so measure without `--capture` in a separate run. Use `--out` to keep reports separate. These checks cover launch, not the visual audit’s rover travel route.

## Foundation (v42.4.0, 21 December 2026)

Foundation separates surface visit phases, centralizes shortcut hints and the campaign manifest, and expands browser coverage. The main timing question was whether preparing sound effects interfered with early flight.

### Matched traces

A = v42.3.3, B = Foundation. Fresh processes in order A/B, B/A, A/B on AC power, Chromium 160.0.8195.19, `ANGLE (Apple, ANGLE Metal Renderer: Apple M4, Unspecified Version)`, Auto, 60 Hz target. All six report pairs passed `perf:compare`'s matching checks. Chrome timeline, V8 and user timing events were recorded on both builds with markers at reset and gaps over 33 ms. These are nearest-rank p99 POST_RENDER gaps in milliseconds, not presentation times. Each cell shows **A / B** even for pair 2.

| Route | Frames (intervals) per run | Pair 1 | Pair 2 | Pair 3 | Median B − A |
|---|---:|---:|---:|---:|---:|
| Sector 9 approach | 61 (60) | 29.9 / 20.3 | 32.1 / 19.3 | 30.5 / 22.6 | −9.6 |
| Lumen Gate crossing | 2,401 (2,400) | 19.0 / 19.0 | 19.0 / 19.1 | 19.1 / 19.0 | 0.0 |
| Mira Shoal crossing | 781 (780) | 18.8 / 18.8 | 19.0 / 19.1 | 19.1 / 18.8 | 0.0 |

The first two routes used `perf:transitions --metal` settings (1920 × 1080 at DPR 2, seed 1). The approach stayed at 2880 × 1620 backing; Lumen Gate started there and reached 3840 × 2160. Mira Shoal used `perf:exploration --metal` settings (1280 × 720, seed 18). The normal benchmark stops 15 frames after returning to the regional marker. The local trace runner instead continued rendering at rest until the fixed counts above, without truncating the crossing. Neither build had a gap over 33 ms or a shader compile during these samples. The short approach's p99 is its maximum. Treat the crossings as unchanged. Three pairs on one M4 cannot establish a speedup, phone performance or thermal stability.

An intermediate run had a 33.1 ms approach gap at frame 4. A sound warmup timer ran for 17.2 ms inside it. The game frame took 3.3 ms with 17 draws, one upload and no shader compilation. Warmup now checks a 2 ms budget between layers, not a hard deadline within a layer. The longest warmup callbacks in the three approach traces were 17.1/16.8/17.4 ms on A and 4.8/4.6/4.6 ms on B. An early cue completes the requested variant on demand. Every effect variant and wraparound produced identical mono samples at 44.1, 48 and 96 kHz. A recording context also matched 463,774 Web Audio operations over 14,336 steps of the authored stage and boss tracks. These are not listening tests.

### Distribution

Local Bun 1.3.14, per-file gzip as in `bun run bundle:check`. Both builds contain 698 files. Both JSON catalogues are byte-identical to the reference, including nested music. No cap, minifier or chunk grouping changed.

| Bytes | v42.3.3 | Foundation |
|---|---:|---:|
| Core JS raw | 544,933 | 544,189 |
| Core JS gzip | 201,595 | 201,502 |
| Campaign gzip | 49,365 | 49,365 |
| Destinations gzip | 46,721 | 46,721 |
| Core plus both catalogues gzip | 297,681 | 297,588 |
| Lazy surface JS raw / gzip | 172,787 / 76,404 | 172,703 / 76,466 |
| Atlas film raw / gzip | 5,532 / 2,977 | 5,532 / 2,982 |

The phase split accounts for the small surface increase: substituting the original coordinator, frame and menu modules into the otherwise identical build reduced surface gzip from 76,466 to 76,391 bytes. Also substituting the original asset selection raised it to 76,403. Restoring the original panel helper brought it to 76,404. The separate film retained its raw length; generated import aliases and hashed references changed.

The 197 KiB core gzip limit leaves only 226 bytes of headroom (133 before). This remains debt for v42.5. Investigate loading ending content only at campaign end, with offline and failed-download coverage, rather than adding prose to the boot catalogue. Core plus both catalogues is a packaging measure, not boot traffic.

The local Metal preview recorded 24 idle requests (2,029,757 encoded bytes), 76 through first flight (3,655,061 bytes) and 55 through a separate muted Atlas landing (4,171,646 bytes). The idle reference used 2,029,828 bytes. First flight selected `horizon-1.webp` instead of the reference’s `portrait-hd-1.webp`, so its total is not a matched comparison.

## Overdraw and specialization (v42.3.2, 20 December 2026)

On 3D terrain worlds, `relief` now tracks conservative per-256 px bucket height bounds (`terrainMesh.ts`) to crop transparent sky rows from the `World3D` composite blit and feed `light.coverGround(...)` so `SurfaceDay` skips pixels hidden behind opaque terrain. Dry 3D worlds and Cinderreach also pass a tight vertical `uBand` to `SurfaceFirmament`, while wet/reflective worlds keep the full dome. `SurfaceDay` shares the same three-program planet cap as `SurfaceFirmament`, `SurfaceRock` specializes by skimmer/overlay material from one shared source, `firmament.ts` skips sunbeam and star lookups when fully shaded/clouded, `relief` staggers Auto-mode 3D render-target resizes by one frame from backing-canvas promotions, and `Starfield` packs the distant `far` star dots into the unused bottom strip of the existing `256 × 64` star sprite atlas (drawn via a `Blitter` whose bob positions stay fixed across `scroll()`, replacing a full-screen `512 × 512` `TileSprite`; Phaser still submits those bobs per frame).

Apple M4 on AC, headless Chromium 160 ANGLE Metal at about 60 Hz, seed 18, 3840 × 2160 backing, Ultra. Five alternating isolated-process pairs against v42.3.1 (150 frames per fixed resident view; 240 frames for Sector 9 combat). Each cell is the median of five nearest-rank whole-frame GPU p95 times in ms.

| Route | GPU p95 before → after | Pair wins | Peak draws |
|---|---:|---:|---:|
| Lumen west | 10.92 → 10.91 | 3/5 | 48 → 48 |
| Lumen dissolve | 11.06 → 11.22 | 2/5 | 54 → 54 |
| Lumen east | 10.96 → 10.31 | 4/5 | 47 → 47 |
| Mira west | 8.72 → 8.31 | 5/5 | 11 → 11 |
| Mira dissolve | 10.34 → 10.54 | 3/5 | 11 → 11 |
| Mira east | 9.43 → 9.30 | 3/5 | 11 → 11 |
| Gearhaven west | 10.61 → 10.57 | 2/5 | 47 → 47 |
| Gearhaven dissolve | 10.35 → 10.63 | 2/5 | 50 → 50 |
| Gearhaven east | 10.94 → 9.67 | 5/5 | 52 → 52 |
| Sector 9 combat | 4.60 → 4.28 | 5/5 | 32 → 32 |

Repeatable 5/5 wins landed on Gearhaven east (+13.1% throughput, 10.63–11.08 vs 9.56–9.81 ms), Sector 9 combat (+7.5% throughput, 4.48–4.75 vs 4.28–4.43 ms, estimated GL −1.33 MiB; a separate 150-frame combat spot check measured 4.58 → 3.95 ms GPU p95, 32 → 30 peak draws, and 3.5 → 4.3 ms CPU p95), and Mira west (+4.9% over v42.3.1 and +20.8% cumulative over v42.3.0, 8.59–8.87 vs 8.08–8.40 ms, bringing the median under the 8.33 ms 120 Hz GPU budget while two of five candidate runs measured 8.35 and 8.40 ms), alongside a 4/5 win on Lumen east (+6.3%). All three dissolve medians were slightly slower (+1.4% to +2.7%, 2/5 to 3/5 pair wins).

Production spot checks on `dist` (1920 × 1080 at DPR 2): Ultra 900-interval drives measured 6.58 / 8.37 ms GPU p50/p95 on Mira Shoal (down from 9.43 ms in v42.3.1) and 9.18 / 10.82 ms on Lumen Gate (0 late frames, worst 18.8 ms). Auto Lumen (900 intervals, stepping 2880 × 1620 → 3360 × 1890 → 3840 × 2160) measured 7.56 / 10.17 ms GPU p50/p95 with worst browser interval 25.1 ms and 0 mid-play compiles. Visiting worlds 2, 1, 5, 12, 2, 1 in one production session stayed at three sky programs with 0 mid-play shader compiles and 0 GL errors. Four Ultra Lumen return cycles with `perf:memory` showed 0 endpoint growth in textures, buffers, framebuffers, decoded bytes, estimated GL storage (393.75 / 134.43 MiB landed/returned), DOM nodes or listeners.

Visual check: read back 110 paired Ultra WebGL surface frames against v42.3.1 (all 14 worlds × 5 poses at 1280 × 720, plus portrait 390 × 844 @ 2× and ultrawide 2560 × 1080 @ 2× on worlds 1, 2, 4, 6). Eight full worlds were bit-for-bit identical across all poses; 108 of 110 frames stayed within 1 LSB (0 channels > 1). One Cinderreach lava pose had 4 channels at 2–3 LSB from constant-folding in the sharp crack power curve, and one ultrawide Bastion Fall pose flipped 1 pixel on the `depth == 0` dune edge. The Ultra HD cinematic audit (32 frames) and Auto travel/cave/storm audit on worlds 1, 2, 4, 6 (130 frames) passed with 0 failures. Combat and transfer starfields were verified through `tests/e2e/renderBudget.spec.ts` and `tests/e2e/production.spec.ts` (not pixel readback).

## Polar skies (v42.3.1, 20 December 2026)

The sky shader accounts for much of the GPU time on Mira Shoal. Phaser caches programs by source, so only Mira and Lumen Gate get a fixed planet ID. The other twelve worlds share one program. A region crossing never changes programs. Full daylight skips stars and full night skips sunlight scattering. Neither changes twilight.

On Mira and the nursery, only the screen and refracted foreground sample the dome. The vertical offset is bounded by `(0.004 + 0.004 + 0.006 / 2) × 1.7` in screen heights, scaled by a view height below one. A 0.025 margin also covers linear filtering at the smallest dome height (512; no render-target mipmaps). The shader skips lighting outside that band without moving texel centres. Ilyra's folded mirror, terrain reflections and other worlds still get the full dome.

```bash
bun run perf:benchmark --scope exploration,resident --large --metal --quality ultra --world 2 --frames 150 --out output/velocity/mira
```

`resident` is opt-in, not part of `all`. It needs 1920 × 1080 at DPR 2, Ultra and GPU timers. It fixes the clock at 12:30 and animation at 8 seconds, waits for both 4096-wide paintings and measures three different views, not three blend weights on one image. It rejects changes in backing size or pressure, uploads, shader compiles and missing timers. The report includes the pose, quality changes, discarded disjoint queries and GPU costs with the originating zero-based frame and upload count. One asynchronous query can be outstanding. Resident attempts every frame; live routes keep the one-in-eight stride. `exploration` includes actual streaming and reversal and ends by location, not `--frames`.

Apple M4 on AC, headless Chromium 160 ANGLE Metal at about 60 Hz, seed 18, 3840 × 2160 backing. Five alternating pairs against v42.3.0 with the same development harness, fresh browser per variant. Each cell is the median of five nearest-rank whole-frame GPU times in ms. Each fixed run had 150 intervals and 150 GPU samples; the live run had 682–685 intervals and 85 samples. No disjoints, pressure changes or mid-play compiles.

| Route | GPU p50 before → after | GPU p95 before → after |
|---|---:|---:|
| Mira west | 8.84 → 6.75 | 10.04 → 8.67 |
| Mira dissolve | 9.39 → 9.02 | 10.34 → 10.37 |
| Mira east | 9.22 → 7.71 | 10.38 → 9.47 |
| Lumen west | 9.89 → 9.29 | 10.57 → 10.57 |
| Lumen dissolve | 10.76 → 9.65 | 11.27 → 10.60 |
| Lumen east | 9.25 → 9.17 | 10.25 → 10.15 |
| Mira live crossing and reversal | 9.25 → 8.53 | 10.70 → 10.01 |

Mira west and east, Lumen dissolve and Mira live improved at p95 in every pair. Live p95 ranges were 10.56–10.76 vs 9.78–10.43 ms. The other views were within run variation. The live ratio is about 1.07×, not the 1.70× stretch goal or a displayed FPS gain. No resolution, art, physics or effects setting changed.

Live median post-render p50/p95/p99 stayed at 16.7/17.6/18.0 ms and CPU p95 at 1.6 ms. Two vs one gaps exceeded 20 ms, never consecutively. Around the worst upload frame: 16.6/28.1/10.5 vs 17.2/20.6/14.2 ms. Peak draws stayed at 13 and estimated GL storage at 299.95 MiB (not physical VRAM). No fixed view exceeded 18.6 ms. These measurements do not establish phone, thermal or combat improvements.

Production spot check: skip landing on the first coast, settle for 60 frames, hold D and Space for 1,500 browser frame intervals on Ultra. Mira GPU p95 was 10.45 → 9.43 ms and Lumen 11.04 → 10.69 ms. Browser p99 was 18.0 → 17.9 and 18.3 → 18.1 ms respectively. Worst gaps were mixed: 23.9 → 26.1 and 20.9 → 20.7 ms. Each drive had one gap above 20 ms. On a 900-interval Auto drive, both builds stepped from 2880 × 1620 through 3360 × 1890 to 3840 × 2160 with two late frames (worst 25.3 → 26.5 ms). No claim of eliminating stalls.

Visiting worlds 2, 1, 5, 12, 2, 1 in one production session created three sky programs instead of one, all during load, none during the drives or on return. Fly-to-Recall times including the skip were 2.42–2.50 s vs 2.42–2.47 s originally. Eight Ultra Lumen visits with `perf:memory` showed no endpoint growth in textures, buffers, framebuffers, decoded bytes or estimated GL storage. Post-GC heap grew 1.27 MiB. Driver program memory isn't included.

Visual check: read back 115 paired Ultra WebGL frames separately from timing, matching pose and both HD plates. Five views per world covered dawn, midday, dusk, midnight and the wrap. Additional captures included portrait touch emulation, ultrawide and 4K. Differences were sparse, consistent with shader rounding: at most one 8-bit step, at most 121 changed channels in any image. The HD cinematic audit and Auto travel, cave and storm audits also passed (32 and 103 frames). No comparison tolerance changed.

## Aurora verification (v42.2.0, 20 December 2026)

Production build, Apple M4, Chromium 160 ANGLE Metal, 60 Hz. In a fresh profile with the first wonder recorded, skip the Atlas landing on the first coast, allow 60 frames to settle, then hold D and Space for 1,500 browser frame intervals. The viewport was 1920 × 1080 at DPR 2. Ultra stayed at 3840 × 2160. Auto started at 2880 × 1620 and stepped up twice to native 4K. Count the resizes in the measurement.

| Route | p99 (ms) | Worst (ms) | Above 33 ms |
|---|---:|---:|---:|
| Velocity Mira, Ultra | 17.7 | 21.1 | 0 |
| Aurora Mira, Ultra | 17.7 | 19.0 | 0 |
| Aurora Lumen, Ultra | 17.9 | 19.2 | 0 |
| Velocity Mira, Auto | 18.1 | 39.0 | 1 |
| Aurora Mira, Auto before worker | 17.9 | 38.2 | 1 |
| Aurora Mira, Auto with worker, three runs | 18.0–18.2 | 24.2–28.2 | 0 |
| Aurora Lumen, Auto with worker | 18.1 | 25.3 | 0 |

Mira’s Auto hitch lined up with completion of the 4096 → 3072 bitmap resize. Medium filtering still reached 34.7–38.6 ms. `resizePlate.worker.ts` keeps high-quality filtering and transfers the flipped bitmap back to the existing strip uploader. No worker for standard images, portraits or unscaled Ultra plates. Abort terminates the job. A blocked or stalled worker falls back to local decode, which can still hitch. Chromium and WebKit both transferred six 256-row strips. The largest interval within 400 ms of the new HD allocation was 18.3 ms across the four Auto runs. The 25 ms preference was missed elsewhere, including density changes. No gameplay shader compiles or GL errors on these drives.

`bun run perf:exploration --large --metal --world 2 --quality ultra --frames 600` (development harness, 683 post-render intervals) measured 17.7 → 17.8 ms p99 and 10.41 → 10.63 ms GPU p95 against Velocity. Peak draws stayed at 13; estimated GL allocation stayed at 299.95 MiB, not a physical VRAM measurement. Eight return cycles each on Gearhaven (Ultra, large) and Lumen (Auto, standard) showed no endpoint growth in textures, buffers, framebuffers or decoded bytes. Heap growth was 1.36 and 1.25 MiB respectively. Touch emulation is not a physical phone or thermal test.

Both `perf:startup` browsers passed the delivery gates. Chromium used 24 requests and 1.93 MiB at idle, 3.35 MiB through first play and 2.04 MiB extra for a muted standard Lumen landing. The four new crossing sheets total 99,666 bytes and load only on their routes. Rebaking sand and cloud relief reduced the overall build to 78.78 MiB, including 38.14 MiB HD. Surface JS is 167.07 KiB raw / 73.70 KiB gzip. Application JS excluding Phaser is 272.20 KiB gzip, still above the preferred 265 KiB. No budget or image-difference threshold changed.

## Velocity verification (v42.1.0, 20 December 2026)

Use fresh Playwright contexts, run one benchmark at a time and keep the power source, display, browser, quality, viewport, seed and route fixed. These commands write JSON under `output/velocity/`. `--metal` is for macOS. Omit it on other platforms and check the reported renderer before interpreting timing.

```sh
bun run build
bun run bundle:check
bun run perf:startup --metal --check
bun run perf:startup --webkit --check --out output/velocity/webkit
bun run perf:transitions --metal
bun run perf:combat --metal --level 5 --frames 1200
bun run perf:exploration --metal --world 2
bun run perf:mobile --metal
bun run perf:memory --metal --large --quality ultra --world 1 --cycles 8
bun run perf:benchmark --metal --label reference --out output/velocity/reference
# After a change, repeat with --label candidate --out output/velocity/candidate.
bun run perf:report output/velocity/reference/report.json
bun run perf:compare output/velocity/reference/report.json output/velocity/candidate/report.json
```

`perf:startup` serves `dist` (or `--dist PATH`) through Vite preview. It measures the first contentful paint, New Run visibility, two seconds of idle warmup, play after skipping the intro, and reload. The second route measures a muted Atlas landing separately. Resource Timing reports encoded and decoded body bytes, not texture memory. `transferSize` includes protocol overhead and reflects browser caching. The local server does not measure production CDN compression. Only Vite's hashed output gets immutable caching; art and music keep revalidating URLs.

At 1280 × 720, Auto on an M4, Chromium went from 67 requests and 4.83 MiB to 21 and 1.83 MiB at New Run visibility. After two seconds idle, the deck went from 70 requests and 4.94 MiB to 24 and 1.93 MiB. The first playable flight varied with the randomly selected approach (3.35–3.49 MiB cumulative). A standard Lumen Gate landing added 2.04 MiB. Gates: 40 deck requests, 3.25 MiB deck, 4.65 MiB cumulative flight (4.50 before v43.6.0; the largest route, with a horizon and the opening film's code, is 4.59) and 2.50 MiB extra for that landing. WebKit also passed both routes. A separate test checks additional standard sector art against 1.50 MiB per route.

The full build is 79.47 MiB, including 38.69 MiB of optional HD assets. The largest destination-specific HD set (all coasts, portrait, terrain and any cave, excluding common vehicle sheets) was 3.63 MiB. Limits are 80 MiB installed, 50 MiB HD, 4 MiB per destination and 1.5 MiB per HD file. Application JS excluding Phaser was 271.94 KiB gzip, above the 265 KiB goal. Estimated Brotli at quality 6 was 258.95 KiB. These estimates are not interchangeable. No speculative chunk splitting or property renaming.

### Rendering

The remaining commands run the development harness, not the production bundle. `perf:transitions` includes the first refresh window of Sector 9 and a boosted region crossing and reversal on Lumen Gate. `--large` selects 1920 × 1080 at DPR 2. The default benchmark runs cold approach, combat, a drive across two regions in both directions, emulated touch and repeated landing/departure cycles. `--hz` sets the reference cadence, not the display refresh. Percentiles use nearest rank. Gaps are between Phaser post-render events, not presentation timestamps. GPU timer samples are asynchronous and can be unavailable. A missing sample is not zero.

On Apple M4, Chromium 160 ANGLE Metal at 60 Hz, three cold Sector 9 visits (seed 1, 2880 × 1620 initial backing) spent 60.3–62.9 ms uploading the 2048 portrait before and 4.6–7.5 ms after. First-second maxima were 65.4/85.9/71.0 ms before and 23.4/25.1/23.7 ms after. An additional development run reached 30.8 ms before the upload.

Production Lumen Gate, hold D and Space from Waterfall Coast after skipping landing, 1500 browser frame intervals per route, 1920 × 1080 at DPR 2:

| Route | Final backing | p99 | Worst | Above 33 ms |
|---|---|---:|---:|---:|
| Auto | 3840 × 2160 | 17.8 ms | 32.4 ms | 0 |
| Ultra | 3840 × 2160 | 17.6 ms | 19.1 ms | 0 |
| Auto, optional coast requests fail | 3840 × 2160 | 17.7 ms | 25.1 ms | 0 |

Auto's worst interval coincided with a density increase. The incoming art now uses 256-row strips, one per frame. The regional maximum was 27.4 ms on Auto, down from 39.6 ms, but above the preferred 25 ms. A separate development reversal reached 38.3 ms during the first landing upgrade. No hardware FPS gates run on software WebGL. A 210-frame Ultra comparison against Spectra covered every coast at dawn, day, dusk, night and in a storm. The largest changed-pixel fraction was 4.12% (5% limit, channel delta over 32).

Resource estimates count live Phaser textures with mip levels, framebuffer attachments and buffer capacities. Decoded restoration sources are reported separately because storage can overlap. They exclude driver overhead, browser compositing, temporary decodes and audio. On three Mira Shoal visits, returned GL estimates stayed at 65.45 MiB with no increase in handles, DOM nodes or listeners. Post-GC JS heap grew by 0.63 MiB. Native 4K Auto used about 300 MiB while crossing Lumen Gate, above the provisional 256 MiB pressure mark. Do not treat these estimates as device capacity or use them to disable 4K on a healthy renderer.

Terrain now reuses the optional normal map's uploaded texture. Tracking image identity on a 4K landing confirmed that the same 2048 × 1024 image went from two uploads to one. Across eight 4K Ultra Lumen Gate visits, estimated GL allocations fell from 395.08 to 135.76 MiB on each departure. Comparing first and last returns, texture, buffer, framebuffer, decoded source, DOM node and listener counts stayed flat. JS heap rose by 1.31 MiB after collection.

The ambient master remains one looped Web Audio buffer to preserve the exact playhead and fades. Downloads wait for activation and nonzero music volume. Retain the proven WebP path: no Basis encoder was available here, and adding a transcoder plus a second texture set would need its own visual, memory and download comparison. Emulated phone runs are not physical mobile, battery, thermal or high-refresh validation.

## Spectra verification (v42.0.0, 20 December 2026)

Chromium with ANGLE Metal on an Apple M4, fresh contexts, production assets, 60 Hz. The Lumen Gate drive held D and Space after skipping descent. Each row measures 909 frame gaps using nearest-rank percentiles. The baseline was `2fd1d557`.

| Viewport at 2× | Quality | Initial → final width | p95 | p99 | Longest |
|---|---|---:|---:|---:|---:|
| 1440 × 900 | Previous Auto | 2160 → 2520 | 17.5 ms | 17.7 ms | 22.2 ms |
| 1440 × 900 | Auto | 2520 → 2880 | 17.5 ms | 17.7 ms | 39.8 ms |
| 1920 × 1080 | Previous Auto | 1920 → 2880 | 17.5 ms | 17.7 ms | 21.6 ms |
| 1920 × 1080 | Auto | 2880 → 3840 | 17.5 ms | 17.8 ms | 32.5 ms |
| 1920 × 1080 | Ultra | 3840 → 3840 | 17.5 ms | 17.7 ms | 27.4 ms |

The 39.8 ms interval coincided with the incoming regional texture upload. The two shader compilations in the instrumented entry happened before the first sampled frame. Steady 1280 × 720 visits on Lumen Gate, Mira Shoal, Cinderreach and Gearhaven peaked at 21, 15, 17 and 18 draws respectively with no new shader compilations during driving. Real phones, weaker GPUs and thermal throttling need separate measurements.

The distribution includes about 45.6 MiB of optional HD assets. Base files fell from 29,151 KiB to 29,050 KiB. Archiving the old basalt tile offset the larger Hangar portraits, scripts and styles. Standard travel grew from 6,584 KiB to 9,362 KiB for the planetary materials. Base includes on-demand assets and differs from a cold boot transfer. Standard travel retains its 300 KiB per-file limit. HD art has a 50 MiB total and 1.5 MiB per file.

## Fluid Flight verification (v12.1.0, 2026-12-14)

Headless Chrome on Apple M4 with ANGLE Metal used a 2560 × 1080 backbuffer. A one-second keyboard replay counted positions during the camera draw and checked the simulation coordinates again after rendering. At 100, 120 and 144 simulated frames, the ship, fighter and projectile each changed position 99, 118 and 142 times respectively. Previously each changed position 59 times. All runs retained 60 physics steps and the same final positions at each tested rate.

A separate replay requested 360 frames per encounter at 120 Hz with full Auto effects. Each timed step included a one-pixel WebGL readback to wait for submitted work. The 95th-percentile costs were 5.1 ms for the split rescue, 5.6 ms for the defector, 5.5 ms for the fleet and 5.2 ms for the Architect. Six of 1,440 steps exceeded 8.33 ms. These are short, simulated workload measurements. They exclude screen presentation, and a 100 Hz display can only show 100 distinct frames per second.

A sector 14 transition trace caught a stage cue and a boss cue starting in one frame. Starting only the boss cue and preparing a fresh mix during browser idle time reduced the longest arrival gap in the repeat run from 44.4 ms to 21.4 ms. A crossing transition still reached 31.5 ms. The earlier isolated 124.6 ms uncapped gap did not recur in this trace, so its cause remains unconfirmed.

## Transition warm-up and callout pooling (v13.1.0, 2026-12-14, Apple M4, Chrome)

Pre-warming shared procedural textures (`effects-particles`, player bullet, and power-up sheets) in `PreloadScene`, pre-registering upcoming lazy scenes (`Prologue`/`Game` while idle on the production `Menu`, `Game` during `Prologue`, and the crossing destination during `Passage`), and pooling `createShipLabel` `Text` overlays inside `OverlayPool` reduced `Menu → Prologue → Game` transition stutter on a 4× CPU-throttled 390×844 (3× DPR) production build from 5–7 frames over 20 ms (`[116.7, 83.3, 50, 50, 50]` ms on v13.0.1) to 2 frames (`[133.4, 33.3]` ms, eliminating the 83 ms and triple-50 ms chunk-evaluation stalls while leaving only the first-frame WebP horizon/weather texture GPU upload) without materially growing the initial `index` chunk (`28.38 kB` gzip). In steady play, Sector 5 peaked at 32 draw calls and Sector 9 peaked at 29 draw calls with zero mid-play shader compiles, allowing `tests/e2e/renderBudget.spec.ts` to tighten its draw-call guardrail from 55 to 38. Physical mid-range mobile GPU testing remains recommended before further shader or overdraw tuning.

## Adaptive Retina rendering (v15.1.0)

Headless Chrome on Apple M4 with ANGLE Metal ran the sector 9 boss at seed 18 for 10.5 seconds per layout and setting after 1.4 seconds of warmup. The phone viewport (390 × 844 at 3×) started Auto at 780 × 1688 and reached 1170 × 2532. The tablet viewport (1194 × 834 at 2×) drew 2090 × 1460 on Auto and 2388 × 1668 on Ultra. The 1× desktop kept its original dimensions.

Each sample delivered 630–631 frames with at most 24 draws per frame, no shader compiles and no gaps over 33 ms. These are desktop GPU measurements with emulated viewports. Test sustained frame pacing and thermal behaviour on physical phones and tablets separately.

Both crops show the same 96 × 80 area from a single stopped frame in Chrome, with three visible lights and identical camera and ship positions. The 1× sample is enlarged to the same display size.

| 1× rendering | 3× rendering |
| --- | --- |
| ![Vanguard and rings at 1×](screenshots/flight-1x.webp) | ![Vanguard and rings at 3×](screenshots/flight-3x.webp) |

## Saved flights (v15.2.0)

Opening Pause previously issued three storage probe writes. A production run with four sample saves recorded zero probe writes on opening the redesigned panel. Single-slot reads now check the selected key first. Listing slots shares one legacy read if needed. The planet thumbnails reuse the chart sprite sheet. Application JavaScript grew from 174.93 to 175.32 KiB gzipped, excluding Phaser. The complete distribution is 29,882.21 KiB, leaving 117.79 KiB under the 30,000 KiB limit.

An earlier 30-second sample had one 97.9 ms frame gap. Two fresh 30-second sector 9 boss runs used seed 18, a 390 × 844 viewport at 3×, Auto and a 1.4-second warmup on Chrome with Apple M4 Metal. Both delivered 1,800 frames and peaked at 29 draws with zero shader compiles or storage writes during the sample. The 95th percentile from pre-step to post-render was 2.5 ms in both runs. The longest frame gaps were 27.3 and 26.6 ms. Both runs stepped up from 2× to 3×. The earlier gap did not recur, so its cause remains undetermined. These timings exclude physical mobile hardware and sustained thermal load.

## Living Worlds (v17.0.0)

The command deck loads no surface or regional art, expedition code or cinematic effects. Core application JS keeps its 520 KiB raw and 185 KiB gzip limits. The lazy Surface scene has 60 KiB raw and 26 KiB gzip budgets within 1,970 KiB total JS including Phaser. The base distribution keeps its 30,000 KiB limit. A separate 6,400 KiB allowance covers all 28 regional paintings and five sound effects, capped at 300 KiB per asset.

World3D draws the near terrain and casts shadows on Auto and Ultra. The renderer follows canvas density within a 3.2 megapixel budget and scales back under pressure. Reflective skimming routes, Performance mode and visits starting at maximum pressure use the same height profile in a shader.

Five boosted 8.5-second traverses in Chrome on Apple M4 with Metal each delivered 511 frames at about 60 fps. No shaders compiled during the samples. Three frames exceeded 20 ms, none exceeded 33 ms. The mobile measurements use emulated viewports and do not establish thermal performance on physical devices.

| Region | CSS viewport | Peak draws |
| --- | --- | ---: |
| Singing caves | 390 × 844 | 30 |
| Waterfall city | 1194 × 834 | 30 |
| Crater rim | 1280 × 720 | 31 |
| Migration route | 3440 × 1440 | 30 |
| Cyclone eye | 390 × 844 | 18 |


## Living Horizons (v19.0.0)

The optional surface scene has 76 KiB raw and 33 KiB gzip limits. Total JavaScript is capped at 1,986 KiB. Core application, art and overall distribution budgets are unchanged. Trail descriptions travel with the destinations catalogue. Wildlife textures are drawn once per landing and released on exit.

A 3440 × 1440 Chromium run on Apple M4 completed a full boosted Lumen Gate circuit, boarded and reopened all three landings. Across 5,601 frames, the 95th percentile frame interval was 17.6 ms and two intervals exceeded 25 ms. Two paintings were resident at sampling time and the terrain used at most four lights. These are desktop measurements.

## Explorer’s Journal (v20.0–20.1)

The optional Surface scene has a 98 KiB raw and 42 KiB gzip limit within 2,008 KiB of JavaScript. Core JS retains its 520 KiB raw and 185 KiB gzip limits. Regional paintings, flight effects, optional Oriole art and Journal voice lines share the existing 6,400 KiB travel allowance.

On the surface the native Journal pauses Phaser while it is open. In a desktop Chrome test at 1280 × 720, a steady 800 ms reading interval submitted zero WebGL draws. Rendering resumed after a resize and Escape. The map redraws on selection and resize. Mineral sweeps reuse local lights and precomputed vein coordinates.

## Living skies (v21.0)

The sky, weather, shoreline and moving ridges share the existing landscape pass. A single shared 512 × 312 texture adds 141 KiB to the first surface visit and about 624 KiB of RGBA pixels before any mipmaps. Performance mode skips the second cloud sample and mirrored painting lookup. No release budget changed.

In desktop Chrome with Metal, a 390 × 844 viewport at 2× density and Auto quality, 120-frame night samples on Korra Vale, Lumen Gate and Cinderreach measured 17.4–17.7 ms p95 frame intervals parked and boosting. The same v20.2 samples measured 17.5–17.7 ms. Draw counts stayed at 10–11 per frame parked and 11–12.25 on average boosting. These short desktop runs do not establish sustained phone or tablet performance.

## Living planets (v22.0)

Each landing creates a 1536 × 1440 material texture for the three regions and renders the view at 1440 × 720. Performance mode uses 960 × 900 and 864 × 432 respectively. A shared generated noise texture replaces the per-region flow and skyline downloads. The original postcard art loads only when downloaded. The optional surface JS limits are 120 KiB raw and 50 KiB gzip, with 2,026 KiB total JS and 900 KiB of travel assets. Core JS limits are unchanged.

In desktop Chrome with Metal, a 390 × 844 viewport at 2× and Auto quality, 120-frame samples parked and boosting at night on Korra Vale, Lumen Gate and Cinderreach measured 17.4–17.7 ms p95 with 11–16 draws per frame on average. After a repeat visit to Korra Vale, WebGL textures, buffers and framebuffers returned to the previous Atlas counts. These figures do not predict thermal behaviour on a physical phone.

## Painted worlds (v23.0)

The full distribution adds about 5.3 MiB of optional art and motion data over v22. The travel allowance is 6,300 KiB, with the same 300 KiB per travel file, 30,000 KiB base and unchanged JavaScript budgets. The landing shader targets 1776 × 888 or 1024 × 512 in Performance mode. One painting loads at landing. A crossing keeps two paintings bound, with a third briefly resident during a swap. The command deck and space combat do not load these paintings.

Desktop Chrome with Metal, a 390 × 844 viewport at 2× density and Auto quality measured 17.5–17.8 ms p95 frame intervals in 120-frame night samples parked and boosting on Korra Vale, Lumen Gate and Cinderreach. After visiting all three and repeating Korra Vale, Atlas WebGL texture, buffer and framebuffer counts were unchanged from the previous return. These short desktop measurements do not measure phone thermals.

## Living waters (v23.1)

The existing sky and ground passes share regional swell. No new render targets or texture requests are needed. In 120-frame night samples parked and boosting on Lumen Gate, Aurelia and Mira Shoal, desktop Chrome with Metal at 390 × 844, 2× and Auto measured 17.6–17.9 ms p95 frame intervals against 17.5–18.2 ms on v23.0. Draw counts matched in each sample, as did WebGL texture, buffer and framebuffer counts on return to the Atlas. These are short emulated viewport measurements.

## Expedition rendering (v23.2)

Desktop Chrome on Apple M4 with Metal, Auto quality and a 390 × 844 viewport at 2× drew 18 calls per frame behind Pause on Lumen Gate and 14 on Ilyra before this change. Both now measured zero over 60 animation frames after settling. Resizing redraws the background once. The camera, framing and instruments can still render previews.

Parked and boosting at night on the same worlds, 120-frame samples measured 17.7–18.0 ms p95 frame intervals. A 20-second sector 9 replay at 1280 × 720 with weather and seed 1 recorded 1,201 frames, 23 peak draw calls, no in-play shader compiles and no frames over 33 ms. These measurements do not establish battery savings on a physical phone.

## High refresh and vehicle shadows (v24.1)

The browser sets the render cadence. Phaser uses two delta samples and no explicit frame cap. Arcade combat keeps 60 physics steps per second and interpolates sprite travel between steps. Wingman follow damping uses elapsed time. The parked terrain redraws at most about 15 times a second after 2.5 seconds of stability while sky and wildlife continue to animate. A moving platform, camera change or lighting change invalidates the cached pose.

Run `bun run perf:profile --level 9 --seconds 20 --chrome --hz 120` to compare real frame delivery with a target. The rate sets the comparison budget only. Each five-second window reports mean, p95 and p99 gaps, the larger of cadence shortfall and individual stalls, frame submission time, texture uploads and JavaScript heap size. GPU samples use asynchronous WebGL2 timer queries when available. Heap size is a snapshot, not an allocation rate. The profiler runs locally through the development harness.

On an Apple M4 with headed Chrome at 1280 × 720, sector 9, seed 1 and weather enabled, the 20-second run delivered 2,001 frames, about 100 fps. Five-second p95 gaps ranged from 11.3 to 11.7 ms. The peak was 23 draws, with no gaps above 33 ms and no shader compilation during the sample. GPU timer queries were unavailable.

A separate synthetic replay used 120 Hz steps in sectors 4, 9, 13 and 14. After 60 warm-up steps per sector, all 1,440 measured steps including a one-pixel WebGL readback fit 8.33 ms on this machine. These short opening samples exclude display presentation. Test sustained 120 Hz delivery on physical high-refresh devices before claiming it.

On the same desktop GPU, 480-frame boosted trail samples with shadows measured 17.6–17.9 ms p95 at 3440 × 1440 on Gearhaven and Nacre, and 17.7–17.8 ms at 390 × 844 (2×) on Lumen Gate and Gearhaven. Regional paintings decode asynchronously and bind on a live frame. Uploads can still hitch. One initial Gearhaven transition reached 33.2 ms. No new particle program was created during the drives. Pause and Journal submitted zero draws after settling.

Wildlife has a separate 700 KiB distribution allowance, at most 70 KiB per world. The 14 sheets total 652.17 KiB. Only the relevant sheet is requested for a visit. The base, travel and JavaScript limits are unchanged.

## Echoes of the Worlds (v25)

Terrain lookup uses 32 bands. Each includes the full blending skirt of any foundation crossing its boundary, in the original evaluation order. Comparing 1,400,014 samples on the 14 planets, including wrapped coordinates, produced identical heights. Four local Bun runs on Apple M4 took 42–47 ms per batch, down from 95–102 ms. This measures the sampler in isolation.

In headless Chrome with Metal at 1280 × 720, a 940-frame boosted drive from Lumen Gate measured 17.8 ms p95, compared with 17.7 ms before. The new drive included the crew encounter. One regional upload coincided with a 32.8 ms gap. Neither run compiled a program during the drive. Pause and Journal settled at zero WebGL draws. This sample does not establish sustained phone or 120 Hz performance.

The 14 replies are loaded on demand, with a 48 KiB per-file limit and 512 KiB total. They use 491.95 KiB together. The distribution ceiling is 37,512 KiB. Core, travel, wildlife and JavaScript budgets are unchanged. The optional surface code remains under 120 KiB raw and 50 KiB gzip.

## Planetary Atlas (v25.1)

The opaque Atlas suspends Phaser after the first frame and wakes it before returning to the menu or launching a trip. A resize allows a fresh frame. In Chrome on Apple M4, WebGL clear counts stayed flat across two 600 ms idle samples before and after a resize. Opening and closing the map reuses the Journal’s canvas until the dialog closes. Only a change to the backing dimensions resizes the bitmap.

The lazy destinations catalogue includes the two landscape shader passes, saving two requests on landing. Build-time packing strips shader comments and indentation. The images, normal maps, audio encodings and render resolution are unchanged. Shared chunks use content hashes while scenes and Phaser retain named chunks for budget checks. The JavaScript and asset limits are unchanged.

## The Living Frontier (v26)

On Apple M4 with Chrome and Metal at 1280 × 720, a paired sector 9 run (seed 1, weather on, 120 Hz target) delivered about 100 fps on both versions. Five-second p95 frame gaps were 11.8–12.2 ms before and 12.0–12.2 ms after. CPU p95 was 2.3–2.5 ms before and 2.2–2.5 ms after. Neither run compiled a shader or exceeded 20 ms. One earlier v26 run had a single 23.5 ms gap. GPU timings were unavailable. These samples establish comparable pacing on this machine. Sustained 120 Hz and mobile thermal performance remain unverified.

Across 480 boosted frames each on Lumen Gate, Ilyra and Hive Lathe, p95 gaps in headless Chrome were 17.7, 17.6 and 17.7 ms. The previous release measured 17.8, 17.6 and 17.6 ms. Pause and Journal settled at zero draws on every visit. Returning to the Atlas left 12 buffers and two framebuffers each time.

The 28 additional recordings use 921.73 KiB of a dedicated 960 KiB allowance, with a 48 KiB per-file limit. The distribution cap is 38,496 KiB, including 30,024 KiB for the base game. Total JS is capped at 2,040 KiB. The optional surface chunk uses 123.83 KiB raw and 51.38 KiB gzip against 126 and 52 KiB limits. The core JS limits remain 520 and 185 KiB.

## Worlds in Motion (v27.1)

A landing fetches a single 512 × 320 side profile (12.5–19.7 KiB) in place of the 65.9 KiB sheet of all nine hulls. The optional surface scene uses a 138 KiB raw and 58 KiB gzip allowance, and total JavaScript has a 2,052 KiB limit. Core, travel and overall distribution limits are unchanged.

On Apple M4 with Chromium at 1280 × 720, a 480-frame boosted run per world measured p95 frame gaps of 17.6 ms on Mira Shoal, 17.7 ms on Lumen Gate and 17.8 ms on Vesper Nine. The corresponding v27.0 samples were 17.7, 17.9 and 17.6 ms. No boosted sample compiled a new program or exceeded 33 ms. Pause and Journal drew zero frames during the measured idle intervals. This is a desktop comparison at 60 Hz. High-refresh and physical mobile performance need separate measurements.

## Weight & Motion (v27.2)

The shared 768 × 768 landing gear atlas costs 44.6 KiB in the optional travel budget and about 2.25 MiB decoded as RGBA8 before mipmaps. Only ground visits request it. One selected profile adds 10–16 KiB compressed and 0.625 MiB decoded. The shipyard exports the rear views at WebP quality 87 from the source renders. Hull fittings and instrument clues use the lazy destinations catalogue. All release limits stay unchanged. The optional surface code has very little raw headroom left.

In local Chrome on Apple M4 at 1280 × 720, the final 480-frame boosted runs measured p95 frame gaps of 17.8 ms on Mira Shoal, 17.9 ms on Lumen Gate and 17.9 ms on Vesper Nine. None of the three runs compiled a shader during boost or exceeded 33 ms. The same samples drew no frames with Pause or the Journal open. An earlier Mira Shoal run had a single 375 ms gap without a program creation or image upload. Two immediate repeats and the final run did not reproduce it. Its cause is unknown.

Keep the terrain renderer's spatial batching for meshes with shared geometry. It lets the camera cull individual groups as the road wraps. Keep the two landscape passes shared across hulls. Profile the same seed and viewport before changing those batches or reducing shader detail.

## Clear for Landing (v27.3)

The Atlas and its shared code total 57.87 KiB of raw JavaScript, down from a single 137.96 KiB surface download in v27.2. Opening the Atlas still needs the destination catalogue. Selecting a region and starting the descent adds 77.02 KiB of driving code. An Atlas film instead requests its own 5.48 KiB entry. The scene requests the chosen code in parallel with its textures.

The 138 KiB raw and 58 KiB gzip limits cover the whole playable path, including the Atlas and shared modules. Films have a separate 6 KiB raw and 3 KiB gzip limit. All entries count towards the unchanged 2,052 KiB total JavaScript limit. The full distribution grew from 38,231.27 to 38,242.51 KiB. Most of the extra bytes are authored tables in the two JSON catalogues.

Local Chrome on Apple M4 with Metal, 1280 × 720, 480 boosted frames per planet, with the same inputs on both builds:

| Planet | v27.2 p95 frame gap | v27.3 p95 frame gap |
|---|---:|---:|
| Mira Shoal | 17.7 ms | 16.8 ms |
| Lumen Gate | 17.6 ms | 17.5 ms |
| Vesper Nine | 17.5 ms | 17.6 ms |

The v27.2 Mira Shoal sample included one 105 ms stall without a shader compile or upload. No v27.3 boosted sample exceeded 33 ms or compiled a shader. Pause and Journal settled at zero draws on both builds. These short desktop samples show comparable pacing. They cannot establish sustained high-refresh performance or thermal behaviour on phones.

## The Sound of Worlds (v28.0.0)

The environment clips total 1,251.31 KiB on disk. They have a separate 1,280 KiB allowance with an 80 KiB limit per clip. Opening the Atlas requests none. A landing requests the current world (75 KiB), thunder (54 KiB) and rain (75 KiB) on wet worlds only. The hangar loop belongs to refit. The visit releases its sources on exit. The mixer updates at most once per 80 ms while driving.

Total JavaScript grew from 2,051.61 to 2,056.17 KiB. The total limit is 2,058 KiB and the surface gzip limit is 60 KiB. The core, raw surface, film and travel caps are unchanged. The production build measured 137.75 KiB raw and 59.08 KiB gzip for the playable surface path.

On Apple M4 with Chrome and Metal at 1280 × 720, the p95 frame gap was 17.7 ms on each of Mira Shoal, Lumen Gate and Vesper Nine over 480 boosted frames per planet. No boosted frame exceeded 22 ms or compiled a shader. Pause and Journal settled at zero draws. These are short desktop samples with no physical phone or 120 Hz measurements.

## Elite Flight (v29.0.0)

The release build uses 2,062.37 KiB of JavaScript including Phaser and 185.47 KiB of compressed core code. The new limits are 2,065 KiB total and 187 KiB compressed core, up from 2,058 and 185. The raw core, surface, film and asset limits are unchanged. The campaign catalogue carries the refit options and signature timings. Interceptor drones check nearby shots at most ten times per second per mount and wait three seconds after a catch.

Two automated Elite fights ran in Chromium with Metal at 1280 × 720 on Auto. Worldbreaker (4,730 frames) and the Architect (3,783 frames) both measured 18.4 ms at the 95th percentile between frames and 1.9 ms at the 95th percentile for CPU work. Neither compiled shaders during the sample. GPU timer data was unavailable. These desktop runs do not establish phone or 120 Hz performance.

## v29.1 · Flight Controls

Menu navigation measures the visible controls on a direction keypress. It has no frame callback. The first patrol uses the battlefield’s existing active ship and projectile arrays to time the firing and signature hints. Cargo outlines and warning rails are painted once into the existing textures.

In two concurrent 14-second runs on headless Chromium with ANGLE Metal at 1280 × 720, Auto, Elite and seed 1, sector 11 and 14 boss fights both had a 17.6 ms p95 frame interval. Before the changes they measured 17.9 and 18.0 ms. Draw calls at p95 remained 25 and 26 respectively, with no shader compilations in the samples. This is a 60 Hz desktop regression check. GPU timings were unavailable.

The total JavaScript allowance rises from 2,065 to 2,068 KiB for keyboard navigation and flight feedback. Core, surface, film and asset limits stay unchanged.

## v31 · Spectra

A local Chromium run on Apple M4 with Metal used sector 9, seed 3, held fire and a 1440 × 810 viewport at 2× density. Auto moved from 2160 × 1215 to 2520 × 1418 and then 2880 × 1620 at about 8 and 16 seconds. The 1,741 sampled frames after the first second had a 16.8 ms p95 raw interval. Low stayed at 1440 × 810 with a 16.7 ms p95 over 661 frames. This is a desktop 60 Hz check. Physical phone thermals and sustained 120 Hz require separate measurements.

## Wonders of the Frontier (v33)

The new wave, bridge and wildlife code lives in the optional exploration bundle. After removing decorative ship traffic, the v33 bundle measures 139.88 KiB raw and 60.85 KiB gzip, up from 137.29 and 59.96 KiB in v32. We moved 4 KiB of the 658 KiB combined raw allowance from core to exploration (516 and 142 KiB respectively) and allowed up to 62 KiB gzip for exploration. Core gzip remains capped at 187 KiB. Total JavaScript and distribution limits are unchanged.

Local 1280 × 720 Chromium runs on v32, the first v33 gameplay build and the final landscape pass used Auto, the same landing and boost inputs and 420 animation frames per world. These numbers include active play only. They are desktop observations, with no physical phone or 120 Hz claim.

| World | v32 p95 | First pass p95 | Final p95 | Peak draws, v32 / final |
|---|---:|---:|---:|---:|
| Mira Shoal | 17.7 ms | 17.5 ms | 18.4 ms | 14 / 13 |
| Bastion Fall | 17.6 ms | 17.8 ms | 18.3 ms | 19 / 23 |
| Gearhaven | 17.8 ms | 17.8 ms | 18.5 ms | 16 / 19 |
| Aurelia | 17.8 ms | 17.6 ms | 18.5 ms | 14 / 13 |

The final run averaged 16.64–16.65 ms per frame. The 95th percentile increased by 0.7 ms on all four routes compared with v32. These short samples do not establish the cause. No shader compilations were observed in these sampling windows. The moving railway adds draws on both industrial routes. The skimmer material skips rock lighting and the landing bake omits its horizon search. Bridge strokes reuse geometry until the piston position changes.

## The Valley Behind the Falls (v34)

The Lumen Gate expedition and its Journal entry use one additional 226.82 KiB WebP. The travel allowance rises from 6,300 to 6,500 KiB. No other world requests the painting. The landscape shader samples it inside the valley. Two bounded strips place the spray in front of the vehicle. Their shader warms during landing. The sound transition reuses the existing mixer and noise source.

Removing the hidden passes, their separate tyre tracks and the tunnel shader kept the optional surface bundle at 140.64 KiB raw and 60.97 KiB gzip, within the original 142/62 limits. Total JavaScript measured 2,051.83 KiB against 2,068 KiB.

A local 1280 × 720 Chromium run held east and Boost for 18.4 seconds from Waterfall Coast on Auto. The v33 build delivered 1,105 animation intervals with a 16.7 ms p95. The v34 build delivered 1,104 with a 16.8 ms p95. Both had a 16.8 ms p99 and zero WebGL shader compiles during the drive. These are single desktop runs at 60 Hz. Phone hardware and 120 Hz still need separate measurements.

## Quiet Crossings (v34.2)

I compared v34.1 and v34.2 in instrumented Chromium on an Apple M4 with Metal at 1280 × 720, Auto and 60 Hz. Each of the 14 planets started on a fresh page with the same equipment and seed. The pilot held east and Boost from longitude 2220 to 5550, crossing the first image upload and the first region boundary. Each row pools the intervals between Phaser post-render callbacks across one run per planet. These measure CPU-side timing. They cannot establish when a physical display presented a frame.

| Build | Intervals | Median | p95 | p99 | Worst | Above 20 ms | Median upload |
|---|---:|---:|---:|---:|---:|---:|---:|
| v34.1 | 8,830 | 16.7 ms | 17.6 ms | 18.1 ms | 38.5 ms | 22 | 17.7 ms |
| v34.2 | 8,829 | 16.7 ms | 18.4 ms | 18.8 ms | 20.8 ms | 2 | 0.9 ms |

The worst interval improved on every planet. The p95 and p99 rose slightly in this run. The same full-size WebPs now decode into bitmaps before upload. The bitmap decoder flips the image vertically because WebGL ignores Phaser’s unpack flip for bitmaps. Gearhaven’s two streamed textures matched the original image path byte for byte after GPU upload in Chromium, Firefox and WebKit. The existing strokes and site shaders draw offscreen during descent, moving 16 observed shader compiles out of the drive. The optional landing code has 143 KiB raw and 62 KiB gzip available. One KiB moved from core to landing within the existing combined 658 KiB raw limit. The total JS, compressed and asset budgets are unchanged.

On Gearhaven, the first boundary moved the sky crop by about 42 CSS pixels in one boosted frame in either direction. It now moves by about 0.57 px. At 390 × 844, comparing positions one unit either side of the boundary, the shift dropped from 177 to 1.06 px. The 120 Hz checks used simulated time. Phone hardware and physical high-refresh displays still need separate measurements.

## Lights Across the Dark · v35

The packaged game uses 2,057.35 KiB of JavaScript including Phaser. The fourteen letters and their star coordinates travel in the existing destinations download. On landing the game paints two frames in one 1,280 × 288 texture (1.41 MiB of RGBA pixels before mipmaps). The surface scene releases it on exit. Resting changes sprite opacity without updating terrain, uploading new pixels or writing progress each frame. A first find writes one local record.

The optional surface bundle measures 144.96 KiB raw and 63.18 KiB gzip. Its limits move from 143/62 to 146/64 KiB to cover the drawing, Journal and drive logic. The returning crew check and hangar unlock bring core to 513.94 KiB raw and 187.25 KiB gzip. Its compressed allowance moves from 187 to 188 KiB. The raw core, total JavaScript, distribution, film and asset limits stay fixed.

Convoy cover uses the tactical overlay and the current list of live projectiles for up to 1.8 seconds per eligible sector attempt. No new physics bodies or shaders are needed.

## Quiet Skies · v36

The landing path drops the 1.41 MiB star texture, two sprites and their frame updates. The illustrated Journal creates one 960 × 432 canvas only on a Memories page with a known letter. On Mira Shoal the surfacing pair reuses existing frames and ambient glints. The environment mixer modulates existing voices. The first wave uses the same tactical overlay as later formations.

In two local Chromium runs on an M4 with Metal, I skipped landing on Mira Shoal, selected Night and stayed still for 24.8 seconds per build at 1280 × 720 on Auto. The v35 run covered 1,489 intervals and the v36 candidate covered 1,488. Callback p95/p99 were 17.5/17.9 ms and 17.4/17.8 ms respectively, using nearest rank. Neither run recorded a frame timestamp gap above 20 ms or an in-play shader compile. These short desktop samples cover the letter and family encounter. They do not measure physical phone or 120 Hz presentation.

The build uses 2,058.24 KiB of JavaScript including Phaser. The optional landing bundle uses 145.73 KiB raw and 63.22 KiB gzip. Budget limits remain unchanged.

## Return Signals · v36.1

On an Apple M4 with Chromium and Metal at 1280 × 720, Auto, I started at Lumen Gate, skipped descent and held right and Boost for 25 seconds. The v36 run and the first candidate both compiled the terrain vertex and fragment shaders during the drive. A trace placed the two compiles 6.58 seconds into the run as the vehicle entered the ford. The final implementation primes that program with a single offscreen pixel on the first frame. Thin overlays also skip the horizon search and solid-rock lighting because their colour comes from the material layer alone.

| Run | Intervals | Callback p95 | Callback p99 | Longest callback interval | Mid-drive shader compiles |
|---|---:|---:|---:|---:|---:|
| v36 | 1,500 | 17.9 ms | 18.3 ms | 31.5 ms | 2 |
| With terrain warmup | 1,500 | 17.8 ms | 18.3 ms | 20.5 ms | 0 |

Nearest rank, one local sample per build. Neither animation timestamp series had a gap above 20 ms. Callback timing describes main-thread scheduling and cannot establish physical display latency. After warmup, eight alternating visits to Mira Shoal and Lumen Gate returned to 33 live WebGL textures, two framebuffers, 12 buffers, two renderbuffers and one canvas in the Atlas. This short run cannot establish long-term phone behaviour.

The packaged game uses 2,058.54 KiB of JavaScript including Phaser. Optional landing code uses 145.80 KiB raw and 63.35 KiB gzip. All budgets remain unchanged.

## True Bearing · v36.2

On an Apple M4 on AC power, I ran the packaged game at 1280 × 720 on Auto in Chromium with Metal. Another game was running on the machine. Each build had one 18-second eastbound boost at each landing with no selection, then one with a sight selected. The crew radio stayed on. The probe counted WebGL draw calls between animation callbacks and grouped callback intervals by nearest rank. Each drive contributed 1,080 or 1,081 intervals. The table compares v36.1 with the final release candidate.

| Route | v36.1 p99, free / tracked | v36.2 p99, free / tracked | Peak draws, both builds |
|---|---:|---:|---:|
| Lumen Gate, Waterfall coast | 18.3 / 18.3 ms | 18.3 / 18.3 ms | 22 |
| Mira Shoal, Cyclone eye | 18.0 / 18.2 ms | 18.3 / 18.3 ms | 16 |
| Omega Spire, second landing | 18.7 / 18.3 ms | 18.5 / 18.4 ms | 21 |

Across these twelve drives, no animation timestamp gap exceeded 16.8 ms and no shaders compiled during driving. The longest main-thread callback interval was 32.8 ms on Mira Shoal on the baseline and 28.2 ms on Omega Spire on the candidate. The latter was 8.45 seconds into an untracked drive and did not recur at that point in the two earlier candidate runs. These short measurements cannot attribute an isolated delay to a single cause or establish physical presentation latency.

The HUD keeps the existing 80 ms update interval. Its two caption nodes are created once. The optional landing bundle shares Phaser’s existing math functions and loads the sight instructions with the field guide. It uses 145.80 KiB raw and 63.53 KiB gzip, under the existing 146 and 64 KiB limits.

## The Journey Between Worlds · v37

The larger horizon uses the existing planet, light, rings and weather. It fills more pixels even though the number of layers stays the same. The nebula moves inside its existing texture margins. The two revised flight species are baked into the usual 12 frames. All wildlife sheets together take 670.28 KiB, down from 685.30 KiB. No new shader program or save format.

For a short fill-rate check I held the Lumen Gate background at 92% of Atmospheric sunrise during the opening patrol, with autofire and seed 3. Each desktop Chromium window on the M4 sampled 1,202 rendered frames over 20 seconds using Auto. The smaller viewport emulates portrait framing. GPU timing was unavailable.

| Logical viewport | Mean frame interval | p95 / p99 | Longest | Peak draws | Mid-play shader compiles |
|---|---:|---:|---:|---:|---:|
| 1280 × 720 | 16.66 ms | 17.7 / 18.4 ms | 21.6 ms | 21 | 0 |
| 390 × 844 | 16.67 ms | 17.6 / 18.3 ms | 20.6 ms | 22 | 0 |

These samples cover the large planet during play. They do not measure display latency, battery use, thermal limits or a late boss fight. The regular render checks still exercise sectors 5 and 9 with the 38-draw ceiling. After warmup, eight alternating Nacre and Aurelia visits returned to 33 textures, 2 framebuffers, 12 buffers, 2 renderbuffers and a single canvas in the Atlas.

The packaged game uses 2,058.41 KiB of JavaScript including Phaser. The optional landing bundle uses 145.79 KiB raw and 63.49 KiB gzip. All limits are unchanged.

## Living Skies · v38

On an Apple M4 with Chromium and Metal, the same opening patrol and late planet pose used for v37 ran for 20 seconds at each viewport. The development harness recorded 1,202 frames per run. At 1280 × 720, p95 and p99 were 17.8 and 18.5 ms, with a 24.3 ms maximum and 21 peak draws. At 390 × 844 they were 17.7 and 18.4 ms, with a 21.9 ms maximum and 22 peak draws. Both runs averaged 16.67 ms and compiled zero shaders during play. GPU timings were unavailable.

A 25-second drive holding Boost from Lumen Gate's first landing on the packaged game yielded 1,501 intervals. Callback p95 was 17.6 ms, p99 was 17.9 ms and the longest interval was 18.4 ms. One streamed painting uploaded at 8.48 seconds. No shader compiled during the drive. A separate run during concurrent browser tests had 1,500 intervals and an 18.3 ms maximum. These short desktop runs do not establish thermal or physical phone performance.

One parallel browser test recorded a 70-unit shot step after hit-stop with a 21-unit limit. Three isolated reruns passed. Keep the existing assertion and recheck with physics steps and raw frame deltas under sustained load.

The package uses 2,058.83 KiB of JavaScript including Phaser. The optional landing bundle uses 145.49 KiB raw and 63.44 KiB gzip. Core headroom is 0.11 KiB raw and 0.21 KiB gzip. The limits are unchanged.

## Six Days of Light · v39

The flight and passage scenes now draw the same seeded dust image with the same mirror, tint and crop. The projection uses the combat inset only in flight. Its pullback clock is independent of chapter cuts and Skip. A three-viewport sweep compared the final combat pose with the first crossing draw on all 42 approaches. With the earlier implementation the 18 paths with films jumped to the wide crop. With the independent pullback all 42 agreed within 0.001 logical pixel.

A separate warm Chromium probe delayed the first live frame after a hull hit. There were no physics steps while frozen. After the same 150 ms delay, two frames used to run five steps each. Resetting Phaser’s delta history at release with a cooldown of one history window yielded one step on each frame. This deliberately drops the missed interval at release. The normal step policy elsewhere stays unchanged. The resumed-shot test passed 20 times with three workers and its original threshold.

Short paired samples on the same Apple M4 used Chromium with Metal, Auto quality and seed 3. Peak WebGL calls during 2.5 seconds of active combat are measured below. Each side ran the same instrumented development workflow. None of these windows compiled a shader or exceeded 20 ms between animation timestamps. The separate browser suite exercises longer combat windows against a 38-draw ceiling.

| Combat sample | v38 peak draws | v39 peak draws | v38 callback p95 | v39 callback p95 |
|---|---:|---:|---:|---:|
| Lumen Gate, 1280 × 720 | 22 | 22 | 17.7 ms | 17.6 ms |
| Mira Shoal, 1280 × 720 | 22 | 22 | 17.8 ms | 17.6 ms |
| Bastion Fall, 1280 × 720 | 25 | 22 | 17.5 ms | 17.6 ms |
| Omega Spire, 1280 × 720 | 29 | 26 | 18.2 ms | 17.7 ms |
| Aurelia, 1280 × 720 | 27 | 25 | 18.1 ms | 17.6 ms |
| Bastion Fall, 390 × 844 | 25 | 22 | 18.3 ms | 17.7 ms |
| Bastion Fall, 844 × 390 | 24 | 21 | 18.0 ms | 17.6 ms |
| Bastion Fall, 3440 × 1440 | 27 | 24 | 17.8 ms | 17.6 ms |

In the packaged game the Atlas used 31 textures at first, 34 after visiting Bastion, Lumen and Aurelia, and 34 after returning from Bastion again. Two additional worlds brought it to 36. Three later Bastion visits at different sizes held 36 textures and 12 buffers, matching v38. The 25-second Lumen Gate boost delivered 1,500 intervals. Callback p95, p99 and max were 17.5, 17.7 and 18.0 ms, compared with 17.6, 18.0 and 18.8 ms on the paired v38 run. One regional upload happened 8.49 seconds into the drive. The sample recorded zero shader compiles and zero animation gaps above 20 ms. Percentiles use nearest rank. These are short local samples and emulated viewport sizes. GPU time, a sustained thermal run and physical handsets remain unmeasured.

The core compressed budget changes from 188 to 189 KiB. Optional exploration moves from 146/64 to 148/65 KiB raw/compressed. The effects share the existing sky, terrain and atmosphere passes. The procedural art replaces 15 textures in place and the single lens takes over the retired tidal-star image’s light. Total JavaScript, distribution, individual asset and draw budgets stay fixed.

## Beyond the Ridge · v40

Compare the release builds on the same Apple M4 with Chromium using ANGLE Metal. The nine visits cover Cinderreach, Mira Shoal and Gearhaven at 1280 × 720 and 390 × 844, with repeated visits to check cleanup. Both sizes use a device pixel ratio of 1. The narrow viewport measures the portrait layout on this machine. It does not predict physical phone performance.

| Active drive across nine visits | v39 | v40 |
|---|---:|---:|
| Callback interval p95, range | 17.5–17.8 ms | 17.4–17.5 ms |
| Callback interval p99, worst visit | 18.2 ms | 17.7 ms |
| Draw calls p95, Cinderreach / Mira / Gearhaven | 16 / 14 / 19 | 16 / 14 / 18 |
| Atlas textures after repeat visits | 34 | 34 |

Across 1,902 active intervals in v40 there were no intervals over 20 ms. No shader compiled during the measured drives or region changes. Each of three pause samples drew zero frames over 38 callbacks. The returning Atlas held 12 buffers and two framebuffers. Sub-millisecond timing differences are within run-to-run variation.

The release uses 2,066.79 KiB of JavaScript including Phaser. Optional exploration uses 154.12 KiB raw and 67.88 KiB compressed, against 155 and 69 KiB. That raises only the optional exploration ceilings by 7 and 4 KiB respectively. The 2,068 KiB JavaScript limit, core, film, distribution and combat draw budgets are unchanged. The rebaked lens shrinks from 419,282 to 205,428 bytes at the original resolution.

## Afterglow · v40.1

Mira Shoal loads a single 1152 × 1152 WebP with two complete storm discs. The sky and reflection share the existing firmament pass. Static foreground edges come from the skyline lookup already used for the sun. Regional texture swaps retain the cloud sampler. Lumen Gate reuses the crystal from Vesper Nine.

The travel allowance gains 100 KiB from the base allowance, leaving total distribution size capped at 39,976 KiB. Optional exploration rises to 156 KiB raw and total JavaScript to 2,069 KiB. Core, compressed, draw and shader limits stay fixed.

## The Living Universe (v41)

The flight and boss score changes use the existing sequencer. An inactive pulse or hat schedules no voice. A landing can add a 256 × 124 canvas for one return scene (124 KiB before mipmaps). The scene releases it on exit. Snow and ash reuse the hull frame. The ending streams at most two shore views. It skips orbital work while a painting covers the frame and stays in orbit if a view missed its cut.

The total JavaScript limit moves from 2,069 to 2,086 KiB. Core goes from 515/189 to 525/193 KiB raw/compressed. Optional exploration goes from 156/69 to 163/72 KiB. The distribution, art, draw and shader limits stay fixed. The added code covers the arena interactions, flight and ending, weather, local physics and wildlife.

Paired release builds on Apple M4, Chromium Metal at 1280 × 720, Auto. Boost right from the first pad. Measurements start 550 ms after skipping descent. The four short samples cover the waterfall crossing, ice, volcanic channel and reef.

| World | v40.1 p95 | v41 p95 | v41 p99 | v41 peak draws |
|---|---:|---:|---:|---:|
| Lumen Gate | 18.4 ms | 18.3 ms | 18.6 ms | 21 |
| Mira Shoal | 18.3 ms | 18.4 ms | 18.6 ms | 15 |
| Cinderreach | 18.4 ms | 18.3 ms | 18.6 ms | 18 |
| Korra Vale | 18.2 ms | 18.3 ms | 18.6 ms | 11 |

No shader compiled during those drives. All 4,436 sampled v41 intervals stayed below 20 ms. These are short local desktop samples. Sustained phone performance requires a device run.

## First Light (v41.1)

The first frame shows a larger part of the destination. The opening and arrival share one projection, one atmosphere pass and the same maximum planet diameter. The laser curtain and solar flare add two baked frames to the existing beam strip. The landing gear and ramp share their existing contact lights, removing a separate projection of the parked hull.

Paired Chromium Metal runs on an Apple M4 used Auto at 1280 × 720, boosting right from the first pad. Measurements start 550 ms after skipping descent. The 95th percentile changed by at most 0.1 ms in either direction.

| Drive | Intervals | v41 p95 | v41.1 p95 | v41.1 p99 | v41.1 max | Peak draws |
|---|---:|---:|---:|---:|---:|---:|
| Lumen Gate | 1,104 | 17.6 ms | 17.7 ms | 18.1 ms | 19.2 ms | 21 |
| Mira Shoal | 1,272 | 17.6 ms | 17.6 ms | 18.1 ms | 19.1 ms | 15 |
| Cinderreach | 1,278 | 17.6 ms | 17.7 ms | 18.1 ms | 18.8 ms | 17 |
| Korra Vale | 786 | 17.5 ms | 17.5 ms | 17.9 ms | 18.8 ms | 11 |

No shader compiled during those drives. In 10-second opening samples with autofire, sectors 4 and 9 at 390 × 844 Low and sector 6 at 1280 × 720 Auto peaked at 22, 25 and 22 draws respectively, with zero shader compiles. The phone-sized runs used a desktop GPU. These short captures cannot establish sustained mobile performance. All size and rendering limits stay unchanged.
