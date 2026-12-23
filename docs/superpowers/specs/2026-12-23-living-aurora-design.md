# The living aurora: one wonder per world

Status: Lumen Gate built in v43.11.0. The other 13 worlds wait until this one has been played.

## Why

Exploration is relaxing, but nothing on the road surprises you. Most events are small, equal in weight and announced by text. A world needs one thing that is far bigger than the pilot, that nobody explains, and that seems to notice them.

## How it meets you

The aurora over Lumen Gate is a swallow of light, the giant kin of the mist swallows that follow you. It shows itself in steps, over one long visit or several short ones.

1. **Ripple.** A swell of light runs through the ribbons, once. The birds turn to look.
2. **Gaze.** You stop. The light gathers above you and follows when you drive on. A pilot who never stops meets it later.
3. **Descent.** With a low sun and a quiet road, the ribbons drain and the bay goes dark and silent. The swallow unfolds out of the sky, grows to the width of the view, passes over you and leaves feathers of light.
4. **After that.** Slow light keeps wandering through the ribbons. On some later visits it passes in the distance and greets you, and now and then it comes close again.

## Rules

- No text, marker, reward or Journal entry. Nobody in the game mentions it.
- It never interrupts. It waits for silence, for other events to end and for an open sky. Nothing else starts while it is here.
- It is never lost. Driving into the grotto lets it dissolve and it comes back later. It counts as met from the moment it passes overhead.
- It takes no control away. You can drive, stop or leave at any moment.
- It lights the world: grass, plants, water, rock and your vehicle take its colour.
- Still and reduced motion keep the light and the picture, and leave out the flight. Their clock stands still, so there the descent comes by patience instead of by the hour.

## Where it lives

`systems/exploration/visitor.ts` decides when. `config/lightSwallow.ts` paints the figure, and `livingLight` in `config/polarLight.ts` moves the ribbons of the painted sky. `surface/livingAurora.ts` brings both on screen and publishes `light.aura`, which the ground, plants, vehicle, birds and music read. `surface/swallowSong.ts` is its voice. `window.spectraSurface.visit(kind, age)` poses it for a picture in development.

## Still to be judged by a person

How it feels while driving, how it sounds, and whether the wait before each step is right.
