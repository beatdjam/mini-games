// A page made of plain objects, so the whole game (src/main.ts) runs in node: no layout, no drawing, no audio.
// Import this before anything of the game. Elements are made the first time a selector asks for them and remembered.
// Screens written with innerHTML have no child elements here: clickData() clicks what a data attribute would name.
import { vi } from 'vitest';

// a canvas 2D context that accepts every call; measureText is the only one whose answer is read
const context2d = new Proxy({} as Record<string, unknown>, {
  get: (held, key: string) =>
    key in held ? held[key] : key === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop: () => {} }),
});

export class FakeElement extends EventTarget {
  hidden = false;
  disabled = false;
  innerHTML = '';
  textContent = '';
  value = '';
  className = '';
  width = 100;
  height = 100;
  dataset: Record<string, string> = {};
  children: FakeElement[] = [];
  style = { setProperty: () => {} } as Record<string, unknown>;
  private classes = new Set<string>();
  classList = {
    add: (c: string) => void this.classes.add(c),
    remove: (c: string) => void this.classes.delete(c),
    contains: (c: string) => this.classes.has(c),
    toggle: (c: string, on = !this.classes.has(c)) => void (on ? this.classes.add(c) : this.classes.delete(c)),
  };
  // the data attribute of the thing being clicked (clickData)
  clicked: { attr: string; value: string } | null = null;
  closest(selector: string) {
    const c = this.clicked;
    return c && selector === `[data-${c.attr}]` ? { dataset: { [c.attr]: c.value } } : null;
  }
  appendChild(child: FakeElement) {
    this.children.push(child);
  }
  querySelectorAll() {
    return [];
  }
  getContext() {
    return context2d;
  }
  setAttribute() {}
  focus() {}
  setPointerCapture() {}
  click() {
    this.dispatchEvent(new Event('click'));
  }
}

const elements = new Map<string, FakeElement>();
export function element(selector: string): FakeElement {
  let e = elements.get(selector);
  if (!e) elements.set(selector, (e = new FakeElement()));
  return e;
}
// a click on the element with data-<attr>="<value>" inside `root`
export function clickData(root: string, attr: string, value: string) {
  const e = element(root);
  e.clicked = { attr, value };
  e.click();
  e.clicked = null;
}
const page = Object.assign(new EventTarget(), {
  documentElement: new FakeElement(),
  body: new FakeElement(),
  hidden: false,
  pointerLockElement: null,
  querySelector: element,
  querySelectorAll: () => [],
  createElement: () => new FakeElement(),
});
const view = new EventTarget();
export function pressKey(code: string, repeat = false) {
  view.dispatchEvent(Object.assign(new Event('keydown', { cancelable: true }), { code, repeat }));
}
export function releaseKey(code: string) {
  view.dispatchEvent(Object.assign(new Event('keyup'), { code }));
}
// a finger (or the mouse) on a button of the page
export function pointer(selector: string, type: 'pointerdown' | 'pointerup', pointerId = 1) {
  element(selector).dispatchEvent(Object.assign(new Event(type, { cancelable: true }), { pointerId }));
}

// localStorage; `broken` makes every use of it throw, as in a browser with site data blocked
export const storage = { items: new Map<string, string>(), broken: false };
const store = () => {
  if (storage.broken) throw new Error('SecurityError');
  return storage.items;
};
vi.stubGlobal('localStorage', {
  getItem: (k: string) => store().get(k) ?? null,
  setItem: (k: string, v: string) => void store().set(k, v),
  removeItem: (k: string) => void store().delete(k),
});
vi.stubGlobal('document', page);
vi.stubGlobal('location', { hash: '', search: '', pathname: '/', reload: () => {} });
vi.stubGlobal('requestAnimationFrame', () => 0);
vi.stubGlobal(
  'window',
  Object.assign(view, { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, location: globalThis.location }),
);
vi.mock('three', async original => ({
  ...(await original<typeof import('three')>()),
  WebGLRenderer: class {
    info = { reset: () => {} };
    capabilities = { getMaxAnisotropy: () => 1 };
    setPixelRatio() {}
    setSize() {}
    render() {}
    clear() {}
    clearDepth() {}
  },
}));
