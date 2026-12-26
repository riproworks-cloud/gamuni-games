import { initShell, showResult, recordPlay, vibrate, toast, registerSW } from '../../assets/js/core.js';
import '../../assets/js/ads.js';
import * as R from './rules.js';
import { KINDS, ALBUM, MOM } from './data.js';
import { tile, note, mother, colorOf } from './art.js';

const ID = 'jikka', NAME = '実家の片付け、終わらない', KEY = `gamuni:${ID}:save`;
const $ = (id) => document.getElementById(id);
const cv = $('cv'), ctx = cv.getContext('2d');
const C = 16, LW = 128, LH = 189, GX = 8, GY = 8, HY = 144, HS = 42;   // logical pixels
const LIFT = 26;                                                        // a dragged thing floats above the finger
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const load = () => { try { const s = JSON.parse(localStorage.getItem(KEY)); return s?.v === 1 ? { ...R.newGame(), ...s } : null; } catch { return null; } };
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: play on without a save */ } };
let S = load() ?? R.newGame();
if (!S.run) R.startWeek(S);

let drag = null, truckMode = false, mood = 'calm', moodT = 0, shake = 0, endT = 0, t = 0;
let fly = [], bits = [], pops = [], stampT = new Map();
const pickOf = (a) => a[Math.floor(Math.random() * a.length)];

// ---------- sound ----------
let ac;
function beep(list, type = 'square', vol = .035) {
  try {
    ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume();
    let at = ac.currentTime;
    const v = .96 + Math.random() * .08;
    for (const [f, d] of list) {
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type; o.frequency.value = f * v; g.gain.setValueAtTime(vol, at); g.gain.exponentialRampToValueAtTime(.0001, at + d);
      o.connect(g).connect(ac.destination); o.start(at); o.stop(at + d); at += d * .7;
    }
  } catch { /* no audio: play silently */ }
}
document.addEventListener('visibilitychange', () => { if (document.hidden) { ac?.suspend(); cancel(); } });

// ---------- words around the board ----------
const names = (m) => KINDS[m.k].name + (m.k2 ? `と${KINDS[m.k2].name}` : '');
function say(list, m, how = 'calm', sec = 3) { $('say').textContent = pickOf(list).replace('{k}', m ? names(m) : ''); mood = how; moodT = sec; $('sayBox').classList.toggle('is-hot', how === 'alert'); mother($('mom'), how); }
function render() {
  const r = S.run, goal = R.T.goal(S.week);
  $('week').textContent = `第${S.week}週末`;
  $('goal').textContent = `袋 ${Math.min(r.bags, goal)}/${goal}`;
  $('bar').style.width = `${Math.min(1, r.bags / goal) * 100}%`;
  $('next').textContent = `あと${r.mom.left}手で「${names(r.mom)}」を見に来る`;
  $('tea').textContent = `お茶 ×${S.tea}`; $('tea').disabled = !S.tea || r.state !== 'play' || r.mom.left > 9;
  $('truck').textContent = `軽トラ ×${S.truck}`; $('truck').disabled = !S.truck || r.state !== 'play';
  $('truck').setAttribute('aria-pressed', truckMode); $('truck').classList.toggle('is-needed', !truckMode && tight());
  $('albumBtn').textContent = `思い出 ${S.album.length}/${ALBUM.length}`;
}
const hint = (s) => { $('hint').textContent = s; };
const tight = () => S.run.state === 'play' && S.truck > 0 && R.stuck(S);   // nothing fits: only the truck helps, so keep saying so
const baseHint = () => hint(truckMode ? '運び出す荷物を、押し入れの中から選ぶ' : tight() ? 'もう入らない。軽トラで1つ運び出そう' : '引っぱって入れる。軽く押すと向きが変わる');

