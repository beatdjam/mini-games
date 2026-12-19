// A companion's values from its class growth, a level, its mastery rank and its own growth pace. The battle and the
// roster both read them here; the roster shows them as whole numbers, so the rounding for the screen stays there.
import { clampEquipmentBonus, type EquipmentBonus } from '../data/equipment.ts';
import type { GrowthKind, MemberAptitude } from '../data/growth.ts';
import { BATTLE_RULES, type BattleRules } from '../data/rules.ts';
import type { ClassKind } from '../data/types.ts';
import { growthDeepMul, growthWeight } from './growth.ts';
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

// The level is the member's own level and the pace is its own growth table; the class growth is spread over the levels
// the pace gives it. The pace's deepest difference, the member's aptitude lean and the ability it inherited from its
// teacher lean HP, attack, defence and speed and the growth's MP and spirit; neither leaning adds to MP or spirit.
// The equipment bonus is a percentage per stat, held to the cap separately from the pace, the aptitude and the
// inheritance; it adds to HP, attack, defence and speed, not to MP or spirit. The values are provisional (仮).
export function memberStats(
  classKind: ClassKind,
  level: number,
  rank = 1,
  rules: BattleRules = BATTLE_RULES,
  growth: GrowthKind = 'normal',
  equipment?: Partial<EquipmentBonus>,
  aptitude?: Partial<MemberAptitude>,
  inheritance?: Partial<MemberAptitude>,
): MemberStats {
  const def = rules.classes[classKind];
  const classGrowth = rules.classTune[classKind];
  const grown = growthWeight(growth, level);
  const deep = growthDeepMul(growth, level);
  const mul = masteryStatMul(rank);
  const bonus = clampEquipmentBonus(equipment ?? {});
  const scale = (
    value: number,
    aptitudePct: number | undefined,
    inheritancePct: number | undefined,
    equipmentPct: number,
  ): number => value * deep * (1 + (aptitudePct ?? 0) / 100 + (inheritancePct ?? 0) / 100) * (1 + equipmentPct / 100);
  return {
    maxHp: Math.round(
      scale(Math.round(def.hp + classGrowth.hp * grown) * mul, aptitude?.hp, inheritance?.hp, bonus.hp),
    ),
    maxMp: Math.round((def.mp + classGrowth.mp * grown) * deep),
    maxSpirit: Math.round((def.spirit + classGrowth.spirit * grown) * deep),
    atk: scale((def.atk + classGrowth.atk * grown) * mul, aptitude?.atk, inheritance?.atk, bonus.atk),
    def: scale(def.def + classGrowth.def * grown, aptitude?.def, inheritance?.def, bonus.def),
    speed: scale(def.speed + classGrowth.speed * grown, aptitude?.speed, inheritance?.speed, bonus.speed),
  };
}
