# Architecture Guidelines

This document describes the scene boundaries, system contracts, and coding rules that match the current Phaser + TypeScript structure in this repo.

## Scene Responsibilities

- `BootScene` and `PreloadScene` are thin startup scenes. Keep them focused on bootstrapping and startup handoff.
- `scenes/shared/startRun.ts` waits for scene registration before replacing a campaign autosave or resetting the run. Failed downloads release the launch controls. `MenuScene` and `GameOverScene` invoke it with their own one-shot action guards.
- `GameScene` starts a fresh session for each sector, retry or checkpoint load. Phaser supplies the frame delta and the shutdown and destroy notifications.
- `PassageScene` owns the escape, free flight and docking after each sector. It hands ordinary crossings to `PlanetIntermissionScene` for refitting and launch into the next sector. Undocking reuses the bay’s ship and scenery. The hull and fittings use the shared WebGL camera through launch and fade. Skip and natural completion share the same sector advance and autosave.
- `SurfaceScene` owns a visit, not campaign advancement. `surface/requiredAssets.ts` identifies essential artwork and standard-resolution fallbacks. Optional textures and sound must not gate a visit. `surface/recovery.ts` owns retry eligibility and cancellation. Progress postpones the exit prompt, never imposes a download deadline. The destination catalogue and Phaser requests share a visit signal; native module imports cannot be aborted, so ignore late results after cancellation.
- Only `src/films` and `src/shipyard` may import `three`, and only a dynamic import may reach them. `check:architecture` enforces both. `shared/filmHost.ts` owns the film canvas, its retry, the still picture for software rendering or a lost context, and the release of the WebGL context before combat needs the GPU.
- `gameScene/spectacle` holds set pieces in their own chunk, loaded with the sector behind its loading screen. `systems/flight/setPiece.ts` gives cover, ground and travel as functions of the gameplay clock, so Pause, Retry and Still reproduce the same pose.
- `shared/moduleRequest.ts` shares pending imports across visits. Use the HTTP cache for the first shared dependency check. On retry, bypass it and check the complete response before spending a fresh import URL. Only a native import rejection spends an attempt. After three rejected imports, stop retrying playback, Surface and initial flight launches. Return to the deck if the intro can no longer start a flight. One-way transitions after combat must remain retryable without reloading unsaved gameplay.
- Keep Vite’s initial imports, CSS preloads and export selectors intact. The release plugin wraps only the native import and tracks its URL per chunk, since Passage and refit can share one file. Check new static dependencies before importing their parent: WebKit can remember a failed child even on a fresh parent URL. Confirm the packaged stylesheet and shared chunk recovery tests when upgrading Vite.
- The final crossing goes to `EpilogueScene` for the homecoming and credits, then `VictoryScene` for the run summary.
- `GameOverScene` and `VictoryScene` are terminal presentation scenes. They read the stored run summary and should not reconstruct gameplay state themselves.

## Scene and System Boundaries

Start in `src/scenes/GameScene.ts`. Follow `createGameplaySession` in `gameScene/gameplaySession.ts` to see how a sector starts, runs and ends. `createPoolsAndGameplaySystems.ts` builds combat systems in dependency order.

- Keep rank gates in `evaluateUpgrades`. The bay uses `refitOptions` to offer a one-time purchase or a free swap on each completed track. Checkpoint loading validates the installed parts against the ship's ranks. The hangar and sector launch share the same hull, shield and cooldown calculations.
- Campaign and New Game+ read the selected signature from per-hull mastery on launch. Daily and Frontier use standard signatures. Repair and shield timers advance on the sector clock in `battle/refitEffects.ts`.
- Keep sector resources in the session. Bind combat events before activating the last-life wing so its first announcement reaches the HUD.
- Run the frame through `updateFrame.ts`. Only active frames advance the gameplay clock. A rival duel also holds route and encounter progress while the player keeps flying.
- Keep flyby timing and discovery eligibility in `systems/flight/sectorRoute.ts`. The landscape draws those sites and applies rewards. `systems/flight/passage.ts` projects the scenery using sector progress. Keep steering inputs out of that calculation. A resize reprojects the same route. Combat and the crossing reconstruct the same side from the sector seed. In Umbral Rook the sun sets the position of playable cover, so keep its authored path through the last shadow. The singularity’s position and size also govern shot deflection. The atmospheric swell shares the terrain schedule but never controls collisions.
- Manual saves take the sector-entry snapshot with the latest system selection and difficulty history. Never combine a live score with a reset encounter clock.
- For a one-way transition, `advanceScene` owns retry. For an ending, `endRun` commits the score and unlocks first. Phaser forwards that result to the summary and retains it across resize restarts.
- At shutdown, detach listeners and save the outgoing wing before destroying it. A checkpoint load restores its own state after this cleanup. Release the session on shutdown or destroy, even if both notifications arrive.
- The development browser harness reads the active session through `browserHarness/gameSession.ts`. Use a type-only scene import there to preserve lazy loading.

