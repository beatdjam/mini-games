// The fight screen's frame: the batch button, the info popup, the title and the top actions. The members' cards and
// the log live beside it in ui/fight/; this file only hides and fills the frame around them.
import { el } from '@engine/core/index.ts';
import { setSoundMenuOpen } from '../parts/soundSettings.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string): T => el<T>(`#${id}`);

export interface FightHeading {
  line: string;
  title: string;
}

// The state the frame needs: the mode, the title lines, and the painters the page keeps.
export interface FightScreenInput {
  arena: boolean;
  dungeon: boolean;
  heading: FightHeading;
  // The labels the build and fight screens share.
  labelControls(): void;
  // The fight's top actions, hidden until a result shows them. A mode that cannot replay shows neither way on.
  prepareActions(replayable: boolean): void;
  renderSeats(): void;
}

export function renderFightScreen(input: FightScreenInput): void {
  $('glBatch').hidden = input.arena || input.dungeon;
  closeFightInfo();
  input.prepareActions(!input.dungeon);
  renderFightTitle(input.heading);
  input.labelControls();
  input.renderSeats();
}

// The two faces of the lower band on a phone held upright: the member cards and the log. A wide screen shows both
// side by side and never sees the switch.
export type FightTab = 'party' | 'log';

export function showFightTab(tab: FightTab): void {
  setSoundMenuOpen(false);
  const log = tab === 'log';
  $('glBattle').classList.toggle('fight-tab-log', log);
  for (const button of document.querySelectorAll<HTMLButtonElement>('#glFightSubtabs [data-fight-tab]')) {
    const active = button.dataset.fightTab === tab;
    button.classList.toggle('active', active);
    button.setAttribute('aria-selected', String(active));
  }
}

// The info popup keeps the matchup chart and the battle's seed out of the fight's top row until asked for.
export function toggleFightInfo(): void {
  setFightInfoOpen($('glFightInfo').hidden);
}

export function closeFightInfo(): void {
  setFightInfoOpen(false);
}

function setFightInfoOpen(open: boolean): void {
  if (open) setSoundMenuOpen(false);
  $('glFightInfo').hidden = !open;
  $<HTMLButtonElement>('glFightInfoButton').setAttribute('aria-expanded', String(open));
}

function renderFightTitle(heading: FightHeading): void {
  $('glFightLeague').textContent = heading.line;
  $('glFightTitle').textContent = heading.title;
}
