# Performance

How the game is measured, what the numbers were, and which guardrails keep them there.

## Guardrails

- `tests/e2e/renderBudget.spec.ts` fails if a busy fight draws more than 38 times in one frame or compiles a shader during play. See "Draw-call budget" in `architecture-guidelines.md` for the rules behind it.
- `RuntimePerformanceBudget` (Auto and Ultra) steps effects down (fewer particles and trails, reduced bloom) when at least 12% of a 120-frame window exceed 132% of the estimated refresh interval, capped at 22 ms, and steps back up after four windows at 2.5% or less. Gaps over 250 ms (tab switches, debugger pauses) are ignored.
- Performance draws at 1×. Auto starts at up to 2× and can reach 3× after four healthy windows at full effects. Ultra starts at up to 3×. Extra pixels are limited by the display density, a 4096-pixel edge or lower GPU limit and a 3.2 megapixel budget (5 megapixels on Ultra). Round the scale down in 0.25 steps, keeping at least 1× even on large desktops.
- At pressure 1, keep resolution and reduce effects. At pressure 2, limit Auto to 1.5× and Ultra to 2×. At pressure 3, both return to 1×. These changes resize the drawing buffer without triggering a gameplay resize or reallocating the HUD's glyph textures.

The budget uses the faster quartile of the raw browser intervals, bounded to 60–144 Hz. One window retains the previous faster cadence when delivery slows. A sustained change of display then settles on its new rate. The physics simulation stays at 60 Hz. At higher refresh rates the camera draws between completed positions, which can add up to one physics tick of visual delay.

## Measuring

```bash
bun run perf:profile -- --level 9 --seconds 60          # desktop 1280×720
bun run perf:profile -- --level 9 --phone --throttle 4  # 390×844 at 3×, CPU slowed 4×
```

The profiler starts its own dev server and plays the sector with autofire on. Per 5-second window it prints frames over 20 ms and 33 ms, the longest frame, draw calls, and the current effects step (0 is full effects). It runs headed, so frame times come from the real GPU. CPU throttling slows JavaScript but not the GPU, so it approximates a phone's CPU, not its graphics.

The dev server compiles modules on first use, so the first 5 seconds of a profile include hitches that a production build does not have.

## Results (2026-11-12, Apple M4, Chrome)

| Profile | Sector | Frames over 20 ms | Over 33 ms | Effects step |
| --- | --- | --- | --- | --- |
| Desktop 1280×720 | 9 | 1 of 1,500 (0.07%) | 0 | 0 |
| Phone, CPU ×4 | 1 | 8 of 2,983 (0.27%), all in the first 5 s | 4 | 0 |
| Phone, CPU ×4 | 9 | 12 of 2,979 (0.40%), all in the first 10 s | 5 | 0 |
| Phone, CPU ×10 | 9 | 63 of 1,906 (3.3%) | 11, all in the first 5 s | 0 |
| Production build, phone, CPU ×4 | 1 (40 s from NEW RUN) | 2 of 4,001 | 1 | n/a |

On the production build the only slow frame is the one that creates the game scene after NEW RUN (89 ms at CPU ×4, 30 ms unthrottled), while the screen changes scenes. At CPU ×10 the profiler's effects column stayed at 0 in every 5-second window, so no 120-frame window reached the 12% threshold.

Not measured yet: a real phone GPU. Run the game on a mid-range Android phone through Chrome remote debugging (`chrome://inspect`) and compare with the table above before tuning for phones.

## Orbital lighting check (v1.39.0, Apple M4, Chromium)

The shipyard computes HDR reflections, ambient occlusion, soft shadows and emissive spill when it exports the art. The game uses local additive halos for moving sources. No camera blur or runtime depth pass is needed.

In a fixed replay of sectors 1, 4, 5 and 9, peak draws fell by 9, 8, 7 and 8 respectively. The replay used seed 17, fixed clocks and random streams, and 720 simulation steps at 60 Hz with autofire. It rendered every 24th step and the final frame. The sector 9 sample peaked at 39 draws. The continuous browser gate still checks every frame against the limit of 55.

In separate 30-second sector 9 profiles, desktop delivered 3,000 frames with one over 20 ms. The 4× CPU-throttled phone layout delivered 2,974 frames with 22 over 20 ms, up from 19 in the previous build. Both runs stayed at full effects with zero shader compiles. These short runs show similar frame pacing on the M4. A physical phone GPU still needs separate measurement.

## Living Fleet (v3.0.0, Apple M4, Chromium)

A headed Chromium run at 2560 × 1080 on a 100 Hz display sampled every route with a fixed seed, autofire, Wingman and Overdrive. Each of the 30 approach samples lasted 2.1 seconds after a 1.35 second warm-up. Eight boss samples lasted 3.05 seconds each. One additional 1.35 second sample covered player destruction and respawn effects. These are short samples from the development build, not sustained playthroughs or physical phone measurements.

Across 8,870 frames the slowest sample averaged 98.95 FPS. The largest frame gap was 48.1 ms in the sector 6 boss fight. The destruction sample peaked at 13.4 ms between frames. The maximum draw count was 38, and no new shader compiled during the samples. Chromium task time averaged about 2 ms per frame. WebGL timer queries every fifth frame gave a worst per-sample 95th percentile of 2.22 ms. Those timers measure the rendering commands and exclude display presentation.

In v7.0.0 the shared shipyard download is 1,039,256 bytes. Barrage stays resident as the initial frame of a pooled boss. Sector-specific hulls load on approach and leave when no longer needed. The 1,200 KiB limit covers the largest sector including all shared assets, currently Eventide at 1,152,480 bytes. The surface response shares the normal map texture. Local lensing moves the existing star sprites, and the 18-slot breakup pool reuses hull parts. Neither requires a camera-sized intermediate texture.

## Uncharted (v4.0.0, Apple M4, Chromium)

At 2560 × 1080 on a 100 Hz display, short headed samples covered a route in every sector, eight boss fights, a destruction sequence and nine crossings. The 5,756 frames peaked at 36 draws with no mid-sample shader compiles. The slowest sample averaged 99.85 FPS. The longest gap was 16.8 ms. The worst sample’s 95th-percentile GPU time was 2.14 ms. These measurements exclude loading and do not establish phone GPU performance.

A lit quad averages four bilinear colour and surface samples before evaluating the lights once. Without standard derivatives it uses a single bilinear sample. Power-of-two textures can use hardware mipmaps. Filter targets do not regenerate them each frame. Keep the WebGL backbuffer single-sampled.

## Fluid Flight verification (2026-12-14)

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
