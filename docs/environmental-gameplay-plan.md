# Weather and environmental gameplay

Investigation of v37.0.0 (`e26e52aa`), 19 December 2026. The reference experience is a first visit to Omega Spire. Dust rises, the vehicle follows it onto the ceiling, and the player can keep driving with the controls they already know.

**Goal.** From orbit, recognise the destination and anticipate a useful choice. On the road, see the local rule in action, try it and get a response close enough to see. Give the player time to enjoy what happens afterwards. A player who keeps going can always finish the flight, take the continuous road or leave via Recall.

## Living Skies · v38 implementation

The following investigation records the original v37 findings and proposed experiments. In v38, the seeded forecast carries elapsed time across the ordinary flight, crossing and descent. Local weather drives the current on Mira Shoal and wind on Bastion Fall. The other planets retain their own terrain and movement rules. Repairing machinery eases weather to 68% strength. Restoring the station brings it to 42%. The map uses the station's regional forecast even when the player is sheltered.

The early flight cues use the existing planet shader. A migration suppresses the replaced encounter's cue. The first three reference journeys now have a nearby response to slowing, loading a counterweight or coasting into the wake. Gearhaven's extra lift decays gradually while the pilot drives. The other worlds use their existing scenery, lights, animals and forces. Ilyra keeps its two painted suns, and the tide accepts a stop without a forced turn.

