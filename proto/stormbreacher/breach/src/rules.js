// The fight itself, free of drawing: the shield that takes fire, the pressure it stores, and the men who live behind it.
// Forward is -z. Everything the screen and the speakers need goes out through G.on(event, data).
import { footY, groundY, HALF, GATE_Z } from './world.js';
import * as S2 from './stage2.js';
import { R, angDiff, clamp, damp, lerp, rr } from './util.js';

export const T = {
  walk: 8, guardWalk: 4.7, dash: 25, dashT: 0.24, dashCd: 0.85, hp: 100, shieldW: 3.15, shieldH: 5, shieldOut: 1.9,
  over: 2.4, brokenT: 4.5, minBreach: 20, gunRate: 0.085, gunDmg: 7, gunSpeed: 130, menStart: 12, menMax: 12, manHp: 46,
  repair: 11, soft: 0.52, mortarR: 4.2, mortarT: 2.2,
};
const WALLS = [
  { id: 0, z: -38, parts: [[-25, -15, 25], [-15, -5, 25], [-5, 5, 25], [5, 15, 25], [15, 25, 25]] },
  { id: 1, z: -82, parts: [[-15, -5, 60], [6, 16, 60]] },
  { id: 2, z: -165, parts: [[-19, -9, 45], [8, 18, 85]] },
  { id: 3, z: GATE_Z, parts: [[-9, 9, 999]] },
];
const HID = [2.2, 6, 7.4, 16];

export function newGame(on = () => {}, opt = {}) {
  const G = {
    on, t: 0, phase: 'play', slow: 1, slowT: 0, cut: null, cutsSeen: {}, zone: 0, flags: {}, kills: 0, lostMen: 0, bestCatch: 0, deaths: 0, broke: [],
    M: { x: 0, z: 8.4, y: 0, yaw: 0, vx: 0, vz: 0, hp: T.hp, guard: 0, gTime: 0, press: 0, over: 0, broken: 0, dashT: 0, dashCd: 0, dx: 0, dz: 0, gunCd: 0, side: 1, br: null, hurtT: 9, push: 0, pitch: 0 },
    men: [], en: [], bul: [], zones: [], walls: WALLS.map(w => ({ id: w.id, z: w.z, h: HID[w.id], gap: null, parts: w.parts.map(p => ({ x0: p[0], x1: p[1], cx: (p[0] + p[1]) / 2, need: p[2], alive: true, fuse: w.id === 1 || w.id === 2 ? 0 : 1 })) })),
    held: 30, mortar: { on: false, t: 3, every: 3.6 }, gun: { st: 'idle', t: 0, x: 0, z: 0 }, cp: { z: 3, x: 0, zone: 0, press: 0 }, obj: null, wave: 0, say: (w, s, d, now) => on('radio', { w, s, d, now }),
  };
  G.wnd = []; G.gunless = !!opt.gunless; G.mark = null; G.stage = opt.stage || 1; if (G.stage === 2) { S2.setup(G, api, opt.roster); return G; }
  for (let i = 0; i < T.menStart; i++) addMan(G, (i % 3 - 1) * 1.3, 11.4 + Math.floor(i / 3) * 1.45);
  return G;
}
let uid = 1;
const NAMES = ['ルイス', 'ハンク', 'オーウェン', 'ピート', 'マーロウ', 'ジョン', 'ベック', 'テオ', 'ウォルト', 'シド', 'レイ', 'コール', 'エイモス', 'グレン', 'ニコ', 'フォード', 'ダン', 'イーライ', 'ジャック', 'モーリス', 'サム', 'トビー', 'ヴィンス', 'アーチ', 'ロス', 'キース'];
function addMan(G, x, z) { G.nn = (G.nn || 0) + 1; const m = { id: uid++, name: NAMES[(G.nn - 1) % NAMES.length], slot: 0, x, z, y: footY(x, z), yaw: 0, hp: T.manHp, speed: 0, crouch: 1, aim: false, pitch: 0, st: 'follow', cd: rr(0.5, 2), dead: false, deadT: 0, gx: x, gz: z, react: 0, fear: 0, dodge: 0 }; G.men.push(m); return m; }
function spawn(G, kind, x, z, o = {}) { const S = { grunt: [19, 0.8, 2.5], hound: [18, 0.8, 1.5], nest: [190, 3.4, 5.6], tank: [520, 2.6, 2.8], ram: [150, 1.9, 3.5] }[kind]; const e = { id: uid++, kind, x, z, y: groundY(x, z), hp: S[0], max: S[0], r: S[1], h: S[2], yaw: Math.PI, t: rr(0, 1), cd: rr(0.8, 2.2), burst: 0, ph: R() * 6, gx: x, gz: z, hold: 0, flash: 0, vx: 0, vz: 0, ...o }; G.en.push(e); return e; }
const alive = G => G.men.filter(m => !m.dead), folk = G => (G.wnd.length ? [...G.men, ...G.wnd] : G.men);
const fwd = a => [-Math.sin(a), -Math.cos(a)];
const yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az));
export const reach = p => 9 + 0.2 * p;

function shoot(G, own, x, y, z, tx, ty, tz, sp, spread, dmg, pw, extra) { let dx = tx - x + rr(-1, 1) * spread, dy = ty - y + rr(-0.5, 0.5) * spread, dz = tz - z + rr(-1, 1) * spread; const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; G.bul.push({ x, y, z, vx: dx * sp, vy: dy * sp, vz: dz * sp, own, dmg, pw, l: own === 2 ? 2.6 : 1.1, ...extra }); }

function hurtMech(G, d, fx, fz) { const M = G.M; if (M.br || G.cut || G.phase !== 'play' || M.dashT > 0) return; d *= 1 - Math.min(0.4, G.deaths * 0.13); M.hp -= d; M.hurtT = 0; G.on('hurt', { d, a: yawTo(M.x, M.z, fx, fz) }); if (M.hp <= 0) lose(G, '機体大破'); }
function hurtMan(G, m, d) { if (m.dead || G.cut || (m.out && G.part < 2)) return; // those left outside lie low until the squad goes for them
  m.hp -= d * (m.st === 'assault' ? 0.45 : 1); m.fear = 1; if (m.hp <= 0) { m.dead = true; m.deadT = 0; G.lostMen++; (G.fallen = G.fallen || []).push(m.name); G.on('manDown', m); const n = alive(G).length; if (n === 6 && m.st !== 'wounded') G.say('ガレット軍曹', '半分やられた。後ろを頼む、ブリーチャー！', 3); if (n === 0) lose(G, '歩兵隊 全滅'); } }
function hurtEnemy(G, e, d, src) { if (e.hp <= 0) return; if (e.kind === 'ram' && src !== 'breach') { e.flash = Math.max(e.flash, 0.25); G.on('ramSpat', e); return; } if (e.kind === 'nest' && src !== 'breach') d *= 0.32; if (e.kind === 'tank' && src !== 'breach') { const [fx, fz] = fwd(e.yaw), dx = G.M.x - e.x, dz = G.M.z - e.z; if ((dx * fx + dz * fz) / Math.hypot(dx, dz) > 0.35) d *= 0.35; } e.hp -= d; e.flash = 1; if (e.hp <= 0) { G.kills++; G.on('kill', { e, src }); if (e.kind === 'nest' && src !== 'breach' && !e.doom) { G.M.press = Math.min(99, G.M.press + 22); G.on('salvage', { n: 22 }); if (!G.flags.salv) { G.flags.salv = true; G.say('司令部', '銃座の弾薬が誘爆した。その圧も盾が拾う。使え。', 3.4); } } if (e.kind === 'hound') blast(G, e.x, e.z, 3.6, 26, 0, 'hound'); } }
function blast(G, x, z, r, dmg, man, src) { for (const e of G.en) if (e.hp > 0) { const d = Math.hypot(e.x - x, e.z - z) - e.r; if (d < r) hurtEnemy(G, e, dmg * (1 - Math.max(0, d) / r * 0.5), src); } if (man) for (const m of folk(G)) { const d = Math.hypot(m.x - x, m.z - z); if (d < r) hurtMan(G, m, man * (1 - d / r * 0.6)); } }

