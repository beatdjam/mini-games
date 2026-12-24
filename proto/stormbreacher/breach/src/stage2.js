// The second mission: nothing to take, eight wounded men to keep until morning. Each part asks for a different way to stand.
import { groundY } from './world.js';
import { R, angDiff, clamp, damp, rr } from './util.js';

export const Z0 = -620, HOME = { x: 0, z: Z0 + 9 };
export const WALK = { hits: 3, start: -62, stop: -21, speed: 0.95, aim: 3.6, gap: 5.2, line: 2.9 };
const yawTo = (ax, az, bx, bz) => Math.atan2(-(bx - ax), -(bz - az)), fwd = a => [-Math.sin(a), -Math.cos(a)];
const WN = ['ハーヴェイ', 'ルー', 'デューク', 'ミッチ', 'アルフ', 'ノーマン', 'ブルーノ', 'エド', 'クライド', 'ウェス', 'ギル', 'オットー'], RECRUIT = ['コリン', 'ジェフ', 'スコット', 'ダレン', 'マイルズ', 'ネッド', 'ホイト', 'バート', 'リック', 'トム'];
let wid = 9000;

export function post(i, n) { const a = (i - (n - 1) / 2) / Math.max(1, n - 1) * 2.1, r = 7.6; return { x: Math.sin(a) * r * 1.25, z: Z0 + 5 - Math.cos(a) * r }; }
function hurtBed(G, i, x, z, out) { const m = { id: wid++, name: WN[i % WN.length], x, z, y: groundY(x, z), yaw: rr(-0.4, 0.4) + (i % 2 ? 0 : 3.1), hp: 60, speed: 0, crouch: 0, aim: false, pitch: 0, st: 'wounded', dead: false, deadT: 0, lying: true, out, cd: 9, fear: 0 }; G.wnd.push(m); return m; }

export function setup(G, api, roster) {
  const M = G.M; Object.assign(M, { x: 0, z: Z0 - 4.5, yaw: 0 }); G.walls = []; G.wnd = []; G.zone = 10; G.held = 9999; G.focus = { x: 0, z: Z0 - 2 }; G.dark = 0; G.part = 0; G.pt = 0; G.men = [];
  const names = (roster && roster.length ? roster : ['ルイス', 'ハンク', 'オーウェン', 'ピート', 'マーロウ', 'テオ']).slice(0, 12), n = Math.max(8, names.length); let k = 0;
  for (let i = 0; i < n; i++) { const p = post(i, n), m = api.addMan(G, p.x, p.z); const vet = i < names.length; m.name = vet ? names[i] : RECRUIT[k++ % RECRUIT.length]; m.vet = vet; m.hp = m.max = vet ? 78 : 52; m.st = 'post'; }
  for (let i = 0; i < 4; i++) hurtBed(G, i, -3.6 + i * 2.4, HOME.z + (i % 2) * 1.6, false);
  for (let i = 0; i < 4; i++) hurtBed(G, 4 + i, [-13, -4.5, 6, 14.5][i], Z0 - [23, 28, 27, 22][i], true);
  save(G);
}
function save(G) { G.cp2 = { part: G.part, men: G.men.filter(m => !m.dead).map(m => ({ name: m.name, vet: m.vet })), wnd: G.wnd.filter(m => !m.dead).map(m => ({ ...m })), fallen: [...(G.fallen || [])], lost: G.lostMen }; }
export function restore(G, api) {
  const c = G.cp2, M = G.M; Object.assign(M, { x: 0, z: Z0 - 4.5, yaw: 0, press: Math.min(45, G.deaths * 15) }); G.men = []; const men = c.men.slice(); while (men.length < 5) men.push({ name: RECRUIT[(G.deaths * 3 + men.length) % RECRUIT.length], vet: false });
  men.forEach((q, i) => { const p = post(i, men.length), m = api.addMan(G, p.x, p.z); Object.assign(m, q, { st: 'post' }); m.hp = m.max = q.vet ? 78 : 52; }); G.wnd = c.wnd.map(m => ({ ...m, hp: 60, by: 0 })); for (let i = 0; G.wnd.length < 4; i++) hurtBed(G, 8 + (G.deaths + i) % 4, -3.6 + i * 2.4, HOME.z + 1.6 + (i % 2) * 1.6, false); // others are carried in, so a thin night can still be held
  G.fallen = [...c.fallen]; G.lostMen = c.lost; G.part = c.part; G.pt = 0; G.f = {}; G.walker = null; G.dark = c.part === 3 ? 1 : 0; G.zone = 10;
}
const beds = G => G.wnd.filter(m => !m.dead), kinds = (G, k) => G.en.filter(e => e.kind === k && e.hp > 0).length;

