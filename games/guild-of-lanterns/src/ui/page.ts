// The page: build a gambit for each party member, then watch one battle at a fixed step or run a hundred. It reads
// the battle's state and never changes the battle's rules or values.
import { el, pct, t } from '@engine/core/index.ts';
import { PARTY } from '../data/classes.ts';
import { ENCOUNTERS, ENCOUNTER_IDS } from '../data/encounters.ts';
import { ENEMIES } from '../data/enemies.ts';
import { LOGIC_IDS, type ActionKind, type ConditionKind, type GambitCondition, type LogicId } from '../data/gambits.ts';
import { BATTLE_TUNE } from '../data/tune.ts';
import type { EncounterId, EnemyKind, PartySlot, Row } from '../data/types.ts';
import {
  battleResult,
  createBattle,
  runBattle,
  stepBattle,
  type BattleEvent,
  type BattleRun,
} from '../logic/battle.ts';
import {
  ACTION_KINDS,
  CONDITION_KINDS,
  LEVELS,
  actionAllowed,
  loadPageSave,
  makeCondition,
  presetRules,
  writePageSave,
  type PageSave,
} from './save.ts';
import { VIEW_TUNE } from './tune.ts';

type Speed = number | 'instant';

interface UnitCard {
  root: HTMLElement;
  row: Row;
  hp: HTMLElement;
  gauge: HTMLElement;
  flags: HTMLElement;
  action: HTMLElement;
  mp: HTMLElement | null;
}

const ROWS: readonly Row[] = ['front', 'back'];

const data: PageSave = loadPageSave();
let speed: Speed = 1;
let currentRun: BattleRun | null = null;
let timer: number | null = null;
let lastSeed: number | null = null;
let labels = new Map<string, string>();
let cards = new Map<string, UnitCard>();
let rowBoxes = new Map<string, HTMLElement>();
let started = false;

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export function startPage(): void {
  if (started) return;
  started = true;
  fillEncounterOptions();
  fillLevelOptions();
  fillPresetOptions();
  wireButtons();
  $<HTMLSelectElement>('glEncounter').value = data.encounter;
  $<HTMLSelectElement>('glLevel').value = String(data.level);
  renderEnemyList();
  renderParty();
  setSpeed(speed);
  updateAgain();
}

function fillEncounterOptions(): void {
  const select = $<HTMLSelectElement>('glEncounter');
  for (const id of ENCOUNTER_IDS) select.append(option(id, t(`encounter.${id}`)));
}

function fillLevelOptions(): void {
  const select = $<HTMLSelectElement>('glLevel');
  for (const level of LEVELS) select.append(option(String(level), String(level)));
}

function fillPresetOptions(): void {
  const select = $<HTMLSelectElement>('glPreset');
  for (const id of LOGIC_IDS) select.append(option(id, t(`logic.${id}`)));
}

function option(value: string, text: string): HTMLOptionElement {
  const item = document.createElement('option');
  item.value = value;
  item.textContent = text;
  return item;
}

function wireButtons(): void {
  $<HTMLSelectElement>('glEncounter').addEventListener('change', () => {
    data.encounter = $<HTMLSelectElement>('glEncounter').value as EncounterId;
    changed();
    renderEnemyList();
  });
  $<HTMLSelectElement>('glLevel').addEventListener('change', () => {
    data.level = Number($<HTMLSelectElement>('glLevel').value) || 1;
    changed();
  });
  $<HTMLButtonElement>('glLoadPreset').addEventListener('click', () => {
    const preset = $<HTMLSelectElement>('glPreset').value as LogicId;
    data.rules = presetRules(preset);
    changed();
    renderParty();
  });
  $<HTMLButtonElement>('glFight').addEventListener('click', () => startBattle(true));
  $<HTMLButtonElement>('glAgain').addEventListener('click', () => startBattle(false));
  $<HTMLButtonElement>('glBatch').addEventListener('click', runBatch);
  document.querySelectorAll<HTMLButtonElement>('#glBattle [data-speed]').forEach(button => {
    button.addEventListener('click', () => setSpeed(parseSpeed(button.dataset.speed)));
  });
}

function parseSpeed(value: string | undefined): Speed {
  if (value === 'instant') return 'instant';
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 1;
}

function speedKey(value: Speed): string {
  return value === 'instant' ? 'instant' : String(value);
}

function changed(): void {
  writePageSave(data);
  resetBattle();
}

function resetBattle(): void {
  stopTimer();
  currentRun = null;
  labels = new Map();
  cards = new Map();
  rowBoxes = new Map();
  $('glStage').replaceChildren();
  $('glLog').replaceChildren();
  hide($('glResult'));
  hide($('glBatchResult'));
}

