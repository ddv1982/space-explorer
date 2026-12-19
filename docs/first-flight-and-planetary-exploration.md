# First flight and planetary exploration

**Working plan · 19 December 2026 · Baseline v35.0.0, `1a96991c`**

Make danger easy to read in the first minute. Give pilots a reason to stop and look around after the battle. **Every constellation has to make its particular view more beautiful than the clean sky. A tie goes to the clean sky.** The player keeps the story either way.

## What we are aiming for

![The original Paper Bird capture with the lighthouse between the letter and the stars](visual-references/paper-bird.jpg)

Use the original Lumen Gate capture above and [the reply on Solenne](visual-references/solenne-v35.webp) as the visual references. The eye can travel from the warm lights on the vehicle to the lighthouse, follow the aurora and finally find a wing. The words have room on the left. The stars have room on the right. Preserve that depth, colour and breathing space. Each planet needs its own composition.

## Work order

### v36 decisions

First-wave inspection identified **scouts** in the opening crescent. They now share the backed wing treatment with fighters and divers. The clock exposes its current time and shortcut separately. On [Mira Shoal](screenshots/mira-family.webp), the large adult stays within the 336-pixel source width and the calf follows. The spare looping pod, the second appearance during descent and the ellipse have been removed.

**Clean sky on every world.** The finer redraw was attractive over Solenne, weak across the aurora and distracting above the observatory. The drawing now lives exclusively in [Journal → Memories](screenshots/night-letters.webp). All fourteen discoveries retain their eligibility. The 42-region matrix below remains a reference for environmental checks. Baseline images are from v35.

The implementation and controlled browser observations are separate from player evidence. Physical devices, independent comparisons and the decision about an optional invitation to travel remain open. No extra hint or travel requirement has been added.

- [x] **1. First wave** — compare enemy silhouettes and prepare the player test.
- [x] **2. Clock** — make the existing time control discoverable on keyboard and touch.
- [x] **3. Mira Shoal** — finish the mother and calf sequence with the constellation hidden.
- [x] **4. Night Letters** — compare three playable scenes and make the keep-or-cut decision before wider production.
- [x] **5. All 14 worlds** — inspect the 42 regional compositions and related environmental effects. Expand star rendering only if step 4 passes.
- [ ] **6. Validation** — run independent playtests, physical-device checks, performance comparisons and the final read-only audit. Start recruiting and collecting baseline observations early.

## 1. First-wave visibility

In the [opening fight](visual-references/first-wave.jpg), find the small enemy crossing the ring around pixel (591, 397). The v35 audit measured roughly 2.2–3.2∶1 local contrast across five enemy patches and 15.8∶1 for a player shot. These are screenshot samples. Whether players miss a threat in motion still needs testing.

- Capture the same seed, steering and camera over rings, dark space and bright cloud. Include the movement hint, first attack, damage flash and an explosion.
- Compare the current look with a thin dark backing under existing fighter and diver wing marks in [markers.ts](../src/systems/battle/markers.ts). Only try a small baked rim if the backing falls short. Check the actual layer order at gameplay scale.
- Keep the planets vivid, hostile shots clearly identifiable and the player easy to track. Preserve timing, hitboxes, score, difficulty and the existing Dim option. Avoid global darkening, warning rings and live glow passes.
- **Decision** — compare normal and dim at 1280 × 720 and 390 × 844. In the five-player test below, keep the change if at least four identify the enemy sooner over rings without more hostile-shot errors. Rework or discard it if another background gets worse.

## 2. Natural discovery and the clock

The [surface HUD](visual-references/surface-clock.jpg) shows time but omits its keyboard hint. **T only advances the local clock.** Tapping the clock does the same. In normal motion the day advances by itself. A no-key Mira Shoal run already recorded the letter after nightfall. Still mode keeps manual time selection available.

