// The roster cards' choices: each member's level, the marks of its state and the buttons it may use.
import { t } from '@engine/core/index.ts';
import { WIPE_TUNE } from '../../../data/dive.ts';
import { EQUIPMENT_SLOTS } from '../../../data/equipment.ts';
import { SCOUT_TUNE } from '../../../data/guild.ts';
import {
  apprenticeOf,
  divingMemberIds,
  lastToSend,
  leavesTooFew,
  memberAtPersonalCap,
  memberDef,
  memberLevelProgress,
  teacherEligible,
  type GuildProgress,
} from '../../../logic/arena.ts';
import { dungeonFloorText } from '../../floorName.ts';
import { activeInheritanceOf, inheritanceActiveLineText } from '../../inheritance.ts';
import { shortageReason } from '../../reasons.ts';
import { warehouseItemsFor } from './equipmentModel.ts';

export type RosterMarkKind =
  | 'arena'
  | 'diveParty'
  | 'diving'
  | 'stranded'
  | 'downed'
  | 'retired'
  | 'teacher'
  | 'apprentice'
  | 'equipReady'
  | 'retireReady';

export interface RosterMarkModel {
  kind: RosterMarkKind;
  text: string;
}

export interface RosterActionModel {
  label: string;
  disabled: boolean;
  reason: string | null;
}

export interface RosterReviveModel {
  label: string;
  disabled: boolean;
  reason: string | null;
}

export interface RosterCardModel {
  id: string;
  level: number;
  cap: number;
  atPersonalCap: boolean;
  marks: RosterMarkModel[];
  inheritance: string | null;
  revive: RosterReviveModel | null;
  dismiss: RosterActionModel;
  retire: RosterActionModel | null;
  makeTeacher: { label: string } | null;
}

export interface RosterModel {
  cards: RosterCardModel[];
}

export interface RosterCardFlags {
  canEquip: boolean;
  canRetire: boolean;
}

// The roster's cards in the guild's order. Every member the guild holds gets one, with the marks of the state it is in
// and the buttons it may use. The members in the arena's party wear its mark; a dive or a wipe adds its own.
export function rosterModel(arena: GuildProgress): RosterModel {
  return {
    cards: arena.roster.filter(id => memberDef(arena, id)).map(id => rosterCardModel(arena, id)),
  };
}

// The action marks a card carries: a warehouse item the member can put in a slot, or retirement at its own cap.
// A diving member does neither, the few a guild has to keep cannot retire, and the tab's badge counts the same two flags.
export function rosterCardFlags(arena: GuildProgress, id: string): RosterCardFlags {
  const member = memberDef(arena, id);
  if (!member) return { canEquip: false, canRetire: false };
  const diving = divingMemberIds(arena).includes(id);
  const canEquip = !diving && EQUIPMENT_SLOTS.some(slot => warehouseItemsFor(arena, member, slot).length > 0);
  const canRetire =
    memberAtPersonalCap(arena, id) &&
    !arena.retired.includes(id) &&
    !diving &&
    !lastToSend(arena, id) &&
    !leavesTooFew(arena, id);
  return { canEquip, canRetire };
}

// One card's choices: the level against the cap, the state marks, and the revive, dismiss and retire buttons. The
// marks come in the order a member meets them: the arena's party, a dive, a wipe, retirement, the training hall, then
// the actions it can take.
export function rosterCardModel(arena: GuildProgress, id: string): RosterCardModel {
  const stranded = arena.stranded[id] ?? null;
  const downed = arena.downed.includes(id);
  const restLeft = arena.downedRest[id] ?? WIPE_TUNE.restAfter;
  const retired = arena.retired.includes(id);
  const diving = divingMemberIds(arena).includes(id);
  const inParty = arena.arenaParty.members.includes(id);
  const divePartyAt = arena.diveParties.findIndex(party => party.members.includes(id));
  const flags = rosterCardFlags(arena, id);
  const marks: RosterMarkModel[] = [];
  if (inParty) marks.push({ kind: 'arena', text: t('guild.arenaParty') });
  if (divePartyAt >= 0) marks.push({ kind: 'diveParty', text: t('guild.divePartyName', { n: divePartyAt + 1 }) });
  if (diving) marks.push({ kind: 'diving', text: t('guild.diving') });
  if (stranded) {
    marks.push({
      kind: 'stranded',
      text: t('guild.stranded', {
        floorText: dungeonFloorText(stranded.dungeon, stranded.floor),
        left: stranded.left,
      }),
    });
  }
  if (downed) marks.push({ kind: 'downed', text: t('guild.downedMark', { n: restLeft }) });
  if (retired) marks.push({ kind: 'retired', text: t('guild.retired') });
  if (arena.teachers.includes(id)) marks.push({ kind: 'teacher', text: t('guild.teacher') });
  else if (apprenticeOf(arena, id) !== null) marks.push({ kind: 'apprentice', text: t('guild.apprentice') });
  if (flags.canEquip) marks.push({ kind: 'equipReady', text: t('guild.equipReady') });
  if (flags.canRetire) marks.push({ kind: 'retireReady', text: t('guild.retireReady') });
  const path = memberLevelProgress(arena, id);
  const reviveReason =
    downed && arena.materials < WIPE_TUNE.reviveMaterials
      ? shortageReason({ materials: { have: arena.materials, need: WIPE_TUNE.reviveMaterials } })
      : null;
  const lastOut = lastToSend(arena, id);
  const tooFew = leavesTooFew(arena, id);
  const dismissDisabled =
    arena.roster.length <= 1 ||
    diving ||
    stranded !== null ||
    lastOut ||
    tooFew ||
    (inParty && arena.arenaParty.members.length <= 1);
  const dismissReason = !dismissDisabled
    ? null
    : arena.roster.length <= 1
      ? t('reason.rosterLast')
      : diving
        ? t('reason.dismissDiving')
        : stranded !== null
          ? t('reason.dismissStranded')
          : lastOut
            ? t('reason.dismissLastToSend')
            : tooFew
              ? t('reason.dismissTooFew', { n: SCOUT_TUNE.freeBelow })
              : t('reason.dismissPartyLast');
  const found = activeInheritanceOf(arena, id);
  return {
    id,
    level: path.level,
    cap: path.cap,
    atPersonalCap: memberAtPersonalCap(arena, id),
    marks,
    inheritance: found ? inheritanceActiveLineText(arena, found) : null,
    revive: downed
      ? {
          label: t('guild.revive', { n: WIPE_TUNE.reviveMaterials }),
          disabled: arena.materials < WIPE_TUNE.reviveMaterials,
          reason: reviveReason,
        }
      : null,
    dismiss: {
      label: t('guild.dismiss'),
      disabled: dismissDisabled,
      reason: dismissReason,
    },
    retire:
      memberAtPersonalCap(arena, id) && !retired
        ? {
            label: t('guild.retire'),
            disabled: diving || lastOut || tooFew,
            reason: diving
              ? t('reason.retireDiving')
              : lastOut
                ? t('reason.retireLastToSend')
                : tooFew
                  ? t('reason.retireTooFew', { n: SCOUT_TUNE.freeBelow })
                  : null,
          }
        : null,
    makeTeacher:
      teacherEligible(arena, id) && !arena.teachers.includes(id) && apprenticeOf(arena, id) === null
        ? { label: t('guild.makeTeacher') }
        : null,
  };
}
