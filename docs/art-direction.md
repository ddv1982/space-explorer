# Space Explorer art direction

Every hull in the game — player, helper wing, all fourteen enemy families, twelve capital ships, picket turrets, mines and the asteroids — is a code-built 3D model rendered by the **shipyard** (`scripts/shipyard`, the same models star in the 3D films) into WebP sprite sheets: a colour pass with a baked upper-left key light plus a matching surface map. In game, `LightingRig` lights every normal-mapped sprite per pixel, so explosions, engines and pulses shade nearby hulls. See [ADR 0005](adr/0005-shipyard-roster.md) for the contract and [orbital flight paths](#backgrounds) for backgrounds.

Light itself — bolts, shards, beams, fire, smoke, sparks, flares, glows — is painted procedurally with Canvas 2D gradients (`withCanvasTexture`), never modelled: it has to stay soft, additive and cheap. Canvas textures register as plain texture sources, never Phaser `CanvasTexture`s, whose `getImageData` readback stalls software renderers for seconds.

## Shipyard hulls

- **Ship scale.** The shipyard exports four texels per logical pixel. Standard ships retain their flight geometry. Every boss is a capital ship with its own sheet. Its Arcade body, drive, battery, core, assistance targets and launch points follow the drawn size. Narrow and shallow screens cap it.
- **Damage.** A shield traces the hull in blue. A broken fitting exposes a scorched, illuminated socket. Auto can split the current hull texture into two tumbling halves in the existing fragment pool. Low and reduced motion skip this effect. Wreckage stays below live hazards.
- **Surface finish.** The offline bake anchors staggered plating and wear to each mesh. The docking bay uses a separate 1024 px flight deck with twin reflected engine lights. The bay loads it on demand, and the ring and ship can render independently if the deck is unavailable.
- **Factions by material.** The player and helper wear pale ceramic over titanium with cyan / teal emissives. Hostiles are dark gunmetal with armour panels and glowing accents in their family colour (scout red, fighter orange, diver magenta, dodger cyan, gunship blue, sower violet, bomber amber, lancer steel, splitter orange, swarm yellow, swarmling pink). Bosses are capital ships in their attack style's colour.
- **Silhouette first.** Hulls display at roughly 14–167 px, so readable outlines and plate value contrast beat micro-detail. The shipyard renders a separate emission mask so bright armour stays sharp.
- **Asteroids** follow the sector's maker: ember basalt, ice around wreckage, or crystal. Each has four shapes and stays near neutral so encounter-specific MULTIPLY tints (corridor walls, boss-launched rocks) can recolour them; they spin, so their sheet bakes a softer key and relies on the normal map for direction.
- **Orbital reflections.** The shipyard generates a linear HDR panorama with a warm star and a cool planetary limb. Each pose uses filtered shadows and a depth prepass for ambient occlusion. Brushed roughness stays in model space. ACES filmic tone mapping applies to the colour sheet only. Keep the matching surface maps linear.
- **Civil works.** `works.ts` holds the parts for stations, slips and traffic: windowed hulls, girders, solar wings, tanks and gardens. These fly below the action, so their colours are dimmed in play and their surface maps are lossy.
- **Command ships.** One per maker. The drive sits at x = 24, the battery at x = −24 and the reactor at the centre, because `Flagship` draws its target rings there.
- **Surface maps.** The `_n.webp` sheets, lossless except for scenery, rocks, command ships and small parts (`SOFT_SURFACES`), store view-space normal X and Y in red and green. Blue encodes the response to light from roughness and metalness up to 0.65, with 1 reserved for emission. Alpha stores coverage. `hullShader.ts` removes premultiplication, reconstructs positive Z and evaluates the highlight and rim against Phaser’s existing lights. Low uses the baked colour alone.
- **Pose changes.** Fighter and dodger sheets have five bank frames. Scouts and swarms have three. The diver, bomber and lancer each have three action poses. Use string frame names for indexed cuts because Phaser treats numeric zero as the default frame, which is the centre of a bank sheet.
- **Mechanisms.** Six moving fittings and a burnt socket share a sheet. The flight clock drives the turret, armour, shutter, fin, turbine and reactor motions. Only the hull has an Arcade body. The breakup pool reuses these pieces, with at most 18 active across the scene.
- Regenerate with `bun run art:shipyard` (or `--only a,b`); the contact sheet is generated locally. Run `bun run art:shipyard --passage` for the rear views, docking ring and deck.
- Run `bun run art:shipyard --hangar` for the Fleet Hangar’s 648 × 792 level poses. Only the inspected ship loads its portrait. The small roster icons still use combat sheets.

### The Valley Behind the Falls · 19 December 2026

The original cavern background was created with OpenAI image generation and exported at WebP quality 81. Use `public/assets/regions/grotto.webp` for both the valley and its Journal illustration. The amber crystal, swallows, lighting, road and falling spray are rendered in game.

### Radiance asset notes · 18 December 2026

The two revised paintings use OpenAI image generation with the existing game art as the reference. Cinderreach keeps its caldera, lava channels and lightning with open sky behind the plume. The former Bastion Fall cutout is archived outside the shipped build. The WebP exports use quality 87. The parent images are in revision `fe1ba199`.

| Game asset                                     | Export dimensions    | SHA-256                                                            |
| ---------------------------------------------- | -------------------- | ------------------------------------------------------------------ |
| `surfaces/3.webp`                              | 1774 × 887           | `d277bf707a722bc679833bf98a75856097d9f71c87f978b3999b55390990580c` |
| `assets/source/surfaces/wreck.webp` (archived) | 576 × 576 with alpha | `5526759dd86450d7864f67937f2812b2c1e42137031b5382dc29b071ecb14adf` |

### Spectra · 20 December 2026

[Veil of Glass](screenshots/veil-of-glass.webp) uses the cave painting behind a moving curtain of spray. The water uncovers blue mineral veins. Keep the amber crystal and the ferry light as the warm focal points.

The 42 regional backgrounds and the grotto use the original OpenAI-generated PNGs. The [source inventory](../assets/source/surfaces/coasts.json) records SHA-256 for each original, standard export and HD export. The original PNGs are external to this repository. To regenerate them, give `bun run art:coasts paths.json` a JSON object mapping keys such as `1-0`, `2-1` and `grotto` to the corresponding original files. Pass individual keys after the filename for partial builds. FFmpeg and cwebp are offline tools only.

The HD bake resamples each complete painting to the same normalized frame as its standard export, including the two 1773-pixel-wide sources. It adds material-specific strokes, glints and facets using the existing flow masks. The 4096 × 2048 textures retain the original landmark positions. They cannot recover distant subjects absent from the source.

Run `bun scripts/renderWorlds.ts --portraits-hd` for the optional 2048-pixel planets. The shipyard's `--profiles` output goes to `public/assets/hd`. The 1536 × 960 hull views and 1536-square gear sheet share the original pivots. The two 800-pixel vehicle cells come from the top left and bottom right quadrants of the original 1254-square transparent rover sheet. Keep the standard vehicles for small displays and fallback.

## Wildlife and shadows

Run `bun run art:wildlife` with Playwright Chromium and `cwebp` installed. Pass event names such as `shoal migration` to rebuild a subset. The offline illustrator projects a jointed wing, layers feathers or fins, and draws each pose at four times the final resolution. It checks every frame for clipping. Commit the encoded files in `public/assets/wildlife/`.

The Journal shows the first pose. A visit shares one four-column sheet of twelve frames (336 × 210 for the three large escorts, 256 × 160 elsewhere) between the habitat, guide, reflections and regional events. The trail’s `beat` controls the rate in cycles per second. Vary timing and depth across the flock, and preserve a clear space around the active vehicle. Still motion freezes the pose.

The moving vehicle casts from the alpha of its current frame. The shader follows the road and fades the shadow before it can spill onto the cliff below. Bridges have the shortest reach. On water, leave room for the mirror image. A parked ship uses a soft pool between the landing feet and individual contact shadows beneath the pads.

## Presentation rules

- **Readable pressure first.** The center 45–55% of the playfield stays darker and calmer than entities, bullets, hazards, and pickups so Lane-Reading and Ambush Anticipation stay intact. Scenery and HUD chrome never win contrast in that corridor.
- **Big impacts hold for a beat.** Ace kills, hull hits, boss phase changes and boss defeats trigger a 40–100 ms freeze (`systems/HitStop.ts`). It pauses the Arcade world and skips gameplay frames exactly like the pause menu, so every combat clock stops together and nothing catches up afterwards; music, input, the HUD and presentation tweens keep running. It never takes physics from the pause menu or a transition. Do not implement it by slowing time: Arcade keeps a backlog, and entities advance on the raw scene delta. Every camera shake goes through `shakeCamera`, which honours the Screen shake setting.
- **Gameplay clocks stay frozen on pause.** Telegraph windows, beam phases, and choreographed waves still count accumulated gameplay delta. Presentation motion may tween on the scene clock; it must not schedule combat consequences from scene time.
- **Both orientations stay first-class.** There is no rotate block. Phone-portrait 390px remains a required layout. Decorative chrome must collapse before it clips a primary action.
- **Shared artwork.** The shipyard produces hulls and stations. The planet renderer produces terrain, ring and sky textures. Required shipyard assets that fail to load block entry and offer a retry.
- **Quality.** Auto adapts rendering density, bloom, lights and particles to the measured frame cadence. Low keeps the same planet colours with baked lighting. Motion preferences stay independent.
- **Glow stays cheap.** Per-object Glow remains reserved for the player and telegraphs. Bolts and pickups bake their glow into canvas-painted textures (larger than their bodies; entities pin the original hitbox); the shipyard bakes hull glow from visible emissives. Engines and explosions use local additive halos that follow the lighting budget. Camera ColorMatrix stays subtle.

## Pillars

1. **Lit hardware, neon light** — solid, normal-mapped 3D hulls; everything that is light (bolts, fire, beams, engines) is soft, additive and saturated.
2. **Bounded authored assets** — shipyard sheets are compressed WebP generated from code under a download budget, with retained source density and explicit cache ownership. The retired 25 MB painterly background pack stays retired.
3. **Readable pressure** — the center gameplay lane stays dark and calm. Bullets, enemies, hazards, and pickups win attention with saturated neon cores; scenery never crosses their luminance in the lane.

## Flight contrast

The cached flight shade sits above decorative structures and drifting rocks, below survey targets. Keep the centre readable and the sunlit edges rich. Dim combat background strengthens that mask and reduces direct illumination. Crossings have a separate tint per world. Preserve contrast between ice and cloud, copper and ash, and Solenne’s surface and solar panels. These are standard dynamic range scenes.

Live mines, bombs and enemy shots draw above impact flashes. Use normal blending for the dark edges of active beams and picket bolts. Tactical lines share the existing graphics layer. Keep dashed warnings and solid live boundaries aligned to the same damaging band. Emphasise the two rails beside the safe opening, retaining the dark border and hot core on every live beam. Taper only the outer glow of the solar flare at the gap.

Every small hull and rock carries a baked edge (`edge` in `spriteSheet.ts`): a pale line inside the silhouette and a thin dark falloff outside it, so one of them contrasts on any sky. `bun scripts/visual/legibility.ts` measures the result. Keep the world colourful and make the targets lighter; do not grey the scenery to win contrast.

Check all four shot shapes crossing a blast, the beam transition against Solenne and deep space, and the player after taking a hit. Compare identical poses in colour and grayscale at desktop and portrait size.

### Makers, capital ships and scale

Every enemy role has three makes in `src/shipyard/makes`. **Foundry** (sectors 1–5) is riveted, scorched and open to its engines. **Blockade** (6–9) is armoured and angular. **Veil** (10–14) is smooth, asymmetric and lit from inside. `makeFor(level)` picks one, and a sector downloads only its own. A make changes shape and material, never the hitbox, health or attack. Magpie and Korven have one look each, because they are characters.

Ships draw up to 30% larger than their logical size on a wide view (`hullScale`). Hitboxes keep the original size. Capital ships (`capital-<style>` sheets) hold a core, a drive and a battery as three frames of one sheet. Each part takes its own hits, breaks away and falls.

### Low passes and films

The three character paintings in `public/assets/films` are original OpenAI images generated through Codex (GPT-6.3 Astra) for this game, under the project license. The bridge uses the [Veyra portrait](../public/assets/radio/veyra.webp) as its reference. The glove and the children were keyed from green before resizing. Keep the glove's framing: the same alpha channel drives the contact and the thaw. All three are WebP quality 79, decoded only by their chapter.

| Painting | Size | Original PNG SHA-256 | WebP SHA-256 |
| --- | --- | --- | --- |
| `goodnight` | 1536 × 1024 | `90894a4375fd8190065bd0b82274a880f837a310f293b74916ec072482fe62d8` | `cbb0739c08d0a3871ce370dad2c606271a6d97175b98310d980d16125be10c0d` |
| `gauntlet` | 768 × 1152 | `196800e8f8773c9e0d9bc3382b0ee87129f607e7e1a7e95f4fe48149e75ac5c1` | `46a794ac5c11c4ad1192e29cf05d6df3f881a378b95120410450858689c43dae` |
| `lookouts` | 768 × 512 | `8beadcbc4d1f29c4e32ed0ade07f0ed5f8a9b2f77f2e6d1dcd195c0b71ced41f` | `4fb4d6abe686623f948f70ff190b569cf49338bec41f833c701767f9016b81ed` |

A low pass (`src/scenes/gameScene/spectacle`) is one full-view terrain shader over a painted map. It hides the orbital view while it covers the screen, so it replaces that work. Films (`src/films`) are pure functions of script time and an endless clock. Give every shot one subject, a reason to move and something that shows scale. The last frame matches the first frame of play: `createDirector` in `src/films/cast.ts` settles the camera on the exact place, size and angle the next view draws the ship.

Each ground lives in `spectacle/grounds`: its own sheets, relief, light and one moving thing. The first two have no ground at all: Lumen Gate flies between curtains of aurora over a field of ice, and Mira Shoal drops into the eye of the storm, where lightning throws the silhouettes of ships on the cloud. Cinderreach flows, Gearhaven turns, Korra Vale is a deep canyon and Bastion Fall sways inside the ribs of a dead carrier. Vesper Nine brightens on the beat of the score, Umbral Rook turns its windows on behind the ship, and two threaded shafts turn over Hive Lathe. Beyond the Veil, Omega Spire’s road floats in pieces around a black star, a river runs through the gardens of Aurelia, Ilyra is a mirror under two suns, Nacre is a deep pearl reef and Solenne is the inside of a shell around a star. Give each its own depth as well as its own colour. A sector without a command ship climbs back to orbit before it ends. Everywhere else the command ship must arrive out of that ground: it climbs from the crater, unlocks from the gearing, uncurls from the crystal or assembles from wreckage.

Every film runs through `src/scenes/shared/filmHost.ts`. It shows the still from `public/assets/films` at once, holds the script while the film downloads, and dissolves into the first frame. It offers a retry, and keeps the still without a graphics chip. Add the still with each new film. The opening starts from its own first frame (`opening-first.webp`), so render that again if its first shot changes. Shot numbers follow the film's own lines. Voices that an earlier choice adds at the start share the opening shot (`filmBeat`). A chapter film hands over inside its own crossing, so it calls `handoff(true)`.

`createSet` in `src/films/set.ts` holds the sky, sun, fill light and the pilot’s own ship. Start a new film there. The ending is one film cut to order: `homecoming` in `src/scenes/epilogue.ts` lists the shots and everybody who survived, and `src/films/endings.ts` finds a place for each of them. Shore visits stay paintings, and the film hides while one is on screen.

Keep the paintings registered to their motion masks. `carrier.ts` layers the head, breathing, hair, hand and arm with overlapping soft joints on one painting, so a tighter embrace never uncovers a hole. `pane.ts` uses five pad positions for the reach and condensation and reflects the existing radio portrait of the pilot. Pull focus between the near and far layers before compositing, not across the whole picture.

Give each film a few sounds in its `CUES` table, in script order. `hush` quiets the score before a reveal. `swell` puts weight under something vast. `pass` moves engines across the picture. `effect` shapes pink noise into thunder, the sound of the hull under strain or a glove on glass. The first pad and contact cue share `CONTACT`. `src/systems/audio/FilmSound.ts` synthesizes these original effects live. A skip races past the cues in silence, and `soundtrack` keeps only hush and swell under reduced motion.

The campaign launch spends five seconds leaving the bay, then shares a three-second crossing and four-second approach with direct resupply. End at the seeded combat projection. A surface visit spends five seconds lining up the site and seventeen landing. `landingBeat` gives the descent 11.5 seconds and the remaining 5.5 to settling, opening the ramp and deploying. Keep the timing of recall independent.

### Command deck

The deck shows the selected hull as its 648 × 792 hangar portrait with a normal map, so the orbiting light picks out real panels. Only that one portrait loads. The play sprite stands in when it fails. `--hero-max` in `menu-layout.css` sets the ship’s height for each layout.

### Effects

`src/systems/effects/blastPaint.ts` paints fire, smoke, the shock front and hull shards pixel by pixel into the shared particle atlas. Power shows in size and timing: a white flash for a few frames, structured fire for up to 0.56 s, then lit smoke. Smoke draws beneath the ships, fire above them and enemy shots above both. Titles draw beneath rocks and ships (`TITLE_DEPTH` in `hudSprites.ts`). Use `window.spectraBlast()` with `spectraStep(ms)` in a `?spectra&browserHarness=1` session to look at every blast frame by frame.

### Rovers and roadside

`bun run art:shipyard --crawlers` bakes the two rovers and their wheel from `src/shipyard/crawlers.ts`. The body leaves its wheel wells empty because the suspension moves the live wheels.

`bun run art:verge [event…]` paints the plants beside the road: four loose clumps per world in three depths, followed on the same row by what glows on each of them at night. `src/config/verges.ts` sets the light and sway of each world, and `src/scenes/surface/verge.ts` stands the clumps in the 3D ground on the far shoulder, so the soil covers their feet.

Only plants, crystals and embers belong beside the road. Large gates and man-made stands were tried and left out: in a blind comparison every view looked better without them, because the painting already holds the landmark. Never draw an object as a flat picture over the finished ground, and if a view looks better without one, leave it out. Landmarks and discoveries that must stay use `groundedArt` in `src/scenes/surface/landmarks.ts`, which lets the ground cover their feet.

`bun scripts/renderGround.ts [--hd] [event…]` paints the ground of the 11 worlds with a road: one long sheet per world with the road, its broken edge and the beds of rock below. `src/config/groundLayout.ts` maps the distance from the road to a row on the sheet. The bank gets most of the rows because it faces the lens. The terrain drops at `LIP`, exactly where the painting breaks off, so change both together. Keep the road darker than the sky behind it and quiet enough that the vehicle reads first.

Bake the rock of landmarks, lava and the water worlds with `bun scripts/renderMaterials.ts [--hd] [event…]`. Every field must tile on both axes; `tests/surfaceMaterials.test.ts` checks it.

## Palette System

Global base (from `scenes/shared/neonUiTheme.ts`):

- Space base: `#020816`, panel `#030a18`
- Player cyan: `#5bd8ff` (NEON.cyan), hot core `#bff6ff`
- Ally/blue tech: `#2f94ff`, deep `#0a2d5c`
- Teal support: `#58f0d8`, purple special: `#8f6bff`
- Danger red: `#ff756f`, amber warning: `#ffc36e`
- Text/white-hot: `#f4fdff`

Per-level identity: each level keeps its `accentColor` from the level definition; its three flight paths are authored in `src/config/flightPaths.ts`.

### Entity color coding (gameplay readability, fixed regardless of level)

| Entity                | Glow color                                                                                                                                   | Meaning                 |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| Player ship           | cyan `#5bd8ff`                                                                                                                               | hero                    |
| Helper wing           | teal `#58f0d8`                                                                                                                               | ally                    |
| Player bullets        | cyan-white; each main gun varies shape, length and brightness (faceted bolt, long lance, diamond pellet, swept dart), never the palette      | friendly fire           |
| Scout                 | red `#ff5d73`                                                                                                                                | fast flanker            |
| Fighter               | orange                                                                                                                                       | pursuit and ranged fire |
| Bomber                | amber `#ffb14b`                                                                                                                              | heavy ordnance          |
| Gunship               | blue `#63a4ff`                                                                                                                               | ranged                  |
| Swarm                 | yellow `#ffff5d`                                                                                                                             | weak, numerous          |
| Enemy bullets / bombs | crimson / amber. Dark-edged shards, split bolts, barbs and finned darts point along their velocity and stay distinct from stars in grayscale | hostile fire            |
| Bosses                | per-attack-style accent (existing palette, neon-ized)                                                                                        | set piece               |
| Asteroids             | basalt, ice or crystal by sector, with encounter-specific tints                                                                              | neutral hazard          |
| Power-ups             | green health / blue shield / gold rapidfire, white halo                                                                                      | pickup                  |

## Shape Language

- **Player ship.** A tapered ceramic fuselage sits between two drive nacelles. Nine frames carry the bank, a small rotation adds yaw and the exhaust stretches under thrust.
- **Enemies**: single-gesture silhouettes (dart, chevron, hex, twin-prong, tri-shard) readable at 14–44 px, built as plated 3D hulls.
- **Bosses**: wide multi-part capital ships, one silhouette per attack style; glowing reactor cores and engine banks.
- **Asteroids**: four shapes in each of three materials; each spawn picks one and spins it.

## Backgrounds

Each sector has three routes in `src/config/flightPaths.ts`. The run seed chooses the approach independently of combat randomness. Each route has two encounters in `orbitalEncounters.ts`. Their timing and formation come from an independent seed. All poses follow the same progress as the planet, including when Still is toggled or the screen resizes. Background ships and fragments sit below the survey stations and never enter physics.

Tinted dust and three star layers establish distance. The singularity shifts nearby star positions and a major blast displaces a narrow annulus for 380 ms. These effects use the existing star sprites and never displace the ship, bullets or HUD. Still freezes them with the rest of the sky. `orbitalPassage.ts` projects planets, moons, orbital structures and debris at different depths over the course of a sector. Route light reflects on normal-mapped hulls and softens in eclipse or under ring shadows. Edge rocks stay outside the central lane.

Start with enough of the destination in frame to read the color of its surface. Blend the opening framing into the orbital approach by 96% of the route. Umbral Rook keeps its authored shadow paths. Give passing moons and ring planes an exit before the boss arrives. In portrait, reduce the ring brightness near the firing lane. Keep aurora, reef and choir crossings free of decorative traffic. Their optional signals use a receiver. Orbit inherits the side and framing of the local world. Keep the next planet out of view until launch. Amber brackets mark contacts to fly toward. Numbered cyan sites open the landing map.

Steering has no effect on the projection. Glide moves scenery forward slowly. Still holds the current pose and defaults on when the system requests reduced motion. Both modes retain the timed survey sites, enemy patrols and hazard warnings. During a death lock the starfield can continue to glide. A real pause or hit-stop freezes it.

The menu loads the full portrait of world 1 and a small picture of its moon. The menu and refit charts use a single strip of 96-pixel thumbnails. Flight keeps the menu’s world, the current and previous worlds and any extra moon, releasing unused portraits between sectors. Lumen Gate keeps the launch sky. Each later sector loads one local nebula. The route also loads any storm, eruption or lens it needs and releases unused textures on the next approach. A single 2560 × 720 quadrant gives the full ring a 5120-pixel span. A ring crossing uses a separate 3072 × 720 view. Small drawing buffers and Low quality load half-size versions. On a large Auto horizon route, Game preloads the visible hemisphere at 1536 × 3072 and evicts the previous detail texture on route change. The opening is the exception: start with the resident planet and stream its HD sphere or hemisphere after the film dissolves. Ordinary portraits remain available on small screens, on limited GPUs and if the optional detail download fails.

### Beyond the Ridge · v40

Compose the route from the cockpit. Check the same place in both directions while driving, coasting and parked. Gearhaven needs a visible sequence from arm to plate to latch. Hive Lathe catches low sunlight on a fan of gold ribs. On Mira Shoal, keep the shadow behind nearer life and let the tail disappear into the water. Reserve a clear view for the mother and calf.

On Lumen Gate the ferry bell pulses inside a low amber crystal in the grotto. The lighthouse stays on the coast. Keep the northern lights and falling water continuous. Give the lantern a narrow return beam when the pilot stops facing it at night. Check the cavern separately from the coast. On Solenne, preserve the painted sunrise and keep the travelling light narrow enough to show the valley below it.

In Sector 10 the baked lens shares the violet sky palette. Its soft gas lanes and dark core leave hostile fire visible. Keep the 1920 × 1152 framing and sprite transform when revising the bake. Star displacement and combat gravity both use the displayed width.

### Six Days of Light · v39

Each sector beyond Lumen Gate has its own cloud shape. Compose in the flight view before baking the image. Keep the vertical flip on every third sector and test both mirrors after the crop. Match a pale shape with a darker gap where a scout, shield belt or real piece of cover can appear. A quiet sky still needs a readable distance.

At Bastion, trace the dust to a pair of amber lights. On the road let sand cover the sleepers and keep the far window quiet unless Lark returned. On Lumen, carry the green of the shield belt into the waterfall reflections. On Aurelia, the ochre shell hides all but short sections of the watercourse. Leave the warmth of the final climb inside the orchard.

The art is procedural and original. `scripts/renderWorlds.ts` defines the source palettes, density functions and deterministic nebula seeds. The planet and sky WebPs replace the existing assets in place. The lens uses the tidal event’s light directly, so it needs no second sun sprite. The title still uses the launch dust, original world thumbnails and original Lumen and Bastion portraits.

## VFX

- Explosions (`EffectsManager.detonate`): white-hot lens flare and glow → billowing fireball cooling white → yellow → orange → red → expanding shockwave ring → sparks and drifting embers in the hull's accent → lingering smoke, plus debris for heavy hulls, and a dynamic light pulse. Styles per family live in `effects/explosionStyles.ts`; quantities scale with quality tier and runtime pressure.
- Bolts: player plasma lances (white core in a cyan sheath, additive), turret bolts amber, hostile shots crimson with a dark rim for contrast. Dashed beam warnings become solid at activation. Muzzle flash: lens flare. Exhaust and trails: soft glow motes.
- Hit splash: flare plus sparks. Power-up burst: glow motes in pickup color.
- Departure from the refit bay follows the selected ship and livery through the station mouth. The 6.4-second sequence has four equal beats: release, departure, open space with neither planet visible, and the next sector’s seeded approach. Daily and Frontier use the same open space and approach within resupply. Reduced motion, Still, and Radio Off replace the bay launch with a 500 ms fade.

## UI

Canvas styling lives in `scenes/shared/neonUiTheme.ts`. HTML controls share the cascade in `ui/ui.css`. The component styles live under `ui/styles/`.

- **Shape.** Every panel, card and button is a rectangle with its top-left and bottom-right corners cut (`drawAngledRectPath`). `drawNeonFrame` paints the glass panel: a dark translucent body with a top sheen, a hairline outline, a bright accent rail along the top edge and a bracket on the cut bottom-right corner.
- **Actions.** The launch button on the Command Deck uses amber. Primary actions elsewhere use cyan. Secondary buttons share ice-white labels and a cut-corner navy fill. Hover lifts the fill, selection uses teal and keyboard focus adds a short cyan mark inside the control. Use translucent idle controls on the Command Deck so the rings remain visible. Bright actions use two contrasting corner marks for keyboard focus. Preserve 44 px touch targets on compact layouts.
- **Type.** Orbitron (`NEON_FONT.display`) for titles and card names; Rajdhani (`NEON_FONT.label`, via `neonLabelStyle`) for labels, buttons and body copy, uppercase and tracked, never below 12px on phones; Share Tech Mono (`NEON_FONT.mono`, via `neonReadoutStyle`) only for tabular numbers that change. All three are bundled woff2 files.
- **Titles.** `addNeonTitle` is a single text object: letters cool from white toward the accent at the baseline over a canvas shadow glow. The glow pads the text bounds, so layout tests measure order and centres, not edge gaps.
- **Colour roles.** The pilot uses cyan, rewards use gold, success uses teal and danger uses red. The quality profile controls glow strength.
- **Words.** Screens state facts, not instructions: no sentence explains a button that is already labelled.

Screens:

- **Main menu.** The ship banks above Lumen Gate. When checkpoints exist, **Continue** launches the most recent flight alongside **New Run** and **Saved flights**; the star chart, hangar, and settings adapt to the viewport.
- **HUD**: two floating corner clusters and a flight-vector rail, no bar. Left: hull as one slanted cell per hull point (cyan → amber → red), surge bar, shield pips, reserve-ship icons. Right: score readout under a gold label, chain badge. The rail sits top-centre with the sector and level name on wide viewports and runs edge to edge above the clusters on phones. Meters redraw only when their value changes (`hud/meterRenderers.ts`).
- **Announcements**: title cards in the display face with a glow in the event colour and a fading rule.
- **Pause.** Checkpoints and Settings are always available. Systems appears after a system has been picked.
- **Game Over / Victory**: full-screen compositions (red vignette and embers; gold rays and halo) with stat cells and a score count-up, from `shared/runSummaryPresentation.ts`. Reduced motion shows final values immediately.
- **Planet intermission.** The refit bay shows the destination, route, discoveries and available upgrades.

## Planets and orbital light

Run `bun scripts/renderWorlds.ts` with `cwebp` installed to reproduce the fourteen 1024 × 1024 transparent planet textures, the `chart.webp` thumbnail strip and `dust.webp` in `public/assets/planets/`. The renderer bakes terrain, ocean glints, atmospheric scattering and night lights offline with the same ACES fit as the shipyard. The planet profile sets the atmosphere colour. Each path supplies its reflected light. Ring shadows use the same inclination, size and gaps as the visible ice. Regenerate the portraits after changing those values.

Run `bun scripts/renderWeather.ts` to bake the shared 1024² wind texture and the regional sheets. The atmosphere shader projects two moving decks and a displaced shadow on the lit sphere. Rotation, the terminator and ring shadows use the surface bake’s coordinate system. Keep the wind texture power-of-two and use hardware wrapping so mipmap selection stays continuous at the seams. Airless rocks use local dust, shadow or fissures. Keep steering independent of cloud and camera movement.

A direct intermission start can queue a missing portrait again. The menu’s world stays resident, and the current flight determines which other portraits stay in memory.

`scenes/shared/orbit.ts` places the planet, rings and dawn light. In combat, `gameScene/flightLandscape.ts` updates the orbit and moves the light source that the normal-mapped hulls use. Flybys use the orbital station sheet generated by the shipyard.

## Cinematic passages

`bun run art:shipyard --passage` renders three rear bank poses and a luminous ray onto a 2048 × 512 sheet. The docking ring uses its own 1024 × 1024 texture. Both load on demand and share the shipyard lighting pipeline. A fixed camera projects approaching scenery around the pilot. Respect Still by freezing the projection and star drift, retaining steering and discoveries. The hangar reuses the same ship and ring, with a single cached texture for fine lines on the deck.

## Performance Rules

- Shipyard sheets and canvas-painted bolts and pickups retain 4× source pixels with logical frame trims. Sprite display dimensions and Arcade Physics bodies never change with quality.
- The menu and pause panel share difficulty, visual quality, autofire, screen shake, and music and effects volume settings. Changing quality on the menu reloads the game. Changing it during pause preserves the run and takes effect on restart.
- Pause opens on Checkpoints. Keep the controls reachable on desktops and in both phone orientations.
- Additive glow is expensive: cap simultaneous ADD-blend layers, keep halos inside texture canvases, prefer texture-baked glow over runtime filters for pooled objects.
- A signature is one shader quad at depth 2.95, behind every ship, shot and mine (`spectacle/signatureLight.ts`). Give each hull its own shape as well as its own colour, keep it under 900 ms, and check it over both a dark sky and a bright planet. Reduced motion holds one pose that swells and fades.
- In every shader, give `smoothstep` its smaller edge first and write `1.-smoothstep(lo,hi,x)` for a falling edge. The reverse is undefined and may break on phones. `tests/shaderSafety.test.ts` checks this.
- Specialisation parts live on the `refits` sheet (`src/shipyard/refits.ts`), framed like the fittings and centred on the hull. They must read on all nine hulls, so keep them outside the cockpit and give each its own silhouette. Turret specialisations show on the pickets.
- Tint a blue bolt with `TintModes.FILL`. Multiplying it by gold makes green.
- The camera colour filter is reserved for brief combat pulses. Bosses reuse their mechanical parts, charge lights and shield across phases. The core brightens and the hardpoints flash white for up to 400 ms before a volley. The wind-up is capped at 60% of the cooldown (`boss/attackSchedule.ts`).
- Generated textures are power-of-two where practical and reused via stable keys.

## Living Worlds

Each world uses a 2:1 coastal WebP in `public/assets/surfaces/` and two neighbours in `public/assets/regions/`. The Atlas, approach and in-game renderer share those files. In `scripts/surfaceMotion/landscapes.ts`, place falls, mist, wind, light and lava paths in 500 × 250 painting coordinates. Match the vents and machinery in `ambient.ts`. Keep the separate 360 × 180 skyline and light profiles in `scripts/surfaceMotion/atmosphere.ts` aligned with each painting.

Each trail can select one grounded landmark. Illustrate other local histories with the regional landscape. Leave it unset on open water. Keep vegetation in the regional painting and rocks in the relief mesh. Use the existing water and flow masks for ice, mist and lava. Put playable objects at their actual trail steps. The crystals and sail share the landmark shader, which bends only their base with the local grade. Load the crystal and floating stone only on the worlds that use them. Keep decorative ships out of playable skies. Solenne’s response warms the existing painted light, leaving the central vista clear. Mark mineral sites and weather stations with terrain seams or reflected light. On Lumen Gate, the first step of Veil of glass anchors both foreground waterfalls and the sound transition. The valley uses a dedicated 1774 × 887 painting in the daylight shader. The road enters each wonder without a gate. Keep the step light close to the terrain and fade the atmosphere at both ends of the span.

Tune swell per landing and stream speed per world in `src/config/water.ts`. Skimmers select the water material independently of swell, so zero produces a calm surface. Use the generated `WORLD_*` identifiers in the landscape shaders. They follow the event names in the surface catalogue. Weather changes the wave amplitude while the clock runs continuously. The offline brush varies the travel time of adjacent streams and adds spray where falls meet the shoreline. Call `sea` before `falls` when they share a painting.

Run `bun scripts/renderSurfaceMotion.ts` with `dwebp` and `cwebp` to bake the motion maps, shared atmosphere and Mira Shoal’s cloud discs. Trace the solid edges of both storm paintings in `scripts/surfaceMotion/cyclones.ts` at 1000 × 500. The same trace excludes ice from the cloud texture and protects the skyline in the shader. Check the observatory dish, arch and distant cliffs through a full turn and the regional dissolve. Inspect all three regions at each clock setting and cross the boundaries in both directions. The masks control where the shader may move water and where lighting changes must leave solid features fixed.

Run `bun scripts/renderMaterials.ts` and repeat with `--hd` to build the 1024 × 512 and 2048 × 1024 periodic materials. Each event seeds its own beds and fractures. Derive the normal map from the wrapped height samples. The shader relies on power-of-two hardware repeat to keep texture derivatives continuous at tile edges. World3D adds headlight cones, soft environment reflections on wet terrain and a small GPU dust or spray emitter. Low quality keeps the shared profile and the original shader path. Keep bearings legible through position, motion, sound and words without persistent targeting rings.

### Aurora studies (42.2)

Lumen's night, pre-dawn and sunrise share the original coast. `polarLight.ts` separates green folds from pale clouds by pigment, then shades the low clouds and picks out broken highlights on the lake. Of three grades, the turquoise-green curtain with a rose horizon keeps the arch distinct without bleaching the cloud tops. `uTwilight` is visual only. Keep the clock and the light used for discoveries separate.

`fjordSun` in the same file gives Lumen its own day. The painting is a bright night, so noon replaces the sky with blue air and turns the ribbons to silk; low sun lights cliffs, falls and broken streaks on the lake, gold before noon and rose after it. A blue sky shows every gap along the ridge. `scripts/surfaceMotion/atmosphere.ts` therefore snaps the hand trace of this world to the strongest edge in each column. Rebuild it with `bun scripts/renderSurfaceMotion.ts` after changing a painting, and check the cliffs, the lighthouse and the spires at noon, at 04:30 and at midnight. `lowSun` in `surfaceLighting.ts` carries the same light onto the road.

On Mira, the head-on version looked like a portal and the flattest version stretched the brushwork. `polarStorm.ts` uses a sloping ceiling, two angular speeds and a nearer bank sampled from the ridge-free cloud atlas. Both coasts use one projected eye during the horizontal crossing. Inspect the approaching dish and the clear water below the ice, not just the centre of the cyclone. The ice joints in `leviathan.ts` live in world space. They do not cut into the route profile.

Rebuild just the wind-shaped sand and cloud relief with `bun scripts/renderMaterials.ts beacon migration` and `bun scripts/renderMaterials.ts --hd beacon migration`. Bastion Fall uses sheltered ripples and Nacre uses overlapping billows. These replace existing map pairs; neither adds another sampler.

### Arrivals and aquatic life

Render the nine individual side profiles with `bun run art:shipyard --profiles`. The same command bakes the shared gear sheet. Author the hull’s shoulder armour and vent strips in `src/shipyard/landingKit.ts`. Use `src/config/undercarriage.ts` for leg sockets, mass, belly clearance, metal colours and the gear atlas layout. Rebuild the combat, hangar, passage and profile views together when changing a model. The hold covers the rover until its wheels reach the ramp. Keep the angled change of view inside the cloud bank.

The swallow of light over Lumen Gate is made of the painted ribbons: jade at the leading edge, blue and violet in the feathers, rose only at the tips, and a small pale body. It is a bird seen from below, never a figure with a head and legs. The ribbons must dim before it appears and return after it.

Reserve marine bodies for water. Aurelia’s petal glider uses the feather rig. Nacre’s cloud rays have swept wings and trailing streamers, with only a pair alongside the pilot. Leave the space over the falls free of repeating pods. Project swimming wildlife through `submerge` so guides, schools and companions share the waterline at every aspect ratio. Only the scripted breach breaks the surface. On Mira Shoal, let the adult and calf pass below the reflected hull before rising separately. Borrow a handful of glints from the ambient pool for the contact. Leave the sky empty of diagrams. The Journal owns the paired illustrations. Mira Shoal’s cyclone rotates around the eye in each painting’s own coordinates before the reflection pass.

## Returning to a place

The original crossing art is generated locally from the project sources below, under the repository license. No external images or fonts are needed. Outputs live in `public/assets/surfaces/`.

- `bun scripts/auroraFerry.ts lantern` uses seeded SVG strokes, `rsvg-convert` and `cwebp` to build `ferry.webp`. The single funnel leaves a gap between the flag and wheelhouse at play scale. To compare the lower clipper or twin stacks without changing the shipped art, supply `clipper` or `twin` followed by a scratch output path. Keep the four 384 × 192 cells (reflection, hull, lamps, foam) registered to the same waterline at (216, 128). Only the hull and lamps roll together.
- `bun scripts/renderRailway.ts` uses Playwright Chromium Canvas and lossless `cwebp`. `coaches.webp` has two 1280 × 76 frames, empty then occupied. `rail.webp` repeats every 128 pixels. The 224 × 224 `escapement.webp` is copied into Gearhaven’s existing moving deck atlas at half size. Check the end stops, hinges, and the saved ferry signal on Bastion Fall. Cinderreach's nursery reuses the greenhouse and kiln on the existing monuments sheet.

Give the player room to notice a change. On a return to Lumen Gate the ferry crosses the distant lake, fades at the shore and disappears before the valley. On Cinderreach look beyond the old kiln for the glasshouses. On Gearhaven let the passengers break up the repeating windows. A family that approaches a resting pilot should leave quietly when they move. Keep swimmers under the local waterline and keep the first landing pad clear.

Use one signal for each combat action. A charging vent lights the line to the Herald. The existing boss bar names the target. During the last battle give each ally its own entrance and keep incoming shots in front. At the end, show only places the campaign can account for. Leave a silent beat before the original call returns.
