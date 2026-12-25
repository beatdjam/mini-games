// The page's buttons: which press on which screen root does what. The page keeps the state and draws, so the wiring
// receives the page's functions instead of importing them, and the import runs one way from boot.ts to here.
import { sfx } from '@engine/audio/index.ts';
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import type { EquipmentSlot } from '../../data/equipment.ts';
import type { ActionKind, LogicId } from '../../data/gambits.ts';
import type { FacilityKind, InheritanceKind } from '../../data/guild.ts';
import type { GuildMember } from '../../data/roster.ts';
import { SFX_GAP } from '../../data/sfx.ts';
import type { DungeonId, EncounterId, EnemyKind } from '../../data/types.ts';
import { arenaMatchOpen } from '../../logic/arena.ts';
import type { GuildDive } from '../../logic/dive.ts';
import type { ReachMark } from '../../logic/reach.ts';
import { parseSpeed, type Speed } from '../fight/session.ts';
import {
  applySoundSettings,
  renderMuteState,
  saveSoundSettings,
  setSoundMenuOpen,
  showSoundValues,
  toggleSoundMenu,
} from '../parts/soundSettings.ts';
import {
  buildGuildFacility,
  chooseFacilityApprentice,
  chooseFacilityInheritance,
  chooseFacilityTeacher,
  clearFacilityApprentice,
  clearFacilityTeacher,
  makeTeacherFromRoster,
  openFacilityTeacherPicker,
  toggleFacilityPicker,
} from '../screens/facilities.ts';
import { closeClear, openClear, renderGuild, wireGuildTabs, type GuildPanes } from '../screens/guild.ts';
import { dismissTrainingNotice } from '../screens/home.ts';
import { renderLeagueMatches, resetArena } from '../screens/leagues.ts';
import { hireReceptionScout, openScoutDetail, requestReceptionRescue } from '../screens/reception.ts';
import {
  chooseRosterSkill,
  closeRosterDetail,
  dismissRosterMember,
  equipRosterItem,
  openRosterDetail,
  retireRosterMember,
  reviveGuildMember,
  toggleRosterEquipmentSlot,
  unequipRosterItem,
} from '../screens/roster.ts';
import { buyShopItem, equipShopItem, sellShopItem, toggleShopEquip } from '../screens/shop.ts';
import { closeFightInfo, showFightTab, toggleFightInfo } from '../screens/fight.ts';
import { closeRewardReveal } from '../screens/result.ts';
import { closeResultFrame, reopenResultFrame } from '../result/frame.ts';
import { renderRetreat, toggleDivePick } from '../screens/departure.ts';
import { presetRules, type PageLocation } from '../save.ts';
import { runArenaTestRun, runBatch, type BatchInput } from './batch.ts';
import {
  guildArena,
  leagueDetail,
  pageData,
  selectedMemberIndex,
  setArenaMatch,
  setDiveFloorView,
  setResetConfirming,
  type GuildTab,
} from './state.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// Bring the member detail's equipment section into the panel's view when the card's equip mark opened it.
function revealRosterEquipment(): void {
  const card = document.querySelector<HTMLElement>('#glRosterDetail .roster-detail-card');
  const section = card?.querySelector<HTMLElement>('[data-roster-equipment]');
  if (!card || !section) return;
  const cardRect = card.getBoundingClientRect();
  const sectionRect = section.getBoundingClientRect();
  if (sectionRect.top < cardRect.top) card.scrollTop += sectionRect.top - cardRect.top - 8;
  else if (sectionRect.bottom > cardRect.bottom) card.scrollTop += sectionRect.bottom - cardRect.bottom + 8;
}

// On a phone held upright the plan sheet waits under the board until a press brings it up; a wide screen ignores the
// mark and keeps its column.
function openBuildSheet(): void {
  $('glBuild').classList.add('sheet-open');
}