const api = { addMan, spawn, lose: (...a) => lose(...a), hurtMan: (...a) => hurtMan(...a), hurtMech: (...a) => hurtMech(...a) };
function lose(G, why) { if (G.phase !== 'play') return; G.phase = 'lost'; G.why = why; G.deaths++; G.on('lost', { why }); }
export function retry(G) { // back to the last captured line with a squad of at least eight
  const c = G.cp, M = G.M;
  G.salvo = null; G.volley = 0; G.en.length = G.bul.length = G.zones.length = 0; Object.assign(M, { x: c.x, z: c.z, vx: 0, vz: 0, hp: T.hp, press: c.press, over: 0, broken: 0, br: null, dashT: 0, guard: 0, yaw: 0, push: 0, hurtT: 9 });
  if (G.stage === 2) { M.hurtT = 9; M.loaded = false; S2.restore(G, api); G.phase = 'play'; G.cut = null; G.slow = 1; G.slowT = 0; G.gun = { st: 'idle', t: 0, x: 0, z: 0 }; G.on('retry'); return; }
  G.men = G.men.filter(m => !m.dead); const n = Math.max(8, c.men || 0); while (G.men.length < n) addMan(G, 0, 0); G.men.forEach((m, i) => { m.x = c.x + (i % 3 - 1) * 1.3; m.z = c.z + 4 + Math.floor(i / 3) * 1.5; m.hp = T.manHp; m.st = 'follow'; m.dodge = 0; });
  M.press = Math.min(45, G.deaths * 15); G.phase = 'play'; G.zone = c.zone; G.lz = -1; G.dry = 0; G.sap = null; G.blow = null; G.flags = { ...c.flags }; G.gun = { st: 'idle', t: 0, x: 0, z: 0 }; G.cut = null; G.slow = 1; G.slowT = 0; G.mortar.on = false; G.mortar.t = 5; G.on('retry');
  const hw = G.walls[c.zone]; if (hw && hw.gap && (hw.id === 1 || hw.id === 2)) G.blow = { w: hw, p: hw.gap, t: 0, lit: false }; // the hole is still there: go on from it
  for (const w of G.walls) if (!w.gap && (w.id === 1 || w.id === 2)) for (const p of w.parts) if (p.need && p.fuse >= 1) p.fuse = 0.5; // knocked down around the blast: the charge has to be set again
}

const inPart = (p, x, pad = 0) => x > p.x0 + pad && x < p.x1 - pad;
function wallStop(G, x, z0, z1, pad) { for (const w of G.walls) { const a = w.z + pad, b = w.z - pad; if ((z0 >= w.z && z1 < a && z1 < z0) || (z0 < w.z && z1 > b && z1 > z0)) { if (w.parts.some(p => !p.alive && inPart(p, x, 0.6))) continue; return w; } } return null; }
function clearShot(G, z0, z1, x0, x1) { for (const w of G.walls) { if (w.id === 0) continue; if ((z0 - w.z) * (z1 - w.z) < 0) { const x = lerp(x0, x1, (w.z - z0) / (z1 - z0)); if (!w.parts.some(p => !p.alive && inPart(p, x))) return false; } } return true; }

function breakWall(G, w, p, M) {
  p.alive = false; if (!w.gap) { w.gap = p; secure(G, w, p); } G.on('wall', { w, p }); G.slow = 0.22; G.slowT = 0.32; void M;
}
function secure(G, w, p) {
  G.zone = w.id + 1; G.broke.push(p.need); G.cp = { x: p.cx, z: w.z - 7, zone: G.zone, press: 0, men: alive(G).length, flags: { ...G.flags } }; G.bul = G.bul.filter(b => b.own !== 2); G.zones.length = 0;
  G.on('secure', { w, p }); if (w.id === 0) { for (const m of alive(G)) { m.st = 'assault'; m.gx = p.cx + rr(-7, 7); m.gz = w.z - rr(5, 12); m.until = G.t + rr(3, 4); } return; }
  const add = w.id === 1 ? Math.min(T.menMax, alive(G).length + 4) - alive(G).length : 0; alive(G).sort((a, b) => a.z - b.z).forEach((m, i) => { if (m.z > w.z + 3) { m.z = Math.min(m.z, w.z + 4 + i * 0.75); m.x = clamp(m.x, p.cx - 3.4 + (i % 4) * 1.6, p.cx + 3.2 - (i % 3) * 1.1); } m.rush = G.t + 2.6; }); for (let i = 0; i < add; i++) { const m = addMan(G, p.cx + rr(-3, 3), w.z + 16 + i * 2.2); m.fresh = true; m.rush = G.t + 3; }
  if (add > 0) G.on('reinforce', { n: add }); G.cp.men = alive(G).length;
  for (const m of alive(G)) { m.st = 'assault'; m.gx = p.cx + rr(-12, 12); m.gz = w.z - rr(17, 27); m.until = G.t + rr(5.5, 7.5); m.hp = T.manHp; }
  for (const e of G.en) if (e.kind === 'nest' && Math.abs(e.z - w.z) < 9) e.doom = G.t + rr(0.9, 2.4);
}

export function step(G, I, dt0) {
  if (G.slowT > 0) { G.slowT -= dt0; if (G.slowT <= 0) G.slow = 1; } const dt = dt0 * (G.slowT > 0 ? G.slow : 1); G.t += dt; if (G.phase === 'play' && !G.cut) G.clock = (G.clock || 0) + dt0; const M = G.M;
  if (G.cut) { G.cut.t += dt0; if (G.cut.t >= G.cut.d) { const c = G.cut; G.cut = null; c.end && c.end(); } }
  if (G.phase === 'lost') { bullets(G, dt); men(G, dt); return; }
  const lock = !!G.cut || G.phase !== 'play'; if (lock) I = { mx: 0, mz: 0, yaw: G.phase === 'won' ? 0 : M.yaw, pitch: 0 };
  if (G.stage === 2) S2.script2(G, dt, api); else { script(G, dt); sappers(G, dt); blow(G, dt); } mech(G, I, dt, dt0); if (!G.cut || G.phase === 'won') { bullets(G, dt); foes(G, dt); mortars(G, dt); } men(G, dt); finale(G, I, dt);
}

function mech(G, I, dt, dt0) {
  const M = G.M, guardWant = I.guard && M.broken <= 0 && !M.br && G.phase === 'play'; M.hurtT += dt; M.dashCd -= dt; M.gunCd -= dt; M.broken = Math.max(0, M.broken - dt); M.pitch = I.pitch || 0;
  const was = M.guard > 0.5; M.guard = clamp(M.guard + (guardWant ? dt * 6.5 : -dt * 5), 0, 1); if (!was && M.guard > 0.5) { M.took = 0; G.on('guard', 1); } if (was && M.guard <= 0.5) { G.on('guard', 0); if (G.gunless && M.gTime > 0.5 && M.broken <= 0 && M.took > 2) { G.vk = Math.min(1, M.took / 20); G.volley = 0.9 + 1.5 * G.vk; for (const m of G.men) if (!m.dead && !['plant', 'fetch', 'cheer'].includes(m.st)) m.cd = rr(0, 0.16); G.on('volley', { k: G.vk }); } } G.volley = Math.max(0, (G.volley || 0) - dt); M.gTime = M.guard > 0.5 ? M.gTime + dt : 0;
  const turn = M.br ? 0 : M.guard > 0.5 ? 3.4 : 9; const da = angDiff(M.yaw, I.yaw); M.yaw += clamp(da, -turn * dt, turn * dt);
  const caught = G.gun.st === 'catch' || G.gun.st === 'hold'; if (M.loaded) M.over = Math.min(M.over, T.over * 0.4);
  // pressure: over the edge it is worth the most, for as long as the plates last
  if (M.press >= 100 && !caught) { M.over += dt; G.on('crit', M.over / T.over); if (M.over > T.over) { M.press = 0; M.over = 0; M.broken = T.brokenT; M.guard = 0; M.push = 16; G.slow = 0.15; G.slowT = 0.12; G.on('shatter'); hurtMech(G, 24, M.x, M.z - 1); } } else if (!caught) M.over = 0;
  if (M.br) return breach(G, dt);
  if (I.fire && !M.lastFire && I.guard) M.buf = 0.22; M.buf = (M.buf || 0) - dt; if (M.buf > 0 && I.guard && M.guard > 0.6) { M.buf = 0;
    if (caught) G.gun.st = 'release'; else if (M.loaded && S2.giveBack(G, I.yaw)) { M.lastFire = true; return; } else if (M.press >= T.minBreach) { const [fx, fz] = fwd(I.yaw); M.yaw = I.yaw; M.br = { p: M.press, crit: M.press >= 100, fx, fz, left: reach(M.press), hit: new Set(), t: 0 }; M.press = 0; M.over = 0; G.on('breach', { k: M.br.p / 100, crit: M.br.crit }); G.slow = 0.12; G.slowT = 0.09; }
    else G.on('deny', { need: T.minBreach });
  }
  M.lastFire = I.fire;
  if (I.dash && M.dashCd <= 0 && !caught) { const l = Math.hypot(I.mx, I.mz) || 1, s = Math.sin(I.yaw), c = Math.cos(I.yaw), mx = I.mx / l, mz = Math.hypot(I.mx, I.mz) < 0.1 ? 1 : I.mz / l; M.dx = mx * c - mz * s; M.dz = -mx * s - mz * c; M.dashT = T.dashT; M.dashCd = T.dashCd; G.on('dash'); }
  let tx = 0, tz = 0; const l = Math.hypot(I.mx, I.mz); if (l > 0.05) { const s = Math.sin(I.yaw), c = Math.cos(I.yaw), k = Math.min(1, l) / l * (M.guard > 0.4 ? T.guardWalk : T.walk) * (I.mz < -0.3 ? 0.75 : 1); tx = (I.mx * c - I.mz * s) * k; tz = (-I.mx * s - I.mz * c) * k; }
  if (caught) tx = tz = 0; if (M.dashT > 0) { M.dashT -= dt; tx = M.dx * T.dash; tz = M.dz * T.dash; M.vx = tx; M.vz = tz; } M.vx = damp(M.vx, tx, 9, dt); M.vz = damp(M.vz, tz, 9, dt);
  M.push = damp(M.push, 0, 5, dt); const [fx, fz] = fwd(M.yaw); moveMech(G, (M.vx - fx * M.push) * dt, (M.vz - fz * M.push) * dt);
  if (G.gunless) lockOn(G, I); else G.mark = null;
  if (!G.gunless && I.fire && M.guard < 0.2 && M.gunCd <= 0 && M.broken < T.brokenT - 0.6 && I.aim) { M.gunCd = T.gunRate; const rx = Math.cos(M.yaw), rz = -Math.sin(M.yaw), px = M.x + rx * 1.72 + fx * 2.7, pz = M.z + rz * 1.72 + fz * 2.7, py = M.y + 2.95; shoot(G, 0, px, py, pz, I.aim.x, I.aim.y, I.aim.z, T.gunSpeed, 0.35, T.gunDmg, 0); G.on('gun', { x: px, y: py, z: pz }); }
  const near = alive(G).filter(m => Math.hypot(m.x - M.x, m.z - M.z) < 12).length; if (M.hurtT > 2.2 && near && M.hp < T.hp) M.hp = Math.min(T.hp, M.hp + T.repair * dt); void dt0;
}
function moveMech(G, dx, dz) { const M = G.M; const HX = G.stage === 2 ? 34 : HALF; M.x = clamp(M.x + dx, -HX + 1.5, HX - 1.5); if (G.stage === 2) dz = clamp(M.z + dz, S2.Z0 - 46, S2.Z0 + 4) - M.z; const nz = M.z + dz; if (!wallStop(G, M.x, M.z, nz, 2.6)) M.z = Math.min(nz, 10); else M.vz = 0; for (const w of G.walls) if (w.gap && Math.abs(M.z - w.z) < 2.4) { const p = w.parts.find(q => !q.alive && inPart(q, M.x, -1)); if (p) M.x = clamp(M.x, p.x0 + 1.6, p.x1 - 1.6); } for (const e of G.en) if (e.kind === 'nest' || e.kind === 'tank') { const ax = M.x - e.x, az = M.z - e.z, r = e.kind === 'nest' ? 6 : 4.2, d = Math.hypot(ax, az); if (d < r && d > 0.01) { M.x += ax / d * (r - d); M.z += az / d * (r - d); } } for (const [rx, rz] of RUINS) { const ax = M.x - rx, az = M.z - rz, d = Math.hypot(ax, az); if (d < 4.6 && d > 0.01) { M.x += ax / d * (4.6 - d); M.z += az / d * (4.6 - d); } } for (const w of G.walls) if (w.id >= G.zone && !w.gap && M.z < w.z + 2.6) { M.z = w.z + 2.6; M.vz = Math.max(0, M.vz); break; } M.x = clamp(M.x, -HX + 1.5, HX - 1.5); M.y = footY(M.x, M.z); }
const RUINS = [[-21, -104], [20, -112], [-22, -130], [22, -142]];

