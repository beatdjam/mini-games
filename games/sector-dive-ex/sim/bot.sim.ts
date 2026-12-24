// Bot runs for Sector Dive Extended (npm run sim): a bot (src/dev/bot.ts) plays one run per seed through the real
// game loop, stepped by hand so it goes much faster than the clock, and the outcomes are printed as a table.
// Not a test: nothing is asserted but that the runs end.
import { beforeAll, expect, test } from 'vitest';
import { commands } from 'vitest/browser';
import { createRng } from '@engine/core/index.ts';
import { isBossStage, stageInfo } from '../src/core/stages.ts';
import { levelOf, readiness, readinessScore, setDropOnly } from '../src/core/rules.ts';
import { WEAPONS, WEAPON_ORDER } from '../src/data/weapons.ts';
import { BOSS_AREA_START_TIER, PER, levelCost } from '../src/data/progress.ts';
import { fillMag, newWeapon, wDmgMul } from '../src/actors/weapons.ts';
import { normalizeWeapons } from '../src/actors/carried.ts';
import { defaultSave, devSetArcade, save, setSave } from '../src/core/save.ts';
import { devBossAreaGear, devBossAreaStart, setStartTier } from '../src/core/progress.ts';
import { devBossArea } from '../src/core/bossArea.ts';
import { activeTileGrid, tileIndex } from '@engine/world/index.ts';
import { boss, enemies } from '../src/world/entities.ts';
import { devSeed } from '../src/world/level.ts';
import { level } from '../src/world/levelState.ts';
import { player, run } from '../src/actors/player.ts';
import { startRun } from '../src/flow/run.ts';
import { goBase } from '../src/flow/home.ts';
import { buyAtBase, equipBestWeapons } from '../src/dev/climb.ts';
import { bossStarted } from '../src/flow/events.ts';
import { setRushBuild } from '../src/dev/views/bossRush.ts';
import { state } from '../src/flow/state.ts';
import { update } from '../src/flow/update.ts';
import { BOT_STYLES, createBot, setBot, setBotLevels } from '../src/dev/bot.ts';

declare const __SIM_SEEDS__: string;
declare const __SIM_DIVES__: string;
declare const __SIM_STYLE__: string;
declare const __SIM_WEAPON__: string;
declare const __SIM_LEVEL__: string;
declare const __SIM_TAG__: string;
declare const __SIM_AREA__: string;
declare const __SIM_CLIMB_TO__: string;
declare const __SIM_MODE__: string;

const DT = 1 / 60;
// A run goes on for as long as the bot gets anywhere: it is given up only when nothing has moved on for a while (no
// kill, no new floor or depth, no hurt boss), which is a bot that is stuck and not a game that is hard
const STALL_FRAMES = 60 * 60 * 8; // ... for this much game time (8 minutes)
const MAX_FRAMES = 60 * 60 * 60 * 12; // and, to be safe, after this much (12 hours)
// The page is let breathe (its timers run, the test runner hears from it) every YIELD_EVERY frames, and sooner when
// that many frames take longer than YIELD_MS: deep down a frame costs much more, and a page that does not answer for
// long loses its connection to the runner
const YIELD_EVERY = 120;
const YIELD_MS = 250;
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const stateNow = () => state as string; // a call, so TypeScript does not keep the narrowing of an earlier check
// the page's JS heap in MB (Chromium only: performance.memory is not in the standard, hence the cast); -1 elsewhere
const heapMB = (): number => {
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return mem ? Math.round(mem.usedJSHeapSize / 1e6) : -1;
};

// how many levels `bits` buys from level 0
function levelsFor(bits: number): number {
  let l = 0,
    left = bits;
  while (left >= levelCost(l)) left -= levelCost(l++);
  return l;
}
// "1-20" or "3,7,9"
function seedsOf(text: string): number[] {
  return text.split(',').flatMap(part => {
    const [a, b] = part.split('-').map(Number);
    return b === undefined ? [a!] : Array.from({ length: b - a! + 1 }, (_, n) => a! + n);
  });
}

beforeAll(async () => {
  await import('../src/main.ts');
  await sleep(300); // the start-up timers
});

// The depth a climb aims for (SIM_CLIMB_TO, 1-based). Not set (0): the dives end as they always have. Set: each seed
// keeps its save and dives again up to DIVES times, and stops when the depth is reached
const CLIMB_TO = Number(__SIM_CLIMB_TO__) || 0;
// The kinds of player to run: "all", or names of BOT_STYLES with commas between. "all" without SIM_CLIMB_TO is the
// kinds there were before the climber: the old runs' results stay as they were
const styles =
  __SIM_STYLE__ === 'all'
    ? Object.keys(BOT_STYLES).filter(name => CLIMB_TO > 0 || !name.startsWith('climber'))
    : __SIM_STYLE__.split(',');