// The page's own functions the wiring calls. The page keeps the state, so every callback comes in as an argument.
export interface Wiring {
  isArenaMode(): boolean;
  isDungeonMode(): boolean;
  battleInProgress(): boolean;
  currentGuildDive(): GuildDive | null;
  guildPanes: GuildPanes;
  changed(): void;
  resetBattle(): void;
  batchInput(): BatchInput;
  renderLocation(): void;
  renderBuildTitle(): void;
  renderBuildScreen(): void;
  renderParty(): void;
  renderReach(): void;
  renderBoard(): void;
  clampSelection(): void;
  enterFight(): void;
  openNextArenaMatch(): void;
  replayRun(): void;
  openBuild(): void;
  openGuild(): void;
  openGuildHome(): void;
  openGuildTab(tab: GuildTab): void;
  showLeagueMatches(leagueId: string): void;
  openLeagueMatch(leagueId: string, index: number): void;
  openDungeonDeparture(id: DungeonId, rescue: boolean, floor?: number): void;
  openDiveParty(partyId: string): void;
  addDiveParty(): void;
  rememberDivePartyAndReturn(): void;
  launchParties(partyIds?: readonly string[]): void;
  focusWatchParty(partyId: string): void;
  leaveFight(): void;
  resumeGuildDive(index: number): void;
  returnGuildDive(index: number): void;
  startTrial(location: PageLocation): void;
  selectMember(index: number): void;
  showEnemyHelp(kind: EnemyKind, seat: number, count: number, name?: string, reach?: ReachMark | null): void;
  moveFormationTo(seat: number): void;
  applyArenaExample(index: number): void;
  reviewScene(atSec: number): void;
  activeMember(index: number): GuildMember | null;
  setSpeed(next: Speed): void;
  skipToResult(): void;
  playClearJingle(): void;
}

export function wireButtons(w: Wiring): void {
  wireBuildRoot(w);
  wireFightRoot(w);
  wireGuildRoot(w);
  wireTopMenu();
  wireSoundMenu();
  wireControlSounds();
}

// The screen actions menu on a phone held upright: a press on the ellipsis opens it under the top band, and a press
// outside, the sound button, Escape or a change of screen puts it away.
function closeTopMenu(): void {
  $('glApp').classList.remove('top-menu-open');
  $<HTMLButtonElement>('glTopMenuButton').setAttribute('aria-expanded', 'false');
}

function toggleTopMenu(): void {
  const open = !$('glApp').classList.contains('top-menu-open');
  closeFightInfo();
  setSoundMenuOpen(false);
  $('glApp').classList.toggle('top-menu-open', open);
  $<HTMLButtonElement>('glTopMenuButton').setAttribute('aria-expanded', String(open));
}

// A click outside the upright screen actions menu or the sound popup puts it away at the capture step, so the press
// still reaches its own button and a press inside either panel leaves it open.
function closeMenusOnOutsideClick(event: MouseEvent): void {
  const target = event.target as HTMLElement | null;
  if (!target) return;
  if (
    $('glApp').classList.contains('top-menu-open') &&
    !target.closest('#glTopMenu') &&
    !target.closest('#glTopMenuButton')
  ) {
    closeTopMenu();
  }
  if (!$('glSoundMenu').hidden && !target.closest('#glSoundMenu') && !target.closest('#glSoundButton')) {
    setSoundMenuOpen(false);
  }
}

function wireTopMenu(): void {
  $<HTMLButtonElement>('glTopMenuButton').addEventListener('click', toggleTopMenu);
  document.addEventListener('click', closeMenusOnOutsideClick, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeTopMenu();
  });
}

