# The living aurora: one wonder per world

Status: Lumen Gate built in v43.11.0, Mira Shoal in v43.12.0, Cinderreach in v43.13.0, Gearhaven in v43.14.0, Korra Vale in v43.15.0, Bastion Fall in v43.16.0, Vesper Nine in v43.17.0, Umbral Rook in v43.18.0, Hive Lathe in v43.19.0, Omega Spire in v43.20.0, Aurelia in v43.21.0, Ilyra in v43.22.0, Nacre in v43.23.0, Solenne in v43.24.0. Every world has one now.

## Why

Exploration is relaxing, but nothing on the road surprises you. Most events are small, equal in weight and announced by text. A world needs one thing that is far bigger than the pilot, that nobody explains, and that seems to notice them.

## How it meets you

The aurora over Lumen Gate is a swallow of light, the giant kin of the mist swallows that follow you. It shows itself in steps, over one long visit or several short ones.

1. **Ripple.** A swell of light runs through the ribbons, once. In the lake below it a great bird crosses, and the sky above the lake is empty. The birds turn to look.
2. **Gaze.** You stop. The light gathers above you, folds into the hint of two wings for a moment, and follows when you drive on. A pilot who never stops meets it later.
3. **Descent.** With a low sun and a quiet road, the ribbons drain and the bay goes dark and silent. The swallow steps out of the light with its wings already wide, grows to the width of the view, passes over you and leaves feathers of light.
4. **After that.** Slow light keeps wandering through the ribbons. On some later visits it passes in the distance and greets you, and now and then it comes close again.

Pilots begin on this world, so its first sign comes after ten quiet seconds instead of 24 (`waits` in `wonders/shoal.ts`).

Two small neighbours live in the same lake, in `surface/lakeLife.ts`: char that leap along with a passing machine, and a young seal that comes up to look at a pilot who has stopped. They wait for the swallow, and it waits for them.

## Rules

- No text, marker, reward or Journal entry. Nobody in the game mentions it.
- It never interrupts. It waits for silence, for other events to end and for an open sky. Nothing else starts while it is here.
- It is never lost. Driving into the grotto lets it dissolve and it comes back later. It counts as met from the moment it passes overhead.
- It takes no control away. You can drive, stop or leave at any moment.
- It lights the world: grass, plants, water, rock and your vehicle take its colour.
- Still and reduced motion keep the light and the picture, and leave out the flight. Their clock stands still, so there the descent comes by patience instead of by the hour. What lies in the ground or on the sea bed still passes by when you drive, like the rest of the scenery.

## Where it lives

`systems/exploration/visitor.ts` decides when. `config/wonders/lightSwallow.ts` paints the figure, and `livingLight` in `config/polarLight.ts` moves the ribbons of the painted sky. `surface/wonders/livingAurora.ts` brings both on screen and publishes `light.aura`, which the ground, plants, vehicle, birds and music read. `surface/wonders/swallowSong.ts` is its voice. `window.spectraSurface.visit(kind, age)` poses it for a picture in development.

## Mira Shoal: the living city

The painting shows a drowned city under the water. It is the back of a sleeping creature.

1. **Ripple.** Far below, streets of light come on, run ahead of you and go out.
2. **Gaze.** You stop. The quarter under you wakes, follows you and knocks twice, as the calf does under the ice.
3. **Descent.** The sea and the storm go dark and the city rises. The round square in its middle opens: it is an eye. It looks at your ship, blinks and knocks. Then the whole city swims away under you, and a tail as tall as the cliffs stands over the sea.
4. **After that.** On some later visits it lifts its tail for you, far out.

One shader (`config/wonders/cityBelow.ts`) draws the water, city, eye and tail in the perspective of the painted sea. Solid ice stays in place and the city glows through it. The family channel keeps its own quiet: entering it lets the city dissolve.

## Cinderreach: the living river

All three paintings are full of glowing rivers. They are one creature, asleep.

1. **Ripple.** One beat of light runs down every river at once.
2. **Gaze.** You stop. The rivers beat like a heart, and a long back rises out of the lava in low arches and sinks away again.
3. **Descent.** The fire drains out of the mountain and the country goes dark. The river gets up: black glass over fire, as long as the sky is wide. It swings around the volcano, comes down beside you, looks, blinks and breathes out. Then it lies down in its bed again, and the fire comes back.
4. **After that.** On some later visits it swims through the ash clouds, far away.

`config/wonders/riverSerpent.ts` draws the fire, the body and the head in one pass. `livingRiver.ts` moves the head along a path that is measured by length, so the body goes exactly where the head went. The links are drawn in groups, and a pixel only looks at the groups near it. Measured on the development Mac, that keeps 4K at 60 frames per second. A graphics chip that is too old for the shader gets the world without the creature. The glass road (Obsidian run) keeps its own quiet.

## Gearhaven: the maker of the city

Somebody winds all those clocks. It is a heron of old brass, as tall as the sky.

