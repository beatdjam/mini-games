// The guild's five tabs: every destination is one press from its tab, the companions and guild switches reach their
// other destinations within two presses, and the tabs, switches and descriptions fit every screen size with wider
// letter spacing and finger-sized presses on an upright phone.
import { beforeAll, expect, test } from 'vitest';
import { page } from 'vitest/browser';
import { el } from '@engine/core/index.ts';
import { fullRosterGuild } from '../fixtures.ts';
import { bootPage } from './helpers.ts';

const SIZES = [
  [1280, 800],
  [390, 844],
  [360, 740],
  [540, 1170],
] as const;

const guild = fullRosterGuild();
guild.money = 5000;
guild.materials = 100;

beforeAll(async () => {
  await bootPage(guild, {}, { width: 1280, height: 800 });
});

const nextFrame = (): Promise<void> =>
  new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

function visible(selector: string): HTMLElement[] {
  return [...document.querySelectorAll<HTMLElement>(selector)].filter(node => node.getClientRects().length > 0);
}

function overlaps(a: DOMRect, b: DOMRect): boolean {
  return a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
}

function spacing(wide: boolean): void {
  document.getElementById('gl-test-spacing')?.remove();
  if (!wide) return;
  const style = document.createElement('style');
  style.id = 'gl-test-spacing';
  style.textContent = '* { letter-spacing: 0.08em !important; }';
  document.head.append(style);
}

function parentTab(id: string): HTMLButtonElement {
  return el<HTMLButtonElement>(`#glGuildTabs [data-guild-parent="${id}"]`);
}

function switchTab(id: string): HTMLButtonElement {
  return el<HTMLButtonElement>(`#glGuild [data-guild-switch] [data-guild-tab="${id}"]`);
}

function pressParent(id: string): void {
  parentTab(id).click();
}

test('the five tabs reach each screen once and the switches reach their destinations within two presses', () => {
  pressParent('home');
  expect(el<HTMLElement>('#glGuild [data-guild-panel="home"]').hidden).toBe(false);

  const direct: [string, string][] = [
    ['leagues', 'leagues'],
    ['dungeons', 'dungeons'],
    ['roster', 'roster'],
    ['guild', 'reception'],
  ];
  for (const [parent, panel] of direct) {
    pressParent(parent);
    expect(parentTab(parent).classList.contains('active'), `${parent} active`).toBe(true);
    expect(el<HTMLElement>(`#glGuild [data-guild-panel="${panel}"]`).hidden, `${panel} shown`).toBe(false);
  }

  const withinTwo: [string, string, string][] = [
    ['reception', 'guild', 'reception'],
    ['shop', 'guild', 'shop'],
    ['facilities', 'guild', 'facilities'],
    ['archive', 'roster', 'archive'],
  ];
  for (const [tab, parent, panel] of withinTwo) {
    pressParent('home');
    let presses = 0;
    pressParent(parent);
    presses++;
    const button = switchTab(tab);
    expect(button.closest<HTMLElement>('[data-guild-switch]')!.hidden, `${tab} switch shown`).toBe(false);
    button.click();
    presses++;
    expect(presses, `${tab} presses`).toBeLessThanOrEqual(2);
    expect(el<HTMLElement>(`#glGuild [data-guild-panel="${panel}"]`).hidden, `${tab} panel`).toBe(false);
  }
});

