# Space Explorer gameplay roadmap

**Baseline and original proposal for v12.1.0 at `2d1491c` · 14 December 2026**

The moment to build around is a pilot breaking formation to follow a strange signal, surviving the detour and recognising the ship that comes back to help several sectors later. The campaign already supports that story. Make it easy to notice, satisfying to fly and worth retelling.

**First milestone** — Give a new player a memorable flight from Lumen Gate through Pyre Herald, then watch whether they launch into Gearhaven unprompted. Use that result to decide which changes deserve a full campaign rollout. Preserve the glide, generous first landing, quiet crossings and freedom to ignore a signal.

## Implementation and playtest handoff

The v13 implementation includes an optional Normal drive trial, repeatable synthetic pilots, contact scoring, early flight cues, a refit log, crew callbacks, route-dependent escort timing and an ending recap. The original measurements below describe the previous build. The proposed human thresholds remain unmeasured.

Run `bun run balance:opening` locally for 12 seeds, or `bun run balance:opening 1` for one seed. Each browser context starts with a stock Vanguard. The five desktop patterns include an escort pilot that follows the visible transport and a dodge pilot that reacts only to nearby shots. The two phone layouts test stationary fire. The benchmark reports synthetic outcomes to standard output. There is no player instrumentation, database, new storage key or remote reporting.

In the 84-run development sample all 12 idle pilots finished with zero credits, all 12 escort pilots saved a transport, and 11 of the 12 sweeping pilots found at least one site. Portrait stationary fire still scored higher than landscape. Test targeting and exposure on real devices before changing the economy. For volunteer sessions use anonymous group tallies only. Do not retain identifiers, recordings, input traces or individual profiles.

## What the investigation found

### The first refit rewards collisions

I ran 60 scripted opening sectors on Normal. Every run reached the sector completion trigger. On desktop, all 12 idle ships could buy both upgrades available at the first refit. Eleven lost a life. The cost of getting hit is real, but the game still pays for it.

| Input | Viewport | Credits before crossing, range | Median¹ | Runs losing a life | Runs finding a site |
|---|---|---:|---:|---:|---:|
| Idle | 1280 × 720 | 2,650–3,425 | 2,888 | 11/12 | 0/12 |
| Fire from centre | 1280 × 720 | 5,300–8,900 | 7,688 | 0/12 | 0/12 |
| Fire and sweep | 1280 × 720 | 6,350–10,625 | 7,888 | 4/12 | 12/12 |
| Fire from centre | 390 × 844 | 9,975–14,500 | 11,975 | 0/12 | 0/12 |
| Fire from centre | 844 × 390 | 3,400–5,325 | 4,000 | 2/12 | 0/12 |

¹ Rounded to the nearest credit. [All 60 results](sector-1-baseline.csv) and methods below. These are input experiments. A person anticipating danger or deliberately escorting a ship will play differently.

- **34,900 of 35,700 idle points** arrived inside the enemy contact handler. A collision can kill a ship, trigger the normal kill reward and add 75 proximity points. Even subtracting every 75-point award from those runs leaves at least 1,750 credits, above the 1,300 needed for both upgrades. Changing the bonus alone misses the problem.
- **Moving revealed the game.** The sweep found a site every time, yet its median score barely beat stationary fire. No script completed an escort. None tried to follow a transport, so that last result says little about what humans understand.
- **Screen shape matters.** Portrait stationary fire earned nearly three times the landscape median. Check firing lanes, enemy exposure and time to react before changing prices. The experiment isolates viewport dimensions, not touch handling.

Trace the rewards through [CollisionManager](../src/systems/CollisionManager.ts), [EnemyBase](../src/entities/enemies/EnemyBase.ts), [Battlefield](../src/systems/battle/Battlefield.ts), [combat feedback](../src/scenes/gameScene/combatFeedbackHandlers.ts) and [upgrade prices](../src/config/UpgradesConfig.ts).

### Several good ideas compete for the same seconds

The [controls card](../src/scenes/gameScene/showControlsHint.ts) fades from seconds 4–5. The first scripted crescent arrives at 4.8 seconds, a directed scout becomes eligible at 5.1, and the first station and ECHO call share a six-second cue. The first aurora follows at eight seconds. Actual starts vary with pressure and radio safety. The command to fly beside a transport floats for [900 ms](../src/systems/effects/ephemeralOverlayTweens.ts). Its [progress strip](../src/systems/battle/convoy.ts) appears only once the player is already close.

In the earlier production run, flying past a station revealed “A second ship followed Kestrel out.” At the [refit](../src/scenes/planetIntermission/refitView.ts) that clue became “Kestrel wake.” The detail players want to read disappears right when they have time to read it.

The [sector 2 tutorial](../src/scenes/planetIntermission/specialGunIntro.ts) always promises Lance. The [runtime](../src/systems/ShipSystemsRuntime.ts) actually returns to the [selected hull’s gun](../src/config/shipHulls.ts). Kestrel-R uses Seekers and Bastion uses Scatter. This is a confirmed copy defect.

