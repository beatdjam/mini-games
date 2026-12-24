// Exports the STORMBREACHER field models to glb, reads each one back with GLTFLoader and saves compare pictures.
//   node .tasks/sb-models-field/export/run.mjs all
//   node .tasks/sb-models-field/export/run.mjs pillbox warden
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const outDir = path.resolve(here, '..');
const PORT = process.env.EXPORT_PORT || '8767';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const argNames = process.argv.slice(2);
const requested = argNames.length === 0 || argNames.includes('all') ? null : argNames;

const up = async () => {
  try {
    return (await fetch(`http://localhost:${PORT}/`)).ok;
  } catch {
    return false;
  }
};
let server = null;
const stop = () => {
  if (server) {
    try {
      process.kill(-server.pid);
    } catch {
      // already gone
    }
    server = null;
  }
};
process.on('exit', stop);
process.on('SIGINT', () => process.exit(130));

if (!(await up())) {
  server = spawn('npx', ['vite', '--port', PORT, '--strictPort'], {
    cwd: root,
    stdio: 'ignore',
    detached: true,
  });
  let ready = false;
  for (let n = 0; n < 120; n++) {
    if (await up()) {
      ready = true;
      break;
    }
    await new Promise(r => setTimeout(r, 500));
  }
  if (!ready) {
    console.error('the dev server did not come up');
    process.exit(1);
  }
}

const browser = await chromium.launch({
  headless: true,
  executablePath: fs.existsSync(CHROME) ? CHROME : undefined,
  args: ['--no-sandbox', '--use-angle=metal'],
});
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 800 } });
  page.on('console', msg => {
    if (msg.type() === 'error' || msg.type() === 'warning') console.log(`[page ${msg.type()}] ${msg.text()}`);
  });
  page.on('pageerror', err => console.log(`[page error] ${err.stack || err.message}`));
  await page.goto(`http://localhost:${PORT}/.tasks/sb-models-field/export/page.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__fieldReady === true, null, { timeout: 120000 });
  const allNames = await page.evaluate(() => window.__fieldModelNames);
  const names = requested ? requested : allNames;

  const statsPath = path.join(here, 'stats.json');
  const verifyPath = path.join(here, 'verify.json');
  const stats = requested && fs.existsSync(statsPath) ? JSON.parse(fs.readFileSync(statsPath, 'utf8')) : {};
  const verify = requested && fs.existsSync(verifyPath) ? JSON.parse(fs.readFileSync(verifyPath, 'utf8')) : {};

  for (const name of names) {
    const t0 = Date.now();
    const result = await page.evaluate(n => window.__exportFieldModel(n), name);
    const glbPath = path.join(outDir, `${name}.glb`);
    fs.writeFileSync(glbPath, Buffer.from(result.glbBase64, 'base64'));
    for (const view of ['front', 'rear']) {
      fs.writeFileSync(path.join(outDir, `compare-${name}-${view}.png`), Buffer.from(result.images[view], 'base64'));
    }
    stats[name] = {
      file: `${name}.glb`,
      fileBytes: fs.statSync(glbPath).size,
      ...result.stats,
      sourceFn: result.sourceFn,
    };
    verify[name] = result.verify;
    console.log(
      `${name}: ${stats[name].fileBytes} bytes, ${stats[name].triangles} tris, ${stats[name].meshes} meshes, ` +
        `${stats[name].height.toFixed(3)} x ${stats[name].width.toFixed(3)} x ${stats[name].depth.toFixed(3)} m ` +
        `(${Date.now() - t0} ms)`,
    );
  }
  fs.writeFileSync(statsPath, JSON.stringify(stats, null, 2) + '\n');
  fs.writeFileSync(verifyPath, JSON.stringify(verify, null, 2) + '\n');
} finally {
  await browser.close();
  stop();
}