test('the tabs, switches and descriptions fit every screen size with wider letter spacing', async () => {
  try {
    for (const [width, height] of SIZES) {
      const portrait = width <= 600 || height > width;
      await page.viewport(width, height);
      for (const spaced of [false, true]) {
        spacing(spaced);
        await nextFrame();
        const label = `${width}x${height}${spaced ? ' spaced' : ''}`;

        for (const [parent, panels] of [
          ['home', ['home']],
          ['leagues', ['leagues']],
          ['dungeons', ['dungeons']],
          ['roster', ['roster', 'archive']],
          ['guild', ['reception', 'shop', 'facilities']],
        ] as const) {
          pressParent(parent);
          await nextFrame();
          for (const panel of panels) {
            if (panel !== panels[0]) switchTab(panel).click();
            await nextFrame();
            const name = `${label} ${panel}`;
            expect(document.documentElement.scrollWidth, `${name} document sideways`).toBeLessThanOrEqual(width + 1);
            expect(document.body.scrollWidth, `${name} body sideways`).toBeLessThanOrEqual(width + 1);
            const guildNode = el<HTMLElement>('#glGuild');
            expect(guildNode.scrollWidth, `${name} guild sideways`).toBeLessThanOrEqual(guildNode.clientWidth + 1);
            const panelNode = el<HTMLElement>(`#glGuild [data-guild-panel="${panel}"]`);
            expect(panelNode.scrollWidth, `${name} panel sideways`).toBeLessThanOrEqual(panelNode.clientWidth + 1);
          }
        }

        pressParent('roster');
        await nextFrame();
        for (const parent of ['roster', 'guild'] as const) {
          pressParent(parent);
          await nextFrame();
          const row = el<HTMLElement>(`#glGuild [data-guild-switch="${parent}"]`);
          expect(row.hidden, `${label} ${parent} switch`).toBe(false);
          const buttons = visible(`#glGuild [data-guild-switch="${parent}"] [data-guild-tab]`);
          expect(buttons.length, `${label} ${parent} switch count`).toBe(parent === 'roster' ? 2 : 3);
          for (const button of buttons) {
            expect(button.scrollWidth, `${label} ${button.dataset.guildTab} width`).toBeLessThanOrEqual(
              button.clientWidth + 1,
            );
            expect(button.scrollHeight, `${label} ${button.dataset.guildTab} height`).toBeLessThanOrEqual(
              button.clientHeight + 1,
            );
            const rect = button.getBoundingClientRect();
            expect(rect.left, `${label} ${button.dataset.guildTab} left`).toBeGreaterThanOrEqual(-0.5);
            expect(rect.right, `${label} ${button.dataset.guildTab} right`).toBeLessThanOrEqual(width + 0.5);
            if (portrait) {
              expect(rect.width, `${label} ${button.dataset.guildTab} press width`).toBeGreaterThanOrEqual(44);
              expect(rect.height, `${label} ${button.dataset.guildTab} press height`).toBeGreaterThanOrEqual(44);
            }
          }
          for (let i = 0; i < buttons.length; i++) {
            for (let j = i + 1; j < buttons.length; j++) {
              expect(overlaps(buttons[i]!.getBoundingClientRect(), buttons[j]!.getBoundingClientRect())).toBe(false);
            }
          }
          const desc = row.querySelector<HTMLElement>('[data-guild-switch-desc]')!;
          expect(desc.scrollWidth, `${label} ${parent} desc width`).toBeLessThanOrEqual(desc.clientWidth + 1);
          const descRect = desc.getBoundingClientRect();
          expect(descRect.left, `${label} ${parent} desc left`).toBeGreaterThanOrEqual(-0.5);
          expect(descRect.right, `${label} ${parent} desc right`).toBeLessThanOrEqual(width + 0.5);
          for (const button of buttons) {
            expect(overlaps(button.getBoundingClientRect(), descRect), `${label} ${parent} desc overlap`).toBe(false);
          }
          const panelNode = el<HTMLElement>('.guild-panel:not([hidden])');
          expect(row.getBoundingClientRect().bottom, `${label} ${parent} above content`).toBeLessThanOrEqual(
            panelNode.getBoundingClientRect().top + 1,
          );
        }

        pressParent('home');
        await nextFrame();
        const tabs = visible('#glGuildTabs [data-guild-parent]');
        expect(tabs.length, `${label} tab count`).toBe(5);
        for (const tab of tabs) {
          expect(tab.querySelector('svg.guild-tab-icon'), `${label} ${tab.dataset.guildParent} icon`).not.toBeNull();
          expect(tab.scrollWidth, `${label} ${tab.dataset.guildParent} tab width`).toBeLessThanOrEqual(
            tab.clientWidth + 1,
          );
          expect(tab.scrollHeight, `${label} ${tab.dataset.guildParent} tab height`).toBeLessThanOrEqual(
            tab.clientHeight + 1,
          );
          const rect = tab.getBoundingClientRect();
          expect(rect.left, `${label} ${tab.dataset.guildParent} left`).toBeGreaterThanOrEqual(-0.5);
          expect(rect.right, `${label} ${tab.dataset.guildParent} right`).toBeLessThanOrEqual(width + 0.5);
          expect(rect.bottom, `${label} ${tab.dataset.guildParent} bottom`).toBeLessThanOrEqual(height + 0.5);
          if (portrait) {
            expect(rect.top, `${label} ${tab.dataset.guildParent} at foot`).toBeGreaterThanOrEqual(height - 59);
            expect(rect.width, `${label} ${tab.dataset.guildParent} press width`).toBeGreaterThanOrEqual(44);
            expect(rect.height, `${label} ${tab.dataset.guildParent} press height`).toBeGreaterThanOrEqual(44);
          } else {
            const bar = el<HTMLElement>('.topbar').getBoundingClientRect();
            expect(rect.top, `${label} ${tab.dataset.guildParent} in band`).toBeGreaterThanOrEqual(bar.top - 0.5);
            expect(rect.bottom, `${label} ${tab.dataset.guildParent} in band`).toBeLessThanOrEqual(bar.bottom + 0.5);
          }
        }
        for (let i = 0; i < tabs.length; i++) {
          for (let j = i + 1; j < tabs.length; j++) {
            expect(overlaps(tabs[i]!.getBoundingClientRect(), tabs[j]!.getBoundingClientRect())).toBe(false);
          }
        }
      }
    }
  } finally {
    spacing(false);
    await page.viewport(1280, 800);
    pressParent('home');
  }
});
