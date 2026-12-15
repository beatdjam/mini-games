import { beforeAll, expect, test } from 'vitest';
import { ROSTER } from '../../src/data/roster.ts';
import { el, t } from '@engine/core/index.ts';
import { noviceConqueredGuild } from '../fixtures.ts';
import { ENCOUNTER_IDS } from '../../src/data/encounters.ts';
import { STAGE_VIEW } from '../../src/data/view.ts';
import { backdropImage, backdropReady, buildBackground } from '../../src/ui/field.ts';
import { memberFaceImage } from '../../src/ui/members.ts';
import { foeImage } from '../../src/ui/monsters.ts';
import type { EnemyKind } from '../../src/data/types.ts';
import {
  bootPage,
  change,
  noScroll,
  openLeagueMatch,
  openTrial,
  rectsOverlap,
  resetLeague,
  rowColorCount,
  select,
  setAllRules,
  setRule,
  setSeed,
  showGuildTab,
  stageRect,
} from './helpers.ts';

beforeAll(async () => {
  await bootPage(noviceConqueredGuild());
});

test('the games link sits by the title, out of the top buttons', () => {
  openTrial();
  const link = el<HTMLAnchorElement>('#glHomeLink');
  // It belongs to the title block, not to the row of the screen's buttons on the right.
  expect(link.closest('.topbar-brand')).not.toBeNull();
  expect(link.closest('.topbar-heading')).not.toBeNull();
  expect(link.closest('.topbar-actions')).toBeNull();
  // It reads as a small text link, with no button frame or face.
  expect(link.classList.contains('gl-btn')).toBe(false);
  const title = el<HTMLElement>('.topbar .title');
  expect(Math.abs(link.getBoundingClientRect().left - title.getBoundingClientRect().left)).toBeLessThan(2);
  expect(parseFloat(getComputedStyle(link).fontSize)).toBeLessThan(parseFloat(getComputedStyle(title).fontSize));
});

