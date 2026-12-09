// One place to hold the values a battle runs with. The comparison can pass another set without changing the game's
// own tables.
import { CLASSES } from './classes.ts';
import { ENCOUNTERS } from './encounters.ts';
import { ENEMIES } from './enemies.ts';
import { BATTLE_TUNE, CLASS_TUNE, CRIT_TUNE, type BattleTune, type ClassTune, type CritTune } from './tune.ts';
import type { ClassDef, ClassKind, EncounterDef, EncounterId, EnemyDef, EnemyKind } from './types.ts';

export interface BattleRules {
  tune: BattleTune;
  crit: CritTune;
  classTune: ClassTune;
  classes: Record<ClassKind, ClassDef>;
  enemies: Record<EnemyKind, EnemyDef>;
  encounters: Record<EncounterId, EncounterDef>;
}

export const BATTLE_RULES: BattleRules = {
  tune: BATTLE_TUNE,
  crit: CRIT_TUNE,
  classTune: CLASS_TUNE,
  classes: CLASSES,
  enemies: ENEMIES,
  encounters: ENCOUNTERS,
};
