// The build screen's rule column: the rows that read as sentences, the condition and action chips with their
// pickers, the up and down buttons and the drag that reorder the rows, and the marks on rules that are never read or
// that held in the last battle. The choices are pure models; the draw functions below make the DOM from them.
import { closeRulePart, openRulePart } from '../parts/rulePart.ts';
import { el, t } from '@engine/core/index.ts';
import { sfx } from '@engine/audio/index.ts';
import { ENEMIES } from '../../data/enemies.ts';
import {
  COMMON_ACTIONS,
  pairAllowed,
  type ActionKind,
  type ConditionKind,
  type GambitCondition,
  type GambitRule,
} from '../../data/gambits.ts';
import { GAMBIT_TUNE } from '../../data/tune.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import { SFX_GAP } from '../../data/sfx.ts';
import type { Element, EnemySpawn, PartySlot, Row } from '../../data/types.ts';
import type { GuildMember } from '../../data/roster.ts';
import { equippedSlots, markArenaUsed, type ArenaSkillKind } from '../../logic/arena.ts';
import { elementMatchups, elementOfAction } from '../../logic/elements.ts';
import { deadRules, fallbackCondition, type DeadRuleReason } from '../../logic/gambit.ts';
import type { BattleTally } from '../../logic/tally.ts';
import { guildArena, pageData, pageMode, setReachAction, setReachMemberIndex, setReachWhen } from '../app/state.ts';
import { writeGuildProgress } from '../arenaSave.ts';
import { describeAction, describeCondition } from '../describe.ts';
import { elementColor } from '../elementHints.ts';
import { skillChips } from '../parts/chips.ts';
import { emblemImage } from '../parts/emblems.ts';
import { equipmentMarks } from '../parts/equipment.ts';
import { faceImage } from '../parts/faces.ts';
import { levelRow } from '../parts/levels.ts';
import { memberPortraitUrl } from '../members.ts';
import { makeCondition, writePageSave } from '../save.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The item pictures a member wears, in slot order.
function memberEquipmentMarks(memberId: string): HTMLElement | null {
  const arena = guildArena();
  const loadout = arena.equipment[memberId];
  return equipmentMarks(equippedSlots(arena, memberId).map(slot => ({ slot, itemId: loadout?.[slot] ?? null })));
}

// The words a rule uses: the opponents whose attributes put the strong and weak marks on an action, and whether a
// condition or action is new to the guild's rewards.
export interface RuleTextInput {
  opponents: readonly EnemySpawn[];
  conditionFresh(kind: ConditionKind): boolean;
  actionFresh(action: ActionKind): boolean;
}

// The state the rule column reads: the party as the build screen shows it, the selected member, and each member's
// rules, slots and choices.
export interface RulesInput {
  party: readonly PartySlot[];
  selected: number;
  memberAt(index: number): GuildMember | null;
  rulesAt(index: number): GambitRule[];
  slotCount(index: number): number;
  conditionKindsAt(index: number): readonly ConditionKind[];
  elementsAt(index: number): readonly Element[];
  actionsAt(index: number): readonly ActionKind[];
  fallbackAt(index: number): ActionKind;
  memberRowOf(member: GuildMember): Row;
  memberNameAt(index: number): string;
  text: RuleTextInput;
  hits: (BattleTally & { average: boolean }) | null;
  // Redraw the rule column after a change that kept the page's state as it was.
  repaint(): void;
  // Redraw the rule column and the board's reach after a row moved.
  refresh(): void;
  // Save the change and start the next battle from it.
  onChanged(): void;
  onFallback(index: number, action: ActionKind): void;
  onReach(): void;
}

// One row of a member's rules: what it says, why it is never read, and which way it may move.
export interface RuleRowModel {
  slotIndex: number;
  rule: GambitRule;
  sentence: string;
  dead: DeadRuleReason | null;
  fallthrough: boolean;
  upDisabled: boolean;
  downDisabled: boolean;
}

export interface RuleRowsInput {
  rules: readonly GambitRule[];
  classKind: PartySlot['classKind'];
  slotCount: number;
  text: RuleTextInput;
}

// A group of actions in the action picker: the member's own skills first, then the actions every class carries.
export interface ActionGroupModel {
  key: 'builder.skillGroup' | 'builder.commonGroup';
  kinds: readonly ActionKind[];
}

// The member's rules as rows, top to bottom. A row under one that always holds and always runs is never read, and so
// is a row that repeats the condition and action above it.
export function ruleRowsModel(input: RuleRowsInput): RuleRowModel[] {
  const dead = deadRules(input.rules, input.classKind);
  const rows: RuleRowModel[] = [];
  for (let slotIndex = 0; slotIndex < input.slotCount; slotIndex++) {
    const rule = input.rules[slotIndex];
    if (!rule) continue;
    rows.push({
      slotIndex,
      rule,
      sentence: ruleSentence(rule.when, rule.then, input.text),
      dead: dead[slotIndex] ?? null,
      fallthrough: slotIndex > 0,
      upDisabled: slotIndex === 0,
      downDisabled: slotIndex >= input.slotCount - 1,
    });
  }
  return rows;
}

