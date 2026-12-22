import type Phaser from 'phaser';
import type { Line } from '@/config/story/chapters';
import type { Player } from '@/entities/Player';
import type { BulletPool } from '../BulletPool';
import type { CollisionManager } from '../CollisionManager';
import type { EffectsManager } from '../EffectsManager';
import type { EnemyPool } from '../EnemyPool';
import type { HazardBeamSystem } from '../HazardBeamSystem';
import type { HUD } from '../HUD';
import type { LevelManager } from '../LevelManager';
import type { ParallaxBackground } from '../ParallaxBackground';
import type { ScoreManager } from '../ScoreManager';
import type { ShipSystemsRuntime } from '../ShipSystemsRuntime';
import type { CampaignDirector } from '../narrative/CampaignDirector';
import type { PlayerStateData } from '../playerState/types';

interface BattleRadioPort {
  readonly introducing: boolean;
  post(line: Line, ttl?: number, urgent?: boolean): void;
  cancel(line: Line): void;
}

interface BattleLandmark {
  readonly x: number;
  readonly y: number;
  readonly bearing: number;
  readonly visible: boolean;
  readonly site: { readonly start: number };
}

interface BattleLandscapePort {
  readonly siteLight?: (amount: number, phase?: number) => void;
  readonly reflectSite?: (x: number, y: number, angle: number, push?: number) => void;
  /** Solid ground below the fight, once the sector has dropped to it. */
  readonly ground?: { readonly down: boolean; vent(x: number, y: number, r: number, charge: number): void };
  readonly landmarks: readonly BattleLandmark[];
  readonly sun: { readonly x: number; readonly y: number };
}

export interface LoadoutContext {
  readonly scene: Phaser.Scene;
  readonly player: Player;
  readonly shipSystems: Pick<ShipSystemsRuntime, 'getSystems' | 'getGunCharge' | 'adjustCharge' | 'signature'>;
  readonly enemyPool: Pick<EnemyPool, 'decoy'>;
  readonly bulletPool: Pick<BulletPool, 'fire'>;
  readonly effectsManager: Pick<EffectsManager, 'createShieldImpact'>;
}

export interface ObservationContext {
  readonly scene: Phaser.Scene;
  readonly campaign: boolean;
  readonly player: Player;
  readonly enemyPool: Pick<EnemyPool, 'masked' | 'decoy'>;
  readonly effectsManager: Pick<EffectsManager, 'trailDamagedHull'>;
  readonly levelManager: Pick<LevelManager, 'hasBossSpawned'>;
  readonly shipSystems: Pick<ShipSystemsRuntime, 'getGun'>;
}

export interface DuelContext {
  readonly scene: Phaser.Scene;
  readonly player: Pick<Player, 'isAlive' | 'x'>;
  readonly director: Pick<CampaignDirector, 'priorDuel' | 'canSpare' | 'spareRival'>;
}

export interface VeyraContext {
  readonly scene: Phaser.Scene;
  readonly player: Player;
  readonly director: Pick<CampaignDirector, 'escortArrived' | 'distress' | 'loyal' | 'resolveDistress'>;
  readonly calls?: BattleRadioPort;
  readonly effectsManager: Pick<
    EffectsManager,
    | 'createSparkBurst'
    | 'createSurgePulse'
    | 'shedHull'
    | 'createEnemyExplosion'
    | 'trailDamagedHull'
    | 'createGrazeSpark'
    | 'pulseLight'
    | 'createEngineExhaust'
  >;
}

export interface ReinforcementsContext {
  readonly scene: Phaser.Scene;
  readonly player: Pick<Player, 'x' | 'y' | 'isAlive'>;
  readonly director: Pick<CampaignDirector, 'orison'>;
  readonly calls?: BattleRadioPort;
  readonly effectsManager: Pick<EffectsManager, 'createGrazeSpark' | 'createSurgePulse' | 'shedHull'>;
}

export type BossSupportContext = VeyraContext &
  ReinforcementsContext & {
    readonly hud: Pick<HUD, 'showBossPhaseAnnouncement'>;
    readonly asteroidGroup: Phaser.Physics.Arcade.Group;
    readonly director: VeyraContext['director'] &
      ReinforcementsContext['director'] &
      Pick<CampaignDirector, 'meridian' | 'escortAvailable'>;
    readonly effectsManager: VeyraContext['effectsManager'] &
      ReinforcementsContext['effectsManager'] &
      Pick<EffectsManager, 'createExplosion'>;
  };