test('the roster, the board and the fight show the members faces', async () => {
  // The roster shows a portrait on every member, loaded from the member art.
  showGuildTab('roster');
  const portraits = [...el('#glRoster').querySelectorAll<HTMLImageElement>('img.roster-emblem')];
  expect(portraits.length).toBeGreaterThan(0);
  await expect
    .poll(() => portraits.every(image => image.complete && image.naturalWidth > 0), { timeout: 15000 })
    .toBe(true);
  // Every face is a rounded square with a gold rim, with no cut-out shape.
  for (const image of portraits) expect(getComputedStyle(image).clipPath).toBe('none');

  // The build board shows the small face inside each ally token.
  openLeagueMatch('novice', 1);
  const boardMembers = [...el('#glBoard').querySelectorAll<HTMLElement>('.board-token.ally')]
    .map(node => node.dataset.member)
    .filter((id): id is string => !!id);
  expect(boardMembers.length).toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        boardMembers.every(id => {
          const image = memberFaceImage(ROSTER[id]);
          return !!image && image.complete && image.naturalWidth === 64;
        }),
      { timeout: 15000 },
    )
    .toBe(true);
  for (const face of el('#glBoard').querySelectorAll<HTMLImageElement>('img.board-face')) {
    expect(getComputedStyle(face).clipPath).toBe('none');
  }

  // The fight's member cards show the same small face, and the screen still fits one viewport.
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  const seatFaces = [...el('#glFightSeats').querySelectorAll<HTMLImageElement>('img.seat-emblem')];
  expect(seatFaces.length).toBeGreaterThan(0);
  await expect
    .poll(() => seatFaces.every(image => image.complete && image.naturalWidth === 64), { timeout: 15000 })
    .toBe(true);
  for (const face of seatFaces) expect(getComputedStyle(face).clipPath).toBe('none');
  // The lower band carries the panel emblem behind the plans and the log.
  expect(getComputedStyle(el('.fight-bottom')).backgroundImage).toContain('panel-emblem');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('the fight shows the ready pictures of the enemies on the stage', async () => {
  openLeagueMatch('novice', 1);
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const kinds = [...el('#glStage').querySelectorAll<HTMLElement>('.field-unit[data-side="enemy"]')].map(
    node => node.dataset.kind,
  );
  expect(kinds.length).toBeGreaterThan(0);
  await expect
    .poll(
      () =>
        kinds.every(kind => {
          if (!kind) return false;
          const image = foeImage(kind as EnemyKind);
          return image.complete && image.naturalWidth === 128;
        }),
      { timeout: 15000 },
    )
    .toBe(true);
});

test('the fight loads the picture of its battlefield backdrop', async () => {
  openLeagueMatch('novice', 1);
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const stage = el<HTMLCanvasElement>('#glStage .stage-canvas');
  expect(stage.dataset.backdrop).toBe('highland');
  await expect
    .poll(() => (backdropReady('highland') ? backdropImage('highland').naturalWidth : 0), { timeout: 15000 })
    .toBe(416);
});

test('the battlefield picture covers the stage from edge to edge', async () => {
  openLeagueMatch('novice', 1);
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const stage = el<HTMLCanvasElement>('#glStage .stage-canvas');
  await expect.poll(() => backdropReady('highland'), { timeout: 15000 }).toBe(true);
  // The stage draws this same picture at its own size. At 1280x800 the stage is taller than the picture's shape, so
  // fitting its width would leave a sky-coloured strip on top and a ground-coloured one below.
  const drawn = buildBackground('highland', stage.clientWidth, stage.clientHeight, 1);
  expect(rowColorCount(drawn, 0)).toBeGreaterThan(1);
  expect(rowColorCount(drawn, drawn.height - 1)).toBeGreaterThan(1);
});

test('the fight keeps the matchup chart and the seed in an info popup', async () => {
  openTrial();
  change('#glDungeon', 'single');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // The chart and the seed stay out of the top row until the info button asks for them.
  const info = el<HTMLElement>('#glFightInfo');
  expect(info.hidden).toBe(true);
  expect(el('#glElementChart').closest('#glFightInfo')).toBe(info);
  expect(el('#glSeed').closest('#glFightInfo')).toBe(info);
  expect(el('.topbar').querySelector('#glElementChart')).toBeNull();

  const button = el<HTMLButtonElement>('#glFightInfoButton');
  button.click();
  expect(info.hidden).toBe(false);
  expect(button.getAttribute('aria-expanded')).toBe('true');
  expect(info.querySelector('.element-chain')).not.toBeNull();
  expect(info.querySelector('.element-chart-pairs')).not.toBeNull();
  expect(el('#glSeed').textContent).not.toBe('-');
  noScroll(info, 'battle info');

  el<HTMLButtonElement>('#glFightInfoClose').click();
  expect(info.hidden).toBe(true);
  expect(button.getAttribute('aria-expanded')).toBe('false');
  expect(document.documentElement.scrollHeight).toBeLessThanOrEqual(800);
});

test('a flying enemy rises in the air and comes down to the ground', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'sky');
  // Everyone guards, so the harpies stay alive through several flights and landings.
  for (let member = 0; member < 4; member++) setAllRules(member, 'alwaysSelf', 'guard');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  const harpy = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#glStage .field-unit[data-kind="harpy"]');
  await expect.poll(() => harpy()?.dataset.airborne, { timeout: 15000 }).toBe('true');
  const airborneLift = Number(harpy()?.dataset.lift ?? 0);
  expect(airborneLift).toBeGreaterThan(0);

  // While it is down the stage draws it on the ground, and a melee can reach it.
  await expect.poll(() => harpy()?.dataset.airborne, { timeout: 15000 }).toBe('false');
  await expect.poll(() => Number(harpy()?.dataset.lift ?? 0), { timeout: 15000 }).toBe(0);
});