// The actions the picker offers, split into the member's own skills and the common actions, each in table order.
export function actionGroups(actions: readonly ActionKind[]): ActionGroupModel[] {
  const groups: ActionGroupModel[] = [
    {
      key: 'builder.skillGroup',
      kinds: actions.filter(action => !COMMON_ACTIONS.includes(action)),
    },
    {
      key: 'builder.commonGroup',
      kinds: actions.filter(action => COMMON_ACTIONS.includes(action)),
    },
  ];
  return groups.filter(group => group.kinds.length > 0);
}

// The number steps a valued condition offers, keeping the value a saved rule carries even when the table lacks it.
export function conditionSteps(steps: readonly number[], current: number | null): number[] {
  const values = [...steps];
  if (current !== null && !values.includes(current)) values.push(current);
  return values.sort((a, b) => a - b);
}

// A condition's key in the dropdown: the kind alone, or the kind with the number it carries folded in.
export function conditionKey(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyCountAtLeast':
      return `${condition.kind}:${condition.count}`;
    case 'enemyWeakTo':
      return `${condition.kind}:${condition.element}`;
    case 'allyHpBelow':
    case 'selfHpBelow':
      return `${condition.kind}:${condition.pct}`;
    default:
      return condition.kind;
  }
}

// The dropdown's choices: a condition that carries a number appears once per number, so one pick sets both. The
// kinds and elements come from the member the rows belong to.
export function conditionChoices(
  current: GambitCondition,
  kinds: readonly ConditionKind[],
  elements: readonly Element[],
): GambitCondition[] {
  const choices: GambitCondition[] = [];
  for (const kind of kinds) {
    switch (kind) {
      case 'enemyCountAtLeast':
        for (const count of conditionSteps(GAMBIT_TUNE.enemyCounts, current.kind === kind ? current.count : null))
          choices.push({ kind, count });
        break;
      case 'enemyWeakTo':
        for (const element of elements) choices.push({ kind, element });
        break;
      case 'allyHpBelow':
      case 'selfHpBelow':
        for (const pct of conditionSteps(VIEW_TUNE.hpPctSteps, current.kind === kind ? current.pct : null))
          choices.push({ kind, pct });
        break;
      default:
        choices.push(makeCondition(kind, current));
    }
  }
  return choices;
}

// The dropdown of conditions: each choice carries its own short explanation as the option title.
function fillConditionOptions(
  select: HTMLSelectElement,
  current: GambitCondition,
  input: RulesInput,
  memberIndex: number,
): void {
  const choices = conditionChoices(current, input.conditionKindsAt(memberIndex), input.elementsAt(memberIndex));
  for (const condition of choices) {
    const item = option(conditionKey(condition), conditionLabel(condition, input.text.conditionFresh(condition.kind)));
    item.title = describeCondition(condition);
    select.append(item);
  }
  select.value = conditionKey(current);
}

// The words of a condition, with the value it carries folded in: "an ally at or below 25% HP", not a bare "n".
export function conditionName(condition: GambitCondition): string {
  switch (condition.kind) {
    case 'enemyCountAtLeast':
      return t('condition.enemyCountValue', { n: condition.count });
    case 'enemyWeakTo':
      return t('condition.enemyWeakToValue', { element: t(`element.${condition.element}`) });
    case 'allyHpBelow':
      return t('condition.allyHpBelowValue', { pct: condition.pct });
    case 'selfHpBelow':
      return t('condition.selfHpBelowValue', { pct: condition.pct });
    default:
      return t(`condition.${condition.kind}`);
  }
}

function conditionLabel(condition: GambitCondition, fresh: boolean): string {
  const name = conditionName(condition);
  return fresh ? `${name} ${t('builder.new')}` : name;
}

// A rule's first-line words, shared by the builder row and the roster's summary so both say the same thing.
export function ruleSentence(when: GambitCondition, then: ActionKind, text: RuleTextInput): string {
  return `${conditionLabel(when, text.conditionFresh(when.kind))} ${t('builder.ruleArrow')} ${actionLabel(then, text)}`;
}

// The line under a row: the chosen pair read as "<whom> に <what>", then the two short explanations.
function updateRuleDesc(
  node: HTMLElement,
  rule: { when: GambitCondition; then: ActionKind },
  text: RuleTextInput,
): void {
  node.textContent = t('builder.descLine', {
    when: conditionLabel(rule.when, text.conditionFresh(rule.when.kind)),
    then: actionLabel(rule.then, text),
    whenDesc: describeCondition(rule.when),
    thenDesc: describeAction(rule.then, text.opponents.length || undefined),
  });
}