// ---------- what the rules report ----------
const cx = (i) => GX + (i % R.W) * C + 8, cy = (i) => GY + Math.floor(i / R.W) * C + 8;
function burst(x, y, col, n) { for (let i = 0; i < n; i++) bits.push({ x, y, vx: (Math.random() - .5) * 90, vy: -Math.random() * 80, t: 0, col }); }
function show(ev) {
  if (!ev) return;
  for (const e of ev) {
    if (e.t === 'gone') for (const g of e.cells) { fly.push({ ...g, t: -((g.i % R.W) * .018) }); if (!calm.matches) burst(cx(g.i), cy(g.i), colorOf(g.c.k), g.why === 'box' ? 4 : 2); }
    if (e.t === 'bag') { pops.push({ x: 64, y: 60, s: e.rows > 1 ? `${e.rows}段いっき +${e.n}袋` : '+1袋', t: 0, col: '#ffd84a' }); shake = 1 + e.rows; vibrate(e.rows > 1 ? [15, 30, 25] : 15); beep([[330, .07], [440, .07], [e.rows > 1 ? 880 : 660, .14]]); if (Math.random() < .5) say(MOM.bag, null, 'calm'); }
    if (e.t === 'mom') {
      const m = { k: e.k, k2: e.k2 };
      if (e.cells.length) { say(MOM.come, m, 'alert', 4); e.cells.forEach((i) => stampT.set(i, .3)); vibrate(25); beep([[523, .09], [392, .16]], 'triangle', .07); }
      else { say(MOM.none, m, 'happy'); pops.push({ x: 64, y: 40, s: '先に片付けた +1袋', t: 0, col: '#4dffb8' }); beep([[660, .08], [880, .14]]); }
    }
    if (e.t === 'box') {
      const a = e.card == null ? null : ALBUM[e.card];
      say(MOM.box, null, 'happy', 4); pops.push({ x: 64, y: 82, s: '思い出の箱！', t: 0, col: '#ff9cc6' }); shake = 2; vibrate([20, 40, 20]);
      beep([[523, .09], [659, .09], [784, .09], [1047, .22]], 'triangle', .07);
      toast(a ? `『${a[1]}』 ${a[2]}` : `${KINDS[e.k].name}を、箱ひとつにまとめた`);
    }
    if (e.t === 'tool') pops.push({ x: 64, y: 100, s: '軽トラ +1', t: 0, col: '#5ef0ff' });
    if (e.t === 'tea') { say(MOM.tea, null, 'happy'); beep([[700, .06], [900, .1]], 'sine', .08); }
    if (e.t === 'truck') { vibrate(20); beep([[110, .12], [90, .2]], 'sawtooth', .05); }
    if (e.t === 'tight') baseHint();
    if (e.t === 'won') { endT = 1.1; beep([[523, .1], [659, .1], [784, .1], [1047, .3]]); }
    if (e.t === 'lost') { endT = 1.3; beep([[220, .2], [165, .4]], 'triangle', .08); }
  }
  save(); render();
}
function finish() {
  const r = S.run, won = r.state === 'won';
  const rec = won ? recordPlay(ID, { mode: 'free', score: S.week }) : null;
  if (!won) recordPlay(ID, { mode: 'free', score: S.best });
  const left = r.grid.filter(Boolean).length;
  showResult({
    title: won ? `第${S.week}週末、片付いた` : '押し入れが閉まらない',
    score: `${r.bags}袋`,
    sub: won ? `思い出の箱 ${r.boxes}個${rec.isNewBest ? '・いちばん先の週末' : ''}。来週は、もっと出てくるらしい`
      : `あと${R.T.goal(S.week) - r.bags}袋。母「また来週やればいいじゃない」`,
    shareText: `Gamuni ${NAME}\n第${S.week}週末 ${won ? '片付いた' : '閉まらない'}\nゴミ袋 ${r.bags}・思い出の箱 ${r.boxes}\n押し入れに残った物 ${left}マス`,
    retryLabel: won ? '次の週末へ' : '同じ週末をもう一度',
    onRetry: () => { won ? R.nextWeek(S) : R.again(S); truckMode = false; fly = []; bits = []; pops = []; say(MOM.idle, null); save(); render(); baseHint(); },
  });
}