export interface ConvoyContext {
  readonly scene: Phaser.Scene;
  readonly campaign: boolean;
  readonly player: Player;
  readonly director: Pick<
    CampaignDirector,
    'mark' | 'splitConvoy' | 'defector' | 'convoy' | 'namedCrew' | 'ferry' | 'saveTransport'
  >;
  readonly calls?: BattleRadioPort;
  readonly levelManager: Pick<LevelManager, 'currentLevel' | 'getLevelConfig'>;
  readonly shipSystems: Pick<ShipSystemsRuntime, 'getSystems' | 'signature'>;
  readonly scoreManager: Pick<ScoreManager, 'addScore'>;
  readonly effectsManager: Pick<
    EffectsManager,
    'createGrazeSpark' | 'trailDamagedHull' | 'createShieldImpact' | 'createScorePopup'
  >;
  readonly bulletPool: Pick<BulletPool, 'fire'>;
}

export interface TerrainContext {
  readonly scene: Phaser.Scene;
  readonly campaign: boolean;
  readonly player: Player;
  readonly director: Pick<CampaignDirector, 'freed' | 'freeCalf' | 'mark'>;
  readonly calls?: BattleRadioPort;
  readonly levelManager: Pick<LevelManager, 'travelSeconds'>;
  readonly parallax: Pick<ParallaxBackground, 'optics' | 'sky' | 'hasNebula'>;
  readonly landscape: BattleLandscapePort;
  readonly enemyPool: Pick<EnemyPool, 'masked' | 'spawnEnemy'>;
  readonly bulletPool: Pick<BulletPool, 'fire'>;
  readonly powerUpGroup: Phaser.Physics.Arcade.Group;
  readonly shipSystems: Pick<ShipSystemsRuntime, 'adjustCharge'>;
  readonly scoreManager: Pick<ScoreManager, 'addScore'>;
  readonly effectsManager: Pick<
    EffectsManager,
    | 'createEnemyExplosion'
    | 'createShieldImpact'
    | 'createExplosion'
    | 'createSparkBurst'
    | 'createScorePopup'
    | 'createSurgePulse'
    | 'shedHull'
    | 'pulseLight'
  >;
  readonly collisionManager: Pick<CollisionManager, 'hitByEruption' | 'solarShelter'>;
}

export type FormationContext = ConvoyContext & {
  readonly voyage: PlayerStateData['voyage'];
  readonly levelManager: Pick<LevelManager, 'currentLevel' | 'getLevelConfig' | 'progress'>;
  readonly enemyPool: Pick<EnemyPool, 'spawnEnemy' | 'seekerDecoy' | 'getMineGroup'>;
  readonly asteroidGroup: Phaser.Physics.Arcade.Group;
  readonly shipSystems: Pick<ShipSystemsRuntime, 'getSystems' | 'adjustCharge' | 'signature'>;
  readonly effectsManager: ConvoyContext['effectsManager'] &
    Pick<EffectsManager, 'createSpawnWarning' | 'createSparkBurst'>;
  readonly director: ConvoyContext['director'] &
    Pick<CampaignDirector, 'pattern' | 'launchAce' | 'aceOutcome' | 'sparePilot'>;
};

export type BattlefieldContext = LoadoutContext &
  ObservationContext &
  DuelContext &
  BossSupportContext &
  TerrainContext &
  FormationContext & {
    readonly enemyPool: Pick<
      EnemyPool,
      | 'decoy'
      | 'masked'
      | 'seekerDecoy'
      | 'rivalStandsDown'
      | 'onDefeat'
      | 'spawnEnemy'
      | 'findNearestEnemyAhead'
      | 'getAllEnemies'
      | 'getEnemyBulletGroup'
      | 'getBombGroup'
      | 'getMineGroup'
    >;
    readonly bulletPool: Pick<BulletPool, 'fire' | 'getGroup'>;
    readonly collisionManager: Pick<CollisionManager, 'hitByEruption' | 'onMineDestroyed' | 'onRockShattered'>;
    readonly hazardBeamSystem: Pick<HazardBeamSystem, 'getGroup'>;
    readonly levelManager: Pick<
      LevelManager,
      'currentLevel' | 'getLevelConfig' | 'hasBossSpawned' | 'travelSeconds' | 'progress'
    >;
    readonly scoreManager: Pick<ScoreManager, 'addScore' | 'getChainState'>;
    readonly shipSystems: Pick<
      ShipSystemsRuntime,
      'getSystems' | 'getGun' | 'getGunCharge' | 'adjustCharge' | 'onGraze' | 'onSurgePulse'
    >;
    readonly director: DuelContext['director'] &
      BossSupportContext['director'] &
      TerrainContext['director'] &
      FormationContext['director'] &
      Pick<CampaignDirector, 'allied' | 'defeatRival' | 'claimRepair' | 'report'>;
    readonly effectsManager: BossSupportContext['effectsManager'] &
      TerrainContext['effectsManager'] &
      FormationContext['effectsManager'] &
      Pick<
        EffectsManager,
        'createSignature' | 'createChainBlast' | 'createShieldReturn' | 'createReflection' | 'createArmourChip'
      >;
  };