// A won skill stops being new once the player puts it in a rule. The column redraws the options after that.
export function markPartUsed(kind: ArenaSkillKind, value: string): boolean {
  return pageMode() === 'league' && markArenaUsed(guildArena().fresh, kind, value);
}

type EffectMark = 'strong' | 'weak';

// Whether the attribute finds a weak opponent (◎), only opponents that shrug it off (△), or neither.
function actionEffect(element: Element | null, opponents: readonly EnemySpawn[]): EffectMark | null {
  if (!element) return null;
  let strong = false;
  let weak = false;
  let neutral = false;
  for (const spawn of opponents) {
    const defender = ENEMIES[spawn.kind].element;
    if (!defender) {
      neutral = true;
      continue;
    }
    const match = elementMatchups(defender);
    if (match.strong.includes(element)) strong = true;
    else if (match.weak.includes(element)) weak = true;
    else neutral = true;
  }
  if (strong) return 'strong';
  if (weak && !neutral) return 'weak';
  return null;
}

function effectSymbol(mark: EffectMark | null): string {
  return mark === 'strong' ? '◎' : mark === 'weak' ? '△' : '';
}

export function actionLabel(action: ActionKind, text: RuleTextInput): string {
  const mark = effectSymbol(actionEffect(elementOfAction(action), text.opponents));
  const name = t(`action.${action}`);
  const label = mark ? `${name} ${mark}` : name;
  return text.actionFresh(action) ? `${label} ${t('builder.new')}` : label;
}

function setEffectMark(node: HTMLElement, action: ActionKind, text: RuleTextInput): void {
  const mark = actionEffect(elementOfAction(action), text.opponents);
  node.className = `rule-effect${mark ? ` ${mark}` : ''}`;
  node.textContent = effectSymbol(mark);
  node.hidden = mark === null;
}

function markActionElement(select: HTMLSelectElement, action: ActionKind): void {
  const element = elementOfAction(action);
  if (element) {
    select.dataset.element = element;
    select.style.color = elementColor(element);
  } else {
    delete select.dataset.element;
    select.style.removeProperty('color');
  }
}

// The selected member's portrait, name and line, then the words the rule rows follow.
function renderMemberHeader(input: RulesInput): void {
  const box = $('glMemberHead');
  box.replaceChildren();
  const index = input.selected;
  const slot = input.party[index];
  if (!slot) {
    box.hidden = true;
    return;
  }
  const member = input.memberAt(index);
  const portrait = faceImage({
    className: 'build-portrait',
    src: memberPortraitUrl(member) ?? emblemImage(slot.classKind),
    hidden: true,
  });
  const body = document.createElement('div');
  body.className = 'build-member-body';
  const name = document.createElement('div');
  name.className = 'build-member-name';
  name.textContent = input.memberNameAt(index);
  const meta = document.createElement('div');
  meta.className = 'build-member-meta';
  const metaParts = member
    ? [
        t(`class.${member.classKind}`),
        t(`row.${input.memberRowOf(member)}`),
        t(`temperament.${member.temperament}`),
        t('builder.ruleSlots', { n: input.slotCount(index) }),
      ]
    : [t(`class.${slot.classKind}`), t(`row.${slot.row}`), t('builder.ruleSlots', { n: input.slotCount(index) })];
  meta.textContent = metaParts.join(t('builder.memberMetaSep'));
  const heading = document.createElement('div');
  heading.className = 'build-member-heading';
  // The order hint stays on hover instead of taking a line of the column on every member.
  heading.title = t('builder.ruleOrder');
  heading.textContent = t('builder.memberRules', { name: input.memberNameAt(index) });
  const skills = skillChips(input.actionsAt(index), 'build-member-skills', input.text.opponents.length);
  body.append(name);
  const equipment = member ? memberEquipmentMarks(member.id) : null;
  if (equipment) body.append(equipment);
  if (skills) body.append(skills);
  body.append(meta);
  if (member) body.append(levelRow(guildArena(), member.id, 'build-member-level'));
  body.append(heading);
  box.append(portrait, body);
  box.hidden = false;
}

function renderMember(input: RulesInput, slot: PartySlot, memberIndex: number): HTMLElement {
  const section = document.createElement('section');
  section.className = 'member gl-panel';
  section.dataset.member = String(memberIndex);
  section.style.setProperty('--gl-rule-lift', `${VIEW_TUNE.ruleDragLift}px`);
  section.style.setProperty('--gl-rule-drop-line', `${VIEW_TUNE.ruleDropLine}px`);
  section.style.setProperty('--gl-rule-drop-color', VIEW_TUNE.ruleDropColor);
  section.style.setProperty('--gl-rule-drag-shadow', VIEW_TUNE.ruleDragShadow);
  const rows = ruleRowsModel({
    rules: input.rulesAt(memberIndex),
    classKind: slot.classKind,
    slotCount: input.slotCount(memberIndex),
    text: input.text,
  });
  section.classList.toggle('many-rules', rows.length >= 5);
  for (const row of rows) section.append(renderRuleRow(input, memberIndex, row));
  section.append(renderFallbackRow(input, memberIndex));
  return section;
}

