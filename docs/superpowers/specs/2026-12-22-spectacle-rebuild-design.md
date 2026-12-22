# Spectacle rebuild: one beautiful, continuous flight

Status: approved by Douwe, including the 3D films and full graphics overhaul · 22 December 2026 · baseline v42.4.4 (`d9490ff4`)

## Why

The planet surfaces, menus and Atlas look superb. Combat does not match them, and players spend much of their time there.
Captures of 11 sectors and the current films show four causes:

- **Repeated composition.** Every sector places a large planet in one corner, the previous planet in the opposite corner and a nebula between them. Mostly the colours change.
- **Small bosses.** The Pyre Herald spans about 11% of a 1280 px view and the Architect about 15%. The planets behind them dwarf both.
- **Films only look 3D.** Pre-rendered ship images slide, scale and rotate over a flat backdrop, often in the same planet-in-the-corner layout.
- **Two art styles.** Surfaces are painted and full of light. Combat ships, planets and effects look harder and plainer. On the surface, vehicles can look pasted on and the lower third often falls to near black.

The rebuild should make a combat screenshot as striking as a surface one, and make each sector recognisable with its HUD hidden.

## Goals

1. Every sector has its own orbital view and one set piece that changes the view and the fight.
2. Bosses dominate the screen and come apart in pieces.
3. Four new enemies ask the pilot to do something new.
4. Specialisations and signatures are visible on the ship and in its fire.
5. The opening, six chapter films and endings are real 3D and stand up as short films.
6. Ships, space, effects, surfaces and films share one look.
7. Film, flight and boss join without a visible cut.

## Non-goals

- No story changes: script, voice lines, story conditions, endings and film order stay as they are. Only the staging changes.
- Play stays 2.5D. Real-time 3D is for films only.
- No new menu layouts. Menus gain the new ships, planets and light, and must look at least as good as today in side-by-side captures.
- No realistic 3D people. Keep the painted portraits. Show people through lit windows, silhouettes and drawings.
- No new worlds, currencies, game modes or upgrade tiers.

## Must not happen

- Ship handling changes. Keep `FLIGHT_CONFIG` and every hull's flight values.
- Sectors 1 and 2 get harder. Sector 3 stays a gentle first boss.
- The last-life helper wing is removed or weakened.
- Spectacle hides a threat. Enemy shots, warnings and pickups always win contrast in the flight lane.
- Combat needs a second renderer. Flight and surfaces stay on Phaser 4.
- Familiar ships lose their silhouette or colour identity.

## Approaches considered

| Approach                                           | Gain                                     | Cost                                                           | Decision            |
| -------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------- | ------------------- |
| Finish whole sectors in batches, after proving one | Every release is complete and comparable | The first visible result covers one sector                     | **Chosen by Douwe** |
| All bosses, then all scenery, then enemies         | Fast impact across the campaign          | Large bosses sit on repeated backgrounds for several releases  | Rejected            |
| Real-time 3D combat                                | Most freedom                             | Replaces lighting, collision, performance work and art at once | Rejected            |

## Design

### 1. Low pass: the set-piece view

Combat currently looks across space at a planet. In a set piece the ship drops below the cloud or shell and the world scrolls beneath it, seen from above.

**Timing (builder-check decision).** Sector length and route timing do not change. In sectors 3–14 the pass begins with the late `climax` section, continues through `boss-approach` and stays on screen for the whole boss fight. That gives roughly 21–35 s of flight before the boss, depending on the sector. Sectors 1 and 2 have no boss, so their pass uses the closing sections and returns to orbit before the sector ends.

1. **Descent, about 3 s.** Cloud, ash, spray or structure covers the orbital view. No new spawns.
2. **Low pass.** Terrain scrolls below with the authored waves.
3. **Boss.** It arrives from the scenery. The terrain keeps moving slowly on the fight clock, without advancing the route.
4. **Climb, about 3 s.** The orbital view returns after the boss breaks, or at the end of the pass in sectors 1 and 2.

**Sector mechanic (builder-check decision).** The three survey sites, discoveries, flybys and rescues stay where they are. Most site mechanics have ended by the climax, so the pass gets its own version where the table needs one. It replaces an existing hazard or wave of equal pressure.

Rules:

