import { expect, test, vi } from 'vitest';
import {
  clamp,
  clockText,
  createRng,
  distXZ,
  pct,
  randi,
  shuffle,
  turnToward,
  wrapAngle,
  yawToward,
} from '../src/core/util.ts';
import {
  clearStore,
  decodeStore,
  encodeStore,
  loadStore,
  migrateStore,
  packBits,
  prefGet,
  prefSet,
  saveStore,
  unpackBits,
  type StoreMigration,
} from '../src/core/store.ts';
import { LOOP, addSystem, frameDue, loopFrame, runSystems, startLoop, stopFrame } from '../src/core/loop.ts';
import { WORLD, clearWorld, query, spawn, worldGroup } from '../src/core/world.ts';
import { LANG, applyStaticText, defaultLang, fillData, lang, setI18nHook, setLang, t } from '../src/core/i18n.ts';
import { ANALYTICS, TRACK_LOG, track } from '../src/core/analytics.ts';
import { FEEDBACK, FEEDBACK_INFO_MAX, feedbackReady, feedbackUrl } from '../src/core/feedback.ts';
import { renderer } from '../src/render/render.ts';

import { showFps } from '../src/core/dev.ts';
import { withLang } from '../src/core/langslots.ts';
import { eq, near, ok } from './helpers.ts';