function breach(G, dt) {
  const M = G.M, b = M.br, sp = 46 + b.p * 0.14, d = Math.min(b.left, sp * dt), k = b.p / 100, rad = 2.7 + 2.2 * k; b.t += dt; let nx = clamp(M.x + b.fx * d, -HALF + 1.5, HALF - 1.5); const nz = Math.min(7, M.z + b.fz * d);
  for (const w of G.walls) { if (b.done === w.id || !((M.z > w.z - 1 && nz < w.z + 3.2) || (M.z < w.z - 1 && nz > w.z - 3.2))) continue; if (w.parts.some(p => !p.alive && inPart(p, nx, 0.8))) continue; const gapN = w.parts.find(p => !p.alive && inPart(p, nx, -1.5)); if (gapN) { nx = clamp(nx, gapN.x0 + 1.8, gapN.x1 - 1.8); continue; } const p = w.parts.find(q => q.alive && inPart(q, nx, -0.6)); if (p && b.p + 0.5 >= p.need && p.fuse >= 1) { breakWall(G, w, p, M); b.left = Math.max(b.left, 13); b.done = w.id; nx = clamp(nx, p.x0 + 2, p.x1 - 2); } else { M.br = null; M.press = b.p * 0.55; M.push = 17; G.on('bounce', { need: p ? p.need : 0, had: b.p, fuse: p ? p.fuse : 1 }); endWave(G, b, 0.6); return; } }
  M.x = nx; M.z = nz; M.y = groundY(nx, nz); M.vx = b.fx * 9; M.vz = b.fz * 9; b.left -= d;
  for (const e of G.en) if (e.hp > 0 && !b.hit.has(e.id) && Math.hypot(e.x - M.x, e.z - M.z) < rad + e.r) { b.hit.add(e.id); hurtEnemy(G, e, 160 + b.p * 4.2, 'breach'); if (e.kind === 'tank') { if (e.hp > 0) b.left = Math.min(b.left, 2); else { G.slow = 0.18; G.slowT = 0.3; G.on('pierced', e); } } }
  for (const q of G.bul) if (q.own === 2 && Math.hypot(q.x - M.x, q.z - M.z) < rad + 1.5) q.l = 0; G.on('breachTick', { k });
  if (b.left <= 0.01) { M.br = null; endWave(G, b, 1); if (b.crit) M.hp = Math.min(T.hp, M.hp + 15); }
}
function endWave(G, b, m) { const M = G.M, k = b.p / 100, r = (5 + 7 * k) * m, x = M.x + b.fx * 2.5, z = M.z + b.fz * 2.5; for (const e of G.en) if (e.hp > 0) { const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) - e.r; if (d < r) { hurtEnemy(G, e, 60 + 150 * k, 'breach'); if (e.kind !== 'nest') { e.vx = dx / (d + 1) * 14; e.vz = dz / (d + 1) * 14; } } } G.on('breachEnd', { x, z, r, k, crit: b.crit }); }

function bullets(G, dt) {
  const M = G.M, [fx, fz] = fwd(M.yaw), cx = M.x + fx * T.shieldOut, cz = M.z + fz * T.shieldOut; let n = 0;
  for (const b of G.bul) {
    if (b.l <= 0) continue; b.l -= dt; const ox = b.x, oy = b.y, oz = b.z; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; let gone = false;
    if (b.own === 2) {
      if (M.guard > 0.6 && G.phase === 'play') { const s0 = (ox - cx) * fx + (oz - cz) * fz, s1 = (b.x - cx) * fx + (b.z - cz) * fz; if (s0 >= -0.1 && s1 < 0 && s0 - s1 > 0.001) { const u = s0 / (s0 - s1), hx = lerp(ox, b.x, u), hz = lerp(oz, b.z, u), hy = lerp(oy, b.y, u), lat = (hx - cx) * -fz + (hz - cz) * fx; if (Math.abs(lat) < T.shieldW && hy < M.y + T.shieldH) { gone = true; M.took = (M.took || 0) + b.pw; M.press = Math.min(100, M.press + b.pw); if (b.shell) { M.push = Math.max(M.push, 9); G.bestCatch++; } G.on('block', { x: hx, y: hy, z: hz, pw: b.pw, shell: b.shell, k: M.press / 100 }); } } }
      if (!gone && Math.hypot(b.x - M.x, b.z - M.z) < 1.25 && b.y < M.y + 5.2 && G.phase === 'play' && !M.br) { gone = true; hurtMech(G, b.shell ? b.dmg : b.dmg * T.soft, ox, oz); G.on('mechHit', b); if (b.shell) boomShell(G, b); }
      if (!gone) for (const m of folk(G)) if (!m.dead && Math.abs(m.x - b.x) < 0.9 && Math.abs(m.z - b.z) < 0.9 && Math.hypot(m.x - b.x, m.z - b.z) < 0.55 && b.y < m.y + (m.lying ? 0.95 : m.crouch > 0.5 ? 1.25 : 1.85)) { if (m.crouch > 0.5 && !b.pass && R() < (m.st === 'post' ? (G.gunless ? 0.82 : 0.48) : 0.35)) { b.pass = 1; continue; } gone = true; hurtMan(G, m, b.dmg * (G.gunless && G.stage === 2 ? (m.lying ? 3.2 : 5.2) : 2.7)); G.on('manHit', b); if (b.shell) boomShell(G, b); break; }
    } else for (const e of G.en) if (e.hp > 0 && b.y < e.y + e.h + (e.jy || 0) && b.y > e.y - 0.3) { const dx = b.x - ox, dz = b.z - oz, L = dx * dx + dz * dz || 1, u = clamp(((e.x - ox) * dx + (e.z - oz) * dz) / L, 0, 1); if (Math.hypot(ox + dx * u - e.x, oz + dz * u - e.z) < e.r) { gone = true; hurtEnemy(G, e, b.dmg, b.own ? 'men' : 'gun'); G.on('hit', { x: ox + dx * u, y: b.y, z: oz + dz * u, e, own: b.own }); break; } }
    if (!gone) { for (const w of G.walls) if ((oz - w.z) * (b.z - w.z) <= 0 && w.id && b.y < w.h - 0.4 && !w.parts.some(p => !p.alive && inPart(p, b.x))) { gone = true; G.on('spat', { x: b.x, y: b.y, z: oz, own: b.own }); if (b.shell) boomShell(G, b); break; } }
    if (!gone && b.y < groundY(b.x, b.z)) { gone = true; G.on('dirt', { x: b.x, y: b.y, z: b.z, own: b.own }); if (b.shell) boomShell(G, b); }
    if (!gone) G.bul[n++] = b;
  } G.bul.length = n;
}
function boomShell(G, b) { G.on('boom', { x: b.x, z: b.z, s: 1.5 }); if (Math.hypot(b.x - G.M.x, b.z - G.M.z) < 4 && G.M.guard < 0.5) hurtMech(G, 6, b.x, b.z); blast(G, b.x, b.z, 4, 0, 45, 'shell'); }