// The fixed last row: "otherwise -> <action>". It uses no rule slot, cannot be moved or removed, and its action is one
// of the common four. The row points the reach arrow by the condition its action implies.
function renderFallbackRow(input: RulesInput, memberIndex: number): HTMLElement {
  let action = input.fallbackAt(memberIndex);
  const row = document.createElement('div');
  row.className = 'fallback-rule';
  row.dataset.member = String(memberIndex);
  row.dataset.fallback = action;
  row.dataset.ruleSentence = fallbackSentence(action, input.text);

  const sentence = document.createElement('div');
  sentence.className = 'rule-sentence';

  const when = document.createElement('span');
  when.className = 'rule-part';
  const whenWord = document.createElement('span');
  whenWord.className = 'rule-word gl-chip fallback-tag';
  whenWord.textContent = t('builder.ruleOther');
  when.append(whenWord);

  const arrow = document.createElement('span');
  arrow.className = 'rule-arrow';
  arrow.textContent = t('builder.ruleArrow');

  const thenPart = document.createElement('span');
  thenPart.className = 'rule-part fallback-then-part';
  const thenWord = document.createElement('button');
  thenWord.type = 'button';
  thenWord.className = 'rule-word gl-chip rule-word-then';
  thenWord.dataset.role = 'fallback-word';
  thenWord.dataset.member = String(memberIndex);
  thenWord.textContent = actionLabel(action, input.text);
  const picker = document.createElement('select');
  picker.className = 'fallback-then';
  picker.dataset.member = String(memberIndex);
  picker.dataset.role = 'fallback';
  for (const kind of COMMON_ACTIONS) {
    const item = option(kind, actionLabel(kind, input.text));
    item.title = describeAction(kind, input.text.opponents.length || undefined);
    picker.append(item);
  }
  picker.value = action;
  markActionElement(picker, action);
  thenPart.append(thenWord, picker);

  thenWord.addEventListener('click', () => openRulePart(thenPart, thenWord, picker));
  thenPart.addEventListener('focusout', event => {
    if (!thenPart.contains(event.relatedTarget as Node | null)) closeRulePart(thenPart, thenWord);
  });

  picker.addEventListener('change', () => {
    const next = picker.value as ActionKind;
    action = next;
    markActionElement(picker, next);
    thenWord.textContent = actionLabel(next, input.text);
    row.dataset.fallback = next;
    row.dataset.ruleSentence = fallbackSentence(next, input.text);
    closeRulePart(thenPart, thenWord);
    input.onFallback(memberIndex, next);
    setReachMemberIndex(memberIndex);
    setReachAction(next);
    setReachWhen(fallbackCondition(next));
    input.onReach();
  });

  sentence.append(when, arrow, thenPart);
  row.append(sentence);
  const focusRow = (): void => {
    hideRuleHelp();
    setReachMemberIndex(memberIndex);
    setReachAction(action);
    setReachWhen(fallbackCondition(action));
    input.onReach();
  };
  row.addEventListener('focusin', focusRow);
  row.addEventListener('click', focusRow);
  return row;
}

// The row's sentence, shared by its dataset and the fight card's chip title.
export function fallbackSentence(action: ActionKind, text: RuleTextInput): string {
  return `${t('builder.ruleOther')} ${t('builder.ruleArrow')} ${actionLabel(action, text)}`;
}

// The rule column: the selected member's card, and every member's card built but only the selected one shown.
export function renderParty(input: RulesInput): void {
  view = input;
  const box = $('glParty');
  box.replaceChildren();
  renderMemberHeader(input);
  input.party.forEach((slot, index) => {
    const section = renderMember(input, slot, index);
    section.hidden = index !== input.selected;
    box.append(section);
  });
  renderFaces(input);
}

// The party's faces under the board: one press for each member who goes out. The press picks that member and opens
// their plan sheet; the chosen face keeps the thin amber line.
function renderFaces(input: RulesInput): void {
  const box = $('glBuildFaces');
  box.replaceChildren();
  input.party.forEach((slot, index) => {
    const member = input.memberAt(index);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'build-face';
    button.dataset.memberIndex = String(index);
    button.setAttribute('aria-pressed', String(index === input.selected));
    if (index === input.selected) button.classList.add('selected');
    const face = faceImage({
      className: 'build-face-img',
      src: memberPortraitUrl(member) ?? emblemImage(slot.classKind),
      hidden: true,
    });
    const name = document.createElement('span');
    name.className = 'build-face-name';
    name.textContent = input.memberNameAt(index);
    button.append(face, name);
    const equipment = member ? memberEquipmentMarks(member.id) : null;
    if (equipment) button.append(equipment);
    box.append(button);
  });
}