test('store: save codes round-trip, reject edits, other tags and cut-off codes', () => {
  const obj = { bits: 1234, name: 'テスト', list: [1, null, { a: true }] };
  const code = encodeStore('T1', obj);
  ok(/^T1:[A-Za-z0-9_-]+\.[0-9a-f]{8}$/.test(code), 'format ' + code);
  ok(!code.includes('bits'), 'not plain JSON');
  eq(JSON.stringify(decodeStore('T1', code)), JSON.stringify(obj), 'round trip');
  eq(
    JSON.stringify(decodeStore('T1', ' ' + code.slice(0, 10) + '\n' + code.slice(10) + ' ')),
    JSON.stringify(obj),
    'whitespace ignored',
  );
  const i = code.indexOf(':') + 5,
    edited = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
  eq(decodeStore('T1', edited), null, 'edited');
  eq(decodeStore('T2', code), null, 'other tag');
  eq(decodeStore('T1', code.slice(0, -3)), null, 'cut off');
  eq(decodeStore('T1', 'hello'), null, 'garbage');
});
test('analytics: track records the event and passes it to the GA tag when there is one', () => {
  const n = TRACK_LOG.length;
  track('test_event', { a: 1 });
  eq(TRACK_LOG.length, n + 1, 'recorded');
  eq(TRACK_LOG[TRACK_LOG.length - 1]!.name, 'test_event');
  const sent: unknown[][] = [];
  window.gtag = (...args: unknown[]) => {
    sent.push(args);
  };
  try {
    track('test_event2', { b: 'x' });
  } finally {
    delete window.gtag;
  }
  eq(sent.length, 1, 'gtag called');
  eq(sent[0]![0], 'event');
  eq(sent[0]![1], 'test_event2');
  ANALYTICS.game = 'g1';
  track('with_game', { a: 2 });
  ANALYTICS.game = '';
  eq(TRACK_LOG[TRACK_LOG.length - 1]!.params.game, 'g1', 'game id added');
  for (let k = 0; k < 60; k++) track('fill');
  eq(TRACK_LOG.length, 50, 'log keeps the last 50');
});
test('feedback: no form, no link; with one, the game, build and info are filled in', () => {
  eq(feedbackUrl('x', { url: '', game: '1', build: '2', info: '3' }), null, 'no form');
  ok(!feedbackReady({ url: '', game: '', build: '', info: '' }), 'not ready');
  const form = { url: 'https://docs.google.com/forms/d/e/abc/viewform', game: '11', build: '22', info: '33' };
  FEEDBACK.game = 'g1';
  const u = new URL(feedbackUrl('D3 BOSS & more', form)!);
  FEEDBACK.game = '';
  eq(u.origin + u.pathname, form.url, 'address');
  eq(u.searchParams.get('usp'), 'pp_url');
  eq(u.searchParams.get('entry.11'), 'g1', 'game');
  eq(u.searchParams.get('entry.22'), 'dev', 'build on the dev server');
  eq(u.searchParams.get('entry.33'), 'D3 BOSS & more', 'info');
  const long = new URL(feedbackUrl('a'.repeat(5000), form)!).searchParams.get('entry.33')!;
  eq(long.length, FEEDBACK_INFO_MAX, 'info cut');
  ok(long.endsWith('…'), 'cut is marked');
  ok(!new URL(feedbackUrl('', form)!).searchParams.has('entry.33'), 'empty info left out');
});
test('loop: LOOP.maxFps draws every other frame of a 120 Hz screen, and about 60 a second of a 90 Hz one', () => {
  // (a screen's frames from `from` ms on: each run starts later than the one before)
  const at = (from: number, hz: number, n: number) => Array.from({ length: n }, (_, k) => from + (k * 1000) / hz),
    count = (times: number[]) => times.filter(frameDue).length;
  LOOP.maxFps = 60;
  expect(count(at(1e6, 120, 120))).toBe(60);
  expect(Math.abs(count(at(2e6, 90, 90)) - 60)).toBeLessThanOrEqual(1);
  // after a stall, it starts again from then (not a burst of the frames it missed)
  expect(count([9e6, 9e6 + 8.3, 9e6 + 16.7])).toBe(2);
  LOOP.maxFps = 0;
  expect(count(at(1e7, 144, 10))).toBe(10);
});
test('loop: LOOP.draw false draws nothing, and clears the screen once', () => {
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
  const render = vi.spyOn(renderer, 'render');
  const clear = vi.spyOn(renderer, 'clear');
  const maxFps = LOOP.maxFps;
  LOOP.maxFps = 0;
  const sys = addSystem({ name: 't-nodraw', update: () => {} });
  try {
    LOOP.draw = false;
    loopFrame(1e9);
    eq(clear.mock.calls.length, 1, 'the last frame is cleared once');
    loopFrame(1e9 + 16);
    eq(clear.mock.calls.length, 1, 'the screen is left alone after that');
    eq(render.mock.calls.length, 0, 'nothing is drawn while LOOP.draw is false');
    LOOP.draw = true;
    loopFrame(1e9 + 32);
    ok(render.mock.calls.length > 0, 'draws again once LOOP.draw is true');
  } finally {
    LOOP.draw = true;
    LOOP.maxFps = maxFps;
    sys.enabled = false;
    render.mockRestore();
    clear.mockRestore();
    raf.mockRestore();
  }
});
test('dev: showFps counts the frames drawn and shows them after a second', async () => {
  const before = document.body.children.length;
  showFps(() => 'more');
  const box = document.body.lastElementChild as HTMLElement;
  expect(document.body.children.length).toBe(before + 1);
  await new Promise(r => setTimeout(r, 1200));
  expect(box.textContent).toMatch(/^\d+ fps {2}more$/);
  box.remove();
});
test('util: distXZ ignores y', () => {
  near(distXZ({ x: 1, z: 2 }, { x: 4, z: 6 }), 5);
  near(distXZ({ x: 0, z: 0, y: 9 } as { x: number; z: number }, { x: 0, z: 0 }), 0);
});
test('util: yawToward / wrapAngle / turnToward', () => {
  near(yawToward(0, -1), 0); // straight ahead is -z
  near(yawToward(-1, 0), Math.PI / 2); // left is positive
  near(yawToward(1, 0), -Math.PI / 2);
  near(Math.abs(yawToward(0, 1)), Math.PI);
  near(wrapAngle(Math.PI * 2 + 0.25), 0.25);
  near(wrapAngle(-Math.PI * 1.5), Math.PI / 2);
  // the shorter way round, never more than max
  near(turnToward(0, 0.3, 0.1), 0.1);
  near(turnToward(0, -0.05, 0.1), -0.05);
  near(turnToward(Math.PI - 0.1, -Math.PI + 0.1, 0.5), Math.PI + 0.1); // across ±π, not back through 0
});
test('util: clamp / randi / shuffle', () => {
  eq(clamp(5, 0, 3), 3);
  eq(clamp(-1, 0, 3), 0);
  for (let k = 0; k < 50; k++) {
    const v = randi(2, 4);
    ok(v >= 2 && v <= 4 && Number.isInteger(v), 'randi range');
  }
  const a = [1, 2, 3, 4, 5];
  shuffle(a);
  eq(a.slice().sort().join(), '1,2,3,4,5', 'shuffle keeps items');
  eq(pct(0.256), '26%');
});

