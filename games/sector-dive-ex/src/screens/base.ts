import type { BossKind, EndlessRecord, WeaponItem } from '../data/types.ts';
import { el, isTouch, pct } from '@engine/core/index.ts';
import { prefGet, prefSet } from '@engine/core/index.ts';
import { t } from '@engine/core/index.ts';
import { audioInit, sfx } from '@engine/audio/index.ts';
import { RARITY, WEAPONS, WEAPON_ORDER } from '../data/weapons.ts';
import { BOSS_META, BOSS_ORDER } from '../data/bosses.ts';
import { LOOP_TUNE, RESTRICTIONS, STASH_MAX, TUNE, UPGRADES, isMilestone } from '../data/progress.ts';
import { BASE_TAB_KEY, basicW, isArcade, persist, save } from '../core/save.ts';
import { keyText } from '../ui/keyText.ts';
import {
  buyUpgrade,
  canStartChallenge,
  clampStartTier,
  endChallenge,
  equipWeapon,
  loopCleared,
  sellFromStash,
  setStartTier,
  spendBits,
  startNextLoop,
  startTierMax,
  takeFromStash,
  unlockWeapon,
} from '../core/progress.ts';
import {
  basicNow,
  isBossKind,
  levelOf,
  nextLevelCost,
  readiness,
  restrictionBonus,
  sellValue,
  supplyPicks,
} from '../core/rules.ts';
import { player, setPlayer } from '../actors/player.ts';
import { newPlayer } from '../actors/playerBuild.ts';
import { stageLabel, tierLabel } from '../core/stages.ts';
import { weaponName, weaponOptsHTML, weaponStats } from '../actors/weapons.ts';
import { renderSettings } from '@engine/ui/index.ts';
import { showBaseFeedback } from '../ui/feedback.ts';
import { startPractice, startRun } from '../flow/run.ts';
import { renderSuspend } from '../flow/suspend.ts';
import { onDataClick, type DataClick } from '@engine/ui/index.ts';
import { renderModeTag } from './mode.ts';
import { bonusText, openChallengeDialog, restrictionName } from './challenge.ts';

// transient state of the base screen
export const baseUI = {
  selSlot: 0, // loadout slot (0 / 1) that the next weapon assignment goes to
  tab: prefGet(BASE_TAB_KEY, 'sortie'), // open tab; the last one opened is remembered in this browser
  practiceTier: 0, // boss practice depth chosen (0-based)
  choosing: false, // (new layout) the weapons to choose from are open under the loadout: a slot was picked
};
// the next loop's card on the home page asks once, like the terminal's "sell all": the first click arms it, the second
// starts the loop
let nextLoopArmed = false;
// the challenge card's "end it" asks once, like the next loop's card
let challengeArmed = false;
// a weapon challenge takes only its own kind in the loadout (null: no weapon challenge)
const challengeWeapon = (): string | null =>
  save.challenge?.restriction === 'weapon' ? (save.challenge.weapon ?? null) : null;
// a weapon's numbers as it would be right after diving: the level's points in, no chips, its own options
// in (so weapons in the base can be compared; player may still be the last run's player, chips and all)
// what the one-target DPS leaves out: the rail's damage past `far` metres, the rocket's blast radius
export const weaponReachText = (s: ReturnType<typeof weaponStats>): string =>
  s.farDps
    ? t('weapon.far', { m: s.far, dps: Math.round(s.farDps) })
    : s.blast
      ? t('weapon.blast', { m: s.blast.toFixed(1) })
      : '';
