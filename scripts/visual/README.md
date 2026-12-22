# Spectra visual audit

Run from the repository root with Bun and Playwright Chromium installed. The runner starts and closes a loopback Vite dev server and uses a fresh browser context per route. No external server, existing save, or files from `output/colour411` are required. Append `--list` to inspect the selection without starting Vite or Chromium.

```sh
bun scripts/visual/audit.ts smoke
bun scripts/visual/audit.ts matrix --levels 1,2 --phases day,night --quality all --size 1280x720,390x844
bun scripts/visual/audit.ts smoke --scope travel,cave --regions all --phases dusk --metal
bun scripts/visual/audit.ts smoke --scope orbit,play,combat --levels 1,8,14
bun scripts/visual/audit.ts smoke --scope perf --frames 360 --metal
bun run visual:audit cinematic --quality ultra --hd --metal
```

`smoke` defaults to menu, descent, day at level 1 region 0, flight HUD and combat. `matrix` defaults to surface only: 14 worlds × 3 pads × dawn/day/dusk/night, one viewport and Auto. `--scope` **replaces** these defaults. Levels start at 1; regions at 0. `--levels`, `--regions`, `--phases`, `--quality` and `--scope` accept comma-separated values or `all`. Sizes are CSS pixels at DPR 1 by default. Use `--dpr 2` for Retina. Widths below 900 enable touch. `--metal` requests Chromium's Metal backend on macOS. Check the reported GPU before comparing timings.

- `travel` drives east then west across the selected region's eastern boundary, including the wrap from 2 to 0. `cave` always drives through both of Lumen Gate’s cave banks and records each at three tide heights once per selected phase, irrespective of level/region filters. Use `--scope storm` to sample a strong front at noon. Both drive routes use held controls and 60 Hz simulation steps, not timed keypresses. Check the recorded longitude, speed and local hour alongside the screenshots.
- `orbit` includes the planet intermission (Victory after Solenne) and flight at 50% and 99% of pre-boss progress. `play` and `combat` use the same seeded run, with health replenished for capture. `perf` instead samples live Phaser post-render intervals during a boosted drive without fixed stepping or screenshots in the measurement window. Its nearest-rank percentiles, worst interval, gaps over 20 ms and longest streak are diagnostics, not GPU timings or release gates.
- `--hd` requires resident textures at least 3072 pixels wide (4096 on Ultra) at surface and drive checkpoints. Use it only with an eligible quality and viewport and available `/assets/hd/{level}-{region}.webp` plates. The report includes actual texture widths and observed HD requests. Without this flag the runner permits standard plates.

`cinematic` has its own optional `--scope ferry,cyclone,crossing` selection and fixed times and locations. `ferry` seeds the completed wonder and compares the same crossing at midnight, 03:02, sunrise and sunset, then checks the far shore. `cyclone` opens Mira at 12:31, samples 17 poses through one outer revolution, and compares two frames in Still. These are sky poses, not elapsed survey time. `crossing` actually drives east and west across the first seam. The setup checks that a forced storm does not leak into clear captures. These routes never run as part of `matrix --scope all`.

`legibility.ts` answers a different question: can a pilot spot it? It draws one instant of a sector with and without its targets and compares each hull, shot, pickup and rock with the scenery around it. Run it for every sector whose art changes, at desktop and portrait size. It exits with 1 when something is hard to see.

```sh
bun scripts/visual/legibility.ts --level 3 --at 22,50,62 --out output/spectra/legible
bun scripts/visual/legibility.ts --level 3 --at 22,50,62 --size 390x844
```

PNG files and `report.json` go to `output/spectra/<mode>` or `--out DIR`. Use a separate directory for each reference run:

```sh
bun scripts/visual/audit.ts smoke --scope surface --out output/spectra/reference
bun scripts/visual/audit.ts smoke --scope surface --baseline output/spectra/reference --out output/spectra/check
```

Missing references, dimensions, browser/WebGL errors, blank or clipped frames, and large pure magenta areas fail the run. With a baseline, a pixel changes if any RGB channel differs by more than 32; more than `--tolerance 0.05` (5% of the image) fails. Match browser, hardware, quality and viewport. Live animation, UI and adaptive quality can still vary. Inspect flagged images before adopting references.
