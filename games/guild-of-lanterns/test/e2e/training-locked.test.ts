import { beforeAll, expect, test } from 'vitest';
import { el } from '@engine/core/index.ts';
import { freshGuild } from '../fixtures.ts';
import { bootPage, showGuildTab } from './helpers.ts';

beforeAll(async () => {
  await bootPage(freshGuild());
});

test('the facilities tab has no training hall before a member reaches its own cap', () => {
  showGuildTab('facilities');
  expect(el('#glFacilities [data-facility="barracks"]')).not.toBeNull();
  expect(el('#glFacilities [data-facility="warRoom"]')).not.toBeNull();
  expect(el('#glFacilities [data-facility="training"]')).toBeNull();
});

test('the home has no training hall notice before the hall opens', () => {
  el<HTMLButtonElement>('#glGuildTabs [data-guild-parent="home"]').click();
  expect(el('#glHomeCards [data-home-card="training"]')).toBeNull();
});
