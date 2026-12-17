# Space Explorer

A 2.5D arcade space shooter and planetary exploration game built with [Phaser 4](https://phaser.io), TypeScript, and Vite.

Six days after the survey ship **Kestrel** vanishes, you receive a weather report in her captain's voice—dated tomorrow. Follow the signal across **14 worlds and 42 flight paths**, bank through adaptive patrols, explore drifting stations between battles, and bring the lost fleet home.

[**Play Space Explorer**](https://space-explorer.net) · [Release notes](https://github.com/ddv1982/space-explorer/releases) · [Story & endings](docs/story.md)

[![Space Explorer v27.2.0](https://img.shields.io/badge/game-v27.2.0-38bdb7)](package.json)
[![Quality Gates](https://github.com/ddv1982/space-explorer/actions/workflows/quality.yml/badge.svg)](https://github.com/ddv1982/space-explorer/actions/workflows/quality.yml)
[![License](https://img.shields.io/github/license/ddv1982/space-explorer)](LICENSE)

[![Phaser 4.3.0](https://img.shields.io/badge/Phaser-4.3.0-61dafb?labelColor=132b44)](package.json)
[![WebGL and GLSL](https://img.shields.io/badge/WebGL-GLSL-61dafb?labelColor=132b44)](src/config/surfaceShaders.ts)
[![TypeScript 7.0.2](https://img.shields.io/badge/TypeScript-7.0.2-3178c6?logo=typescript&logoColor=white&labelColor=132b44)](tsconfig.json)
[![Saves in local storage](https://img.shields.io/badge/Saves-local-45ba80?labelColor=132b44)](src/storage)
[![High refresh rendering](https://img.shields.io/badge/Rendering-high%20refresh-61dafb?labelColor=132b44)](docs/performance.md)

[![Flying through the aurora over Lumen Gate](docs/screenshots/first-light.webp)](https://space-explorer.net)

| The impossible transmission | Quiet flight over Prism Drift |
|---|---|
| ![ECHO investigates a signal over Mira Shoal](docs/screenshots/mira-shoal.webp) | ![Flying through Prism Drift](docs/screenshots/crossing.webp) |
| ![The first boss, Pyre Herald](docs/screenshots/first-boss.webp) | ![The refit bay and preview of the next approach](docs/screenshots/refit-bay.webp) |

<details>
<summary>More screenshots across the 14-world campaign</summary>

| | |
|---|---|
| ![Command deck at Lumen Gate](docs/screenshots/menu.webp) | ![Choose an expedition](docs/screenshots/expeditions.webp) |
| ![Kestrel approaching the fold at Lumen Gate](docs/screenshots/prologue.webp) | ![A close view of the docking ring](docs/screenshots/docking.webp) |
| ![Flying through Gearhaven’s orbital traffic](docs/screenshots/sector-4-lance.webp) | ![The approach to Mira Shoal](docs/screenshots/ring-crossing.webp) |
| ![Scatter over Cinderreach](docs/screenshots/sector-3-scatter.webp) | ![Dogfight over Umbral Rook](docs/screenshots/umbral-rook.webp) |
| ![A gravity well bends the light near Omega Spire](docs/screenshots/eventide.webp) | ![The broken capital over Aurelia's rings](docs/screenshots/shattered-crown.webp) |
| ![A pod crossing the approach to Nacre](docs/screenshots/migration.webp) | ![The final approach to Solenne](docs/screenshots/solenne.webp) |

</details>

## What makes it tick

- **A frontier that remembers.** Watch for a forecast marking a ship in danger. Fly to its projected position and change what happens next. Patrols adapt to how you flew the last sector. Rescue transports like *Halcyon* and *Meridian*, spare surrendering pilots, or earn Commander Veyra's truce—and watch them return when it counts.
- **Peaceful crossings & refit bays.** After each battle, the camera drops behind your hull for a quiet orbital crossing. Follow musical signals to uncover Kestrel's logs, then spend credits on ship upgrades while service drones work on deck.
- **Tactical environments & authored bosses.** Ride northern lights for shields, shelter behind ice or station shadows, and target boss drives and batteries to expose the core and beat each boss's par time.
- **Nine hulls, nine resonances, four modes.** Choose a signature ability in the Fleet Hangar, pair Support Systems with Doctrines for named resonances, and fly **Campaign**, **Daily Expedition**, **Endless Frontier**, or **New Game+**.
- **Built for smooth browser play.** Normal-mapped 3D-rendered ship sheets, a recorded main theme (*The Far Side of Dawn*), adaptive Web Audio scores with 261 locally hosted voice lines, full keyboard/mouse and touch drag support, and local-storage checkpoints with zero tracking.

## Six Days of Light

A call from tomorrow marks a shuttle in the first sector. Follow its forked engine trail and stay beside it to change the forecast. At Bastion Fall the shadow of a breaking station intercepts incoming shots. Watch for two separate ships. The convoy you meet at Solenne reflects who made it through and how many worlds you restored.

## In combat

[Incoming transmissions](docs/screenshots/flight-radio.webp) use a taller portrait and caption area. During combat the background dims when a hazard passes through the message. The caption stays readable as you fly.

A moving amber light marks an incoming crossfire lane. Move away from the point it marked. The warning stays put as you steer. Three grazes within 1.35 seconds give a burst of signature and gun charge, with a 2.4-second recovery. Crossing wings trade shoulders twice unless you break their formation. Watch for bosses moving to a flank before an aimed volley.

From sector three, stronger builds can attract more frequent patrols during active waves and shorter recovery between final-phase boss attacks. Explorer difficulty is unchanged.

## Echoes in Orbit

The first five notes of the flight melody return on Lumen Gate, on Solenne and when you board your ship. Each of the 14 planets has its own eight-bar melody. Listen for the glass notes under Mira Shoal’s ice, the slow bowed line on Cinderreach and the ticking counterpoint on Gearhaven. Stop for a while to hear the surroundings alone. Driving or a new encounter brings the score back.

## The Living Frontier

From the third sector, [a carrier](docs/screenshots/carrier-wake.webp) or a breaking station can interrupt an escort. Follow the lit lane to shelter from enemy shots and stay close to the transport. Saving Peregrine in sector five makes Barrier available on Korra Vale, even if you leave before restoring the weather front.

On the surface, watch the sky between conversations. A crew you escorted can fly out to greet you. A station you lost can return as a meteor shower. Open **Journal → Memories** to revisit crew reactions to those events. The results of this campaign shape each arrival, even when your Journal remembers a different outcome.

After a Campaign or New Game+ mission, tap the planet during free flight or press **E**. You can also choose **Land** in the refit bay. **Dock now** still skips exploration. After the final escape, visit Solenne before the fleet heads home. Daily and Endless keep their original routes.

Take either road, or park and listen. Watch the ice catch your headlights above Mira Shoal’s submerged city, play the three crystals on Vesper Nine or see the last foundry light up on Cinderreach. Each planet has a short crew conversation that unfolds while you stay in control. On Bastion Fall, the shelter remembers what happened to the school ferry.

[![Cinderreach in the Planetary Atlas](docs/screenshots/planetary-atlas.webp)](docs/screenshots/atlas-mobile.webp)

**Five experiences tell a world’s story.** Hear the crew on the main road, meet the wildlife, follow the side trail to its hidden wonder, restore the weather front and return to your ship under your own power. You can spread them across visits and do them in any order. A diamond beneath a planet marks a visit. Gold means the world is remembered.

| A voice on the shore | Explorer’s Journal |
|---|---|
| ![Remembering the school ferry on Bastion Fall](docs/screenshots/shore-reply.webp) | ![Landscapes, recovered field notes and crew recordings](docs/screenshots/explorers-journal.webp) |

| Approach and landing | Deployment and return |
|---|---|
| ![Vanguard crossing the atmosphere](docs/screenshots/atmosphere.webp) | ![Nomad rolling out of Vanguard on Lumen Gate](docs/screenshots/rollout.webp) |
| ![Eclipse on articulated legs at Lumen Gate](docs/screenshots/landing-legs.webp) | ![Vanguard lifting the Nomad from a hillside](docs/screenshots/retrieval.webp) |
| ![Lumen Gate’s landing map](docs/screenshots/landing-map.webp) | ![Skimming above the submerged city on Mira Shoal](docs/screenshots/surface-day.webp) |
| ![Crossing the viaduct on Gearhaven’s elevated side trail](docs/screenshots/gearhaven.webp) | ![Following the migration above Nacre](docs/screenshots/nacre.webp) |

[Entering the volcanic trail on Cinderreach](docs/screenshots/cinderreach.webp) · [Landing controls on a phone](docs/screenshots/surface-mobile.webp) · [Lumen Gate at night](docs/screenshots/surface-night.webp) · [Following the reflected light on Ilyra](docs/screenshots/twin-sunset.webp)

- **Arrive in your chosen ship.** Follow the approach through atmospheric entry and the cloud deck. On land the legs extend separately, the hull settles under its weight and the illuminated ramp meets the ground. The Nomad buggy or Atlas crawler rolls out on independent suspension. Over water or open sky, take control of your ship directly. Pause or resume the flight with Esc or P. Enter skips the current shot. Still mode and reduced motion take you straight to the surface.
- **Explore freely.** Drive around 14 continuous worlds with 42 painted regions. Start on the coast. Crossing into either neighbouring region unlocks direct landings there. There’s no fuel limit, timer or damage. Stop for four seconds on the main road to fade the controls and widen the view. Tap, move the pointer or press a key to bring the controls back.
- **Move** with A/D or the arrows. S brakes and Space boosts. Use W/S to climb or descend on Aurelia, Nacre and Solenne. Release thrust to coast across ice or boost over a crest to jump. The matching controls light up as you hold keys or touch the screen. Travel in the Nomad buggy, Atlas crawler or your chosen ship.
- **Discover** local history as you travel. Coast or brake near a hidden site to hear its signal. Look for glints in the rock, cracks in the ice or ripples on open water. Cross a mineral seam for equipment. Its light fades after collection and a held sweep reveals it again. Coast or brake in the heart of the middle region’s weather front to quiet the storm and open a hidden pass. Enter near the station, from Pause or at the junction of a completed trail. Take the passage to the far side or choose Exit to turn back.
- **Open the Journal** from Atlas, Pause or J. Memories pairs landscapes with crew recordings and the stories you’ve uncovered. Choose Wildlife, Hidden wonder, Restoration or Homecoming for a clue and a bearing. The Atlas also opens the recording directly after the encounter. Older relay recordings still count. The Immersive HUD shows directions only while a bearing is pinned.
- **Interact** by tapping E, F or the displayed action. Guide gives a hint. Hold until the bar fills for a survey sweep that highlights minerals, calls wildlife or answers a trail clue. After changing time at a gate or sight, tap again for the new action. In menus, Tab moves between choices and Enter confirms.
- **Side trails** start at two low lights on the ground or water. From the landing pad choose Side trail (X) for a direct approach at the opening hour. Crossing your landing again restarts lap credit. Follow the local clues, from drifting over cracks on Mira Shoal to playing crystals on Vesper Nine. Finish at either gate or use Exit trail (X) to turn back.
- **Sights** are three optional visits on each world. Track one in the Journal to frame a view, repair machinery or take a shortcut home. Remember view keeps a small picture of the game in this browser, replacing the previous picture for that world. Save PNG downloads a separate full-resolution image. Sights are optional and have their own record.
- **Time and photos.** Use T or the clock to change the light. P opens Photo mode, where you can adjust the light, hide controls or save a PNG. Tap the view or press Esc to bring the controls back. Pause offers a wide camera and optional bearings.
- **Return** to your landing site to board or dock. Boarding brings the vehicle back aboard before liftoff. Recall with R works anywhere. On land your ship hovers over the rover and lowers a lift, even on a hillside. Recall skips the Homecoming reward. A full circuit in either direction earns 150 points. A hidden pass skips part of the road, so start a fresh lap at your landing after using one.
- **Skill bonus.** Boost past cruising speed on the main road. In the Atlas crawler, brake to a complete stop. With the other vehicles, release thrust and boost to coast. Stay low in a flying ship. A smooth buggy landing can also earn the same bonus.
- **Campaign rewards** pay once per run on each world. The crew story and minerals each earn 300 points, local history 350, wildlife 400, the trail 650, restoration 450, a secret 350, the skill bonus 300, a circuit 150 and boarding 100. That’s **3,350 points**, including **200 spendable credits** from the relay and weather front. Worlds started in older checkpoints keep their original scoring. Choose one bonus for the next sector. Escort fires alongside you and screens a nearby shot every 3.2 seconds. A restored trail offers Prism for pickup attraction and 10% faster signature charging.
- **[Planetary Atlas](docs/screenshots/atlas-mobile.webp)** offers unscored exploration. The first coast is always available on an unlocked planet. Visit neighbouring regions to chart more landing sites. Select **Expedition records** for your five experiences, eleven field records and three optional sights per planet. The campaign shares memories and unlocks with the Atlas but earns its own points and restores its own passes.
- **Paint and ships.** Chart all three landings on one world for Horizon paint. Remember one world for Explorer and seven for Dawn. Collect the crew memory on every world to unlock Aurora. Collect all fourteen memories and finish all fourteen side trails to unlock Oriole. Recording all 154 field records earns Zenith rover paint.
- **Films.** Remember a world to see its finale and recover a Kestrel fragment. Replay it in the Journal. The Transmission tab shows your fragments. Collect all fourteen for *The missing day*. Under **Expedition films**, the original 70 landmarks and samples unlock *The first lamp*, and fourteen full circuits unlock *The long way home*.

Your rescues, alliances, freed calves, earlier folds and restored worlds determine which of four endings you see. No final selection is needed.

### Wildlife field guide

| The Mist swallow on Lumen Gate | The Cloud calf on Nacre |
|---|---|
| ![Mist swallows flying above the waterfall coast](docs/screenshots/swallow.webp) | ![Cloud calves returning to the floating islands](docs/screenshots/cloud-calf.webp) |

Every planet has its own species. Try braking near the swallows, gliding beside the migrating pod or answering a Tuning moth with a held scan. Your crew records a species when it responds. Hold the action button on the open road to call a studied animal towards your pinned bearing or a nearby discovery. Open [Controls in Pause](docs/screenshots/field-pause.webp) for the current vehicle’s moves.

## Panoramic flight

[![Lumen Gate in panoramic flight](docs/screenshots/panoramic-flight.webp)](docs/screenshots/panoramic-flight.webp)

Combat fills standard 16:9 windows and any window up to 1280 pixels wide. On a 3440 × 1440 display, combat uses the central 1280 pixels, with scenery stretching to both edges. You can [fly up to 80 pixels past either side of the fight](docs/screenshots/flight-buffer.webp). A soft glow builds as your ship slows, and incoming fire and hazards can still reach you. Most enemies arrive near the centre, leaving space to flank them. Between sectors you can explore the full width of the sky. **Background Motion → Still** freezes the scenery without interrupting flight.

## Fleet Command

[![Fleet hangar showing Oriole](docs/screenshots/fleet-hangar.webp)](docs/screenshots/fleet-mobile.webp)

Open **Fleet hangar** before a new run or **Hangar** at a campaign refit. Inspect a silhouette for its unlock goal. Signed stat differences compare a preview to the equipped ship. In the bay, **Prepare ship** carries your purchased equipment into the next sector. Pick one specialisation for critical hits, another launch shield, faster handling or faster signature charging. Change it at a later refit.

On departure, watch [your selected ship lift off and bank past the station](docs/screenshots/undocking.webp). Press **Enter** or tap **Skip undocking** to fly immediately. **Esc** pauses the sequence. Reduced motion, Still or Story Off replaces the flight with a short fade.

| Ship | Signature | How to earn it |
|---|---|---|
| Vanguard | Starburst sends a fan of piercing shots | Available at launch |
| Falcon | Slipstream clears shots along your dash | Clear sector 3 |
| Bastion Mk II | Aegis clears nearby shots and grants armoured counterfire | Escort transports in two sectors, win on Veteran or reach Frontier wave 8 |
| Spectre | Phase cloak breaks pursuit and lets danger pass through | Destroy a campaign command ship |
| Kestrel-R | Echo lock sends homing darts after enemies | Reach sector 8 |
| Tempest | Arc storm chains through up to six targets | Clear sector 9 |
| Leviathan | Escort wing deploys two drones for eight seconds | Complete the campaign |
| Eclipse | Time fold slows hostile projectiles | Complete the campaign on Veteran or Nightmare |
| Oriole | Sunline clears nearby fire and sends three piercing volleys | Collect the crew memory and finish the side trail on every world |

Clear three distinct campaign sectors with one hull for **Pathfinder** and its Glacier livery, then seven for **Ace** and Solstice. Unlocks, mastery and scores stay in this browser. Checkpoint replays count each sector once per hull.

## Checkpoints

**[Continue](docs/screenshots/continue.webp)** launches your most recent checkpoint with its saved ship and equipment. Open [Saved flights](docs/screenshots/saved-flights.webp) to review another flight, load it or remove it. Starting a new campaign asks before clearing an autosave. Your manual saves stay in place.

During a campaign or New Game+, open [Pause → Checkpoints](docs/screenshots/checkpoints.webp) to save to one of three slots. Pick an occupied slot for details and actions. Replace and Delete each require confirmation. Only the regular campaign autosaves on departure. Saves stay in this browser.

## Controls

| Input | Action |
|---|---|
| `WASD` / Arrows / Touch drag | Momentum flight (tap for fine positioning, drag anywhere on touch) |
| `Space` / Click | Fire weapons (autofire is toggleable in Settings) |
| `E` / E button | Activate your ship signature. Kills, grazes and rescues help recharge it. |
| `Q` / Swap button | Cycle special guns from Sector 3 (`Lance → Scatter → Seekers`) |
| `Enter` | Continue the latest flight or start a first run, buy focused upgrade, or skip cutscenes / dock |
| `R` / Keep flying | Make another pass during a crossing |
| `Esc` / Pause button | Pause, save/load checkpoints, swap ship systems, or adjust settings |

Settings let you tune **Difficulty** (`Explorer`, `Pilot`, `Veteran`, `Nightmare`), **Story** (`Full`, `Text`, `Off`), **Autofire**, **Screen Shake**, **Background Motion** (`Glide` / `Still`), and **Visual Quality** (`Performance` / `Auto` / `Ultra`). Systems requesting reduced motion start with `Still` and screen shake off.

**Auto** sharpens ships, scenery and instruments on high-density screens as frame timing allows. **Ultra** starts at the highest supported detail within a larger pixel budget. Both reduce effects before dropping resolution when the device struggles. **Performance** keeps the original 1× rendering and baked lighting for lower power use. Settings stay on this device. Changing quality in flight takes effect after a reload.

<details>
<summary>Campaign roster — 14 sectors & bosses</summary>

| # | Sector | Environmental hook | Boss |
|---:|---|---|---|
| 1 | Aurora Threshold | Ride the northern lights to restore a shield | — |
| 2 | Tideglass Shallows | Shelter behind ice or trigger an ice fracture | — |
| 3 | Ember Monsoon | Lure patrols over erupting volcanic vents | Pyre Herald |
| 4 | Clockwork Causeway | Thread shots through rotating orbital blades | Marshal Vectra |
| 5 | Shatter Reef | Deflect fire around violet crystal fields | Reef Stalker |
| 6 | Debris Gauntlet | Push drifting wreckage into pursuers | Bastion Bulwark |
| 7 | Hollow Choir | Recharge special guns inside an ion storm | Choir Regent |
| 8 | Eclipse Narrows | Slip into a station's shadow to break radar lock | Umbral Ark |
| 9 | Swarmfront | Destroy brood nests before they hatch | Hive Maelstrom |
| 10 | Eventide Engine | Curve shots around the gravitational lens | Omega Null |
| 11 | Shattered Crown | Overload wreck reactors near pursuing wings | Worldbreaker |
| 12 | Mirror Sea | Split shots through crystals against echo dodgers | Gemini |
| 13 | Leviathan Migration | Break orange clamps to free trapped calves | The Harvester |
| 14 | First Light | Shatter solar sails to clear lanes and recharge | The Architect |

</details>

## Technology

[![Vite 8.4.2](https://img.shields.io/badge/Vite-8.4.2-8066dc?logo=vite&logoColor=white&labelColor=132b44)](vite.config.ts)
[![Bun 1.4.5](https://img.shields.io/badge/Bun-1.4.5-f9f1e1?logo=bun&logoColor=white&labelColor=132b44)](package.json)
[![Node.js 26.x](https://img.shields.io/badge/Node.js-26.x-44883e?logo=nodedotjs&logoColor=white&labelColor=132b44)](package.json)
[![Playwright 1.66.0](https://img.shields.io/badge/Playwright-1.66.0-45ba80?labelColor=132b44)](playwright.config.ts)
[![Three.js offline artwork](https://img.shields.io/badge/Three.js-0.187.0-f9f1e1?logo=threedotjs&logoColor=white&labelColor=132b44)](scripts/shipyard)
[![ESLint](https://img.shields.io/badge/ESLint-checked-8066dc?logo=eslint&logoColor=white&labelColor=132b44)](eslint.config.js)

| Area | How it works |
|---|---|
| Game | Phaser 4 is the only runtime dependency. Arcade Physics advances combat at 60 Hz. [Motion interpolation](src/systems/flight/renderMotion.ts) follows the display between steps. |
| Graphics | WebGL, GLSL, Phaser World3D terrain, Canvas 2D textures and compressed WebP sprites. [Vehicle shadows](src/scenes/surface/shadow.ts) follow the current hull, sunlight and local terrain. |
| Interface | HTML dialogs and controls, CSS container queries and shared [design tokens](src/ui/styles/tokens.css). |
| Sound | Web Audio synthesizes sector, boss and planetary music and effects. The game plays locally hosted voice clips and recorded sounds. |
| Progress | Browser localStorage stores saves, discoveries, optional in-game postcards, unlocks and preferences. There’s no account, database, analytics or AI service required to play. |
| Build | TypeScript, Vite, Bun and Node.js. Vite extracts the campaign and planet catalogues into cacheable files. |
| Offline production | Three.js and Chromium render ship art. Canvas 2D and Three.js vector math animate wildlife. WebP tools encode textures. ElevenLabs and FFmpeg produce voice assets. |
| Quality and releases | Bun tests, Playwright, ESLint, Prettier, Knip and architecture checks run in GitHub Actions. Verified merges deploy to Vercel and publish GitHub releases. |

**High refresh.** The renderer follows the browser’s available refresh rate, including 120 Hz where supported. Gameplay speed stays the same. See [measurements and hardware limits](docs/performance.md) for what we’ve verified.

## Quick start

Requires **Node.js 26.x** and **Bun 1.4.5** (WebGL-capable browser required).

```bash
bun install
bun run dev
```

Open `http://localhost:5173`. In dev mode, jump straight to any sector with `?startLevel=9` (optionally `&upgrades=3,3,3,2` or `&upgrades=0`, and `&seed=1`).

## Development

```bash
bun run typecheck           # Type-check source, scripts, and tests
bun run test                # Run unit & regression suites
bun run test:e2e            # Run desktop & mobile Playwright browser suite
bun run lint                # ESLint
bun run format:check        # Prettier check
bun run check:architecture  # Enforce layer boundaries, zero runtime cycles, CSS imports
bun run knip                # Unused files & exports check
bun run build               # Type-check and production Vite build
bun run bundle:check        # Enforce production bundle size budgets
bun run release:check       # Validate version, README badge, and CHANGELOG notes
bun run perf:profile --level 9 --hz 120  # Compare frame delivery with a 120 Hz target
bun run art:wildlife        # Rebuild wildlife sheets with Chromium and cwebp
```

Start reading the code in [`src/scenes/GameScene.ts`](src/scenes/GameScene.ts) and [`src/scenes/gameScene/gameplaySession.ts`](src/scenes/gameScene/gameplaySession.ts).

### Documentation

- [Art direction and wildlife baking](docs/art-direction.md)
- [`docs/README.md`](docs/README.md) — documentation index and common change paths
- [`docs/architecture-guidelines.md`](docs/architecture-guidelines.md) — scene/system boundaries, contracts, and performance budgets
- [`docs/story.md`](docs/story.md) — campaign story, cast, and all four endings
- [`docs/procedural-music-system.md`](docs/procedural-music-system.md) — procedural audio architecture and authoring
- [`docs/performance.md`](docs/performance.md) — frame-pacing measurements and draw-call budgets
- [`CHANGELOG.md`](CHANGELOG.md) — full version history

## Releases

Bump `version` in `package.json`, update the game badge at the top of this README, add a `## [X.Y.Z] - YYYY-MM-DD` section to `CHANGELOG.md`, and verify with `bun run release:check`. Merging to `main` runs the quality gates, deploys to Vercel, and publishes the GitHub release automatically.

## Acknowledgements

Much of this project was built autonomously with [Flow for OpenCode](https://github.com/ddv1982/flow-opencode).

## License

MIT License — see [`LICENSE`](LICENSE).