- Systems in `src/systems` should stay focused on one area of behavior:
  - `LevelManager` tracks progress, boss timing, and completion state.
  - `Battlefield` owns the current formation, local terrain and boss-fight support (`BossSupportController`) for one sector through narrow interfaces in `systems/battle/contracts.ts`. Terrain interaction rules live in `systems/battle/terrainMechanics.ts`. It may suppress ambient spawns while scripted waves and hazards continue.
  - Each sector constructs a fresh `WaveManager` with its level config and mirror direction. Section changes reset hazard cadence and queued wormholes. A life loss grants temporary relief while preserving the record of claimed events.
  - `Boss` owns the hull, movement and phase clock. `BossAttackRuntime` fires the chosen volley and `BossTintController` owns shield state and timed impact/phase flashes. A phase change cancels pending burst shots. A new fight also resets wall openings and damaged-battery shot counts.
  - `LastLifeHelperWing` creates one body per save slot. An inactive ship may be waiting to respawn, so its body stays reserved until the sector ends.
  - `EnemyPool` owns pooled enemy, bomb, boss, and enemy-bullet groups, plus shared `kamikaze`, `impact`, and `boss` collision buckets so overlap registration stays flat regardless of roster size.
  - `CollisionManager` owns overlap wiring and emits gameplay events instead of changing scenes directly.
  - `HUD`, `EffectsManager`, `AudioManager`, `ParallaxBackground`, `InputManager`, and `ScoreManager` should remain presentation or support systems.
- Prefer pushing reusable gameplay rules into systems or shared helpers, but keep scene-only flow decisions inside the scene that owns the transition.

## Shared Gameplay-Flow Contracts

- Define event names and payloads in `systems/GameSceneEvents.ts`. The typed handler map in `combatFeedbackHandlers.ts` must cover every event. `bindSceneEvents` returns the matching cleanup function.
- `GameSceneFlowController` owns respawns and the terminal transition. Pickup rules live in `systems/powerUps.ts`.
- `GameScene` currently treats terminal transitions as effectively one-way once they are committed, with one deliberate exception: a pending level-complete handoff can still be canceled if a fatal hit needs to take precedence first. Preserve that guard/precedence rule before adding new end-of-level or death behavior.
- Optional cleanup and feedback that should not block scene completion should stay wrapped in best-effort helpers, matching the existing `runBestEffort` usage in gameplay and collision code.
- Collision handlers supply a typed damage source before `Player.takeDamage` resolves the hit. The synchronous `player-death` event carries the fatal result and remains the authoritative flow transition. Shield and hull feedback share attribution without changing shield absorption or difficulty scaling.
- `systems/combatRewards.ts` is the single policy module for enemy defeat rewards (`combat` vs `contact` attribution, kill credits, close-range bonuses, secondary blasts, and guaranteed vs random drops).
- Stored preferences can merge remembered and persisted values on reload. Scores take the maximum and discovery flags accumulate. When a write fails, the current visit retains the latest ending and paint. These values still need a working browser store to survive a reload.
- `SaveSlotStorage.ts` validates per-slot entries and falls back to the legacy envelope only for missing or invalid entries. A tombstone prevents older data from reappearing. Reads never require a test write.
- Campaign checkpoints (42.4.3, 2026-12-21): keep v1 records and v2 sector starts readable by old clients. A post-combat state in the original slot would let an older build replay combat with its rewards. Instead `space-explorer.crossing.v1.0` and `.1` alternate writes bound to the current sector entry, tombstone or legacy autosave. Check the stored payload for accidental corruption, normalize it, then use the newest valid copy. After a deletion, the first crossing is written and verified before publishing a fresh deletion marker as its base. This keeps older clients from reviving a retired crossing when they reuse their fixed deletion marker. A new sector start or deletion changes the base. A rollback to 42.4.2 sees only the prior sector start, if any. Returning to the new build restores the crossing only if that base hasn't been replaced. Revisit this split when pre-checkpoint clients are retired.
- Save before requesting Passage, on contact, on return from the planet, before loading refit, after changes in the bay and at departure. The last sector restarts the optional escape until the orbit save banks its points. Orbit skips the chapter and escape. Refit skips crossing settlement. Reward identities are the existing per-run claim and passage masks and the per-hull sector mask, not the timestamp. Never restore an in-flight script or combat clock.
- Verify writes by reading them back. Surface a rejected save or changed revision immediately, keep play available and never promise the current changes will survive a reload. The revision check prevents a stale tab from knowingly replacing or retiring a newer save. Browser storage has no atomic compare-and-swap between simultaneous writers. Daily and Frontier have no saves, New Game+ has only manual saves.
- `systems/saveSlots/viewModel.ts` derives display data and chooses the most recent checkpoint. `ui/checkpoints.ts` renders the shared list and owns confirmation controls. Scene handlers recheck the selected timestamp before acting. Leaving a tab or panel discards pending confirmations.
- `RunSummaryData.deathCause` is nullable for legacy or nonfatal summaries. GameOver formats the stored source and never guesses a cause from nearby objects.

## Shared Player State and Run Summary Contracts