// A row moves by swapping its place in the member's rule list. The save keeps the new order, and the counts follow
// the rows they belong to instead of staying on the old line numbers.
function moveRuleOrder(input: RulesInput, memberIndex: number, from: number, to: number): void {
  const rules = input.rulesAt(memberIndex);
  if (from === to || from < 0 || to < 0 || from >= rules.length || to >= rules.length) return;
  const [moved] = rules.splice(from, 1);
  if (!moved) return;
  rules.splice(to, 0, moved);
  if (input.hits) {
    const moveRow = (row: number[] | undefined): void => {
      if (!row) return;
      const [value] = row.splice(from, 1);
      row.splice(to, 0, value ?? 0);
    };
    moveRow(input.hits.hits[memberIndex]);
    moveRow(input.hits.misses[memberIndex]);
  }
  if (pageMode() === 'league' || pageMode() === 'dungeon') writeGuildProgress(guildArena());
  else writePageSave(pageData());
  sfx('gl.rowMove', SFX_GAP['gl.rowMove']);
  input.refresh();
  if (helpMember === memberIndex) showRuleHelp(view ?? input, memberIndex, helpSlot);
}

// The grip starts a pointer drag. The row itself stays in place while a thin line shows where it will land; the line
// sits in the gap before the row under the pointer, or after the last row. Pointer capture keeps the moves coming
// even when the pointer leaves the grip.
function startRuleDrag(
  event: PointerEvent,
  input: RulesInput,
  memberIndex: number,
  row: HTMLElement,
  grip: HTMLElement,
): void {
  if (event.button !== 0) return;
  const section = row.parentElement;
  if (!section) return;
  event.preventDefault();
  event.stopPropagation();
  const rows = [...section.querySelectorAll<HTMLElement>('.rule')];
  const from = rows.indexOf(row);
  if (from < 0) return;
  const line = document.createElement('span');
  line.className = 'rule-drop-line';
  line.hidden = true;
  section.append(line);
  row.classList.add('dragging');
  let insert = from;
  const startY = event.clientY;
  const at = (clientY: number): number => {
    for (let index = 0; index < rows.length; index++) {
      const before = rows[index];
      if (!before) return index;
      const rect = before.getBoundingClientRect();
      if (clientY < rect.top + rect.height / 2) return index;
    }
    return rows.length;
  };
  const place = (index: number): void => {
    const before = rows[index];
    const previous = rows[index - 1];
    if (before) line.style.top = `${before.offsetTop}px`;
    else if (previous) line.style.top = `${previous.offsetTop + previous.offsetHeight}px`;
  };
  const onMove = (move: PointerEvent): void => {
    if (Math.abs(move.clientY - startY) < VIEW_TUNE.ruleDragThreshold) return;
    insert = at(move.clientY);
    place(insert);
    line.hidden = false;
  };
  const cleanup = (): void => {
    grip.removeEventListener('pointermove', onMove);
    grip.removeEventListener('pointerup', onUp);
    grip.removeEventListener('pointercancel', onCancel);
    line.remove();
    row.classList.remove('dragging');
    if (grip.hasPointerCapture(event.pointerId)) grip.releasePointerCapture(event.pointerId);
  };
  const onUp = (): void => {
    const target = insert > from ? insert - 1 : insert;
    cleanup();
    const last = rows.length - 1;
    const to = Math.max(0, Math.min(last, target));
    if (to !== from) moveRuleOrder(input, memberIndex, from, to);
  };
  const onCancel = (): void => {
    cleanup();
  };
  try {
    grip.setPointerCapture(event.pointerId);
  } catch {
    // A synthetic pointer in a test has no capture to take; the events still reach the grip.
  }
  grip.addEventListener('pointermove', onMove);
  grip.addEventListener('pointerup', onUp);
  grip.addEventListener('pointercancel', onCancel);
}

