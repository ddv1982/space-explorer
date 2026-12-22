# Grounded worlds: make everything on the exploration levels belong there

Status: proposed, waiting for approval. Based on v43.7.0 (`d63bac4c`).

## What was checked

140 pictures of today's version at 13:00, across all 14 exploration levels: two roadside spots, the sites and the great gate of each. The 28 roadside spots were also photographed in v42.4.4, the last version before the rebuild. Dusk, night, phone sizes, Low quality, combat and menus have not been checked yet.

## Findings

1. **Roadside objects (regression, all 14 levels, since v43.2.0).** `verge.ts` draws flat pictures over the finished ground. Feet show in mid-slope, nothing covers them and they cast no shadow. The same spots were clean in v42.4.4.
2. **Buried relics (11 road levels).** Anchors, shells, cogs, crates and fossils lie on the front of the bank at random angles.
3. **Water levels (Mira Shoal, Korra Vale, Ilyra).** Buoys, crystals and plants show their whole base, with no waterline or reflection. Some stand in front of the ship.
4. **Great gates (since v43.2.0).** Front pillars run over the bank and off the screen. Many surfaces are plain and blocky beside the paintings. Weakest: Nacre, Korra Vale, Omega Spire, Ilyra.
5. **Road and bank (mostly older than the rebuild).** The road is a smeared pale band and the bank a dark blur. Worst: Lumen Gate, Nacre, Bastion Fall, Umbral Rook. Cinderreach and Vesper Nine lost some crisp cracks and tiles.
6. **Films open on black.** 0.4 to 1.1 seconds measured, with no picture or progress.

## Trial

A throwaway build placed the objects inside the 3D ground (`World3D.addBillboard`). Soil covers their feet and they take the scene's light. Lamps and flags look planted. Relics still read poorly. In one run each on Lumen Gate at 4K, GPU p95 was 9.63 ms against 10.01 ms today, so no visible cost; p95 draw calls rose from 61 to 73 and must come back down.

## Phases

1. **Remove what looks wrong.** Take out the buried relics on all levels and the roadside objects on the three water levels. Opening film: poster at once, a "Receiving transmission" signal after half a second, film code fetched while the menu is idle. Applies to every film through `filmHost`.
2. **Plant the roadside.** Move standing objects into the 3D ground, mostly on the far shoulder, in small natural groups instead of even spacing. Contact shadow, tufts or stones at the foot, colour from the level's own light. Redraw any that still look like toys. Low quality gets none.
3. **Road and bank.** Clear road edge, readable rock layers, less glare. Restore the lost cracks. Start with Lumen Gate, Nacre, Bastion Fall and Umbral Rook, then the other seven road levels.
4. **Things in the water.** Bring back only what can have a waterline, ripples and a reflection, never in front of the ship.
5. **Great gates.** Root the front pillars in the bank or water. Rebuild surfaces to match each painting, weakest four first. A gate that still fails is left out.
6. **Regression check of the whole game.** v42.4.4 against the new version: 14 levels at day, dusk and night, desktop, phone and Low, plus fights, bosses, deck, hangar and menus. Fix what got worse.

## Bar for every object

- It touches the ground or water believably, with a shadow or reflection.
- Its light and colour match the painting behind it.
- It never hides the vehicle, a landing or a discovery.
- If it does not improve the picture without it, it goes.

## Review

- Visuals: Opus 5.6, on full-size before and after pictures of every level. A second, fresh Opus 5.6 reviewer sees the pictures without the author's opinion.
- Code only: Neon.

## Limits

Story, driving feel, discoveries and routes stay the same. Lumen Gate's 4K drive may not get slower than today. Released art files stay in place.

## Release

Phase 1 can go out first as a small fix, phases 2 to 6 after it. Each merge to `main` reaches players, so each needs approval.
