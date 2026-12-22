# Campaign and encounter design

## Continuous flight

The pilot follows the lost survey ship Kestrel through ten sectors and continues through four more beyond the gate. Each sector has three seeded approaches. Steering moves the ship independently of the sky and discovery stations pass on fixed bearings. Flying close to a station reveals a log fragment and awards 250 points once per site per run. Combat keeps moving whether the player investigates or flies past. The checkpoint stores discoveries in `PlayerStateData.surveys`.

The ordered campaign comes from `src/config/levels/registry.ts`. Each section supplies its encounter schedule, hazards and music. The offline rhythm report joins these sections to the design notes in `scripts/encounterNotes.ts` by ID. `section.tension` feeds both music intensity and the atmosphere. The three flybys per world live in `src/config/expedition.ts`. During a flyby, the optional patrol replaces ambient enemies and asteroids for five seconds. Section waves and hazards continue.

## Set pieces

- **Directed formations.** One formation can replace ambient spawns at a time. The director samples movement and incoming fire every 210 ms. Seven active ships, 18 hostile shots or an active beam defer the next formation. A hit holds new ambient contacts for 3.8 seconds. From sector 3 onward the transport’s pursuers include a specialist. Orders are scoped to one use of a pooled hull.
- **Commander Veyra** (`rival`). Sectors 2, 4 and 9 feature one rival. Sectors 7 and 10 send a pair. A duel pauses the route and wave clock. Each hull takes 30 hits at the current damage tier. After a defeat Veyra anticipates sustained lateral movement. Rescuing transports in two distinct sectors turns future duels into a friendly pass from sector 4 onward. In campaign and New Game+, a truce counts as one rescue. At 35% hull the last rival holds fire for 4.8 seconds. Keep clear to either side for 1.2 seconds to let her leave. A truce pays no kill bonus. During boss fights she attacks the nearest visible escort first, then helps break the more damaged wing, favouring the battery on a tie. Her 1.05-second attack cycle waits for a shield opening. You land the final hit. She independently intercepts one hostile shot on a predicted close pass, with a 2.2-second cooldown. Beams, mines and bombs still need to be dodged. The save records rescues and duel victories as sector masks.
- **Local terrain.** The route supplies three bearings. Wreckage, rotating machinery and ice drift through those bearings. Shadow cover follows the station and sun. Eventide uses the same lens for star distortion and projectile deflection. Duels and boss arrivals clear active terrain; later boss phase changes can bring local terrain back.
- **Courier** (`courier`). Unarmed gold runner that weaves edge to edge and always drops a power-up.
  Escaping costs nothing. L8 runs them as convoys.
- **Wall** formation. Fills every lane except the wave's `lane`; wide screens get up to three members
  per lane so the open lane stays the only clear way through. `count` caps the total.
- **Echelon** formation. A diagonal staircase stepping away from the nearer screen edge.

Upgrade tiers open in the original ten sectors and stay available beyond the gate (`progressionCaps` in `UpgradesConfig.ts`), and purchased
shields recharge on every respawn.

## Combat and progression

See [Echoes of the Lost](story.md) for named crews, forecasts, and optional radio encounters. The saved doctrine keys `overdrive`, `bulwark` and `salvager` map to Interceptor, Dreadnought and Spectre. Daily and Frontier retain the existing combat rules.