function renderRuleRow(input: RulesInput, memberIndex: number, model: RuleRowModel): HTMLElement {
  const { slotIndex, rule } = model;
  const row = document.createElement('div');
  row.className = 'rule';
  row.dataset.member = String(memberIndex);
  row.dataset.slot = String(slotIndex);
  row.dataset.ruleSentence = model.sentence;

  const number = document.createElement('span');
  number.className = 'rule-num';
  number.textContent = String(slotIndex + 1);

  // The left edge: a grip for dragging, and two small buttons for a keyboard or a tap. The first row has no "up"
  // and the last row has no "down".
  const grip = document.createElement('span');
  grip.className = 'rule-grip';
  grip.dataset.role = 'grip';
  grip.textContent = '⋮⋮';
  grip.title = t('builder.ruleGrip');
  grip.setAttribute('aria-hidden', 'true');
  grip.addEventListener('pointerdown', event => startRuleDrag(event, input, memberIndex, row, grip));
  grip.addEventListener('click', event => event.stopPropagation());

  const moveUp = document.createElement('button');
  moveUp.type = 'button';
  moveUp.className = 'rule-move';
  moveUp.dataset.role = 'move-up';
  moveUp.dataset.member = String(memberIndex);
  moveUp.dataset.slot = String(slotIndex);
  moveUp.textContent = '↑';
  moveUp.title = t('builder.moveUp');
  moveUp.setAttribute('aria-label', t('builder.moveUp'));
  moveUp.disabled = model.upDisabled;
  moveUp.addEventListener('click', event => {
    event.stopPropagation();
    moveRuleOrder(input, memberIndex, slotIndex, slotIndex - 1);
  });

  const moveDown = document.createElement('button');
  moveDown.type = 'button';
  moveDown.className = 'rule-move';
  moveDown.dataset.role = 'move-down';
  moveDown.dataset.member = String(memberIndex);
  moveDown.dataset.slot = String(slotIndex);
  moveDown.textContent = '↓';
  moveDown.title = t('builder.moveDown');
  moveDown.setAttribute('aria-label', t('builder.moveDown'));
  moveDown.disabled = model.downDisabled;
  moveDown.addEventListener('click', event => {
    event.stopPropagation();
    moveRuleOrder(input, memberIndex, slotIndex, slotIndex + 1);
  });

  const gripBox = document.createElement('div');
  gripBox.className = 'rule-grip-box';
  gripBox.append(grip, moveUp, moveDown);

  // The row reads as a sentence. Each part is a chip; pressing the chip shows its picker in place.
  const sentence = document.createElement('div');
  sentence.className = 'rule-sentence';

  const when = document.createElement('select');
  when.className = 'rule-when';
  when.dataset.member = String(memberIndex);
  when.dataset.slot = String(slotIndex);
  when.dataset.role = 'when';
  fillConditionOptions(when, rule.when, input, memberIndex);

  const whenPart = document.createElement('span');
  whenPart.className = 'rule-part rule-when-part';
  const whenWord = document.createElement('button');
  whenWord.type = 'button';
  whenWord.className = 'rule-word gl-chip rule-word-when';
  whenWord.dataset.role = 'when-word';
  whenWord.dataset.member = String(memberIndex);
  whenWord.dataset.slot = String(slotIndex);
  whenWord.textContent = conditionLabel(rule.when, input.text.conditionFresh(rule.when.kind));
  whenPart.append(whenWord, when);
  whenWord.addEventListener('click', () => openRulePart(whenPart, whenWord, when));
  whenPart.addEventListener('focusout', event => {
    if (!whenPart.contains(event.relatedTarget as Node | null)) closeRulePart(whenPart, whenWord);
  });

  when.addEventListener('change', () => {
    const choices = conditionChoices(rule.when, input.conditionKindsAt(memberIndex), input.elementsAt(memberIndex));
    const choice = choices.find(condition => conditionKey(condition) === when.value);
    if (!choice) return;
    rule.when = choice;
    // A condition picks a kind of character; an action that does not fit it is replaced by the first that does.
    const allowed = actionsFor(input, memberIndex, rule.when);
    const before = rule.then;
    if (!allowed.includes(rule.then) && allowed.length) rule.then = allowed[0];
    clearAutoNote();
    if (rule.then !== before) showAutoNote(memberIndex, slotIndex, rule.then);
    row.dataset.ruleSentence = ruleSentence(rule.when, rule.then, input.text);
    markPartUsed('condition', rule.when.kind);
    setReachMemberIndex(memberIndex);
    setReachWhen(rule.when);
    setReachAction(rule.then);
    input.onChanged();
    input.repaint();
  });

  const action = document.createElement('select');
  action.className = 'rule-then';
  action.dataset.member = String(memberIndex);
  action.dataset.slot = String(slotIndex);
  action.dataset.role = 'then';
  const actionOptions = actionsFor(input, memberIndex, rule.when);
  if (!actionOptions.includes(rule.then) && actionOptions.length) rule.then = actionOptions[0];
  for (const group of actionGroups(actionOptions)) {
    const optgroup = document.createElement('optgroup');
    optgroup.label = t(group.key);
    for (const kind of group.kinds) {
      const item = option(kind, actionLabel(kind, input.text));
      item.title = describeAction(kind, input.text.opponents.length || undefined);
      optgroup.append(item);
    }
    action.append(optgroup);
  }
  action.value = rule.then;
  markActionElement(action, rule.then);
  const effect = document.createElement('span');
  setEffectMark(effect, rule.then, input.text);

  const thenPart = document.createElement('span');
  thenPart.className = 'rule-part rule-then-part';
  const thenWord = document.createElement('button');
  thenWord.type = 'button';
  thenWord.className = 'rule-word gl-chip rule-word-then';
  thenWord.dataset.role = 'then-word';
  thenWord.dataset.member = String(memberIndex);
  thenWord.dataset.slot = String(slotIndex);
  thenWord.textContent = actionLabel(rule.then, input.text);
  thenPart.append(thenWord, action);
  thenWord.addEventListener('click', () => openRulePart(thenPart, thenWord, action));
  thenPart.addEventListener('focusout', event => {
    if (!thenPart.contains(event.relatedTarget as Node | null)) closeRulePart(thenPart, thenWord);
  });

  action.addEventListener('change', () => {
    rule.then = action.value as ActionKind;
    setReachMemberIndex(memberIndex);
    setReachAction(rule.then);
    setReachWhen(rule.when);
    markActionElement(action, rule.then);
    setEffectMark(effect, rule.then, input.text);
    thenWord.textContent = actionLabel(rule.then, input.text);
    row.dataset.ruleSentence = ruleSentence(rule.when, rule.then, input.text);
    closeRulePart(thenPart, thenWord);
    const used = markPartUsed('action', rule.then);
    input.onChanged();
    if (used) input.repaint();
  });

  const arrow = document.createElement('span');
  arrow.className = 'rule-arrow';
  arrow.textContent = t('builder.ruleArrow');
  sentence.append(whenPart, arrow, thenPart, effect);

  const deadMark = document.createElement('button');
  deadMark.type = 'button';
  deadMark.className = 'rule-dead-mark';
  deadMark.dataset.role = 'dead-mark';
  deadMark.textContent = t('builder.deadMark');
  deadMark.hidden = true;
  deadMark.addEventListener('click', event => {
    event.stopPropagation();
    const open = row.classList.toggle('dead-open');
    const reason = row.querySelector<HTMLElement>('.rule-dead-reason');
    if (reason) reason.hidden = !open;
  });

  const hits = document.createElement('span');
  hits.className = 'rule-hits';
  hits.dataset.role = 'hits';
  hits.dataset.member = String(memberIndex);
  hits.dataset.slot = String(slotIndex);

  const misses = document.createElement('span');
  misses.className = 'rule-miss';
  misses.dataset.member = String(memberIndex);
  misses.dataset.slot = String(slotIndex);
  misses.hidden = true;

  const counts = document.createElement('span');
  counts.className = 'rule-counts';
  counts.append(hits, misses);

  const deadReason = document.createElement('span');
  deadReason.className = 'rule-dead-reason';
  deadReason.dataset.role = 'dead-reason';
  deadReason.hidden = true;

  const deadBadge = document.createElement('span');
  deadBadge.className = 'rule-dead-badge';
  deadBadge.append(deadMark, deadReason);

  if (model.fallthrough) {
    const fallthrough = document.createElement('span');
    fallthrough.className = 'rule-fallthrough';
    fallthrough.textContent = '↓';
    fallthrough.title = t('builder.fallthrough');
    row.append(fallthrough);
  }
  row.append(gripBox, number, sentence, counts, deadBadge);
  if (autoNote && autoNote.member === memberIndex && autoNote.slot === slotIndex) {
    const note = document.createElement('span');
    note.className = 'rule-auto-note';
    note.dataset.role = 'auto-note';
    note.dataset.member = String(memberIndex);
    note.dataset.slot = String(slotIndex);
    note.setAttribute('role', 'status');
    note.textContent = t('builder.autoActionNote', { action: t(`action.${autoNote.action}`) });
    row.append(note);
  }
  applyDeadMark(row, model.dead);
  applyHitMark(hits, input.hits, memberIndex, slotIndex);
  applyMissMark(misses, input.hits, memberIndex, slotIndex);
  const focusRow = (): void => {
    setReachMemberIndex(memberIndex);
    setReachAction(rule.then);
    setReachWhen(rule.when);
    showRuleHelp(input, memberIndex, slotIndex);
    input.onReach();
  };
  row.addEventListener('focusin', focusRow);
  row.addEventListener('click', focusRow);
  return row;
}

