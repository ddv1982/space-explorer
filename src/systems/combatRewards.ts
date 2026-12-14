export type DefeatCause = 'combat' | 'contact';

export const CLOSE_RANGE_KILL_RADIUS = 105;
export const CLOSE_RANGE_KILL_SCORE = 75;
export const CLOSE_RANGE_KILL_CHARGE = 0.04;

export interface EnemyDefeatRewardInput {
  readonly baseScore: number;
  readonly cause: DefeatCause;
  readonly enemyType?: string;
  readonly guaranteedDrop?: boolean;
  readonly isSalvager?: boolean;
  readonly closeRangeKill?: boolean;
}

export interface EnemyDefeatRewardOutcome {
  readonly credited: boolean;
  readonly killScore: number;
  readonly closeRangeBonus: number;
  readonly closeRangeCharge: number;
  readonly triggersSecondaryBlast: boolean;
  readonly triggersAceHitStop: boolean;
  readonly guaranteedDrops: number;
  readonly allowRandomDrop: boolean;
}

/** Only weapon/combat defeats credit kills, chains, secondary blasts and proximity bonuses. */
export function isCreditedDefeat(cause: DefeatCause): boolean {
  return cause === 'combat';
}

/** Single domain policy for enemy kill credits, drops, secondary blasts and close-range bonuses. */
export function resolveEnemyDefeatRewards(input: EnemyDefeatRewardInput): EnemyDefeatRewardOutcome {
  const combat = isCreditedDefeat(input.cause);
  const credited = combat && input.baseScore > 0;
  const guaranteedDrop = Boolean(input.guaranteedDrop);
  const triggersSecondaryBlast = combat && (input.enemyType === 'bomber' || input.enemyType === 'gunship');
  const closeRange = combat && Boolean(input.closeRangeKill);

  return {
    credited,
    killScore: credited ? input.baseScore : 0,
    closeRangeBonus: closeRange ? CLOSE_RANGE_KILL_SCORE : 0,
    closeRangeCharge: closeRange ? CLOSE_RANGE_KILL_CHARGE : 0,
    triggersSecondaryBlast,
    triggersAceHitStop: guaranteedDrop,
    guaranteedDrops: guaranteedDrop ? (input.isSalvager ? 2 : 1) : 0,
    allowRandomDrop: credited && !guaranteedDrop,
  };
}