1. **Ripple.** The city ticks a few times. Light runs outwards from the great clock and every gilded edge answers.
2. **Gaze.** You stop. Far behind the bridges a long-legged bird walks its round, one step for every tick. In the middle it stops, turns its head and looks.
3. **Descent.** The ticking stops and the lamps go out. Heavy steps come closer. It lowers its head beside you, and its eye is a clock that shows the hour of this world. It strikes three times, blinks, steps over you and walks away, and every step lights the city again.
4. **After that.** On some later visits it passes in the distance.

`config/wonders/brassStrider.ts` draws the bird from its joints. The brass mirrors the painting around it. `livingClockwork.ts` lets it walk: a foot that stands does not move, and it rests between steps like the hand of a clock.

## Korra Vale: the mother of the lanterns

The lanterns in the coral trees were hung by something that lives in the water.

1. **Ripple.** A blush runs through the coral, from one end of the reef to the other.
2. **Gaze.** You stop. A pale flower of light opens under your ship and beats slowly. It follows when you fly on.
3. **Descent.** The reef goes dark. The flower fades, and a medusa longer than any ship glides under you, just below the waves, with her threads far behind her. The heart in her bell is a lantern and a nest: young rays swim out, circle in the water under your ship and go home. Then she dives ahead of you, seeds of light rise out of the sea into the reef, and the coral lights up again behind her.
4. **After that.** On some later visits a small light passes under the waves, far out. She never leaves the sea.

`config/wonders/lanternMedusa.ts` draws her and what the water shows of her. `livingLantern.ts` moves everything on one beat: her bell draws together fast and opens slowly, and every beat carries her a little further.

## Bastion Fall: the ship of sand

The wreck in the desert remembers how it flew.

1. **Ripple.** Deep in the old wreck a lamp blinks: short, short, long. Sand lifts off the dunes.
2. **Gaze.** You stop. A searchlight goes over the sky, stops, and looks at you.
3. **Descent.** The desert goes dark. Sand gathers in the sky and the wreck flies again, whole, as long as the horizon. Its windows go on deck by deck. The lamp under its bow finds you and greets you the way it always did. Then the wind takes it back: first the hull, last the lights.
4. **After that.** On some later visits it passes far away, small, on its old route.

`config/wonders/sandShip.ts` draws the hull after the painted wreck, and the wind that wears it away. `livingBeacon.ts` moves the ship and its lamp.

## Vesper Nine: the crystal stag

Fourteen voices in the stone, and one of them is a child. Not all of them are stones.

1. **Ripple.** A tone runs away through the crystals of the valley. A moment later it comes back from the other side.
2. **Gaze.** You stop. Some of the crystals in the mist are antlers. A head comes up, and it looks at you.
3. **Descent.** A stag as high as the spires walks out of the mist and stops beside you. It bows, and light climbs up its antlers, tine by tine. Then its young steps in front of its legs and sings your three notes, the last one a little flat. They walk on together.
4. **After that.** On some later visits the two of them cross the valley far away.

No wonder begins while you are beside your parked ship, because the ship would stand in front of it. Skimming and flying craft leave no ship behind, so there it can begin anywhere.

`config/wonders/crystalStag.ts` draws both animals. `livingChoir.ts` walks them: each hoof stands still on the ground while it carries weight, and the knees follow from that.

## Umbral Rook: the moth on the window

Moths come to light, and this whole city is light.

1. **Ripple.** A shade goes over the city. The windows go out as it passes, and on again behind it, one after the other.
2. **Gaze.** You stop. The largest window is dark, because something sits on it. It opens its front wings, as a moth with eyes on its wings does. The window shines through them like stained glass, and the eyes are two eclipses.
3. **Descent.** It comes down to the lamps of your rover in a wide bend, and hangs beside you with slow wings. Its eyes light up. Then small moths rise out of all the windows and gather round it, and they leave together. Behind them the city goes on again.
4. **After that.** On some later visits it crosses the sky far away.

`config/wonders/nightMoth.ts` draws it, large and small. `livingWindows.ts` flies it, and knows the lit walls in each painting where it can sit: the great window when you can see that, else the best one in sight. While it hangs beside you it is drawn in front of the hills, so that none of them cuts through its tails.

## Hive Lathe: the living sail

A thousand sails hang over the works. One of them is a wing.

1. **Ripple.** One sail after the other catches the sun, and behind that light a shade passes with the shape of a wing.
2. **Gaze.** You stop. What stood on the wall as one more sail lifts a long neck, opens its wings and looks at you.
3. **Descent.** It comes out of the sun with strong strokes and then hangs beside you on the warm wind, almost still. It looks. Then it tips a wing into the light, and the sun falls through it on your vehicle. It climbs away to where it came from.
4. **After that.** On some later visits it glides past, far away.

`livingSails.ts` works out every joint of the animal in space and hands the shader their places on the screen, so each stroke and each turn has the right perspective. `config/wonders/sailDragon.ts` stretches the foil between those joints and paints the animal. The walls that can carry it are listed for each painting.

## Omega Spire: the living island

Islands hang in the sky. The slowest of them has a heart.