- Add a visible **T** key hint for keyboard users and `aria-keyshortcuts="T"` using the shared shortcut treatment. Keep “Change local time” as the accessible action and expose the current phase and time. Give the changing value its own span so [dashboard updates](../src/scenes/surface/dashboard.ts) preserve the key. Check compact layouts and hardware keyboard changes on touch devices.
- Lead with “Rest under open sky at Night for six seconds.” Offer “T changes time” or “Tap the clock to change time” where useful in Memories and Pause. No new interaction or forced tutorial.
- **Decision** — from a fresh Lumen Gate landing, leave the clock alone through natural nightfall, then repeat with two T presses from Day, and with taps. Verify two minute updates, resize, focus, pause and return. A keypress alone never grants progress. Movement resets the wait. Menus and photo framing earn no time. Still mode can earn the same letter. Verify each find once and again after reload.

## 3. Mira Shoal first

| Current surfacing effect | Same moment with just the ring hidden |
|---|---|
| ![Bright ellipse across the mother](visual-references/mira-breach.jpg) | ![Diagnostic capture showing remaining overlap with the ship](visual-references/mira-ring-hidden.jpg) |

These are v35 diagnostic captures. Hiding the ring alone left the overlap intact. The original effect stretched a combat shockwave to about 514 × 38 pixels at peak in this 1280 × 720 shot. The mother reached about 490 pixels across from a 336-pixel source frame. The calf could cross the craft’s reflection.

**Target sequence.** The water darkens under the ice. A few faint lights move together. The mother rises beside the ship, breaks the surface briefly and leaves two uneven ripples behind. A smaller disturbance follows a beat later. The calf catches up as the mother sinks. Leave a quiet stretch of open water afterward.

- [x] Replaced the ellipse with broken glints reserved from the existing particle pool.
- [x] Staggered the animals’ rise and put submerged wildlife below the hull reflection.
- [x] Softened the headlight edge and limited the adult to native frame width. No larger wildlife sheet needed.
- [x] Removed the repeated descent and ambient pod. The guide, habitat and **Breathing ice** escort take priority.
- [x] Used the existing noise and wildlife voices for the rise and response. Critical listening on physical devices remains open.

**Pass when** the pair reads clearly at normal speed and in paused frames, with no glowing oval, floating fins, abrupt opacity changes or distracting overlaps. Replay at dawn, noon, 02:55 and during the storm in all three regions. Check the landing, a skipped landing, Recall, Still, Low, the Journal portrait and any shared film paths. Keep the ship controllable throughout.

## 4. A constellation must earn its place

The [observatory capture](visual-references/mira-observatory.jpg) puts a whale on the dish. The [sanctuary in portrait](visual-references/mira-sanctuary.jpg) puts it over a glowing portal beneath ice. The v35 starlight renderer used almost the same screen position for every world. A universal offset or an opacity adjustment alone cannot solve this.

**First playable comparison.** Use Waterfall coast for the original mood, Frozen observatory for the difficult composition and Solenne’s First lighthouse for the emotional payoff. Keep the same hour, framing, weather, letter state and exposure. Compare the clean sky, v35 and the proposed version. Include a still and a short recording from approach through rest and departure. Review at actual play size, with the HUD both visible and faded.

1. **Place the drawing in the landscape.** Author one or two clear sky areas per suitable regional painting. Project them through the current camera crop. Fit the full paired shape, star glow and text before choosing a location. Reserve landmarks, skyline, storm eye, horizon, controls and captions. Hold the placement steady while visible. Fade before changing anchors or crossing a region boundary.
2. **Make the stars feel distant.** Sketch a recognizable silhouette for each half and a satisfying complete pair. Vary star size and intensity. Let a few stars appear first, then a short, fine thread of light, then the answering shape. Preserve subtle warm and cool differences. Avoid uniform crosses, geometric outlines and repeating pulses. Test a stars-only version alongside faint connecting lines.
3. **Give the scene time.** Let the camera settle. Give an active whale, lightning strike, conversation or major reveal priority. Let the letter arrive at a quiet moment with one soft musical response. Dissolve the lines first when the pilot moves or dawn approaches. Recorded pairs may return quietly on a later rest. Avoid a full-bright overlay on every stop. In Still, show a composed static pose.
4. **Preserve the discovery even if no drawing fits.** Keep [nightSky.ts](../src/systems/exploration/nightSky.ts) responsible for the six-second rule, existing exclusions and one-time save. Presentation can decline to draw, independently of credit. Make both messages readable in Memories immediately. Never postpone progress for weather, screen size or a visual cue. Cancel stale presentations on exit. Preserve seven pairs, fourteen letters, Starlight eligibility, prior saves, survey counts and campaign rewards.

