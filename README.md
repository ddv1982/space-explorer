# Space Explorer

A 2.5D arcade space shooter built with [Phaser 4](https://phaser.io), TypeScript and Vite. Follow the missing survey ship Kestrel across **14 worlds and 42 flight paths**. Bank through a patrol and watch the rings recede behind your ship. Between battles, follow strange signals, meet a choir of luminous rays and bring the lost fleet home.

[**Play Space Explorer**](https://space-explorer.net) · [Release history](https://github.com/ddv1982/space-explorer/releases)

[![Space Explorer v13.0.0](https://img.shields.io/badge/game-v13.0.0-38bdb7)](package.json)
[![Quality Gates](https://github.com/ddv1982/space-explorer/actions/workflows/quality.yml/badge.svg)](https://github.com/ddv1982/space-explorer/actions/workflows/quality.yml)
![Node.js](https://img.shields.io/badge/Node.js-26.x-43853d)
![TypeScript](https://img.shields.io/badge/TypeScript-7.0.2-blue)
![Phaser](https://img.shields.io/badge/Phaser-4.3.0-green)
![Vite](https://img.shields.io/badge/Vite-8.4.2-purple)
![Bun](https://img.shields.io/badge/Bun-1.4.5-f9f1e1)
[![License](https://img.shields.io/github/license/ddv1982/space-explorer)](LICENSE)

## Screenshots

[![An ark crossing the aurora over Lumen Gate](docs/screenshots/first-light.webp)](https://space-explorer.net)

### A Universe That Remembers

| Choose an expedition | Storm over Mira Shoal |
|---|---|
| ![Daily Expedition, Endless Frontier and New Game+](docs/screenshots/expeditions.webp) | ![Elara’s transmission from a hurricane on Mira Shoal](docs/screenshots/mira-shoal.webp) |

### Between worlds

| Kestrel’s last transmission | Exploring Prism Drift |
|---|---|
| ![Kestrel approaching the fold at Lumen Gate](docs/screenshots/prologue.webp) | ![Flying alongside rays above the crystal shelf](docs/screenshots/crossing.webp) |
| ![A close view of the docking ring](docs/screenshots/docking.webp) | ![The homebound fleet at Omega Spire](docs/screenshots/homebound.webp) |

### Three routes through Gearhaven

| Cloud tops | Ring crossing | Outer moons |
|---|---|---|
| ![Rotating cover over Gearhaven](docs/screenshots/sector-4-lance.webp) | ![Dodging a gunship volley across the ice plane](docs/screenshots/ring-crossing.webp) | ![A shipyard beside the outer moons](docs/screenshots/outer-moons.webp) |

### Across the campaign

| | |
|---|---|
| ![Command deck at Lumen Gate](docs/screenshots/menu.webp) | ![Plasma rising from the solar forge](docs/screenshots/prominence.webp) |
| ![A violet prism and transport at Korra Vale](docs/screenshots/korra-vale.webp) | ![Scatter over Cinderreach](docs/screenshots/sector-3-scatter.webp) |
| ![The first boss, Pyre Herald](docs/screenshots/first-boss.webp) | ![Fractured carriers near Bastion Fall](docs/screenshots/graveyard.webp) |
| ![Moonrise during the eclipse at Umbral Rook](docs/screenshots/umbral-rook.webp) | ![A Shepherd protecting its wing above Hive Lathe](docs/screenshots/hive-lathe.webp) |
| ![The violet rings of Vesper Nine](docs/screenshots/violet-rings.webp) | ![A fleet skirmish in the gravity well near Omega Spire](docs/screenshots/eventide.webp) |
| ![Hive Maelstrom over the foundry rings](docs/screenshots/hive-maelstrom.webp) | ![The refit bay and preview of the next approach](docs/screenshots/refit-bay.webp) |

### Beyond the Veil

| Shattered Crown | Mirror Sea |
|---|---|
| ![The broken capital over Aurelia’s rings](docs/screenshots/shattered-crown.webp) | ![Splitting shots over the crystal shelf](docs/screenshots/mirror-sea.webp) |
| **Leviathan Migration** | **First Light** |
| ![A pod of Leviathans crossing Nacre’s rings](docs/screenshots/migration.webp) | ![Solar collectors opening over Solenne](docs/screenshots/solenne.webp) |

## Quick start

Use Node.js 26.x and Bun 1.4.5. CI and the Vercel project use Node 26 as well.

```bash
bun install
bun run dev
```

Open `http://localhost:5173` in your browser.

## Controls

| Input | Action |
|-------|--------|
| Arrow keys / WASD | Move ship |
| Space / Click | Fire weapons |
| Q / Swap button | From sector 3: switch to a special gun while its charge lasts (Lance → Scatter → Seekers → Lance) |
| Enter | Launch a new run from the title screen |
| Enter during a cinematic | Skip the intro, chapter or escape, dock, jump to credits or skip credits |
| R / Keep flying | Make another pass when the docking countdown appears |
| Esc / Pause button | Pause (closes the settings sheet on the menu) |

The ship starts moving immediately and builds to 800 px/s in half a second. Reversing from full speed takes half a second to cancel your momentum and another half to reach full speed in the opposite direction. Release the controls at full speed to coast about 800 pixels over 2 seconds, or steer against the drift to bleed momentum smoothly.

For small corrections, tap a direction. A 100 ms tap from rest moves the ship about 19 pixels. Longer presses blend into the familiar glide. No modifier key is needed.

Use Tab to move between controls, arrows to navigate upgrade cards, and Enter to buy or continue.

On touch devices, drag anywhere to fly: the ship follows your finger's movement and the main gun
fires automatically. Pressing a key on a hardware keyboard hands steering and firing to the
keyboard, and the next touch hands them back (tap-to-pause stays available). From sector 3, a swap
button under the pause button switches guns and shows the special-gun charge. Both buttons also
accept mouse clicks on desktop and hybrid devices; gun switching appears only when it unlocks.

The refit bay after sector 2 opens with a short [SPECIAL GUNS ONLINE card](docs/screenshots/special-guns-card.webp) that explains the selected ship’s home gun, the
swap key and the charge. In sector 3 the swap is pointed out until you first use it: a
`Q  SPECIAL GUN` label beside the HUD charge bar on a keyboard, and a pulsing ring around the swap
button on every device.

Autofire is set in SETTINGS (menu or pause panel). Touch flight autofires by default; turn it off
to fire only while your finger is on the screen. Keyboard and mouse play can turn autofire on, so
the gun fires without holding Space (it fires exactly as fast as holding Space would). Screen shake
can be turned off separately. Choose **Background → Glide** for slow orbital travel or **Still** to hold the scenery in place. Both settings work from the menu and while paused. Systems requesting reduced motion start with Still and screen shake off. Discovery stations and hazard warnings stay active in both modes.

Phones and tablets
play in both portrait and landscape; on phones, portrait gives the longest vertical read on
incoming threats.

## Game overview

### Core loop

```text
Menu → Prologue → Combat → Optional chapter → Free flight → Hangar → Next sector → … → Finale
```

- Watch the last planet drop away as the next world grows on the horizon
- Fight through patrols, hazards and bosses while exploring drifting ruins and stations
- Lose HP on hits, but continue the run while you still have remaining lives
- Respawn after death if lives remain
- Spend score as credits between levels to upgrade your ship
- Reach the end of the campaign to trigger the Victory flow

### Expeditions

**New Run** starts the original campaign. Open **Expeditions** beside Settings for three other ways to fly. Each keeps separate local bests by difficulty and leaves the campaign autosave intact.

- **Daily Expedition** sends everyone through the same three consecutive sectors with a pre-equipped ship. The route changes at midnight UTC. Retry keeps the original date and route. Enemy reactions and loot can still vary.
- **Endless Frontier** starts in sector 4. Each crossing repairs up to two hull points and restores one shield if you have fewer than two. Fly past Solenne to loop back to sector 3 with a new sky. Pressure builds over the first fifteen legs. Daily and Frontier runs have no checkpoints.
- **New Game+** unlocks when you reach the campaign victory screen in this version. Launch with a gilded ship and Surge Core. Look for alternate Kestrel logs, marked fighters and new combinations of boss attacks. Save manually from Pause.

### Between battles

**New Run** opens with a skippable transmission from Kestrel. Retry and saved runs return straight to combat.

After each sector, the camera moves behind your ship for a peaceful 42-second crossing. Steer with the arrow keys, WASD or a drag. A musical phrase grows clearer as you approach a contact. Investigate both contacts to earn 350 points and credits each and one extra shield on your next launch. An unexpected detour can open on some routes.

Choose **Dock now** at any time or **Keep flying** during the last eight seconds to revisit a missed encounter. Each discovery pays once per run. Escape or Pause freezes the crossing. Still keeps the camera fixed and replaces the warp with a fade.

In the hangar, open **Flight log** to reread the survey clues and crew reports you earned. Your existing local checkpoint holds the discoveries. On Normal, **Tune drive** at Lumen Gate lets you trade one starting hull point for a 12% shorter firing cooldown during sector 2. You can switch back before launch.

Inspect your ship while the service drones work. Purchases change the markings and equipment on the ship. Continuing saves the refit and your discoveries in the autosave slot. Your log changes who flies alongside you and how the expedition ends.

### Exploring in flight

Each new run picks one of three approaches per sector. The refit bay previews the next approach. The timing of passing ships, storms and other events varies with the run seed. Retry or load a checkpoint to replay the same route. No waypoints are required. Steering moves your ship while the horizon stays independent of your controls.

The sector keeps advancing as patrols follow you. Watch fighters bank into pursuit and gunship turrets track across the lane. Divers pitch forward when they commit to an intercept. An opening bomb bay or a spreading pair of lance rails gives you a moment to move.

Follow the three lights and their matching notes. Passing close to a station reveals part of Kestrel’s story and earns 250 points and credits once per run. Each sector has three possible discoveries. You can fly straight past any of them. The refit log and checkpoints remember what you found.

### A Universe That Remembers

Kestrel vanished six days ago. Today you receive a weather report in the captain’s voice, dated tomorrow. Listen for the same three notes in Mira Shoal’s storms and Vesper Nine’s aurora.

Eight skippable sequences follow the search. **Settings → Story** offers English voice acting, portraits and captions (**Full**), captions alone (**Text**) or a direct route through the campaign (**Off**). Combat calls wait for a clear corner. New Game+ reveals different transmissions. Daily and Frontier bypass the story. See the [campaign guide](docs/story.md) for the full story and all four endings.

The [14-sector campaign plan](docs/campaign-v10.md) tracks nine voices across the journey. Hear Kestrel’s damaged radio open into a clear live channel at Ilyra. All 139 lines have locally hosted recordings, including the 18 new calls in A Living Universe. Adjust **Voice Volume** independently of music and effects. When the caption would obscure your ship or a hazard, it moves out of the way while the voice continues. Urgent calls play next if they are still timely. No ElevenLabs account is needed to play.

- **Korven** can appear in sectors 3, 6, 9 and 11. A wounded interceptor can break away and return. Defeating Korven ends the pursuit for this run.
- **Halcyon, Peregrine, Meridian and Orison** can return if you escort their transports. Halcyon can restore one hull point in sector 7, once per run. Saving and loading preserves that repair. Fly close for 1.2 seconds to help Veyra restart her drive during Gemini. Without cover, she needs a tow from Peregrine or must withdraw.
- **Ice and wreckage** absorb hostile fire. Three hits early enough in a pass set off a burst that catches nearby enemies. Keep an eye on the colour of the cover.

### Planetary weather

Watch the eyewall rotate faster than the outer clouds on Mira Shoal. Two cloud decks shear past each other on Gearhaven. Plasma arches rise above Solenne. An ion front warning gives you 1.8 seconds before enemy wings lose coordination and shield links for 3.2 seconds. A world's weather follows the planet through the crossing and into the refit bay. It never pushes the ship or changes collision geometry. Select **Still** in Settings for a steady view.

### A living battlefield

- **Change your rhythm.** Campaign patrols remember one pattern from your last sector. If you stayed wide, try the middle. If you relied on Seekers, watch for a brief violet decoy. Weaving, close passes and keeping your distance also change the next interception.
- **Leave a way out.** After a leader falls, a guard may cut its engines. Give it room while the mint strip runs down. A pilot you let go can come back to cover a convoy. A wounded Korven can offer the same choice in sectors 9 and 11.
- **Listen for two calls at Bastion Fall.** The gold school ferry Lark and the blue transport Meridian need cover on opposite sides. You can save either, both or neither. Stay alongside each for 1.2 seconds. Every rescue and discovery is optional.
- **Make use of the weather.** Fly into a storm belt or the shadow of a station to break pursuit. At Omega Spire the lens pulls patrols off course. In the campaign, shattering a large asteroid or a rock that blocks shots can catch nearby enemies.


- **Break the interception.** Squads watch which side you favour, then commit to their course. Reverse after they turn. Damaged wingmates seek cover and a surviving commander can redirect a guard.
- **Read the approach.** A ring crossing can bring an ambush, a moon flyby can lead to an escort, and deep space can bring a courier. Rescues remain optional.

Watch the scout with the gold chevron. Stop it before it turns back and a supply courier follows. Let it escape and its patrol knows where to look. A busy sky or a recent hit gives you room to recover.

- **Break the formation.** The chevron marks command. Take it out to scatter the wing, or pick off the guards first and try for a clean sweep worth 500 points. Down a ship within 105 pixels for another 75. Crashes give no kill points, chain progress or gun charge. Destroying a bomber can set off mines and catch nearby enemies.
- **Escort a transport.** Stay beside its blue hull for a total of 1.2 seconds to earn a shield. The first transport rescue per campaign sector also pays 1,250 points. The short light strip fills as you fly alongside. Save transports in two different sectors to earn Commander Veyra’s help from sector 4 onward. In the campaign you can substitute a truce for one rescue. When the last rival stops firing, fly wide and keep your distance for 1.2 seconds.
- **[Fly with Veyra](docs/screenshots/veyra.webp).** Listen for three notes as she joins a boss fight. Her cyan beams pick off escorts and help break the boss wing you’re working on. She can intercept one incoming shot every 2.2 seconds. Keep dodging and take the finishing shot yourself.
- **Read the wing.** A Shepherd shares its shield along blue links. An Architect lays a wall of breakable mines. A Phantom fades in before firing. Reverse across a Parasite’s tether to shake it off. A Lancer’s aim freezes when its rails open.
- **Pick a wing on the boss.** The left drive controls speed and shield cycles. The right battery controls escort launches and a third of its shots. With only the drive down, the reactor vents for 650 ms after a volley. Direct hits through its bright centre deal 35% more damage. Break both and direct hits through the middle deal 50% more damage. Hits on a burnt-out wing deal half damage. Shift your aim to the other wing or the centre.

### Campaign roster

| Level | Name | What to try | Boss |
|------:|------|-------------|------|
| 1 | Aurora Threshold | Ride the northern lights to restore a shield | No |
| 2 | Tideglass Shallows | Shelter behind ice or shoot through it | No |
| 3 | Ember Monsoon | Lure a patrol over a vent as the rock heats up | Pyre Herald |
| 4 | Clockwork Causeway | Fire through the gap between rotating blades | Marshal Vectra |
| 5 | Shatter Reef | Bank shots off violet crystals | Reef Stalker |
| 6 | Debris Gauntlet | Push wreckage into a pursuer | Bastion Bulwark |
| 7 | Hollow Choir | Recharge a special gun in a storm | Choir Regent |
| 8 | Eclipse Narrows | Slip into a station’s shadow to break tracking | Umbral Ark |
| 9 | Swarmfront | Destroy a nest before it releases the next brood | Hive Maelstrom |
| 10 | Eventide Engine | Watch both sides’ shots curve toward the distant black hole | Omega Null |
| 11 | Shattered Crown | Let a wreck catch a volley, then detonate it near the pursuers | Worldbreaker |
| 12 | Mirror Sea | Lure fighters along your old flight path and split shots through crystals | Gemini |
| 13 | Leviathan Migration | Shoot the orange clamps to release the calves | The Harvester |
| 14 | First Light | Break the solar sails to clear a lane and recharge special guns | The Architect |

Leviathans cross the flight path in sectors 5, 7 and 9. Startle one and it clears nearby hostile shots as it dives away.

### Beyond the gate

The first ten sectors bring Kestrel home. Continue from Omega Spire to take the fight through the gate. Transport rescues and survey discoveries bring reinforcements to First Light. Free at least two different calves in sector 13 and listen for the adult answering their call.

After the final battle, steer through four openings in the collapsing structure for up to 1,000 bonus points. Missed openings cost no lives. Dock directly for Homecoming or stay close to a contact for 1.2 seconds to change the ending. **Return home** confirms the displayed outcome. With Story Off, the game goes straight to the campaign record. Otherwise the ending and credits play. Escape pauses the film. Enter jumps to the credits, and a second press opens your campaign record.

### Gameplay systems

- **Scripted level sections** — pacing, hazard cadence, and encounter focus can shift inside a level
- **Hazard scripting** — asteroid bursts, ring crossfire, nebula ambushes, gravity wells, and canyon-wall rock corridors
- **Adaptive section pacing** — tension-arc shaping and fairness throttles smooth extreme overlap spikes
- **Living Fleet** — Light rolls across brushed armour and cockpit glass while the engines stay bright. Hot seams warn of hull damage.
- **Boss entrances** — Pyre Herald rises from behind the planet, Bastion Bulwark scatters wreckage, and the Gemini twins bank past one another. Keep flying and collecting supplies during the approach. The boss health bar signals that the ship has entered combat. Still and reduced motion use a stationary reveal.
- **Capital ships** — Watch Pyre Herald train its turrets on your ship and Bulwark open its armour. A blue edge follows a shielded hull. Destroyed systems leave glowing sockets, and the two halves of a defeated flagship separate in a series of explosions on Auto with motion enabled.
- **Authored boss fights** — every boss runs its own set order of attacks across two to four phases, with a par time: beat it for a fast-kill bonus, outstay it and the boss fires faster (the first boss never does). Boss hull is fixed, so upgrades make fights shorter
- **The Far Side of Dawn** — an original ambient theme carries from the menu into flight and resumes between battles. Fourteen sector themes and twelve in-game boss arrangements develop that melody through glassy pulses, shifting stereo chords and percussion that follows the action. Web Audio synthesizes them in the browser.
- **Power-up drops** — temporary pickups such as health, shield, and rapid-fire boosts
- **AEGIS Picket turrets** — two automatic mounts swivel to track nearby threats from sector 5 onward
- **Marked Aces** — sparse gilded priority targets in Levels 5–14 with stronger rewards
- **Max-chain Overdrive** — maintaining the x5 chain briefly accelerates the main gun
- **Lives + respawn flow** — the run continues after death if lives remain
- **Upgrade progression** — intermission upgrades unlock over time and obey progression caps

### Combine ship systems

After sector 6, choose a doctrine. The campaign fittings change automatically when you swap. Each keeps the same collision body and controls.

| Build | Benefit | Cost |
|---|---|---|
| Interceptor | Each graze restores 5% gun charge. Chains speed up fire. | Passive recharge slows by 30%. |
| Dreadnought | After a hit leaves you shieldless, rebuild a shield if you have enough charge. | Costs half a full charge. |
| Spectre | A graze creates a decoy for 1.9 seconds when at least 20% charged. | Costs 10% charge with a 6.8-second cooldown. |

The fold over Korra Vale unlocks a capacitor that speeds up passive recharge by 18% for the rest of the run.

- **Wingman + Interceptor** fires a drone shot with every volley at ×3 chain and above.
- **Magnet + Spectre** restores 8% special-gun charge per collected pickup.
- **Surge Core + Dreadnought** extends the shield clear radius as the surge gauge fills.
- **Seekers + Aegis** lets each picket favour recently tracked enemies on its own side.

Enter the optional fold in a campaign crossing after sector 3 or later to recover **Hot Launch**. At the refit bay, choose a full repair or start one hull point down for a 12% shorter firing cooldown in the next sector.

### Upgrades

Bought during the planet intermission screen using score as currency:

- **Hull Armor** — adds 1 max HP per tier, up to 10 HP
- **Weapons** — increases damage
- **Fire Rate** — improves firing speed
- **Shield** — increases hit absorption
- **AEGIS Picket** — installs and overclocks automatic flank-defense turrets
- **Home gun and special guns** — From sector 3, Vanguard flies Lance, Kestrel-R flies Seekers and Bastion flies Scatter. Press Q or use the swap button to cycle through them. A full meter buys eight seconds away from your home gun. Your home gun refills the meter over 40 seconds and gains a little per kill. You need a fifth of the meter to leave it again. The meter starts full every sector, respawn and checkpoint load.
- **Ship systems** — free picks after sectors 3 and 6 that change how the ship plays: a support system (Magnet, Surge Core, Wingman) and a doctrine (Interceptor, Dreadnought, Spectre). Picks can be changed freely at any later refit bay, and mid-run from the pause panel
- **A different run every time** — each run has its own sky and may fly sectors mirrored; RETRY replays the same run, NEW RUN starts a fresh one

### Flying on High

Set **Difficulty** to **High** in Settings. Every refit through sector 13 opens a new purchase. Save for higher damage or invest in hull and shields first. A card marked **CLEAR 10** opens when you finish sector 10. Low and Normal keep their original prices and unlocks.

- Watch for copper hulls from sector 6. Veterans sidestep fire, make a second pass or cover their wing. Lancers predict your course, then commit to the line they show. Reverse once it appears.
- Destroy the formation leader early. From sector 8 a surviving veteran commander can call in a flanker when the sky is clear.
- Keep moving when a boss loses a wing. Its remaining thrusters can surge during a wind-up. The exposed core still rewards a centred hit, but watch for crossing fire.
- Shield pickups and rescues fill up to four charges on High. A shield always absorbs one hit. On every difficulty, rapid fire shortens the shot interval by 30% for eight seconds. Another pickup refreshes the timer.

## Tech stack

- **Phaser 4.3.0** — Arcade Physics build with WebGL rendering
- **TypeScript** — strict typing across gameplay and config
- **Vite 8.4.2** — dev server and production build
- **Bun 1.4.5** — package manager and script runner

The project uses TypeScript 7 directly. Bun’s isolated linker supplies TypeScript 6 only to the lint workspace while typescript-eslint requires its compiler API. Run `bun install --frozen-lockfile` from the repository root.

Vite uses the Arcade Physics build included in the Phaser package. This leaves Matter.js out of the download. The game requires WebGL. Browsers without WebGL receive an explicit unsupported-device message instead of a partial Canvas fallback.

## Project structure

Start with [GameScene](src/scenes/GameScene.ts) and follow [the gameplay session](src/scenes/gameScene/gameplaySession.ts)
through one sector. The [architecture guide](docs/architecture-guidelines.md) covers ownership, timing and cleanup.

```text
src/
├── config/
│   ├── LevelsConfig.ts          # public level-config entrypoint
│   ├── UpgradesConfig.ts        # upgrade definitions and progression rules
│   ├── playerConfig.ts          # player stat scaling
│   └── levels/
│       ├── types.ts             # level config types
│       ├── selectors.ts         # getLevelConfig / campaign selectors
│       ├── registry.ts          # ordered campaign registry
│       ├── definitions/         # one file per level
│       └── music/               # level music configuration and patterns
├── entities/
│   ├── Player.ts
│   ├── PowerUp.ts
│   ├── Asteroid.ts
│   ├── BomberBomb.ts
│   ├── Bullet.ts
│   ├── EnemyBullet.ts
│   └── enemies/
│       └── boss/
├── scenes/
│   ├── gameScene/               # sector session, frame loop and transitions
│   ├── passage/                 # rear-view flight, scenery and cinematic controls
│   ├── planetIntermission/      # upgrade-screen interaction/presentation
│   ├── menuScene/
│   ├── shared/
│   ├── BootScene.ts
│   ├── PreloadScene.ts
│   ├── MenuScene.ts
│   ├── GameScene.ts
│   ├── PlanetIntermissionScene.ts
│   ├── GameOverScene.ts
│   └── VictoryScene.ts
├── systems/
│   ├── audio/
│   │   └── procedural/          # procedural music internals
│   ├── parallax/                # layered background lifecycle helpers
│   ├── balance/
│   ├── effects/
│   ├── battle/                  # formation orders, encounters and sector interactions
│   ├── flight/                  # ship movement and exploration rules
│   ├── hud/
│   ├── wave/
│   ├── AudioManager.ts          # procedural audio and music orchestration
│   ├── CollisionManager.ts
│   ├── EnemyPool.ts
│   ├── HUD.ts
│   ├── LevelManager.ts
│   ├── PlayerState.ts
│   └── WaveManager.ts           # config-driven enemy + hazard spawning
└── utils/
    ├── spriteFactory/
    ├── constants.ts
    └── layout.ts
```

## Design notes

- **Config-driven campaign** — levels, music, hazard sections, and bosses are authored through config
- **Procedural presentation** — visuals and audio avoid external asset-heavy pipelines where possible
- **Object pooling** — bullets, enemies, bombs and asteroids are pooled for performance
- **Arcade readability first** — later levels add complexity through authored pacing and hazards, not only stat inflation

## Development

```bash
bun run dev      # start local dev server
bun run typecheck # type-check source, scripts, config, and tests
bun run test     # run unit/regression tests with per-file isolation
bun run test:e2e # run the desktop and touch-portrait browser smoke suite
bun run build    # type-check and production build
bun run preview  # preview production build
bun run lint     # eslint
bun run knip     # unused-code analysis
bun run audit:deps      # block moderate and higher dependency advisories
bun run release:check   # preview release notes and validate the game badge
bun run check:architecture # verify runtime imports and reject static cycles
bun run bundle:report   # report dist asset sizes after a build
bun run bundle:check    # enforce bundle size limits and keep dev diagnostics out of releases
bun run perf:profile -- --level 9   # play a sector hands-free and report frame pacing and draw calls
```

CI runs typecheck, lint, formatting, static import checks, unit tests (including level-authoring validation), Knip, a dependency
audit at moderate severity and above, the build and its bundle check. Twelve parallel browser jobs share the desktop and touch suite.
One browser shard builds an isolated production site and exercises recovery after a failed campaign download. It launches Daily Expedition, Endless Frontier and New Game+ and checks checkpoint access in each. Run `bunx playwright test production.spec.ts` to reproduce this locally.

Each job runs one WebGL worker. `scripts/ci/browserDurations.json` holds estimated seconds per test
title as `[desktop, mobile]` from the JUnit reports. New or renamed cases default to 20 seconds and
are always included. To reproduce a lane, run `bun scripts/ci/browserShard.ts 1 12 /tmp/lane.txt`
and then `bunx playwright test --workers=1 --test-list /tmp/lane.txt`.

Branch protection requires `Quality gates passed`. On a merge to `main`, CI reuses a successful
same-repository PR run only when both the PR head and the tested checkout match the merged Git tree.
Missing evidence, API errors and direct pushes trigger the full suite. Production still builds from
the merged checkout and deploys through the protected Vercel job.

Visual quality offers Auto and Low. Auto is the full presentation (normal-mapped
lighting and local bloom). Phones start with four lights and softer halos. Auto adapts
nonessential effects only after sustained frame-delivery pressure, restoring them
gradually once stable delivery returns. Low is the baked look with no dynamic
lights or additional bloom. Saved Standard or High choices from earlier versions load as Auto.
Gameplay timing, physics, damage, and encounter pacing are never changed.

On high-refresh displays, the camera blends ship and projectile positions between 60 Hz physics ticks. Collision checks and aiming use the original positions. Auto estimates the display cadence from recent frame intervals and adjusts its effects budget from 60 through 144 Hz. See [performance measurements](docs/performance.md).

Lit hulls use four coverage samples per pixel on GPUs with shader derivatives. The game smooths geometric edges with signed distance fields and filters power-of-two artwork with mipmaps. The backbuffer stays single-sampled.

Regenerate the wind map and two-layer weather sheets with `bun scripts/renderWeather.ts`. Compare the same seeded approach using `bun run perf:profile --level 2 --seed 1 --seconds 30` and a second run with `--no-weather`.

Production bundle checks separately guard the Phaser engine chunk and application
JavaScript. Development-only browser diagnostics are tree-shaken from releases.

Playtest shortcut (dev server only, stripped from production builds): open
`http://localhost:5173/?startLevel=9` to skip the menu into any level with that level's
progression-legal max loadout. Append `&upgrades=3,3,3,2` (hp,damage,fireRate,shield)
for an explicit loadout, or `&upgrades=0` for a stock ship.

The level shortcut runs once per page load. Returning to the main menu stays in the menu; reloading the browser starts the requested preview level again.

[Flight paths](src/config/flightPaths.ts) combine a depth track, a closest approach time, a landmark, local lighting and two environmental events. To compare Gearhaven’s three routes, try `?startLevel=4&seed=1` (cloud tops), `?startLevel=4&seed=9` (rings) and `?startLevel=4&seed=2` (outer moons). The [art guide](docs/art-direction.md#backgrounds) covers resolution, motion and asset lifetimes. Regenerate planets and ring textures with `bun scripts/renderWorlds.ts` and the shipyard models with `bun run art:shipyard`. Run `bun run art:shipyard --passage` for the rear-view ship, rays and docking ring. The art tools require `cwebp`.

## Docs

- [`docs/README.md`](docs/README.md) — current documentation map and common change paths
- [`docs/architecture-guidelines.md`](docs/architecture-guidelines.md) — scene/system boundaries and coding rules
- [`docs/procedural-music-system.md`](docs/procedural-music-system.md) — procedural music architecture, authoring contract, and deterministic QA workflow

## Releases and maintenance

1. For a new game release, bump the stable version in `package.json`, update the game badge above and add a matching `## [X.Y.Z] - YYYY-MM-DD` entry at the top of the [changelog](CHANGELOG.md). Preview it with `bun run release:check`.
2. Merge through the required quality gate. After the Vercel production job succeeds, a separate job publishes the new [GitHub release](https://github.com/ddv1982/space-explorer/releases) at that exact commit with only the new notes. Only that job gets repository write access.
3. For tooling or maintenance, keep the current game version. Redeploys and rollbacks skip publication. If publishing fails, check the tag and rerun the failed job on the original workflow run. A tag pointing to another Git object stops publication.

Dependabot checks Bun and GitHub Actions on Monday mornings in Amsterdam. Compatible Bun changes are grouped, with major upgrades reviewed separately. Security updates are enabled independently in repository settings. CI reads Node and Bun from `package.json`. The Vercel CLI version lives in the production job.

## Acknowledgements

This project was largely autonomously built using [Flow for OpenCode](https://github.com/ddv1982/flow-opencode), a planning-and-execution workflow plugin that turns goals into tracked, reviewer-gated feature sessions.

## License

MIT License. See [`LICENSE`](LICENSE).
