// The development entries a player never sees: a "?dev" in the URL, or the mark a page test sets before the game
// loads. They keep the instant speed, which ends a battle without watching it.

// The window mark a page test sets before it imports the page.
export const DEV_MARK = '__glDev';

export function devToolsEnabled(): boolean {
  if (new URLSearchParams(location.search).has('dev')) return true;
  return (window as unknown as Record<string, boolean | undefined>)[DEV_MARK] === true;
}