export function weaponStatText(w: WeaponItem) {
  const d = WEAPONS[w.id],
    keep = player;
  setPlayer(newPlayer([]));
  try {
    const s = weaponStats(w);
    return t('base.wstat', {
      dps: Math.round(s.dps),
      reach: weaponReachText(s),
      dmg: Math.round(s.perHit),
      pellets: s.hits,
      rate: (1 / s.interval).toFixed(1),
      mag: s.mag,
      pierce: d.pierce,
    });
  } finally {
    setPlayer(keep);
  }
}
// base menu tabs
// (with the new layout, ui/hud2.ts, the tabs are pictures at the top right, and the home page carries the level's card
// that opens the level's page: .base[data-tab] sets which parts of the page show, hud2.css)
export function showTab(name: string) {
  const want = isArcade() && name === 'up' ? 'sortie' : name;
  const tab = document.querySelector(`[data-pane="${want}"]`) ? want : 'sortie';
  baseUI.tab = tab;
  el('.base').dataset.tab = tab;
  document
    .querySelectorAll<HTMLElement>('.tabs [data-tab]')
    .forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  document.querySelectorAll<HTMLElement>('[data-pane]').forEach(p => {
    p.hidden = p.dataset.pane !== tab;
  });
  prefSet(BASE_TAB_KEY, tab);
}
// the home page's cards (new layout): the level, boss practice, settings
onDataClick(el('#sideCards'), [
  'go',
  name => {
    showTab(name);
    el('#scrBase').scrollTop = 0;
  },
]);
onDataClick(el('.tabs'), [
  'tab',
  name => {
    showTab(name);
    el('#scrBase').scrollTop = 0;
  },
]);

