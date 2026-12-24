// Vitest setup for the page tests: puts the page's elements and styles into the document before the game's modules load.
import page from '../../index.html?raw';
import '../../src/style.css';

// Each test file has a storage of its own, in memory: the real one is shared by the files running at the same time.
const kept = new Map<string, string>();
Object.defineProperty(window, 'localStorage', {
  configurable: true,
  value: {
    getItem: (k: string) => kept.get(k) ?? null,
    setItem: (k: string, v: string) => void kept.set(k, String(v)),
    removeItem: (k: string) => void kept.delete(k),
    clear: () => kept.clear(),
    key: (n: number) => [...kept.keys()][n] ?? null,
    get length() {
      return kept.size;
    },
  },
});
const doc = new DOMParser().parseFromString(page, 'text/html');
document.body.innerHTML = doc.body.innerHTML;