- `src/systems/PlayerState.ts` is the only place that should define registry keys and helper functions for persistent run data.
- `getPlayerState` returns a normalized snapshot without writing to the registry. Use `updatePlayerState` to commit related fields together. It replaces whole nested fields. Use `setPlayerState` for full replacements and `advanceToNextLevel` for progression.
- During a sector, `ShipSystemsRuntime` is the one owner of the run's current ship systems, the current main gun, the hull's home gun (`config/shipHulls.ts`), the special-gun charge and sector 3's first-swap hint. The gun, the surge, doctrine and resonance effects (`getSystemResonance`), the HUD, the touch swap key and the pause panel read them from it, and every mid-run change goes through it so the live effects (Wingman's drone and Aegis Wing intercept, Magnet, the charge draining and refilling) and saved systems stay in step. The gun and its charge are per sector and never saved. Do not copy them onto other objects.
- `PlayerStateData` is the long-lived run state used between scenes.
- `RunSummaryData` is the terminal summary contract used by `GameOverScene` and `VictoryScene`.
- When adding new terminal UI data, extend `RunSummaryData` and update the setter/getter helpers first so every scene reads the same contract.

## Expedition state

The refit log reconstructs survey and rescue entries from the active run. `systems/narrative/flightLog.ts` supplies the records shared by the crossing, hangar and victory screens. Keep presentation out of storage. The opening simulation runs only through the development browser harness.

The modules in `src/systems/expedition/` own the rules shared by gameplay and menus.

- `modes.ts` validates voyage data and defines starting equipment, UTC routes and checkpoint eligibility.
- `encounters.ts` derives a sector's remixed encounters from its immutable campaign definition.
- `progression.ts` chooses the destination for preloading and handoff. It applies the final crossing results at departure, including observations earned after the crossing started.
- `rewards.ts` decides eligibility for the extra shield and recovered drive. `records.ts` records scores and campaign completion and retires only the normal campaign autosave.


- The absence of `voyage` means a regular campaign, including older saves. Keep the original expedition seed for Retry and use the active run seed for this lap's encounters. Daily records use the UTC date of departure and the easiest difficulty flown.
- Campaign and New Game+ crossings go to the refit bay or epilogue. Daily and Frontier flights resupply directly in Passage. Only a normal campaign owns the autosave. Only campaign victories unlock New Game+.
- The Vite release build evaluates the level registry and story catalog once. It emits one content-hashed campaign JSON file with levels, flight paths, flyby sites, crossings, planet profiles, shader sources, sound recipes, chapter cues, captions, voice profiles and recording metadata. Read authored tables after boot, including the shipyard roster, weather palettes and the maximum discovery mask. The build checks table counts before emitting the catalogue and its digest. Boot fetches the complete file with integrity verification before installing any tables or starting Preload. A failed transfer or a stale response takes the same retry path. Development and unit tests resolve the same definitions directly. Use a named wall cycle for gaps shared across phases because JSON does not retain object identity.

## Data-Driven Enemy Wiring Expectations

- Tune waves, weights, hazards and bosses in `src/config/levels/definitions/`. Use `wave(atMs, type, formation, count, lane, options)` for section-relative times in milliseconds. The Veil route helper converts its leg times from seconds. The flyby schedule, patrols and discovery texts live in `src/config/expedition.ts`.
- Keep `src/config/LevelsConfig.ts` as the public entrypoint, but prefer organizing large authored datasets behind focused modules (for example types, selectors, internal helpers, and separate definition files) instead of letting one config file accumulate every concern.
- Choose the terrain, migration, support and boss ability in the level definition. Terrain art, radius and durability live in `systems/battle/scenery.ts`. Every level with a boss declares an entrance, shared by both hulls in a twin encounter.
- `combatTactics` in `config/gameplayDifficulty.ts` determines veteran spacing, formation reserves and boss tactics at deployment. A difficulty change during an attack leaves its warning and aim intact.
- Per-level music should stay declarative. `AudioManager` may interpret procedural track config, but `GameScene` should only select the current stage or boss cue from level config.
- Authored stage moments should be represented as reusable `sections` / hazard descriptors in level config. Keep `WaveManager` responsible for interpreting them instead of pushing timeline logic into scenes.
- Adding a new enemy type requires a full wiring pass:
  - Add the type to `EnemyType` and update level enemy weights.
  - Add the constructor, capacity, and player-contact behavior to the ordered enemy descriptors in `EnemyPool`. Collision registration and ordinary-enemy enumeration derive from that roster.
  - Add explicit spawn setup only when the enemy needs a special projectile pool, target, or split behavior.
  - Add a spawn handler in `WaveManager.enemySpawnHandlers` so config data can produce live spawns.
  - Wire any extra projectile or hazard pools the enemy needs during spawn setup.
- Keep `WaveManager` data-driven. It should select from config and delegate concrete object creation to `EnemyPool` instead of embedding enemy-specific scene logic.

## Coding Guidelines for Future Changes

- Prefer config changes over hard-coded scene changes when tuning difficulty, pacing, colors, or upgrade balance.
- Reuse existing shared contracts before adding new scene-local constants for events, registry data, or transition names.
- Keep scene transitions in scenes, not in lower-level systems.
- Preserve object pooling patterns (`getFirstDead(false)` / `group.get(...)`) for gameplay objects that spawn frequently.
- Add narrow helper methods only when they clarify a repeated rule or boundary; otherwise keep related logic together.
- Follow the existing TypeScript style: explicit property types when useful, small private helpers, and minimal abstraction.
- When a change affects both gameplay flow and terminal scenes, verify that `setRunSummary` and player-state updates happen before the scene transition.
- If you introduce a new system-level dependency, prefer event emission or setter-based wiring over direct cross-system mutation during update loops.