// ---------- drawing ----------
function fit() {
  const w = Math.round(cv.clientWidth * Math.min(devicePixelRatio || 1, 2.5));
  if (w && cv.width !== w) { cv.width = w; cv.height = Math.round(w * LH / LW); }
  ctx.setTransform(cv.width / LW, 0, 0, cv.height / LH, 0, 0);
}
function thing(it, X, Y, k = 1, alpha = 1) {
  const cs = R.cellsOf(it);
  ctx.save(); ctx.translate(X, Y); ctx.scale(k, k); ctx.globalAlpha = alpha;
  for (const [x, y] of cs) tile(ctx, it.k, x * C, y * C, (dx, dy) => cs.some((p) => p[0] === x + dx && p[1] === y + dy), it.n);
  ctx.restore();
}
const size = (it) => { const cs = R.cellsOf(it); return [Math.max(...cs.map((p) => p[0])) + 1, Math.max(...cs.map((p) => p[1])) + 1]; };
function text(s, x, y, px, col, align = 'center') {
  ctx.font = `${px}px DotGothic16, "MS Gothic", monospace`; ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.lineWidth = 2.4; ctx.lineJoin = 'round'; ctx.strokeStyle = '#100d18'; ctx.strokeText(s, x, y); ctx.fillStyle = col; ctx.fillText(s, x, y);
}
function draw() {
  fit();
  const r = S.run, g = r.grid, sx = calm.matches ? 0 : Math.sin(t * 70) * shake * .5;
  ctx.clearRect(0, 0, LW, LH); ctx.save(); ctx.translate(sx, 0);
  // Closet: wooden frame, back wall, the thin shelf lines that show each row.
  ctx.fillStyle = '#5a3d2b'; ctx.fillRect(0, 0, LW, 144); ctx.fillStyle = '#7d573c'; ctx.fillRect(1, 1, LW - 2, 2); ctx.fillRect(1, 1, 2, 142);
  ctx.fillStyle = '#3d281b'; ctx.fillRect(GX - 2, GY - 2, R.W * C + 4, R.H * C + 4);
  for (let y = 0; y < R.H; y++) { ctx.fillStyle = y % 2 ? '#272038' : '#2c2440'; ctx.fillRect(GX, GY + y * C, R.W * C, C); }
  ctx.fillStyle = 'rgba(255,255,255,.055)';
  for (let x = 1; x < R.W; x++) ctx.fillRect(GX + x * C, GY, .5, R.H * C);
  for (let y = 1; y < R.H; y++) ctx.fillRect(GX, GY + y * C, R.W * C, .5);
  g.forEach((c, i) => {
    if (!c) return;
    const x = i % R.W, y = Math.floor(i / R.W);
    tile(ctx, c.k, GX + x * C, GY + y * C, (dx, dy) => { const a = x + dx, b = y + dy; return a >= 0 && a < R.W && b >= 0 && b < R.H && g[b * R.W + a]?.id === c.id; }, c.id);
    // What she will ask for next: blinking corners two moves before she comes.
    if (!c.keep && r.mom.left <= 2 && (c.k === r.mom.k || c.k === r.mom.k2) && Math.sin(t * 6) > -.2) { ctx.strokeStyle = '#ff9cc6'; ctx.lineWidth = 1.2; ctx.strokeRect(GX + x * C + 2, GY + y * C + 2, C - 4, C - 4); }
    if (c.keep) { const k = stampT.get(i) ?? 0; ctx.save(); ctx.translate(cx(i), cy(i)); ctx.scale(1 + k * 3, 1 + k * 3); note(ctx, -8, -8); ctx.restore(); }
  });
  for (const w of R.wanted(g)) { const i = Math.min(...w); text(`${w.length}/${R.T.box}`, cx(i), cy(i) - 5, 8, '#fff'); }
  // Where it would land, the rows it would finish, and the box it would fill.
  if (drag?.lift && drag.at) {
    const it = r.hand[drag.h], cs = R.cellsOf(it).map(([a, b]) => (drag.at.y + b) * R.W + drag.at.x + a);
    for (let y = 0; y < R.H; y++) { let full = true; for (let x = 0; x < R.W; x++) if (!g[y * R.W + x] && !cs.includes(y * R.W + x)) full = false; if (full) { ctx.fillStyle = 'rgba(255,216,74,.38)'; ctx.fillRect(GX, GY + y * C, R.W * C, C); } }
    thing(it, GX + drag.at.x * C, GY + drag.at.y * C, 1, .5);
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; for (const i of cs) ctx.strokeRect(cx(i) - 7.5, cy(i) - 7.5, 15, 15);
  }
  for (const f of fly) if (f.t < .34) {
    const q = Math.max(0, f.t) / .34, up = f.why === 'truck' ? 0 : -14 * q, k = 1 - q * q;
    ctx.save(); ctx.translate(cx(f.i) + (f.why === 'truck' ? 60 * q * q : 0), cy(f.i) + up); ctx.scale(k, k); ctx.globalAlpha = 1 - q * .5; tile(ctx, f.c.k, -8, -8, () => false);
    if (q < .3) { ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(-8, -8, 16, 16); } ctx.restore();
  }
  // Hallway
  ctx.fillStyle = '#1c1a28'; ctx.fillRect(0, HY + 2, LW, LH - HY - 2); ctx.fillStyle = '#3d3856';
  for (let i = 0; i < 3; i++) { ctx.fillRect(i * 43 + .5, HY + 3, 41, 1); ctx.fillRect(i * 43 + .5, LH - 2, 41, 1); ctx.fillRect(i * 43 + .5, HY + 3, 1, 41); ctx.fillRect(i * 43 + 40.5, HY + 3, 1, 41); }
  r.hand.forEach((it, h) => {
    if (!it || (drag?.lift && drag.h === h)) return;
    const [w, d] = size(it), k = .56 * (drag?.h === h ? 1.08 : 1);
    thing(it, h * 43 + 21 - w * C * k / 2, HY + 23.5 - d * C * k / 2, k);
  });
  if (drag?.lift && !drag.at) { const it = r.hand[drag.h], [w, d] = size(it); thing(it, drag.x - w * C / 2, drag.y - LIFT - d * C / 2, 1, .9); }
  if (truckMode) { ctx.strokeStyle = '#ffd84a'; ctx.lineWidth = 2; ctx.strokeRect(GX - 1, GY - 1, R.W * C + 2, R.H * C + 2); }
  for (const b of bits) { ctx.fillStyle = b.col; ctx.globalAlpha = Math.max(0, 1 - b.t / .5); ctx.fillRect(b.x, b.y, 2, 2); } ctx.globalAlpha = 1;
  for (const p of pops) text(p.s, p.x, p.y - Math.min(1, p.t * 4) * 8, 11 * Math.min(1, .5 + p.t * 5), p.col);
  ctx.restore();
}