test('a back enemy plate keeps clear of the front pictures and of the other plates', async () => {
  const fighters = (): HTMLElement[] => [
    ...el('#glStage').querySelectorAll<HTMLElement>('.field-unit[data-side="enemy"]'),
  ];

  // A tough front with a healer behind: the shaman's plate must miss the golem's face (the top half of its picture).
  openTrial();
  change('#glEncounter', 'guard');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  const golem = fighters().find(node => node.dataset.kind === 'golem' && node.dataset.row === 'front');
  const shaman = fighters().find(node => node.dataset.kind === 'shaman' && node.dataset.row === 'back');
  expect(golem, 'a golem in front').toBeTruthy();
  expect(shaman, 'a shaman behind').toBeTruthy();
  const head = stageRect(golem!, 'art');
  expect(head.right - head.left).toBeGreaterThan(0);
  head.bottom = head.top + Number(golem!.dataset.artHeight) * STAGE_VIEW.plateArtHeadRatio;
  expect(head.bottom).toBeGreaterThan(head.top);
  const plate = stageRect(shaman!, 'plate');
  expect(plate.right - plate.left).toBeGreaterThan(0);
  expect(plate.bottom - plate.top).toBeGreaterThan(0);
  expect(rectsOverlap(plate, head)).toBe(false);

  // The largest encounter holds eight enemies: no two plates touch.
  openTrial();
  change('#glEncounter', 'pack');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  const plates = fighters().map(node => stageRect(node, 'plate'));
  expect(plates).toHaveLength(8);
  for (const plate of plates) {
    expect(plate.right - plate.left).toBeGreaterThan(0);
    expect(plate.bottom - plate.top).toBeGreaterThan(0);
  }
  for (let i = 0; i < plates.length; i++) {
    for (let j = i + 1; j < plates.length; j++) {
      expect(rectsOverlap(plates[i]!, plates[j]!), `plates ${i} and ${j}`).toBe(false);
    }
  }
});

test('every enemy picture stays inside the stage canvas on the wide screen', async () => {
  for (const encounter of ENCOUNTER_IDS) {
    openTrial();
    change('#glEncounter', encounter);
    await setSeed(0);
    el<HTMLButtonElement>('[data-speed="instant"]').click();
    el<HTMLButtonElement>('#glFight').click();

    const canvas = el<HTMLCanvasElement>('#glStage .stage-canvas');
    await expect.poll(() => canvas.clientWidth, { timeout: 15000 }).toBeGreaterThan(0);
    const list = [...document.querySelectorAll<HTMLElement>('#glStage .field-unit[data-side="enemy"]')];
    expect(list.length, `${encounter} foes`).toBeGreaterThan(0);
    for (const foe of list) {
      const art = stageRect(foe, 'art');
      const name = `${encounter} ${foe.dataset.kind} ${foe.dataset.row}`;
      expect(art.right - art.left, `${name} width`).toBeGreaterThan(0);
      expect(art.bottom - art.top, `${name} height`).toBeGreaterThan(0);
      expect(art.left, `${name} left`).toBeGreaterThanOrEqual(0);
      expect(art.top, `${name} top`).toBeGreaterThanOrEqual(0);
      expect(art.right, `${name} right`).toBeLessThanOrEqual(canvas.clientWidth + 0.5);
      expect(art.bottom, `${name} bottom`).toBeLessThanOrEqual(canvas.clientHeight + 0.5);
    }
    el<HTMLButtonElement>('#glRebuild').click();
  }
});

test('an acted plan chip lights and counts up from zero', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'field');
  setRule(0, 0, 'nearestEnemy', 'attack');

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // The chip keeps the row's number and action short, and its title carries the whole sentence.
  const when = select('#glParty [data-member="0"][data-slot="0"][data-role="when"]').selectedOptions[0]?.textContent;
  const then = select('#glParty [data-member="0"][data-slot="0"][data-role="then"]').selectedOptions[0]?.textContent;
  const expected = `${when ?? ''} ${t('builder.ruleArrow')} ${then ?? ''}`;
  const chip = (): HTMLElement | null =>
    document.querySelector<HTMLElement>('#glFightSeats .fight-chip[data-member="0"][data-slot="0"]');
  expect(chip()?.querySelector('.fight-chip-text')?.textContent).toBe(`1 ${then ?? ''}`);
  expect(chip()?.title).toBe(expected);

  // A fresh battle starts every row at zero and dim.
  expect(chip()?.dataset.count).toBe('0');
  expect(chip()?.classList.contains('gl-chip-zero')).toBe(true);

  // When the member moves, its chip lights and the count goes up.
  await expect.poll(() => chip()?.classList.contains('gl-chip-run'), { timeout: 15000 }).toBe(true);
  await expect.poll(() => Number(chip()?.dataset.count ?? 0), { timeout: 15000 }).toBeGreaterThan(0);
  expect(chip()?.classList.contains('gl-chip-zero')).toBe(false);
});