function pickTarget(G, e, manShare) { if (e.siege) { const pl = alive(G).filter(m => m.st === 'plant'); if (pl.length && R() < 0.62) return pl[Math.floor(R() * pl.length)]; } if (G.wnd.length && R() < (G.part === 2 ? 0.45 : 0.3)) { const b = G.wnd.filter(m => !m.dead && (G.part === 2 ? m.out : !m.out)); if (b.length) return b[Math.floor(R() * b.length)]; } const ms = alive(G); if (ms.length && R() < manShare) { let best = null, bd = 1e9; for (let i = 0; i < 3; i++) { const m = ms[Math.floor(R() * ms.length)], d = Math.hypot(m.x - e.x, m.z - e.z); if (d < bd) { bd = d; best = m; } } return best; } return G.M; }
// The enemy line keeps time: reload, level the rifles, fire together. The gap between volleys is when the shield can open.
export const SALVO = { rest: 2.3, aim: 0.95, fire: 1.35 };
function salvo(G, dt) {
  const M = G.M, line = G.en.filter(e => e.kind === 'grunt' && !(e.drop > 0) && Math.hypot(e.x - M.x, e.z - M.z) < 32).length, s = G.salvo || (G.salvo = { st: 'rest', t: 0 }); s.t += dt;
  if (s.st === 'rest' && s.t > SALVO.rest && line) { s.st = 'aim'; s.t = 0; s.n = line; G.on('salvo', { n: line }); if (!G.flags.sv1) { G.flags.sv1 = true; G.say('ガレット軍曹', '狙ってくるぞ、閉めろ！ 撃ち終わったら開けてくれ、俺たちが撃つ！', 4, true); } } else if (s.st === 'aim' && s.t > SALVO.aim) { s.st = 'fire'; s.t = 0; } else if (s.st === 'fire' && s.t > SALVO.fire) { s.st = 'rest'; s.t = 0; }
}
function foes(G, dt) {
  const M = G.M; let n = 0; if (G.gunless) salvo(G, dt);
  for (const e of G.en) {
    if (e.hp <= 0) continue; e.t += dt; e.cd -= dt; e.flash = Math.max(0, e.flash - dt * 7); const dx = M.x - e.x, dz = M.z - e.z, dist = Math.hypot(dx, dz);
    if (e.doom && G.t > e.doom) { G.on('charge', e); hurtEnemy(G, e, 9999, 'breach'); continue; }
    if (e.kind === 'nest') {
      const cyc = 4.1, u = (e.t + (e.off || 0)) % cyc; e.warm = u > cyc - 0.75 ? (u - cyc + 0.75) / 0.75 : 0; e.firing = u < 2.35 && dist < (e.range || 78) && clearShot(G, e.z + 3, M.z, e.x, M.x) && M.z > e.z + 4;
      if (u < e.lu || !e.tg || e.tg.dead) e.tg = pickTarget(G, e, 0.62); e.lu = u; if (e.firing) { e.yaw = yawTo(e.x, e.z, e.tg.x, e.tg.z); if (e.cd <= 0) { e.cd = 0.105; const sw = Math.sin(e.t * 3.1) * 2.3; shoot(G, 2, e.x, e.y + 3.35, e.z + 3.6, e.tg.x + sw, (e.tg.y || 0) + (e.tg === M ? 2.4 : 0.9), e.tg.z, 54, 1.0, 3.6, 0.62); G.on('nestGun', e); } }
    } else if (e.kind === 'grunt') {
      if (e.drop > 0) { e.drop -= dt; const u = clamp(1 - e.drop / e.dT, 0, 1); e.x = lerp(e.sx, e.gx, u); e.z = lerp(e.sz, e.gz, u); e.jy = (1 - u) * e.sy + Math.sin(u * Math.PI) * 3.4; if (e.drop <= 0) { e.jy = 0; G.on('land', e); e.hold = 0.2; } }
      else {
        e.hold -= dt; const gd = Math.hypot(e.gx - e.x, e.gz - e.z); if (e.hold <= 0 && gd < 1.2 || dist < 7) { const a = (e.flank || 0) + rr(-0.3, 0.3), r = rr(15, 25), lo = G.stage === 2 ? -1e4 : frontZ(G) + 4, C = G.focus || M, HX = G.stage === 2 ? 33 : HALF; e.gx = clamp(C.x + Math.sin(a) * r, -HX + 2, HX - 2); e.gz = clamp(C.z - Math.cos(a) * r, lo, C.z + 3); if (dist < 7) { e.gx = e.x - dx / dist * 6; e.gz = Math.max(lo, e.z - dz / dist * 6); } if (e.siege && G.sap) { e.gx = clamp(G.sap.p.cx + e.siege * rr(12, 20), -23, 23); e.gz = G.sap.w.z + rr(9, 22); } e.hold = rr(2.2, 4.5); }
        const s = gd > 0.6 ? 5.4 : 0; e.vx = damp(e.vx, s ? (e.gx - e.x) / gd * s : 0, 5, dt); e.vz = damp(e.vz, s ? (e.gz - e.z) / gd * s : 0, 5, dt); for (const o of G.en) if (o !== e && o.kind === 'grunt') { const ax = e.x - o.x, az = e.z - o.z, d = Math.hypot(ax, az); if (d < 1.8 && d > 0.01) { e.vx += ax / d * 7 * dt * 4; e.vz += az / d * 7 * dt * 4; } } e.x = G.stage === 2 ? e.x + e.vx * dt : clamp(e.x + e.vx * dt, -HALF, HALF); const nz = e.z + e.vz * dt; if (!wallStop(G, e.x, e.z, nz, 1.2)) e.z = nz;
        if (!e.tg || e.tg.dead) e.tg = pickTarget(G, e, 0.62); const ty = yawTo(e.x, e.z, e.tg.x, e.tg.z); e.yaw += angDiff(e.yaw, ty) * Math.min(1, dt * 7);
        if (G.gunless) { const s = G.salvo; if (s.st === 'aim') { if (!e.lev && dist < 32) { e.lev = true; e.burst = 5; e.tg = pickTarget(G, e, 0.4); e.cd = rr(0, 0.25); G.on('aimFlash', e); } } else if (s.st === 'fire') { if (e.lev && e.burst > 0 && e.cd <= 0 && s.t > e.cd && clearShot(G, e.z, e.tg.z, e.x, e.tg.x)) { e.burst--; const [fx, fz] = fwd(e.yaw); shoot(G, 2, e.x + fx * 1.4, e.y + 1.7, e.z + fz * 1.4, e.tg.x, (e.tg.y || 0) + (e.tg === M ? 2.2 : 0.9), e.tg.z, 38, 0.9, 3.6, 1.5); G.on('gruntGun', e); e.cd = 0.2; } } else e.lev = false; }
        else if (e.cd <= 0 && dist < 30 && clearShot(G, e.z, e.tg.z, e.x, e.tg.x)) { if (e.burst <= 0) { e.burst = 3; e.tg = pickTarget(G, e, 0.62); G.on('aimFlash', e); e.cd = 0.45; } else { e.burst--; const [fx, fz] = fwd(e.yaw); shoot(G, 2, e.x + fx * 1.4, e.y + 1.7, e.z + fz * 1.4, e.tg.x, (e.tg.y || 0) + (e.tg === M ? 2.2 : 0.9), e.tg.z, 38, 1.1, 3.6, 1.3); G.on('gruntGun', e); e.cd = e.burst ? 0.13 : rr(1.8, 3.2); } }
      }
    } else if (e.kind === 'hound') {
      let tg = M, bd = dist - 3; for (const m of folk(G)) if (!m.dead) { const d = Math.hypot(m.x - e.x, m.z - e.z); if (d < bd) { bd = d; tg = m; } } const d = Math.hypot(tg.x - e.x, tg.z - e.z) || 1, ty = yawTo(e.x, e.z, tg.x, tg.z); e.yaw += angDiff(e.yaw, ty) * Math.min(1, dt * 5); const [fx, fz] = fwd(e.yaw); e.vx = damp(e.vx, fx * 11.5, 5, dt); e.vz = damp(e.vz, fz * 11.5, 5, dt); e.x += e.vx * dt; const nz = e.z + e.vz * dt; if (!wallStop(G, e.x, e.z, nz, 1)) e.z = nz; e.near = d;
      const [mx, mz] = fwd(M.yaw), rx = e.x - M.x, rz = e.z - M.z, al = rx * mx + rz * mz, lt = Math.abs(rx * -mz + rz * mx);
      if (M.guard > 0.6 && al > 0 && al < 3.7 && lt < 3) { e.hp = 0; G.kills++; M.took = (M.took || 0) + 11; M.press = Math.min(100, M.press + 11); M.push = 6; G.on('block', { x: e.x, y: e.y + 1.4, z: e.z, pw: 11, shell: true, k: M.press / 100 }); G.on('boom', { x: e.x, z: e.z, s: 1.1 }); }
      else if (d < 1.9 || dist < 2.4) { e.hp = 0; G.on('boom', { x: e.x, z: e.z, s: 1.3 }); if (dist < 4.4) hurtMech(G, 10, e.x, e.z); blast(G, e.x, e.z, 3.8, 0, 48, 'hound'); }
    } else if (e.kind === 'ram') { // their own moving wall, with a charge behind it: rifles do nothing, only the released pressure stops it
      const C = G.focus || M, tx = S2.HOME.x, tz = S2.HOME.z - 2, d = Math.hypot(tx - e.x, tz - e.z), sp = dist < 3.4 && M.guard > 0.6 && Math.abs(angDiff(M.yaw, yawTo(M.x, M.z, e.x, e.z))) < 0.9 ? 0.2 : 1.9; if (!e.over && e.z > S2.Z0 - 4) { e.over = true; G.on('ramOver', e); G.say('ガレット軍曹', '土嚢を越えられた！ 教会に届くぞ、崩せ！', 2.6, true); } e.yaw = yawTo(e.x, e.z, C.x, C.z); if (d > 0.8) { e.x += (tx - e.x) / d * sp * dt; e.z += (tz - e.z) / d * sp * dt; } e.vx = sp;
      if (d < 1.2) { e.hp = 0; G.on('ramBlow', { x: e.x, z: e.z }); blast(G, e.x, e.z, 9, 0, 120, 'ram'); if (dist < 7) hurtMech(G, 30, e.x, e.z); }
    } else if (e.kind === 'tank') {
      const want = Math.max(M.z - 27, e.stop), mv = e.z < want - 1 ? 1 : 0; e.vz = damp(e.vz, mv * 3.4, 2, dt); e.z += e.vz * dt; const ty = yawTo(e.x, e.z, M.x, M.z); e.ty = (e.ty ?? Math.PI) + clamp(angDiff(e.ty ?? Math.PI, ty), -1.1 * dt, 1.1 * dt); e.yaw = Math.PI;
      if (dist < 62) { if (e.cd <= 0 && !(e.lock > 0)) { e.lock = 1.25; G.on('tankAim', e); } if (e.lock > 0) { e.lock -= dt; if (e.lock <= 0) { e.lock = 0; e.cd = 3.4; const [fx, fz] = fwd(e.ty); shoot(G, 2, e.x + fx * 5, e.y + 2.35, e.z + fz * 5, M.x, M.y + 2, M.z, 72, 0.4, 20, 27, { shell: true }); G.on('tankGun', { x: e.x + fx * 5.2, z: e.z + fz * 5.2, y: e.y + 2.4 }); } } }
    }
    if (e.kind !== 'nest') { e.y = groundY(e.x, e.z); if (e.z > M.z + (e.siege || G.stage === 2 ? 60 : 24)) continue; } G.en[n++] = e;
  } G.en.length = n;
}
const frontZ = G => { if (G.stage === 2) return -1e4; const w = G.walls.find(q => !q.gap); return w ? w.z : GATE_Z; };