// the level card's own content (the new layout): ARCADE puts the record card in its place and this one back for ENDLESS
const levelCard = el('#levelCard');
const levelCardNodes = [...levelCard.childNodes];
const bestTimeText = (sec: number | null): string => (sec === null ? t('base.notCleared') : clockText(sec));
const clockText = (sec: number): string => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
// ENDLESS's records: one row for each loop and restriction. A weapon challenge's key is 'weapon:<id>'
const restrictionText = (id: string): string => {
  if (id === 'none') return t('base.recordsNone');
  const [base, weapon] = id.split(':');
  const name = restrictionName(base!);
  return weapon ? t('restriction.weaponName', { restriction: name, weapon: WEAPONS[weapon]?.name ?? weapon }) : name;
};
const endlessRecordRow = (r: EndlessRecord): string => {
  const note = r.partial ? `<tr class="rnote"><td colspan="6">${t('base.recordsPartial')}</td></tr>` : '';
  return (
    `<tr><th scope="row">${t('base.recordsLoop', { loop: r.loop, restriction: restrictionText(r.restriction) })}</th>` +
    `<td>${r.best ? stageLabel(r.best - 1) : '—'}</td>` +
    `<td>${r.titanSec === null ? '—' : clockText(Math.round(r.titanSec))}</td>` +
    `<td>${r.kills}</td><td>${r.dives}</td><td>${r.deaths}</td></tr>${note}`
  );
};
const endlessRecordsHTML = (): string => {
  const heads = ['recordsLoopHead', 'recordsBest', 'recordsTitan', 'recordsKills', 'recordsDives', 'recordsDeaths'];
  const rows = [...save.records.endless].sort((a, b) => a.loop - b.loop);
  return (
    `<table class="rectable"><thead><tr>${heads.map(k => `<th scope="col">${t(`base.${k}`)}</th>`).join('')}</tr></thead>` +
    `<tbody>${rows.map(endlessRecordRow).join('')}</tbody></table>`
  );
};
// ENDLESS's restriction clears: a restriction down the side, the strengths across, and the bonus the restriction's
// clears have added so far at the right
const restrictionRecordsHTML = (): string => {
  const heads =
    `<th scope="col">${t('base.recordsRestriction')}</th>` +
    Array.from({ length: LOOP_TUNE.cap }, (_, i) => `<th scope="col">${i + 1}</th>`).join('') +
    `<th scope="col">${t('base.recordsBonus')}</th>`;
  const weaponBonus = restrictionBonus('weapon').weaponDmg ?? {};
  const restrictionRow = (r: (typeof RESTRICTIONS)[number], weapon?: string): string => {
    const key = weapon ? `weapon:${weapon}` : r.id,
      name = weapon ? t('restriction.weaponName', { restriction: r.name, weapon: WEAPONS[weapon]!.name }) : r.name;
    const marks = Array.from({ length: LOOP_TUNE.cap }, (_, i) => {
      const cleared = save.records.endless.some(row => row.loop === i + 1 && row.restriction === key && row.titan);
      return `<td>${cleared ? '✓' : '—'}</td>`;
    }).join('');
    const bonus = weapon
      ? weaponBonus[weapon]
        ? t('restriction.weaponDmgName', { weapon: WEAPONS[weapon]!.name, pct: pct(weaponBonus[weapon]) })
        : '—'
      : bonusText(restrictionBonus(r.id)) || '—';
    return `<tr><th scope="row">${name}</th>${marks}<td class="bonus">${bonus}</td></tr>`;
  };
  // a weapon challenge is one row per kind; the other restrictions are one row each
  const rows = RESTRICTIONS.flatMap(r =>
    r.id === 'weapon' ? WEAPON_ORDER.map(id => restrictionRow(r, id)) : [restrictionRow(r)],
  ).join('');
  return (
    `<h3 class="achhead">${t('base.recordsChallenges')}</h3>` +
    `<div class="achwrap"><table class="rectable ach"><thead><tr>${heads}</tr></thead>` +
    `<tbody>${rows}</tbody></table></div>`
  );
};
// ENDLESS's way on to the next loop (the loop cleared and no dive suspended): the card ahead of the records'. The first
// click arms it, like the terminal's "sell all"
const nextLoopShown = (): boolean => !isArcade() && loopCleared() && !save.suspend && !save.challenge;
function renderNextLoop(show: boolean) {
  const b = el('#btnNextLoop'),
    n = save.loop + 1;
  b.hidden = !show;
  if (!show) {
    nextLoopArmed = false;
    return;
  }
  b.innerHTML = nextLoopArmed
    ? `<b>${t('base.nextLoopGo', { n })}</b><small>${t('base.nextLoopNote', { n })}</small>`
    : `<b>${t('base.nextLoop')}</b><small>${t('base.nextLoopNote', { n })}</small>`;
}
function armNextLoop(on: boolean) {
  nextLoopArmed = on;
  renderNextLoop(nextLoopShown());
}
// ENDLESS's restriction challenge card, after the next loop's and before the records': it opens the dialog when there is
// one to start, and ends the challenge after a second press otherwise
const challengeShown = (): boolean => !isArcade() && (!!save.challenge || canStartChallenge());
function renderChallenge(show: boolean) {
  const b = el<HTMLButtonElement>('#btnChallenge'),
    c = save.challenge;
  b.hidden = !show;
  if (!show) {
    challengeArmed = false;
    return;
  }
  if (!c) {
    b.disabled = false;
    b.innerHTML = `<b>${t('base.challengeStart')}</b><small>${t('base.challengeStartNote')}</small>`;
    return;
  }
  const suspended = !!save.suspend;
  b.disabled = suspended;
  const note = suspended
    ? t('base.challengeSuspended')
    : t('base.challengeStopNote', { restriction: restrictionName(c.restriction), loop: c.strength });
  b.innerHTML = `<b>${challengeArmed && !suspended ? t('base.challengeStopArmed') : t('base.challengeStop')}</b><small>${note}</small>`;
}
function armChallenge(on: boolean) {
  challengeArmed = on;
  renderChallenge(challengeShown());
}

