// One battle, run with a fixed step and a seeded stream, without a page. The loop allocates at the start (the
// characters) and when a character acts (the view a gambit reads); the step itself allocates nothing.
//
// This file is the entry: the parts live in battle/ (the shapes, building a run, the step, the allies' actions, the
// enemies' actions, the cast, the hit and the rows).
export * from './battle/types.ts';
export { createBattle, partyBase } from './battle/create.ts';
export { battleResult, runBattle, stepBattle } from './battle/step.ts';
export { aoeShare } from './battle/ally.ts';
export { classNameOf, lossFact, ruleSentence, unusedRulesAcross, type LossFactResult } from './battle/report.ts';
export {
  lossReasons,
  type LossReason,
  type LossReasonKind,
  type LossReasonMember,
  type LossReasonText,
} from './battle/lossReason.ts';
