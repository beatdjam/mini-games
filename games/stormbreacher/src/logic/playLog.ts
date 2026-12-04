// The record of one sortie (SB-2313), for the result screen's "copy the play log" button: the sectors' times, who brought
// the enemies down, the armour the mech lost, the infantry and allies lost, and the radio's queue and delay. Pure: no
// three and no DOM, and game.ts is not imported (game.ts imports this file). The text is Japanese, because it is meant to
// be pasted for a person, or for Claude, to read.
import { t } from '@engine/core/index.ts';
import { M1_SECTORS, type SectorId } from '../data/sectors.ts';
import { RESERVE_TUNE } from '../data/tune.ts';

// Who took an enemy's last health.
export type KillBy = 'mech-main' | 'mech-sub' | 'mech-melee' | 'ally' | 'infantry' | 'assist' | 'blast' | 'other';

export const KILL_BYS: readonly KillBy[] = [
  'mech-main',
  'mech-sub',
  'mech-melee',
  'ally',
  'infantry',
  'assist',
  'blast',
  'other',
];

// The most radio lines the log keeps (and the text writes): the rest is only counted, so a long sortie does not grow the
// log, the checkpoint's copy of it or the suspend save without bound.
export const PLAY_LOG_RADIO_LINES = 80;

export type KillCounts = Record<KillBy, number>;

export interface PlayLogSector {
  id: SectorId;
  frontAt: number | null; // the game time it became the front (s); null before
  securedAt: number | null; // the game time the infantry secured it (s); null before
  stableAt: number | null; // the game time its counterattack was beaten off (s); null before
  kills: KillCounts; // the enemies that fell in it, by who took the last health
  damage: number; // the armour the mech lost in it
}

// Why a queued radio line was thrown away: it waited longer than its weight allows, the front moved past its sector, or
// the full queue made room (SB-2314).
export type RadioDropReason = 'age' | 'front' | 'overflow';

export interface PlayLogRadio {
  key: number; // the queue entry's key, so the line shown can be found again
  line: string; // the line's key (i18n)
  queuedAt: number; // the game time it was put on the queue (s)
  shownAt: number | null; // the game time it came up on the band (s); null while waiting or dropped
  dropped: RadioDropReason | null; // why the queue threw it away; null while it was not
  droppedAt: number | null; // the game time it was thrown away (s)
}

export interface PlayLogAllyLoss {
  id: string;
  at: number; // the game time it fell (s)
  sector: SectorId | null; // the front when it fell
}

export interface PlayLogRetry {
  at: number; // the game time of the run the retry was taken from (s)
  from: string | null; // the checkpoint's id, or null for a retry from the start
}

export interface PlayLog {
  front: SectorId | null; // the sector the front stands in now; null where the sectors do not run
  sectors: PlayLogSector[]; // one for each sector of M1_SECTORS, front to back
  kills: KillCounts; // every enemy that fell in the sortie
  infantry: number; // the infantry the battle layer lost
  reserve: number | null; // the soldiers left in the reserve, as it last moved (SB-2320); null where the sectors do not run
  reserveEmptyAt: number | null; // the game time the reserve first ran out (s; SB-2320); null while it never did
  allies: PlayLogAllyLoss[]; // the scripted allies that fell
  damage: number; // the armour the mech lost, all sectors together
  radio: PlayLogRadio[]; // the lines put on the queue, oldest first; at most PLAY_LOG_RADIO_LINES are kept
  radioOmitted: number; // the lines put on the queue after that many were kept (counted, not kept)
  nextRadioKey: number; // the key the next queued line gets
  retries: PlayLogRetry[]; // the retries the record has gone through since it began
}

// The log a new sortie starts with. `sectors` false (the arena) keeps no front: every enemy falls outside a sector.
export function newPlayLog(sectors: boolean): PlayLog {
  return {
    front: sectors ? M1_SECTORS[0].id : null,
    sectors: M1_SECTORS.map((sector, i) => ({
      id: sector.id,
      frontAt: sectors && i === 0 ? 0 : null,
      securedAt: null,
      stableAt: null,
      kills: noKills(),
      damage: 0,
    })),
    kills: noKills(),
    infantry: 0,
    reserve: sectors ? RESERVE_TUNE.start : null,
    reserveEmptyAt: null,
    allies: [],
    damage: 0,
    radio: [],
    radioOmitted: 0,
    nextRadioKey: 0,
    retries: [],
  };
}

function noKills(): KillCounts {
  return {
    'mech-main': 0,
    'mech-sub': 0,
    'mech-melee': 0,
    ally: 0,
    infantry: 0,
    assist: 0,
    blast: 0,
    other: 0,
  };
}

function sectorOf(log: PlayLog, id: SectorId): PlayLogSector | undefined {
  return log.sectors.find(sector => sector.id === id);
}