- Draw the terrain as one full-view shader quad. Start with the existing albedo and normal pairs in `public/assets/materials`. The surface paintings are side-on, so use them as colour and landmark references, not as combat backdrops.
- Budget the terrain and a full-size boss together, since both are on screen for the fight.
- Hide the planet, moon, nebula, drift and traffic while the terrain covers them. The pass replaces work; it does not stack on top.
- Muzzle flashes, explosions and world light sources tint the terrain.
- Large silhouettes stay at the edges or below the ship. Keep the flight shade over the centre.
- Duels pause the route. The pass holds its pose and continues afterwards.
- **Still** and reduced motion use one fixed terrain pose and a fade. **Low** uses albedo without normals or dynamic light. **Dim combat background** still works.
- Retry, mirrored runs, resize, portrait and Pause must all reproduce the correct pose.

### 2. The orbital view

The pass covers only the end of each sector. To fix the repetition in the rest, give every sector its own orbital framing using mostly existing art: one dominant subject, a different horizon or scale from its neighbours, and the previous planet only where it helps the composition. Keep all three flight paths, mirroring and survey positions.

### 3. The fourteen sectors

Existing mechanics stay unless the table extends them.

|   # | World        | Set piece                                                                | Effect on play                                                | Boss moment                                     |
| --: | ------------ | ------------------------------------------------------------------------ | ------------------------------------------------------------- | ----------------------------------------------- |
|   1 | Lumen Gate   | Fly inside the aurora over the ring plane                                | Existing shield belt only; no added threat                    | None                                            |
|   2 | Mira Shoal   | Drop into the hurricane's eye; lightning throws silhouettes on the cloud | Lightning previews arrivals; no strike damage                 | None                                            |
|   3 | Cinderreach  | Skim a lava river between crater walls                                   | Vents light up before they erupt                              | Pyre Herald climbs out of the crater            |
|   4 | Gearhaven    | Weave between turning gear teeth                                         | Teeth block shots from both sides                             | Vectra uncouples from the central gear          |
|   5 | Korra Vale   | Cross a glowing crystal canyon                                           | Crystals bend fire as they do now                             | Reef Stalker hides among crystals, eyes visible |
|   6 | Bastion Fall | Fly through a dead carrier's ribs                                        | Ribs give cover, then break away                              | Bulwark assembles its armour from wreckage      |
|   7 | Vesper Nine  | Pass over crystal fields that pulse with the score                       | Pulses are visual; attacks keep fixed timing                  | Choir Regent opens like an instrument           |
|   8 | Umbral Rook  | Near darkness over a sleeping city                                       | Engines and gunfire reveal hulls; threats keep their own glow | The Ark's running lights reveal its length      |
|   9 | Hive Lathe   | Fly through a foundry of golden ribs                                     | Existing nests sit in the machinery                           | Maelstrom unwinds from the central lathe        |
|  10 | Omega Spire  | Skim the lens as the sky wraps around it                                 | Existing shot gravity; controls never invert                  | Omega Null forms from bent starlight            |
|  11 | Aurelia      | Dive through the cracked shell into the garden                           | Shell fragments use the existing ruin mechanic                | Worldbreaker tears the opening wider            |
|  12 | Ilyra        | Race over a mirror sea                                                   | Reflections show the next wave before it arrives              | Gemini rises as one ship and its reflection     |
|  13 | Nacre        | Fly above an adult leviathan that fills the view                         | Existing calf rescue happens beside it                        | The Harvester's lines cross the whole sky       |
|  14 | Solenne      | Follow the solar array with the star beneath it                          | Existing sail shelter and flares                              | The Architect extends past both screen edges    |

### 4. Bosses

Target hull width at 1280 × 720, as a share of combat width:

| Bosses                                                               |                                          Target |
| -------------------------------------------------------------------- | ----------------------------------------------: |
| Pyre Herald, Vectra, Reef Stalker                                    |                                          28–35% |
| Bulwark, Regent, Ark, Maelstrom, Omega Null, Worldbreaker, Harvester |                                          38–50% |
| Gemini, each hull                                                    |                                          22–26% |
| Architect                                                            | Over 100%, with fightable parts inside the view |

