# Following a discovery from the Journal to the road

True Bearing · v36.2.0 · 19 December 2026 · comparison build `4d8e40b1`

A player who chooses a place should be able to follow the animal, stop for something unexpected and still know where they were going. Someone who never picks a destination can keep wandering.

## Release findings

The route check now found the chosen name on every approach, including all 398 that previously lost it at least once. The shortest interaction window rose from 0.72 to 1.05 seconds. That is the time available when driving straight through at speed. Players can stop or turn back.

The check for wildlife taking priority at the centre now passes for every sight. A wider sweep covered the centre and both edges of each interaction radius at 288 times of day, with and without previously studied wildlife and a recorded sight. All 145,152 samples offered the expected action.

The Journal now returns to the originating letter or landscape. The desktop browser checks covered Chromium, WebKit and Firefox at three viewport sizes. The [performance notes](./performance.md#true-bearing--v362) give the conditions of the paired drives. Independent player and phone sessions remain open.

## Reproduction notes for v36.1

- **All 42 sights offered an action in the route simulation.** Every one of 504 drives produced the correct interaction somewhere in range. That includes all three landings on each of 14 planets, both directions, cruise and boost. It does not mean the action stays available at the marker.
- **The selected destination can disappear.** On 146 of 252 shortest approaches, another hint replaced the selected name before arrival. Restricting this to sights linked from Night Letters gave 48 of 84, with at least one interruption on every planet. The longest continuous gap was 10.25 seconds, while passing Keel stone en route to Inverted arch on Omega Spire.
- **The production build reproduced the conflict.** At Mira Shoal, track Ice choir from Cyclone eye and boost east. Around five seconds in, the display announces Elara’s cup, then offers Warm spring repairs. Around ten seconds in it prompts the pilot to brake at Below the white ice. Ice choir is still selected. Both desktop and short landscape runs reached it at about 29 seconds. Set Night, Listen, recording the sight and Recall all worked.
- **The Journal opens the right sight.** The return path loses the place the player was reading. This happened in all nine desktop browser and viewport combinations tested.
- **There is a separate first-flight question.** A scripted pilot can finish the first sector doing nothing. In three desktop seeds that cost one life and earned zero points each time. The escort pilot rescued the crew in all three. The sweeping pilot scored more on every seed and rescued nobody. These are useful differences between strategies. We still need to learn whether newcomers understand the choice.

## Regression checks for v36.2

### 1. End a flight when its destination changes

With the Mist swallow studied and Lumen Gate’s letter unlocked, stay parked at Waterfall coast. Open the letter, choose The tide bell, track it and hold E to sweep. The animal leads west, 683 m. Reopen the Journal, select Curtain of rain and track it. The HUD should say 125 m east. The old guide should fade away. Sweep again to invite the swallow east.

- Switch, clear, record and replace the sight with a discovery pin. Test both Journal and Pause. No stale guide should appear after resuming.
- Preview a different sight, collect a mineral or pass another prompt. Keep the current flight. Travelling against the bearing changes the animal’s heading independently of the direction it leads at rest.
- Check the 12-second timeout, westbound longitude wrap, skimmers, escorts, the farewell at the pad and reduced motion. See [SurveyTools](../src/systems/exploration/surveyTools.ts) and [the exploration tests](../tests/horizons.test.ts).

### 2. Honour the chosen action at the marker

Track Basalt veins on Cinderreach and stop at its centre at noon. The Cinder kite habitat is 155 world units away, inside the 185-unit wildlife radius. In v36.1 the wildlife prompt won 51 of 288 five-minute clock samples.

- A tracked sight offers Set Night first. One press stops the rover and changes the time. A second press opens the repair. Complete it and check the recorded sight. Return at noon and study the kite.
- Clear the bearing or arrive with no selection to check the normal wildlife priority. Boarding and active echoes still own their actions. Check both edges of the overlap, braking and reversing.

### 3. Keep the route readable without filling the sky

![On Mira Shoal the Ice choir bearing stays above a nearby Warm spring repair while the crew speaks.](./visual-references/ice-choir-bearing.jpg)

Follow Ice choir from Cyclone eye. Watch for the optional repair, the weather station and an incoming transmission. The destination and distance should remain visible. At the selected sight, one arrival prompt replaces the distance. Verify the same behaviour when a discovery is pinned and when the next wonder step changes. Check idle fade, hidden bearings, Pause, Photo, Recall and the inverted stretch on Omega Spire.

In 73 of 84 shortest letter approaches, the first sight prompt offered a time change. The Journal already names the phase. Check whether pilots notice it before adding more text. Keep the six-second Night Letter discovery spontaneous.

### 4. Return to the letter

Open Mira Shoal’s Journal from the Atlas. From Memories press Tab and Enter on View sight · Ice choir. Back to Memories should restore the letter and focus its link. Repeat after changing sights, using a map marker and rotating the viewport. From Landscapes, return to the selected record with focus on Sights. Opening a tracked sight directly falls back to Landscapes. Escape and J still close the Journal. Browsing should leave the bearing and local hour alone.

Check both Atlas and driving. Desktop WebKit can leave the pointer-opened Journal button unfocused on dismissal. Verify keyboard activation separately. Driving controls deliberately release pointer focus so Space can boost.

## Independent playtest plan

Run the first sessions on v36.1 before showing any proposed changes. Record observations separately from interpretations. Five people can reveal repeated problems. They cannot establish population-wide rates.

1. **Unaided first flight.** Give five independent newcomers fresh profiles and 15 minutes each. Say “Take a flight and bring back something you’d show a friend.” Record the first intentional shot, first missed threat, whether they spot the rescue, and the moment they decide to land or continue. Ask “What changed because of you?” Avoid mentioning the clock, crew reward or letters.
2. **Bright terrain.** The [previous investigation](./first-flight-and-planetary-exploration.md) and v36.1 capture at sector 1, seed 18, about 7.35 seconds identify a weak scout against the bright planet. A brightness sample misses the dark silhouette. Use moving trials over bright cloud, rings and dark space. Ask pilots to identify a scout and a hostile shot while steering. Record time to identify and missed projectiles. If misses repeat, compare one restrained outer hull edge using existing art or tactical ink. Alternate order. Keep the variant only if at least four of five improve on bright scenes without more projectile errors. Keep friendly variants distinguishable.
3. **Rescue feedback.** If multiple pilots miss the consequence, try a short acknowledgement from the existing crew when safe, with a matching caption. Check comprehension with sound off and radio disabled. Keep it only if pilots can explain who they helped and recognise that fighting on is valid. Leave difficulty, scores and rewards unchanged during this experiment.
4. **Voluntary exploration.** After the unaided flight, offer matched saves with an available letter. Alternate order and planets across pilots. Compare three visits with the link and three without per pilot. Record voluntary departures, locating the correct sight, overshoots, return to the letter, and unaided Recall. Ask what made them curious. If travel does not increase or leaving becomes harder, try one shorter place-specific line before adding another mechanic.

**Observer sheet** — one row per attempt

| Pilot / device | Build / seed / order | First action and time | Miss or hesitation | Rescue understood | Chosen sight / arrived | Left unaided | Exact words |
|---|---|---|---|---|---|---|---|
| | | | | | | | |

## Hardware checks still needed

Repeat the boosted runs on a physical iPhone, an Android phone and a high-refresh desktop. Record frame intervals, heat over a longer session, sleep, rotation, touch steering and audio recovery. Check headphones and speakers, Auto and Low, Still and normal motion. Compare one quiet machine run with one under load. Keep the bright landscapes, optional encounters, one road and direct Recall throughout.

## Evidence and limits

The simulation used the game’s Rover, Journey, SurveyTools and guidance at 60 steps per second, standard arrival time, no cargo upgrades, no weather force and no deliberate stops. It counted missing destination names before the first matching cue. A separate check sampled each sight centre every five game minutes with an empty discovery mask. The route check does not model every radio line, human reaction time or completion of each activity.

Packaged browser checks used disposable profiles with prior progress for the relevant interactions. The guide reversal was repeated twice on the packaged game and twice with a development observer reading guide state. Desktop WebKit and mobile-sized viewports do not establish phone behaviour. Firefox used a compatible locally cached Playwright installation. The baseline exploration unit file passed all 24 tests. The candidate passed all 26. The opening probe used `bun run balance:opening 3` for 21 scripted trials. The baseline investigation covered scripted sessions. Player preference, phone performance and an unaided campaign remain unverified.