// The build screen's own choices, its board and the buttons that open or leave it.
function wireBuildRoot(w: Wiring): void {
  $<HTMLSelectElement>('glDungeon').addEventListener('change', () => {
    pageData().dungeon = $<HTMLSelectElement>('glDungeon').value as PageLocation;
    if (w.isArenaMode()) setArenaMatch(Math.min(guildArena().cleared, ARENA_MATCHES.length - 1));
    w.changed();
    w.renderLocation();
    renderRetreat(w.changed);
  });
  $<HTMLSelectElement>('glEncounter').addEventListener('change', () => {
    pageData().encounter = $<HTMLSelectElement>('glEncounter').value as EncounterId;
    w.changed();
    w.renderBuildScreen();
  });
  $<HTMLSelectElement>('glLevel').addEventListener('change', () => {
    pageData().level = Number($<HTMLSelectElement>('glLevel').value) || 1;
    w.changed();
  });
  $<HTMLButtonElement>('glLoadPreset').addEventListener('click', () => {
    const preset = $<HTMLSelectElement>('glPreset').value as LogicId;
    pageData().rules = presetRules(preset);
    w.changed();
    w.renderParty();
  });
  $<HTMLButtonElement>('glFight').addEventListener('click', () => w.enterFight());
  $<HTMLButtonElement>('glRememberParty').addEventListener('click', () => w.rememberDivePartyAndReturn());
  $<HTMLButtonElement>('glTestRun').addEventListener('click', () => runArenaTestRun(w.batchInput()));
  $<HTMLButtonElement>('glBackToGuild').addEventListener('click', () => w.leaveFight());
  $('glBuildFaces').addEventListener('click', event => {
    const face = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-member-index]');
    if (!face) return;
    openBuildSheet();
    w.selectMember(Number(face.dataset.memberIndex));
  });
  $('glDivePicks').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dive-pick]');
    if (!button) return;
    toggleDivePick(button.dataset.divePick ?? '', {
      selectedId: w.activeMember(selectedMemberIndex())?.id ?? null,
      diving: w.currentGuildDive() !== null,
      refresh: () => {
        w.clampSelection();
        w.renderBuildScreen();
      },
    });
  });
  $('glDungeonFloors').addEventListener('click', event => {
    const chip = (event.target as HTMLElement).closest<HTMLElement>('[data-dive-floor]');
    if (!chip || chip.hasAttribute('disabled') || chip.dataset.omen) return;
    if (!w.isDungeonMode() || w.currentGuildDive()) return;
    setDiveFloorView(Number(chip.dataset.diveFloor) || 0);
    w.renderBuildScreen();
  });
  $('glBoard').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const seat = target.closest<HTMLElement>('[data-form-seat]');
    if (seat) {
      w.moveFormationTo(Number(seat.dataset.formSeat));
      return;
    }
    const enemy = target.closest<HTMLElement>('[data-enemy-kind]');
    if (enemy) {
      const kind = enemy.dataset.enemyKind as EnemyKind;
      const reach =
        enemy.dataset.reach === 'reach' || enemy.dataset.reach === 'out' || enemy.dataset.reach === 'air'
          ? (enemy.dataset.reach as ReachMark)
          : null;
      openBuildSheet();
      w.showEnemyHelp(
        kind,
        Number(enemy.dataset.seat),
        Number(enemy.dataset.count) || 1,
        enemy.dataset.enemyName,
        reach,
      );
      return;
    }
    const token = target.closest<HTMLElement>('[data-member-index]');
    if (!token) return;
    openBuildSheet();
    w.selectMember(Number(token.dataset.memberIndex));
  });
  // Reaching for the build panel puts the reveal away, so the new part does not cover the rows it goes into.
  $('glParty').addEventListener('pointerdown', closeRewardReveal);
  $('glParty').addEventListener('focusin', closeRewardReveal);
}

// The fight screen's top bar, its playback buttons, its sound and speed, and the two result frames.
function wireFightRoot(w: Wiring): void {
  $('glHomeLink').addEventListener('click', event => {
    if (w.battleInProgress() && !window.confirm(t('app.backConfirm'))) event.preventDefault();
  });
  $<HTMLButtonElement>('glNext').addEventListener('click', () => w.openNextArenaMatch());
  $<HTMLButtonElement>('glAgain').addEventListener('click', () => w.replayRun());
  $<HTMLButtonElement>('glRebuild').addEventListener('click', () => w.openBuild());
  $<HTMLButtonElement>('glGuildReturn').addEventListener('click', () => w.openGuild());
  $<HTMLButtonElement>('glBatch').addEventListener('click', () => runBatch(w.batchInput()));
  $<HTMLButtonElement>('glFightInfoButton').addEventListener('click', toggleFightInfo);
  $<HTMLButtonElement>('glFightInfoClose').addEventListener('click', closeFightInfo);
  $('glFightSubtabs').addEventListener('click', event => {
    const tab = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-fight-tab]');
    if (tab) showFightTab(tab.dataset.fightTab === 'log' ? 'log' : 'party');
  });
  document.querySelectorAll<HTMLButtonElement>('[data-speed]').forEach(button => {
    button.addEventListener('click', () => w.setSpeed(parseSpeed(button.dataset.speed)));
  });
  $<HTMLButtonElement>('glSkipToResult').addEventListener('click', () => w.skipToResult());
  $('glResult').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (target.closest('.result-close')) {
      closeResultFrame($('glResult'));
      return;
    }
    const scene = target.closest<HTMLButtonElement>('[data-result-scene]');
    if (scene) {
      w.reviewScene(Number(scene.dataset.sceneSec) || 0);
      return;
    }
    const next = target.closest<HTMLButtonElement>('[data-result-next]');
    if (next) {
      followGo(w, next);
      return;
    }
    if (target.closest<HTMLButtonElement>('[data-result-trial]')) {
      w.openBuild();
      $('glBuild').classList.add('sheet-open');
      runArenaTestRun(w.batchInput());
      return;
    }
    const build = target.closest<HTMLButtonElement>('[data-build-example]');
    if (build) w.applyArenaExample(Number(build.dataset.buildExample));
  });
  $('glDiveResult').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    if (target.closest('.result-close')) {
      closeResultFrame($('glDiveResult'));
      return;
    }
    const scene = target.closest<HTMLButtonElement>('[data-result-scene]');
    if (scene) {
      w.reviewScene(Number(scene.dataset.sceneSec) || 0);
      return;
    }
    const next = target.closest<HTMLButtonElement>('[data-result-next]');
    if (next) followGo(w, next);
  });
  $<HTMLButtonElement>('glResultReopen').addEventListener('click', reopenResultFrame);
}