// Attackers walk in out of the dark along an arc: angle 0 is dead ahead.
function come(G, api, kind, n, a, spread = 0.35) { for (let i = 0; i < n; i++) { if (G.en.length > 30) return; const q = a + rr(-spread, spread), r = rr(38, 44), x = clamp(Math.sin(q) * r, -32, 32), z = Z0 - Math.cos(q) * r; api.spawn(G, kind, x, z, kind === 'grunt' ? { gx: Math.sin(q) * rr(17, 25), gz: Z0 - Math.cos(q) * rr(17, 25), hold: 0, flank: q, cd: rr(1.5, 3), run: 1, ...(G.gunless ? { hp: 40, max: 40 } : {}) } : { t: i * 0.3 }); } G.on('siege', { side: Math.sign(a) || 1, x: Math.sin(a) * 30, z: Z0 - Math.cos(a) * 30 }); }

// A plate on wheels, pushed towards the sandbags.
function ram(G, api, a) { const r = 40; api.spawn(G, 'ram', clamp(Math.sin(a) * r, -32, 32), Z0 - Math.cos(a) * r, {}); G.on('ram'); G.f0 = G.f0 || {}; if (!G.f0.ram) { G.f0.ram = 1; G.say('ガレット軍曹', '盾を押してくる！ 銃が効かん、溜めた圧で突っ込んで崩してくれ！', 4.2, true); } }

