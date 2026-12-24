// The build screen's editing: the rule column, the board and the enemy help that takes the column's place. A pick, a move or
// a changed rule redraws the two together and keeps the save.
import { el, t } from '@engine/core/index.ts';
import { ENEMIES } from '../../data/enemies.ts';
import type { ActionKind } from '../../data/gambits.ts';
import type { EnemyKind, Seat } from '../../data/types.ts';
import { deployedMembers, seatedMembers, setMemberSeat } from '../../logic/arena.ts';
import type { ReachMark } from '../../logic/reach.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { boardModel, enemySeat, memberFirstRule, reachActionFor } from '../build/model.ts';
import { describeEnemy } from '../describe.ts';
import { elementChip } from '../elementHints.ts';
import { moveDiveMemberTo } from '../screens/departure.ts';
import {
  hideRuleHelp as clearRuleHelp,
  refreshRuleMarks as paintRuleMarks,
  renderHits as paintHits,
  renderParty as paintParty,
  type RulesInput,
} from '../screens/rules.ts';
import { writePageSave } from '../save.ts';
import { buildBoard, currentGuildDive, fightSession } from './runtime.ts';
import {
  enemyHelp,
  guildArena,
  pageData,
  reachAction,
  screen,
  selectedMemberIndex,
  setDivePicks,
  setEnemyHelp,
  setReachAction,
  setReachMemberIndex,
  setReachWhen,
  setSelectedMemberIndex,
} from './state.ts';
import { isGuildMode, isArenaMode, isDungeonMode } from './mode.ts';
import {
  activeMember,
  activeParty,
  memberSlotCount,
  activeRules,
  activeFallback,
  conditionKinds,
  availableActions,
  elementChoices,
  clampSelection,
  memberName,
  activeMemberRow,
  ruleTextInput,
} from './party.ts';
import { resetBattle } from './playback.ts';
import { boardInput } from './boardInput.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export function changed(): void {
  if (isArenaMode() || isDungeonMode()) writeGuildProgress(guildArena());
  else writePageSave(pageData());
  resetBattle();
  refreshRuleMarks();
  renderReach();
}

export function selectMember(index: number): void {
  const count = activeParty().length;
  setSelectedMemberIndex(count === 0 ? 0 : Math.max(0, Math.min(count - 1, index)));
  setReachMemberIndex(selectedMemberIndex());
  // The arrow follows the picked member's first rule, the row the rule column highlights, not a fixed default.
  const first = memberFirstRule(activeRules(), selectedMemberIndex());
  setReachAction(first.action);
  setReachWhen(first.when);
  hideRuleHelp();
  renderParty();
  renderReach();
}

// An enemy token takes over the rules column: the name, attribute and count, then one line each for its traits, its own
// move and the attributes that beat it. A target a melee cannot reach while it flies says why.
export function showEnemyHelp(
  kind: EnemyKind,
  seat: number,
  count: number,
  name = t(`enemy.${kind}`),
  reach: ReachMark | null = null,
): void {
  setEnemyHelp({ seat, kind, count });
  hideRuleHelp();
  $('glParty').hidden = true;
  $('glMemberHead').hidden = true;
  const box = $('glEnemyHelp');
  box.replaceChildren();
  const head = document.createElement('div');
  head.className = 'enemy-help-head';
  const nameNode = document.createElement('span');
  nameNode.className = 'enemy-help-name';
  nameNode.textContent = name;
  head.append(nameNode);
  const def = ENEMIES[kind];
  if (def.element) {
    head.append(enemyHelpSeparator(), elementChip(def.element, 'enemy-help-element'));
  }
  head.append(enemyHelpSeparator());
  const amount = document.createElement('span');
  amount.className = 'enemy-help-count';
  amount.textContent = t('board.count', { n: count });
  head.append(amount);
  box.append(head);
  if (reach === 'air') {
    const reason = document.createElement('div');
    reason.className = 'enemy-help-line enemy-help-reason';
    reason.textContent = t('builder.reach.airReason');
    box.append(reason);
  }
  for (const line of describeEnemy(kind)) {
    const node = document.createElement('div');
    node.className = 'enemy-help-line';
    node.textContent = line;
    box.append(node);
  }
  box.hidden = false;
  renderBoard();
}