## Practical Checklist

- After gameplay-flow changes, check `gameplaySession`, `GameSceneFlowController` and `PlayerState` together.
- After enemy roster changes, check `LevelsConfig`, `WaveManager`, `EnemyPool`, and `CollisionManager` together.
- After adding terminal UI data, check both `GameOverScene` and `VictoryScene`.
- Keep `README.md` high level and update this document when the internal architecture changes in a meaningful way.

## Structural guardrails

- Keep modules small enough to read in one sitting; split by responsibility, not to satisfy a line count.
- Run `bun run check:architecture` to check static runtime import cycles and enforce layer boundaries (`config`, `storage`, `utils`, `entities`, `systems`, and `ui` never import `scenes`; `storage` is a strict leaf layer with no imports from `config`, `entities`, `systems`, `ui`, or `scenes` and is the sole module allowed to access `localStorage`; `config` has no runtime imports from `systems`, `entities`, or `ui`; `entities` never import `ui`). Type-only references do not complete runtime cycles, and lazy scene loading stays outside the startup graph.
- TypeScript checks unused locals and parameters in source, scripts and tests. Run `bun run knip` for unused files and exports.

## Flight and surface responses

- Use `shouldShowTouchHints` for shortcut labels, not to decide who steers. `hardwareKeyboardDetection.ts` observes the first key in capture, including Escape consumed by Pause. `data-keyboard` mirrors that choice for CSS. A key that reaches gameplay can take over steering; the next touch restores steering without hiding the shortcuts.
- The camera inset belongs to flight. `systems/flight/farSky.ts` projects the same seeded sky with zero inset in Passage. The distant pullback runs on displayed crossing time, independent of cuts and Skip. A held view never accrues travel.
- An impact releases Arcade and the simulation together. Phaser’s delta history is flushed for one smoothing window on release. Ordinary mid-flight frames keep the normal timestep policy.
- The active terrain interaction owns contact, shielding and charge. Only the resulting light reaches the weather shader. Keep the forecast and lighting out of hit tests. Portraits have no active encounter.
- `config/recognition.ts` supplies the three recurring signals to the flight and trail catalogues. The visit owns the lamp time. Audio follows the same beat at the ambience cadence and never queues a delayed answer across a pause. The second shelter uses the current campaign’s ferry result. Atlas visits do not infer a rescue.
- Before a landing the catalogue supplies a shared outcrop with colour indices and a palette for each world. Build shoulders at strip creation and leave the centre height on the physics sampler. Preserve the 2D route for skimmers, Low and pressure at entry. Ground effects that carry gameplay information must survive that fallback.

## Maintainability scorecard

- A gameplay startup path should be traceable through at most three primary modules.
- Runtime factories return owned objects; they do not mirror an owner's private fields through getter/setter bridges.
- Pure decisions use `resolve` or `select`; construction uses `create`; listener attachment uses `bind` or `register`; teardown uses `destroy` or `dispose`.
- Tests prefer typed scenario harnesses and observable outcomes over direct private-state mutation.
- Extract a module only when it separates a domain responsibility, reduces dependencies, or enables a materially simpler test.

## Surface exploration