test('the member cards keep the last battle counts and HP until the next fight starts', async () => {
  openTrial();
  change('#glDungeon', 'single');
  change('#glEncounter', 'field');
  setRule(0, 0, 'nearestEnemy', 'attack');

  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  await expect.poll(() => el<HTMLElement>('#glResult').hidden, { timeout: 15000 }).toBe(false);

  // Let the glow redraw that follows the last action pass, then read the cards.
  await new Promise(resolve => setTimeout(resolve, 800));
  const hp = [...el('#glFightSeats').querySelectorAll('.fight-hp-value')].map(node => node.textContent ?? '');
  expect(hp.length).toBeGreaterThan(0);
  expect(hp.every(text => /\d+\s*\/\s*\d+/.test(text))).toBe(true);
  const counts = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.fight-chip[data-count]')].map(node =>
    Number(node.dataset.count),
  );
  expect(counts.some(count => count > 0)).toBe(true);

  // The next battle starts every chip again at zero.
  el<HTMLButtonElement>('[data-speed="1"]').click();
  el<HTMLButtonElement>('#glAgain').click();
  const fresh = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.fight-chip[data-count]')].map(
    node => node.dataset.count,
  );
  expect(fresh.every(count => count === '0')).toBe(true);
  el<HTMLButtonElement>('#glRebuild').click();
});

test('the chosen seats put the members in the same seats on the field', async () => {
  // The next open league match fights with the chosen seats, and the member cards keep those seats.
  openLeagueMatch('horde', 3);
  expect(el('#glBoard .board-token.ally[data-seat="4"][data-member="archer-1"]')).toBeTruthy();
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="4"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="ally"]')).toHaveLength(0);
  expect(el('#glFightSeats .seat[data-seat="4"][data-id^="archer"]')).toBeTruthy();
  el<HTMLButtonElement>('#glRebuild').click();
});

test('the fight and the build keep their frames free of scroll with many enemies and four members', async () => {
  // The horde league's swarm match: four members and six enemies.
  openLeagueMatch('horde', 3);
  noScroll(el('#glBoard'), 'board');
  noScroll(el('#glParty'), 'rules');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glFightSeats').querySelectorAll('.seat[data-id]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]')).toHaveLength(6);
  // A chip in the narrow four-member row wraps its whole sentence instead of ending it with an ellipsis.
  const chipWords = [...el('#glFightSeats').querySelectorAll<HTMLElement>('.fight-chip-text')];
  expect(chipWords.length).toBeGreaterThan(0);
  for (const words of chipWords) {
    expect(getComputedStyle(words).whiteSpace).toBe('normal');
    expect(words.scrollWidth).toBeLessThanOrEqual(words.clientWidth + 1);
  }
  noScroll(el('.topbar'), 'top band');
  noScroll(el('#glStage'), 'field');
  noScroll(el('.fight-seats'), 'member cards');
  const log = el('#glLog');
  expect(log.querySelectorAll('.log-line').length).toBeGreaterThan(0);
  expect(log.scrollTop + log.clientHeight).toBeGreaterThanOrEqual(log.scrollHeight - 1);

  // The largest encounter has eight enemies, and the trial keeps four members.
  openTrial();
  change('#glEncounter', 'pack');
  noScroll(el('#glBoard'), 'board');
  noScroll(el('#glParty'), 'rules');
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glFightSeats').querySelectorAll('.seat[data-id]')).toHaveLength(4);
  expect(el('#glStage').querySelectorAll('.field-unit[data-side="enemy"]')).toHaveLength(8);
  noScroll(el('.topbar'), 'top band');
  noScroll(el('#glStage'), 'field');
  noScroll(el('.fight-seats'), 'member cards');
});