// ---- the pieces of the base screen ----
const tierButton = (n: number): string => {
  const picks = supplyPicks(n),
    sub = picks === 0 ? t('base.tierFirst') : t('base.tierChips', { n: picks, times: TUNE.supplyTimes });
  const ready = readiness(n);
  return (
    `<button class="tier${isMilestone(n) ? ' mile' : ''}" data-tier="${n}" aria-pressed="${save.startTier === n}"><b>${tierLabel(n)}</b>` +
    `<small>${sub}</small><small class="rd rd${ready}">${t(`base.ready${ready}`)}</small></button>`
  );
};
// (new layout) the way down, in place of the start depths' buttons: a mark for each depth as far as the next milestone,
// the milestones as diamonds (filled once passed), the depths open to start from as buttons and the one chosen in safety
// yellow. Numbers only under the first depth, the milestones and the one chosen; that one's line underneath
const depthPath = (): string => {
  const open = startTierMax(),
    at = save.startTier;
  let goal = open + 1;
  while (!isMilestone(goal)) goal++;
  const marks = Array.from({ length: goal + 1 }, (_, n) => {
    const cls = `dp${isMilestone(n) ? ' mile' : ''}${n > open ? ' off' : ''}`,
      num = n === 0 || n === at || isMilestone(n) ? `<em>${n + 1}</em>` : '';
    return n > open
      ? `<span class="${cls}"><i></i>${num}</span>`
      : `<button class="${cls}" data-tier="${n}" aria-pressed="${n === at}" aria-label="${tierLabel(n)}"><i></i>${num}</button>`;
  }).join('');
  const picks = supplyPicks(at),
    sub = picks === 0 ? t('base.tierFirst') : t('base.tierChips', { n: picks, times: TUNE.supplyTimes }),
    ready = readiness(at);
  return (
    `<div class="dp-line" style="--n:${goal + 1}">${marks}</div>` +
    `<p class="dp-now"><b>${tierLabel(at)}</b><span>${sub}</span><span class="rd rd${ready}">${t(`base.ready${ready}`)}</span></p>`
  );
};
const loadoutSlot = (k: number): string => {
  const w = save.loadout[k],
    on = baseUI.selSlot === k;
  const name = w ? weaponName(basicNow(w, save.startTier)) : t('base.empty');
  const note =
    w && !w.basic
      ? `<span class="risk">${t('base.stashRisk')}</span>`
      : w
        ? `<span class="ws">${t('base.keep')}</span>`
        : '';
  const unequip =
    k === 1 && w ? `<span class="mini-btn" data-unequip="1" role="button">${t('base.unequip')}</span>` : '';
  return `<button class="lslot ${on ? 'sel' : ''}" data-slot="${k}"><span class="eyebrow">${t('base.slot', { n: k + 1 })}${on ? t('base.slotTarget') : ''}</span>
      <span class="wn">${name}</span>${note}
      ${unequip}<span class="lchange">${t(on && baseUI.choosing ? 'base.changeClose' : 'base.change')}</span></button>`;
};
const lockedCard = (id: string): string => {
  const def = WEAPONS[id],
    off = challengeWeapon() !== null && challengeWeapon() !== id;
  const act = off ? 'disabled' : `data-w="${id}"`;
  if (isArcade())
    return `<button class="wcard locked" ${act}>
      <span class="wn">${def.name}</span><span class="wd">${def.desc}</span><span class="ws">${weaponStatText({ id, r: 0 })}</span>
      <span class="wf">${t('base.unlockFound')}</span></button>`;
  return `<button class="wcard locked ${save.bits < def.cost ? 'poor' : ''}" ${act}>
      <span class="wn">${def.name}</span><span class="wd">${def.desc}</span><span class="ws">${weaponStatText({ id, r: 0 })}</span>
      <span class="wf">${t('base.unlock', { cost: def.cost })}</span></button>`;
};
const weaponCard = (id: string): string => {
  const def = WEAPONS[id],
    w = basicNow(basicW(id), save.startTier),
    off = challengeWeapon() !== null && challengeWeapon() !== id;
  const assign = off
    ? ''
    : `<button class="mini-btn amber" data-w="${id}">${t('base.assign', { n: baseUI.selSlot + 1 })}</button>`;
  return `<div class="wcard${off ? ' locked' : ''}" style="border-left:3px solid var(--line)">
      <span class="wn">${weaponName(w)}</span><span class="wd">${def.desc}</span><span class="ws">${weaponStatText(w)}</span>
      <span class="acts">${assign}</span></div>`;
};
const stashCard = (w: WeaponItem, i: number): string => {
  const off = challengeWeapon() !== null && challengeWeapon() !== w.id;
  const assign = off
    ? ''
    : `<button class="mini-btn amber" data-stash="${i}">${t('base.stashAssign', { n: baseUI.selSlot + 1 })}</button>`;
  const sell = `<button class="mini-btn" data-sell="${i}">${t('base.sell', { v: sellValue(w) })}</button>`;
  return `<div class="wcard${off ? ' locked' : ''}" style="border-left:3px solid ${RARITY[w.r].css}"><span class="wn">${weaponName(w)}</span><span class="ws">${weaponStatText(w)}</span>${weaponOptsHTML(w)}
      <span class="acts">${assign}${sell}</span></div>`;
};
const pipsHTML = (max: number, level: number): string =>
  Array.from({ length: max }, (_, k) => `<i class="${k < level ? 'on' : ''}"></i>`).join('');
