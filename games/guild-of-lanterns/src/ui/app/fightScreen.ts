// The fight screen and the watch screen over it: the heading, the member cards and every party's small battle.
import { el, t } from '@engine/core/index.ts';
import { ARENA_MATCHES } from '../../data/arena.ts';
import { leagueMatchIndexes } from '../../data/leagues.ts';
import { BATTLE_TUNE } from '../../data/tune.ts';
import type { BattleRun } from '../../logic/battle.ts';
import { renderFightSeats as paintFightSeats } from '../fight/seats.ts';
import { renderFightScreen as paintFightScreen } from '../screens/fight.ts';
import { prepareFightActions } from '../result/actions.ts';
import { renderWatch } from '../screens/watch.ts';
import { fightSession, guildPlaybacksList, stageField } from './runtime.ts';
import { arenaMatch, guildArena, pageData } from './state.ts';
import { isArenaMode, isDiveMode, isDungeonMode, dungeonId, selectedLeagueData } from './mode.ts';
import { activeMember, activeParty, activeRules, activeFallback, memberName, ruleTextInput } from './party.ts';
import { labelControls } from './buildScreen.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

// The watch screen: every party's small battle in the fight frame. The top band keeps the one speed and the way back to
// the guild; the cards open one party's own fight screen.
export function renderWatchScreen(): void {
  const entries = guildPlaybacksList();
  $('glBattle').classList.add('watching');
  $('glWatch').hidden = false;
  $('glFightLeague').textContent = t('battle.diveTitle');
  $('glFightTitle').textContent = t('watch.title', { n: entries.length });
  $('glBackToGuild').textContent = t('guild.back');
  $('glFightInfoButton').hidden = true;
  $('glBatch').hidden = true;
  $('glDiveStatus').replaceChildren();
  $('glDiveStatus').hidden = true;
  prepareFightActions(false);
  renderWatch(guildArena(), entries);
}

export function renderFightScreen(): void {
  $('glBattle').classList.remove('watching');
  $('glWatch').hidden = true;
  $('glFightInfoButton').hidden = false;
  paintFightScreen({
    arena: isArenaMode(),
    dungeon: isDungeonMode(),
    heading: fightHeadingParts(),
    labelControls,
    prepareActions: prepareFightActions,
    renderSeats: () => renderFightSeats(),
  });
}

function fightHeadingParts(): { line: string; title: string } {
  if (isArenaMode()) {
    const league = selectedLeagueData();
    const indexes = leagueMatchIndexes(league);
    const match = ARENA_MATCHES[arenaMatch()];
    const position = Math.max(1, indexes.indexOf(arenaMatch()) + 1);
    return {
      line: t('arena.matchLine', { league: t(`league.${league.id}`), n: position }),
      title: match ? t(`arena.match.${match.id}`) : '',
    };
  }
  if (isDungeonMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  if (isDiveMode()) return { line: t('battle.diveTitle'), title: t(`dungeon.${dungeonId()}`) };
  return { line: t('battle.trialTitle'), title: t(`encounter.${pageData().encounter}`) };
}

// The fight screen's member cards: the page hands the seats, faces, rules and counts to ui/fight/seats.ts.
export function renderFightSeats(run: BattleRun | null = fightSession().run ?? fightSession().lastRun): void {
  paintFightSeats({
    party: activeParty(),
    allies: run?.allies ?? null,
    events: run?.events ?? null,
    allyAt: index => run?.allies[index] ?? null,
    memberAt: activeMember,
    memberNameAt: memberName,
    rulesAt: index => activeRules()[index] ?? [],
    fallbackAt: activeFallback,
    hits: fightSession().hits,
    litChip: (memberIndex, slotIndex) => fightSession().chipLit(memberIndex, slotIndex),
    acting: memberIndex => fightSession().memberActing(memberIndex),
    lastRuleAt: id => fightSession().lastRuleAt(id),
    selected: id => stageField()?.isSelected(id) ?? false,
    onToggleSelect: id => stageField()?.toggleSelect(id),
    text: ruleTextInput(),
    gaugeMax: run?.tune.gaugeMax ?? BATTLE_TUNE.gaugeMax,
    animate: fightSession().speed !== 'instant',
  });
}
