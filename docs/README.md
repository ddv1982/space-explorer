# Documentation Map

Start here when changing the game. Release history lives in [`CHANGELOG.md`](../CHANGELOG.md); retired plans and earlier ADRs remain in git history.

## Current docs

- [Weather and environmental gameplay](./environmental-gameplay-plan.md) — Living Skies implementation, v37 findings and acceptance tests for all 14 worlds.
- [Following a discovery from the Journal to the road](./next-flight-plan.md) — v36.2 navigation checks and the independent playtest plan.
- [First flight and planetary exploration plan](./first-flight-and-planetary-exploration.md) — priorities after v35, visual references, release decisions and playtests.
- [`architecture-guidelines.md`](./architecture-guidelines.md) — ownership, dependency, lifecycle, storage, and rendering boundaries.
- [`art-direction.md`](./art-direction.md) — shipyard hulls, planet rendering, lighting, VFX, and UI conventions.
- [`level-design.md`](./level-design.md) — campaign pacing, enemy/boss mechanics, upgrades, and Fleet Command tactics.
- [`performance.md`](./performance.md) — draw-call/resolution guardrails, profiling commands, and current measurements.
- [`story.md`](./story.md) — *Echoes of the Lost* campaign timeline, cast, forecasts, and all four endings.
- [`procedural-music-system.md`](./procedural-music-system.md) — Web Audio soundtrack, cues, and the 261 local voice performances.
- [`adr/`](./adr/) — active architecture decision records.
- [`../README.md`](../README.md#development) — quick start, local commands, and CI quality gates.

## Common change paths

- **Tune an encounter:** `src/config/levels/definitions/` → `LevelsConfig` selectors → `WaveManager`.
- **Add an enemy:** `EnemyType` & config → `EnemyPool` registry → `WaveManager` spawn handler → `CollisionManager`.
- **Gameplay flow:** `gameplaySession` → `GameSceneFlowController` → `PlayerState`.
- **Fleet, hulls & signatures:** `src/config/fleet/` & `config/shipHulls.ts` → `ui/fleet.ts` → `systems/battle/signature.ts` & `systems/battle/command.ts`.
- **Panoramic framing & Retina scaling:** `utils/flightFrame.ts` → `scenes/gameScene/flightViewport.ts` → `systems/renderResolution.ts`.
- **Checkpoints & browser storage:** `src/storage/storedPreference.ts` → `systems/SaveSlotStorage.ts` → `systems/saveSlots/viewModel.ts` → `ui/checkpoints.ts`.
- **Story, crossings & discoveries:** `PrologueScene` / `PassageScene` → `passage/contacts.ts` & `config/crossings.ts`; discoveries follow `expedition` → `sectorRoute` → `flightLandscape`.
- **Intermission & undocking:** `PlanetIntermissionScene` → `planetIntermission/refitView.ts`, `hangar.ts`, `undock.ts`, or `planetVisuals.ts`.
- **Planetary exploration** — `SurfaceScene` → `surface/expedition.ts` → `visit.ts` and `expeditionFrame.ts`. Progress lives in `systems/exploration/discoveryLedger.ts`.
- **Visual effects & budgets** — `EffectsManager` or parallax layer → `config/visualQuality.ts` → `RuntimePerformanceBudget`.

## Runtime map

```text
main
  → scene registry
    → GameScene (Phaser lifecycle)
      → createGameplaySession (one sector)
        → createPoolsAndGameplaySystems (combat)
        → createGameplayFrame (simulation and presentation)
        → GameSceneFlowController (respawn and transitions)
```

## Vocabulary

- **Lane reading:** recognizing where a threat will travel before committing movement.
- **Recovery beat:** a deliberately quieter interval that lets the player reposition or recover resources.
- **Pressure:** sustained visual or encounter demand; runtime visual pressure never changes simulation rules.
- **Terminal transition:** the one-way handoff from active combat to intermission, game over, or victory.