## Delivery order

Estimates are rough hands-on days for one developer familiar with the game. They exclude recruiting players, waiting between sessions and producing any new recordings. Each phase should be independently reviewable. The proposed playtest thresholds are decision aids for small groups, not measured player outcomes.

| Phase | Deliverable | Effort | Depends on |
|---|---|---:|---|
| 0 | Repeatable baseline and first-time playtest | 1–2 days | Current build |
| 1 | Fair scoring, correct hull teaching, readable opening | 3–5 days | 0 |
| 2 | Combat and first boss pass through sector 3 | 4–6 days | 1 |
| 3 | Discoveries and returning crews across the campaign | 4–6 days | First milestone passes |
| 4 | Campaign pacing, refit decisions and replay | 3–5 days | 3 |
| 5 | Fresh player and physical device checks | 2–4 days | 4 |

### Phase 0 · Establish how people actually play

1. Turn the temporary opening probe into a local test alongside [boss balance](../scripts/balance/bossFights.ts). Capture kill cause, contact points, damage, assists, route, discoveries, escort attempts and spendable credits. Add an escort-seeking script and a pilot that dodges only after a warning. Keep the results local.
2. Observe eight newcomers, four keyboard and four touch, including occasional players and shooter fans. Let them launch without coaching. Record the first intentional dodge, first detour, first purchase, first unexplained hit and the point at which they choose to stop. Afterward ask “What did the aurora do?” and “What would you try differently?”
3. Keep the same devices, routes and questions for the comparison build. Use fresh players for first impressions and returning players for combat comparisons.

**Exit** — Reproduce the idle payout in live play and automated tests. Identify two specific moments people misread. If a concern only appears in a script, keep it as a test case and avoid redesigning an encounter around it.

### Phase 1 · Give the first minute a purpose

**Reward deliberate flying.** Carry the cause of defeat through scoring. Prototype zero kill points, chain growth, proximity reward and charge for a direct hull collision. Keep the collision, damage, explosion and encounter cleanup. Test shielded contact, respawn immunity, simultaneous fire, ally kills, rock bursts and guaranteed drops separately. Keep rewards for close shots and deliberate environmental kills. Avoid detecting “idle” input or penalising autofire.

**Give each cue its own moment.** Re-stage [Aurora Threshold](../src/config/levels/definitions/asteroidBeltAlpha.ts) with its existing encounters. Prototype these timings against the current version.

| Flight time | What the player sees and does |
|---|---|
| 0–10 s | A clean firing lane, a small formation and ECHO’s impossible forecast. Dismiss familiar controls once demonstrated. Defer the scout order until the forecast clears. |
| 10–25 s | The aurora catches incoming shots. A brief shield outline fills as the ship rides it. Give one off-centre station a repeating signal with the same visual cue as the crossing. |
| 25–50 s | A transport crosses a reachable lane. Show the empty escort strip as it approaches and let it fill over the existing 1.2 seconds. Leave a safe route for pilots who decline. |
| 50–76 s | Repeat the signal during pressure. Give the player room to choose between pursuing a score chain and investigating Kestrel’s wake. Keep the quiet finish. |

**Give exploration a payoff in the first two minutes.** If the pilot finds Kestrel’s wake, let the survey launch in the crossing repeat the station’s three-note signal and briefly show a second engine trail peeling away. If the pilot missed it, the launch still offers the original clue. Use the same light pattern with sound muted and a fixed trail in Still mode. This is the first prototype I would show a new player.

Show the actual home gun and swap order for each hull at the second refit. Retain the touch and keyboard variants. Keep the first hull upgrade affordable while gathering evidence about later prices.

**Exit** — Direct contact earns zero kill or proximity points in the prototype. Across the same 12 desktop seeds, idle play should rarely afford both upgrades (target ≤1/12). At least 7/8 newcomers should reach the first refit and afford hull armour, and 6/8 should deliberately investigate or escort something. If survival drops, restore breathing room before changing health or damage.

### Phase 2 · Make skill visible through Pyre Herald

- Compare the current art against stronger edges on fighters and divers, then test a modest visual scale increase separately. Preserve collision geometry. Reject a larger sprite if players report being hit outside the apparent hull or shooting through visible wings.
- Give a shield strike, armour hit and kill distinct short sounds and silhouettes. Test under narration, muted, and with shake disabled. Preserve the existing [hit-stop timings](../src/systems/HitStop.ts) for the first comparison. Reduce competing flashes before adding effects.
- At Mira Shoal, let an ice block visibly catch a volley. Keep Veyra’s truce signal legible for the full offer and test whether a touch player can fly wide with autofire on. At Pyre Herald, make the two wing functions readable before the first break. Use the existing [core glow](../src/entities/enemies/boss/BossVisualRig.ts) and wing bars to connect a broken drive to the opening that follows.

