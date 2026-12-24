// Vitest: npm test. The engine tests and each game's e2e test run in Chromium (Vitest browser mode through Playwright).
// CHROME=/path/to/chrome picks the browser (the cloud container's, or google-chrome in CI); otherwise Playwright's own.
// In GitHub Actions the results also go to the job summary, a JUnit file and an HTML report (test-results/).
// A game split into layers has three projects: <id>-unit, <id>-integration (both node) and <id>-e2e (Chromium).
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

const browser = () => ({
  enabled: true,
  headless: true,
  provider: playwright({ launchOptions: process.env.CHROME ? { executablePath: process.env.CHROME } : {} }),
  instances: [{ browser: 'chromium' as const }],
});
// the games import the engine as @engine/... (same alias as vite.config.js; projects do not inherit it)
const ci = !!process.env.GITHUB_ACTIONS;
// every game with a games/<id>/test/ folder is a project of its own; its smoke test boots the game page (setup.ts)
// and simulates thousands of frames, so it gets a long timeout
const games = readdirSync('games').filter(g => existsSync(`games/${g}/test`));

// a node layer: pure functions and the logic run for many frames, without a page
const nodeProject = (id: string, layer: 'unit' | 'integration') => ({
  resolve: { alias: { '@engine': resolve('engine/src') } },
  test: {
    name: `${id}-${layer}`,
    include: [`games/${id}/test/${layer}/**/*.test.ts`],
    environment: 'node' as const,
    // Sector Dive Extended's generator tests loop over many seeds, and the first one is slow while the modules load.
    // The other games keep the default 5 s, so a node test that grows slow shows up
    ...(id === 'sector-dive-ex' ? { testTimeout: 60000 } : {}),
  },
});

const SB_THREE = [
  'three',
  ...['EffectComposer', 'RenderPass', 'ShaderPass', 'UnrealBloomPass'].map(
    f => `three/examples/jsm/postprocessing/${f}.js`,
  ),
  'three/examples/jsm/loaders/GLTFLoader.js',
  'three/examples/jsm/utils/SkeletonUtils.js',
];

// the page layer: the game's page booted in Chromium. A game with a test/e2e/ folder keeps its page tests (and setup.ts)
// there (STORMBREACHER). A game without one (Sector Dive Extended) keeps them where they were, in test/ itself: the
// project reads every test file under test/ except the node layers, and the setup is test/setup.ts
const e2eProject = (id: string) => {
  const own = existsSync(`games/${id}/test/e2e`);
  return {
    resolve: { alias: { '@engine': resolve('engine/src') } },
    // STORMBREACHER uses these parts of three; found only while a test loads, they would make Vite reload the page under it
    ...(id === 'stormbreacher' ? { optimizeDeps: { include: SB_THREE } } : {}),
    test: {
      name: `${id}-e2e`,
      include: own ? [`games/${id}/test/e2e/**/*.test.ts`] : [`games/${id}/test/**/*.test.ts`],
      exclude: own ? [] : [`games/${id}/test/unit/**`, `games/${id}/test/integration/**`, '**/node_modules/**'],
      setupFiles: [own ? `games/${id}/test/e2e/setup.ts` : `games/${id}/test/setup.ts`],
      testTimeout: 60000,
      browser: browser(),
    },
  };
};

// a game that is not split into layers: one Chromium project as before
const gameProject = (id: string) => ({
  resolve: { alias: { '@engine': resolve('engine/src') } },
  test: {
    name: id,
    include: [`games/${id}/test/**/*.test.ts`],
    setupFiles: [`games/${id}/test/setup.ts`],
    testTimeout: 60000,
    browser: browser(),
  },
});

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'engine',
          include: ['engine/test/**/*.test.ts'],
          setupFiles: ['engine/test/setup.ts'],
          browser: browser(),
        },
      },
      ...games.flatMap(id => {
        if (!existsSync(`games/${id}/test/unit`)) return [gameProject(id)];
        // A game with the node layers only (no page test and no setup) gets no empty e2e project.
        const hasPageTest = existsSync(`games/${id}/test/e2e`) || existsSync(`games/${id}/test/setup.ts`);
        return [nodeProject(id, 'unit'), nodeProject(id, 'integration'), ...(hasPageTest ? [e2eProject(id)] : [])];
      }),
    ],
    reporters: ci
      ? [
          'default',
          ['github-actions', { jobSummary: { enabled: true } }],
          'junit',
          ['html', { outputDir: 'test-results/html' }],
        ]
      : ['default'],
    outputFile: { junit: 'test-results/junit.xml' },
  },
});