function hide(box: HTMLElement): void {
  box.hidden = true;
  box.replaceChildren();
}

function updateAgain(): void {
  $<HTMLButtonElement>('glAgain').disabled = lastSeed === null;
}

function renderEnemyList(): void {
  const box = $('glEnemies');
  box.replaceChildren();
  const counts = new Map<EnemyKind, number>();
  for (const spawn of ENCOUNTERS[data.encounter].enemies) counts.set(spawn.kind, (counts.get(spawn.kind) ?? 0) + 1);
  for (const [kind, count] of counts) {
    const line = document.createElement('div');
    line.className = 'enemy';
    const name = document.createElement('span');
    name.className = 'enemy-name';
    name.textContent = t('builder.enemyCount', { name: t(`enemy.${kind}`), n: count });
    line.append(name);
    for (const trait of ENEMIES[kind].traits) {
      const chip = document.createElement('span');
      chip.className = 'trait';
      chip.textContent = t(`trait.${trait}`);
      line.append(chip);
    }
    box.append(line);
  }
}

function renderParty(): void {
  const box = $('glParty');
  box.replaceChildren();
  PARTY.forEach((slot, index) => box.append(renderMember(slot, index)));
}

function memberNumber(index: number): number {
  let number = 0;
  for (let i = 0; i <= index; i++) if (PARTY[i].classKind === PARTY[index].classKind) number++;
  return number;
}

function renderMember(slot: PartySlot, memberIndex: number): HTMLElement {
  const section = document.createElement('section');
  section.className = 'member';
  const head = document.createElement('div');
  head.className = 'member-head';
  const title = document.createElement('span');
  title.className = 'member-name';
  title.textContent = t('builder.member', { className: t(`class.${slot.classKind}`), n: memberNumber(memberIndex) });
  const meta = document.createElement('span');
  meta.className = 'member-meta';
  meta.textContent = t(`row.${slot.row}`);
  head.append(title, meta);
  section.append(head);
  for (let slotIndex = 0; slotIndex < data.rules[memberIndex].length; slotIndex++)
    section.append(renderRuleRow(memberIndex, slotIndex));
  return section;
}

function renderRuleRow(memberIndex: number, slotIndex: number): HTMLElement {
  const rule = data.rules[memberIndex][slotIndex];
  const slot = PARTY[memberIndex];
  const row = document.createElement('div');
  row.className = 'rule';

  const number = document.createElement('span');
  number.className = 'rule-num';
  number.textContent = String(slotIndex + 1);

  const when = document.createElement('select');
  when.className = 'rule-when';
  when.dataset.member = String(memberIndex);
  when.dataset.slot = String(slotIndex);
  when.dataset.role = 'when';
  for (const kind of CONDITION_KINDS) when.append(option(kind, t(`condition.${kind}`)));
  when.value = rule.when.kind;
  when.addEventListener('change', () => {
    rule.when = makeCondition(when.value as ConditionKind, rule.when);
    showPct(pctSelect, rule.when);
    changed();
  });

  const pctSelect = document.createElement('select');
  pctSelect.className = 'rule-pct';
  pctSelect.dataset.role = 'pct';
  pctSelect.dataset.member = String(memberIndex);
  pctSelect.dataset.slot = String(slotIndex);
  fillPctOptions(pctSelect, rule.when);
  pctSelect.addEventListener('change', () => {
    if (rule.when.kind !== 'allyHpBelow' && rule.when.kind !== 'selfHpBelow') return;
    rule.when = { kind: rule.when.kind, pct: Number(pctSelect.value) };
    changed();
  });
  showPct(pctSelect, rule.when);

  const action = document.createElement('select');
  action.className = 'rule-then';
  action.dataset.member = String(memberIndex);
  action.dataset.slot = String(slotIndex);
  action.dataset.role = 'then';
  for (const kind of ACTION_KINDS)
    if (actionAllowed(slot.classKind, kind)) action.append(option(kind, t(`action.${kind}`)));
  action.value = rule.then;
  action.addEventListener('change', () => {
    rule.then = action.value as ActionKind;
    changed();
  });

  row.append(number, when, pctSelect, action);
  return row;
}

type HpCondition = Extract<GambitCondition, { kind: 'allyHpBelow' | 'selfHpBelow' }>;

function isHpCondition(condition: GambitCondition): condition is HpCondition {
  return condition.kind === 'allyHpBelow' || condition.kind === 'selfHpBelow';
}

