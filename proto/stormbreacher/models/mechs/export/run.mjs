// STORMBREACHER の機体・歩兵を glb に書き出し、読み直して比べる絵を撮る道具（Node 側）。
// 使い方:
//   node .tasks/sb-models-mechs/export/run.mjs export [name ...]
//   node .tasks/sb-models-mechs/export/run.mjs compare [name ...]
//   node .tasks/sb-models-mechs/export/run.mjs all [name ...]
// Vite を 8767 番で立て、Playwright の Chrome で page.html を開いて browser.ts を呼ぶ。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const outDir = path.resolve(root, '.tasks/sb-models-mechs');
const port = 8767;
const base = `http://localhost:${port}/`;
const ALL_NAMES = ['player', 'ally_sniper', 'ally_scout', 'enemy_grunt', 'enemy_assault', 'enemy_heavy', 'droid'];

const [step = 'all', ...nameArgs] = process.argv.slice(2);
const names = nameArgs.length > 0 ? nameArgs : ALL_NAMES;
for (const name of names) if (!ALL_NAMES.includes(name)) throw new Error(`unknown model: ${name}`);

const statsFile = path.join(here, 'stats.json');
const verifyFile = path.join(here, 'verify.json');
const readJson = file => (fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {});
const writeJson = (file, value) => fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`);

fs.mkdirSync(outDir, { recursive: true });

// ---- Vite ----
const server = spawn('npx', ['vite', '--port', String(port), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'ignore', 'pipe'],
  detached: true,
});
let serverError = '';
server.stderr.on('data', d => {
  serverError += String(d);
});
const stopServer = () => {
  try {
    process.kill(-server.pid);
  } catch {
    // already gone
  }
};
process.on('exit', stopServer);
process.on('SIGINT', () => process.exit(130));
process.on('SIGTERM', () => process.exit(143));

const up = async () => {
  try {
    return (await fetch(base)).ok;
  } catch {
    return false;
  }
};
for (let i = 0; !(await up()); i++) {
  if (i > 120) {
    stopServer();
    throw new Error(`vite did not start on ${port}: ${serverError}`);
  }
  await new Promise(r => setTimeout(r, 250));
}

// ---- Chrome ----
const chromePath =
  process.env.CHROME ||
  (fs.existsSync('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome')
    ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    : undefined);
const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--use-angle=metal', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  page.on('pageerror', error => console.error('[page error]', error.message));
  page.on('console', message => {
    if (message.type() === 'error' || message.type() === 'warning')
      console.log(`[page ${message.type()}] ${message.text()}`);
  });
  await page.goto(`${base}.tasks/sb-models-mechs/export/page.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => typeof window.__exportModel === 'function', null, { timeout: 30000 });

  if (step === 'export' || step === 'all') {
    const stats = readJson(statsFile);
    for (const name of names) {
      const started = Date.now();
      const result = await page.evaluate(async n => await window.__exportModel(n), name);
      const buffer = Buffer.from(result.glbBase64, 'base64');
      const file = path.join(outDir, `${name}.glb`);
      fs.writeFileSync(file, buffer);
      stats[name] = { ...result.stats, file: `${name}.glb`, bytes: buffer.length };
      writeJson(statsFile, stats);
      console.log(
        `exported ${name}.glb (${buffer.length} bytes, ${result.stats.triangles} tris, ${result.stats.meshes} meshes) in ${((Date.now() - started) / 1000).toFixed(1)}s`,
      );
    }
  }

  if (step === 'compare' || step === 'all') {
    const verify = readJson(verifyFile);
    for (const name of names) {
      const started = Date.now();
      const file = path.join(outDir, `${name}.glb`);
      if (!fs.existsSync(file)) throw new Error(`missing ${file}; run export first`);
      const glbBase64 = fs.readFileSync(file).toString('base64');
      const result = await page.evaluate(async ({ n, data }) => await window.__compareModel(n, data), {
        n: name,
        data: glbBase64,
      });
      fs.writeFileSync(path.join(outDir, `compare-${name}-front.png`), Buffer.from(result.front, 'base64'));
      fs.writeFileSync(path.join(outDir, `compare-${name}-rear.png`), Buffer.from(result.rear, 'base64'));
      verify[name] = result.loaded;
      writeJson(verifyFile, verify);
      console.log(
        `compared ${name} (loaded ${result.loaded.meshes} meshes, ${result.loaded.triangles} tris, height ${result.loaded.height.toFixed(3)} m) in ${((Date.now() - started) / 1000).toFixed(1)}s`,
      );
    }
  }
} finally {
  await browser.close();
  stopServer();
}
