// A companion's values from its class growth, a level and its mastery rank. The battle and the roster both read them
// here; the roster shows them as whole numbers, so the rounding for the screen stays there.
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import type { ClassKind } from '../data/types.ts';
import { masteryStatMul } from './mastery.ts';

// The values a battle starts a companion with. HP and attack carry the mastery gain; defence, speed and the pools stay
// as the class growth leaves them.
export interface MemberStats {
  maxHp: number;
  maxMp: number;
  maxSpirit: number;
  atk: number;
  def: number;
  speed: number;
}

// The level the caller passes: the arena fixes it (ARENA_TUNE.level) and the dive takes it from the floor. Growth will
// read it here, so every caller already passes it; that input shape is provisional (仮).
export function memberStats(
  classKind: ClassKind,
  level: number,
  rank = 1,
  rules: BattleRules = BATTLE_RULES,
): MemberStats {
  const def = rules.classes[classKind];
  const growth = rules.classTune[classKind];
  const grown = Math.max(0, Math.floor(level) - 1);
  const mul = masteryStatMul(rank);
  return {
    maxHp: Math.round(Math.round(def.hp + growth.hp * grown) * mul),
    maxMp: Math.round(def.mp + growth.mp * grown),
    maxSpirit: Math.round(def.spirit + growth.spirit * grown),
    atk: (def.atk + growth.atk * grown) * mul,
    def: def.def + growth.def * grown,
    speed: def.speed + growth.speed * grown,
  };
}
