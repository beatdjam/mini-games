// Vitest setup for the page test: puts the page's styles and elements into the document before the game modules load.
// The styles are the page's own stylesheet; the markup is the page's body as it is written.
import '../../src/styles/index.css';
import page from '../../index.html?raw';

// Each test file has a storage of its own, in memory. The real one is shared by the files running at the same time in
// one browser, so a file could start from a save another had just written.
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