- **AEGIS Picket** becomes purchasable after Level 4. Its fixed flank turrets trim chaff with flat-damage bolts while the main gun remains the dominant damage source. Pickets never target bosses.
- **Main guns** (`config/shipSystems.ts`) start with a standard bolt for two sectors. From sector 3 each hull uses its home gun (`Vanguard`, `Falcon`, and `Eclipse`: Lance; `Bastion Mk II`, `Tempest`, and `Leviathan`: Scatter; `Kestrel-R`, `Spectre` and `Oriole`: Seekers). Q or the swap button cycles Lance → Scatter → Seekers → Lance. Away from the home gun a full charge lasts eight gameplay seconds. At empty the gun returns home. At home the meter refills over 40 seconds plus 0.005 per credited kill. Leaving home requires at least 0.2 charge. Changing specials or returning home is always allowed. The meter starts full every sector, respawn and checkpoint load. The HUD and swap button show the charge and threshold. The second refit explains the selected ship’s cycle. The swap hint persists until the first swap in sector 3.
- **Ship systems** are free one-of-three picks at the refit bay after sectors 3 and 6. They change how the ship plays rather than how hard it hits. A system works without input; the only input is changing one. Once a slot has a pick the player may change it to another option of that slot: freely at every later refit bay (the picks sit beside the upgrade cards and reopen the pick dialog, which Escape dismisses) and mid-run from the pause panel's SYSTEMS tab. The current pick is saved with the run.
- **Run variation.** The seed determines ambient wave choices, mirrored lanes, the sky and the bearing of each station. Retry keeps the seed and New Run draws a fresh one. Enemies, rocks and wormholes use independent streams. Combat timing and the sequence of authored waves stay fixed.
- **Marked Aces** are sparse authored variants of existing enemies. Gold signals double base durability, quadruple score and a guaranteed power-up. A veteran ace uses the larger of the two hull values.
- **Eclipse Narrows.** Three moving corridors narrow from 196 to 188 to 182 units. Each wall rock has 6 HP, enough to survive a 5-damage bolt. Enemy shots and bombs chip away the same cover. Impacts with the ship still deal damage. Wall rocks pay no direct score and drop no pickups. Shattering one can clear nearby shots or finish an enemy, so the pilot can trade cover for a longer kill chain.
- **Flight tips.** ECHO’s caption windows use sector travel time. The rock cue leads the first wall, the shadow cue leads the third station and the hangar cue falls in the quiet approach to the Ark. Tips only start when the radio lane is safe, yield to urgent calls and expire if the opportunity passes. Story Off hides them.
- **Boss arrivals.** The alert and music start at the sector trigger. During the first 2,700 ms of the boss clock, the hull is part of the scenery. The combat body stays disabled, reinforcements wait, and the pilot retains control. In sectors 3–14 the ship comes out of the ground below: it climbs from a crater, drills up through a garden or opens like the shell it was built in. The twins use separate paths and the same clock. Still and reduced motion use a stationary fade. When the hull joins combat, the health bar appears and the attack schedule holds for the full wind-up.
- **Boss volleys are telegraphed.** For up to 400 ms before each volley the boss's core swells and its hardpoints flash white. Each wing breaks after taking 11.5% of maximum hull, rounded up. Losing the drive slows the ship and disables future shield cycles. Advanced bosses can pulse reserve thrust while charging. Losing the battery stops summons and skips every third shot. A shot hitting a broken wing transfers half damage. Breaking both opens the core to 1.5× damage on centred player shots. For hit selection, convert the impact to model space first. The central 20 pixels belong to the core. Shots without an impact position still hit the hull directly.
- **Boss fights are authored rotations.** A boss's whole fight lives in its level file (`BossConfig`): phases start at hull thresholds (any number of them), and each phase steps through an ordered list of attacks, each with its own cooldown, never picked at random. An attack can send the boss to an anchor first (`x` a share of the screen width, `y` pixels from the top) and holds the volley until it arrives, so a safe spot does not stay safe. Shared building blocks live in `entities/enemies/boss/volleys.ts`: arcs, aimed arcs, spirals, escort summons, a wall with one gap, an aimed burst, and a beam that reuses the hazard beam and its telegraph. A shielded attack keeps the hull closed from the previous volley until it fires, and only then.
- **Boss hull and par time.** Each boss has fixed hull and a target time. Use `bun run balance:bosses` to measure fights with representative upgrades. A fast kill pays 200 points per whole second under par. After par, bosses from sector 4 onward shorten cooldowns over 30 seconds. Pause and hit-stop do not advance the fight clock.
- **Max-chain Overdrive** reduces the main-gun cooldown by 15% while the existing chain multiplier remains at x5. It adds no input and ends immediately when the chain falls.