// The guild's tabs and the four lists behind them, the trial and the clear screen.
function wireGuildRoot(w: Wiring): void {
  wireGuildTabs(w.guildPanes);
  wireGuildDetails(w);
  $('glHome').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-home-go]');
    if (button) followGo(w, button);
  });
  $('glLeagues').addEventListener('click', event => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-league]');
    if (!button) return;
    w.showLeagueMatches(button.dataset.league ?? '');
  });
  $('glLeagueMatches').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const go = target.closest<HTMLButtonElement>('[data-match-go]');
    if (go) {
      const index = Number(go.dataset.matchGo);
      const detail = leagueDetail();
      if (!detail || !arenaMatchOpen(guildArena().cleared, index)) return;
      w.openLeagueMatch(detail, index);
      return;
    }
    const match = target.closest<HTMLButtonElement>('[data-match]');
    if (match) {
      const index = Number(match.dataset.match);
      const detail = leagueDetail();
      if (!detail || !arenaMatchOpen(guildArena().cleared, index)) return;
      w.openLeagueMatch(detail, index);
      return;
    }
    if (target.closest('[data-reset-yes]')) {
      resetArena(w.resetBattle, w.renderLocation);
      return;
    }
    if (target.closest('[data-reset-no]')) {
      setResetConfirming(false);
      renderLeagueMatches();
      return;
    }
    if (target.closest('#glArenaReset')) {
      setResetConfirming(true);
      renderLeagueMatches();
    }
  });
  $('glDungeons').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const resume = target.closest<HTMLButtonElement>('[data-dive-resume]');
    if (resume) {
      w.resumeGuildDive(Number(resume.dataset.diveResume));
      return;
    }
    const back = target.closest<HTMLButtonElement>('[data-dive-return]');
    if (back) {
      w.returnGuildDive(Number(back.dataset.diveReturn));
      return;
    }
    const add = target.closest<HTMLButtonElement>('[data-party-add]');
    if (add) {
      w.addDiveParty();
      return;
    }
    const all = target.closest<HTMLButtonElement>('[data-party-launch-all]');
    if (all) {
      w.launchParties();
      return;
    }
    const launch = target.closest<HTMLButtonElement>('[data-party-launch]');
    if (launch) {
      w.launchParties([launch.dataset.partyLaunch ?? '']);
      return;
    }
    const edit = target.closest<HTMLButtonElement>('[data-party-edit]');
    if (edit) {
      w.openDiveParty(edit.dataset.partyEdit ?? '');
      return;
    }
    const rescue = target.closest<HTMLButtonElement>('[data-dungeon-rescue]');
    if (rescue) {
      w.openDungeonDeparture(rescue.dataset.dungeonRescue as DungeonId, true);
      return;
    }
    const rescueOrder = target.closest<HTMLButtonElement>('[data-dungeon-rescue-order]');
    if (rescueOrder) {
      w.openGuildTab('reception');
      return;
    }
    const go = target.closest<HTMLButtonElement>('[data-dungeon-go]');
    if (go) w.openDungeonDeparture(go.dataset.dungeonGo as DungeonId, false);
  });
  $('glWatch').addEventListener('click', event => {
    const card = (event.target as HTMLElement).closest<HTMLElement>('[data-watch-party]');
    if (card) w.focusWatchParty(card.dataset.watchParty ?? '');
  });
  $('glDiveStates').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const resume = target.closest<HTMLButtonElement>('[data-dive-resume]');
    if (resume) {
      w.resumeGuildDive(Number(resume.dataset.diveResume));
      return;
    }
    const back = target.closest<HTMLButtonElement>('[data-dive-return]');
    if (back) w.returnGuildDive(Number(back.dataset.diveReturn));
  });
  $('glRoster').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const open = target.closest<HTMLButtonElement>('[data-roster-open]');
    if (open) {
      openRosterDetail(open.dataset.rosterOpen ?? '');
      renderGuild(w.guildPanes);
      if (open.dataset.rosterEquipMark !== undefined) revealRosterEquipment();
      return;
    }
    const revive = target.closest<HTMLButtonElement>('[data-revive]');
    if (revive) {
      reviveGuildMember(revive.dataset.revive ?? '', () => renderGuild(w.guildPanes));
      return;
    }
    const dismiss = target.closest<HTMLButtonElement>('[data-dismiss]');
    if (dismiss) {
      dismissRosterMember(dismiss.dataset.dismiss ?? '', () => renderGuild(w.guildPanes));
      return;
    }
    const retire = target.closest<HTMLButtonElement>('[data-retire]');
    if (retire) {
      retireRosterMember(retire.dataset.retire ?? '', () => renderGuild(w.guildPanes));
      return;
    }
    const teach = target.closest<HTMLButtonElement>('[data-roster-make-teacher]');
    if (teach) {
      const result = makeTeacherFromRoster(teach.dataset.rosterMakeTeacher ?? '', () => renderGuild(w.guildPanes));
      w.openGuildTab('facilities');
      if (result === 'training') {
        document
          .querySelector<HTMLElement>('#glFacilities [data-facility="training"]')
          ?.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    }
  });
  $('glReception').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const refresh = () => renderGuild(w.guildPanes);
    const open = target.closest<HTMLButtonElement>('[data-scout-open]');
    if (open) {
      openScoutDetail(open.dataset.scoutOpen ?? '');
      refresh();
      return;
    }
    const detailHire = target.closest<HTMLButtonElement>('[data-scout-detail-hire]');
    if (detailHire) {
      hireReceptionScout(detailHire.dataset.scoutDetailHire ?? '', refresh);
      return;
    }
    const hire = target.closest<HTMLButtonElement>('[data-scout-hire]');
    if (hire) {
      hireReceptionScout(hire.dataset.scoutHire ?? '', refresh);
      return;
    }
    const rescueSelf = target.closest<HTMLButtonElement>('[data-rescue-self]');
    if (rescueSelf) {
      w.openDungeonDeparture(rescueSelf.dataset.dungeon as DungeonId, true, Number(rescueSelf.dataset.floor));
      return;
    }
    const rescue = target.closest<HTMLButtonElement>('[data-rescue-request]');
    if (rescue) {
      requestReceptionRescue(rescue.dataset.dungeon as DungeonId, Number(rescue.dataset.floor), refresh);
    }
  });
  $('glFacilities').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const refresh = () => renderGuild(w.guildPanes);
    const openMember = target.closest<HTMLButtonElement>('[data-facility-open-member]');
    if (openMember) {
      openRosterDetail(openMember.dataset.facilityOpenMember ?? '');
      refresh();
      return;
    }
    const build = target.closest<HTMLButtonElement>('[data-facility-build]');
    if (build) {
      buildGuildFacility(build.dataset.facilityBuild as FacilityKind, refresh);
      return;
    }
    const pickTeacher = target.closest<HTMLButtonElement>('[data-facility-pick-teacher]');
    if (pickTeacher) {
      chooseFacilityTeacher(
        Number(pickTeacher.dataset.facilitySlot),
        pickTeacher.dataset.facilityPickTeacher ?? '',
        refresh,
      );
      return;
    }
    const pickApprentice = target.closest<HTMLButtonElement>('[data-facility-pick-apprentice]');
    if (pickApprentice) {
      chooseFacilityApprentice(
        Number(pickApprentice.dataset.facilitySlot),
        pickApprentice.dataset.facilityPickApprentice ?? '',
        refresh,
      );
      return;
    }
    const inherit = target.closest<HTMLButtonElement>('[data-facility-inherit-kind]');
    if (inherit) {
      const board = inherit.closest<HTMLElement>('.facility-inheritance-board');
      chooseFacilityInheritance(
        Number(inherit.dataset.facilitySlot),
        board?.dataset.facilityInheritApprentice ?? '',
        inherit.dataset.facilityInheritKind as InheritanceKind,
        inherit.dataset.facilityInheritSkill as ActionKind | undefined,
        refresh,
      );
      return;
    }
    const clearTeacher = target.closest<HTMLButtonElement>('[data-facility-clear-teacher]');
    if (clearTeacher) {
      clearFacilityTeacher(Number(clearTeacher.dataset.facilitySlot), refresh);
      return;
    }
    const clearApprentice = target.closest<HTMLButtonElement>('[data-facility-clear-apprentice]');
    if (clearApprentice) {
      clearFacilityApprentice(Number(clearApprentice.dataset.facilitySlot), refresh);
      return;
    }
    const teacher = target.closest<HTMLElement>('[data-facility-teacher]');
    if (teacher) {
      if (teacher.querySelector<HTMLButtonElement>('.facility-place-toggle')?.disabled) return;
      toggleFacilityPicker('teacher', Number(teacher.dataset.facilityTeacher), refresh);
      return;
    }
    const apprentice = target.closest<HTMLElement>('[data-facility-apprentice]');
    if (apprentice) {
      if (apprentice.querySelector<HTMLButtonElement>('.facility-place-toggle')?.disabled) return;
      toggleFacilityPicker('apprentice', Number(apprentice.dataset.facilityApprentice), refresh);
    }
  });
  $('glArchive').addEventListener('click', event => {
    const openMember = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-facility-open-member]');
    if (!openMember) return;
    openRosterDetail(openMember.dataset.facilityOpenMember ?? '');
    renderGuild(w.guildPanes);
  });
  $('glShop').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const refresh = () => renderGuild(w.guildPanes);
    const buy = target.closest<HTMLButtonElement>('[data-shop-buy]');
    if (buy) {
      buyShopItem(buy.dataset.shopBuy ?? '', refresh);
      return;
    }
    const sell = target.closest<HTMLButtonElement>('[data-shop-sell]');
    if (sell) {
      sellShopItem(sell.dataset.shopSell ?? '', refresh);
      return;
    }
    const equip = target.closest<HTMLButtonElement>('[data-shop-equip]');
    if (equip) {
      toggleShopEquip(
        equip.dataset.shopEquip ?? '',
        equip.dataset.shopEquipSource === 'warehouse' ? 'warehouse' : 'stock',
        Number(equip.dataset.shopEquipIndex ?? 0),
        refresh,
      );
      return;
    }
    const pick = target.closest<HTMLButtonElement>('[data-shop-equip-member]');
    if (pick) {
      equipShopItem(pick.dataset.shopEquipItem ?? '', pick.dataset.shopEquipMember ?? '', refresh);
    }
  });
  $<HTMLButtonElement>('glTrialSingle').addEventListener('click', () => w.startTrial('single'));
  $<HTMLButtonElement>('glClearRecord').addEventListener('click', () => openClear(w.playClearJingle));
  $<HTMLButtonElement>('glClearClose').addEventListener('click', () => closeClear(w.openGuild));
}