**Automated checks.** An assisted campaign reached the ending through all 14 crossings. A simulation of 1,344 drives used all three pads, both directions, cruise and Boost, starter and full equipment, and four time-step sequences. Every drive left the wonder without stalling or completing it by accident. All 96 deliberate Vesper Nine returns completed the notes. The Journal showed FRONT, EASING and CALM in separate states. See the [performance notes](./performance.md#living-skies--v38) for rendering checks.

**Open validation.** The five-person recognition study, physical phone checks, high-refresh endurance and listening sessions remain open. The acceptance criteria below are targets for that work. Automated runs cannot establish whether a new player understands a cue or prefers the view.

## What survives the review

- Keep the approach profiles, receding departure world, restrained parallax and mirrored arrival. The v37 projection check found a larger destination disc at arrival on all 42 paths across four layouts in Glide. Two Umbral Rook paths preserve a temporary retreat for playable shadows. Still holds the view. Preserve these exceptions.
- Keep the existing combat interactions. The [weather swell](../src/scenes/gameScene/flightLandscape.ts) anticipates scheduled encounters, but a general brightening tells the pilot little about which side to shelter on or when to fire. Test those decisions directly.
- Every surface already has local forces, an optional wonder, a weather front and a station. The earlier 448 paired simulations found changed vehicle trajectories on Mira Shoal and Korra Vale between v36.2 and v37. Other worlds gained visual feedback or kept existing mechanics. The remaining question is what players can recognise and deliberately repeat.
- Preserve the paintings, current wildlife scale and quiet crossings. Keep marine bodies in water and Nacre's winged rays in air. A rescue or a story appearance needs a purpose and an exit. Omit a new effect whenever the underlying view tells the story better.

## What weather actually does

All 14 worlds have a [seeded forecast](../src/systems/weather/forecast.ts). On the ground, [climate](../src/scenes/surface/climate.ts) combines a moving middle band, local squalls and occasional passing fronts. The band starts building near road coordinate 4200, peaks from 6200 to 9500, and falls away by 11500 before its drift of up to 680 units. The three pads are at 0, 6100 and 11800. An early visit can easily miss the strongest weather. The clock shortcut changes local time of day. There is no need to press it to make weather happen.

**What I checked.** In Chromium I entered all 14 middle landings through the Atlas on a test profile with the regions open. Each had an active weather signal. Separately, I sampled each world's three pad coordinates at the same instant just after deployment, before restoration. Eight first pads read zero, Umbral Rook read about 0.08 and all 14 middle pads were active. The first four worlds all showed activity at the first pad. These readings describe the weather layer at that moment. They exclude effects painted into the scene and say nothing about how often a storm occurs over an entire visit.

- Lumen Gate, Aurelia and Nacre use actual rain streaks, rain audio and a clearing rainbow. The others use snow-like flecks, dust, rising embers or luminous particles, with regional lighting, water, wind and sky effects. A named forecast can be hard to identify. For example, Vesper Nine advertises a meteor shower, but [shower events](../src/systems/exploration/frontier.ts) are scheduled separately from its front.
- A crossing can pass its forecast to the landing picker and surface. The [crossing](../src/scenes/passage/vista.ts) creates a fresh planet from the seed after combat. Atlas and refit can also start fresh. The world identity carries through, while an individual front's phase can restart.
- The [surface frame](../src/scenes/surface/expeditionFrame.ts) feeds global activity into [vehicle forces](../src/systems/exploration/forces.ts). Only Mira and Bastion read that parameter. In a ten-second drive from pad two on each planet, scaling that input to 42% changed motion on those two alone. This was an isolated input test. Today's repairs soften the local weather presentation without scaling that physics input. Gravity, terrain, tides, daylight and coasting have separate effects.
- Both a recorded machinery repair and a restored station reduce the local weather multiplier toward 0.42. I simulated the repair flag at coordinate 8000 and saw the reduction on all 14. The [map](../src/scenes/surface/routeMap.ts) labels the front from the station bit alone and uses raw forecast activity. It can still read FRONT after a repair. Keep the two discoveries distinct and make the words describe what each changed.

## Delivery plan

### 1. Fix discoveries that teach the wrong action

**Vesper Nine first.** The high and middle crystals are 300 units apart and both accept distances under 152. In the four-unit overlap an eastbound player can earn the return note while still travelling away. I reproduced this in the running game with controlled simulation steps. From the first pad, hold right at cruise. At 60 Hz the last two notes registered on consecutive frames at x = 3368.21 and 3370.75. At 30 and 120 Hz the same drive stopped at two. The [current test](../tests/horizons.test.ts) checks uninterrupted passes at 50 ms steps and relocates to each target for the solution.

Give the note sequence distinct contact zones and require a genuine return into the middle after sounding the high crystal. Keep left, right, middle from both approaches. Let contact make a brief local shimmer and an accepted note stay visibly lit. Test continuous drive, a stop between crystals, reversal, muted audio and replay. No forward-only pass may award the return. A deliberate return must work at all tested cadences with starter and full equipment.

**Ilyra.** Set dusk before the span, boost through the first two steps and brake as soon as the second registers. In both directions at 30, 60 and 120 Hz this completed the wonder without turning. I confirmed the eastbound case in Chromium. Keep this gentle solution. Replace the fixed turn instruction with “Stop or sweep where the reflections meet.” Give a return bearing only after overshooting. Verify the Journal, HUD, sweep, natural stop, overshoot and return agree.

**Cinderreach.** The first brake targets at 2845 and 3605 have zero lift from the vent wave. The nearest peaks are about 483 and 219 units away. The step particles follow the goal while the ground heat follows the force. Separate the cool stopping place from the hot launch point in the clue and artwork. Test that the rising ash points at the real lift from either direction. Keep existing terrain and station placements.

**Baseline for regression.** I simulated 504 uninterrupted drives across 14 worlds, three starting pads, both directions, cruise and Boost, and fixed 30/60/120 Hz steps. Starter equipment, zero weather input, advancing local time, through the first exit from the wonder. All exited. The only two automatic completions were eastbound Vesper Nine at 60 Hz from pads one and three. Repeat with actual weather, mixed frame intervals and deliberate solutions. Keep small deterministic reproductions in the suite.

### 2. Make one weather model explain what the player sees

1. Extract the local front calculation into the exploration simulation. Sample at the vehicle's position and simulation time. Give rendering, audio and the Journal access to the same location, strength, shelter and repair state. Use global activity for the broader forecast. Keep the map's station marker anchored to the station. Separate “front easing” after a machinery repair from the completed station record, including on repeat visits.
2. Carry a transient forecast phase through an ordinary same-world combat exit, crossing and descent. Keep the route clock, actual collision geometry and weather clock independent. Preserve a deterministic starting forecast for direct Atlas, refit, checkpoint and different-world arrivals. Test skip, detour, duel, boss, pause, resize and retry. Never let a weather change move a landing target.
3. Give each world an onset, a short expressive peak and a clearing. Show an early distant sign from the first region. Keep open stretches and an identifiable refuge. Replace the same wonder tip at every pad with a relevant local observation where it helps. Never make a player wait for a random event, clock phase or storm to travel. Leave the existing optional time-of-day discoveries intact.
4. Prototype any change to steering forces separately on Mira and Bastion. Bound it to the existing handling envelope. Brake must always work, a parked vehicle stays parked and no gust starts movement. Use terrain, sound and wildlife on other worlds before adding more forces. Validate the same inputs against Glide, Still, reduced motion and Low. The displayed effect can simplify while the action stays available.

### 3. Prove the idea on three journeys

**Lumen Gate · first impression.** In flight let a distant turquoise band point to the existing playable aurora. Keep the rideable edge distinct and preserve the 700 ms shield rule. On approach let rain cross the water ahead. At the falls, slowing opens the spray and a broken reflection of the ferry lamp becomes visible beside the rover. The reflection leads inward until the real lamp comes into frame. Entering shelter softens the rain and reveals the bell. Test with sound off and again with speakers.

**Gearhaven · player control.** Let a restrained arc in the cloud layer anticipate a gap in the real rotor. The blades block both teams' shots. Derive the cue from the same pass, orientation and active window. On the road, let the nearest brass linkage settle under the wheels, then carry that movement down the rail when the player accelerates. Prototype a gentle change in the centre ramp after settling, so a straight run and a loaded run feel different. Reverse to unwind it. Keep a safe unassisted crossing.

The camera explains why both need local feedback. In positioned checks from each side at 1280×720 and 390×844, the ferry house at the falls and the opposite piston at the first stop were entirely offscreen. At 844×390 the eastbound edge could peek in. In paired Gearhaven drives, the opposite platform was already nearly fully raised on a straight run. Its height differed by less than one road unit on reaching it after a 2.5-second stop versus driving through. The train rail already responds. Use that visible linkage instead of pulling the camera back.

**Mira Shoal · weather and wildlife.** Let cracks form as the ice intercepts fire, with a clear warning only when the campaign fracture is armed. Carry the turn of the cyclone into blowing snow. Let snow thin over the sheltered wake. Releasing thrust brings the crest under the skimmer, braking lets the calf catch up. A player should be able to reproduce the ride in clear weather too. Check the family stays below the surface reflection with no ring, duplicate entrance or obstruction of the horizon.

**Decision before wider rollout.** Give five fresh pilots a normal flight and optional landing without explaining the intended action. Ask what changed, then invite a return from the opposite direction. Seek four of five able to predict the combat opportunity, reproduce the surface response and leave unaided for each prototype. Compare matched clips against v37 in alternating order. Check that they can order departure, transit and arrival, recognise the same landmark and still spot scouts and shots over rings, bright cloud and dark space. If a cue hides a threat or spoils a favourite view, simplify it or remove it. This is a small design check, not a population estimate.

### 4. Finish the other worlds in small groups

Each row pairs an existing combat choice with a proposed local weather response. Keep only changes that make the decision easier to recognise or more satisfying to repeat.

| World and weather | Flight cue | Surface action and acceptance test |
|---|---|---|
| Cinderreach · Ashfall | Fissures warn of the actual eruption. | See ash lift before launch, cool the glass by slowing, then cross safely under Boost. |
| Vesper Nine · Meteor shower | Echo the storm belt's rhythm where it offers recharge. | Let one distant trail answer a correct note. Solve the sequence muted without mistaking proximity for progress. |
| Ilyra · Solar frost | Use twin reflections to frame the mirror that splits shots. | Trace the standing tide in frost. Read the meeting point from either side with exactly the two authored suns. |
| Korra Vale · Spore bloom | A fan of light previews prism deflection. | Coasting parts spores along the young ray's wake. Follow it to the lantern without covering the reef. |
| Aurelia · Cloudburst | Rain breaks around destructible ruins. | See the rising spray, climb into it, dive through the centre and rise again. Passive lift and commanded climb must read differently. |
| Nacre · Thunderhead | Keep the rescue clamp legible against cloud. | A ray banks where the sheltered glide begins. Coast, then descend with the family. Preserve a solo route and respect rescue history. |
| Bastion Fall · Dust wall | A break in dust outlines usable wreck cover. | Read the wind over the dune, brake to hold it and uncover the railway. Check the shelter from both sides. |
| Umbral Rook · Shadow fog | Use only the real station shadow for concealment. | Windows open through fog in the floating speed band. Repeat the dusk ferry and all protected shadow comparisons. |
| Hive Lathe · Plasma storm | The nest's own pulse warns of a possible hatch. | Follow a break in the plasma along the ribs, align the mirror and see the sail open. Keep the landing clear. |
| Omega Spire · Gravity shear | Preserve the one lens that bends actual fire. | Use rising dust before the existing inversion. Prove both transfers, braking and reversing still work with motion reduced. |
| Solenne · Solar flare | Light catches the sail that can be kept as cover or broken for charge. | Climb into dawn. Let restored harbours answer in order and give a first visitor one complete lighthouse reply. |

Check the encounter actually scheduled before previewing it. On sectors 5, 7 and 9 the second encounter can be a migration. Suppress any prism, storm or nest cue that would promise the wrong interaction.

### 5. Release checks for every group

- **Play and art.** Run each of the 42 approaches and arrivals, both mirrors, all 42 pads, both directions, old and fresh saves, campaign and free exploration. Include Daily, Frontier and New Game+ combat, high damage, optional encounters skipped, free driving, Journal tracking, Photo, Recall and return. Check first visits and restored scenes in motion, with keyboard, touch and muted sound. Inspect desktop, portrait, short landscape, ultrawide and live rotation.
- **Comfort and performance.** Keep Dim, Low, Auto, Still and OS reduced motion usable. Reuse masks and pools. Avoid extra sky actors, full-screen passes and per-frame allocations. Keep the [bundle and rendering limits](./performance.md). v37 had about 0.84 KiB raw core and 0.21 KiB raw surface headroom. Recover room before adding logic. Keep prose and authored data in the lazy catalogues. Require at most 38 combat draws and zero mid-play shader compiles.
- **Device evidence.** Compare matched release builds on a physical iPhone, Android and high-refresh desktop. Three cold and three warm runs, then 20 minutes under load. Separate quiet and shared-GPU runs. Record frame intervals, uploads, actual resolution, effects pressure and memory. Recheck hit-stop, streamed region boundaries, inversion and repeated returns. Reject reproducible stalls or reduced quality. Listen on speakers and headphones for weather masking music, threats or dialogue.
- **Sign-off.** Save matched before/after clips and test results per slice. Review art and gameplay independently, then repeat the GameDev Craft audit on the release candidate. Preserve save compatibility, optional rewards, the one road, existing controls and open skies. No new checklist, resource meter or required detour. The player sessions, physical-device runs and critical listening are outstanding.