## Design pillars

1. **Authored waves.** Schedule formations and bonuses within each section. Ambient encounters fill the gaps.
2. **One gimmick per level, then remix.** Every level has a single headline mechanic. Later levels
   recombine earlier gimmicks instead of stacking new ones.
3. **Pressure with relief valves.** Popcorn rushes, bonus waves, recovery drops, and a pre-boss lull
   are structural, not accidental. Gentle levels 1-3, ramp 4-7, hard 8-10, expert 11-14.
4. **Telegraph everything.** No silent spawns, no unreadable bullets, no unfair deaths. Danger always
   announces itself.
5. **Score chasing.** A decaying chain multiplier and a graze-fed Surge pulse reward aggression and
   create the one-more-run pull.

## Campaign-wide systems

### Timing and recovery

Run `bun scripts/analyzeEncounterRhythm.ts` to inspect authored wave, hazard and pickup timing. The report uses the same distance clock as `LevelManager`. Pauses, hit-stop and rival duels suspend the route. Boss encounters start at each sector’s configured trigger. The approach gives the pilot time to intercept a recovery pickup before the boss arrives.

### Chain multiplier

- Every credited kill adds 1 to the chain and refreshes a 2.5s decay window.
- Multiplier = 1 + floor(chain / 8), capped at x5. Applies to all kill scores.
- Player hit: chain halved. Player death: chain resets to 0.
- HUD readout next to the score: "CHAIN x3" with a pulse on tier-up; hidden at x1.
- Chain kills feed the spectacle: tier-ups trigger a subtle screen-edge shimmer.

Direct contact still destroys fragile ships and can break formations. It never advances a timed kill wave, adds charge, pays a proximity bonus or generates random loot. Guaranteed drops remain. The first campaign transport saved pays 2,500 points in sector one and 1,250 in each later sector. The rescue bit prevents a second payout within that sector. A manual checkpoint restores the entry score and its matching rescue history.

### Graze Surge

- Graze radius: enemy bullets passing within ~26px of the player ship (without hitting) are grazed,
  once per bullet, marked with a tiny spark.
- Each graze adds 1 to the Surge gauge (capacity 40). Grazed bullets during boss fights count double.
- At full gauge: automatic Surge Pulse. Enemy bullets within 220px are cleared and converted to
  +25 score each. The gauge resets after the pulse.
- No new input required; the pulse is automatic so the mechanic works on touch and keyboard alike.

### Wave choreography

`WaveChoreographer` tracks elapsed gameplay time in each section. Seven lanes cover the viewport with an 8% margin on each side. The formations include lines, columns, vees, rings, pincers, walls, echelons, crescents, braids and staircases. A wormhole telegraph appears 600 ms before arrival. A bonus wave requires every member to be defeated within the configured window. A ship that leaves the screen does not count as a defeat.

### Enemy movement

Scouts turn toward the pilot after entering midfield. Fighters line up on the pilot and hold their heading before a shot. Gunships change flanks after each spread, and bombers fly straight during the last second before dropping a bomb. Divers choose a heading at the start of the dive. Swarms fan out and regroup. Sowers weave across the route as they lay mines. The shared pursuit helper stops steering within 115 vertical pixels of the player.

### Hazards

Solar flares sweep across the screen with a telegraphed gap and clear enemy bullets they cross. Laser lattices leave a narrow vertical route. In Debris Gauntlet, the first lattice sweeps expire before the first cover can appear. Wormholes announce incoming packs before they materialize.

### Boss rotations

Each boss has its own capital ship. Every boss is authored for the rotation engine, each in its own level file; the early bosses teach one idea each (fans, anchors, the aimed burst) and the finale reprises them.