### Release decision

- **Keep a view** only when the new shot beats the clean sky, meets or exceeds the reference’s visual quality, and holds up in motion. Reject any overlap, visible sliding, washed-out detail, flicker or HUD-like diagram. A strong desktop shot earns no automatic approval in portrait.
- **Keep the feature** only if the reference and reply work beautifully as a pair and the difficult shot can gracefully stay clear. Have five independent viewers compare unlabeled versions in alternating order. Aim for at least four preferring the new treatment over the clean sky for each showcase shot. Ask what they saw first and whether anything felt pasted on. A vote cannot waive an obvious visual defect.
- **Cut the sky rendering** if the best attempt still feels like decoration over the art. Keep the correspondence, music, paired stories and unlocks. Let the Journal carry the illustration only if it looks good there. Remove unused rendering code, textures and placement data from the release. Update help, screenshots and release copy to match the decision. No extra quality toggle.

### Pair review log

Start with the three scenes above. If they pass, review each pair below in both discovery orders. Look at each half on its own before revealing the title or the reply. A lone shape should look intentional. Seeing the second should change the meaning of the first. Record a clip and **keep**, **revise** or **cut** for each state. Leave unreviewed drawings out of the shipped sky.

| Story | First world alone | Second world alone | Joined drawing to test | Decision |
|---|---|---|---|---|
| The paper bird | Lumen Gate | Solenne | Two folds become a bird in flight | Journal only |
| Two voices | Mira Shoal | Nacre | A smaller calf answers the mother across a gap of dark sky | Journal only |
| The sun sail | Cinderreach | Hive Lathe | A glint of folded foil becomes a sail under tension | Journal only |
| The borrowed minute | Gearhaven | Ilyra | Two arcs meet at the waist of an hourglass | Journal only |
| The first leaf | Korra Vale | Aurelia | A shoot opens into two leaves | Journal only |
| The kitchen window | Bastion Fall | Umbral Rook | A roofline and a light resolve into a home | Journal only |
| The last string | Vesper Nine | Omega Spire | A hanging bridge becomes a harp | Journal only |

For **Two voices**, try a few uneven stars along the back, a single eye and a suggestion of a tail. Compare that with the current closed outline. Leave water and sky visually distinct. When the real animals surface, give them the entire moment.

## 5. Composition review across all 42 regions

These are starting directions from the v35 desktop inspection. Each cell needs a fresh verdict for the new build. Record **show**, **reframe** or **clear** with a capture for each aspect ratio. Clear means the landscape plays without a constellation. If the sky feature is cut, use this same list to check wildlife, reflections, particles and weather.