export function script2(G, dt, api) {
  if (G.phase !== 'play') return; G.pt += dt; G.f = G.f || {}; const F = G.f, t = G.pt, once = (k, c, fn) => { if (!F[k] && c) { F[k] = 1; fn(); } }, next = () => { G.part++; G.pt = 0; G.f = {}; for (const m of G.men) if (!m.dead) m.hp = m.max; save(G); }, sg = 'ガレット軍曹';
  G.dark = damp(G.dark, G.part === 3 ? 1 : 0, 1.6, dt); if (!beds(G).length) return api.lose(G, '負傷兵 全滅'); const quiet = () => G.en.length < 3 && !kinds(G, 'ram');
  if (G.part === 0) { once('a', t > 0.6, () => G.say(sg, '負傷兵は動かせない。朝まで、ここで守る。', 3.6)); once('b', t > 4.8, () => G.say('司令部', '夜明けに本隊が着く。それまで持たせてくれ。', 3.4)); G.obj = { s: '教会の負傷兵を守れ', x: 0, z: Z0 - 24 }; if (t > 7) next(); }
  else if (G.part === 1) { // straight ahead, thirty seconds
    once('a', true, () => { come(G, api, 'grunt', 6, 0); G.say(sg, '正面、来るぞ！', 2); }); once('b', t > 8, () => come(G, api, 'grunt', 6, -0.55)); once('r', t > 11, () => ram(G, api, 0.12)); once('c', t > 15, () => { come(G, api, 'hound', 4, 0.6); G.say(sg, '右、自爆型！', 2); }); once('d', t > 20, () => come(G, api, 'grunt', 6, 0.55)); once('e', t > 27, () => { come(G, api, 'hound', 4, -0.7); come(G, api, 'grunt', 5, 0); });
    G.obj = { s: '正面を支えろ', x: 0, z: Z0 - 22, bar: ['夜明けまで', 0.02 + Math.min(1, t / 34) * 0.23] }; if (t > 34 && (quiet() || t > 46)) next(); }
  else if (G.part === 2) { // four are still out there
    once('a', t > 1.5, () => { G.say(sg, '外にまだ取り残されてる！ 迎えに出る、あんたは盾になってくれ！', 4, true); G.on('fetch'); }); once('r', t > 8, () => ram(G, api, R() < 0.5 ? -0.5 : 0.5)); if (t > 3) carry(G); G.trk = (G.trk ?? 3) - dt; if (t > 5 && G.trk < 0) { G.trk = 4.8; const s = R() < 0.5 ? -1 : 1; if (kinds(G, 'grunt') < 7) come(G, api, 'grunt', 4, s * rr(0.1, 0.9)); if (R() < 0.4) come(G, api, 'hound', 2, -s * 0.6); }
    const out = G.wnd.filter(m => m.out && !m.dead); if (!F.n0) F.n0 = out.length; const c = out.length ? out.reduce((a, m) => ({ x: a.x + m.x / out.length, z: a.z + m.z / out.length }), { x: 0, z: 0 }) : { x: 0, z: Z0 - 10 }; G.obj = { s: out.some(w => w.by) ? '救助に出た歩兵を、盾でかばえ' : '取り残された負傷兵を助ける', x: c.x, z: c.z, bar: [`連れ戻した ${F.home || 0} / ${F.n0 || out.length}`, (F.home || 0) / (F.n0 || 4)], out: out.length }; if (t > 4 && !out.length) next(); }
  else if (G.part === 3) { // no lamps: the shield is the only light, and it burns on what it catches
    once('a', t > 0.4, () => { G.on('dark'); G.say(sg, '灯りがやられた！ 何も見えん！', 2.6, true); }); once('b', t > 3.4, () => G.say(sg, 'その盾だ！ 弾を受けて光らせてくれ、そしたら俺たちが撃てる！', 4)); const beat = Math.floor((t - 3) / 5.4); if (t > 3 && t < 34 && F.beat !== beat) { F.beat = beat; const s = beat % 2 ? 1 : -1; come(G, api, 'grunt', 6, s * rr(0.2, 0.95)); if (beat === 1 || beat === 4) ram(G, api, -s * 0.35); if (beat % 3 === 2) come(G, api, 'hound', 3, -s * 0.5); }
    G.obj = { s: '盾を光らせて、味方の目になれ', x: 0, z: Z0 - 20, bar: ['夜明けまで', 0.5 + Math.min(1, t / 36) * 0.22] }; if (t > 36 && (quiet() || t > 48)) next(); }
  else if (G.part === 4) { // the walking battery wants the church
    once('a', t > 1.5, () => { G.walker = { x: rr(-8, 8), z: Z0 + WALK.start, yaw: 0, hits: 0, st: 'walk', t: 0, tx: HOME.x, tz: HOME.z, fall: 0 }; G.on('walker'); G.say(sg, 'なんだ、あの脚は……砲台が、歩いてくる。', 3.4, true); }); once('r', G.walker && G.walker.hits === 1 && G.walker.st === 'walk', () => ram(G, api, G.walker.x > 0 ? -0.6 : 0.6)); once('b', t > 6.5, () => G.say('司令部', '狙いは教会だ。赤い線の上に立って受け止め、撃ち返せ。', 4.2)); G.trk = (G.trk ?? 6) - dt; if (G.walker && G.trk < 0) { G.trk = 8; if (kinds(G, 'grunt') < 7) come(G, api, 'grunt', 5, (R() < 0.5 ? -1 : 1) * rr(0.35, 0.8)); }
    const w = G.walker; if (w) walker(G, dt, api); G.obj = w ? { s: G.M.loaded ? '砲台へ撃ち返せ' : w.st === 'aim' ? '赤い線の上で、砲弾を受け止めろ' : '歩く砲台を止めろ', x: w.x, z: w.z, boss: w.hits, high: 13 } : { s: '……地面が揺れている', x: 0, z: Z0 - 30 }; }
  const rm = G.en.filter(e => e.kind === 'ram' && e.hp > 0).sort((a, b) => b.z - a.z)[0]; if (rm && G.obj) G.obj.alt = { x: rm.x, z: rm.z, y: 4.6, s: G.M.press >= 20 ? '突撃で崩せる' : '圧を溜めて突撃', ram: true };
}