test('a member moves to an empty seat or swaps with another member', async () => {
  openLeagueMatch('horde', 3);
  // Pick the archer and put her on the empty front seat 3.
  el<HTMLElement>('#glBoard .board-token.ally[data-member="archer-1"]').click();
  el<HTMLElement>('#glBoard .board-cell.empty[data-seat="3"]').click();
  expect(el('#glBoard .board-token.ally[data-seat="3"][data-member="archer-1"]')).toBeTruthy();
  expect(el('#glBoard .board-token.ally[data-seat="4"][data-member="archer-1"]')).toBeFalsy();

  // Pick the mage and swap her with the swordsman on seat 2.
  el<HTMLElement>('#glBoard .board-token.ally[data-member="mage-1"]').click();
  el<HTMLElement>('#glBoard .board-seat-number[data-form-seat="2"]').click();
  expect(el('#glBoard .board-token.ally[data-seat="2"][data-member="mage-1"]')).toBeTruthy();
  expect(el('#glBoard .board-token.ally[data-seat="5"][data-member="mage-1"]')).toBeFalsy();
  expect(el('#glBoard .board-token.ally[data-seat="5"][data-member="swordsman-2"]')).toBeTruthy();

  // The member card shows the archer on the seat she took.
  await setSeed(0);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();
  expect(el('#glFightSeats .seat[data-seat="3"][data-id^="archer"]')).toBeTruthy();
});

test('a downed member and the member pushed into its seat keep their names apart', async () => {
  // Start from a fresh roster: one swordsman in front and an archer and a mage in back.
  resetLeague('novice');
  openTrial();
  change('#glEncounter', 'sky');
  change('#glLevel', '2');
  select('#glPreset').value = 'naive';
  el<HTMLButtonElement>('#glLoadPreset').click();
  // A fixed seed has the front row fall before the back row does, so two members share one seat.
  await setSeed(3);
  el<HTMLButtonElement>('[data-speed="instant"]').click();
  el<HTMLButtonElement>('#glFight').click();

  // A seat of both a downed member and the living one pushed into it.
  const sharedSeat = (): HTMLElement | null => {
    for (const stack of el('#glFightSeats').querySelectorAll<HTMLElement>('.seat-stack')) {
      if (stack.querySelector('.seat-layered') && stack.querySelector('.seat:not(.seat-layered)')) return stack;
    }
    return null;
  };
  const stack = sharedSeat();
  expect(stack).not.toBeNull();
  // The thin downed line and the full card still fit the member cards' frame at 1280x800.
  noScroll(el('.fight-seats'), 'member cards');

  // The pushed member keeps the usual face, name, HP and gauge on the full card.
  const living = stack!.querySelector<HTMLElement>('.seat:not(.seat-layered)');
  expect(living).not.toBeNull();
  for (const part of ['.seat-emblem', '.seat-name', '.bar.hp', '.seat-gauge']) {
    expect(living!.querySelector(part), part).not.toBeNull();
  }

  // Both names are drawn, and the two text boxes do not touch.
  const names = [...stack!.querySelectorAll<HTMLElement>('.seat-name')];
  expect(names).toHaveLength(2);
  for (const name of names) {
    expect((name.textContent ?? '').trim().length).toBeGreaterThan(0);
    const box = name.getBoundingClientRect();
    expect(box.width).toBeGreaterThan(0);
    expect(box.height).toBeGreaterThan(0);
  }
  const first = names[0].getBoundingClientRect();
  const second = names[1].getBoundingClientRect();
  const apart =
    first.right <= second.left ||
    second.right <= first.left ||
    first.bottom <= second.top ||
    second.bottom <= first.top;
  expect(apart).toBe(true);
});
