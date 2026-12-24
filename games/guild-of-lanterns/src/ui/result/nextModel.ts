// The ways on under a result: which of the fight's buttons show, which one leads, and the place that naturally follows.
// Pure models; actions.ts draws them.
import { t } from '@engine/core/index.ts';
import type { ArenaSettle, GuildProgress } from '../../logic/arena.ts';
import type { DiveEnd } from '../../logic/dive.ts';
import { growLevels, homeCards, type HomeCard, type HomeTarget } from '../screens/home.ts';

// The fight's four way-on buttons, moved into the result frame while it is on screen.
export const FIGHT_ACTION_IDS = ['glNext', 'glAgain', 'glRebuild', 'glGuildReturn'] as const;

type FightActionId = (typeof FIGHT_ACTION_IDS)[number];

// Which buttons a result shows and which one leads on. The other buttons are hidden and lose the main style.
export interface FightActionsModel {
  visible: FightActionId[];
  primary: FightActionId | null;
}

// The secondary buttons under a result: the next place that naturally follows. The way in is a home card's way in,
// or the home screen itself, so the result and the home read the same model. A wiped dive carries both rescue ways in
// `actions`; the fields name the rescue request as the next way on.
type ResultNextKind = 'dungeons' | 'match' | 'rescue' | 'rescueSelf' | 'home';

type ResultNextTarget = HomeTarget | { kind: 'home' };

export interface ResultNextModel {
  kind: ResultNextKind;
  label: string;
  target: ResultNextTarget;
  disabled?: boolean;
  reason?: string | null;
  actions?: ResultNextModel[];
}

interface ResultNextContext {
  // The result is the guild's dive, where a wipe strands the party and everyone at the cap can go to the next match.
  dive: boolean;
  end: DiveEnd | null;
  // A match finished a league, so the board's dungeons are the way on.
  conquered: boolean;
}

// The home screen itself is the way on when nothing more natural follows.
export function homeNextModel(): ResultNextModel {
  return { kind: 'home', label: t('result.goHome'), target: { kind: 'home' } };
}

// The secondary button's place: a wiped dive goes to the rescue, a dive with everyone at the cap goes to the next
// match, and a conquest goes to the dungeons. Home answers everything else.
export function resultNextModel(arena: GuildProgress, context: ResultNextContext): ResultNextModel {
  const cards = homeCards(arena, null);
  if (context.dive && context.end === 'wipe') {
    const rescue = cards.find(card => card.kind === 'rescue');
    if (rescue?.actions) {
      const actions: ResultNextModel[] = rescue.actions.map(action => ({
        kind: action.id === 'self' ? 'rescueSelf' : 'rescue',
        label: action.go,
        target: action.target,
        disabled: action.disabled,
        reason: action.reason,
      }));
      const order = actions.find(action => action.kind === 'rescue') ?? actions[actions.length - 1]!;
      return { ...order, actions };
    }
  }
  if (context.dive && context.end !== 'wipe' && growLevels(arena).length === 0) {
    const match = cards.find(card => card.kind === 'match');
    if (match) return nextFromCard('match', match, match.target.kind === 'match' ? t('battle.next') : match.go);
  }
  if (!context.dive && context.conquered) {
    return { kind: 'dungeons', label: t('result.goDungeons'), target: { kind: 'dungeons' } };
  }
  return homeNextModel();
}

function nextFromCard(kind: ResultNextKind, card: HomeCard, label: string): ResultNextModel {
  return { kind, label, target: card.target };
}

// The result picks the main way on: the next match, a rebuild after a loss, or the guild after a conquest.
export function arenaActionsModel(settle: ArenaSettle, hasNext: boolean): FightActionsModel {
  if (!settle.won) return { visible: ['glAgain', 'glRebuild'], primary: 'glRebuild' };
  if (settle.conquered.length > 0 || !hasNext) {
    return { visible: ['glGuildReturn'], primary: 'glGuildReturn' };
  }
  return { visible: ['glAgain', 'glNext'], primary: 'glNext' };
}
