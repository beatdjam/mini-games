// The words that belong to a thing (its name, what is written on it), by the current language. Screen labels go through
// the engine's t().
import { LANG, lang } from '@engine/core/index.ts';
import type { CalmId, KindId, PlaceId, AmmoId, SealId } from '../data/ids.ts';
import type { RoomKind } from '../data/school/types.ts';

interface Named {
  name: string;
}
export type Speaker = 'seo' | 'suzu';
export type TalkLine = [Speaker, string];
export interface Words {
  kind: Record<KindId, Named & { rule: string; lure: string; after: string }>;
  seal: Record<AmmoId, Named>; // rounds of it
  sealWord: Record<SealId, Named>; // the stuff itself
  place: Record<PlaceId, Named>;
  relic: Record<CalmId, Named & { body: string; after: string }>;
  clue: Record<string, { title: string; body: string; why: string } | undefined>;
  loot: Record<string, (Named & { body: string }) | undefined>;
  room: Record<RoomKind, Named>;
  talk: Record<string, TalkLine[] | undefined>;
}
// (the engine keeps a language's data without a type; ja.ts and en.ts have this shape, tools/check_i18n.js compares them)
export const words = (): Words => LANG[lang].data as Words;
