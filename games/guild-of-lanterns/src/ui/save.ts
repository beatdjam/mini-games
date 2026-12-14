// The page's save. The shape and its reading are in logic/save/page.ts and the store in ui/app/storage.ts; this file
// stays as the entry the page and the tests load.
export {
  ACTION_KINDS,
  CONDITION_KINDS,
  LEVELS,
  SAVE_KEY,
  SAVE_VERSION,
  actionAllowed,
  defaultFallbacks,
  defaultRules,
  makeCondition,
  makeRetreatCondition,
  parseGambitRule,
  presetRules,
  type PageLocation,
  type PageSave,
} from '../logic/save/page.ts';
export { loadPageSave, writePageSave } from './app/storage.ts';
