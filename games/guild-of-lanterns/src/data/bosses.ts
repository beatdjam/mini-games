// The bosses of the dungeons' last floors: the enemy that stands as the boss, the encounter it waits in, and the
// money and materials the guild adds on the first clear and on each later clear. Everything here is provisional (仮).
import type { BossId, EncounterId, EnemyKind } from './types.ts';

export interface BossReward {
  money: number;
  materials: number;
}

export interface BossDef {
  enemy: EnemyKind;
  encounter: EncounterId;
  first: BossReward;
  repeat: BossReward;
}

export const BOSSES: Record<BossId, BossDef> = {
  forestLord: {
    enemy: 'forestLord',
    encounter: 'lord',
    first: { money: 60, materials: 20 },
    repeat: { money: 12, materials: 4 },
  },
};