test('util: createRng repeats for the same seed and stays in range', () => {
  const a = createRng(42),
    b = createRng(42),
    c = createRng(43);
  const seqA = Array.from({ length: 50 }, () => a.next());
  const seqB = Array.from({ length: 50 }, () => b.next());
  eq(seqA.join(), seqB.join(), 'same seed, same numbers');
  ok(seqA.join() !== Array.from({ length: 50 }, () => c.next()).join(), 'another seed, other numbers');
  ok(
    seqA.every(x => x >= 0 && x < 1),
    'next is in [0, 1)',
  );
  const r = createRng(7);
  for (let k = 0; k < 200; k++) {
    const n = r.randi(2, 4);
    ok(n >= 2 && n <= 4 && Number.isInteger(n), 'randi stays in a..b: ' + n);
  }
  eq(r.shuffle([1, 2, 3, 4, 5]).sort().join(), '1,2,3,4,5', 'shuffle keeps items');
  eq(createRng(9).pick(['x']), 'x', 'pick from one');
});

test('store: flags packed to text and back, a broken text leaving them as they were', () => {
  const bits = Uint8Array.from({ length: 21 }, (_, k) => (k % 3 === 0 || k === 20 ? 1 : 0)),
    back = new Uint8Array(21);
  const text = packBits(bits);
  expect(text.length, '21 flags take 3 characters, then base64').toBe(4);
  expect(unpackBits(text, back)).toBe(true);
  expect(Array.from(back)).toEqual(Array.from(bits));
  const kept = Uint8Array.from([1, 0, 1]);
  expect(unpackBits('not base64 !', kept)).toBe(false);
  expect(Array.from(kept)).toEqual([1, 0, 1]);
  // nothing saved: every flag off
  expect(unpackBits('', kept)).toBe(true);
  expect(Array.from(kept)).toEqual([0, 0, 0]);
});
test('store: saved values merge deeply over defaults', () => {
  const key = 'engine-test-store';
  saveStore(key, { a: 2, nested: { x: 9 }, list: [7] });
  const { data, raw } = loadStore(key, () => ({ a: 1, b: 5, nested: { x: 1, y: 2 }, list: [1, 2, 3] }));
  eq(data.a, 2);
  eq(data.b, 5, 'new default kept');
  eq(data.nested.x, 9);
  eq(data.nested.y, 2, 'nested default kept');
  eq(data.list.join(), '7', 'arrays are replaced');
  eq(raw!.a, 2);
  clearStore(key);
  eq(loadStore(key, () => ({ a: 1 })).raw, null, 'cleared');
  prefSet(key, 'v');
  eq(prefGet(key, 'd'), 'v');
  clearStore(key);
  eq(prefGet(key, 'd'), 'd');
});