- `surface/requiredAssets.ts` selects the required sheets for a drive or Atlas film. `SurfaceScene` queues them and owns fallback, transfer of shared textures across a cut, and release. Keep optional textures such as terrain normals out of the required set.
- The crossing sleeps while `SurfaceScene` owns the landing map and visit. Recall wakes the same crossing, including Solenne before the finale. Bay visits return to refit. Only leaving the bay advances a campaign sector.
- The lazy destinations catalogue carries regional water settings, named shader world IDs, sky, landscape, terrain, shadow and landmark shaders alongside the world data. The Vite build checks those tables before emission. SurfaceScene verifies the asset with Fetch integrity before installing the tables.
- `config/regions.ts` defines the three regions, local weather and hidden log for each world. The combat exit passes elapsed forecast time and the visible nebula’s travel and opacity to the crossing. Only forecast time continues to the landing picker. Each scene recreates the seeded model with its own latitude and clock. The landing marker stays at the base latitude as weather drifts around it. Still mode keeps manual time selection. List serializable planet tables in `config/destinations.ts`. Vite derives the lazy JSON and the empty production exports from those modules. Each module name matches its file. Export tables only, with distinct names. The current UI layer owns completion of the film or driving import. A late result cannot attach to a replacement layer. A failed transfer offers retry or return. Development and unit tests import the same source data directly. Keep surface data reads inside the scene boundary.
- `systems/exploration/forces.ts` samples the terrain-relative fields on the rover physics clock. A positive gravity value pulls towards the floor. Crossing Omega’s midplane reflects both local height and velocity. `Rover.inverted` selects wheel contact, while `turn` drives the picture, lamp and shadow. Keep camera size, motion settings and rendering quality out of the equations. `Journey` evaluates local invitations with the same movement rules as the Journal. A natural find and its echo share a single secret bit.
- `systems/exploration/landing.ts` defines the flight timeline and ramp geometry. The ship and the rover use the same local ramp coordinates. Only the mechanism reverses when boarding. The environment follows its own advancing clock. On Recall a separate lift clears the ground without moving the landing site. The flight controller owns playback, audio and teardown. Terrain construction lives in `terrainMesh.ts`, separate from camera and light updates in `relief.ts`. Keep cinematic travel out of rover physics, discovery credit and lap distance.
- A landing loads the selected painting and one motion atlas for the world. `surface/plates.ts` prefetches the next painting and binds the adjacent pair on a live frame before retiring the old texture. `light.ts` keeps ambient actors aligned with the same transition. `config/firmament.ts` renders into one texture shared by the landscape, wet terrain and skimmer reflections. A failed prefetch retries after 1, 3 and 9 seconds while the painting is needed. A new route or a browser online event resets that delay. A streamed bitmap stays open for WebGL context restoration until eviction or exit. The same downloaded bytes feed the image fallback. SurfaceScene releases all three region keys on shutdown. Camera framing uses the nearest landing independently of the current region.
- `atlasFilm.ts` owns film input, playback and cleanup. Films use the common landscape code and do not construct driving controls, physics or a discovery ledger.
- `expedition.ts` assembles an interactive visit and connects actions. `visit.ts` resolves inputs by mode and owns the static panel hold. `expeditionFlight.ts` handles landing, celebrations, recall and departure. The flight controls and menus share one paused canvas. `expeditionFrame.ts` advances the simulation, forecast and scenery and passes one reused frame to the renderer. Still mode keeps the visual weather snapshot fixed. Repaints never step the rover. `fieldMenus.ts` controls the Journal, panels, photographs and instruments.
- `fieldSurvey.ts` applies interactions. The HUD and the action button consult `systems/exploration/guidance.ts`. Presentation belongs in the dashboard, notices and panels. `systems/exploration/discoveryLedger.ts` separates permanent memories from per-run claims and commits equipment choices. `fieldLog.ts` renders the score and `departure.ts` presents the equipment choices and Homecoming. Only the boarding finale continues to departure.
- `survey.ts` owns the 20,480-unit circumference, coordinate wrapping and shortest offsets. The rover accumulates signed travel separately. `journey.ts` owns the lap, optional echo moves, wonder steps and boarding range. Each wonder occupies one span on the road. It mirrors movement steps on a westbound approach and keeps completed steps for the visit. Only signed travel counts towards the circuit. Reversing unwinds progress. Reviewing a restored station and listening at a sight leave the vehicle in place. World3D shifts the far strip at chunk boundaries. Both quality paths sample the same periodic profile.
- `SurfaceScene` plans texture sheets for each visit and film. The Journal reads illustrations separately. Keep projection and scoring independent. `surveyLights.ts` uses current claims for collectible glints, while lasting changes use the Journal.
- Author long grades as `shelves` on a trail, with a smooth rise and fall, a signed height and optional damping of the smaller hills. Set `range` to enclose the lowest and highest reachable surface, including waves and mechanisms. The same profile supplies axle heights, the World3D mesh, shadow samples and the fallback. The two-row ground texture stores unsigned height biased by 1024 in red and green at 1/32-unit precision, with the appropriate horizon slope in blue.
- `unprompted.ts` owns the timing of optional visitors, tracks, clearings and showers. Its seed is independent of the radio. A visit can have one of these moments at a time. They yield to crew, active guides, Night Letter discovery and wonders. They never call the discovery ledger. Surface shaders and existing sprite pools present the response.
- Sculpt shorter rises with `crests` in the existing trail definitions. All terrain paths share the profile, including flat landmark footprints. `WonderMotion` is stepped only by the rover and reset on relocation. Its single wave profile feeds contact, shadows and the ground shader. Gearhaven and Hive Lathe sample the same counterweight heights for wheel contact and bridge rendering. Use the existing discovery flags for lasting changes. Clock and camera effects may read the physical response but must never advance it. Trail effects use the existing particle atlas and field clock. `guidance.ts` owns roadside range checks. Landmarks and minerals record on contact. A completed echo and a slow approach to the secret share one claim. Automatic finds respect active captions. The optional sweep can guide the pilot or answer a wonder or creature.
- `encounter.ts` coordinates a two-voice exchange with a 14-second landscape event. It uses the visit clock, the existing notices and the shared voice mixer. `memories.ts` builds the optional Journal album. Viewing a memory has no effect on rewards.
- `systems/exploration/frontier.ts` schedules local events and reads the current campaign’s convoy and wreck records. `skyTraffic.ts` owns the bounded sprite pools. The Journal can remember multiple outcomes, but it never chooses a rescue outcome for the current flight.
- `Visitor` owns when the living wonder of a world appears. Each world has its own module in `scenes/surface/wonders/`, with a tempo, a view and a song, and its shader in `config/wonders/`. `wonder.ts` requests only the module of the current world, retries it on a later landing, and lets the ship set out without it. The view publishes its light as `light.aura`. Ground, plants, vehicle, wildlife and music read that and never the visitor itself. `framing.ts` is the one place that knows how far the picture rises on a hill. Anything that should look steady on screen must be smoothed in that frame.
- `fieldSurvey` passes deliberate sweeps and live driving time to `Visitor`. Only an uninterrupted quiet approach after a call can earn a reply. The `bonds` journal is separate because older builds reject `visitors` masks above seven. Poses and replays never earn replies. `SurveyTools` chooses an optional sight without setting a pin, changing the album or advancing a chapter. `guidance.ts` keeps nearby actions in charge of the button.
- `wildlife.ts` reuses the active planet’s atlas. Each pooled animal has one `Companion` pose. Relative offsets follow the landscape clock and stay continuous across longitude wrap. `SurveyTools` owns the guide bearing independently of the animal’s heading. Casual companions make one staggered departure at rest. Signed travel or an explicit guide call brings them back. Scripted escorts, boarding and first encounters keep their own rules. A missing wildlife sheet falls back to a small light from the particle atlas. `shadow.ts` projects each vehicle onto a bounded terrain strip using the selected sprite frame.
- `systems/exploration/fieldTrip.ts` tracks the closest approach to the centre of a weather front. Coasting or slowing down at the centre claims the station. Each world defines its own front and story in `config/surfaces.ts`. `weatherFront.ts` samples the wind, shelter and restoration once per simulation tick. The local sample drives vehicle forces, weather and sound. The Journal reads the regional value so taking shelter cannot clear a distant front.
- `systems/narrative/returnFlight.ts` derives surviving crew, musical parts and fleet density from existing run history. The hundreds of distant craft are decorative GPU sprites. Keep them out of the physics pools and the scoring ledger.
- `systems/exploration/terrain.ts` supplies elevation to vehicles, scenery, foundations, the Phaser World3D renderer and the 2D fallback. Rendering quality must never alter placement, score or handling.
- `config/sights.ts` defines a viewpoint, repair site and listening spot for every world. `systems/exploration/sights.ts` owns the independent, local three-bit album. Keep these out of the discovery mask, score, ship unlocks and ending logic. `sightPanel.ts` presents the photo and repair controls. Listening plays the local chord and records the third sight in place. The Journal uses the same longitudes for markers, hit testing and bearings.
- `soundscape.ts` owns the current location, weather and vehicle sources. Keep the environment and engine buses separate from cinematic SFX. Update filters at control rate and release recordings on exit. The shared context handles suspension and voice ducking.
- The Journal and driving HUD use `systems/exploration/journal.ts` for physical markers and optional navigation. Atlas bearings start at the first landing. Live visits use the actual approach and time. Both use the same step positions and habitat formula in `survey.ts`. The scanner follows the local action. An explicit Journal selection keeps its own bearing when that action belongs to a different subject. SurveyTools ties each guide flight to its original pin and tracked sight. The open Journal owns its own return position and restores the control that opened Sights. Unlocks use `journalGoals` in `config/discoveries.ts`. `SurveyTools` owns the current encounter, scanner and one 30-bit exploration mask per planet. The low three bits of each memory record describe the encounter region. Bits 3–5 mark arrival and the two Lark outcomes. The append-only echoes in higher bits unlock crew reactions in Memories. Existing relays retain their recording credit. The optional Remember view action saves one capped JPEG of the game canvas per world in browser storage. The album falls back to the landscape when storage is unavailable. Reward eligibility derives from completed planets.
- Night Letters use a separate one-bit journal for each planet. The drive clock in `nightSky.ts` counts stationary time independently of ambient animation. Only a first find writes progress. The Journal creates one small canvas when Memories opens with a known letter. Its drawing vanishes with the page. A landing allocates no constellation texture. Each voice in the optional destinations catalogue includes star positions and the index of one local sight. The Journal previews that sight through the existing map and keyboard selection. Only Track sight changes the active bearing. Neither elapsed time nor a campaign claim can unlock a letter on another world.
- Discovery indices in `config/discoveries.ts` are append-only. The Atlas preserves the original five discovery bits per world. The regional save stores the station in bit 0. Bit 1 preserves an older secret and the landing it unlocked. New secrets use a separate one-bit-per-world record so a v34.0 tab can still read and write the regional save. Both formats map to one Journal record. The local Horizons record adds trail, wildlife, circuit and return flags plus two additional landing sites. Only the eleven discovery bits enter a campaign claim. Story and skill bonuses use separate per-world masks. The shared Atlas chapter derives completion from the recording, wildlife, wonder, restoration and homecoming. Oriole requires recordings and wonders. Aurora requires recordings. Zenith rewards all eleven field records on every world. Sights and available landing sites remain independent. Run-specific claims in player state control score and credits independently. Checkpoint restoration must preserve both claims and the selected one-sector kit.
- `systems/exploration/rewards.ts` owns the score schedule and credit adjustment. When loading a pre-v26 run, freeze the original schedule on worlds with claims. Keep the two 100-credit awards independent of the score schedule. `config/pressure.ts` applies the capped loadout response once per sector. Keep Daily, Endless, Explorer, opening sectors, warning durations and hazard relief unchanged.
- `FlightAudio` plays local clips through the shared effects bus. Stop the cinematic channel when leaving or skipping a scene. Audio loading never delays progression.

