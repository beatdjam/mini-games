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
  // The fight's top actions, hidden until a result shows them.
  prepareActions(): void;
  renderSeats(): void;
}

export function renderFightScreen(input: FightScreenInput): void {
  $('glBatch').hidden = input.arena || input.dungeon;
  closeFightInfo();
  input.prepareActions();
  if (input.dungeon) {
    $('glAgain').hidden = true;
    $('glRebuild').hidden = true;
  }
  renderFightTitle(input.heading);
  input.labelControls();
  input.renderSeats();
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
