# Space Explorer

Six days after the survey ship *Kestrel* vanishes, a weather report arrives in her captain’s voice. It’s dated tomorrow.

**[Play Space Explorer](https://space-explorer.net/)** · [Controls](#controls) · [Planetary Atlas](#planetary-atlas) · [Run locally](#development) · [Release notes](CHANGELOG.md)

[![Space Explorer v44.0.0](https://img.shields.io/badge/game-v44.0.0-38bdb7)](package.json)
[![Quality Gates](https://github.com/ddv1982/space-explorer/actions/workflows/quality.yml/badge.svg)](https://github.com/ddv1982/space-explorer/actions/workflows/quality.yml)
[![License](https://img.shields.io/github/license/ddv1982/space-explorer)](LICENSE)

[![Flying through the aurora over Lumen Gate](docs/screenshots/first-light.webp)](https://space-explorer.net/)

Space Explorer is a 2.5D arcade shooter for browsers on desktop, tablet and phone. Fight through 14 sectors, rescue stranded ships and follow the signal home. Between battles, take your ship down to the surface or dock and head straight back into the fight.

## The Living Universe

Watch the planet grow from a distant light to a horizon. As you approach, the music fills out and the weather follows you down. Fire at the vent feeding the Pyre Herald to interrupt its volley. On Gearhaven, break the spinning hub before the next spiral. Watch how shots curve around Omega Null.

Near the end of a sector you leave orbit and drop low over the world itself. Fly between the gears of Gearhaven, over open lava or around a black star. Then the command ship climbs out of the ground in front of you.

The story’s turning points are 3D films, rendered live with the ship you chose. Each one ends where your next flight begins.

| The impossible transmission | Breaking the blockade |
|---|---|
| ![The survey ship breaking free of the ice](docs/screenshots/film-transmission.webp) | ![Vanguard climbing away over the clouds](docs/screenshots/film-blockade.webp) |

## Beyond the Ridge

Take the road in either direction. On Cinderreach, ease off the throttle over a lava channel and let the heat carry you. On Gearhaven, look one plate ahead as the bridge folds into place. On Mira Shoal, stop over the clear ice and watch the water beneath your headlights.

On Omega Spire, enter the gravity shift at speed and let go of thrust. You can hang between the roads. Brake to settle again, or boost near the centre to swing around the core and back onto the ceiling. On Ilyra the sea turns to a mirror when you stop. At night on Lumen Gate, park facing the lighthouse and give it a few seconds.

Visit a restored world again. Look for the ferry on Lumen Gate or passengers catching the train on Gearhaven. These moments are optional. A visitor may settle beside you, or a meteor shower may cross a clear sky. You can keep driving without losing a Journal entry or a reward.

## Six Days of Light

A signal can reach you six days before anyone sends it. Look for a pair of amber lights in the dust over Bastion Fall. Take cover behind a wreck, then fly close enough to nudge it towards a patrol. Once the guns fall silent, land on Bastion and follow the dunes to the railway. Release thrust to uncover the sleepers. Stop at the shelter and watch the windows. If Lark made it home, look a little farther along the line.

On Aurelia, look for a thread of blue inside the cracked shell. Climb through the spray, dive behind the first waterfall and rise into the light above the orchard. You can fly straight past or turn back for another look.

Watch the planet ahead as you fly. On Lumen Gate the aurora brightens before a shield belt passes through your lane. Fly through the bright belt to recharge. Near Mira Shoal, look for ice that can shelter you from fire. At Umbral Rook, slip into the shadow cast by a station to break radar contact.

Each sector has three possible approaches. The same planet stays on your side of the screen as you enter orbit. You can head straight for the dock or land and take your time. Try easing off the throttle under the falls, riding the swell beside a calf, or climbing into Solenne’s dawn. The landscape responds even if you leave the Journal closed.

| The trail of impact dust | The railway under the dunes |
|---|---|
| ![Bastion Fall seen through the outer dust lanes](docs/screenshots/bastion-orbit.webp) | ![A crawler stopped at the school shelter, with sleepers visible in the sand](docs/screenshots/bastion-rail.webp) |

## Your first flight

Press **Enter** on the Command Deck to start a new run or continue your latest checkpoint. Left and Right stay in the current row. Up and Down remember your column across uneven rows. Use **Tab** to move between groups and **Enter** to confirm a setting. Start with Vanguard and save its Starburst for a crowded lane. Watch the first shuttle’s forked engine trail. Stay close until its bar fills. The first rescue in Lumen Gate pays 2,500 points and can grant a shield.

| Break through the patrol | Find a quiet moment in orbit |
|---|---|
| ![The vent supplying the Pyre Herald on Cinderreach](docs/screenshots/first-boss.webp) | ![Prism Drift seen from behind the ship](docs/screenshots/crossing.webp) |

- **In combat**, skim past enemy shots to charge your signature. An amber warning marks where a crossfire will land. Once the marker stops, move clear.
- **Pickups** drift straight down until drawn toward your ship. Look for an emerald cross to repair the hull, a blue shield for protection and an amber bolt for eight seconds of rapid fire.
- **Between sectors**, fly close to the amber signals to scan them. Choose **Landing sites** to inspect a numbered cyan site before descending, or **Dock & refit** to spend credits in the [refit bay](docs/screenshots/refit-bay.webp). **Continue** launches your ship toward the next planet.
- **On the way home**, look for the crews you helped. Rescues, alliances and discoveries shape four possible endings. The [story guide](docs/story.md) contains spoilers.

## Flight visibility

**Auto** starts with full lighting and increases sharpness when your device has frames to spare. **Ultra** favours higher starting resolution and sharper skies. Both modes can reduce effects and resolution under load. Detailed landscapes stream during your visit. Choose **Low** for 1× rendering, baked lighting and fewer effects. Changing quality on the Command Deck reloads the game. A change in Pause takes effect on the next launch.

When the red laser curtain appears, steer between the two brightest vertical rails. Stay clear of the horizontal beam. A sweeping orange flare has an opening between its bright tips.

For a quieter flight lane, turn on **Dim combat background** in [Settings](docs/screenshots/settings.webp). It takes effect when you return to combat. The sky between sectors keeps each planet’s colours. You can independently freeze background motion or disable screen shake.

If a rescued pilot calls **Covering you**, the mint lane alongside the convoy intercepts enemy bullets. Bombs, beams and collisions still hurt. Watch for returning crews at Bastion Fall, Hive Lathe and Solenne.

Explosions break into short bursts of sparks behind enemy shots and beam markings. Dashed rails warn of incoming beams. When the edges turn solid, keep clear of the band between them. The soft glow outside a vertical beam is safe.

## Controls

| Where | Keyboard and mouse | Touch |
|---|---|---|
| Combat | WASD or arrows to fly, Space or click to fire | Drag to fly. Autofire starts enabled. |
| Ship systems | E for your signature, Q to cycle guns from sector 3 | Tap the signature or swap control |
| Cinematics | Enter to advance or skip, even while paused. Esc to pause or resume where available. | Tap the action shown or Pause |
| Crossing | E for landing sites, R for another pass, Enter to dock | Tap a numbered site, the planet, **Landing sites**, **Keep flying** or **Dock & refit** |
| Approach, landing and departure | Esc or P to pause, Enter to skip the current sequence | Tap Pause or Skip |
| Surface movement | A/D or arrows to move, S to brake, Space to boost, W/S to climb or descend in flight | Hold the matching movement controls |
| Surface actions | Tap E or F for the displayed action. Hold for a survey sweep. | Tap or hold the action button |
| Exploration tools | J for the Journal, T for time, P for photos, R for Recall | Use the Journal, clock, Photo or Recall controls |
| Volume sliders | WASD to navigate, Left/Right to adjust by 1%. Up/Down move between rows, Tab and Shift+Tab step through channels. Home/End jump to 0% or 100%. | Drag the slider or tap its track |
| Menus | WASD or arrows to browse, Tab between groups, Enter to confirm, Esc to pause or go back | Tap a choice |

**Settings** lets you mix music, effects, voice, environment and engines separately. It also includes five difficulties, story audio or captions, separate autofire options, screen shake and background motion.

## Planetary Atlas

[![Cinderreach in the Planetary Atlas](docs/screenshots/planetary-atlas.webp)](docs/screenshots/atlas-mobile.webp)

In the Atlas, use **WASD** or the **arrow keys** to preview a world. The selected planet stays teal as the cyan focus marker moves. Press **Tab** to reach **Land** on a charted planet.

On the landing screen, **Fly** starts focused if there’s only one site. With several, use **W/S** or **Up/Down** to choose a site and **Enter** to fly. **Tab** moves from the selected site to **Fly**. Press **D** or **Right** for **Back**, or **Esc** to return immediately.

Choose **Land** at a campaign refit or visit a charted planet from **Atlas** for unscored free exploration. Start at the coast and travel in either direction. All three regions connect, and each new region becomes a [landing choice](docs/screenshots/landing-map.webp) on your next visit.

Your ship deploys a Nomad buggy or Atlas crawler on solid ground. Over water or open sky, you fly the ship you brought. There’s no fuel limit, countdown or damage. Park on the main road for four seconds to let the controls fade, then listen as the music settles beneath the landscape.

Watch the open sky and water for the first signs of a giant creature. Each world has one. It comes back even after you’ve met it, and stays longer at night. Select **Replay creature** on that world in the Atlas to watch the full encounter again. **Esc** pauses the replay and **Enter** returns to the Atlas.

When it comes close on a live visit, hold **E**, **F** or the action button to call, then ease off Boost. Try cruising with the light swallow or stopping for the crystal stag. Give them longer in a storm. A creature that answers remembers you on this device. Follow its lights to an optional sight if you have one left to find. Your own Journal route takes priority.

At **Lumen Gate**, drive east from Waterfall Coast or west from Tidal Fjords. Follow the swallows through the spray. Cruise over the ridge or boost to jump it. Inside [the valley behind the falls](docs/screenshots/valley.webp), slow down by the amber crystal and answer the bell to light the crystal walls. You can also keep going. Both waterfalls open onto the same continuous road.

At **Omega Spire**, drive west from Inverted ruins or east from Floating islands. Watch the dust rise as you enter the hanging city. Keep steering in the same direction while the buggy rolls onto the ceiling. You can brake halfway across, let gravity take over or turn around and drive back. The horizon stays level.

On Mira Shoal, pause by the shore to [watch the mother and calf surface](docs/screenshots/mira-family.webp). Try **Cyclone eye**. Listen for the gap between a flash and its thunder, then glide into the quieter centre. On Cinderreach, ease off the throttle near a vent to hear the lava bubbling. For a quieter drive, lower **Engines**. **Environment** controls wildlife, weather and the refit bay. **SFX** keeps the landing gear, docking clamps and launch audible.

| Deployment on Lumen Gate | Skimming above Mira Shoal |
|---|---|
| ![Nomad rolling down Vanguard’s ramp](docs/screenshots/rollout.webp) | ![A submerged city beneath the ice](docs/screenshots/surface-day.webp) |

### Night Letters

Rest under open sky at **Night** for six seconds. Night falls naturally as you explore. To change the time yourself, tap the clock or press **T**. Use the clock with Still backgrounds.

At Lumen Gate, someone has folded a map into a paper bird. Open **Journal → Memories** to see the first wing and learn where to find the reply. Each of the seven drawings joins two letters. Find them in either order, in the campaign or in free exploration. Check **Expedition records** in the Atlas for progress.

Once you find a local letter, choose **View sight** below it to see a related place on that planet. On Mira Shoal, the calf’s call leads to Ice choir. During a visit, **Track sight** gives you a bearing. Choose **Back to Memories** to return to the letter, or close the Journal and keep exploring without setting a bearing.

![The completed paper bird in Solenne’s Journal](docs/screenshots/night-letters.webp)

### What can you try on each planet?

Every wonder is part of the continuous road. Take a second pass in the other direction, stop for a photograph or keep going. On a glide cue, **release both movement and Boost**. You can enter at full speed.

| World | Something to try |
|---|---|
| Lumen Gate | Cross the shallows at noon and again at dusk. Watch the arches. Park by the amber crystal and answer the bell. |
| Mira Shoal | Let go over the calf’s wake to lift the ship. Brake to watch the ice settle. |
| Cinderreach | Brake at the blue glint, boost over the ash, then coast, brake or sweep to trace the convoy. |
| Gearhaven | Sit on one end of the balance bridge and watch the other end lift. Come to rest on the central rack to rise towards the train. |
| Korra Vale | Draw out the lantern rays with a bright wake. Coast and let the hatchling lead. |
| Bastion Fall | Brake on the moving dune to uncover the school platform and railway. |
| Vesper Nine | Vary the length of a jump to hear different notes on landing. Listen for an answer. |
| Umbral Rook | Cruise in the last shaft of light to extend a jump above the lantern road. |
| Hive Lathe | Drive across the golden ribs to unfurl the sail and catch the sun. |
| Omega Spire | Coast into a hang between the roads. Boost through the lower arc or brake to return to the ceiling. |
| Aurelia | Follow rising spray up the falls. Dive through the middle into the roots. |
| Ilyra | Set Dusk to raise the twin tide. Find the observatory in a trough, then try Dawn. |
| Nacre | Coast with the calf to open the formation and dive beneath the pod. |
| Solenne | Ride the extra lift at dawn. The light warms and the restored harbours answer in music. |

### What counts as a discovery?

**Five experiences** complete a world. Hear the crew’s story, meet the wildlife, uncover a hidden wonder, restore the weather station and come home under your own power. You can do them in any order across multiple visits.

**Eleven field records** track individual finds and achievements on each planet. **Three optional sights** let you frame a view, repair machinery and listen to a local story. Open **Atlas → Expedition records** for the separate counts, or use the [Explorer’s Journal](docs/screenshots/explorers-journal.webp) to pin a destination.

**Inside the Journal**, start with **Memories** to hear the crew and see what counts towards completion. Open **Landscapes → Sights** to track a view, repair or listening spot. **Wildlife** explains how to meet the local species. **Discoveries** covers minerals, restoration and secrets. **Journey** holds your photograph, circuit, homecoming and the Kestrel transmissions. Your chosen bearing stays visible when you pass another encounter. The action button still works for the nearby stop. At your chosen sight it offers that sight’s activity, even near wildlife. Change or clear the destination to dismiss a guide. Hold the action button again to call it for a new route.

Atlas directions start at the first landing. Once you land, the Journal uses your position, approach direction and local time. Each of the 42 histories has a clue about the landscape. Pass through the area to log it. In a new campaign, the current instruction appears above the story you saved earlier.

<details>
<summary>Field guide · wildlife, sights, rewards and films</summary>

- **Wildlife.** Stop near the [Mist swallows](docs/screenshots/swallow.webp), coast beside a migrating pod or answer a Tuning moth with a held sweep. After a study, hold **E** or the action button to sweep for a destination. Your guide stays on the side of the destination. Turn away and it follows behind you. Turn back and it leads again. Nearby companions fall back during Boost. A brief stop lets them glide past. Stay parked and birds bank away while swimmers dive. Travel on to meet them again or call a guide with a sweep. Wildlife helping you through a wonder stays nearby.
- **Hidden wonders.** The road runs through every encounter. Coast across the ice with a calf on Mira Shoal or play the crystals on Vesper Nine. Drive past freely. If you turn back on the same visit, the Journal remembers the next step.
- **Local secrets.** Try the action in the Journal as you approach the far side of the world. You can also slow down at the site. On your next visit, look for lights in the rock or wildlife returning to the route.
- **Ride echo.** While the secret is missing, choose **Ride echo** at your landing site and try two moves at your own pace. At Lumen Gate, boost and then release both keys to coast. This reveals the same secret you can find by slowing down near Crystal Beach. Choose **End echo** to stop at any time. An echo records the secret. Travel into the region to chart its landing. Older saves keep their unlocked landings.
- **Living Skies.** Approach a planet and look for the local weather ahead of each encounter. The forecast continues into orbit and descent. The middle landing takes you into the strongest weather. On Mira Shoal and Bastion Fall, local conditions affect the current and wind.
- **Weather.** Repair the middle sight to ease the front. Coast or brake at the centre of the middle region’s weather front to restore the station. Choose **Review** to read how the world has changed. Continue in the same direction to complete a circuit back at your ship.
- **Homecoming.** Travel more than 50 m away, return to your landing site and choose **Board** or **Dock**. [Recall](docs/screenshots/retrieval.webp) works anywhere and skips this achievement.
- **Photos.** Change the light in Photo mode and use **Save PNG** for a HUD-free image. Auto and Ultra can save up to 4K. The sky keeps its in-game detail. Low uses the current canvas size. At a viewpoint, **Remember view** keeps one small photo per planet in this browser.
- **Campaign rewards.** A new campaign can earn up to 3,350 points per world, including 200 spendable credits from the relay and station. Claims pay once per run. Pick a bonus for the next sector before leaving. Older checkpoints retain their original scoring on worlds already started.
- **Paint.** Chart all three landings on one world for Horizon, remember one world for Explorer and seven for Dawn. Hear all 14 crew memories for Aurora. All 154 field records earn Zenith.
- **Films.** Replay a remembered world’s finale from its Journal. Collect all 14 fragments for *The missing day*, the 70 histories and samples for *The first lamp*, and 14 full circuits for *The long way home*.

</details>

## Modes and checkpoints

| Mode | Flight | Saving |
|---|---|---|
| Campaign | Follow Kestrel through 14 sectors | Autosave after combat, in orbit, at refit and on departure, plus three manual slots |
| Daily Expedition | Three sectors with the same ship and route for everyone, changing at midnight UTC | Single run |
| Endless Frontier | Survive successive waves with two hull points repaired at each stop | Single run |
| New Game+ | Finish the campaign to unlock a remixed run that remembers your last ending | Manual slots |

**Continue** launches your latest checkpoint. Choose [Saved flights](docs/screenshots/saved-flights.webp) to load a different one. During play, open [Pause → Checkpoints](docs/screenshots/checkpoints.webp) to save the **start of this sector**. Loading restores your entry score, hull, shields, lives and story progress. Ship system changes and the easiest difficulty played are retained. Starting a new campaign asks before replacing an autosave and leaves manual slots intact.

In the campaign, **Orbit** returns you to the planet without replaying combat. Return from the surface to save your discoveries and equipment. **Refit** returns you to the bay with your purchases and drive choice. The last sector's **Escape** restarts the bonus flight until you reach orbit and bank the points. The game doesn't save your exact position on the surface or in a battle.

If a scene download fails during a crossing or cinematic, reconnect and press **Retry** or Enter. Campaign completion is saved before the credits load.

Progress belongs to this browser and device. Clearing site data removes it. Play in one tab. If you see an autosave warning, keep the tab open: reloading can lose changes since the last successful save.

## Difficulty and refits

Try **Pilot** for a first flight. **Elite** gives you less time to dodge a lock than Veteran and repairs up to five hull points between sectors. On Nightmare, a bad crossing can follow you into the next fight.

| Difficulty | Incoming hull damage | Campaign repair | Shield pickup limit |
|---|---:|---:|---:|
| Explorer | 0.75× | Full | 8 |
| Pilot | 1× | Full | 5 |
| Veteran | 1.25× | Full | 4 |
| Elite | 1.35× | +5 | 3 |
| Nightmare | 1.55× | +2 | 2 |

Change difficulty in **Settings** or **Pause**. The easiest tier you played determines the score table. Launch bonuses can put you above the pickup limit. You keep those shields until you take a hit.

The refit bay offers 18 ranks across five systems. Once a system reaches its last rank, select it again to specialise. The first choice **per system** costs 1,800 credits on Explorer, 18,000 on Pilot or 50,000 on Veteran and above. Swap between its two options for free at any later refit. Each option bolts its own parts onto your ship, and the bay shows them on your hull before you choose. Spending credits leaves your score intact.

| System | First option | Second option |
|---|---|---|
| Hull | Regain one hull point every 15 seconds without a hit | Raise maximum hull by two |
| Weapons | Pierce ships and deal 15% extra boss damage | Chain explosions through nearby ships |
| Fire rate | Shorten the main gun cooldown by 12% | Double the damage of every fifth volley |
| Shield | Restore one charge every 18 seconds up to the pickup limit | Return three piercing shots when a shield absorbs a hit |
| Aegis picket | Intercept nearby shots with two drones | Lead moving targets with double-damage missiles |

## Fleet hangar

[![Oriole in the Fleet hangar](docs/screenshots/fleet-hangar.webp)](docs/screenshots/fleet-mobile.webp)

Choose a hull before a new run or switch at a campaign refit. Select a locked silhouette to see how to earn it. The hangar lets you try each signature and compare its stats with your current ship.

<details>
<summary>All nine hulls and how to unlock them</summary>

| Ship | Signature | How to earn it |
|---|---|---|
| Vanguard | Starburst sends a fan of piercing shots | Available at launch |
| Falcon | Slipstream clears shots along your dash | Clear sector 3 |
| Bastion Mk II | Aegis clears nearby shots and grants armoured counterfire | Escort transports in two sectors, win on Veteran or higher, or reach Frontier wave 8 |
| Spectre | Phase cloak breaks pursuit and lets danger pass through | Destroy a named command ship before it retreats |
| Kestrel-R | Echo lock sends homing darts after enemies | Reach sector 8 |
| Tempest | Arc storm chains through up to six targets | Clear sector 9 |
| Leviathan | Escort wing deploys two drones for eight seconds | Complete the campaign |
| Eclipse | Time fold slows hostile projectiles | Complete the campaign on Veteran or higher |
| Oriole | Sunline clears nearby fire and sends three piercing volleys | Collect the crew memory and uncover the hidden wonder on every world |

Clear three distinct campaign sectors with one hull for **Pathfinder** and its Glacier livery, then seven for **Ace** and Solstice. Collect all fourteen Night Letters to unlock **Starlight** on each hull that reaches Ace. At ten, **Commander** lets you choose a second signature in the hangar. Clear all fourteen for the **Legend** finish with twin turquoise cores and a gold plume. Select the ship to keep your choices. Campaign and New Game+ use your chosen signature. Daily and Frontier use the original ability.

Unlocks, mastery and scores stay in this browser. Checkpoint replays count each sector once per hull.

</details>

## Campaign roster

<details>
<summary>Sector mechanics and boss names · spoilers</summary>

| # | Sector | Environmental hook | Boss |
|---:|---|---|---|
| 1 | Aurora Threshold | Ride the northern lights to restore a shield | — |
| 2 | Tideglass Shallows | Shelter behind ice or trigger an ice fracture | — |
| 3 | Ember Monsoon | Lure patrols over erupting volcanic vents | Pyre Herald |
| 4 | Clockwork Causeway | Thread shots through rotating orbital blades | Marshal Vectra |
| 5 | Shatter Reef | Deflect fire around violet crystal fields | Reef Stalker |
| 6 | Debris Gauntlet | Push drifting wreckage into pursuers | Bastion Bulwark |
| 7 | Hollow Choir | Recharge special guns inside an ion storm | Choir Regent |
| 8 | Eclipse Narrows | Shelter behind breakable rock walls or slip into a station’s shadow to break radar lock | Umbral Ark |
| 9 | Swarmfront | Destroy brood nests before they hatch | Hive Maelstrom |
| 10 | Eventide Engine | Curve shots around the gravitational lens | Omega Null |
| 11 | Shattered Crown | Break a ruin to clear nearby shots and damage pursuing wings | Worldbreaker |
| 12 | Mirror Sea | Split shots through crystals against echo dodgers | Gemini |
| 13 | Leviathan Migration | Break orange clamps to free trapped calves | The Harvester |
| 14 | First Light | Shatter solar sails to clear lanes and recharge | The Architect |

**Flying Eclipse Narrows.** The warm brown walls stop incoming shots and bombs. Leave a rock intact for shelter, then shoot it to open a lane. A fresh rock survives one fully upgraded shot. Collisions still hurt. When the Umbral Ark arrives, aim at the amber hardpoint on the right to stop reinforcements. Use the pause before its next gunship launch to line up your shots.

</details>

## Screenshots

<details>
<summary>More screenshots across the 14-world campaign</summary>

| | |
|---|---|
| ![Command deck at Lumen Gate](docs/screenshots/menu.webp) | ![Choose an expedition](docs/screenshots/expeditions.webp) |
| ![Kestrel below a lit station in the opening film](docs/screenshots/prologue.webp) | ![A close view of the docking ring](docs/screenshots/docking.webp) |
| ![Low over Cinderreach’s lava field](docs/screenshots/cinderreach-flight.webp) | ![Flying between Gearhaven’s turning gears](docs/screenshots/gearhaven-flight.webp) |
| ![Down in the crystal canyon on Korra Vale](docs/screenshots/shatter-reef.webp) | ![Umbral Rook’s windows lighting up below](docs/screenshots/eclipse-narrows.webp) |
| ![The road around the black star at Omega Spire](docs/screenshots/eventide.webp) | ![Following the river through Aurelia’s gardens](docs/screenshots/shattered-crown.webp) |
| ![A leviathan passing under the ship on Nacre](docs/screenshots/migration.webp) | ![Inside the shell around Solenne’s star](docs/screenshots/solenne.webp) |

</details>

<details>
<summary>Landing, wildlife and planetary wonders</summary>

| On the way down | On the surface |
|---|---|
| ![Vanguard crossing the atmosphere](docs/screenshots/atmosphere.webp) | ![Nomad rolling out of Vanguard on Lumen Gate](docs/screenshots/rollout.webp) |
| ![Eclipse on articulated legs at Lumen Gate](docs/screenshots/landing-legs.webp) | ![Vanguard lifting the Nomad from a hillside](docs/screenshots/retrieval.webp) |
| ![Lumen Gate’s landing map](docs/screenshots/landing-map.webp) | ![Skimming above the submerged city on Mira Shoal](docs/screenshots/surface-day.webp) |
| ![Crossing Gearhaven’s moving viaduct](docs/screenshots/gearhaven.webp) | ![A sky whale over the cloud nursery on Nacre](docs/screenshots/nacre.webp) |

[Life under the ice on Mira Shoal](docs/screenshots/mira-shoal.webp) · [Driving through the lava fields on Cinderreach](docs/screenshots/cinderreach.webp) · [Landing controls on a phone](docs/screenshots/surface-mobile.webp) · [Inside the Veil of Glass](docs/screenshots/veil-of-glass.webp) · [Lumen Gate at night](docs/screenshots/surface-night.webp) · [Following the reflected light on Ilyra](docs/screenshots/twin-sunset.webp)

[Cloud rays on Nacre](docs/screenshots/cloud-calf.webp) · [The school ferry on Bastion Fall](docs/screenshots/shore-reply.webp) · [Field controls](docs/screenshots/field-pause.webp)

</details>

[Panoramic flight](docs/screenshots/panoramic-flight.webp) · [The last approach to Solenne](docs/screenshots/last-approach.webp) · [Radio](docs/screenshots/flight-radio.webp) · [Undocking](docs/screenshots/undocking.webp)

## Development

Use **Node.js 26.x**, **Bun 1.4.5** and a WebGL-capable browser.

```sh
bun install --frozen-lockfile
bun run dev
```

Open [localhost:5173](http://localhost:5173). To reproduce a particular encounter during development, try [sector 9 with seed 1](http://localhost:5173/?startLevel=9&seed=1). Add `&upgrades=0` for a fresh ship.

### Where to start

| Change | Entry point |
|---|---|
| Flight and combat | [GameScene](src/scenes/GameScene.ts) → [gameplay session](src/scenes/gameScene/gameplaySession.ts) |
| Encounters and bosses | [Level definitions](src/config/levels/definitions) and [level design](docs/level-design.md) |
| Atlas and landing | [SurfaceScene](src/scenes/SurfaceScene.ts) → [expedition](src/scenes/surface/expedition.ts) → [visit transitions](src/scenes/surface/visit.ts) |
| Discoveries and equipment | [Discovery ledger](src/systems/exploration/discoveryLedger.ts) and [rewards](src/systems/exploration/rewards.ts) |
| Graphics and sound | [Art direction](docs/art-direction.md), [shipyard](scripts/shipyard) and [procedural music](docs/procedural-music-system.md) |

See the [documentation map](docs/README.md) for other systems and the [architecture guide](docs/architecture-guidelines.md) for dependency and lifecycle rules.

### Verification

```sh
bun run typecheck
bun run lint
bun run format:check
bun run test
bun run check:architecture
bun run knip
bun run audit:deps
bun run build
bun run bundle:check
bun run release:check
```

Install Chromium with `bunx playwright install chromium`, then use `bun run test:e2e` for desktop and mobile layouts. New `tests/e2e/**/*.spec.ts` files run on both by default. Append `@desktop-only` or `@mobile-only` to restrict a title. Check discovery with `bun run test:e2e --list`. Set `PLAYWRIGHT_PORT` to change the server and browser port together (default 4173).

Use `bunx playwright install webkit` and `bun run test:e2e:webkit` for the opt-in desktop `@webkit` cases, including recovery from a failed scene download. CI shards use only the two Chromium projects. The desktop layout references hide the game canvas. Review all four overlays before accepting intentional changes with `bun run test:e2e visual.spec.ts --update-snapshots`.

After `bun run build`, run `bun run test:webkit` to check packaged startup and landing, then capture a phone-sized sector transfer on the development harness. See the [visual audit](scripts/visual/README.md) for matched reference captures. To profile combat against a 120 Hz target, run `bun run perf:profile --level 9 --hz 120`.

The [v42.4 Foundation checks](docs/performance.md#foundation-v4240-21-december-2026) cover the surface visit phases, keyboard hints, campaign manifest and browser regressions. The core budget is still tight. The changes do not move ending text into the startup download.

### Technology

[![Phaser 4.3.0](https://img.shields.io/badge/Phaser-4.3.0-61dafb?labelColor=132b44)](package.json)
[![WebGL and GLSL](https://img.shields.io/badge/WebGL-GLSL-61dafb?labelColor=132b44)](src/config/surfaceShaders.ts)
[![TypeScript 7.0.2](https://img.shields.io/badge/TypeScript-7.0.2-3178c6?logo=typescript&logoColor=white&labelColor=132b44)](tsconfig.json)
[![Saves in local storage](https://img.shields.io/badge/Saves-local-45ba80?labelColor=132b44)](src/storage)
[![High refresh rendering](https://img.shields.io/badge/Rendering-high%20refresh-61dafb?labelColor=132b44)](docs/performance.md)

[![Vite 8.4.2](https://img.shields.io/badge/Vite-8.4.2-8066dc?logo=vite&logoColor=white&labelColor=132b44)](vite.config.ts)
[![Bun 1.4.5](https://img.shields.io/badge/Bun-1.4.5-f9f1e1?logo=bun&logoColor=white&labelColor=132b44)](package.json)
[![Node.js 26.x](https://img.shields.io/badge/Node.js-26.x-44883e?logo=nodedotjs&logoColor=white&labelColor=132b44)](package.json)
[![Playwright 1.66.0](https://img.shields.io/badge/Playwright-1.66.0-45ba80?labelColor=132b44)](playwright.config.ts)
[![Three.js films and ship art](https://img.shields.io/badge/Three.js-0.187.0-f9f1e1?logo=threedotjs&logoColor=white&labelColor=132b44)](src/films)
[![ESLint](https://img.shields.io/badge/ESLint-checked-8066dc?logo=eslint&logoColor=white&labelColor=132b44)](eslint.config.js)

Phaser runs the game. Three.js renders the 3D films live and loads only when one plays. Arcade Physics advances combat at 60 Hz. [Render interpolation](src/systems/flight/renderMotion.ts) follows the display between steps. WebGL shaders, World3D terrain and WebP sprites share the scene with [HTML and CSS controls](src/ui/styles/controls.css). Web Audio mixes procedural scores, recorded effects and 261 locally hosted voice lines.

Vite packages the campaign and [destination tables](src/config/destinations.ts) separately. Opening the Atlas leaves the driving simulation and optional films unloaded. The same Three.js models are rendered offline into the sprite sheets used in combat and on the surface. ElevenLabs and FFmpeg produce voice and environmental recordings offline. Playing requires no account or external AI service.

### Releases

Update the version in [package.json](package.json), the game badge and the [changelog](CHANGELOG.md). Run `bun run release:check`. Verified merges to `main` deploy to Vercel and publish a GitHub release.

### Release recovery

Open games can request their landing code hours after launch. CI checks the candidate against the public [release manifest](https://space-explorer.net/release.json) after the normal bundle budgets. Production downloads the verified JavaScript, CSS, workers and JSON served by the last release. A missing file, conflicting bytes or an over-budget mandatory set stops deployment. Three more releases may fit, newest first, within 12 MiB of additional files. An incomplete optional set is skipped as a whole.

The current entry and its immediate predecessor must both work after promotion. Verification checks the manifest, live HTML, asset hashes and immutable headers before publishing release notes. If it fails, re-run the failed job to rule out propagation delay. Re-running the same build still protects its predecessor. If a second failure confirms a defect, submit a reviewed revert with a new patch version through the same pipeline. Verify both fresh and previously opened games. An instant alias rollback can strand open tabs on the newer release.

Artwork is shared across releases. Keep paths and dimensions stable. Schema 2 tracks WebP dimensions, SVG view boxes, literal versioned browser storage keys and Journal names. For an intentional migration, document recovery in the matching exception in [releaseContract.ts](scripts/ci/releaseContract.ts). The first upgrade from schema 1 establishes the baseline. This check cannot prove the meaning of saved fields or detect arbitrary computed names. Test loading old saves as well.

## Acknowledgements

Much of this project was built autonomously with [Flow for OpenCode](https://github.com/ddv1982/flow-opencode).

## License

MIT License — see [`LICENSE`](LICENSE).