// one upgrade row: name, description, level pips, and the buy button
const upgradeRow = (name: string, desc: string, pips: string, buy: string): string =>
  `<div class="urow"><div><div class="un">${name}</div><div class="ud">${desc}</div><div class="pips">${pips}</div></div>
      ${buy}</div>`;
// what a level's point can go to: each row's button buys the next level and puts its point there (the price is the same
// on every row: nextLevelCost). A row with no cap has no pips: its description says how far it has come
// (none while a dive is suspended: the level is what a dive sets out with, and that one has set out)
const upgradeRows = (): string => {
  const cost = nextLevelCost(),
    locked = !!save.suspend;
  return UPGRADES.map(u => {
    const l = save.up[u.id] || 0,
      maxed = l >= u.max;
    const buy = `<button class="buy" data-up="${u.id}" ${maxed || locked || save.bits < cost ? 'disabled' : ''}>${maxed ? t('base.max') : '+1'}</button>`;
    return upgradeRow(u.name, u.desc(l), isFinite(u.max) ? pipsHTML(u.max, l) : '', buy);
  }).join('');
};
const practiceTierButtons = (): string =>
  `<span>${t('base.practiceTierLabel')}</span>` +
  [0, 1, 2, 4]
    .map(n => `<button data-ptier="${n}" aria-pressed="${baseUI.practiceTier === n}">D${n + 1}</button>`)
    .join('');
const bossButton = (k: BossKind): string =>
  `<button class="wcard" data-practice="${k}"><span class="wn">${BOSS_META[k].name}</span>
    <span class="wd">${BOSS_META[k].desc}</span><span class="wf">${t(save.bossSeen[k] ? 'base.practiceGo' : 'base.practiceGoNew')}</span></button>`;