function mortars(G, dt) {
  const M = G.M; if (G.mortar.on && G.phase === 'play' && !['aim', 'catch', 'hold'].includes(G.gun.st) && M.press < 80 && !M.br && !G.sap && !G.blow) { G.mortar.t -= dt; if (G.mortar.t <= 0) { G.mortar.t = G.mortar.every * rr(0.8, 1.2); const n = 1; for (let i = 0; i < n; i++) { const ms = alive(G), m = i === 0 && ms.length ? ms[Math.floor(R() * ms.length)] : M; G.zones.push({ x: m.x + rr(-1.5, 1.5) + (M.vx || 0) * 0.7, z: m.z + rr(-1.5, 1.5) + (M.vz || 0) * 0.7, r: T.mortarR, t: -i * 0.35, d: T.mortarT }); } G.on('mortar'); } }
  let n = 0; for (const z of G.zones) { z.t += dt; if (z.t >= z.d) { G.on('boom', { x: z.x, z: z.z, s: 1.9, mortar: true }); const d = Math.hypot(M.x - z.x, M.z - z.z); if (d < z.r + 0.8) hurtMech(G, 17, z.x, z.z); for (const m of folk(G)) { const q = Math.hypot(m.x - z.x, m.z - z.z); if (q < z.r) hurtMan(G, m, q < z.r * 0.62 ? 60 : 14); } blast(G, z.x, z.z, z.r, 60, 0, 'mortar'); continue; } G.zones[n++] = z; } G.zones.length = n;
}