## Runtime performance adaptation

- The gameplay session binds render interpolation before it creates attachments. Arcade motion stays authoritative. The scene applies visual offsets in PRE_RENDER and restores positions in RENDER. The engine flame and follower lights sample that same pose in PRE_RENDER. Keep aiming, damage and saves outside this window.
- The game still targets ES2020. TypeScript emits field assignments to avoid a property-definition helper on every field. Avoid defining instance fields that shadow an inherited accessor.

- `RuntimePerformanceBudget` is the single owner of adaptive visual pressure. Auto samples active flight, passage and surface frames. Low keeps the baked profile.
- Adaptation may change particle quantity, projectile-trail cadence, secondary effects, bloom, the dynamic light budget and WebGL resolution. It must never change simulation delta, physics, firing cadence, damage, encounter timing, or input behavior.
- Pressure changes use sampled windows and asymmetric recovery hysteresis. Do not react to isolated slow frames, tab restoration deltas, pauses, or debugger stalls.
- `renderResolution.ts` owns the WebGL target and projects the camera only during drawing. Keep camera scroll, layout, HUD hit areas and physics in logical pixels. Select detailed ring and horizon textures using backing dimensions when loading the scene.
- Auto allows up to eight lights regardless of input method. Reduce bloom before lights and restore baked brightness when the light budget reaches zero. Explorer, Pilot, Veteran, Elite and Nightmare in the difficulty menu control gameplay separately.
- Browser performance evidence should record canvas backing/CSS dimensions, device-pixel ratio, the active adaptive pressure level, effect-event counts, particles, bodies, tweens, and update/render-submission cost.
- The browser harness is development-only instrumentation. Keep its dynamic import behind `import.meta.env.DEV` so diagnostic APIs and probes are excluded from production bundles.