export function renderBase() {
  showBaseFeedback();
  const arcade = isArcade();
  renderModeTag();
  // the home page's lead: the two modes' own rule (the static data-i18n in index.html is ENDLESS's)
  el('#scrBase .head .lead').textContent = t(arcade ? 'base.leadArcade' : 'base.lead');
  // ARCADE: the depth picker, storage and the base's level are not part of its base (the card below is the record)
  el('#tiersHead').hidden = arcade;
  el('#tiers').hidden = arcade;
  el('#depthPath').hidden = arcade;
  el('#stashHead').hidden = arcade;
  el('#stash').hidden = arcade;
  el('.tabs [data-tab="up"]').hidden = arcade;
  el('.tabs [data-tab="records"]').hidden = arcade;
  el('#recordsCard').hidden = arcade;
  if (arcade && (baseUI.tab === 'up' || baseUI.tab === 'records')) showTab('sortie');
  el('#sBits').textContent = String(save.bits);
  el('#sBest').textContent = save.best ? stageLabel(save.best - 1) : '—';
  el('#sRuns').textContent = String(save.runs);
  el('#sBoss').textContent = String(save.bossKills);
  clampStartTier();
  el('#tiers').innerHTML = Array.from({ length: startTierMax() + 1 }, (_, n) => tierButton(n)).join('');
  el('#depthPath').innerHTML = depthPath();
  // (a long way down scrolls sideways: the depth chosen in sight)
  const line = el('#depthPath .dp-line'),
    sel = line.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (sel && line.scrollWidth > line.clientWidth)
    line.scrollLeft = sel.offsetLeft - line.offsetLeft - line.clientWidth / 2;
  el('#startSub').textContent = t('base.diveSub', { tier: tierLabel(arcade ? 0 : save.startTier) });
  renderSuspend();
  nextLoopArmed = false;
  renderNextLoop(nextLoopShown());
  challengeArmed = false;
  renderChallenge(challengeShown());
  el('#loadout').innerHTML = [0, 1].map(loadoutSlot).join('');
  el('[data-pane="sortie"]').classList.toggle('choosing', baseUI.choosing);
  el('#wgrid').innerHTML = WEAPON_ORDER.map(id =>
    id === 'pistol' || save.unlocked[id] ? weaponCard(id) : lockedCard(id),
  ).join('');
  el('#stashCount').textContent = t('base.stashCount', { n: save.stash.length, max: STASH_MAX });
  el('#stash').innerHTML = save.stash.length
    ? save.stash.map(stashCard).join('')
    : `<div class="empty">${t('base.stashEmpty')}</div>`;
  // (the level's card on the home page of the new layout: it stands out when the next level can be bought; in ARCADE it
  // is the record instead, and opens nothing)
  if (arcade) {
    levelCard.removeAttribute('data-go');
    levelCard.classList.remove('ready');
    const cont = save.records.bestTimeContinued,
      contText =
        cont === null
          ? t('base.recordContinuedNone')
          : t('base.recordContinued', {
              time: clockText(cont),
              n: save.records.bestTimeContinuedCount ?? 0,
            });
    levelCard.innerHTML =
      `<span class="lc-lv">${t('base.record')}</span>` +
      `<span class="lc-next lc-label">${t('base.recordClean')}</span>` +
      `<span class="lc-bits">${bestTimeText(save.records.bestTime)}</span>` +
      `<span class="lc-next">${contText}</span>` +
      `<span class="lc-next">${t('base.best')} ${save.best ? stageLabel(save.best - 1) : '—'}</span>`;
  } else {
    if (!levelCard.hasAttribute('data-go')) {
      levelCard.setAttribute('data-go', 'up');
      levelCard.replaceChildren(...levelCardNodes);
    }
    el('#lcLv').textContent = t('base.level', { n: levelOf() });
    el('#lcBits').textContent = t('base.bitsHave', { n: save.bits });
    el('#lcNext').textContent = t('base.levelNext', { cost: nextLevelCost() });
    el('#lcGo').textContent = t('base.levelUp');
    levelCard.classList.toggle('ready', !save.suspend && save.bits >= nextLevelCost());
  }
  el('#levelNow').textContent = t('base.level', { n: levelOf() });
  el('#levelNext').textContent = save.suspend
    ? t('base.levelSuspended')
    : t('base.levelNext', { cost: nextLevelCost() });
  el('#ulist').innerHTML = upgradeRows();
  el('#practiceTier').innerHTML = practiceTierButtons();
  // (TITAN is out of the list until it is beaten: the last boss is not shown before it is met)
  el('#bossList').innerHTML = BOSS_ORDER.filter(k => k !== 'titan' || save.records.cleared)
    .map(bossButton)
    .join('');
  renderSettings();
  el('#endlessRecords').innerHTML = arcade ? '' : endlessRecordsHTML() + restrictionRecordsHTML();
  el('#help').innerHTML = isTouch ? t('base.helpTouch') : t('base.helpDesk', { pause: keyText('pause', 0) });
}