| Level | Boss | Phases | Par |
|---|---|---|---|
| L3 | Pyre Herald | barrage, 2 phases at 50% (no escalation), two attacks each with slow shots and long gaps: kindling (twin ember fans, a fan that leans with its patrol), pyre (faster patrol, turning spiral, the first aimed fan) | 45 s |
| L4 | Marshal Vectra | pressure, 2 phases at 50%; introduces anchors: drill (two line fans, then a crossfire with a pocket under the hull), advance (steps forward to a centre post for the crossfire, then a line fan and a spiral) | 50 s |
| L5 | Reef Stalker | pursuit, 3 phases at 66% and 33%; introduces the aimed burst: stalk (aimed fan, 3-shot lock-on), flank (darts to each edge and fans across the screen, safe under its hull, 4-shot lock-on), frenzy (fast chase, aimed double fan, 5-shot lock-on, wide shatter fan) | 52 s |
| L6 | Bastion Bulwark | bulwark, 3 phases at 66% and 33%: rampart (shield only while charging a wall), breach (flank anchors, aimed burst, rotary), last stand (no shield, pursues, beam) | 50 s |
| L7 | Choir Regent | pressure, 3 phases at 66% and 33%, each a fixed rhythm: hymn (two interleaving fans, then a fan aimed at you), antiphon (outward loft fans that leave the lane under it open, a nave fan that closes it, a cantor's aimed burst), crescendo (rotary, hymn, lofts with a short burst, over a faster patrol) | 58 s |
| L8 | Umbral Ark | carrier (debut), 3 phases at 66% and 33%, each opening with a launch: hangar (fighter pair, crossing broadsides), convoy (1.7 s base cooldown before the gunship and broadside, then aimed flak and rotary fire), narrows (a wall whose gap moves, with a dodger pair launched into it) | 62 s |
| L9 | Hive Maelstrom | maelstrom (debut), 3 phases at 66% and 33%: brood wake (one turning ring fired twice, aimed sting, swarm pairs), maelstrom (counter-rotating rings from a fast patrol, aimed burst), eye of the storm (pursues, full-spin rings, splitter pairs) | 65 s |
| L10 | Omega Null | pressure -> maelstrom (finale switch at 50%), 4 phases at 75%, 50% and 25%: pressure (interleaving fans, aimed burst), siege (shielded wall, gunship guard, aimed fan), maelstrom (counter-rotating rings, low flank beam), null (pursues: beam inside sparse rings, aimed burst, shielded wall) | 70 s |
| L11 | Worldbreaker | Twin arms launch destructible rocks. Losing either hardpoint stops that arm. | 68 s |
| L12 | Gemini | Two independent hulls swap roles every 7.2 seconds. Only the second kill pays a par bonus. | 55 s |
| L13 | The Harvester | Gunships above 60% screen height feed the battery and halve damage until the link breaks. | 64 s |
| L14 | The Architect | Four phases move from a shielded wall to flank beams, predictive pursuit and closing spirals. | 75 s |

## Beyond the Veil

The 42 survey and 42 passage flags are separate exact integers. Use `hasSurvey` and add a flag only after checking it. JavaScript bitwise operations lose the high discoveries. Three separate bits in `freed` persist the calves, one per encounter. Freeing two calves brings the adult into the Harvester and Architect fights. In sector 14 each transport rescue and every ten surveys also add a screening escort, up to eight.

The final passage begins with a 12-second escape. Each gap pays 250 points once. Still mode keeps the sails fixed and samples the horizontal lane two seconds into each pass. The free-flight loop cannot repeat the escape. The two contacts on the final sweep select the [ending](story.md#the-last-crossing). Returning home starts a 63-second epilogue before the campaign record.

## Campaign reference

The [campaign roster](../README.md#campaign-roster) lists the fourteen sectors and bosses. Keep the order aligned with `EXPEDITION`, the planet assets and the profiles in `planetProfiles.ts`. Keep the three approaches per sector in `src/config/flightPaths.ts` in that same order.

### Defensive upgrade pacing

One score point buys one credit. Each armour upgrade adds one hull point. Explorer, Pilot, Veteran and Nightmare scale hull damage by 0.75, 1, 1.25 and 1.55 respectively. Pickup caps are 8, 5, 4 and 2 shields. Purchased gear and earned launch bonuses still apply. Nightmare repairs up to two hull points at the bay. The other tiers repair the full hull. Pilot keeps the first bay prices and later splits the difference between Explorer and Veteran prices, rounded to the nearest hundred.

Each number below is the sector to **clear** before a tier opens. The last purchase is available before First Light.

| Upgrade | Explorer and Pilot | Veteran and Nightmare |
| --- | --- | --- |
| Hull | 1, 2, 4, 6, 8 | 1, 2, 5, 8, 11 |
| Weapons | 1, 3, 5, 7 | 1, 3, 6, 10 |
| Fire rate | 2, 4, 6, 8 | 2, 4, 8, 13 |
| Shield | 3, 6, 9 | 3, 7, 12 |
| Pickets | 4, 6 | 4, 9 |

The Veteran price curve spends 5,500 credits to buy everything at the first stop and 858,500 across all thirteen. The first hull always costs 500. On all settings rapid fire multiplies the purchased interval by 0.7 for eight gameplay seconds. Repeated pickups refresh the same timer. A respawn or checkpoint resets it.

### Fleet Command tactics

The stored keys `low`, `normal` and `high` still refer to the first three tiers. `nightmare` has its own bests. Difficulty is recorded at the easiest tier flown. Sector entry captures the authored wave and boss tuning. Changing the setting affects new attacks and deployments without moving existing warnings.

- Explorer omits flank crossfire. On Pilot a patrol can mark your location after the opening lesson. The warning locks once. Repeating the same position shortens the interval. Veteran and Nightmare add earlier crossfire, lead and veteran formations.
- In the middle of a sector, a command wing can replace ambient spawns when the field is clear. Rael flies a destroyer, Iska launches fighters from a carrier, and Oryx flies a dreadnought. Sectors 10 and 14 can bring two ships together. They withdraw after 19 seconds. The blue drive slows a ship when broken and doubles damage to the central reactor. The amber module controls extra fire or the carrier deck.
- Boss phase changes can bring back the local terrain. The lens continues bending projectiles. Shadow cover and calf encounters stay in the approach. Existing wall gaps and beam warnings survive the difficulty pass.
- Each signature starts ready. Recharge takes 44 gameplay seconds before credits from kills, grazes, rescues and command ships. A signature cannot recharge while active. Specialisations apply to the next campaign launch and persist until changed in the bay.
- The hangar records mastery as a mask of cleared campaign sectors for each hull. A checkpoint replay cannot add a second mark. The daily expedition still supplies a fixed ship.

Use `bun run balance:bosses --hard --sectors 11,12,13,14 --guns lance` to test Veteran refits. Isolated fights skip pickups, crossing rewards and rescues from previous sectors.

## Forecasts and field routes

The third scheduled formation reserves its convoy before the warning on Lumen Gate, Bastion Fall and Hive Lathe when the matching rescue is available. The fork follows the same seeded trajectory as the transport. Pressure can delay arrival. At Bastion Fall the drawn shadow under each moving fragment is exactly the area that clears hostile shots. The alert changes no contact damage or rewards.

The existing loadout pressure can shorten the interval between committed turns by up to 8% for advanced campaign formations. Crews facing repeated seeker use can split around their commander. Existing warnings and boss hitboxes stay fixed.

Each world defines a weather front in `src/config/surfaces.ts`. On the main road, approaching within 600 world units begins to restore the station. Coasting or slowing down within 150 units from either side earns 450 points in a new campaign or 500 on the legacy schedule. Both include 100 spendable credits. A restored station offers a local report. The third sight in each world records a listening moment at its appointed hour. Both preserve signed travel and keep the vehicle on the road. Permanent Atlas records and current campaign claims remain separate.