test('store: a versioned save runs the conversions above its stored version in order', () => {
  type Save = { v: number; gold: number; items: string[] };
  const VERSION = 3,
    defaults = (): Save => ({ v: VERSION, gold: 0, items: [] }),
    order: number[] = [],
    migrations: StoreMigration<Save>[] = [
      [
        2,
        out => {
          order.push(2);
          out.gold = 10;
        },
      ],
      [
        3,
        out => {
          order.push(3);
          out.items = ['x'];
        },
      ],
    ];
  // nothing saved: the defaults, and no conversion
  expect(migrateStore(defaults(), null, VERSION, migrations)).toEqual(defaults());
  eq(order.length, 0, 'no save, no conversion');
  // no version (a save from before versioning) counts as 0: every step runs, in order
  const older = migrateStore(defaults(), { gold: 5 }, VERSION, migrations);
  eq(older.v, VERSION);
  eq(older.gold, 10, 'the first conversion replaced the stored value');
  eq(older.items.join(), 'x');
  eq(order.join(), '2,3', 'in order');
  // a version above the first step runs only the later steps
  order.length = 0;
  const v2 = migrateStore(defaults(), { v: 2, items: ['a'] }, VERSION, migrations);
  eq(v2.gold, 0, 'the step at 2 did not run');
  eq(v2.items.join(), 'x', 'the step at 3 ran');
  eq(order.join(), '3');
  // the current version: nothing runs, and the stored values stay
  order.length = 0;
  const current = migrateStore({ v: 3, gold: 7, items: ['y'] }, { v: 3 }, VERSION, migrations);
  eq(current.gold, 7);
  eq(current.items.join(), 'y');
  eq(order.length, 0);
  // a save from a newer version: nothing runs, and the version becomes the current one
  eq(migrateStore(defaults(), { v: 9 }, VERSION, migrations).v, VERSION);
});
test('store: a versioned save drops storage that cannot be read', () => {
  const key = 'engine-test-versioned';
  type Save = { v: number; gold: number };
  const VERSION = 2,
    defaults = (): Save => ({ v: VERSION, gold: 1 }),
    migrations: StoreMigration<Save>[] = [
      [
        2,
        out => {
          out.gold = 100;
        },
      ],
    ];
  const read = () => {
    const { data, raw } = loadStore(key, defaults);
    return migrateStore(data, raw, VERSION, migrations);
  };
  localStorage.setItem(key, '{not json');
  expect(read()).toEqual(defaults());
  localStorage.setItem(key, '"just text"');
  expect(read()).toEqual(defaults());
  localStorage.setItem(key, 'null');
  expect(read()).toEqual(defaults());
  localStorage.setItem(key, '{"v":2,"gold":5}');
  eq(read().gold, 5, 'a good save is kept');
  clearStore(key);
});
test('store: a save cannot add properties to every object through __proto__', () => {
  const key = 'engine-test-proto';
  localStorage.setItem(key, '{"a":2,"__proto__":{"polluted":1},"constructor":{"prototype":{"polluted2":1}}}');
  const { data } = loadStore(key, () => ({ a: 1 }));
  eq(data.a, 2);
  eq(({} as Record<string, unknown>).polluted, undefined, 'Object.prototype untouched');
  eq(({} as Record<string, unknown>).polluted2, undefined, 'Object.prototype untouched through constructor');
  clearStore(key);
});

test('i18n: placeholders, functions, ja fallback, data hook, static text', () => {
  LANG.ja = {
    name: '日本語',
    ui: { hello: 'こんにちは', n: '{n} 個', f: v => `f${v.a}`, only: 'ja だけ' },
    data: { thing: 'ja' },
  };
  LANG.en = { name: 'English', ui: { hello: 'hello', n: '{n} items', f: v => `F${v.a}` }, data: { thing: 'en' } };
  let got = null;
  setI18nHook((d: { thing: string }) => {
    got = d.thing;
  });
  setLang('en');
  eq(t('n', { n: 3 }), '3 items');
  eq(t('f', { a: 1 }), 'F1');
  eq(t('only'), 'ja だけ', 'falls back to ja');
  eq(got, 'en', 'game hook got the data');
  eq(document.querySelector('[data-i18n="hello"]')!.textContent, 'hello');
  setLang('xx');
  eq(lang, 'ja', 'unknown language -> ja');
  const target: { id: string; name?: string }[] = [{ id: 'a' }, { id: 'b' }];
  fillData(target, { b: { name: 'B' } });
  eq(target[1].name, 'B', 'fillData by id');
  setI18nHook(null);
});