// Four men run to the wall and set charges with their backs to the fight. Only they can do it, and every one lost slows it.
const SAP = { men: 4, sec: 10, near: 27 };
function sappers(G, dt) {
  const s = G.sap, M = G.M, w = G.walls.find(q => !q.gap); if (G.blow || !w || w.id < 1 || w.id > 2 || G.phase !== 'play' || G.cut) { G.sap = null; return; }
  const ready = w.id === 1 ? G.tz > 5 : G.flags.c3;
  if (!s) { const p = w.parts.filter(q => q.need).reduce((a, b) => Math.abs(a.cx - M.x) < Math.abs(b.cx - M.x) ? a : b); if (ready && !w.parts.some(q => q.need && q.fuse >= 1) && Math.hypot(p.cx - M.x, w.z - M.z) < SAP.near) { G.sap = { p, w, t: 0, wave: 0.6, side: R() < 0.5 ? -1 : 1, n: 0 }; G.on('sapStart', { p, w }); G.say('ガレット軍曹', w.id === 1 ? '工兵、前へ！ 爆薬を仕掛ける。背中を守ってくれ！' : '工兵、もう一度だ！ 仕掛け終わるまで頼む！', 3.4, true); } return; }
  s.t += dt; const pool = alive(G); let team = pool.filter(m => m.st === 'plant'); while (team.length < Math.min(SAP.men, pool.length)) { const m = pool.filter(q => q.st !== 'plant').sort((a, b) => Math.hypot(a.x - s.p.cx, a.z - w.z) - Math.hypot(b.x - s.p.cx, b.z - w.z))[0]; if (!m) break; m.st = 'plant'; m.spot = [0, 1, 2, 3].find(i => !team.some(q => q.spot === i)) ?? 0; team = pool.filter(q => q.st === 'plant'); }
  const at = team.filter(m => m.z < w.z + 3.4 && Math.abs(m.x - s.p.cx) < 5); s.at = at.length; s.p.fuse = Math.min(1, s.p.fuse + dt * at.length / SAP.men / (s.p.need > 80 ? 15 : SAP.sec));
  s.wave -= dt; if (s.wave <= 0 && G.en.length < 22) { s.wave = 5.4; s.n++; const sd = s.side; s.side *= -1; const n = s.w.id === 1 ? (s.n === 1 ? 2 : 3) : 3; for (let i = 0; i < n; i++) { const x = clamp(s.p.cx + sd * rr(15, 22), -23, 23), z = w.z + rr(11, 24); spawn(G, 'grunt', x, z, { sx: x + sd * 3, sz: z + rr(-2, 2), sy: 0.5, gx: x, gz: z, drop: 0.7 + i * 0.12, dT: 0.7, jy: 0, siege: sd, cd: rr(0.9, 1.6) }); } if (s.n % 3 === 2) wave(G, 'hound', 2, { side: sd }); G.on('siege', { side: sd, x: s.p.cx + sd * 18, z: w.z + 17 }); }
  if (s.p.fuse >= 1) { team.forEach(m => { m.st = 'follow'; }); G.sap = null; G.blow = { w, p: s.p, t: 0, lit: true }; G.on('sapDone', { p: s.p, w }); G.say('ガレット軍曹', '点火！ 全員、盾の後ろへ！', 2.4, true); }
}
// The charges open the wall. The shield takes the blast for the squad, and that pressure clears whoever waits beyond.
function blow(G, dt) {
  const b = G.blow, M = G.M; if (!b) return; b.t += dt; const { w, p } = b;
  if (b.lit && b.t > 3) { b.lit = false; b.t = 0; p.alive = false; w.gap = p; G.on('wall', { w, p }); G.slow = 0.25; G.slowT = 0.35; const d = Math.hypot(M.x - p.cx, M.z - w.z), took = M.guard > 0.6 && d < 26 && Math.abs(angDiff(M.yaw, yawTo(M.x, M.z, p.cx, w.z))) < 0.8;
    if (took) { M.press = Math.min(99, M.press + 60); M.push = 14; G.on('blastTaken', { n: 60 }); } else if (d < 15) { hurtMech(G, 22, p.cx, w.z); } if (!took) for (const m of alive(G)) if (Math.hypot(m.x - p.cx, m.z - w.z) < 13) hurtMan(G, m, 24);
    for (const e of G.en) if (e.kind === 'nest' && Math.abs(e.z - w.z) < 9) e.doom = G.t + rr(1.5, 4); for (let i = 0; i < (w.id === 1 ? 5 : 7); i++) spawn(G, 'grunt', p.cx + rr(-4.5, 4.5), w.z - rr(7, 15), { gx: p.cx + rr(-4, 4), gz: w.z - rr(6, 13), hold: 7, cd: rr(0.7, 1.8) }); }
  else if (!b.lit) { const left = G.en.filter(e => e.hp > 0 && e.kind === 'grunt' && e.z < w.z && e.z > w.z - 22).length; b.left = left; if (M.z < w.z - 1.5 || (!left && b.t > 1.2) || b.t > 14) { G.blow = null; secure(G, w, p); } }
}
// The machine points and the squad shoots: whoever stands nearest to the way it faces, held until the player clearly looks at another.
// It works behind the closed shield too, so the next volley can be chosen before it opens.
function lockOn(G, I) {
  const M = G.M, see = S2.sight(G) + 6; let e = null, bs = 9; const old = G.mark && G.mark.e;
  if (G.phase === 'play' && !M.br && M.broken <= 0) for (const q of G.en) { if (q.hp <= 0 || q.kind === 'ram' || q.doom) continue; const d = Math.hypot(q.x - M.x, q.z - M.z); if (d > 48 || d > see || !clearShot(G, M.z, q.z, M.x, q.x)) continue; const a = Math.abs(angDiff(I.yaw, yawTo(M.x, M.z, q.x, q.z))); if (a > (q === old ? 0.34 : 0.24) + 0.5 / Math.max(3, d)) continue; const s = a + d * 0.003 + (q.kind === 'nest' ? 0.05 : 0) - (q === old ? 0.07 : 0) - (I.aim && I.aim.e === q ? 0.06 : 0); if (s < bs) { bs = s; e = q; } }
  if (!e) { G.mark = null; return; } if (e === old) return;
  G.mark = { e, n: 0, at: G.t }; if (M.guard < 0.5) for (const m of G.men) if (m.st !== 'fetch' && m.st !== 'plant') m.cd = Math.min(m.cd, rr(0.05, 0.35)); G.on('order', e);
}
function men(G, dt) {
  const M = G.M, [fx, fz] = fwd(M.yaw), live = alive(G); live.forEach((m, i) => { m.slot = i; }); const under = G.en.some(e => (e.kind === 'nest' && e.firing) || (e.kind === 'grunt' && Math.hypot(e.x - M.x, e.z - M.z) < 34)); let n = 0, ready = 0; const see = S2.sight(G);
  for (const w of G.wnd) if (w.dead) w.deadT += dt; else { w.fear = Math.max(0, w.fear - dt); if (!w.fear) w.hp = Math.min(60, w.hp + 2 * dt); }
  for (const m of G.men) {
    if (m.dead) { m.deadT += dt; m.speed = 0; if (m.deadT < 14) G.men[n++] = m; continue; } m.fear = Math.max(0, m.fear - dt); if (!m.fear && m.hp < (m.max || T.manHp)) m.hp = Math.min(m.max || T.manHp, m.hp + 5 * dt); m.cd -= dt; let gx, gz, run = 7.4;
    const zone = G.zones.find(z => z.t > 0.3 && Math.hypot(m.x - z.x, m.z - z.z) < z.r + 0.5);
    if (m.st === 'cheer') { gx = m.gx; gz = m.gz; run = 7.8; }
    else if (zone) { let ax = m.x - zone.x, az = m.z - zone.z; const l = Math.hypot(ax, az) || 1; if (l < 0.5) { ax = 1; az = 0; } gx = zone.x + ax / l * (zone.r + 1.6); gz = zone.z + az / l * (zone.r + 1.6); run = 6.2; }
    else if (m.st === 'post') { const p = S2.post(m.slot, live.length); gx = p.x; gz = p.z; run = 6.5; }
    else if (m.st === 'fetch') { gx = m.gx; gz = m.gz; run = m.hook ? 2.5 : 7.6; if (!m.load || m.load.dead) { m.st = 'post'; m.load = null; } }
    else if (m.st === 'plant' && G.sap) { gx = G.sap.p.cx + (m.spot - 1.5) * 1.25; gz = G.sap.w.z + 2.75; run = 8; }
    else if (m.st === 'assault') { gx = m.gx; gz = m.gz; run = G.t < (m.rush || 0) ? 13 : 8.2; if (G.t > m.until && (M.z < m.z + 6 || G.t > m.until + 4)) m.st = 'follow'; }
    else { const s = m.slot, row = Math.floor(s / 3), col = s % 3 - 1, back = 2.7 + row * 1.35, lat = col * 1.25 + (row % 2 ? 0.25 : -0.25); gx = M.x - fx * back - fz * lat; gz = M.z - fz * back + fx * lat; if (Math.hypot(gx - m.x, gz - m.z) > 22 && under) run = 6.4; }
    for (const w of G.walls) if ((m.z > w.z + 1.2 && gz < w.z + 1.2) || (m.z < w.z - 1.2 && gz > w.z - 1.2)) { if (w.gap) { const p = w.gap; if (Math.abs(m.x - clamp(m.x, p.x0 + 1.4, p.x1 - 1.4)) > 0.05 && Math.abs(m.z - w.z) < 14) { gx = clamp(m.x, p.x0 + 1.8, p.x1 - 1.8); gz = m.z > w.z ? Math.min(m.z, w.z + 4) : Math.max(m.z, w.z - 4); } else gx = clamp(gx, p.x0 + 1.6, p.x1 - 1.6); } else gz = m.z > w.z ? w.z + 2.4 : w.z - 2.4; break; }
    let vx = gx - m.x, vz = gz - m.z; const d = Math.hypot(vx, vz), sp = d < 0.18 ? 0 : Math.min(run, d * 4.5); if (d > 0.001) { vx = vx / d * sp; vz = vz / d * sp; }
    for (const o of live) if (o !== m) { const ax = m.x - o.x, az = m.z - o.z, q = Math.hypot(ax, az); if (q < 0.8 && q > 0.01) { vx += ax / q * 2.2; vz += az / q * 2.2; } }
    const ox = m.x, oz = m.z; m.x += vx * dt; m.z += vz * dt; for (const w of G.walls) if (w.gap && Math.abs(m.z - w.z) < 1.3) { m.x = clamp(m.x, w.gap.x0 + 1.2, w.gap.x1 - 1.2); if (Math.abs(vz) < 1) m.z += (gz < w.z ? -3 : 3) * dt; } if (wallStop(G, m.x, oz, m.z, 1)) m.z = oz; m.far = Math.hypot(m.x - M.x, m.z - M.z) > 45 ? (m.far || 0) + dt : 0; if (m.far > 9) { m.far = 0; m.x = M.x + rr(-2, 2); m.z = M.z + 13; m.st = 'follow'; } m.y = footY(m.x, m.z); const s = Math.hypot(m.x - ox, m.z - oz) / Math.max(dt, 1e-4); m.speed = damp(m.speed, s, 12, dt);
    const shut = G.gunless && M.guard > 0.5 && m.st !== 'assault', behind = (m.st === 'plant' && d < 1) || (m.st === 'post' && d < 1 && (!G.gunless || shut)) || m.st === 'follow' && M.guard > 0.5 && d < 2.5; m.crouch = damp(m.crouch, m.st === 'cheer' ? 0 : m.st === 'assault' ? 0.12 : behind ? 0.8 : under ? (m.speed > 1 ? 0.45 : 0.95) : 0.25, 8, dt);
    let tg = null, bd = shut ? 11 : 40; if (m.cd < 0.25 && m.speed < 5.5 && m.st !== 'cheer' && m.st !== 'plant' && m.st !== 'fetch') for (const e of G.en) if (e.hp > 0 && e.kind !== 'nest' && e.kind !== 'ram') { const q = Math.hypot(e.x - m.x, e.z - m.z); if (q < bd && (G.stage !== 2 || Math.hypot(e.x - M.x, e.z - M.z) < see || q < 8) && clearShot(G, m.z, e.z, m.x, e.x)) { bd = q; tg = e; } }
    if (G.mark && !['cheer', 'plant', 'fetch'].includes(m.st)) { const e = G.mark.e, q = Math.hypot(e.x - m.x, e.z - m.z); if (q < 52 && (G.stage !== 2 || G.dark < 0.5 || Math.hypot(e.x - M.x, e.z - M.z) < see + 6) && clearShot(G, m.z, e.z, m.x, e.x)) { ready++; if (!shut && m.cd < 0.25 && m.speed < 6.5) tg = e; } }
    m.aim = !!tg || (m.aim && m.cd > -0.3 && m.aimHold > 0); m.aimHold = tg ? 0.6 : (m.aimHold || 0) - dt; const wantYaw = tg ? yawTo(m.x, m.z, tg.x, tg.z) : m.speed > 0.9 ? yawTo(0, 0, vx, vz) : M.yaw; if (m.st === 'plant' && d < 1) m.yaw += angDiff(m.yaw, 0) * Math.min(1, dt * 9); else m.yaw += angDiff(m.yaw, wantYaw) * Math.min(1, dt * 9);
    if (tg && m.cd <= 0) { const foc = G.mark && G.mark.e === tg; m.cd = rr(0.75, 1.5) * (m.vet ? 0.72 : 1) * (foc ? 0.42 : 1) * (G.gunless && G.volley <= 0 ? 1.35 : 1) * (G.gunless ? 0.8 : 1) * (shut ? 1.8 : 1); shoot(G, 1, m.x - Math.sin(m.yaw) * 0.8, m.y + (m.crouch > 0.5 ? 0.95 : 1.35), m.z - Math.cos(m.yaw) * 0.8, tg.x, tg.y + 1.4 + (tg.jy || 0), tg.z, 120, foc ? 0.45 : 0.8, (foc && tg.kind === 'nest' ? 26 : foc ? 11 : 8) * (!G.gunless ? 1 : G.volley > 0 ? 1.2 + 1.3 * G.vk : 0.6), 0); G.on('rifle', m); }
    G.men[n++] = m;
  } G.men.length = n; if (G.mark) G.mark.n = ready;
}