1. **Ripple.** A wave of light goes out from the black hole. Loose stones beside the road leave the ground for a moment.
2. **Gaze.** You stop. One island among the others cracks, and its rock comes loose. Under it an old animal puts out its flippers and its head, turns to you and opens its eyes. Later the rock closes round it again.
3. **Descent.** A turtle, so old that rock and crystals grew on its shell, swims down with slow strokes and hangs beside you. It looks. Then the seams of its shell light up, and the stones round you rise and turn in the air. When it swims back they come down softly.
4. **After that.** On some later visits it swims from island to island, far away.

`livingIsland.ts` holds its three axes in space and the stroke of its flippers. `config/wonders/islandTurtle.ts` meets every part of the body as a solid in that space, so it can turn and roll in any light. While it sleeps it lies in an island of broken blocks: cells whose middle falls inside the outline, so that the outline is as jagged as the rock. Nine loose stones lie beside the road where you meet it, and stay there while you drive on. When the window changes it glides below the buttons and keeps its part of the width. Only when you turn a phone after you left it behind, it takes another place on the same side.

## Aurelia: the tree that flies away

Golden trees stand on every bank of the hanging gardens. One of them is a bird.

1. **Ripple.** Wind goes through all the golden trees in the painting, one after the other.
2. **Gaze.** You stop. One tree among the others lets go of its leaves. What stays is a tail, and under it a blue neck comes up. It opens its tail, an eye opens in every feather, and it looks at you. Later the leaves grow back.
3. **Descent.** It comes out of the sun with strong strokes and glides beside you, with a long train behind it. It looks. Then it spreads its train, and leaves come down around you. It flies back to the sun.
4. **After that.** On some later visits it flies from one garden to the next, far away.

`livingGarden.ts` works out its joints in space, as for the sail dragon, and lists the banks that can carry it. When you drive on until it is out of sight, it stands on a bank further on. `config/wonders/leafBird.ts` paints the feathers between those joints, and the tree: clouds of leaves that go one leaf at a time.

## Ilyra: the one in the mirror

The sea is a mirror. It remembers who floats on it, also when nobody does.

1. **Ripple.** Rings spread over the still water ahead of you. Nothing made them.
2. **Gaze.** You stop. A reflection lies on the water with nothing above it: a shell, and arms. It opens its eye and waves. Then the animal that belongs to it is there as well, and waves back. It fades before its reflection does.
3. **Descent.** The reflection glides under you and stays beside you. A nautilus comes up out of it, larger than your ship. It looks, and the reflection waves a moment before it does. Then the chambers in its shell fill with light, from the smallest to the largest. It sinks, and its reflection waves once more.
4. **After that.** On some later visits it drifts along the horizon, far away.

`config/wonders/mirrorNautilus.ts` folds the picture over the water line, so animal and reflection cost one evaluation for each pixel. Its shell is a spiral that grows by the same part in every turn, and every arm is two parts of a circle. `livingMirror.ts` holds two heights and two poses, one for each side of the water.

## Nacre: the song under her wing

Whales sing in the painting. Somebody else sings lower than you can hear, and only the clouds show it.

1. **Ripple.** A note goes through the clouds in wide, slow rings.
2. **Gaze.** You stop. One of the painted clouds breathes light. It opens, and a great ray looks at you from inside it. A small one looks out from under her wing. Then the cloud closes again.
3. **Descent.** The ray comes from behind and flies beside you. She looks. Then she lets her calf go: it flies twice round your ship, before it and behind it, and returns under her wing. The spots on her back light up when the two sing. They leave for the light.
4. **After that.** On some later visits the two cross the sky, far away.

`config/wonders/cloudRay.ts` draws a wing that bends in space: for each pixel it looks for the place on the wing that is there. One shader makes both animals. The first covers the picture, the calf only its own square, so that it can fly before your ship as well as behind it. `livingCradle.ts` holds how they fly.

## Solenne: the keeper of the lamps

"The first keeper lit a single window at dawn. Across fourteen worlds, someone was watching." The keeper is still here.

1. **Ripple.** Something wide goes by before the sun. You hear nothing at all.
2. **Gaze.** You stop. There is one hill more than before. Its top turns round, and two lamps burn in it: the eyes of an owl as large as a hill. It puts its head on one side to see you better, and becomes a hill again.
3. **Descent.** The owl comes out of the sun without a sound and lands beside you. It looks, and calls. Then fourteen feathers on its breast light up one by one, each in its own colour, one for every world. It closes its eyes for a moment. It opens its wings and flies on over your head.
4. **After that.** On some later visits two small lamps burn on a hill beside the road, and one of them winks.

`config/wonders/dawnOwl.ts` draws the head as a ball that can turn right round, with the face on it. Each wing is a row of feathers along an arm that bends: a pixel looks for the feather on which it lies. `livingDawn.ts` lets it sit in one place in the painting, so it stays behind when you drive on.

`wonderLight` in `config/surfaceLighting.ts` holds the colour that each wonder casts over the land.

## Still to be judged by a person

How it feels while driving, how it sounds, and whether the wait before each step is right.
