// The fight's playback: the run on screen, the wait before each step, the seed, the names beside the stage, the counts
// and the chip lights. The page creates the run for the mode and settles it when it ends; this class steps it, plays its
// sounds and owns every timer the playback uses, so the page keeps no playback state of its own.
import { sfx } from '@engine/audio/index.ts';
import { SFX_GAP, playSfx, stopCast } from '../../data/sfx.ts';
import { BATTLE_TUNE } from '../../data/tune.ts';
import { VIEW_TUNE } from '../../data/view.ts';
import { stepBattle, type BattleEvent, type BattleRun, type Combatant } from '../../logic/battle.ts';
import { battleSfxCues, playSfxCues, type SfxActor } from '../../logic/sfx.ts';
import { emptyTally, tallyInto, type BattleTally } from '../../logic/tally.ts';

export type Speed = number | 'instant';

// The steps the page takes while the session plays: naming a unit, drawing, logging a step, playing the stage and
// settling a finished run. The session calls them; the page reads the session for the names and counts.
export interface FightSessionHooks {
  // The name a unit goes by on the stage and in the log.
  label(unit: Combatant, run: BattleRun): string;
  // The rule counts of the party, one per member, for the empty tally.
  activeRows(): readonly number[];
  // The counts changed: the build rows read the session's shown counts.
  hitsChanged(): void;
  // Draw the stage and the member cards for a run.
  draw(run: BattleRun): void;
  // Draw only the member cards, after a count or a glow changed.
  drawSeats(run: BattleRun): void;
  // Move the stage's frame on, a canvas update with no redraw.
  updateStage(run: BattleRun): void;
  // Let the stage play the step's effects.
  playStage(run: BattleRun, animate: boolean): void;
  // Add one event to the log, and flash the rule that held when the step is animated.
  logEvent(event: BattleEvent, labels: ReadonlyMap<string, string>, animate: boolean): void;
  // The step's events are in: keep the log at its newest line.
  logged(): void;
  // The run ended: settle it as the mode does.
  settle(run: BattleRun): void;
}

// A speed from a button's data value: a positive multiplier, or "instant".
export function parseSpeed(value: string | undefined): Speed {
  if (value === 'instant') return 'instant';
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 1;
}