// ---------- fingers ----------
const pos = (e) => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * LW / b.width, y: (e.clientY - b.top) * LH / b.height }; };
function aim() {
  const it = S.run.hand[drag.h], [w, d] = size(it);
  const fx = (drag.x - w * C / 2 - GX) / C, fy = (drag.y - LIFT - d * C / 2 - GY) / C;
  let best = null;
  for (let y = Math.floor(fy); y <= Math.floor(fy) + 1; y++) for (let x = Math.floor(fx); x <= Math.floor(fx) + 1; x++) {
    const far = Math.hypot(x - fx, y - fy);
    if (far < .95 && (!best || far < best.far) && R.fits(S.run.grid, it, x, y)) best = { x, y, far };
  }
  if (best && (best.x !== drag.at?.x || best.y !== drag.at?.y)) vibrate(4);
  drag.at = best;
}
function cancel() { drag = null; }
cv.addEventListener('pointerdown', (e) => {
  if (drag || S.run.state !== 'play') return;
  const p = pos(e);
  if (p.y > HY) {
    const h = Math.max(0, Math.min(2, Math.floor(p.x / 43)));
    if (!S.run.hand[h]) return;
    truckMode = false; render();
    drag = { id: e.pointerId, h, x: p.x, y: p.y, x0: e.clientX, y0: e.clientY, lift: false, at: null };
    try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic event */ }
    if (tight()) baseHint(); else hint(S.run.hand[h].name);
    return;
  }
  const x = Math.floor((p.x - GX) / C), y = Math.floor((p.y - GY) / C), i = y * R.W + x;
  if (x < 0 || x >= R.W || y < 0 || y >= R.H || !S.run.grid[i]) return;
  if (truckMode) { truckMode = false; show(R.truck(S, i)); if (S.run.state === 'play') baseHint(); render(); }
  else { const c = S.run.grid[i]; hint(c.keep ? `${c.name}（取っといて。${KINDS[c.k].name}を${R.T.box}マスつなげると箱）` : c.name); }
});
cv.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  Object.assign(drag, pos(e));
  if (!drag.lift && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 9) { drag.lift = true; beep([[300, .04]]); }
  if (drag.lift) aim();
});
cv.addEventListener('pointerup', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  if (drag.lift) { Object.assign(drag, pos(e)); aim(); }
  const d = drag; drag = null;
  if (!d.lift) { const it = S.run.hand[d.h]; it.r = (it.r + 1) % 4; beep([[420, .04]]); vibrate(5); save(); return; }
  if (!d.at) { beep([[160, .08]]); return; }
  const at = d.at; beep([[190, .05], [140, .06]], 'triangle', .09); vibrate(8);
  baseHint();
  show(R.place(S, d.h, at.x, at.y));
});
cv.addEventListener('pointercancel', cancel);
cv.addEventListener('lostpointercapture', (e) => { if (drag?.id === e.pointerId) cancel(); });

