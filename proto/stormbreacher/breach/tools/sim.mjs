import { newGame, step, won, retry, alive } from '../src/rules.js';
import { bot } from './bot.js';
const N = +process.argv[2] || 60;
for (const skill of [0.95, 0.6, 0.25]) { let W = 0, T1 = 0, D = 0, men = 0; const zt = [0, 0, 0, 0], ds = [0, 0, 0, 0], why = {}; let guard = 0, tot = 0;
  for (let i = 0; i < N; i++) { const G = newGame((k, d) => { if (k === 'lost') { ds[Math.min(3, G.zone)]++; why[d.why] = (why[d.why] || 0) + 1; } }), st = { right: i % 2 }; let t = 0; while (t < 900 && G.gun.st !== 'done' && G.deaths < 12) { step(G, bot(G, st, skill), 1 / 60); if (G.phase === 'won') won(G, 1 / 60); if (G.phase === 'lost') retry(G); t += 1 / 60; if (G.zone < 4) zt[G.zone] += 1 / 60; tot++; if (G.M.guard > 0.5) guard++; } if (G.gun.st === 'done') { W++; T1 += t; men += alive(G).length; } D += G.deaths; }
  console.log(`skill ${skill}: clear ${W}/${N} time ${(T1 / W).toFixed(0)}s deaths ${(D / N).toFixed(2)} men ${(men / W).toFixed(1)} zones ${zt.map(x => (x / N).toFixed(0)).join('/')} lostAt ${ds.join('/')} guard ${(guard / tot * 100).toFixed(0)}% ${JSON.stringify(why)}`); }
