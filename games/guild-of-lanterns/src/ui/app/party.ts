// The party on the page and what each member can use: its rules, slots, conditions, actions, seat and name. The arena's
// members, the dive's and the trial's fixed party all answer through the same functions.
import { t } from '@engine/core/index.ts';
import { PARTY } from '../../data/classes.ts';
import { ALLY_ELEMENTS } from '../../data/elements.ts';
import {
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
} from '../../data/gambits.ts';
import { memberElements, seatRow, type GuildMember } from '../../data/roster.ts';
import { GAMBIT_TUNE } from '../../data/tune.ts';
import type { Element, PartySlot, Row } from '../../data/types.ts';
import {
  arenaFresh,
  deployedMembers,
  deployedSlots,
  guildParts,
  memberActions,
  memberConditions,
  memberDef,
  memberRank,
  memberRow,
  memberSlotsFor,
  type ArenaParts,
} from '../../logic/arena.ts';
import type { BattleRun } from '../../logic/battle.ts';
import { memberNameText } from '../members.ts';
import { divePickSlots } from '../screens/departure.ts';
import { memberElementChoices } from '../screens/roster.ts';
import type { RuleTextInput } from '../build/ruleModel.ts';
import { ACTION_KINDS, CONDITION_KINDS, actionAllowed, makeCondition } from '../save.ts';
import { currentGuildDive } from './runtime.ts';
import {
  divePickSeats,
  divePicks,
  guildArena,
  pageData,
  reachMemberIndex,
  selectedMemberIndex,
  setReachMemberIndex,
  setSelectedMemberIndex,
} from './state.ts';
import { isArenaMode, isDungeonMode, currentOpponents } from './mode.ts';

export function activeParts(): ArenaParts {
  return guildParts(guildArena());
}

// The members of the guild's dive: the party before it starts, and the dive's own party while it runs. A dive takes
// its members off the arena's deployed list, so the builder and the fight read the dive's list instead.
function dungeonMembers(): GuildMember[] {
  const dive = currentGuildDive();
  if (dive) {
    return dive.members
      .map(member => memberDef(guildArena(), member.id))
      .filter((member): member is GuildMember => member !== undefined);
  }
  return divePicks()
    .map(id => memberDef(guildArena(), id))
    .filter((member): member is GuildMember => member !== undefined);
}

function dungeonSlots(): PartySlot[] {
  const dive = currentGuildDive();
  if (dive) {
    return dive.members.map(member => ({
      classKind: memberDef(guildArena(), member.id)!.classKind,
      row: seatRow(member.seat),
      seat: member.seat,
    }));
  }
  return divePickSlots();
}

export function activeMember(index: number): GuildMember | null {
  if (isArenaMode()) return deployedMembers(guildArena())[index] ?? null;
  if (isDungeonMode()) return dungeonMembers()[index] ?? null;
  return null;
}

export function activeParty(): readonly PartySlot[] {
  if (isArenaMode()) return deployedSlots(guildArena());
  if (isDungeonMode()) return dungeonSlots();
  return PARTY;
}

export function memberSlotCount(index: number): number {
  const member = activeMember(index);
  return member ? memberSlotsFor(activeParts(), member, memberRank(guildArena(), member.id)) : GAMBIT_TUNE.slots;
}

export function activeRules(): GambitRule[][] {
  if (isArenaMode()) return deployedMembers(guildArena()).map(member => guildArena().rules[member.id] ?? []);
  if (isDungeonMode()) return dungeonMembers().map(member => guildArena().rules[member.id] ?? []);
  return pageData().rules;
}

// The fixed last row's action: the guild keeps it by member id, the trial and its dive by party slot.
export function activeFallback(index: number): ActionKind {
  const member = activeMember(index);
  if (member) return guildArena().fallbacks[member.id] ?? 'attack';
  return pageData().fallbacks[index] ?? 'attack';
}

export function conditionKinds(memberIndex: number): readonly ConditionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberConditions(activeParts(), member, memberRank(guildArena(), member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  const actions = availableActions(memberIndex);
  return CONDITION_KINDS.filter(kind => actions.some(action => pairAllowed(kind, action)));
}

export function availableActions(memberIndex: number): readonly ActionKind[] {
  const member = activeMember(memberIndex);
  if (member) return memberActions(activeParts(), member, memberRank(guildArena(), member.id));
  const classKind = activeParty()[memberIndex]?.classKind;
  if (!classKind) return [];
  return ACTION_KINDS.filter(action => actionAllowed(classKind, action));
}

// The attributes a condition may name: a mage reads its own table, another class or the trial's fixed party every one.
export function elementChoices(memberIndex: number): readonly Element[] {
  const member = activeMember(memberIndex);
  if (!member || member.classKind !== 'mage') return ALLY_ELEMENTS;
  const elements = memberElements(member);
  return elements.length ? elements : ALLY_ELEMENTS;
}

// A condition bound to a member: an attribute the member cannot cast falls back to one it can.
export function memberConditionFor(
  member: GuildMember,
  kind: ConditionKind,
  previous: GambitCondition,
): GambitCondition {
  const condition = makeCondition(kind, previous);
  if (condition.kind !== 'enemyWeakTo') return condition;
  const choices = memberElementChoices(member);
  const allowed = choices.length ? choices : ALLY_ELEMENTS;
  return allowed.includes(condition.element) ? condition : { kind: 'enemyWeakTo', element: allowed[0] ?? 'fire' };
}

export function clampSelection(): void {
  const count = activeParty().length;
  if (count === 0) {
    setSelectedMemberIndex(0);
    return;
  }
  if (selectedMemberIndex() >= count) setSelectedMemberIndex(count - 1);
  if (reachMemberIndex() >= count) setReachMemberIndex(selectedMemberIndex());
}

export function memberName(index: number): string {
  const member = activeMember(index);
  if (member) return memberNameText(member);
  const slot = activeParty()[index];
  return slot ? t('builder.member', { className: t(`class.${slot.classKind}`), n: memberNumber(index) }) : '';
}

// The row a member stands in on the screen it is being built for. A dive member reads the dive's seat.
export function activeMemberRow(member: GuildMember): Row {
  if (!isDungeonMode()) return memberRow(guildArena(), member.id);
  const dive = currentGuildDive();
  const seat = dive?.members.find(entry => entry.id === member.id)?.seat ?? divePickSeats()[member.id];
  return seat === undefined ? member.row : seatRow(seat);
}

export function ruleTextInput(): RuleTextInput {
  return {
    opponents: currentOpponents(),
    conditionFresh: kind => isArenaMode() && arenaFresh(guildArena().fresh, 'condition', kind),
    actionFresh: action => isArenaMode() && arenaFresh(guildArena().fresh, 'action', action),
  };
}

function memberNumber(index: number): number {
  const party = activeParty();
  let number = 0;
  for (let i = 0; i <= index; i++) if (party[i]?.classKind === party[index]?.classKind) number++;
  return number;
}

export function unitLabel(unit: BattleRun['allies'][number], run: BattleRun): string {
  const index = Number(unit.id.split('-').pop());
  if (unit.classKind) {
    const member = activeMember(index);
    if (member) return memberNameText(member);
    return t('builder.member', { className: t(`class.${unit.classKind}`), n: memberNumber(index) });
  }
  if (unit.enemyKind) {
    let number = 0;
    for (let i = 0; i <= index; i++) if (run.enemies[i].enemyKind === unit.enemyKind) number++;
    return t('builder.member', { className: t(`enemy.${unit.enemyKind}`), n: number });
  }
  return unit.id;
}