- Replace the single scaled 72 × 40 body with authored parts: core, two wings and optional extras. Preserve the current roles: drive damage slows, battery damage reduces attacks, a broken pair opens the core.
- Hits resolve against the visible part. Decorative hull never blocks a shot or damages the player.
- Solid boss parts stay in the upper 45% of the view. The pilot always keeps the lower half and a reachable escape route under the existing inertial flight model.
- In portrait, crop or fold the hull off the sides instead of shrinking it to fit. Vulnerable parts and warnings stay on screen.
- **Movement (builder-check decision).** Bosses at 38–50% travel less; moving emitters cover the old anchor positions. The Architect's hull stays fixed. Its core, arms and emitters move, pursue and cross the arena instead, so every vulnerable part stays reachable.
- Destroyed parts detach, burn and fall into the scenery. The final break is a unique 2–3 s sequence that Enter can skip.
- Breaking the Architect's shell lets sunlight flood the scene. This stages the existing story; it adds no dialogue.
- Keep phase order and attack identity. Larger targets are easier to hit, so tune hull points to restore existing par times. Do not add bullet density to compensate.
- Render new hulls through the shipyard at their displayed density. Do not enlarge the current sheets.

### 5. New enemies

| Enemy           | Behaviour                                                                                    | Answer                                           | First seen |
| --------------- | -------------------------------------------------------------------------------------------- | ------------------------------------------------ | ---------: |
| **Magpie**      | Steals a loose pickup and runs. It never shoots.                                             | Shoot it before it leaves to get the pickup back |          3 |
| **Tether pair** | Two ships hold a cutting beam between them. The beam warns before it turns on.               | Break either ship; the other loses the beam      |          5 |
| **Sleeper**     | Looks like wreckage until the pilot passes near, then unfolds with a clear wake-up           | Shoot it early or keep your distance             |          6 |
| **Mirror**      | A front plate returns bolts as slow, clearly hostile shots. The plate opens before it fires. | Flank it, or wait for the opening                |          7 |

- Introduce each enemy alone, then combine it with one familiar type in a later wave.
- Replace existing spawns; keep the section's total pressure.
- Magpie never takes scripted recovery drops. Mirror never reflects signatures or beams. Autofire must not make a Mirror encounter unfair, especially on touch.
- Every enemy needs its own silhouette, spawn warning, sound and explosion.

### 6. Visible power

- Each of the ten specialisations changes the ship, its shots or its impact in a way that can be recognised in play. Examples: piercing shots leave a thin exit flash, explosive impacts chain orange blasts and regeneration shows repair light crossing the hull.
- Each of the nine signatures gets its own screen-scale moment, up to 900 ms. All currently begin with the same surge pulse. Commander variants share the style and keep their own firing shape.
- Signature stats, duration and charge do not change.
- Signature light sits behind enemy shots. Reduced motion uses a flash-free version.

### 7. One look: painted light

The surface paintings are the benchmark. Use strong silhouettes, coloured shadows, one clear light source, atmosphere between depths and a few bright accents. Avoid uniform glow, noise and detail that disappears at play size.

- **Ships.** Rebuild every model, not just its materials: nine player hulls, the helper wing, enemies, stations, traffic, bosses and vehicles. Use the Herald's kit of skinned hulls, layered armour, intakes, ducts, guns and lit ports, so ships no longer read as stacked flat plates. The same model must hold up at play size, in the hangar and close to a film camera. Keep hitboxes, liveries and threat colours, and keep each role recognisable at play size.
- **Variety (added by Douwe, 22 December 2026).** Players should be able to tell where they are from the ships.
  - The nine player hulls stop sharing one layout. Each gets its own body plan, cockpit position, wings and engine arrangement.
  - Every enemy role comes in three makes. **Foundry** (sectors 1–5) is riveted, scorched and open to its engines. **Blockade** (6–9) is armoured, angular and uniform. **Veil** (10–14) is smooth, asymmetric and lit from inside. A make changes the shape and materials, never the hitbox, health or attack.
  - Each sector downloads only its own make.
  - Rocks, wreckage and passing traffic also belong to their sector instead of repeating one set.
- **Space.** Replace the planets, skies and rings with richer clouds, night lights, atmosphere and terminators. Each world needs its own light, not just a tint.
- **Effects.** Rebuild shots, impacts, explosions, engines, shields, smoke and debris as one family. Size and timing should show power before brightness does.
- **Surfaces.** Keep the 42 painted views. Rebuild the foreground ground, water, vehicles, weather and shadows to sit inside them. Recover shape and colour in the dark lower third, including at night.
- **Exploration (extended by Douwe, 22 December 2026).** The surface drives get the same treatment as flight, not just a repair.
  - Rebuild every vehicle as a shipyard model with working suspension, lamps and moving parts. Handling does not change.
  - Give each world its own ground, water, foreground life and weather, so a drive is recognisable with the painting hidden.
  - Give each world one large moment on the drive that the pilot passes through or under. It uses the existing route and discoveries and never blocks the way.
  - The painting's light falls on the vehicle, road and foreground at every hour, and the lower third keeps its shape and colour at night.
  - A world's surface ships together with its flight.