function fillPctOptions(select: HTMLSelectElement, condition: GambitCondition): void {
  const steps: number[] = [...VIEW_TUNE.hpPctSteps];
  const selected = isHpCondition(condition) ? condition.pct : VIEW_TUNE.hpPctSteps[0];
  if (!steps.includes(selected)) steps.push(selected);
  steps.sort((a, b) => a - b);
  for (const step of steps) select.append(option(String(step), `${step}%`));
  select.value = String(selected);
}

function showPct(select: HTMLSelectElement, condition: GambitCondition): void {
  if (isHpCondition(condition)) {
    if (!select.querySelector(`option[value="${condition.pct}"]`))
      select.append(option(String(condition.pct), `${condition.pct}%`));
    select.value = String(condition.pct);
    select.hidden = false;
  } else {
    select.hidden = true;
  }
}

function setSpeed(next: Speed): void {
  speed = next;
  document.querySelectorAll<HTMLButtonElement>('#glBattle [data-speed]').forEach(button => {
    button.classList.toggle('active', button.dataset.speed === speedKey(next));
  });
  if (next === 'instant' && currentRun && !currentRun.done) finishRun();
}

function randomSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
}

function startBattle(newSeed: boolean): void {
  stopTimer();
  if (newSeed || lastSeed === null) lastSeed = randomSeed();
  const seed = lastSeed;
  currentRun = createBattle({ encounter: data.encounter, seed, level: data.level, partyGambits: data.rules });
  $('glSeed').textContent = String(seed);
  updateAgain();
  hide($('glResult'));
  hide($('glBatchResult'));
  $('glLog').replaceChildren();
  renderStage(currentRun);
  if (speed === 'instant') finishRun();
  else scheduleTick();
}

function finishRun(): void {
  const run = currentRun;
  if (!run) return;
  stopTimer();
  while (!run.done) {
    stepBattle(run);
    applyEvents(run);
  }
  updateStage(run);
  const log = $('glLog');
  log.scrollTop = log.scrollHeight;
  showResult(battleResult(run));
}

function scheduleTick(): void {
  stopTimer();
  const run = currentRun;
  if (!run || run.done) return;
  const multiplier = speed === 'instant' ? 1 : speed;
  const ms = (BATTLE_TUNE.dt * 1000) / multiplier;
  timer = window.setTimeout(() => {
    timer = null;
    const active = currentRun;
    if (!active || active.done) return;
    stepBattle(active);
    updateStage(active);
    applyEvents(active);
    if (active.done) showResult(battleResult(active));
    else scheduleTick();
  }, ms);
}

function stopTimer(): void {
  if (timer === null) return;
  window.clearTimeout(timer);
  timer = null;
}

function renderStage(run: BattleRun): void {
  const stage = $('glStage');
  stage.replaceChildren();
  labels = new Map();
  cards = new Map();
  rowBoxes = new Map();
  stage.append(renderSide('ally', run), renderSide('enemy', run));
  updateStage(run);
}

function renderSide(side: 'ally' | 'enemy', run: BattleRun): HTMLElement {
  const box = document.createElement('div');
  box.className = `side ${side}`;
  const title = document.createElement('h3');
  title.textContent = side === 'ally' ? t('battle.allies') : t('battle.enemies');
  box.append(title);
  const rows = document.createElement('div');
  rows.className = 'rows';
  const units = side === 'ally' ? run.allies : run.enemies;
  for (const row of ROWS) {
    const rowBox = document.createElement('div');
    rowBox.className = 'unit-row';
    rowBoxes.set(`${side}-${row}`, rowBox);
    const label = document.createElement('div');
    label.className = 'row-label';
    label.textContent = t(`row.${row}`);
    rowBox.append(label);
    for (const unit of units) if (unit.row === row) rowBox.append(renderUnit(unit, run));
    rows.append(rowBox);
  }
  box.append(rows);
  return box;
}

function renderUnit(unit: BattleRun['allies'][number], run: BattleRun): HTMLElement {
  const card = document.createElement('div');
  card.className = 'unit';
  card.dataset.id = unit.id;
  const top = document.createElement('div');
  top.className = 'unit-top';
  const name = document.createElement('span');
  name.className = 'unit-name';
  name.textContent = unitLabel(unit, run);
  const flags = document.createElement('span');
  flags.className = 'unit-flags';
  top.append(name, flags);
  const hp = document.createElement('div');
  hp.className = 'bar hp';
  const hpFill = document.createElement('span');
  hp.append(hpFill);
  const gauge = document.createElement('div');
  gauge.className = 'bar gauge';
  const gaugeFill = document.createElement('span');
  gauge.append(gaugeFill);
  card.append(top, hp, gauge);
  let mp: HTMLElement | null = null;
  if (unit.classKind === 'mage') {
    mp = document.createElement('div');
    mp.className = 'unit-mp';
    card.append(mp);
  }
  const action = document.createElement('div');
  action.className = 'unit-action';
  card.append(action);
  cards.set(unit.id, { root: card, row: unit.row, hp: hpFill, gauge: gaugeFill, flags, action, mp });
  return card;
}