// A rule that can never be read turns blue-grey with a struck-through sentence and a mark. Pressing the mark shows the
// reason in place; the line above that stops it, or the line it repeats.
function applyDeadMark(row: HTMLElement, reason: DeadRuleReason | null): void {
  row.classList.toggle('dead', reason !== null);
  row.style.setProperty('--rule-dead-color', VIEW_TUNE.deadRuleColor);
  for (const word of row.querySelectorAll<HTMLElement>('.rule-word')) {
    word.classList.toggle('gl-chip-zero', reason !== null);
  }
  const mark = row.querySelector<HTMLElement>('.rule-dead-mark');
  const note = row.querySelector<HTMLElement>('.rule-dead-reason');
  if (mark) mark.hidden = reason === null;
  if (!reason) {
    row.classList.remove('dead-open');
    if (note) {
      note.hidden = true;
      note.textContent = '';
    }
    return;
  }
  if (!note) return;
  note.textContent = t(reason.kind === 'blockedByAlways' ? 'builder.deadBlocked' : 'builder.deadSame', {
    n: reason.line,
  });
  note.hidden = !row.classList.contains('dead-open');
}

// The count beside a row: the number of times it held in the last battle, or the average over a batch.
function applyHitMark(node: HTMLElement, hits: RulesInput['hits'], memberIndex: number, slotIndex: number): void {
  const value = hits?.hits[memberIndex]?.[slotIndex] ?? null;
  node.classList.remove('zero');
  node.style.color = '';
  if (value === null || !hits) {
    node.textContent = '';
    return;
  }
  node.textContent = t(hits.average ? 'builder.hitsAvg' : 'builder.rowHits', {
    n: hits.average ? value.toFixed(1) : String(value),
  });
  if (value === 0) {
    node.classList.add('zero');
    node.style.color = VIEW_TUNE.zeroHitColor;
  }
}