## UI layers

`src/ui/ui.css` collects the shared styles. SurfaceScene loads its own shared field styles, HUD, driving controls, Atlas, panels and cinematics with the lazy scene. Load tokens, shared components and then screens. Keep each screen’s responsive rules with its styles or in its adjacent layout file. The menu and refit layouts load after their components.

- `controls.css` owns keyboard focus, pressed states and forced colours. Keep the cyan marker distinct from teal selection. Limit translucent secondary fills to the Command Deck.
- `panels.css` owns modal surfaces, sheets, frames, tabs and headings shared by several scenes.
- `settings.css` owns both settings forms. Use the menu and pause modifiers for spacing. The form’s available width determines how many sliders fit.
- `star-chart.css` and `radio.css` are shared components. The game reads the reserved radio corner from CSS on resize, keeping layout measurements out of the steady frame loop. Keep the crossing, epilogue and credit layout in `cinematics.css`.

The architecture check flags missing or repeated stylesheet imports. Run `bun run format:check` for CSS and TypeScript. Check focus order, touch targets and slider visibility in both settings forms, especially on short landscape phones.

## Flight rendering

The shipyard owns the material encoding and the 4× colour and surface exports. Keep those paired with the lighting additions installed in `shaderWarmup.ts` before the first lit quad. After validating individual shipyard sheets at preload, `packShipyardCombatAtlas` packs the permanent non-boss sheets into one shared `2048×2048` colour and normal atlas so lit combat sprites batch together while preserving per-ship texture keys and logical sizes. Boss entrances use temporary images while the combat body is disabled. At handoff the live hull uses a 72 × 40 Arcade body scaled with the ship. Armour changes and recoil keep that footprint. Boss wind-up and recoil follow gameplay time. Fragments and secondary flashes use the effects update so they can finish during a respawn or sector transition. Pause freezes that update.

The session owns `EffectsManager`, including the engine flame, light subscription, emitter, flash, and ephemeral overlay pools, and the pending camera pulse. The HUD renders bars, plates, pips and score digits from cached 2× sprite textures (`hud-chrome` and `hud-digits` in `systems/hud/hudSprites.ts`), and pause/swap artwork renders from cached 2× sprites in `systems/input/controlKeys.ts`. Pointer ownership, drag state and listener cleanup stay in `MobileControls`.

### Weather

- `config/flightPaths.ts` owns each world’s daylight channels, crossing tint and weather. Cap exposure at the brightest channel’s remaining headroom before packing the tint. The campaign catalogue holds the shared orbit profiles, sprite references and formation sizes in `fleetCatalog.orbit`. `scripts/renderWeather.ts` uses the same offline noise and WebP tools as the planet bake. The left tile carries the base relief and the right tile carries emission.
- `systems/weather/forecast.ts` uses an independent seeded clock. Its renderer projects the tiles between the disc and the front rings, in the same orientation as the sun. The active flight owns one atlas. Its crossing and refit reuse that texture. Missing weather leaves the original planet visible.
- Keep effects off the combat plane. Low quality, reduced motion and sustained pressure suppress lightning. The campaign formation clock governs ion interference independently of the renderer. Still mode freezes the field. Measure frame pacing and draw calls with a fixed seed before and after a weather change.

## Fleet Command