// The sector `id` became the front at `at`. A retry may make it the front again: the last time is kept, so the table
// reads as the run that is being played now.
export function logSectorFront(log: PlayLog, id: SectorId, at: number): void {
  const sector = sectorOf(log, id);
  if (sector !== undefined) sector.frontAt = at;
  log.front = id;
}

// The sector `id` was secured at `at`.
export function logSectorSecured(log: PlayLog, id: SectorId, at: number): void {
  const sector = sectorOf(log, id);
  if (sector !== undefined) sector.securedAt = at;
}

// The sector `id` became stable at `at`.
export function logSectorStable(log: PlayLog, id: SectorId, at: number): void {
  const sector = sectorOf(log, id);
  if (sector !== undefined) sector.stableAt = at;
}

// An enemy fell, and `by` took its last health: count it in the sortie and in the front sector of the moment.
export function logKill(log: PlayLog, by: KillBy): void {
  log.kills[by] += 1;
  if (log.front === null) return;
  const sector = sectorOf(log, log.front);
  if (sector !== undefined) sector.kills[by] += 1;
}

// The mech lost `amount` armour in the front sector of the moment.
export function logMechDamage(log: PlayLog, amount: number): void {
  if (amount <= 0) return;
  log.damage += amount;
  if (log.front === null) return;
  const sector = sectorOf(log, log.front);
  if (sector !== undefined) sector.damage += amount;
}

// `count` of the infantry fell this frame.
export function logInfantryLoss(log: PlayLog, count: number): void {
  if (count > 0) log.infantry += count;
}

// The reserve stands at `count` after a clear, a refill or a securing (SB-2320).
export function logReserve(log: PlayLog, count: number): void {
  log.reserve = Math.max(0, Math.floor(count));
}

// The reserve first ran out at `at` (SB-2320). Only the first time is kept: the record reads when the sortie lost it.
export function logReserveEmpty(log: PlayLog, at: number): void {
  if (log.reserveEmptyAt === null) log.reserveEmptyAt = at;
}

// The scripted ally `id` fell in the front sector of the moment.
export function logAllyLoss(log: PlayLog, id: string, at: number): void {
  log.allies.push({ id, at, sector: log.front });
}

// A line was put on the radio's queue at `at`; gives its key, which the queue entry keeps.
export function logRadioQueued(log: PlayLog, line: string, at: number): number {
  const key = log.nextRadioKey;
  log.nextRadioKey += 1;
  pushRadio(log, { key, line, queuedAt: at, shownAt: null, dropped: null, droppedAt: null });
  return key;
}

// The line with `key` was thrown away at `at` for `reason`. A line the log did not keep (past the cap) is left out.
export function logRadioDropped(log: PlayLog, key: number | undefined, at: number, reason: RadioDropReason): void {
  if (key === undefined) return;
  const entry = log.radio.find(item => item.key === key);
  if (entry === undefined || entry.shownAt !== null || entry.dropped !== null) return;
  entry.dropped = reason;
  entry.droppedAt = at;
}

function pushRadio(log: PlayLog, entry: PlayLogRadio): void {
  if (log.radio.length >= PLAY_LOG_RADIO_LINES) log.radioOmitted += 1;
  else log.radio.push(entry);
}

// The line with `key` came up on the band at `at`. A line put on the queue by something other than queueRadio has no key
// and is left out.
export function logRadioShown(log: PlayLog, key: number | undefined, at: number): void {
  if (key === undefined) return;
  const entry = log.radio.find(item => item.key === key);
  if (entry === undefined || entry.dropped !== null || entry.shownAt !== null) return;
  entry.shownAt = at;
}

// The sortie began again at `at`, from the checkpoint `from` (null from the start).
export function logRetry(log: PlayLog, at: number, from: string | null): void {
  log.retries.push({ at, from });
}

// What the text's heading says of the sortie.
export interface PlayLogSummary {
  version: string | null; // the build's version, when there is one
  mission: string; // the mission's id, as it reads in the heading ("M1")
  outcome: 'cleared' | 'downed';
  time: number; // the sortie's time (s)
  retries: number; // how many times the sortie began again
}

// The word for who took an enemy's last health.
function killLabel(by: KillBy): string {
  switch (by) {
    case 'mech-main':
      return t('playlog.kill.mechMain');
    case 'mech-sub':
      return t('playlog.kill.mechSub');
    case 'mech-melee':
      return t('playlog.kill.mechMelee');
    case 'ally':
      return t('playlog.kill.ally');
    case 'infantry':
      return t('playlog.kill.infantry');
    case 'assist':
      return t('playlog.kill.assist');
    case 'blast':
      return t('playlog.kill.blast');
    case 'other':
      return t('playlog.kill.other');
  }
}

// A sector's name from the game's language files.
function sectorName(id: SectorId): string {
  return t(`sector.${id}`);
}

