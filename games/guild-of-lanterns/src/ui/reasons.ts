// The one-line reasons a button cannot be pressed: a shortage of money, materials or roster places, and the fixed
// reasons of the guild's other disabled controls.
import { t } from '@engine/core/index.ts';
import { SCOUT_TUNE } from '../data/guild.ts';
import {
  freeScout,
  openDungeons,
  readyMemberIds,
  rosterCap,
  rosterFull,
  type GuildProgress,
  type ScoutCandidate,
} from '../logic/arena.ts';

// How many of a resource are missing, or null when what the guild holds covers the price.
export function shortfallReason(kind: 'money' | 'materials', have: number, need: number): string | null {
  const short = Math.ceil(need - have);
  if (short <= 0) return null;
  return t(kind === 'money' ? 'reason.moneyShort' : 'reason.materialsShort', { n: short });
}

// Whether the roster is full, naming how many places are in use out of its cap.
export function rosterFullReason(count: number, cap: number): string | null {
  if (count < cap) return null;
  return t('reason.rosterFull', { have: count, cap });
}

export interface LackInput {
  money?: { have: number; need: number };
  materials?: { have: number; need: number };
  roster?: { count: number; cap: number };
}

// The reason line for every shortage the button faces, in the order money, materials, roster, joined into one line.
export function shortageReason(lack: LackInput): string | null {
  const parts = [
    lack.money ? shortfallReason('money', lack.money.have, lack.money.need) : null,
    lack.materials ? shortfallReason('materials', lack.materials.have, lack.materials.need) : null,
    lack.roster ? rosterFullReason(lack.roster.count, lack.roster.cap) : null,
  ];
  const lines = parts.filter((part): part is string => part !== null);
  return lines.length > 0 ? lines.join(t('list.sep')) : null;
}

// What a hire lacks: the money for the candidate, unless it joins for free, and a place in the roster.
export function scoutLack(progress: GuildProgress, candidate: ScoutCandidate): LackInput {
  const free = freeScout(progress)?.id === candidate.id;
  return {
    ...(free ? {} : { money: { have: progress.money, need: candidate.price } }),
    roster: { count: progress.roster.length, cap: rosterCap(progress) },
  };
}

// Why a candidate costs nothing now, or null when it has its price or the roster has no place for it.
export function freeScoutNote(progress: GuildProgress, candidate: ScoutCandidate): string | null {
  if (freeScout(progress)?.id !== candidate.id || rosterFull(progress)) return null;
  return t('guild.scoutFreeNote', { n: SCOUT_TUNE.freeBelow });
}

// The line under a hire button that says why the scout is free.
export function freeScoutNoteNode(note: string): HTMLElement {
  const line = document.createElement('span');
  line.className = 'scout-free-note';
  line.textContent = note;
  return line;
}

// The reason a dive party with no members cannot go out: its ready members are in another remembered party, and a
// press on one of their chips moves them into this party.
export function emptyDivePartyReason(progress: GuildProgress, partyId: string | null): string | null {
  const current = partyId === null ? null : (progress.diveParties.find(party => party.id === partyId) ?? null);
  if (current && current.members.length > 0) return null;
  const ready = new Set(readyMemberIds(progress));
  const other = progress.diveParties.findIndex(
    party => party.id !== partyId && party.members.some(id => ready.has(id)),
  );
  if (other < 0) return null;
  return t('reason.partyElsewhere', { party: t('guild.divePartyName', { n: other + 1 }) });
}

// A shortage of money or materials can be made up in the dungeons when the guild has one open.
export function shortageDungeonLink(progress: GuildProgress, lack: LackInput): ReasonLink | null {
  const short = (item: { have: number; need: number } | undefined): boolean =>
    item !== undefined && Math.ceil(item.need - item.have) > 0;
  if (!short(lack.money) && !short(lack.materials)) return null;
  return openDungeons(progress).length > 0 ? { kind: 'dungeons' } : null;
}

export type ReasonLink =
  { kind: 'warRoom' } | { kind: 'barracks' } | { kind: 'teacherSlot'; slot: number } | { kind: 'dungeons' };

const REASON_LINK_LABELS: Record<ReasonLink['kind'], string> = {
  warRoom: 'reason.goWarRoom',
  barracks: 'reason.goBarracks',
  teacherSlot: 'reason.goTeacher',
  dungeons: 'reason.goDungeons',
};

// The short press beside a reason that names the screen where it can be fixed.
function reasonLinkButton(link: ReasonLink): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'reason-link gl-btn';
  button.dataset.reasonGo = link.kind;
  if (link.kind === 'teacherSlot') button.dataset.reasonSlot = String(link.slot);
  button.textContent = t(REASON_LINK_LABELS[link.kind]);
  return button;
}

// The small line under or beside a disabled button. It carries the text itself, not a hover title, and the short
// press to the screen that fixes it when one is named.
export function reasonNode(
  reason: string | null | undefined,
  links: ReasonLink | readonly ReasonLink[] | null = null,
): HTMLElement | null {
  if (!reason) return null;
  const line = document.createElement('span');
  line.className = 'disabled-reason';
  line.dataset.disabledReason = '';
  line.textContent = reason;
  const list = links ? (Array.isArray(links) ? links : [links]) : [];
  if (list.length === 0) return line;
  const row = document.createElement('div');
  row.className = 'disabled-reason-row';
  row.append(line, ...list.map(reasonLinkButton));
  return row;
}
