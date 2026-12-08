// The page's own values. Everything here is provisional (仮): the battle's values live in src/data/tune.ts.
export const VIEW_TUNE = {
  speeds: [1, 2, 4] as const, // playback speeds, as a multiple of BATTLE_TUNE.dt a second
  batchRuns: 100, // battles the batch button runs
  hpPctSteps: [25, 30, 50, 75] as const, // the HP thresholds the builder offers (%)
};