- **Combat depth.** Ships cast shadows on terrain and boss parts sit at different depths. Crater walls, gear teeth and ribs sweep past the edges. Heat haze and sun shafts stay outside the flight lane.
- **Colour.** Give each world one colour script across its film, orbit, combat, surface and refit view. Threat colours never change.

Update `docs/art-direction.md` with the final rules and reference frames in phase 1. Later work must match those frames.

### 8. Real 3D films

Render the opening, the films after sectors 2, 4, 7, 10, 12 and 13, and all endings live with Three.js. The existing shipyard models are the starting point. Live rendering can show the selected hull, livery, rescued crews and outcome; video cannot without many versions.

| Film                        | Visual idea                                                                     |
| --------------------------- | ------------------------------------------------------------------------------- |
| Opening                     | Kestrel shrinks against the storm; light folds and the signal reaches the pilot |
| The impossible transmission | A slow approach to a silent ship whose lights answer first                      |
| The blockade                | A carrier's shadow crosses the pilot before its hull appears                    |
| The last flash              | A city goes dark window by window                                               |
| The far side of the Veil    | The camera passes through nested folds and space turns around it                |
| The other me                | Two ships mirror each other until one moves first                               |
| The keeper                  | Vast machinery opens around something small and alive                           |
| Endings                     | The fleet, light and empty places reflect this run's choices                    |

- Storyboard each film before building it. Give every shot one subject, a reason for the camera to move and a clear scale reference.
- Use varied lenses, foreground, depth of field and motivated light. Avoid constant orbiting and camera shake.
- Match the recorded voices and existing captions. Keep Pause, Skip, story settings, both orientations, Still and reduced motion.
- **Handoff.** The last film frame matches the first Phaser frame in ship position, camera, light and colour. The camera settles behind the ship and controls fade in. Skip takes a short version of the same handoff. Boss deaths lead into the crossing the same way.
- **Sound.** Remix the existing score and effects for film: silence before scale, engines passing the camera, and music that carries into flight. The low-pass descent thins the sound; the boss entrance brings back the full score.
- Release the 3D renderer, textures and WebGL context before flight begins. Test context loss and repeated films.
- If the 3D chunk fails to load, offer Retry or Continue. Continue plays the voices and captions over a still frame, so a film can never block the campaign.

## Technical constraints

- **Core JavaScript is nearly full:** 2.09 KiB raw and 0.84 KiB gzip remain. Put rebuild code in a lazily loaded combat chunk, loaded behind the existing sector loading screen. Total JS is also close to its 2,108 KiB cap, so set an explicit new allowance for this chunk and record it in `scripts/bundle-report.ts`.
- **Assets load per sector.** Add a separate spectacle budget: at most 900 KiB per sector and 9 MiB overall. This covers new combat art; replacement planets, surfaces and ships use their existing budgets, and films have their own below. Do not raise the base allowance. The whole build is near its separate 80 MiB cap, so raise that cap to 120 MiB for the full art overhaul. New art replaces old art; remove unused files. Players download only the sectors they reach.
- **Films load on demand.** Give the Three.js film chunk its own JavaScript budget: at most 260 KiB gzip including film code. Film models and textures may use up to 3 MiB per film. Preload only the next film. Nothing 3D loads on the Command Deck.
- **Film speed.** Hold 60 fps on the baseline desktop and 30 fps on a mid-range phone, lowering film resolution before removing its subjects.
- **Size limits may move; speed limits may not.** Raise a size budget when the gain is visible and frame time, load time and memory still pass. Record each raise in `scripts/bundle-report.ts` and the PR.
- **Draw calls stay at or below 38**, with no shader compiled during play. Extend `renderBudget.spec.ts` to cover set pieces and bosses.
- **GPU p95 stays within 8.33 ms** in the standard Metal combat benchmark. Compare paired runs on the same machine. If the baseline is already above it, do not regress it.
- **Saves stay compatible.** Do not rename storage keys, sector IDs, section IDs or upgrade IDs. Open tabs on the previous release must keep working.
- **Failed chunk or art downloads** use the existing retry flow, never a half-loaded sector.
- Replace old paths outright. Leave no toggle or compatibility copy of the old bosses, backgrounds or films.