// The member detail's controls and the short presses beside a reason, from whichever guild panel holds them.
function wireGuildDetails(w: Wiring): void {
  const refresh = (): void => renderGuild(w.guildPanes);
  $('glGuild').addEventListener('click', event => {
    const target = event.target as HTMLElement;
    const reason = target.closest<HTMLButtonElement>('[data-reason-go]');
    if (reason) {
      const go = reason.dataset.reasonGo;
      if (go === 'teacherSlot') {
        openFacilityTeacherPicker(Number(reason.dataset.reasonSlot), refresh);
        return;
      }
      if (go === 'warRoom' || go === 'barracks') {
        closeRosterDetail();
        w.openGuildTab('facilities');
        document
          .querySelector<HTMLElement>(`#glFacilities [data-facility="${go}"]`)
          ?.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
      if (go === 'dungeons') {
        closeRosterDetail();
        w.openGuildTab('dungeons');
      }
      return;
    }
    const close = target.closest<HTMLButtonElement>('[data-roster-detail-close]');
    if (close) {
      closeRosterDetail();
      refresh();
      return;
    }
    const skill = target.closest<HTMLButtonElement>('[data-roster-skill]');
    if (skill) {
      chooseRosterSkill(skill.dataset.rosterSkill as ActionKind);
      refresh();
      return;
    }
    const equipSlot = target.closest<HTMLButtonElement>('[data-roster-equip-slot]');
    if (equipSlot) {
      toggleRosterEquipmentSlot(equipSlot.dataset.rosterEquipSlot as EquipmentSlot);
      refresh();
      return;
    }
    const equipItemButton = target.closest<HTMLButtonElement>('[data-roster-equip-item]');
    if (equipItemButton) {
      equipRosterItem(
        equipItemButton.dataset.rosterEquipMember ?? '',
        equipItemButton.dataset.rosterEquipItem ?? '',
        refresh,
      );
      return;
    }
    const unequip = target.closest<HTMLButtonElement>('[data-roster-unequip]');
    if (unequip) {
      unequipRosterItem(
        unequip.dataset.rosterEquipMember ?? '',
        unequip.dataset.rosterUnequip as EquipmentSlot,
        refresh,
      );
      return;
    }
    const goShop = target.closest<HTMLButtonElement>('[data-roster-go-shop]');
    if (goShop) {
      closeRosterDetail();
      w.openGuildTab('shop');
    }
  });
}

// Where a card's button goes: the home screen and the result frame's second button carry the same way in.
function followGo(w: Wiring, button: HTMLButtonElement): void {
  const go = button.dataset.homeGo;
  if (button.dataset.homeNotice === 'training') dismissTrainingNotice();
  if (go === 'home') {
    w.openGuildHome();
    return;
  }
  if (go === 'dungeon') {
    const rescue = button.dataset.homeRescue;
    w.openDungeonDeparture(
      button.dataset.homeDungeon as DungeonId,
      rescue !== undefined,
      rescue !== undefined ? Number(rescue) : undefined,
    );
    return;
  }
  if (go === 'match') {
    w.openLeagueMatch(button.dataset.homeLeague ?? '', Number(button.dataset.homeMatch));
    return;
  }
  if (go === 'dive') {
    w.resumeGuildDive(Number(button.dataset.homeDive));
    return;
  }
  if (go === 'member') {
    openRosterDetail(button.dataset.homeMember ?? '');
    w.openGuildTab('roster');
    return;
  }
  if (go === 'reception' || go === 'roster' || go === 'dungeons' || go === 'facilities') w.openGuildTab(go as GuildTab);
}

// The sound menu: the button that opens it and the three settings.
function wireSoundMenu(): void {
  $<HTMLButtonElement>('glSoundButton').addEventListener('click', () => {
    closeTopMenu();
    toggleSoundMenu(closeFightInfo);
  });
  $<HTMLInputElement>('glSfxVolume').addEventListener('input', () => {
    pageData().settings.sfx = Number($<HTMLInputElement>('glSfxVolume').value);
    applySoundSettings();
    showSoundValues();
  });
  $<HTMLInputElement>('glSfxVolume').addEventListener('change', saveSoundSettings);
  $<HTMLInputElement>('glBgmVolume').addEventListener('input', () => {
    pageData().settings.bgm = Number($<HTMLInputElement>('glBgmVolume').value);
    applySoundSettings();
    showSoundValues();
  });
  $<HTMLInputElement>('glBgmVolume').addEventListener('change', saveSoundSettings);
  $<HTMLInputElement>('glMute').addEventListener('change', () => {
    pageData().settings.muted = $<HTMLInputElement>('glMute').checked;
    applySoundSettings();
    renderMuteState();
    saveSoundSettings();
  });
}

// The game's own buttons speak: a tab, a chip, a row's up or down, and the other buttons share one tick.
function wireControlSounds(): void {
  document.addEventListener(
    'click',
    event => {
      const target = event.target as HTMLElement | null;
      if (!target) return;
      const element = target.closest<HTMLElement>('button, a, select');
      if (!element) return;
      if (element.matches(':disabled')) return;
      if (element.matches('.rule-move')) return; // moveRuleOrder answers with the row's own tick
      const name = element.matches('[data-guild-tab], [data-guild-parent]')
        ? 'gl.tab'
        : element.matches('.fight-chip, .rule-word, .gl-chip')
          ? 'gl.chip'
          : 'gl.button';
      sfx(name, SFX_GAP[name]);
    },
    true,
  );
  // Reaching for a control that cannot be pressed still answers with a dull tick.
  document.addEventListener(
    'pointerdown',
    event => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('button:disabled')) sfx('gl.disabled', SFX_GAP['gl.disabled']);
    },
    true,
  );
}
