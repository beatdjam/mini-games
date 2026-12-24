// All sound is synthesised: guns, steel, storm and a score that follows the fight.
import { R, clamp, rr } from './util.js';
export function makeAudio() {
  const A = { on: false, vol: 0.8, level: 0 }; let ac, out, sfx, mus, rev, nb; const last = {};
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  A.start = () => {
    if (ac) { ac.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; ac = new C(); A.on = true;
    out = ac.createGain(); out.gain.value = A.vol; const cp = ac.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 5; cp.attack.value = 0.004; out.connect(cp); cp.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = 0.9; sfx.connect(out); mus = ac.createGain(); mus.gain.value = 0.5; mus.connect(out);
    nb = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    const ir = ac.createBuffer(2, ac.sampleRate * 2.4, ac.sampleRate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); for (let i = 0; i < q.length; i++) q[i] = (R() * 2 - 1) * (1 - i / q.length) ** 3.2; } rev = ac.createConvolver(); rev.buffer = ir; const rg = ac.createGain(); rg.gain.value = 0.32; rev.connect(rg); rg.connect(out);
    const loop = (type, f, q, g) => { const s = ac.createBufferSource(); s.buffer = nb; s.loop = true; const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const k = ac.createGain(); k.gain.value = g; s.connect(b); b.connect(k); k.connect(out); s.start(); return { b, k }; };
    A.rainBed = loop('highpass', 2600, 0.3, 0.035); A.seaBed = loop('lowpass', 260, 0.4, 0.13); A.hum = loop('bandpass', 95, 7, 0); beat = ac.currentTime + 0.1; setInterval(tick, 60);
  };
  A.hold = h => { if (ac) h ? ac.suspend() : ac.resume(); };
  A.mute = m => { if (out) out.gain.value = m ? 0 : A.vol; };
  const ok = (k, gap) => { if (!ac) return false; const t = ac.currentTime; if (last[k] && t - last[k] < gap) return false; last[k] = t; return true; };
  const env = (g, t, a, d, v) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const N = (type, f0, f1, d, v, o = {}) => { const t = ac.currentTime + (o.at || 0), s = ac.createBufferSource(); s.buffer = nb; const b = ac.createBiquadFilter(); b.type = type; b.Q.value = o.q ?? 0.8; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); const g = ac.createGain(); env(g, t, o.a ?? 0.002, d, v); s.connect(b); b.connect(g); let e = g; if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(o.pan || 0, -1, 1); g.connect(p); e = p; } e.connect(o.bus || sfx); if (o.rev) e.connect(rev); s.start(t, R() * 1.5, d + 0.1); };
  const O = (type, f0, f1, d, v, o = {}) => { const t = ac.currentTime + (o.at || 0), s = ac.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); s.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + d); const g = ac.createGain(); env(g, t, o.a ?? 0.002, d, v); s.connect(g); g.connect(o.bus || sfx); if (o.rev) g.connect(rev); s.start(t); s.stop(t + d + 0.1); };
  A.gun = () => { if (!ok('gun', 0.05)) return; N('bandpass', 1700, 300, 0.11, 0.42, { q: 0.6 }); O('square', 150, 48, 0.08, 0.2); N('highpass', 5000, 3000, 0.03, 0.12); };
  A.enemyGun = (v, pan) => { if (!ok('eg', 0.045)) return; N('bandpass', 1100, 260, 0.09, 0.26 * v, { pan, q: 0.9, rev: v > 0.4 }); };
  A.rifle = pan => { if (ok('rf', 0.07)) N('bandpass', 2600, 700, 0.07, 0.11, { pan }); };
  A.clang = k => { if (!ok('cl', 0.035)) return; const f = 420 * (1 + k * 1.5) * rr(0.94, 1.06); O('triangle', f, f * 0.97, 0.16 + k * 0.12, 0.13); O('square', f * 2.76, f * 2.7, 0.06, 0.045); N('highpass', 3500, 2500, 0.03, 0.12); };
  A.bigClang = () => { if (!ac) return; for (const [m, v] of [[1, 0.4], [2.32, 0.2], [3.9, 0.12], [5.1, 0.07]]) O('sine', 92 * m, 90 * m, 1.6, v, { rev: true }); N('lowpass', 900, 60, 0.7, 0.8, { rev: true }); };
  A.boom = (s, v = 1, pan = 0) => { if (!ok('bm' + (s > 1.4), 0.05)) return; N('lowpass', 1500, 45, 0.55 + s * 0.35, 0.75 * v, { rev: true, pan }); O('sine', 95, 26, 0.45 + s * 0.25, 0.75 * v); N('bandpass', 2800, 500, 0.12, 0.25 * v, { pan }); };
  A.whistle = (d, pan) => { if (ok('wh', 0.12)) O('sine', 1700, 520, d, 0.045, { a: d * 0.4 }); };
  A.step = () => { if (ok('st', 0.12)) { N('lowpass', 260, 55, 0.17, 0.42); O('sine', 62, 30, 0.13, 0.3); N('bandpass', 900, 500, 0.05, 0.05, { at: 0.02 }); } };
  A.dash = () => { if (ac) N('bandpass', 420, 1900, 0.34, 0.55, { q: 0.7, a: 0.03 }); };
  A.shieldUp = () => { if (!ac) return; N('bandpass', 700, 260, 0.14, 0.4); O('square', 85, 58, 0.14, 0.16); O('triangle', 520, 480, 0.2, 0.08, { at: 0.09 }); };
  A.shieldDown = () => { if (ac) N('bandpass', 500, 900, 0.12, 0.2); };
  A.crit = () => { if (ok('cr', 0.13)) O('square', 1240, 1240, 0.055, 0.07); };
  A.breach = k => { if (!ac) return; N('lowpass', 3200, 70, 1.1, 1.0, { rev: true }); O('sawtooth', 70 + k * 40, 24, 0.8, 0.5); O('sine', 48, 22, 1.2, 0.95, { rev: true }); N('bandpass', 700, 4200, 0.35, 0.5, { a: 0.02 }); };
  A.deny = () => { if (ac) { O('square', 130, 90, 0.2, 0.16); A.bigClang(); } };
  A.shatter = () => { if (!ac) return; N('highpass', 2500, 900, 0.7, 0.6, { rev: true }); for (let i = 0; i < 6; i++) O('triangle', rr(700, 2300), rr(300, 600), 0.3, 0.1, { at: i * 0.03 }); };
  A.man = () => { if (ok('mn', 0.2)) { O('sawtooth', rr(230, 300), 120, 0.2, 0.06); N('bandpass', 900, 400, 0.14, 0.1); } };
  A.radio = () => { if (!ac) return; O('square', 1900, 1900, 0.03, 0.035); for (let i = 0; i < 9; i++) N('bandpass', rr(700, 1900), rr(600, 1700), rr(0.04, 0.09), 0.07, { q: 5, at: 0.05 + i * 0.075 }); };
  A.radio2 = () => { if (ok('or', 0.25)) { O('square', 1500, 1500, 0.03, 0.03); O('square', 2000, 2000, 0.03, 0.03, { at: 0.05 }); } };
  A.salvo = () => { if (ac && ok('sv', 1)) for (let i = 0; i < 3; i++) O('square', 620 + i * 140, 600 + i * 140, 0.07, 0.09, { at: i * 0.12 }); };
  A.volley = k => { if (!ac) return; N('lowpass', 1800, 260, 0.22 + k * 0.2, 0.3 + k * 0.3); O('triangle', 130, 55, 0.2, 0.18 + k * 0.2); };
  A.good = () => { if (ac) [62, 69, 74, 78].forEach((n, i) => O('triangle', hz(n), hz(n), 0.5, 0.12, { at: i * 0.07, rev: true })); };
  A.thunder = v => { if (ac) { N('lowpass', 420, 40, 3.2, 0.7 * v, { a: 0.06, rev: true }); N('lowpass', 160, 40, 4, 0.5 * v, { a: 0.5 }); } };
  A.charge = d => { if (!ac) return; O('sawtooth', 38, 210, d, 0.22, { a: d * 0.7, rev: true }); N('bandpass', 180, 2400, d, 0.3, { a: d * 0.8, q: 3 }); };
  A.shout = () => { if (!ac) return; for (let i = 0; i < 12; i++) { const f = rr(150, 260), at = rr(0, 0.5); O('sawtooth', f, f * rr(1.1, 1.35), rr(0.8, 1.5), 0.028, { a: 0.18, at, rev: true }); } N('bandpass', 650, 900, 1.6, 0.13, { a: 0.3, q: 1.4, rev: true }); };
  // Score: D minor, 126 bpm. level 0 = storm only, 1 = pulse, 2 = drums, 3 = full, 4 = dawn (D major)
  let beat = 0, st = 0; const S = 60 / 126 / 4;
  const minor = [[38, 62, 65, 69], [34, 58, 62, 65], [41, 60, 65, 69], [36, 60, 64, 67]], major = [[38, 62, 66, 69], [43, 62, 67, 71], [45, 61, 64, 69], [38, 62, 66, 74]];
  const mel = [74, 0, 0, 72, 0, 0, 69, 0, 70, 0, 0, 69, 0, 0, 65, 0, 69, 0, 0, 67, 0, 0, 65, 0, 64, 0, 0, 65, 0, 64, 60, 0], melD = [74, 0, 0, 0, 78, 0, 0, 0, 81, 0, 0, 79, 78, 0, 76, 0, 76, 0, 0, 0, 78, 0, 76, 0, 74, 0, 0, 0, 0, 0, 0, 0];
  const V = (type, n, t, d, v, a = 0.01, cut = 1800) => { const o = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(); o.type = type; o.frequency.value = hz(n); o.detune.value = rr(-7, 7); f.type = 'lowpass'; f.frequency.value = cut; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + Math.max(a, d - 0.08)); g.gain.linearRampToValueAtTime(0.0001, t + d); o.connect(f); f.connect(g); g.connect(mus); g.connect(rev); o.start(t); o.stop(t + d + 0.05); };
  function tick() { if (!ac || ac.state !== 'running') return; while (beat < ac.currentTime + 0.18) { const L = A.level, s = st % 16, bar = Math.floor(st / 16) % 4, ch = (L === 4 ? major : minor)[bar], at = beat - ac.currentTime;
    if (L >= 1) { if (s % 2 === 0) V('sawtooth', ch[0] - (s % 8 === 6 ? 0 : 12) + (s % 8 === 6 ? 7 : 0), beat, S * 1.6, L >= 2 ? 0.12 : 0.08, 0.005, 420 + L * 160); if (s === 0) for (const n of ch.slice(1)) { V('sawtooth', n - 12, beat, S * 16, 0.028 + L * 0.006, 0.4, 700 + L * 260); if (L >= 3) V('sawtooth', n, beat, S * 16, 0.022, 0.5, 1700); } }
    if (L >= 2 && L < 4) { if (s === 0 || s === 6 || s === 10) { O('sine', 120, 40, 0.24, 0.5, { at, bus: mus }); N('lowpass', 400, 90, 0.12, 0.3, { at, bus: mus }); } if (s === 4 || s === 12) { N('bandpass', 1500, 700, 0.17, 0.34, { at, bus: mus, rev: true }); O('triangle', 190, 110, 0.11, 0.25, { at, bus: mus }); } if (L >= 3 && s % 2) N('highpass', 7000, 6000, 0.03, 0.09, { at, bus: mus }); if (bar === 3 && s > 11) O('sine', 170 - s * 5, 60, 0.14, 0.32, { at, bus: mus }); }
    if (L === 4 && s % 8 === 0) O('sine', 88, 38, 0.4, 0.4, { at, bus: mus });
    if (L >= 3) { const n = (L === 4 ? melD : mel)[st % 32]; if (n) { V('square', n - 12, beat, S * 3.4, 0.05, 0.03, 1500); V('sawtooth', n, beat, S * 3.4, L === 4 ? 0.055 : 0.035, 0.05, 2300); } }
    beat += S; st++; } }
  return A;
}