const wave = (G, k, count, o = {}) => { const w = frontZ(G); for (let i = 0; i < count; i++) { if (G.en.length > 30) return; if (k === 'grunt') { const x = clamp((o.x ?? rr(-19, 19)) + rr(-4, 4), -23, 23), land = o.z ?? (w + rr(8, 20)); const dT = rr(0.75, 1.05); spawn(G, 'grunt', x, land, { sx: x + rr(-2, 2), sz: o.from ?? w, sy: o.high ?? 5.4, gx: x, gz: land + rr(-2, 2), drop: dT + i * 0.13, dT, jy: 5, flank: o.flank ? o.flank * rr(0.9, 1.3) : rr(-0.25, 0.25) }); } else { const s = o.side ?? (R() < 0.5 ? -1 : 1); spawn(G, 'hound', s * rr(21, 24), clamp(G.M.z - rr(18, 34), w + 3, 40)); } } };

// Nothing left to fire at the shield would leave the wall shut, so the wall itself sends more guns.
function drought(G, dt) {
  const w = G.walls.find(q => !q.gap), M = G.M; if (!w || w.id > 0) return; // only the wire asks for pressure
  const set = w.parts.filter(p => p.need && p.fuse >= 1), need = Math.min(...(set.length ? set : w.parts.filter(p => p.need)).map(p => p.need)), src = G.en.some(e => (e.kind === 'nest' && !e.doom) || e.kind === 'tank');
  G.dry = M.press >= need || src || G.sap || M.z > w.z + 60 || (w.id === 2 && !G.flags.c3) ? 0 : (G.dry || 0) + dt; if (G.dry > 3.2) { G.dry = 0; // someone climbs back to the guns, or armour rolls up: things that keep firing long enough to fill the shield
    if (w.id < 2) spawn(G, 'nest', M.x < -10 ? 0.5 : -21, -77.5, { off: 3.2, range: 92 }); else spawn(G, 'tank', clamp(M.x + (M.x < 0 ? 12 : -12), -14, 14), -160, { stop: -140, cd: 2 });
    if (!G.flags['dry' + w.id]) { G.flags['dry' + w.id] = true; G.say('ガレット軍曹', w.id < 2 ? '銃座に新しい射手が入った！ 受けて溜めてくれ！' : 'もう1両来るぞ！ 主砲を受けて溜めてくれ！', 3.2, true); } }
}
function script(G, dt) {
  const M = G.M, F = G.flags, z = M.z, once = (k, c, fn) => { if (!F[k] && c) { F[k] = true; fn(); } }; G.tz = (G.tz || 0) + dt; if (G.zone !== G.lz) { G.lz = G.zone; G.tz = 0; G.trk = 3; } const cnt = k => G.en.filter(e => e.kind === k).length;
  const heldTo = [30, -44, -98, -178, -260][G.zone]; G.held = damp(G.held, heldTo, 1.2, dt); if (G.phase !== 'play') return; if (!G.cut && G.tz > 4) drought(G, dt);
  if (G.zone === 0) {
    once('a0', true, () => { spawn(G, 'nest', -21, -77.5, { off: 0, range: 92 }); spawn(G, 'nest', 0.5, -77.5, { off: 2.1, range: 92 }); });
    once('a1', G.tz > 0.4, () => G.say('ガレット軍曹', 'ランプが下りるぞ！ 盾を前に、全員その後ろだ！', 3.2));
    once('a2', G.tz > 5, () => G.say('司令部', '弾を受けるほど盾に圧が溜まる。溜めて、前へ解き放て。', 4));
    once('a0b', M.hp < 82 && !F.up, () => G.say('ガレット軍曹', '盾だ！ 盾を構えろ、ブリーチャー！', 3, true)); if (M.guard > 0.5) F.up = true; once('a3', z < -14, () => { for (const x of [-9, -3, 4, 10]) spawn(G, 'grunt', x, -33, { gx: x, gz: -32, hold: 9 }); }); once('a4', G.tz > 17, () => { G.mortar.on = true; G.mortar.every = 8.5; G.say('ガレット軍曹', '迫撃砲だ！ 赤い円は盾じゃ防げん、動け！', 3.2); });
    once('a5', M.press > 40 && z < -14, () => G.say('司令部', '十分溜まった。鉄条網へ向けて、破れ！', 3));
    G.obj = { s: '鉄条網を破れ', x: clamp(M.x, -20, 20), z: -38, need: 25 };
  } else if (G.zone === 1) {
    once('b0', G.tz > 0.6, () => { wave(G, 'grunt', 6); G.say('ガレット軍曹', '抜けた！ 次は防波堤だ、ひびの入った所を狙え！', 3.4); G.mortar.on = true; G.mortar.every = 8; if (!G.en.some(e => e.kind === 'nest')) { spawn(G, 'nest', -21, -77.5, { off: 0 }); spawn(G, 'nest', 0.5, -77.5, { off: 2.1 }); } }); once('b1', G.tz > 9, () => { if (G.sap) return; wave(G, 'hound', 3, { side: 1 }); G.say('ガレット軍曹', '右から自爆型！ 撃て、でなけりゃ盾で受けろ！', 3); });
    if (!G.sap && !G.blow) G.trk -= dt; if (G.trk < 0 && G.tz > 6) { G.trk = 9; if (cnt('grunt') < 5) wave(G, 'grunt', 4, { flank: G.tz > 14 && R() < 0.4 ? (R() < 0.5 ? 0.9 : -0.9) : 0 }); if (G.tz > 18) wave(G, 'hound', 2); }
    const ps = G.walls[1].parts; if (!G.pick || G.pick.line !== 1 || Math.abs(G.pick.p.cx - M.x) > Math.abs(ps[0].cx + ps[1].cx - G.pick.p.cx - M.x) + 6) G.pick = { line: 1, p: Math.abs(ps[0].cx - M.x) < Math.abs(ps[1].cx - M.x) ? ps[0] : ps[1] }; const p = ps.find(a => a.fuse >= 1) || G.pick.p, q = p === ps[0] ? ps[1] : ps[0]; if (G.blow) G.obj = G.blow.lit ? { s: '爆風が来る。壁へ盾を向けろ', x: G.blow.p.cx, z: -80 } : { s: '穴の向こうを、突撃で掃き出せ', x: G.blow.p.cx, z: -90, sweep: true }; else if (G.sap) G.obj = { s: '工兵を守れ', x: G.sap.p.cx, z: -80, sap: G.sap.p.fuse }; else G.obj = { s: 'ひびの前まで、工兵を連れていけ', x: p.cx, z: -80, alt: { x: q.cx, z: -80, s: 'ひび' } };
  } else if (G.zone === 2) {
    once('c0', G.tz > 5.4, () => { if (G.cutsSeen.ships) { wave(G, 'grunt', 6, { from: -140, z: -118, high: 0.5 }); return; } G.cutsSeen.ships = true; G.on('cut', 'ships'); G.cut = { id: 'ships', t: 0, d: 5.2, end: () => { G.say('ガレット軍曹', '援軍なし、か。……上等だ。あんたの背中は俺たちが守る。', 4); wave(G, 'grunt', 6, { from: -140, z: -118, high: 0.5 }); } }; G.say('司令部', '第2波の艇が沈んだ。増援は来ない。……今いる戦力で押し切れ。', 5, true); });
    once('c2', G.tz > 11.5, () => { spawn(G, 'tank', 2, -158, { stop: -128, cd: 3.4 }); G.say('ガレット軍曹', '戦車！ 主砲を盾で受けて、その圧で貫け！', 3.6, true); }); once('c1', G.tz > 20, () => { wave(G, 'hound', 3, { side: -1 }); G.mortar.on = true; G.mortar.every = 9; });
    once('c3', F.c2 && !cnt('tank') && G.tz > 14, () => { spawn(G, 'nest', -21.5, -160.5, { off: 0 }); G.say('司令部', '内壁は2か所薄い。左は薄いが機関銃の正面、右は死角だが厚くて時間がかかる。任せる。', 5); }); once('c4', G.tz > 34, () => wave(G, 'hound', 4)); once('c5', G.tz > 75 && !cnt('tank'), () => spawn(G, 'tank', -5, -160, { stop: -140, cd: 2 }));
    if (!G.sap && !G.blow) G.trk -= dt; if (G.trk < 0 && G.tz > 12) { G.trk = 8; if (cnt('grunt') < 7) wave(G, 'grunt', 5, { from: z - 40, z: Math.max(z - rr(20, 28), -160), high: 0.5, flank: [0, 0, 0.95, -0.95][Math.floor(R() * 4)] }); if (G.tz > 40 && R() < 0.5) wave(G, 'hound', 2); }
    const ps = G.walls[2].parts, tk = G.en.find(e => e.kind === 'tank'); if (!G.pick || G.pick.line !== 2 || Math.abs(G.pick.p.cx - M.x) > Math.abs(ps[0].cx + ps[1].cx - G.pick.p.cx - M.x) + 8) G.pick = { line: 2, p: Math.abs(ps[0].cx - M.x) < Math.abs(ps[1].cx - M.x) ? ps[0] : ps[1] }; const p = ps.find(a => a.fuse >= 1) || G.pick.p, q = p === ps[0] ? ps[1] : ps[0]; G.obj = G.blow ? (G.blow.lit ? { s: '爆風が来る。壁へ盾を向けろ', x: G.blow.p.cx, z: -163 } : { s: '穴の向こうを、突撃で掃き出せ', x: G.blow.p.cx, z: -173, sweep: true }) : G.sap ? { s: '工兵を守れ', x: G.sap.p.cx, z: -163, sap: G.sap.p.fuse } : tk ? { s: '主砲を受けて溜め、戦車を貫け', x: tk.x, z: tk.z, need: 50, tank: true } : F.c3 ? { s: p.need < 50 ? '工兵を、左の薄い壁へ' : '工兵を、右の厚い壁へ', x: p.cx, z: -163, alt: { x: q.cx, z: -163, s: q.need < 50 ? '薄い・銃座の正面' : '厚い・死角' } } : { s: '崩れるな。歩兵とここを支えろ', x: 0, z: -112 };
  } else if (G.zone === 3) {
    once('d0', G.tz > 1, () => { for (const m of alive(G)) m.hp = T.manHp; spawn(G, 'nest', -15.5, GATE_Z + 6.5, { off: 0, range: 52 }); spawn(G, 'nest', 15.5, GATE_Z + 6.5, { off: 2.1, range: 52 }); wave(G, 'grunt', 4, { from: -200, z: -190, high: 0.5 }); G.say('ガレット軍曹', '門だ……でかいのがこっちを向いてる。', 3); }); G.mortar.on = false; G.trk -= dt; if (G.trk < 0 && G.gun.st === 'idle') { G.trk = 9; if (cnt('grunt') < 4) wave(G, 'grunt', 3, { from: -215, z: Math.max(z - 22, -222), high: 0.5 }); }
    G.obj = G.gun.st === 'aim' ? { s: '盾を構えろ。全員の前で受け止めろ', x: 0, z: GATE_Z } : { s: '要塞の門を破れ', x: 0, z: GATE_Z, need: 100 };
  }
}