- `config/fleetCatalog.ts` gathers authored flight, equipment and opposition data into the existing campaign download. Keep its values serializable. Only read them after Boot populates the catalog in production.
- `shipyardFor` always retains the Vanguard for rivals. Load the selected alternate separately from the permanent atlas so it can be replaced without disposing shared texture sources.
- `shared/pausedCanvas.ts` suspends rendering behind static menus. A touch pause allows one frame for the HUD to hide. Scene teardown and exit actions release the hold. Hit-stop and respawn stay on their own clocks.
- Formation timing and orders belong to `formation.ts`. Mine placement, parasite tethers and decoy flares live in `WingSpecialists.ts`. Keep companion positions in flight coordinates and fire from the actual drone.
- `ShipSystemsRuntime` owns the signature meter. The control only buffers input. `Battlefield` advances the effect on the gameplay clock and cancels it on death. Command ships use the same encounter pressure checks, bullet pools and tactical overlay as formations.
- Hull selection on the menu sets the next run's default. Refit changes use the active run registry. Unlock flags and per-hull cosmetics are local preferences, independent of the run's save slot.

## Campaign story

`src/campaign.ts` holds the live tables shared by the build and Boot. Match each key with its module and export in `scripts/checkCampaign.ts` so Vite supplies an empty container of the right kind. Boot fills those references after integrity verification, then publishes the levels with their original nested music. The packaged test compares both JSON catalogues with the authoring data.

Each sector creates a `CampaignDirector` from its checkpoint. It handles crew trust, the Halcyon repair, Korven, Veyra and calf rescues. Combat reports events and applies their immediate effects. The director writes only changed fields through `updatePlayerState`. A new run resets these decisions. An older save with no repair flag is eligible once if it rescued Halcyon.

`systems/narrative/dialogue.ts` selects the takes for a crossing before computing its timing. `systems/narrative/epilogue.ts` orders the shots and crew replies. The scene handles staging and playback. The finale, victory summary and next voyage share `resolution` in `systems/narrative/consequences.ts`. It reads only this run’s story flags and restored worlds. The last two signals give optional crew updates and points. Only a story victory replaces `space-explorer.lastFlight.v1` in browser storage. A New Game+ voyage freezes that small record at departure.

The receiver presents one line at a time. Combat gates new calls, while the caption can yield its corner independently of playing speech. The shared audio context handles pause and visibility. Chapter films own the cast and use the same timed dialogue player as the prologue. Skip returns focus to steering.

`PassageScene` coordinates escape, flight and docking. The contact layer owns approach geometry and dwell time. A single reward function records each discovery. The crossing, epilogue and victory screen read the same resolution in `systems/narrative/consequences.ts`.

## Flight coordinates

- `utils/flightFrame.ts` uses the full width through 16:9 and for all windows up to 1280 px wide. Wider aspect ratios transition to a centred 1280 px field at 21:9. Ordinary formations use a central span from `encounterWidth`. Use `getCombatBounds` for the zero-based physics world, waves, bosses and objectives. Use `getMovementBounds` for the pilot, projectiles and hazards. This extends up to 80 px into each visible flank, so world x can be negative. Use `getHudBounds` for fixed controls, which include the screen inset.
- Only inset combat areas use lateral braking. `flightModel.ts` limits outward momentum and input using the same edge pressure that drives the glow. Steering back and flying along the edge remain available. Arcade world bounds catch exceptional movement such as large frame steps.
- `gameScene/flightViewport.ts` sets one full-canvas camera over the centred world. The scenery extends into negative x on the left. Include the camera origin in sky projections, culling and star optics. In crossings, the pilot moves in screen space. Use `flightX` for signal and escape bearings so objectives stay within reach.
- `shared/panorama.ts` draws distant traffic from existing textures. It has no bodies and uses a separate seed. Freeze travel with Still and shed secondary traffic under pressure. Keep the gravity lens and its forces in the same coordinate system.

## Draw-call budget

Measured in Chrome on Apple Silicon (v1.29.1), every extra batch inside the scene pass costs GPU time, and a frame that misses its slot holds the display at 30 fps for about half a second. A busy frame went from about 100 draw calls to about 34 by following these rules:

- A lit sprite cannot share a batch with a different texture. Permanent non-boss shipyard sheets share a single runtime atlas (`shipyard-combat-atlas`), and gameplay sprites take depths from `utils/drawOrder.ts` so sprites with the same texture stay adjacent in the draw order.
- Switching between `Graphics` objects and text breaks the batch and incurs per-frame triangulation. Keep HUD chrome, score digits, control keys and repeated warnings on cached 2× sprite atlases, and keep remaining HUD text labels together above them.
- A filtered object renders its filter passes even when it draws nothing. Hide it while it is dormant.
- Phaser compiles one sprite shader per number of textures in a batch, on first use. `warmGameplayShaders` compiles them all behind the loading screen; a new shader family that first appears in gameplay belongs there too.

These rules are enforced. `tests/e2e/renderBudget.spec.ts` plays sectors 5 and 9 with autofire on and fails if any frame issues more than 38 draw calls or if any shader compiles during play. The counts come from `renderStats` in the browser harness, which wraps the WebGL context. Raise the budget only with a measurement that shows why.

To measure frame pacing by hand, run `bun scripts/perf/profile.ts --level 9 --seconds 60`. It starts its own dev server, plays the sector with autofire on, and prints frames over 20 ms and 33 ms plus draw calls per 5-second window. Add `--phone` for a 390×844 touch screen at 3× density and `--throttle 4` to slow the CPU four times. It runs headed so frame times come from the real GPU; headless frame times are meaningless. Results and method are in `performance.md`.