function enemyHelpSeparator(): HTMLElement {
  const node = document.createElement('span');
  node.className = 'enemy-help-sep';
  node.textContent = t('list.sep');
  return node;
}

function hideEnemyHelp(): void {
  setEnemyHelp(null);
  $('glParty').hidden = false;
  const box = $('glEnemyHelp');
  box.hidden = true;
  box.replaceChildren();
}

function setActiveFallback(index: number, action: ActionKind): void {
  const member = activeMember(index);
  if (member) guildArena().fallbacks[member.id] = action;
  else if (index < pageData().fallbacks.length) pageData().fallbacks[index] = action;
  changed();
}

export function renderReach(): void {
  if (isGuildMode() || screen() !== 'build') return;
  setReachAction(reachActionFor(reachAction()));
  renderBoard();
}

// The board reads the same state as the rule column: the seats, the opponents and what the picked action reaches.
export function renderBoard(): void {
  const board = buildBoard();
  if (!board || isGuildMode() || screen() !== 'build') return;
  const model = boardModel(boardInput());
  const help = enemyHelp();
  if (
    help &&
    !model.enemies.some(token => token.kind === help.kind && enemySeat(token.row, token.slot) === help.seat)
  ) {
    hideEnemyHelp();
    model.selectedEnemySeat = null;
  }
  board.render(model);
}

// Move the chosen member to a seat: an empty seat takes it, an occupied seat swaps the two. The selection follows the
// member to its new place.
export function moveFormationTo(seat: number): void {
  if (isDungeonMode()) {
    if (currentGuildDive()) return;
    const member = activeMember(selectedMemberIndex());
    if (!member) return;
    moveDiveMemberTo(member.id, seat as Seat, () => {
      renderParty();
      renderReach();
    });
    return;
  }
  if (!isArenaMode()) return;
  const member = activeMember(selectedMemberIndex());
  if (!member) return;
  if (!setMemberSeat(guildArena(), member.id, seat as Seat)) return;
  writeGuildProgress(guildArena());
  setDivePicks(seatedMembers(guildArena()).map(item => item.id));
  const at = deployedMembers(guildArena()).findIndex(item => item.id === member.id);
  if (at >= 0) {
    setSelectedMemberIndex(at);
    setReachMemberIndex(at);
  }
  renderParty();
  renderReach();
}

// The rule column and the board share the page's state; the screen reads it through this input.
function rulesInput(): RulesInput {
  return {
    party: activeParty(),
    selected: selectedMemberIndex(),
    memberAt: activeMember,
    rulesAt: index => activeRules()[index] ?? [],
    slotCount: memberSlotCount,
    conditionKindsAt: conditionKinds,
    elementsAt: elementChoices,
    actionsAt: availableActions,
    fallbackAt: activeFallback,
    memberRowOf: activeMemberRow,
    memberNameAt: memberName,
    text: ruleTextInput(),
    hits: fightSession().shownHits,
    repaint: renderParty,
    refresh: () => {
      renderParty();
      renderReach();
    },
    onChanged: changed,
    onFallback: setActiveFallback,
    onReach: renderReach,
  };
}

// The enemy help takes the rule column's place; drawing the rows always brings them back.
export function renderParty(): void {
  hideEnemyHelp();
  clampSelection();
  paintParty(rulesInput());
}

export function renderHits(): void {
  paintHits(rulesInput());
}

function refreshRuleMarks(): void {
  paintRuleMarks(rulesInput());
}

export function hideRuleHelp(): void {
  clearRuleHelp();
}