// One weapon at a time (SIM_WEAPON: names of WEAPONS with commas between, or "all"): the player starts with that
// weapon alone and every drop of the run is that weapon, so the weapons are compared with the same luck in rarity
// and upgrades. Not set: the game as it is
const only: (string | null)[] = !__SIM_WEAPON__
  ? [null]
  : __SIM_WEAPON__ === 'all'
    ? WEAPON_ORDER
    : __SIM_WEAPON__.split(',');
const cases = styles.flatMap(style =>
  only.map(weapon => ({ style, weapon, name: weapon ? `${style}@${weapon}` : style })),
);
// Dives in a row (SIM_DIVES=n): each seed keeps one save for n dives, as a player who dies and goes again from the last
// milestone passed. Between dives the save's bits go on levels at the base (the same picks as at the terminals:
// nextPoint) and the dive starts from the deepest start open. Not set (1): every dive from a new save
const DIVES = Math.max(1, Number(__SIM_DIVES__) || 1);
const AREA = __SIM_AREA__ === 'on';
// ARCADE's rules (SIM_MODE=arcade): every dive from DEPTH 1 with nothing carried over, the boss area at DEPTH 9 and the
// dive over at TITAN (end 'clear'). Run it with the climber, the one kind that goes on to TITAN (the hall has no way home)
const ARCADE = __SIM_MODE__ === 'arcade';
type Row = Record<string, string | number>;
const summary: Row[] = [];
const tsv = (rows: Row[]): string => {
  const cols = Object.keys(rows[0]!);
  return [cols.join('\t'), ...rows.map(r => cols.map(c => r[c]).join('\t'))].join('\n') + '\n';
};
const mean = (v: number[]): number => v.reduce((a, b) => a + b, 0) / v.length;
const median = (v: number[]): number => [...v].sort((a, b) => a - b)[Math.floor((v.length - 1) / 2)]!;
// the most common of some words, as "word×n", the commonest first
function tally(words: string[], top: number): string {
  const n = new Map<string, number>();
  words.forEach(w => n.set(w, (n.get(w) ?? 0) + 1));
  return [...n]
    .sort((a, b) => b[1] - a[1])
    .slice(0, top)
    .map(([w, k]) => `${w}×${k}`)
    .join(' ');
}

