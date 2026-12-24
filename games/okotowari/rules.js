// Folding a paper of refusals. Pure rules: no drawing, no clock (also used by tools/bot-okotowari.mjs).
import { LETTERS, TOOLS, CARE, FOES, LOCKS, ASKS } from './data.js';
import { rng } from '../../assets/js/core.js';

export const T = {
  sit: [26, 48, 42, 66, 67, 85, 103, 144, 138, 162, 186, 264], push: [7, 9, 11, 13, 13, 16, 17, 20, 20, 23, 26, 29],
  wave: [.6, 1, 1.4], late: 7, lateUp: .25, hp: 40, heal: 6, tea: 12, tools: 5, folds: 3, cases: 12, more: .08,
};
export const DIRS = ['L', 'R', 'U', 'D'];                                // the edge that moves; a fold is DIRS index * 2 + (lines - 1)
export const newGame = () => ({ v: 1, best: 0, clears: 0, open: [], book: {}, run: null });
export const has = (r, t) => r.tools.includes(t);
export const amount = (r, n = r.n) => (n <= T.cases ? 1 : (1 + T.more) ** (n - T.cases));
const at = (a, n) => a[Math.min(n, a.length) - 1];
const dice = (r, use) => rng(`${r.seed}|${r.n}|${use}`);
const shuffled = (a, d) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(d() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- paper ----------
// A face is cell * 2 + side (0 front, 1 back). ink[face] = { k, v, up } or null. wet[face] = turns until it may work again.
const cache = new Map();
/** Every way to fold: Map from "code,code" to { folds, touch: [{ step, a, b, thick, x, y }], w, h, grid, top }. */
export function listFolds(w, h, flip, holes, max) {
  const key = [w, h, flip, holes.join('.'), max].join('/');
  if (cache.has(key)) return cache.get(key);
  if (cache.size > 60) cache.clear();
  const out = new Map(), start = [];
  for (let y = 0; y < h; y++) { start.push([]); for (let x = 0; x < w; x++) start[y].push([{ i: y * w + x, up: flip ? 1 : 0 }]); }
  // The face that is met on top of a pile; a hole lets the one below through, once.
  const top = (s) => { let q = s[s.length - 1]; if (holes.includes(q.i)) { q = s[s.length - 2]; if (!q || holes.includes(q.i)) return -1; } return q.i * 2 + q.up; };
  const walk = (grid, folds, touch) => {
    const W = grid[0].length, H = grid.length;
    out.set(folds.join(), { folds, touch, w: W, h: H, grid });
    if (folds.length >= max) return;
    for (let code = 0; code < 8; code++) {
      const dir = code >> 1, d = (code & 1) + 1, n = dir < 2 ? W : H; if (d > n - d) continue;
      const nw = dir < 2 ? W - d : W, nh = dir < 2 ? H : H - d, g = [], t = touch.slice();
      for (let y = 0; y < nh; y++) { g.push([]); for (let x = 0; x < nw; x++) {
        const ox = dir === 0 ? x + d : x, oy = dir === 2 ? y + d : y, stay = grid[oy][ox];
        const mx = dir === 0 ? 2 * d - 1 - ox : dir === 1 ? 2 * (W - d) - 1 - ox : ox, my = dir === 2 ? 2 * d - 1 - oy : dir === 3 ? 2 * (H - d) - 1 - oy : oy;
        const move = (dir < 2 ? mx >= 0 && mx < W && (dir === 0 ? mx < d : mx >= W - d) : my >= 0 && my < H && (dir === 2 ? my < d : my >= H - d)) ? grid[my][mx] : null;
        if (!move) { g[y].push(stay); continue; }
        t.push({ step: folds.length, a: top(stay), b: top(move), thick: stay.length + move.length, x: ox, y: oy });
        g[y].push([...stay, ...move.slice().reverse().map((q) => ({ i: q.i, up: 1 - q.up }))]);
      } }
      walk(g, [...folds, code], t);
    }
  };
  walk(start, [], []);
  cache.set(key, out); return out;
}
export const foldsMax = (r) => { const m = T.folds + (has(r, 'ruler') ? 1 : 0); return r.foe?.k === 'toriaezu' || r.foe?.k2 === 'toriaezu' ? (r.foe.turn % 2 ? m : 2) : m; };
export const isFoe = (r, k) => r.foe?.k === k || r.foe?.k2 === k;
export const shapes = (r) => listFolds(r.w, r.h, !!r.foe?.flip, r.holes, foldsMax(r));
/** May this row of folds be used now? The held corner must not move first. */
export function allowed(r, folds) {
  if (!shapes(r).has(folds.join())) return false;
  if (folds.length && r.foe?.corner != null && isFoe(r, 'kado')) {
    const x = r.foe.corner % r.w, y = Math.floor(r.foe.corner / r.w), dir = folds[0] >> 1, d = (folds[0] & 1) + 1;
    if ([x < d, x >= r.w - d, y < d, y >= r.h - d][dir]) return false;
  }
  return true;
}
export const mult = (n) => (n >= 9 ? 4 : n >= 5 ? 3 : n >= 3 ? 2 : 1);
export const spilled = (r, face) => isFoe(r, 'ocha') && r.foe.turn % 2 === 0 && !(face & 1) && r.foe.spill === (face >> 1) % r.w;
export const cap = (r) => 11 + r.n, less = (r) => 3 + Math.floor(r.n / 3), grow = (r) => 3 + r.n;

// ---------- one turn ----------
export function pushAt(r, turn) {
  const f = r.foe, b = at(T.push, r.n) * amount(r) * (turn >= T.late ? 1 + (turn - T.late + 1) * T.lateUp : 1);
  if (isFoe(r, 'nagai')) return turn < 4 ? 0 : Math.round(b * (turn === 4 ? 2.6 : 1.2));
  return Math.round(b * T.wave[(turn - 1) % 3]);
}
export const pushNow = (r) => pushAt(r, r.foe.turn) + (isFoe(r, 'maa') ? Math.min(20, r.foe.dans * 3) : 0);
/** What the folds would do. Changes nothing: the preview and the real turn both use this. */
export function resolve(r, folds) {
  const shape = shapes(r).get(folds.join()), f = r.foe, last = folds.length - 1;
  const o = { dmg: 0, ma: r.carry, later: 0, push: 0, loss: 0, hits: [], used: new Map(), keep: new Set(), grow: [], hold: false, thick: 1, pairs: 0, counts: {}, back: 0, stapled: false };
  const whites = has2(r, 'yohaku') ? Math.min(10, blanks(r)) : 0;
  const read = (face) => {
    if (face < 0) return { blank: false };
    const q = r.ink[face];
    if (q) { if (q.k === 'ni') return { ni: true }; if (r.wet[face] || spilled(r, face) || (o.used.has(face) && !o.keep.has(face))) return { dull: true }; return { k: q.k, v: q.v, face }; }
    if ((face & 1) && has(r, 'tracing')) { const g = face - 1, p = r.ink[g]; if (p && p.k !== 'ni' && !r.wet[g] && !spilled(r, g) && !o.used.has(g)) return { k: p.k, v: p.v, face: g, thin: true }; }
    return { blank: true };
  };
  for (const t of shape.touch) {
    o.thick = Math.max(o.thick, t.thick);
    const A = read(t.a), B = read(t.b), m = mult(t.thick), note = { ...t, m, out: [] };
    if (A.ni || B.ni) { note.bad = true; o.hits.push(note); continue; }
    if (A.blank && B.blank && has(r, 'tape')) { o.ma += m; note.out.push({ face: t.a, ma: m }); }
    // A stand-in letter becomes what it touches.
    const k0 = [A.k, B.k];
    [A, B].forEach((q, i) => { const p = k0[1 - i]; if (q.k === 'daihitsu') q.as = !p ? null : p === 'ma' ? 'ma' : 'dan'; else q.as = q.k; });
    const same = A.as && A.as === B.as && !['shinten', 'dojo', 'matakon'].includes(A.as); if (same) o.pairs++;
    const act = (q, p) => {
      if (!q.as) return null;
      const base = isFoe(r, 'anata') && f.fav === q.k ? Math.ceil(q.v / 2) : q.v, s = m * (same ? 2 : 1);
      switch (q.as) {
        case 'dan': return { dmg: base * s };
        case 'ma': return { ma: Math.max(0, base - (has(r, 'ruler') ? 1 : 0)) * s };
        case 'shikyu': return { dmg: base * s * (t.step === 0 ? 2 : 1) };
        case 'tsuishin': return { dmg: base * s * (t.step === last ? 2 : 1) };
        case 'kentou': return { later: base * s };
        case 'uragaki': return t.thick >= 4 ? { dmg: base * s } : null;
        case 'yohaku': return whites ? { dmg: (isFoe(r, 'anata') && f.fav === 'yohaku' ? Math.ceil(whites / 2) : whites) * s } : null;
        case 'shinten': return p.as === 'shinten' ? { dmg: base * m } : null;
        case 'renshu': return p.k && p.k !== 'renshu' && LETTERS[p.k].v && !p.thin && r.ink[p.face].up < 5 ? { grow: p.face } : null;
        case 'matakon': return p.k && p.k !== 'matakon' ? { keep: p.face } : null;
        case 'horyu': return { hold: true };
        default: return null;
      }
    };
    let ea = act(A, B), eb = act(B, A);
    if (A.as === 'dojo' && B.as !== 'dojo' && eb && (eb.dmg || eb.ma || eb.later)) ea = { ...eb }; else if (B.as === 'dojo' && A.as !== 'dojo' && ea && (ea.dmg || ea.ma || ea.later)) eb = { ...ea };
    for (const [q, e] of [[A, ea], [B, eb]]) {
      if (!e) continue;
      if (e.dmg) { let v = e.dmg; if (isFoe(r, 'narete')) v = Math.max(0, v - less(r)); if (isFoe(r, 'minna')) v = Math.min(cap(r), v); o.dmg += v; note.out.push({ face: q.face, dmg: v }); }
      if (e.ma) { o.ma += e.ma; note.out.push({ face: q.face, ma: e.ma }); }
      if (e.later) { let v = e.later; if (isFoe(r, 'narete')) v = Math.max(0, v - less(r)); if (isFoe(r, 'minna')) v = Math.min(cap(r), v); o.later += v; note.out.push({ face: q.face, later: v }); }
      if (e.grow != null) { o.grow.push(e.grow); note.out.push({ face: q.face, word: '+1' }); }
      if (e.keep != null) { o.keep.add(e.keep); note.out.push({ face: q.face, word: '乾く' }); }
      if (e.hold) { o.hold = true; note.out.push({ face: q.face, word: '保留' }); }
      o.used.set(q.face, t.step); o.counts[q.k] = (o.counts[q.k] || 0) + 1; if (q.face & 1) o.back++;
    }
    if (note.out.length) o.hits.push(note);
  }
  if (isFoe(r, 'mae') && folds.length && f.first === folds[0]) { o.dmg = Math.floor(o.dmg / 2); o.later = Math.floor(o.later / 2); o.again = true; }
  o.push = pushNow(r);
  if (has(r, 'stapler') && o.thick >= 5 && f.staples < 2 && o.push > o.ma) { o.push = Math.floor(o.push * .7); o.stapled = true; }
  o.win = f.sit - o.dmg <= 0;
  o.loss = o.win ? 0 : Math.max(0, o.push - o.ma);
  return o;
}
const has2 = (r, k) => r.ink.some((q) => q?.k === k);
export const blanks = (r) => { let n = 0; for (let i = 0; i < r.w * r.h; i++) if (!r.ink[i * 2] && !r.holes.includes(i)) n++; return n; };

/** Hand over the folded paper. Returns the result and what the asker does, or null. */
export function commit(s, folds) {
  const r = s.run, f = r.foe; if (r.state !== 'turn' || !allowed(r, folds)) return null;
  const o = resolve(r, folds), dry = has(r, 'dryer');
  r.last = [...r.last, { ink: r.ink.map((q) => (q ? { ...q } : null)), wet: r.wet.slice(), w: r.w, h: r.h, holes: r.holes.slice(), flip: f.flip, folds, n: r.n, foe: f.k, k2: f.k2, ask: f.ask, max: f.max, sit: f.sit, hp: r.hp, dmg: o.dmg, ma: o.ma, push: o.push, loss: o.loss }].slice(-3);
  if (o.dmg > (r.top?.dmg ?? 0)) r.top = { dmg: o.dmg, folds, w: r.w, h: r.h };
  for (const face of o.used.keys()) if (!r.work.includes(face)) r.work.push(face);
  for (const g of o.grow) if (r.ink[g].up < 5) { r.ink[g].v++; r.ink[g].up++; }
  f.sit -= o.dmg; r.turns++; r.foe.guarded ||= !!o.counts.ma;
  const news = [];
  const learn = (k) => { if (!s.open.includes(k) && (k.startsWith('boss') || r.found.filter((q) => !q.startsWith('boss')).length < 2)) { r.found.push(k); s.open.push(k); news.push(k); } };
  if (o.pairs >= 3) learn('pairs'); if ((o.counts.dan ?? 0) >= 4) learn('four'); if (!o.win && o.ma - o.push >= 8) learn('spare');
  // Ink dries: a letter that worked rests for the next turn.
  r.wet = r.wet.map((n) => Math.max(0, n - 1));
  for (const [face, step] of o.used) if (!o.keep.has(face)) { const n = dry && step === 0 ? 0 : 1; r.wet[face] = Math.max(r.wet[face], n); }
  const out = { o, news, foe: [] };
  const win = () => {
    if (o.thick >= 5) learn('thick'); if (o.back) learn('back'); if (folds.length === 1) learn('first'); if (blanks(r) >= 8 && r.n > 2) learn('blank'); if (!f.guarded && r.n > 1) learn('noguard');
    won(s, learn); return out;
  };
  if (f.sit <= 0) return win();
  r.hp -= o.loss;
  if (o.stapled) f.staples++;
  if (r.hp <= 0) { r.hp = 0; r.state = 'over'; r.why = reason(r, o); finish(s); return out; }
  const spare = Math.max(0, o.ma - o.push); r.carry = o.hold ? spare : has(r, 'envelope') ? Math.min(10, spare) : 0;
  if (isFoe(r, 'chotto')) { f.sit += grow(r); out.foe.push('grow'); }
  if (isFoe(r, 'tsuide') && f.load != null) { if (!r.ink[f.load]) r.ink[f.load] = { k: 'ni', v: 0, up: 0 }; out.foe.push('load'); }
  if (isFoe(r, 'mochikaeri') && !f.flip && f.sit <= f.max / 2) { f.flip = true; out.foe.push('flip'); }
  f.dans = (o.counts.dan ?? 0); f.first = folds.length ? folds[0] : null; const best = Object.entries(o.counts).sort((a, b) => b[1] - a[1])[0]; f.fav = best ? best[0] : null;
  f.turn++; plan(r);
  if (o.later) { f.sit -= o.later; out.later = o.later; if (f.sit <= 0) return win(); }
  return out;
}
/** What the asker will do this turn and the next, fixed before the player moves. */
function plan(r) {
  const f = r.foe, d = dice(r, 'plan' + f.turn);
  if (isFoe(r, 'kado')) f.corner = [0, r.w - 1, (r.h - 1) * r.w, r.h * r.w - 1][Math.floor(d() * 4)];
  if (isFoe(r, 'ocha') && f.turn % 2 === 1) f.spill = Math.floor(d() * r.w);
  if (isFoe(r, 'tsuide')) { const free = []; for (let i = 0; i < r.w * r.h; i++) if (!r.ink[i * 2] && !r.holes.includes(i)) free.push(i * 2); f.load = free.length ? free[Math.floor(d() * free.length)] : null; }
}
function reason(r, o) {
  const f = r.foe, short = o.push - o.ma, wet = r.last.at(-1).ink.filter((q, i) => q?.k === 'ma' && r.last.at(-1).wet[i]).length;
  if (isFoe(r, 'maa') && f.dans >= 3 && f.dans * 3 >= short) return `間があと${short}足りなかった。前のターンに断を${f.dans}つ使い、押しが${Math.min(20, f.dans * 3)}増えていた。`;
  if (isFoe(r, 'nagai') && f.turn === 4) return `間があと${short}足りなかった。長い話は、4ターン目にまとめて押してくる。`;
  if (wet) return `間があと${short}足りなかった。間の字が${wet}つ、まだ乾いていなかった。`;
  if (f.turn >= T.late) return `間があと${short}足りなかった。長引いて、相手がしびれを切らしていた。`;
  return `間があと${short}足りなかった。${o.ma ? '' : 'このターンは、間の字に触れていなかった。'}`;
}

// ---------- the run ----------
export function start(s, paper = 'copy', seed = Math.floor(Math.random() * 1e9)) {
  const w = paper === 'hanshi' ? 5 : 4, h = w, r = { seed, paper, w, h, ink: Array(w * h * 2).fill(null), wet: Array(w * h * 2).fill(0), holes: [], tools: [], hp: T.hp, carry: 0, n: 1, turns: 0, foe: null, state: 'turn', folds: [], last: [], work: [], found: [], top: null, offer: null, why: '' };
  s.run = r; const d = dice(r, 'paper'), cells = shuffled(Array.from({ length: w * h }, (_, i) => i), d);
  let n = paper === 'hoso' ? [3, 3] : paper === 'hanshi' ? [5, 3] : [5, 4], kinds = [...Array(n[0]).fill('dan'), ...Array(n[1]).fill('ma')];
  // The first paper ever is fixed: the plainest fold already makes letters meet.
  if (paper === 'copy' && !s.taught) { const map = { 0: 'dan', 3: 'dan', 4: 'ma', 7: 'ma', 9: 'dan', 10: 'dan', 12: 'ma', 15: 'ma', 5: 'dan' }; for (const i in map) r.ink[i * 2] = ink(map[i]); }
  else kinds.forEach((k, i) => { r.ink[cells[i] * 2] = ink(k); });
  if (paper === 'hoso') { const pool = letters(s).filter((k) => !LETTERS[k].pair && k !== 'dan' && k !== 'ma'); shuffled(cells, d).slice(0, 3).forEach((c) => { r.ink[c * 2 + 1] = ink(pool[Math.floor(d() * pool.length)]); }); }
  meet(r, 'chotto'); return s;
}
const ink = (k, plus = 0) => ({ k, v: LETTERS[k].v ? LETTERS[k].v + plus : 0, up: 0 });
export const plusNow = (r) => (r.n >= 9 ? 2 : r.n >= 5 ? 1 : 0);
export const unlocked = (s, q) => !q.lock || s.open.includes(q.lock);
export const letters = (s) => Object.keys(LETTERS).filter((k) => unlocked(s, LETTERS[k]));
function meet(r, k, k2 = null) {
  const sit = Math.round(at(T.sit, r.n) * amount(r) * (FOES[k].sit ?? 1)), d = dice(r, 'ask');
  r.foe = { k, k2, sit, max: sit, turn: 1, flip: false, corner: null, spill: null, load: null, first: null, fav: null, dans: 0, staples: 0, guarded: false, ask: ASKS[k][Math.floor(d() * ASKS[k].length)] };
  r.carry = 0; r.wet.fill(0); r.folds = []; r.state = 'turn'; r.offer = null; plan(r);
}
export const isBoss = (n) => n % 4 === 0;
function won(s, learn) {
  const r = s.run; r.ink = r.ink.map((q) => (q?.k === 'ni' ? null : q)); r.wet.fill(0); r.carry = 0; r.folds = [];
  r.hp = Math.min(T.hp, r.hp + T.heal); s.best = Math.max(s.best, r.n); s.book[r.foe.k] = (s.book[r.foe.k] || 0) + 1;
  if (isBoss(r.n)) { learn('boss'); if (r.n === 4) learn('boss4'); if (r.n === 8) learn('boss8'); }
  r.beaten = r.foe.k; r.foe = null; s.taught = true;
  if (r.n === T.cases) { s.clears++; r.state = 'clear'; return; }
  offerPrize(s, r.prize ?? 'ji');
}
/** After the twelfth: the same paper goes on to the next day. */
export function nextDay(s) { if (s.run.state === 'clear') offerPrize(s, 'ji'); }
function offerPrize(s, kind, extra = false) {
  const r = s.run, d = dice(r, 'prize' + kind + extra); let pool;
  if (kind === 'ji') pool = letters(s); else if (kind === 'dogu') pool = Object.keys(TOOLS).filter((k) => unlocked(s, TOOLS[k]) && !r.tools.includes(k)); else pool = Object.keys(CARE).filter((k) => care(r, k));
  const cards = shuffled(pool, d).slice(0, 3), plain = ['dan', 'ma', 'shikyu', 'tsuishin'];
  // One plain letter is always there, so that opening new letters never waters the paper down.
  // When the paper can hardly defend itself, that letter is 間.
  const thin = r.ink.filter((q) => q?.k === 'ma').length * 3 < r.ink.filter(Boolean).length;
  if (kind === 'ji' && thin && !cards.includes('ma')) cards[Math.floor(d() * 3)] = 'ma';
  else if (kind === 'ji' && !cards.some((k) => plain.includes(k))) cards[Math.floor(d() * 3)] = plain[Math.floor(d() * 4)];
  if (!cards.length && !extra) return offerPrize(s, 'ji');
  r.offer = { kind, extra, cards }; r.state = 'prize';
}
const care = (r, k) => (k === 'hasami' ? r.w > 3 || r.h > 3 : k === 'tsugi' ? r.w < 5 || r.h < 5 : k === 'shusei' ? r.ink.some((q) => q?.v) : true);
/** Take a card. Letters, repairs and the punch then need places (see write, mend). */
export function take(s, k) {
  const r = s.run; if (r.state !== 'prize') return false;
  if (k === 'tea') { r.hp = Math.min(T.hp, r.hp + T.tea); return after(s); }
  if (!r.offer.cards.includes(k)) return false;
  if (r.offer.kind === 'dogu') { if (r.tools.length >= T.tools) return false; r.tools.push(k); if (k !== 'punch') return after(s); }
  r.offer.pick = k; r.offer.left = k === 'shinten' || k === 'irekae' ? 2 : 1; r.offer.done = []; r.state = 'place'; return true;
}
export function drop(s, k) { const r = s.run; if (r.state !== 'prize' || !r.tools.includes(k) || k === 'punch') return false; r.tools.splice(r.tools.indexOf(k), 1); return true; }
export const canWrite = (r, face, k = r.offer?.pick) => !r.holes.includes(face >> 1) && (!LETTERS[k]?.back || !!(face & 1)) && !(r.offer?.done ?? []).includes(face);
export function write(s, face) {
  const r = s.run, k = r.offer?.pick; if (r.state !== 'place' || !LETTERS[k] || !canWrite(r, face)) return false;
  const q = ink(k, plusNow(r)); r.ink[face] = q; r.offer.done.push(face); r.work = r.work.filter((g) => g !== face);
  if (has(r, 'carbon') && !(face & 1) && !r.ink[face + 1] && !LETTERS[k].pair) r.ink[face + 1] = { k, v: q.v, up: 0 };
  return --r.offer.left > 0 ? true : after(s);
}
/** Repairs. a: edge 0-3 (L R U D), two cells, a face, or a cell for the punch. */
export function mend(s, a, b) {
  const r = s.run, k = r.offer?.pick; if (r.state !== 'place') return false;
  const rebuild = (w, h, from) => { const n = Array(w * h * 2).fill(null), holes = [], work = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = from(x, y), i = y * w + x; if (o < 0) continue; for (const sd of [0, 1]) { n[i * 2 + sd] = r.ink[o * 2 + sd]; if (r.work.includes(o * 2 + sd)) work.push(i * 2 + sd); } if (r.holes.includes(o)) holes.push(i); } Object.assign(r, { w, h, ink: n, holes, work, wet: Array(w * h * 2).fill(0) }); };
  if (k === 'hasami' || k === 'tsugi') {
    const cut = k === 'hasami', across = a < 2, W = r.w, H = r.h, size = across ? W : H; if (!(a >= 0 && a < 4) || (cut ? size <= 3 : size >= 5)) return false;
    const e = cut ? -1 : 1, w = across ? W + e : W, h = across ? H : H + e, sx = a === 0 ? e : 0, sy = a === 2 ? e : 0;
    rebuild(w, h, (x, y) => { const ox = x - sx, oy = y - sy; return ox < 0 || oy < 0 || ox >= W || oy >= H ? -1 : oy * W + ox; }); if (cut) r.hp = Math.min(T.hp, r.hp + 10); return after(s);
  }
  if (k === 'irekae') { if (a === b || !(a >= 0) || !(b >= 0)) return false; const m = (i) => (i === a ? b : i === b ? a : i); rebuild(r.w, r.h, (x, y) => m(y * r.w + x)); return --r.offer.left > 0 ? true : after(s); }
  if (k === 'shusei') { const q = r.ink[a]; if (!q) return false; if (b === 'erase') { if (r.offer.done.length >= 2 || !r.ink.some((p, i) => p?.v && i !== a)) return false; r.ink[a] = null; r.offer.done.push(a); return true; } if (!q.v) return false; q.v += 3; return after(s); }
  if (k === 'punch') { if (!(a >= 0) || a >= r.w * r.h) return false; r.holes = [a]; r.ink[a * 2] = r.ink[a * 2 + 1] = null; return after(s); }
  return false;
}
/** Put a card back while nothing is written or mended yet. */
export function putBack(s) {
  const r = s.run, o = r.offer; if (r.state !== 'place' || o.done.length || (o.pick === 'irekae' && o.left < 2)) return false;
  if (o.pick === 'punch') r.tools.splice(r.tools.indexOf('punch'), 1);
  delete o.pick; r.state = 'prize'; return true;
}
/** Leave the rest of a repair or a letter unused. */
export function skip(s) { return s.run.state === 'place' ? after(s) : false; }
function after(s) {
  const r = s.run, boss = isBoss(r.n);
  if (boss && !r.offer.extra) { offerPrize(s, 'dogu', true); if (r.offer.cards.length) return true; }
  r.n++; r.offer = null; nextFoe(s); return true;
}
function nextFoe(s) {
  const r = s.run, d = dice(r, 'foe'), names = Object.keys(FOES);
  if (isBoss(r.n)) { const b = [4, 8, 12][(r.n / 4 - 1) % 3], k = names.find((q) => FOES[q].boss === b), more = names.filter((q) => !FOES[q].boss && q !== 'nagai' && q !== 'kado'); r.prize = ['ji', 'teire'][Math.floor(d() * 2)]; meet(r, k, r.n > T.cases ? more[Math.floor(d() * more.length)] : null); return; }
  const pool = shuffled(names.filter((q) => FOES[q].from <= r.n && q !== r.beaten && (r.n > 2 || q !== 'chotto')), d), tools = Object.keys(TOOLS).some((q) => unlocked(s, TOOLS[q]) && !r.tools.includes(q)), prizes = shuffled(['ji', 'ji', ...(tools ? ['dogu'] : []), 'teire'], d), b = prizes.find((q) => q !== prizes[0]);
  r.choice = [{ k: pool[0], prize: prizes[0] }, { k: pool[1], prize: b }]; r.state = 'choose';
}
export function choose(s, i) { const r = s.run, c = r.choice?.[i]; if (r.state !== 'choose' || !c) return false; r.prize = c.prize; r.choice = null; meet(r, c.k); return true; }
function finish(s) { s.best = Math.max(s.best, s.run.n - 1); }