test('loop: order, modes, stopFrame', () => {
  const log: string[] = [];
  const a = addSystem({ name: 't-b', order: 2, modes: ['m1'], update: () => log.push('b') });
  const b = addSystem({ name: 't-a', order: 1, update: () => log.push('a') });
  const c = addSystem({
    name: 't-c',
    order: 3,
    modes: ['m1'],
    update: () => {
      log.push('c');
      stopFrame();
    },
  });
  const d = addSystem({ name: 't-d', order: 4, update: () => log.push('d') });
  runSystems(0.016, 'm1');
  eq(log.join(''), 'abc', 'm1 runs a,b,c and c stops the frame');
  log.length = 0;
  runSystems(0.016, 'm2');
  eq(log.join(''), 'ad', 'm2 skips the m1-only systems');
  [a, b, c, d].forEach(s => {
    s.enabled = false;
  });
});

test('world: update, dead, onRemove, query, groups, spawn during a pass', () => {
  const log: string[] = [];
  const g = worldGroup('t-early', 5);
  const late = spawn({
    tag: 't-late',
    update() {
      log.push('late');
    },
  });
  spawn({
    tag: 't-early',
    n: 0,
    kid: false,
    update() {
      log.push('early');
      if (!this.kid) {
        this.kid = true;
        spawn({
          tag: 't-early',
          update() {
            log.push('kid');
          },
        });
      }
    },
  });
  runSystems(0.016, 'any');
  eq(
    log.slice(0, 3).join(),
    'early,kid,late',
    'group order 5 before the default 30; a spawned object runs in the same pass',
  );
  eq(query('t-early').length, 2);
  eq(g.list, WORLD.groups['t-early'].list, 'group list is stable');
  let removed = false;
  late.onRemove = () => {
    removed = true;
  };
  late.dead = true;
  runSystems(0.016, 'any');
  ok(removed, 'onRemove ran');
  eq(query('t-late').length, 0);
  clearWorld('t-early');
  eq(g.list.length, 0, 'clearWorld');
  g.system.enabled = false;
});

test('langslots: withLang puts the blank language fields in every entry first, the entry wins', () => {
  type Def = { hp: number; name: string; desc: string };
  const table = withLang<Def, 'name' | 'desc'>({ a: { hp: 1 }, b: { hp: 2 } }, { name: '', desc: '' });
  expect(table.a).toEqual({ hp: 1, name: '', desc: '' });
  expect(table.b!.hp).toBe(2);
  const list = withLang<Def, 'name' | 'desc'>([{ hp: 3 }], { name: '-', desc: '' });
  expect(list).toEqual([{ hp: 3, name: '-', desc: '' }]);
});

