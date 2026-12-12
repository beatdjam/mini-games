// The page's entry: the game and the tests reach the page from here. The startup is in app/boot.ts and the button
// wiring is in app/wiring.ts; this file only re-exports the entries those callers use.
export { startPage, setNextSeedForTest } from './app/boot.ts';