// The last beat: the fortress gun's one shot is the biggest danger and the only thing strong enough to open the gate.
function finale(G, I, dt) {
  const g = G.gun, M = G.M; if (G.zone !== 3 || G.phase !== 'play') return; g.t += dt; const track = () => { g.x = damp(g.x, M.x, 5, dt); g.z = damp(g.z, M.z, 5, dt); };
  if (g.st === 'idle') { track(); if (M.z < -186 && g.t > 0 && (g.t > 6 || M.z < -200) && G.tz > 11) { g.st = 'aim'; g.t = 0; g.x = M.x; g.z = M.z; G.on('gunAim'); G.say('司令部', '要塞砲が照準！ あの圧だ、門を抜けるのはあれしかない。受け止めろ、ブリーチャー！', 5.4, true); } }
  else if (g.st === 'aim') { track(); M.z = Math.min(M.z, -171); if (g.t > 5.6) { const ok = M.guard > 0.7 && Math.abs(angDiff(M.yaw, yawTo(M.x, M.z, 0, GATE_Z))) < 0.7; G.on('gunFire', { x: M.x, z: M.z }); if (ok) { g.st = 'catch'; g.t = 0; M.press = 100; M.over = 0; G.zones.length = 0; for (const e of G.en) if (e.kind !== 'nest') hurtEnemy(G, e, 999, 'breach'); G.bul = G.bul.filter(b => b.own !== 2); G.on('caught'); } else { g.st = 'idle'; g.t = -3; G.on('boom', { x: M.x, z: M.z, s: 3.4 }); const inv = M.dashT > 0; hurtMech(G, inv ? 30 : 58, 0, GATE_Z); for (const m of G.men) { const d = Math.hypot(m.x - M.x, m.z - M.z); if (d < 9) hurtMan(G, m, R() < 0.5 ? 60 : 12); } if (G.phase === 'play') G.say('ガレット軍曹', '次が来る！ 門に向けて盾を構えろ！', 4); } } }
  else if (g.st === 'catch') { M.press = 100; moveMech(G, 0, Math.max(0, 1 - g.t / 2.1) * 5.4 * dt); M.yaw += angDiff(M.yaw, yawTo(M.x, M.z, 0, GATE_Z)) * Math.min(1, dt * 3); if (g.t > 2.1) { g.st = 'hold'; g.t = 0; G.on('holdReady'); } }
  else if (g.st === 'hold') { M.press = 100; if (g.t > 7) g.st = 'release'; }
  else if (g.st === 'release') { const ax = clamp(M.x, -4, 4), ya = yawTo(M.x, M.z, ax, GATE_Z); M.yaw = ya; const [fx, fz] = fwd(ya), d = Math.hypot(M.x - ax, M.z - GATE_Z); g.st = 'fly'; g.t = 0; g.fx = fx; g.fz = fz; g.left = d + 7; M.press = 0; M.guard = 1; G.phase = 'won'; G.on('finalBreach'); G.slow = 0.1; G.slowT = 0.25; }
}
export function won(G, dt) { // runs while the gate falls and the squad pours in
  const g = G.gun, M = G.M; if (g.st === 'fly') { const d = Math.min(g.left, 62 * dt * (G.slowT > 0 ? G.slow : 1)); M.x += g.fx * d; M.z += g.fz * d; M.y = groundY(M.x, M.z); M.vx = g.fx * 9; M.vz = g.fz * 9; M.guard = 1; g.left -= d; if (!g.hit && M.z < GATE_Z + 4) { g.hit = true; G.walls[3].parts[0].alive = false; G.walls[3].gap = G.walls[3].parts[0]; G.zone = 4; G.on('gate'); G.slow = 0.16; G.slowT = 1.1; for (const e of G.en) e.hp = 0; } if (g.left <= 0) { g.st = 'done'; g.t = 0; M.guard = 0; G.on('wonStop'); alive(G).forEach((m, i) => { m.st = 'cheer'; m.x = clamp((i % 4 - 1.5) * 3.6 + rr(-0.6, 0.6), -7, 7); m.z = GATE_Z + 13 + i * 2.3; m.gx = clamp(M.x + (i % 2 ? 1 : -1) * rr(2.8, 6), -7, 7); m.gz = GATE_Z - 34 - rr(0, 14); }); } } else { g.t += dt; M.guard = Math.max(0, M.guard - dt * 2); }
}

export function aimPoint(G, o, d) { // what the crosshair rests on, with a little forgiveness
  let best = null, bt = 95; for (const e of G.en) { if (e.hp <= 0) continue; const cy = e.y + e.h * 0.55 + (e.jy || 0), rx = e.x - o.x, ry = cy - o.y, rz = e.z - o.z, t = rx * d.x + ry * d.y + rz * d.z; if (t < 6 || t > bt) continue; const m = Math.hypot(rx - d.x * t, (ry - d.y * t) * 0.8, rz - d.z * t); if (m < e.r + 0.35 + t * 0.014) { bt = t; best = e; } }
  if (best) { const l = best.kind === 'grunt' || best.kind === 'hound' ? 0.09 : 0; return { x: best.x + best.vx * l, y: best.y + best.h * 0.6 + (best.jy || 0), z: best.z + best.vz * l, e: best }; }
  for (let t = 8; t < 95; t += 1.5) { const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t; if (y < groundY(x, z)) return { x, y, z }; } return { x: o.x + d.x * 95, y: o.y + d.y * 95, z: o.z + d.z * 95 };
}
export { alive, wave, spawn, folk };