// ---------- the traps of the store ----------
test('store: a conversion has to change the save in place; one that returns a new save is refused', () => {
  type Save = { v: number; gold: number };
  const fresh = (): Save => ({ v: 1, gold: 0 });
  // @ts-expect-error a step that returns the new save does not fit StoreMigration
  const returnsNew: StoreMigration<Save>[] = [[1, data => ({ ...data, gold: 9 })]];
  expect(() => migrateStore(fresh(), { v: 0 }, 1, returnsNew)).toThrow('in place');
  // a value typed any gets past the type: only the check finds it
  const anyValue: StoreMigration<Save>[] = [[1, (_data, raw) => raw.gold]];
  expect(() => migrateStore(fresh(), { v: 0, gold: 3 }, 1, anyValue)).toThrow('in place');
  // no save, or one already converted: the step does not run, so there is nothing to refuse
  expect(migrateStore(fresh(), null, 1, returnsNew)).toEqual(fresh());
  expect(migrateStore(fresh(), { v: 1 }, 1, returnsNew)).toEqual(fresh());
});
test('store: conversions out of order, twice to one version or past the version are refused, saved or not', () => {
  const step = (to: number): StoreMigration<{ v: number }> => [to, () => undefined],
    run = (...to: number[]) => migrateStore({ v: 3 }, null, 3, to.map(step));
  expect(() => run(3, 2)).toThrow('out of order');
  expect(() => run(2, 2)).toThrow('out of order');
  expect(() => run(2, 4)).toThrow('past the version');
  expect(run(1, 3).v).toBe(3);
});
test('store: raw is a copy of its own, so a conversion that changes data still reads the stored values', () => {
  const key = 'engine-test-raw';
  saveStore(key, { list: [1, 2], extra: { a: 1 } });
  const { data, raw } = loadStore<Record<string, any>>(key, () => ({ list: [] }));
  data.list.push(3);
  data.extra.a = 9;
  expect(raw).toEqual({ list: [1, 2], extra: { a: 1 } });
  clearStore(key);
});
test('store: a stored list is not a save', () => {
  const key = 'engine-test-list';
  localStorage.setItem(key, '[1,2]');
  expect(loadStore(key, () => ({ a: 1 }))).toEqual({ data: { a: 1 }, raw: null });
  clearStore(key);
});
test('store: a stored value of another kind replaces the default, null included', () => {
  const key = 'engine-test-kinds';
  saveStore(key, { a: null, b: 5, c: { x: 1 } });
  const { data } = loadStore<Record<string, unknown>>(key, () => ({ a: { x: 1 }, b: { x: 1 }, c: [1] }));
  expect(data).toEqual({ a: null, b: 5, c: { x: 1 } });
  clearStore(key);
});
test('store: with the storage blocked nothing throws, and saveStore says the save was not stored', () => {
  const key = 'engine-test-blocked';
  expect(saveStore(key, { a: 1 })).toBe(true);
  const blocked = () => {
    throw new DOMException('blocked', 'QuotaExceededError');
  };
  const spies = (['getItem', 'setItem', 'removeItem'] as const).map(name =>
    vi.spyOn(Storage.prototype, name).mockImplementation(blocked),
  );
  try {
    expect(saveStore(key, { a: 2 })).toBe(false);
    expect(loadStore(key, () => ({ a: 0 }))).toEqual({ data: { a: 0 }, raw: null });
    expect(prefGet(key, 'fallback')).toBe('fallback');
    prefSet(key, 'v');
    clearStore(key);
  } finally {
    spies.forEach(s => s.mockRestore());
  }
  expect(loadStore(key, () => ({ a: 0 })).data.a, 'the stored save is as it was').toBe(1);
  clearStore(key);
});

// ---------- random numbers ----------
test('util: createRng keeps the numbers it has always given (levels and pictures are built from them)', () => {
  const r = createRng(42);
  expect([r.next(), r.next(), r.next()]).toEqual([0.6011037519201636, 0.44829055899754167, 0.8524657934904099]);
  // the lowest 32 bits of the seed count
  expect(createRng(2 ** 32 + 7).next()).toBe(createRng(7).next());
  expect(createRng(-1).next()).toBe(createRng(0xffffffff).next());
});
test('util: randi reaches both ends, shuffle works on the list it is given', () => {
  const r = createRng(3),
    seen = new Set(Array.from({ length: 200 }, () => r.randi(2, 4)));
  expect([...seen].sort()).toEqual([2, 3, 4]);
  const list = [1, 2, 3];
  expect(r.shuffle(list)).toBe(list);
  expect(Array.from({ length: 50 }, () => r.rand(5, 6)).every(v => v >= 5 && v < 6)).toBe(true);
});
test('util: clockText writes minutes and two digits of seconds', () => {
  expect([0, 5, 75, 600, 3661].map(clockText)).toEqual(['0:00', '0:05', '1:15', '10:00', '61:01']);
});