function carry(G) { // one man for each: run out, take him by the collar, drag him home
  const M = G.M; for (const w of G.wnd) { if (!w.out || w.dead) continue; let m = G.men.find(q => q.id === w.by && !q.dead); if (!m) { m = G.men.filter(q => !q.dead && q.st === 'post').sort((a, b) => Math.hypot(a.x - w.x, a.z - w.z) - Math.hypot(b.x - w.x, b.z - w.z))[0]; if (!m) continue; w.by = m.id; m.st = 'fetch'; m.load = w; m.hook = false; G.on('fetchGo', { m, w }); }
    if (!m.hook) { m.gx = w.x; m.gz = w.z + 0.9; if (Math.hypot(m.x - w.x, m.z - w.z) < 1.5) { m.hook = true; G.on('hook', w); } }
    else { m.gx = clamp(w.x * 0.25, -4, 4); m.gz = HOME.z - 1; const d = Math.hypot(m.x - w.x, m.z - w.z); if (d > 1.05) { const k = (d - 1.05) / d; w.x += (m.x - w.x) * k; w.z += (m.z - w.z) * k; w.yaw = yawTo(m.x, m.z, w.x, w.z); } w.y = groundY(w.x, w.z); if (w.z > HOME.z - 3.2) { w.out = false; w.by = 0; G.f.home = (G.f.home || 0) + 1; m.st = 'post'; m.load = null; G.on('home', w); } } } void M;
}

function walker(G, dt, api) {
  const w = G.walker, M = G.M; w.t += dt; if (w.st === 'fall') { w.fall += dt; if (w.fall > 3.2 && G.phase === 'play') { G.phase = 'won'; G.gun.st = 'done'; G.gun.t = 0; M.press = 0; M.loaded = false; G.en.forEach(e => { e.hp = 0; }); G.bul.length = 0; G.on('dawn'); } return; }
  const stop = Z0 + WALK.stop; if (w.st === 'walk') { if (w.z < stop) w.z += WALK.speed * dt * (1 + w.hits * 0.25); w.x += Math.sin(w.t * 0.35) * dt * 0.5; if (w.t > (w.n ? WALK.gap : 6)) { w.st = 'aim'; w.t = 0; w.n = (w.n || 0) + 1; const b = beds(G), q = b[Math.floor(R() * b.length)]; w.tx = clamp(q.x + rr(-1, 1), -6, 6); w.tz = HOME.z; G.on('walkAim'); } }
  else if (w.st === 'aim' && w.t > WALK.aim) {
    const dx = w.tx - w.x, dz = w.tz - w.z, L = Math.hypot(dx, dz), u = ((M.x - w.x) * dx + (M.z - w.z) * dz) / (L * L), off = Math.abs((M.x - w.x) * dz - (M.z - w.z) * dx) / L, face = Math.abs(angDiff(M.yaw, yawTo(M.x, M.z, w.x, w.z))); w.st = 'walk'; w.t = 0; const ok = u > 0.1 && u < 1 && off < WALK.line && M.guard > 0.7 && face < 0.75; G.on('walkFire', { ok, x: ok ? M.x : w.tx, z: ok ? M.z : w.tz });
    if (ok) { M.press = 100; M.over = 0; M.loaded = true; M.push = 20; G.on('walkCaught'); } else { G.on('boom', { x: w.tx, z: w.tz, s: 3 }); for (const m of [...G.wnd, ...G.men]) { const d = Math.hypot(m.x - w.tx, m.z - w.tz); if (d < 5.2) api.hurtMan(G, m, d < 2.4 ? 90 : 34); } if (u > 0 && off < 2) api.hurtMech(G, 40, w.x, w.z); G.say('ガレット軍曹', '教会に当たった！ 次は止めてくれ！', 3, true); } }
  if (w.back !== undefined) { w.back -= dt; if (w.back <= 0) { w.back = undefined; w.hits++; w.t = 0; w.st = 'walk'; G.on('walkHit', { n: w.hits }); if (w.hits >= WALK.hits) { w.st = 'fall'; w.fall = 0; G.on('walkFall'); } } }
}
// Called when the pressure is let go with the battery's own shell in the shield. True if the shot goes back.
export function giveBack(G, yaw) { const w = G.walker, M = G.M; if (!M.loaded || !w) return false; M.loaded = false; const ok = Math.abs(angDiff(yaw, yawTo(M.x, M.z, w.x, w.z))) < 0.3, [fx, fz] = fwd(yaw), d = Math.hypot(w.x - M.x, w.z - M.z); M.press = 0; M.over = 0; M.push = 9; G.on('giveBack', { ok, fx, fz, d }); if (ok) w.back = d / 95; return true; }
// How far the men can see to shoot.
export const sight = G => G.stage === 2 && G.dark > 0.5 ? 9 + (G.M.guard > 0.5 || G.M.press > 5 ? G.M.press * 0.34 : 0) : 99;