$('tea').addEventListener('click', () => show(R.tea(S)));
$('truck').addEventListener('click', () => { truckMode = !truckMode; baseHint(); render(); });
$('albumBtn').addEventListener('click', () => {
  $('cards').replaceChildren(...ALBUM.map(([k, a, b], i) => {
    const li = document.createElement('li');
    if (S.album.includes(i)) { const n = document.createElement('b'); n.textContent = a; li.append(n, b); } else { li.className = 'is-none'; li.textContent = `まだ見つからない（${KINDS[k].name}の箱）`; }
    return li;
  }));
  $('album').showModal();
});
$('albumClose').addEventListener('click', () => $('album').close());

// ---------- loop ----------
let last = 0;
function step(dt) {
  t += dt; shake = Math.max(0, shake - dt * 9);
  for (const l of [fly, bits, pops]) for (const p of l) p.t += dt;
  for (const b of bits) { b.x += b.vx * dt; b.y += b.vy * dt; b.vy += 240 * dt; }
  fly = fly.filter((f) => f.t < .34); bits = bits.filter((b) => b.t < .5); pops = pops.filter((p) => p.t < 1.2);
  for (const [i, v] of stampT) v - dt > 0 ? stampT.set(i, v - dt) : stampT.delete(i);
  if (moodT > 0 && (moodT -= dt) <= 0) { mood = 'calm'; mother($('mom'), mood); $('sayBox').classList.remove('is-hot'); }
  if (endT > 0 && (endT -= dt) <= 0) finish();
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000 || 0); last = now;
  if (document.querySelector('dialog[open]')) { if (drag) cancel(); return; }
  step(dt); draw();
}

initShell({ onModeChange: () => { render(); baseHint(); say(MOM.idle, null); if (S.run.state !== 'play') endT = .3; } });
registerSW();
draw();
requestAnimationFrame(frame);
window.__game = { get s() { return S; }, set s(v) { S = v; render(); draw(); }, R, show, render, draw, cv, pos };