function unitLabel(unit: BattleRun['allies'][number], run: BattleRun): string {
  const index = Number(unit.id.split('-').pop());
  if (unit.classKind) return t('builder.member', { className: t(`class.${unit.classKind}`), n: memberNumber(index) });
  if (unit.enemyKind) {
    let number = 0;
    for (let i = 0; i <= index; i++) if (run.enemies[i].enemyKind === unit.enemyKind) number++;
    return t('builder.member', { className: t(`enemy.${unit.enemyKind}`), n: number });
  }
  return unit.id;
}

function updateStage(run: BattleRun): void {
  for (const unit of [...run.allies, ...run.enemies]) {
    const card = cards.get(unit.id);
    if (!card) continue;
    if (card.row !== unit.row) {
      const rowBox = rowBoxes.get(`${unit.side}-${unit.row}`);
      if (rowBox) {
        rowBox.append(card.root);
        card.row = unit.row;
      }
    }
    card.hp.style.width = `${Math.max(0, Math.min(1, unit.hp / unit.maxHp)) * 100}%`;
    card.gauge.style.width = `${Math.max(0, Math.min(1, unit.gauge / run.tune.gaugeMax)) * 100}%`;
    card.root.classList.toggle('downed', !unit.alive);
    const flags: string[] = [];
    if (!unit.alive) flags.push(t('battle.downed'));
    if (unit.guarding) flags.push(t('battle.guarding'));
    if (unit.airborne) flags.push(t('battle.airborne'));
    card.flags.textContent = flags.join(t('list.sep'));
    if (card.mp) card.mp.textContent = t('battle.mp', { mp: unit.mp, max: unit.maxMp });
  }
}

function applyEvents(run: BattleRun): void {
  const log = $('glLog');
  for (const event of run.events) {
    const text = formatEvent(event);
    const line = document.createElement('div');
    line.className = 'log-line';
    line.textContent = text;
    log.append(line);
    const card = cards.get(event.actorId);
    if (card) card.action.textContent = text;
  }
  if (run.events.length) log.scrollTop = log.scrollHeight;
}

function formatEvent(event: BattleEvent): string {
  const actor = labels.get(event.actorId) ?? event.actorId;
  const rule = event.rule === null ? '' : t('battle.ruleTag', { n: event.rule + 1 });
  const action = t(`action.${event.action}`);
  const targets = event.targets.length
    ? event.targets
        .map(target => {
          const name = labels.get(target.id) ?? target.id;
          if (target.heal > 0) return `${name} +${target.heal}`;
          if (target.damage > 0) return `${name} -${target.damage}`;
          return name;
        })
        .join(t('list.sep'))
    : t('battle.noTarget');
  return t('battle.event', { actor, rule, action, targets });
}

function showResult(result: ReturnType<typeof battleResult>): void {
  const box = $('glResult');
  box.replaceChildren();
  box.append(titleLine(t('result.title')));
  box.append(textLine(t('result.outcome', { outcome: t(`outcome.${result.outcome}`) })));
  box.append(textLine(t('result.time', { sec: result.sec.toFixed(1) })));
  box.append(textLine(t('result.hp', { ally: pct(result.allyHpRatio), enemy: pct(result.enemyHpRatio) })));
  box.hidden = false;
}

function runBatch(): void {
  stopTimer();
  hide($('glResult'));
  const base = randomSeed();
  let wins = 0;
  let hp = 0;
  for (let i = 0; i < VIEW_TUNE.batchRuns; i++) {
    const result = runBattle({
      encounter: data.encounter,
      seed: (base + i) >>> 0,
      level: data.level,
      partyGambits: data.rules,
    });
    if (result.outcome === 'win') wins++;
    hp += result.allyHpRatio;
  }
  const box = $('glBatchResult');
  box.replaceChildren();
  box.append(titleLine(t('batch.title')));
  box.append(textLine(t('batch.runs', { n: VIEW_TUNE.batchRuns })));
  box.append(textLine(`${t('batch.winRateLabel')}: ${((wins / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`));
  box.append(textLine(`${t('batch.avgHpLabel')}: ${((hp / VIEW_TUNE.batchRuns) * 100).toFixed(1)}%`));
  box.hidden = false;
}

function titleLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-title';
  line.textContent = text;
  return line;
}

function textLine(text: string): HTMLElement {
  const line = document.createElement('div');
  line.className = 'result-line';
  line.textContent = text;
  return line;
}
