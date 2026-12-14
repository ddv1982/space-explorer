# Documentation Map

Start here when changing the game. Release history lives in [`CHANGELOG.md`](../CHANGELOG.md); older plans and research notes are in git history.

## Current architecture

- [`architecture-guidelines.md`](./architecture-guidelines.md) — ownership, dependency, lifecycle, and performance boundaries.
- [`procedural-music-system.md`](./procedural-music-system.md) — music runtime and authoring contract.
- [`level-design.md`](./level-design.md) — campaign and encounter vocabulary.
- [`art-direction.md`](./art-direction.md) — current shipyard, planet rendering and interface conventions.

## Development and QA

- [Gameplay roadmap](./gameplay-roadmap.md) covers the v12.1.0 playtest findings, proposed changes and how to evaluate them.
- [`../README.md`](../README.md#development) lists the local commands and what CI runs.

## Common change paths

- **Tune an encounter:** level definition → `LevelsConfig` selectors → `WaveManager`.
- **Add an enemy:** enemy type/config → `EnemyPool` registry → wave spawn handler → collision registry.
- For gameplay flow, follow `gameplaySession` → `GameSceneFlowController` → `PlayerState`.
- For the full voiced campaign and optional rescues, see [A Universe That Remembers](campaign-v10.md).
- For the campaign mystery, characters and ending conditions, see [Echoes of the Lost](story.md).
- For the opening, see `PrologueScene`. For crossings, follow `PassageScene` → `passage/contacts.ts` → `config/crossings.ts`. The intermission hangar owns the docked ship.
- For discoveries, follow `expedition` → `sectorRoute` → `flightLandscape`.
- **Change intermission UI:** `PlanetIntermissionScene` → `planetIntermission/refitView.ts` or `planetIntermission/planetVisuals.ts`.
- **Add a visual effect:** `EffectsManager` or parallax layer → visual-quality profile → runtime performance budget.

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

## Design history

- [Original background concepts](./background-art-bible.md) preserve the earlier layered-art proposal. The active renderer is described in the art direction guide.

## Decisions

- [`adr/`](./adr/) records the architecture decisions that still shape the code.

## Vocabulary

- **Lane reading:** recognizing where a threat will travel before committing movement.
- **Recovery beat:** a deliberately quieter interval that lets the player reposition or recover resources.
- **Pressure:** sustained visual or encounter demand; runtime visual pressure never changes simulation rules.
- **Terminal transition:** the one-way handoff from active combat to intermission, game over, or victory.