**First milestone** — In a fresh group of eight, aim for 6/8 to explain a hit and deliberately use cover or target a wing, and 5/8 to choose another attempt or continue beyond Pyre Herald when free to stop. Ask what they remember. If they only recall the scenery, revise the single weakest interaction and retest before expanding.

### Phase 3 · Let the player recognise who came back

Build one complete example first. Save Halcyon in sector 2, retain the name and a short line at refit, then recognise the same insignia when Halcyon repairs the first lost hull point in sector 7. Make the connection understandable with voice off. Show what happened on this run, with no list of missed secrets.

Use the existing [campaign state](../src/systems/narrative/CampaignDirector.ts) and [consequences](../src/systems/narrative/consequences.ts) to extend this to Lark and Meridian, a spared pilot, and the calves. Let players reopen earned clue text in the bay. Keep the flight HUD quiet. At the final crossing, show which decision is pending and let the existing confirmation commit it.

**Exit** — At least 6/8 returning testers can identify an earlier action that changed a later scene without prompting. Test opposite outcomes, checkpoint reloads, all four endings, Story Off and repeated crossings. No duplicate rewards or invented rescues.

### Phase 4 · Give the middle and end their own rhythm

The [route clock](../scripts/analyzeEncounterRhythm.ts) gives roughly 22m 38s of approaches. Boss pars add 12m 04s. Fourteen full [crossings](../src/systems/flight/passage.ts) add 9m 48s, with six chapter films budgeted at 3m 20s. These are authored components. Actual time also depends on duels, skips, docking, retries, the opening, finale and refit choices.

1. Track when people dock and why. Preserve the first quiet passage. Later, vary one familiar contact using prior choices or bring an earned reunion forward if players repeatedly leave before seeing it. Preserve immediate docking and the optional second pass.
2. Compare the three approaches in sectors 4, 6, 9 and 12. Ask pilots how each changed their route. If two play alike, change an existing cover position or escort timing. Keep a recovery interval after each major pressure peak.
3. Test whether a refit involves a choice. If players buy everything immediately, compare one reversible early specialisation against the existing shop. Preserve earned score, old purchases and Low difficulty. Check the effect on the first boss before changing prices across the campaign.
4. Review Bastion Bulwark first. Check how often pilots see the beam, understand its warning and choose to target a wing. If skilled players consistently skip the defining attack, move one readable example earlier. If the fight works but pays an outsized fast-kill bonus, retune par separately.
5. At victory, highlight a rescued crew or an unresolved signal and one relevant replay option. Test whether players can distinguish Daily, Frontier and New Game+ and articulate a reason to return.

**Exit** — Each sampled sector has a specific decision players can describe. No recurring unexplained difficulty spike across two groups. Test alternate hulls and gun policies before retuning boss health. Keep variants only when people can tell what changed.

### Phase 5 · Decide whether it is ready

Run a final uncoached comparison with eight new players and a separate return session for campaign players. Look for an accurate memory of a choice, an understandable failure and a voluntary next run. Aim for 6/8 newcomers to want another flight and explain why. Count actual continuations separately from stated intent. Report results by input method and investigate repeated problems even if the group meets the target.

- Check keyboard, touch, hybrid handoff, portrait and landscape on physical devices, including a mid-range Android phone and an iPhone. Check motion reduction, text-only story, muted audio and high-refresh desktop flight.
- Run unit, type, build and desktop/mobile browser checks. Keep the [render budget](../tests/e2e/renderBudget.spec.ts) of at most 55 draws per sampled frame and zero in-play shader compiles. Recheck old saves, pause, retries, best scores and the separation between campaign and expeditions.
- Hold a change if it causes unreadable damage, lost progress, a broken input path or a repeatable frame hitch. Revert that change independently. Leave the title, new worlds, new currencies and additional progression systems outside this pass.

## Measurement notes

**Opening** — Local development build in Chrome, stock Vanguard, Normal, low visual settings, story audio and captions off. Start sector 1 with seeds 1–12, four per approach. Step the Phaser simulation at 60 Hz without drawing until completion. Idle gives no input. Fire holds fire at spawn. Sweep adds 16 frames of thrust every 150 frames in a repeating left, right, right, left sequence. The two narrower layouts use fire only. Contact credits are the score change during `applyEnemyContactOutcome`, including synchronous rewards. The results exclude passage rewards. Seeds control routes, while other randomness and startup timing can vary. These tests do not measure smoothness, physical touch, enjoyment or retention.

**Boss sample** — Run `bun run balance:bosses --sectors 3,6,12,14 --guns lance --parallel 4 --limit 110`. A scripted dodging pilot using the harness’s representative upgrades finished in 39.7, 37.0, 51.7 and 73.5 seconds respectively, with no deaths. That is one sample each. I followed up with `bun run balance:bosses --sectors 6 --guns lance,scatter,seekers --runs 2 --parallel 3 --limit 110`. Across all seven sector 6 fights the bot saw phases 2 and 3, finished in 31.0–37.0 seconds against a 60-second par, and took at most one hull hit per fight. The bot can anticipate trajectories and its results cannot establish human difficulty.