function assignLoadout(item: WeaponItem | null) {
  equipWeapon(baseUI.selSlot, item);
  baseUI.choosing = false;
}
// what the click handler does after an action: 'save' saves and redraws the base, 'redraw' only redraws it,
// 'none' does neither (the action did what it needed itself, or it did not apply)
type After = 'save' | 'redraw' | 'none';
const startBossPractice = (boss: string): After => {
  if (isBossKind(boss)) startPractice(boss, baseUI.practiceTier);
  return 'none';
};
const pickPracticeTier = (tier: string): After => {
  baseUI.practiceTier = +tier;
  return 'redraw';
};
const unequipSecond = (): After => {
  equipWeapon(1, null);
  baseUI.selSlot = 1;
  return 'save';
};
// (with the new layout a slot is picked to fill it: the weapons open under the loadout, and close when one is put in,
// or when the same slot is picked again)
const selectSlot = (slot: string): After => {
  baseUI.choosing = !(baseUI.choosing && baseUI.selSlot === +slot);
  baseUI.selSlot = +slot;
  return 'save';
};
const chooseStartTier = (tier: string): After => {
  setStartTier(+tier);
  return 'save';
};
// a locked weapon is bought first (nothing happens if the chips fall short); then it goes to the selected slot
function unlockOrAssign(id: string): After {
  const def = WEAPONS[id];
  if (challengeWeapon() !== null && challengeWeapon() !== id) return 'none';
  if (!save.unlocked[id]) {
    if (isArcade()) return 'none';
    if (save.bits < def.cost) return 'none';
    spendBits(def.cost);
    unlockWeapon(id);
    audioInit();
    sfx('chip');
  }
  assignLoadout(basicW(id));
  return 'save';
}
const assignFromStash = (index: string): After => {
  const w = save.stash[+index];
  if (!w || (challengeWeapon() !== null && challengeWeapon() !== w.id)) return 'none';
  assignLoadout(takeFromStash(+index));
  return 'save';
};
const sellStashItem = (index: string): After => {
  sellFromStash(+index);
  audioInit();
  sfx('pick');
  return 'save';
};
// the next loop's card: the first click arms it (no save or redraw), the second starts the loop
const goNextLoop = (): After => {
  if (nextLoopArmed) {
    startNextLoop();
    return 'save';
  }
  armNextLoop(true);
  return 'none';
};
// the challenge card: a start opens its dialog (which saves and redraws itself), an end asks once and then puts the
// main loop's progress back
const goChallenge = (): After => {
  if (save.challenge) {
    if (save.suspend) return 'none';
    if (challengeArmed) {
      endChallenge();
      return 'save';
    }
    armChallenge(true);
    return 'none';
  }
  if (!canStartChallenge()) return 'none';
  openChallengeDialog(renderBase);
  return 'none';
};
// saves and redraws even when the upgrade cannot be bought
function buyBaseUpgrade(id: string): After {
  const def = UPGRADES.find(x => x.id === id)!,
    l = save.up[def.id] || 0,
    cost = nextLevelCost();
  if (l < def.max && save.bits >= cost && !save.suspend) {
    buyUpgrade(def.id, cost);
    audioInit();
    sfx('pick');
  }
  return 'save';
}
const baseAction = (attr: string, run: (value: string) => After): DataClick => [
  attr,
  value => {
    const after = run(value);
    if (after === 'save') persist();
    if (after !== 'none') renderBase();
  },
];
// the order matters: when elements are nested, the attribute that comes first here wins
onDataClick(
  el('#scrBase'),
  baseAction('practice', startBossPractice),
  baseAction('ptier', pickPracticeTier),
  baseAction('unequip', unequipSecond),
  baseAction('slot', selectSlot),
  baseAction('tier', chooseStartTier),
  baseAction('w', unlockOrAssign),
  baseAction('stash', assignFromStash),
  baseAction('sell', sellStashItem),
  baseAction('loop', goNextLoop),
  baseAction('challenge', goChallenge),
  baseAction('up', buyBaseUpgrade),
);
// the next loop's first press is undone by a click anywhere else on the base (and by every redraw). It is read in the
// capture phase, before the card's own listener draws the armed label again (that would detach the pressed element)
el('#scrBase').addEventListener(
  'click',
  e => {
    const target = e.target as HTMLElement;
    if (nextLoopArmed && !target.closest('#btnNextLoop')) armNextLoop(false);
    if (challengeArmed && !target.closest('#btnChallenge')) armChallenge(false);
  },
  true,
);
el('#btnStart').addEventListener('click', () => startRun(true));