// A seed from the clock, for a battle or a batch that starts now.
export function randomSeed(): number {
  return (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
}

// The wait before the next step: one battle step over the speed, plus the slow after a fall. A provisional (仮) value.
export function stepDelayMs(speed: Speed, extraSec = 0): number {
  const multiplier = speed === 'instant' ? 1 : speed;
  return (BATTLE_TUNE.dt * 1000) / multiplier + extraSec * 1000;
}

// The speed from which every other step leaves out a move sound. A provisional (仮) value.
const MOVE_SOUND_MIN_SPEED = 4;

// At 4x and faster, every other step leaves out a takeoff or landing sound, so they do not pile up. A provisional (仮)
// rule.
export function skipMoveSound(speed: Speed, steps: number): boolean {
  return speed !== 'instant' && speed >= MOVE_SOUND_MIN_SPEED && steps % 2 === 1;
}

export class FightSession {
  private currentSpeed: Speed = 1;
  private currentRun: BattleRun | null = null;
  // The run the last battle or floor left. The member cards keep its last HP and rule counts after the fight ends,
  // until the next battle begins.
  private previousRun: BattleRun | null = null;
  private timer: number | null = null;
  private flashTimer: number | null = null;
  private flashTarget: HTMLElement | null = null;
  private seed: number | null = null;
  // The seed a test gives the next battle. A page never sets it; the battle takes it once and then draws its own.
  private nextSeedForTest: number | null = null;
  private labels = new Map<string, string>();
  // The rule each member last fired, kept beside its card until the next action replaces it.
  private lastRules = new Map<string, number | null>();
  // How often each rule held in the battle being fought, then in the last one shown.
  private tally: BattleTally | null = null;
  private shown: (BattleTally & { average: boolean }) | null = null;
  // The plan chip that just moved stays lit across the seat redraws. The key is the member index and the rule slot; the
  // value is the time it stops. The left line follows the member, even when no rule held.
  private chipGlows = new Map<string, number>();
  private actGlows = new Map<number, number>();
  private actEvents = new Map<number, BattleEvent>();
  private glowTimer: number | null = null;

  constructor(private readonly hooks: FightSessionHooks) {}

  get speed(): Speed {
    return this.currentSpeed;
  }

  get run(): BattleRun | null {
    return this.currentRun;
  }

  get lastRun(): BattleRun | null {
    return this.previousRun;
  }

  // The seed the next battle starts from. Null until a battle has drawn one.
  get lastSeed(): number | null {
    return this.seed;
  }

  get shownHits(): (BattleTally & { average: boolean }) | null {
    return this.shown;
  }

  // The counts the member cards show while the battle runs.
  get hits(): BattleTally | null {
    return this.tally;
  }

  get names(): ReadonlyMap<string, string> {
    return this.labels;
  }

  setSpeed(next: Speed): void {
    this.currentSpeed = next;
  }

  // Resume a dive at the seed its save already holds.
  restoreSeed(seed: number): void {
    this.seed = seed;
  }

  // A test decides the seed the next battle starts from. Not used by the game itself.
  setNextSeedForTest(seed: number | null): void {
    this.nextSeedForTest = seed === null ? null : seed >>> 0;
  }

  // The seed a battle starts from: the one a test gave, or one drawn now. A replay keeps the last seed.
  takeSeed(newSeed: boolean): number {
    if (newSeed || this.seed === null) this.seed = this.drawSeed();
    return this.seed;
  }

  // Start a battle: draw the run on the stage with an empty tally and no light left from the last one.
  begin(run: BattleRun): void {
    this.stopTimer();
    this.previousRun = null;
    this.tally = emptyTally(this.hooks.activeRows());
    this.shown = null;
    this.clearGlow();
    this.hooks.hitsChanged();
    this.showRun(run);
  }

  // Put a reviewed run on the stage from just before a past moment: step it without drawing or logging until the
  // review start, then draw its state so the timer can play the rest with the usual speed.
  beginReview(run: BattleRun, fromSec: number): void {
    this.stopTimer();
    this.previousRun = null;
    this.tally = emptyTally(this.hooks.activeRows());
    this.shown = null;
    this.clearGlow();
    this.currentRun = run;
    this.labels = new Map();
    this.lastRules = new Map();
    for (const unit of [...run.allies, ...run.enemies]) this.labels.set(unit.id, this.hooks.label(unit, run));
    const allyIds = new Set(run.allies.map(unit => unit.id));
    while (!run.done && run.steps * run.tune.dt < fromSec) {
      stepBattle(run);
      if (this.tally) tallyInto(this.tally, run.events);
      for (const event of run.events) if (allyIds.has(event.actorId)) this.lastRules.set(event.actorId, event.rule);
    }
    this.hooks.hitsChanged();
    this.hooks.draw(run);
  }

  // Put a run on the stage without touching the counts, for the next floor of an instant dive.
  showRun(run: BattleRun): void {
    this.currentRun = run;
    this.labels = new Map();
    this.lastRules = new Map();
    for (const unit of [...run.allies, ...run.enemies]) this.labels.set(unit.id, this.hooks.label(unit, run));
    this.hooks.draw(run);
  }

  // One step on the timer lateness: the run advances, its events land and the next step waits.
  tick(extraSec = 0): void {
    this.stopTimer();
    const run = this.currentRun;
    if (!run || run.done) return;
    this.timer = window.setTimeout(
      () => {
        this.timer = null;
        const active = this.currentRun;
        if (!active || active.done) return;
        const wasAlive = livingIds(active);
        const wasAirborne = airborneIds(active);
        const wasCasting = castingIds(active);
        stepBattle(active);
        this.hooks.updateStage(active);
        const fell = [...wasAlive].some(id => !isAlive(active, id));
        this.applyEvents(active, true);
        this.playStepSounds(active, wasAlive, wasAirborne, wasCasting);
        if (active.done) this.hooks.settle(active);
        else this.tick(fell ? VIEW_TUNE.downSlowSec : 0);
      },
      stepDelayMs(this.currentSpeed, extraSec),
    );
  }

  // Run the battle to its end in one go, with no motion between the steps, then settle it.
  finish(): void {
    const run = this.currentRun;
    if (!run) return;
    this.stopTimer();
    this.runToEnd(run);
    this.hooks.updateStage(run);
    this.hooks.drawSeats(run);
    this.hooks.settle(run);
    this.currentRun = null;
  }

  // Step a run to its end with no motion. The page calls it for each floor of an instant dive and settles the floor.
  runToEnd(run: BattleRun | null = this.currentRun): void {
    if (!run) return;
    while (!run.done) {
      stepBattle(run);
      this.applyEvents(run, false);
    }
    this.previousRun = run;
  }

  // The run is over and the page took what it needs: the next floor starts from a clean run.
  dropRun(): void {
    this.currentRun = null;
  }

  // Freeze the battle's counts for the build rows. The cards keep reading the live tally until the next battle.
  publishHits(): void {
    this.shown = this.tally ? { hits: this.tally.hits, misses: this.tally.misses, average: false } : null;
  }

  // The hundred-run averages, shown in place of one battle's counts.
  showAverage(hits: number[][], misses: number[][]): void {
    this.shown = { hits, misses, average: true };
    this.tally = null;
  }

  clearHits(): void {
    this.tally = null;
    this.shown = null;
  }

  // The rule each member last fired, for the badge on its card.
  lastRuleAt(actorId: string): number | null | undefined {
    return this.lastRules.get(actorId);
  }

  chipLit(memberIndex: number, slotIndex: number): boolean {
    const until = this.chipGlows.get(`${memberIndex}:${slotIndex}`);
    return until !== undefined && until > performance.now();
  }

  memberActing(memberIndex: number): boolean {
    const until = this.actGlows.get(memberIndex);
    return until !== undefined && until > performance.now();
  }

  // The event that lit the member's card while the light is on, for the watch screen's action words.
  actingEvent(memberIndex: number): BattleEvent | null {
    return this.memberActing(memberIndex) ? (this.actEvents.get(memberIndex) ?? null) : null;
  }

  // Light one element for the rule flash's length. A second flash puts the first out.
  flash(target: HTMLElement, seconds: number): void {
    this.clearFlash();
    target.classList.add('flash');
    target.style.animationDuration = `${seconds}s`;
    this.flashTarget = target;
    this.flashTimer = window.setTimeout(() => {
      target.classList.remove('flash');
      this.flashTarget = null;
      this.flashTimer = null;
    }, seconds * 1000);
  }

  clearFlash(): void {
    if (this.flashTimer !== null) {
      window.clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    if (this.flashTarget) {
      this.flashTarget.classList.remove('flash');
      this.flashTarget = null;
    }
  }

  // A wait between two floors or before a result runs on the playback's own timer, so a reset stops it too.
  wait(ms: number, run: () => void): void {
    this.stopTimer();
    this.timer = window.setTimeout(() => {
      this.timer = null;
      run();
    }, ms);
  }

  stopTimer(): void {
    if (this.timer === null) return;
    window.clearTimeout(this.timer);
    this.timer = null;
  }

  // Is a run playing: one is on the stage and has not finished.
  inProgress(): boolean {
    return this.currentRun !== null && !this.currentRun.done;
  }

  // 片付け: stop every timer the playback owns and forget the run, its names, counts and light. Keeping the shown
  // counts leaves the last battle's marks on the build screen until the next battle begins.
  clear(keepShown = false): void {
    this.stopTimer();
    this.currentRun = null;
    this.previousRun = null;
    this.tally = null;
    if (!keepShown) this.shown = null;
    this.clearGlow();
    this.clearFlash();
    this.labels = new Map();
    this.lastRules = new Map();
  }

  private drawSeed(): number {
    if (this.nextSeedForTest !== null) {
      const seed = this.nextSeedForTest;
      this.nextSeedForTest = null;
      return seed;
    }
    return randomSeed();
  }

  // Count the step's rules, add its lines to the log, keep each member's last rule and light what just moved.
  private applyEvents(run: BattleRun, animate: boolean): void {
    for (const unit of [...run.allies, ...run.enemies]) {
      if (!this.labels.has(unit.id)) this.labels.set(unit.id, this.hooks.label(unit, run));
    }
    if (this.tally) tallyInto(this.tally, run.events);
    const allies = new Set(run.allies.map(unit => unit.id));
    for (const event of run.events) {
      this.hooks.logEvent(event, this.labels, animate);
      if (allies.has(event.actorId)) this.lastRules.set(event.actorId, event.rule);
    }
    if (animate) {
      for (const event of run.events) if (allies.has(event.actorId)) this.markMove(event);
      // Redraw after the tally so the chips show this step's counts, then light the row that just moved.
      this.hooks.drawSeats(run);
    }
    this.hooks.playStage(run, animate);
    if (run.events.length) this.hooks.logged();
  }

  // A moved plan lights its chip and the member's left line for the same short time as a rule row in the builder.
  private markMove(event: BattleEvent): void {
    const memberIndex = Number(event.actorId.split('-').pop());
    const until = performance.now() + VIEW_TUNE.ruleFlashSec * 1000;
    this.actGlows.set(memberIndex, until);
    this.actEvents.set(memberIndex, event);
    if (event.rule !== null) this.chipGlows.set(`${memberIndex}:${event.rule}`, until);
    if (this.glowTimer !== null) window.clearTimeout(this.glowTimer);
    this.glowTimer = window.setTimeout(() => {
      this.glowTimer = null;
      this.chipGlows = new Map();
      this.actGlows = new Map();
      this.actEvents = new Map();
      const run = this.currentRun ?? this.previousRun;
      if (run) this.hooks.drawSeats(run);
    }, VIEW_TUNE.ruleFlashSec * 1000);
  }

  private clearGlow(): void {
    if (this.glowTimer !== null) {
      window.clearTimeout(this.glowTimer);
      this.glowTimer = null;
    }
    this.chipGlows = new Map();
    this.actGlows = new Map();
    this.actEvents = new Map();
  }

  // The battle's own sounds: the events of this step, the two sides' fallen, and a flying enemy taking off or landing.
  // "instant" says nothing here; only the result's sound follows.
  private playStepSounds(
    run: BattleRun,
    beforeAlive: ReadonlySet<string>,
    beforeAirborne: ReadonlyMap<string, boolean>,
    beforeCasting: ReadonlyMap<string, boolean>,
  ): void {
    if (this.currentSpeed === 'instant') return;
    playSfxCues(
      battleSfxCues(run.events, id => actorSfxInfo(run, id), this.currentSpeed, run.steps),
      (name, gap, accent) => playSfx(name, gap, accent),
    );
    for (const enemy of run.enemies) {
      if (beforeCasting.get(enemy.id) === true && !enemy.casting) stopCast();
    }
    for (const unit of run.allies) {
      if (beforeAlive.has(unit.id) && !unit.alive) sfx('gl.allyDown', SFX_GAP['gl.allyDown']);
    }
    for (const unit of run.enemies) {
      if (beforeAlive.has(unit.id) && !unit.alive) sfx('gl.enemyDown', SFX_GAP['gl.enemyDown']);
    }
    for (const enemy of run.enemies) {
      const was = beforeAirborne.get(enemy.id);
      if (was === undefined || !enemy.alive || was === enemy.airborne) continue;
      if (skipMoveSound(this.currentSpeed, run.steps)) continue;
      const name = enemy.airborne ? 'gl.takeoff' : 'gl.land';
      sfx(name, SFX_GAP[name]);
    }
  }
}

function livingIds(run: BattleRun): Set<string> {
  const ids = new Set<string>();
  for (const unit of [...run.allies, ...run.enemies]) if (unit.alive) ids.add(unit.id);
  return ids;
}

function isAlive(run: BattleRun, id: string): boolean {
  for (const unit of [...run.allies, ...run.enemies]) if (unit.id === id) return unit.alive;
  return false;
}

function airborneIds(run: BattleRun): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const enemy of run.enemies) if (enemy.alive) map.set(enemy.id, enemy.airborne);
  return map;
}

function castingIds(run: BattleRun): Map<string, boolean> {
  const map = new Map<string, boolean>();
  for (const enemy of run.enemies) if (enemy.alive) map.set(enemy.id, enemy.casting);
  return map;
}

function actorSfxInfo(run: BattleRun, id: string): SfxActor | null {
  for (const ally of run.allies) {
    if (ally.id === id) return { attack: ally.attack, classKind: ally.classKind, side: 'ally' };
  }
  for (const enemy of run.enemies) {
    if (enemy.id === id) return { attack: enemy.attack, classKind: null, side: 'enemy' };
  }
  return null;
}