// ---------- the loop ----------
test('loop: dt is capped after a stall and never negative', () => {
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0),
    seen: number[] = [],
    sys = addSystem({ name: 't-dt', update: dt => seen.push(dt) });
  try {
    loopFrame(3e9);
    seen.length = 0;
    loopFrame(3e9 + 20);
    loopFrame(3e9 + 10); // a frame timed before the last one
    loopFrame(3e9 + 9000);
    near(seen[0]!, 0.02);
    eq(seen[1], 0, 'time does not run backwards');
    eq(seen[2], LOOP.maxDt, 'a stall is one long frame at most');
  } finally {
    sys.enabled = false;
    raf.mockRestore();
  }
});
test('loop: a second startLoop does not start a second loop', () => {
  const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
  try {
    startLoop();
    startLoop();
    expect(raf).toHaveBeenCalledTimes(1);
  } finally {
    raf.mockRestore();
  }
});
test('loop: a system off or bound to modes is left out; an order left undefined is 0', () => {
  const log: string[] = [],
    add = (name: string, more: object) => addSystem({ name, update: () => log.push(name), ...more }),
    made = [
      add('after', { order: 1 }),
      add('zero', { order: undefined, enabled: undefined }),
      add('before', { order: -1 }),
      add('off', { enabled: false }),
      add('modes', { modes: ['m'] }),
    ];
  const mode = LOOP.mode;
  try {
    runSystems(0.01, null);
    expect(log, 'no mode: only the systems of every mode').toEqual(['before', 'zero', 'after']);
    log.length = 0;
    LOOP.mode = () => 'm';
    runSystems(0.01);
    expect(log, 'the mode is asked of the game').toEqual(['before', 'zero', 'modes', 'after']);
  } finally {
    LOOP.mode = mode;
    made.forEach(s => (s.enabled = false));
  }
});
test('world: a group made after its objects takes them over, and a tag has one group', () => {
  const first = spawn({ tag: 't-moved' }),
    other = spawn({ tag: 't-stays' }),
    rest = WORLD.groups['*'].list;
  const g = worldGroup('t-moved', 6);
  expect(g.list).toEqual([first]);
  expect(query('t-moved')).toEqual([first]);
  expect(WORLD.groups['*'].list).toBe(rest);
  expect(rest).toContain(other);
  expect(rest).not.toContain(first);
  expect(() => worldGroup('t-moved', 7)).toThrow('t-moved');
  g.system.enabled = false;
  clearWorld('t-moved');
  clearWorld('t-stays');
});

// ---------- texts ----------
test('i18n: a missing key gives the key and says so; a value left out leaves an empty place', () => {
  LANG.ja = { name: '日本語', ui: { n: '{n} 個', zero: '{n}' }, data: {} };
  setLang('ja');
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  try {
    eq(t('no.such.key'), 'no.such.key');
    expect(warn).toHaveBeenCalledWith('i18n: missing', 'no.such.key');
  } finally {
    warn.mockRestore();
  }
  eq(t('n', {}), ' 個');
  eq(t('zero', { n: 0 }), '0', 'a 0 is a value');
  eq(t('n'), '{n} 個', 'without values the text is as written');
});
test('i18n: static text also goes into the aria, alt and content attributes', () => {
  LANG.ja = { name: '日本語', ui: { a: 'あ', b: 'い', c: 'う' }, data: {} };
  setLang('ja');
  const box = document.createElement('div');
  box.innerHTML = '<i data-i18n-aria="a"></i><img data-i18n-alt="b"><meta data-i18n-content="c">';
  applyStaticText(box);
  eq(box.querySelector('i')!.getAttribute('aria-label'), 'あ');
  eq(box.querySelector('img')!.getAttribute('alt'), 'い');
  eq(box.querySelector('meta')!.getAttribute('content'), 'う');
  eq(document.documentElement.lang, 'ja');
});
test('i18n: fillData finds an entry by code, by place in a list and by key; one that is not there is left out', () => {
  const list: Record<string, unknown>[] = [{ code: 'x' }, {}];
  fillData(list, { x: { name: 'X' }, 1: { name: 'one' }, nobody: { name: '?' } });
  expect(list).toEqual([{ code: 'x', name: 'X' }, { name: 'one' }]);
  const table: Record<string, unknown> = { a: { hp: 1 } };
  fillData(table, { a: { name: 'A' }, b: { name: 'B' } });
  expect(table).toEqual({ a: { hp: 1, name: 'A' } });
});
test('i18n: the first language follows the browser: ja, else en', () => {
  const of = vi.spyOn(navigator, 'language', 'get');
  try {
    of.mockReturnValue('ja-JP');
    eq(defaultLang(), 'ja');
    of.mockReturnValue('fr');
    eq(defaultLang(), 'en');
  } finally {
    of.mockRestore();
  }
});