// A number of seconds as minutes and seconds ("3:07").
function clock(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
}

// A time in the table, or a dash before it happened.
function at(seconds: number | null): string {
  return seconds === null ? '—' : clock(seconds);
}

function killTotal(kills: KillCounts): number {
  return KILL_BYS.reduce((sum, by) => sum + kills[by], 0);
}

// The record as Markdown: a heading line, the sectors' times, who brought the enemies down, what was lost, the retries
// and the radio's queue. The radio's rows stop at PLAY_LOG_RADIO_LINES; the rest is counted.
export function playLogText(log: PlayLog, summary: PlayLogSummary): string {
  const lines: string[] = [];
  const labels = KILL_BYS.map(killLabel);
  lines.push(t('playlog.title'));
  lines.push(
    t('playlog.heading', {
      version: summary.version ?? t('playlog.none'),
      mission: summary.mission,
      outcome: t(summary.outcome === 'cleared' ? 'playlog.outcome.cleared' : 'playlog.outcome.downed'),
      time: clock(summary.time),
      retries: summary.retries,
    }),
  );
  lines.push(t('playlog.sector.title'));
  lines.push(t('playlog.sector.note'));
  const sectors = log.sectors.filter(sector => sector.frontAt !== null);
  if (sectors.length === 0) {
    lines.push(t('playlog.none'));
  } else {
    lines.push(t('playlog.sector.head'));
    lines.push('| --- | --- | --- | --- | --- | --- | --- |');
    for (const sector of sectors) {
      const end = sector.stableAt ?? summary.time;
      const sec = Math.max(0, Math.round(end - (sector.frontAt ?? 0)));
      lines.push(
        t('playlog.sector.row', {
          sector: sectorName(sector.id),
          front: at(sector.frontAt),
          secured: at(sector.securedAt),
          stable: at(sector.stableAt),
          sec,
          kills: killTotal(sector.kills),
          damage: Math.round(sector.damage),
        }),
      );
    }
  }
  lines.push(t('playlog.kills.title'));
  lines.push(t('playlog.kills.note', { total: killTotal(log.kills) }));
  lines.push(`| ${labels.join(' | ')} |`);
  lines.push(`| ${labels.map(() => '---').join(' | ')} |`);
  lines.push(`| ${KILL_BYS.map(by => log.kills[by]).join(' | ')} |`);
  lines.push(t('playlog.lost.title'));
  const lost: string[] = [];
  if (log.infantry > 0) lost.push(t('playlog.lost.infantry', { count: log.infantry }));
  for (const ally of log.allies) {
    const time = clock(ally.at);
    lost.push(
      ally.sector === null
        ? t('playlog.lost.allyNoSector', { id: ally.id, time })
        : t('playlog.lost.ally', { id: ally.id, time, sector: sectorName(ally.sector) }),
    );
  }
  lines.push(lost.length === 0 ? t('playlog.none') : lost.join(' / '));
  // the reserve's end and when it first ran out (SB-2320); the arena has none
  if (log.reserve !== null) {
    lines.push(
      log.reserveEmptyAt === null
        ? t('playlog.reserve.kept', { count: log.reserve })
        : t('playlog.reserve.empty', { count: log.reserve, time: clock(log.reserveEmptyAt) }),
    );
  }
  if (log.retries.length > 0) {
    lines.push(t('playlog.retry.title'));
    for (const retry of log.retries) {
      const time = clock(retry.at);
      lines.push(
        retry.from === null
          ? t('playlog.retry.start', { time })
          : t('playlog.retry.checkpoint', { time, checkpoint: retry.from }),
      );
    }
  }
  lines.push(t('playlog.radio.title'));
  lines.push(t('playlog.radio.note'));
  if (log.radio.length === 0) {
    lines.push(t('playlog.none'));
  } else {
    lines.push(t('playlog.radio.head'));
    lines.push('| --- | --- | --- | --- |');
    for (const entry of log.radio) {
      const shown =
        entry.dropped === null
          ? at(entry.shownAt)
          : t('playlog.radio.dropped', { reason: t(`playlog.radio.drop.${entry.dropped}`) });
      // a shown line's delay is queued to shown; a dropped line's is how long it waited before it was thrown away
      const end = entry.shownAt ?? entry.droppedAt;
      const delay = end === null ? '—' : `${(end - entry.queuedAt).toFixed(1)}s`;
      lines.push(t('playlog.radio.row', { queued: clock(entry.queuedAt), shown, delay, line: entry.line }));
    }
    if (log.radioOmitted > 0) lines.push(t('playlog.radio.omitted', { count: log.radioOmitted }));
    const dropped = log.radio.filter(entry => entry.dropped !== null).length;
    if (dropped > 0) lines.push(t('playlog.radio.droppedCount', { count: dropped }));
  }
  return lines.join('\n');
}