Main seams: `orbitalPassage.ts`, `flightLandscape.ts`, `bossEntrance.ts`, `battle/terrain.ts`, `battle/terrainMechanics.ts`, `Boss.ts`, `BossVisualRig.ts`, `attackSchedule.ts`, `bossSupport.ts`, `EnemyPool.ts`, `battle/signature.ts` and `scripts/shipyard`. For films: `PrologueScene.ts`, `EpilogueScene.ts`, `cinematics/chapters.ts`, `cinematics/radio.ts` and `passage/vista.ts`.

## Delivery

Each phase is one or more reviewable PRs. **A merge to `main` deploys to players**, so never merge a partly rebuilt sector.

| Phase                      | Work                                                                                                                                                                                                        | Done when                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| **0. Groundwork and look** | Baseline captures and timings, load chunks and budgets, low-pass prototype with a full-size boss, 3D film prototype and handoff. Three target frames: Cinderreach combat, its surface and the opening film. | Prototypes meet the limits. The target frames share one look and beat today's frames side by side.               |
| **1. The proof**           | The complete 3D opening. Cinderreach in full: orbit, lava run, Pyre Herald, Magpie, surface and seamless boss exit. New Vanguard, sector 3 enemies and effects.                                             | All checks below pass. The original stop for Douwe was lifted on 22 December 2026: continue through every phase. |
| **2. Fleet and effects**   | Remaining hulls, every enemy role in three makes, helper wing, stations, traffic, vehicles, shared effects                                                                                                  | The whole game uses one ship and effects style                                                                   |
| **3. Sectors 4–6**         | Three worlds, bosses, Tether pair, Sleeper; "The blockade"                                                                                                                                                  | All three worlds and the film pass the checks below                                                              |
| **4. Sectors 7–9**         | Three worlds, bosses, Mirror; "The last flash"                                                                                                                                                              | Same                                                                                                             |
| **5. Sectors 10–14**       | Five worlds and bosses; three chapter films and every ending                                                                                                                                                | Same, plus complete campaigns reaching all four endings                                                          |
| **6. Sectors 1–2**         | Two worlds; "The impossible transmission"                                                                                                                                                                   | Opening balance is no harder than baseline                                                                       |
| **7. Visible power**       | Ten specialisations and nine signatures                                                                                                                                                                     | Each is recognisable without reading its label                                                                   |
| **8. Final pass**          | Menu art, phones, performance, sound mix, screenshots, README, art and level docs                                                                                                                           | Full release checks pass                                                                                         |

A world means its orbital view, set piece, boss and surface. Run phases in order, except that phase 7 may run beside phases 3–6. If scope must shrink, cut Mirror first, then Sleeper and Tether pair. Do not lower film quality.

If the phase 0 prototypes miss the performance limit, reduce shader work, terrain resolution or film resolution first. If they still fail, stop and report the measurements; do not raise the limit.

## Checks for every sector and film

1. Capture the same seed before and after at 1280 × 720, 2560 × 1440, 390 × 844 and 844 × 390.
2. Look at every capture. With the HUD hidden, the sector must be recognisable and must not repeat another sector's composition.
3. Check shots, warnings and pickups in colour and grayscale at the brightest moment. Run `bun scripts/visual/legibility.ts` over the sector, portrait included: hulls, shots and pickups need 3:1 against the scenery around them, or 2:1 with a strong colour difference. Rocks need 1.6:1. Look at everything it lists.
   Colour stays rich. Win contrast with lighter hulls, a lit edge and a calmer flight lane, not by greying the world.
4. Run `bun run balance:bosses` for the sector on Pilot and Veteran. Median fight time stays within 10% of baseline, and deaths and hull hits do not rise beyond normal run variation.
5. Test Auto, Low, Still, reduced motion, Dim combat background, mirrored seeds, touch, Pause, resize, retry and checkpoint load.
6. Run the full verification list in `README.md`, including desktop and mobile end-to-end tests.
7. For films, capture the first, last and every key frame, plus a recording. Check voice timing, both orientations, Skip at several points, Pause, a failed download and the handoff frame by frame.
8. Compare flight, surface and film frames from the same world together. They must look like one place.
9. Attach before and after images, and film recordings, to the PR.

Automated bots cannot judge whether this feels better. Report that as unverified until a person has played it.

## Left to the builder

Shader technique, exact timing within the stated ranges, part geometry, file layout, enemy tuning, asset generation and version numbers. Follow the repo's architecture and art-direction documents.