| World | First region | Second region | Third region |
|---|---|---|---|
| Lumen Gate | Waterfall coast · match Paper Bird | Tidal fjords · clear the ridge | Crystal beach · protect the beacon |
| Mira Shoal | Frozen observatory · clear the dish | Cyclone eye · wait for calm | Subglacial sanctuary · leave clear |
| Cinderreach | Lava fields · avoid plume | Crater rim · avoid lightning | Abandoned foundry · protect stacks |
| Gearhaven | Clockwork city · protect gears and planet | Generator banks · clear the tower | Floating docks · avoid rails |
| Korra Vale | Lantern forest · above canopy | Coral gardens · keep the pool clear | Nesting grounds · protect branches |
| Bastion Fall | Ship graveyard · avoid wreck | Buried settlement · wait for dust | Sandstone canyon · protect skyline |
| Vesper Nine | Crystal valley · clear the planet | Singing caves · leave enclosed views clear | Lunar ridge · protect moon and aurora |
| Umbral Rook | Eclipse city · protect eclipse | Hidden harbour · clear rooftops | Cathedral · protect spires |
| Hive Lathe | Solar factory · avoid sails | Energy collectors · leave bright machinery clear | Industrial ruins · avoid arches |
| Omega Spire | Gravity valley · above disc | Floating islands · clear the vortex | Inverted ruins · leave ceiling views clear |
| Aurelia | Hanging gardens · above terraces | Waterfall city · clear dome | Flooded sanctuary · avoid glare |
| Ilyra | Mirror ocean · open sky reference | Crystal islands · protect crystal | Twin-sun coast · protect both suns |
| Nacre | Cloud nursery · protect the pod | Migration route · yield to wildlife | Sky sanctuary · clear the nest |
| Solenne | First lighthouse · protect the reply | Solar temple · avoid solar disc | Dawn valley · leave sunrise clear |

Check eastbound and westbound travel, idle zoom, boost, boundary blends, resize, camera framing and repeated visits. Review stray shapes, low-resolution textures, repeated wildlife, light beams, reflection seams, abrupt transitions and oversized particles. Prioritize visible failures with matched captures. Keep the continuous road, local physics, relaxed pacing and open views.

## 6. Independent validation and release

**First-time players.** Use five newcomers with clean profiles. Before explaining the controls, give each 15 minutes and one goal. “Take a flight, help someone if you can, and bring back something you’d want to show a friend.” Use a separate Atlas profile if a pilot has yet to reach a landing. Record first intentional shot, missed threats, escort recognition, clock discovery, voluntary stops and what they remember. Ask “What changed because of you?” Run the controlled comparisons afterward to avoid giving away the solution.

**Return visits.** The audit collected all letters at the pads. Check if pilots voluntarily travel after a find. Only if they repeatedly leave immediately, compare three further landings with and without a single optional hint toward an existing sight such as Ice choir. Retain the hint only if more pilots explore and everyone can still collect and leave freely. No new map markers, mandatory detours, meters or grind.

**Device and audio checks.** Test at 1280 × 720, 390 × 844, 844 × 390, tablet and ultrawide. Include physical iPhone/Safari and Android/Chrome, a high-refresh display and a sustained session on a warm device. Record hardware, browser, refresh, viewport, input and quality. Exercise rotation, sleep/resume, touch and keyboard switching, Auto/Low, Still, reduced motion and muted audio. Listen on speakers and headphones. Label unavailable checks as outstanding. Emulated phone sizes cover layout only.

**Architecture and performance.** Keep art data in the lazy destinations catalogue. Keep projection in the scene layer and progress in the simulation. Reuse pooled actors and baked textures. Avoid runtime pixel analysis, per-frame allocations, new full-screen passes or shader compilation during play. Release every temporary resource on exit. Remove superseded effects and dead paths. Compare matched v35 and candidate captures on the same hardware for frame p95/p99, long frames, draws, uploads and memory after repeated landings. Preserve the [current budgets](performance.md), including 38 combat draws and zero mid-play compiles. Measure before considering higher-resolution assets.

**Evidence for handoff.** Keep a before/after pair and motion clip for each changed scene, plus the clean-sky comparison. Record the test result, remaining risks and decision. Run focused simulation and browser regressions, the repository quality gates and production build. Check a fresh start, failure and retry, checkpoint reload, Journal persistence, Recall and a late-sector rescue. Finish with a separate read-only GameDev Craft audit. Distinguish observed results, hypotheses and untested hardware.