// A held rule that found no target: shown beside the hit count, in its own line.
function applyMissMark(node: HTMLElement, hits: RulesInput['hits'], memberIndex: number, slotIndex: number): void {
  const value = hits?.misses[memberIndex]?.[slotIndex] ?? null;
  node.hidden = value === null || value === 0;
  if (value === null || value === 0) {
    node.textContent = '';
    return;
  }
  node.style.color = VIEW_TUNE.missColor;
  node.textContent = t('builder.misses', { n: hits?.average ? value.toFixed(1) : String(value) });
}

// Re-read the rows after a rule or a setting changes: which can never be read, and the counts to clear.
export function refreshRuleMarks(input: RulesInput): void {
  const area = $('glParty');
  for (let memberIndex = 0; memberIndex < input.party.length; memberIndex++) {
    const classKind = input.party[memberIndex]?.classKind;
    if (!classKind) continue;
    const dead = deadRules(input.rulesAt(memberIndex), classKind);
    for (const row of area.querySelectorAll<HTMLElement>(`.rule[data-member="${memberIndex}"]`)) {
      const slotIndex = Number(row.dataset.slot);
      applyDeadMark(row, dead[slotIndex] ?? null);
    }
  }
  refreshRuleHelp(input);
  renderHits(input);
}

// The one explanation line under the rules column: it names the row the player is on and what the pair does.
let helpMember = -1;
let helpSlot = -1;
// The input of the last paint, so a moved row can put its help line back after the column redraws.
let view: RulesInput | null = null;

// The short line under a row whose action changed with its condition, and the timer that takes it away.
let autoNote: { member: number; slot: number; action: ActionKind } | null = null;
let autoNoteTimer: ReturnType<typeof setTimeout> | null = null;

function clearAutoNote(): void {
  if (autoNoteTimer !== null) {
    clearTimeout(autoNoteTimer);
    autoNoteTimer = null;
  }
  autoNote = null;
  for (const node of $('glParty').querySelectorAll<HTMLElement>('.rule-auto-note')) node.remove();
}

function showAutoNote(member: number, slot: number, action: ActionKind): void {
  autoNote = { member, slot, action };
  autoNoteTimer = setTimeout(() => {
    autoNoteTimer = null;
    clearAutoNote();
  }, VIEW_TUNE.ruleAutoNoteSec * 1000);
}

function showRuleHelp(input: RulesInput, memberIndex: number, slotIndex: number): void {
  const rule = input.rulesAt(memberIndex)?.[slotIndex];
  const help = $('glRuleHelp');
  if (!rule) {
    help.hidden = true;
    return;
  }
  helpMember = memberIndex;
  helpSlot = slotIndex;
  updateRuleDesc(help, rule, input.text);
  help.hidden = false;
}

function refreshRuleHelp(input: RulesInput): void {
  if (helpMember < 0) return;
  const rule = input.rulesAt(helpMember)?.[helpSlot];
  if (rule) updateRuleDesc($('glRuleHelp'), rule, input.text);
}

export function hideRuleHelp(): void {
  helpMember = -1;
  helpSlot = -1;
  const help = $('glRuleHelp');
  help.hidden = true;
  help.textContent = '';
}

export function renderHits(input: RulesInput): void {
  for (const node of $('glParty').querySelectorAll<HTMLElement>('.rule-hits')) {
    applyHitMark(node, input.hits, Number(node.dataset.member), Number(node.dataset.slot));
  }
  for (const node of $('glParty').querySelectorAll<HTMLElement>('.rule-miss')) {
    applyMissMark(node, input.hits, Number(node.dataset.member), Number(node.dataset.slot));
  }
}

// The actions the member can put in a rule with the chosen condition, in table order.
function actionsFor(input: RulesInput, memberIndex: number, condition: GambitCondition): readonly ActionKind[] {
  return input.actionsAt(memberIndex).filter(action => pairAllowed(condition.kind, action));
}

function option(value: string, text: string): HTMLOptionElement {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = text;
  return item;
}