test.each(cases)(
  `bot $name: seeds ${__SIM_SEEDS__}`,
  async ({ style: styleName, weapon, name }) => {
    const style = BOT_STYLES[styleName];
    expect(style, `no such style: ${styleName}`).toBeTruthy();
    if (weapon) expect(WEAPONS[weapon], `no such weapon: ${weapon}`).toBeTruthy();
    const rows: Row[] = [],
      // the climb's table (SIM_CLIMB_TO): a line for every boss beaten and for the depth reached, written as it goes
      climb: Row[] = [],
      climbPath = `sim-results/sector-dive-ex-${__SIM_TAG__}${name}-climb.tsv`,
      climbRow = (seed: number, dive: number, end: 'boss' | 'reached', totalSeconds: number): Row => {
        const w = player.weapons[player.cur];
        return {
          seed,
          dive,
          depth: stageInfo(run.stage).tier + 1,
          end,
          level: levelOf(),
          damagePct: Math.round(player.dmgMul * player.lvlDmg * (w ? wDmgMul(w) : 0) * 100),
          maxHp: player.maxHp,
          fireRate: Math.round(player.fireRate * 100) / 100,
          crit: Math.round(player.crit * 100),
          chips: run.perks?.length ?? 0,
          weapon: w ? `${WEAPONS[w.id]!.name}${w.plus ? '+' + w.plus : ''}` : '-',
          saveBits: Math.floor(save.bits),
          totalSeconds: Math.round(totalSeconds),
        };
      };
    for (const seed of seedsOf(__SIM_SEEDS__)) {
      let seedSec = 0, // the game time of the seed so far (SIM_CLIMB_TO's totalSeconds)
        reached = false;
      for (let dive = 1; dive <= DIVES; dive++) {
        // every seed starts from a new save: what one run brings home (weapons, bits, upgrades) must not help the next
        // (with SIM_DIVES, the dives of one seed share it)
        if (dive === 1) setSave(defaultSave());
        else {
          buyAtBase(style!.collect);
          if (CLIMB_TO > 0) equipBestWeapons();
          setStartTier(save.shortcut);
        }
        if (AREA) {
          devBossArea(true);
          devBossAreaStart(BOSS_AREA_START_TIER);
          devBossAreaGear();
        }
        const start = save.startTier,
          lv = levelOf();
        // (a seed's first dive is the same with SIM_DIVES as without; the later ones have buildings of their own)
        const diveSeed = seed + 1000 * (dive - 1);
        devSeed(diveSeed);
        // the game's own dice too (the sectors' order, the chips offered, the drops), so a seed is the same run for
        // every kind of player up to where they play differently
        Math.random = createRng(diveSeed).next;
        const bot = createBot(style!);
        // (SIM_LEVEL=off: the milestones' terminals are not used, the game as before them, to compare)
        setBotLevels(__SIM_LEVEL__ !== 'off');
        setDropOnly(weapon);
        devSetArcade(ARCADE);
        // (the gauge at the moment the dive sets out: readiness reads the mode and the save. startRun changes the
        // save's loadout (riskLoadout) and, in ARCADE, resets the levels and loadout (resetArcadeProgress); an ENDLESS
        // dive sets out from `start` (startRun clamps it). The columns are for ENDLESS: in ARCADE the save still holds
        // the last dive's leftovers, so they would not match the dive that sets out)
        const readyTier = start,
          readyScore = ARCADE ? '-' : readinessScore(readyTier).toFixed(3),
          readyStage = ARCADE ? '-' : readiness(readyTier);
        // (ARCADE: its boss area is settled as a dive from the base settles it)
        startRun(ARCADE);
        if (weapon) {
          player.weapons = [fillMag(newWeapon(weapon, 0, true)), null];
          player.cur = 0;
          normalizeWeapons();
        }
        setBot(bot);
        let frames = 0,
          end = 'gave up';
        let moved = '',
          movedAt = 0;
        // the bits picked up so far, as each depth is reached (1-based depth: bits): how fast levels could be bought in a
        // dive (for the levels at the milestones, 2026-10-18)
        const bitsAt: string[] = [];
        let tierSeen = 0;
        const wall0 = performance.now();
        let since = wall0, // when the page was last let breathe
          maxBlock = 0; // the longest the page went without (ms)
        let built = !AREA,
          bossesSeen = run.bosses?.length ?? 0;
        for (; frames < MAX_FRAMES; frames++) {
          if (!built && state === 'play') {
            built = true;
            setRushBuild(BOSS_AREA_START_TIER);
          }
          const now = `${run.kills}:${run.stage}:${run.bld?.floor}:${boss ? Math.round(boss.hp) : ''}:${level.portals.length}:${run.area?.at ?? ''}:${save.records.bossArea?.beaten.length ?? 0}`;
          if (now !== moved) {
            moved = now;
            movedAt = frames;
          } else if (frames - movedAt > STALL_FRAMES) break;
          update(DT);
          const tier = Math.floor(run.stage / PER);
          if (tier !== tierSeen) {
            tierSeen = tier;
            bitsAt.push(`${tier + 1}:${Math.floor(run.bits)}`);
          }
          // (SIM_CLIMB_TO: a line for every boss beaten, and the end of the seed once the depth is entered)
          if (CLIMB_TO > 0) {
            const beaten = run.bosses?.length ?? 0;
            if (beaten > bossesSeen) {
              for (; bossesSeen < beaten; bossesSeen++)
                climb.push(climbRow(seed, dive, 'boss', seedSec + bot.stats.frames / 60));
              await commands.writeFile(climbPath, tsv(climb));
            }
            if (stageInfo(run.stage).tier + 1 >= CLIMB_TO) {
              climb.push(climbRow(seed, dive, 'reached', seedSec + bot.stats.frames / 60));
              await commands.writeFile(climbPath, tsv(climb));
              end = 'reached';
              reached = true;
              break;
            }
          }
          if (stateNow() === 'result' || stateNow() === 'base') {
            end = player.hp <= 0 ? 'died' : ARCADE && save.records.cleared ? 'clear' : 'extract';
            break;
          }
          // the boss comes on a timer of the page, not of the game: wait for it in real time
          if (isBossStage(run.stage) && !boss && !level.portals.length && bossStarted()) {
            await sleep(30);
            since = performance.now();
          } else if (frames % YIELD_EVERY === 0 || performance.now() - since > YIELD_MS) {
            maxBlock = Math.max(maxBlock, performance.now() - since);
            await sleep(0);
            since = performance.now();
          }
        }
        const s = bot.stats;
        // a run that was given up: what the floor looked like, to find where the bot went wrong
        if (end === 'gave up') {
          const w = activeTileGrid().world,
            k = tileIndex(player.x, player.z),
            at = (t: number) => `${t % w.W},${Math.floor(t / w.W)}`;
          s.trace.push(
            `-- gave up at tile ${at(k)} room ${level.roomOf[k]} floor ${level.floor} (lockdown done: ${run.bld?.ld})`,
            `   enemies left per room: ${level.roomCount.join(' ')}`,
            `   locked doors: ${[...(w.doorLock ?? [])].flatMap((v, t) => (v ? [at(t)] : [])).join(' ') || 'none'}`,
            `-- area ${JSON.stringify(run.area ?? null)} beaten ${save.records.bossArea?.beaten.join(',') ?? '-'}`,
            ...enemies
              .filter(e => !e.dead)
              .map(
                e =>
                  `   ${e.boss ? e.kind : e.type} room ${e.room} tile ${at(tileIndex(e.x, e.z))} y ${e.y.toFixed(1)} hp ${Math.round(e.hp)} active ${e.active}`,
              ),
          );
        }
        rows.push({
          seed,
          // (SIM_DIVES: which dive of the seed, the depth it started from, the level it went in with)
          ...(DIVES > 1 && {
            dive,
            start: start + 1,
            lv,
            readinessScore: readyScore,
            readiness: readyStage,
          }),
          sector: level.biome.code,
          end,
          seconds: Math.round(s.frames / 60),
          depth: s.depth,
          bosses: (run?.bosses ?? []).join('>') || '-',
          toBoss: s.bossAt < 0 ? '-' : Math.round(s.bossAt / 60),
          bossHp: Math.round(s.bossHp * 100) + '%',
          rooms:
            s.rooms
              .map(r => `${r.boss}:${Math.round(r.sec)}s/${Math.round(r.damage)}/${Math.round(r.minHp * 100)}%`)
              .join('>') || '-',
          fightRooms:
            s.rooms
              .map(
                r =>
                  `${r.boss}:${Math.round(r.bossSec)}s/${Math.round(r.bossDamage)}/${Math.round(r.bossMinHp * 100)}%`,
              )
              .join('>') || '-',
          weapons: player.weapons
            .map(w => (w ? `${w.id}${w.r}` : ''))
            .filter(Boolean)
            .join('+'),
          chips: run?.perks.length ?? 0,
          kills: run?.kills ?? 0,
          damage: Math.round(s.damage),
          minHp: Math.round(s.minHp * 100) + '%',
          kits: s.kits,
          hazard: s.hazard.toFixed(1),
          dashes: s.dashes,
          picked: s.picked,
          stuck: s.stuck,
          wallSec: Math.round((performance.now() - wall0) / 1000),
          blockMs: Math.round(maxBlock),
          heapMB: heapMB(),
          last: s.doing,
          bits: Math.floor(run?.bits ?? 0),
          bought: s.levels,
          sold: s.sold,
          // (how many levels the run's bits would buy from level 0: data/progress.ts levelCost)
          levels: levelsFor(Math.floor(run?.bits ?? 0)),
          bitsAt: bitsAt.join(' ') || '-',
        });
        await commands.writeFile(
          `sim-results/traces/sector-dive-ex-${__SIM_TAG__}${name}-${seed}${DIVES > 1 ? `-${dive}` : ''}.trace.txt`,
          s.trace.join('\n') + '\n',
        );
        // the table so far after every run, so a run that dies with the browser costs only itself
        await commands.writeFile(`sim-results/sector-dive-ex-${__SIM_TAG__}${name}.tsv`, tsv(rows));
        setBot(null);
        setDropOnly(null);
        if (stateNow() !== 'base') goBase();
        await sleep(0);
        seedSec += s.frames / 60;
        if (reached) break; // (the seed is done once the depth is entered)
      }
    }
    // one line per kind of player, for comparing them (and a change against what was there before); with SIM_DIVES, one
    // per dive of the seeds (the 1st dives, the 2nd, ...), to see how far each go gets
    for (let dive = 1; dive <= DIVES; dive++) summarize(DIVES > 1 ? rows.filter(r => r.dive === dive) : rows, dive);
    function summarize(rows: Row[], dive: number) {
      const depth = rows.map(r => r.depth as number),
        dead = rows.filter(r => r.end === 'died');
      summary.push({
        style: styleName,
        weapon: weapon ?? '-',
        ...(DIVES > 1 && {
          dive,
          startMean: mean(rows.map(r => r.start as number)).toFixed(2),
          lvMean: mean(rows.map(r => r.lv as number)).toFixed(1),
        }),
        runs: rows.length,
        depthMean: mean(depth).toFixed(2),
        depthMedian: median(depth),
        depthMax: Math.max(...depth),
        bossesMean: mean(rows.map(r => (r.bosses === '-' ? 0 : String(r.bosses).split('>').length))).toFixed(2),
        minutesMean: (mean(rows.map(r => r.seconds as number)) / 60).toFixed(1),
        died: dead.length,
        gaveUp: rows.filter(r => r.end === 'gave up').length,
        diedAtDepth1: dead.filter(r => r.depth === 1).length,
        killedBy: tally(
          dead.map(r => String(r.last).replace(/^fight /, '')),
          4,
        ),
      });
    }
    await commands.writeFile(`sim-results/sector-dive-ex-${__SIM_TAG__}summary.tsv`, tsv(summary));
    expect(rows.length).toBeGreaterThan(0);
    // (dives in a row take that many times as long)
  },
  30 * 60 * 1000 * DIVES,
);
