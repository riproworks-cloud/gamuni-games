// Rules of `kiriban`: no DOM, so tools/bot-kiriban.mjs can play them too.
import { JOBS, TRAITS, ROOMS, HANDLES, HELLO, MONS, RARE, BASES, PREFIX, AFFIX, RELICS } from './data.js';

export const T = {
  grow: 1.07,                 // every stat, cost and reward grows by this per level, so numbers never stop
  hp: 85, atk: 10, def: 7,    // hero without gear
  gear: { atk: 6, def: 5, hp: 20, spd: .05 },
  foe: { hp: 105, atk: 15.5, def: 9, more: .016, edge: .8 },   // more: extra strength per level (gear upgrades add up too); edge: corrects the shown strength
  turn: 1.3, foeTurn: 1.5,    // seconds between attacks at speed 1
  roomStep: 6, throneAdd: 2.5, streakAdd: .9, promote: 5,
  rest: .28, big: 2.6, bag: 12, late: 40,
};
const R = Math.random;
const pick = (a) => a[Math.floor(R() * a.length)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const u = (l) => T.grow ** (l - 1);

export function newGame() {
  const s = { v: 1, name: '名無し', word: 'よろしくお願いします', lv: 1, xp: 0, gold: 0, job: 'ken', jl: {}, slots: [], gear: [null, null, null], forge: [0, 0, 0], bag: [], id: 1,
    room: 0, open: 0, count: 0, streak: 0, hp: 1, pile: { g: 0, x: 0, items: [] }, relic: {}, relicPick: null, best: 0, wins: 0, speed: 1, auto: false, sound: true };
  s.train = makeTrain(s); s.champ = makeThrone(s);
  return s;
}

// ---------- numbers ----------
const UNITS = ['', '万', '億', '兆', '京', '垓', '秭', '穣', '溝', '澗', '正', '載', '極'];
export function fmt(n) {
  n = Math.max(0, n);
  if (n < 1e4) return String(Math.round(n));
  const e = Math.floor(Math.log10(n) / 4 + 1e-9);
  if (e >= UNITS.length) return n.toExponential(1).replace('e+', 'e');
  const v = n / 1e4 ** e;
  return (v < 100 ? v.toFixed(1).replace(/\.0$/, '') : String(Math.floor(v))) + UNITS[e];
}
export const roomName = (r) => (r < ROOMS.length ? ROOMS[r] : `管理人室 地下${r - ROOMS.length + 1}階`);
export const isKiri = (n) => n === 10 || n === 25 || (n > 0 && n % 50 === 0);
export const isZoro = (n) => n >= 11 && /^(\d)\1+$/.test(String(n));
export const nextKiri = (n) => { let k = n + 1; while (!isKiri(k)) k++; return k; };

// ---------- jobs ----------
export const jobLv = (s, j) => s.jl[j]?.l ?? 1;
export const jobNeed = (l) => 2 + l * 2;
export const rank = (s, j) => Math.min(5, Math.floor(jobLv(s, j) / 5));
export const canJob = (s, j) => Object.entries(JOBS[j].need ?? {}).every(([k, l]) => jobLv(s, k) >= l);
export const slotMax = (s) => (s.count >= 100 ? 3 : 2);
export function setJob(s, j) { if (canJob(s, j)) { s.job = j; s.slots = s.slots.filter((k) => k !== j); } }
export function toggleQuirk(s, j) {
  if (j === s.job || !rank(s, j)) return false;
  if (s.slots.includes(j)) { s.slots = s.slots.filter((k) => k !== j); return true; }
  if (s.slots.length >= slotMax(s)) return false;
  s.slots.push(j); return true;
}

// ---------- stats ----------
export function stats(s, gear = s.gear) {
  const J = JOBS[s.job], g = u(s.lv), q = {}, af = {};
  for (const j of [s.job, ...s.slots]) { const k = JOBS[j].quirk, r = j === s.job ? Math.max(1, rank(s, j)) : rank(s, j); q[k.k] = (q[k.k] ?? 0) + k.v * r; }
  for (const it of gear) if (it) for (const [k, v] of it.af) af[k] = (af[k] ?? 0) + v;
  const G = (i) => (gear[i] ? u(gear[i].l) * RARE[gear[i].r].p : .4 * Math.min(g, 1)) * (1 + .03 * s.forge[i]);
  const rel = (k) => 1 + (s.relic[k] ?? 0) * RELICS[k].v;
  return {
    t: J.t,
    hp: (T.hp * g + T.gear.hp * (G(1) + G(2))) * J.hp * (1 + (af.hp ?? 0)) * rel('hp'),
    atk: (T.atk * g + T.gear.atk * G(0)) * J.atk * (1 + (af.atk ?? 0)) * rel('atk'),
    def: (T.def * g + T.gear.def * G(1)) * J.def * (1 + (af.def ?? 0)) * rel('def'),
    spd: J.spd * (1 + (af.spd ?? 0)) * (gear[2] ? 1.03 : 1), crit: Math.min(.75, J.crit + (q.crit ?? 0) + (af.crit ?? 0)),
    gauge: 1 + (q.gauge ?? 0) + (af.gauge ?? 0), drain: af.drain ?? 0, gold: rel('gold') + (q.greed ?? 0) + (af.gold ?? 0), xp: 1 + (af.bonus ?? 0),
    skill: (1 + .02 * (jobLv(s, s.job) - 1)) * rel('sk'), q,
  };
}
// One number to compare hero, gear and opponents. It grows like the stats themselves.
export const power = (a) => 10 * Math.sqrt(a.atk * a.spd * (1 + (a.crit ?? 0)) * (.8 + .2 * (a.gauge ?? 1)) * (1 + 3 * (a.drain ?? 0))) * (a.hp / 8) ** .25 * a.def ** .25;

export const foePower = (f) => T.foe.edge * power(foeStats(f));

// ---------- opponents ----------
const roomBase = (r) => 1 + r * T.roomStep;
function makeFoe(l, n, o) {
  const keys = Object.keys(TRAITS), tr = [];
  while (tr.length < n) { const k = pick(keys); if (!tr.includes(k) && !(k === 'kata' && tr.includes('fuwa')) && !(k === 'fuwa' && tr.includes('kata'))) tr.push(k); }
  return { l, tr, hello: pick(HELLO), seed: Math.floor(R() * 1e6), ...o };
}
export function foeStats(f) {
  const g = u(f.l) * (1 + T.foe.more * (f.l - 1)), m = (k) => f.tr.reduce((a, t) => a * (TRAITS[t][k] ?? 1), 1);
  return { hp: T.foe.hp * g * m('hp') * (f.hpMul ?? 1), atk: T.foe.atk * g, def: T.foe.def * g, spd: m('spd'), p: m('p'), m: m('m') };
}
function makeTrain(s) { const m = pick(MONS); return makeFoe(roomBase(s.room) + R() * 2, R() < .5 && s.room ? 1 : 0, { art: m[0], name: m[1], hpMul: .7 }); }
function makeThrone(s) {
  const n = Math.min(3, (s.room + s.streak > 0 ? 1 : 0) + (s.room >= 3 && R() < .6 ? 1 : 0) + (s.room >= 8 && R() < .6 ? 1 : 0));
  return makeFoe(roomBase(s.room) + T.throneAdd + s.streak * T.streakAdd, n, { art: 'human', name: pick(HANDLES), run: s.streak ? 0 : 1 + Math.floor(R() * 6) });
}
function makeKiri(s, n) {
  return makeFoe(Math.min(s.lv + 1 + n / 200, roomBase(s.open) + 7), n < 50 ? 1 : 2, { art: 'counter', name: `${n}番カウンター`, hpMul: 1.6, hello: 'ピッタリ賞です。おめでとうございます', n });
}
export function setRoom(s, r) { if (s.streak || r < 0 || r > s.open) return; s.room = r; s.train = makeTrain(s); s.champ = makeThrone(s); }

/** What can be fought now. */
export function next(s) {
  const n = s.count + 1;
  if (isKiri(n)) { if (s.kiri?.n !== n) s.kiri = makeKiri(s, n); return { n, kiri: s.kiri, zoro: false }; }
  return { n, zoro: isZoro(n) };
}

// ---------- fight ----------
export function begin(s, mode) {
  const foe = mode === 'kiri' ? next(s).kiri : mode === 'throne' ? s.champ : s.train, p = stats(s), e = foeStats(foe);
  return { mode, foe, n: s.count + 1, p, e, job: s.job, php: p.hp * (mode === 'throne' ? s.hp : 1), ehp: e.hp, pg: .3, eg: 0, sp: mode === 'throne' ? s.sp ?? 0 : 0,
    shield: 0, guard: false, guardCd: 0, charge: false, acts: 0, stun: 0, pb: 0, pp: 0, eb: 0, ep: 0, t: 0, over: null };
}
const late = (F) => 1 + Math.max(0, F.t - T.late) * .06;
function hitFoe(F, m, ev, o = {}) {
  const { p, e } = F, side = p.t === 'x' ? Math.max(e.p, e.m) : e[p.t], def = e.def * (1 - Math.min(.6, p.q.pierce ?? 0));
  const crit = R() < p.crit, rage = F.php < p.hp / 2 ? 1 + (p.q.rage ?? 0) : 1;
  const d = p.atk ** 2 / (p.atk + def) * m * side * rage * (crit ? 1.8 : 1) * (.9 + R() * .2) * late(F);
  F.ehp -= d; if (p.drain) F.php = Math.min(p.hp, F.php + d * p.drain);
  ev.push({ k: 'hit', to: 'e', d, crit, ...o });
}
function hitHero(F, m, ev, big) {
  const { p, e } = F, angry = F.foe.tr.includes('okori') ? 1 + F.acts * .07 : 1, g = F.guard;
  let d = e.atk ** 2 / (e.atk + p.def) * m * angry * (1 - Math.min(.5, p.q.tough ?? 0)) * (g ? .3 : 1) * (.9 + R() * .2) * late(F);
  const s = Math.min(F.shield, d); F.shield -= s; d -= s; F.php -= d; F.guard = false;
  F.sp = Math.min(100, F.sp + (g ? 22 : 7) * p.gauge);
  if (F.foe.tr.includes('doku')) F.pp = Math.min(20, F.pp + (g ? 0 : 1));
  ev.push({ k: 'hit', to: 'p', d, big, guard: g, block: s > 0 });
}
function done(F, ev) {
  if (F.over) return true;
  if (F.ehp <= 0) { F.over = 'win'; F.ehp = 0; } else if (F.php <= 0) { F.over = 'lose'; F.php = 0; }
  if (F.over) ev.push({ k: 'over', win: F.over === 'win' });
  return !!F.over;
}
/** Move time forward. Returns what happened. */
export function advance(F, dt) {
  const ev = [], { p, e } = F;
  if (F.over) return ev;
  F.t += dt; F.guardCd = Math.max(0, F.guardCd - dt);
  F.pg += dt / T.turn * p.spd; F.eg += dt / T.foeTurn * e.spd;
  if (F.pg >= 1) {
    F.pg -= 1;
    if (F.pp) { const d = e.atk * .1 * F.pp; F.php -= d; F.pp--; ev.push({ k: 'dot', to: 'p', d }); if (done(F, ev)) return ev; }
    if (p.q.regen) F.php = Math.min(p.hp, F.php + p.hp * p.q.regen);
    hitFoe(F, 1, ev);
    if (p.q.twice && F.ehp > 0 && R() < p.q.twice) hitFoe(F, .8, ev, { again: true });
    if (p.q.burn && R() < p.q.burn) F.eb = Math.min(20, F.eb + 2);
    if (p.q.poison && R() < p.q.poison) F.ep = Math.min(40, F.ep + 2);
    F.sp = Math.min(100, F.sp + 17 * p.gauge);
    if (done(F, ev)) return ev;
  }
  if (F.eg >= 1) {
    F.eg -= 1; F.acts++;
    if (F.eb || F.ep) { const d = p.atk * (.11 * F.eb + .055 * F.ep) * late(F); F.ehp -= d; F.eb = Math.max(0, F.eb - 1); F.ep = Math.max(0, F.ep - 1); ev.push({ k: 'dot', to: 'e', d }); if (done(F, ev)) return ev; }
    if (F.stun) { F.stun--; ev.push({ k: 'stun' }); return ev; }
    if (F.charge) { F.charge = false; hitHero(F, T.big, ev, true); }
    else if (F.acts % (F.foe.tr.includes('tame') ? 2 : 4) === 0 || (F.foe.art === 'counter' && F.acts % 3 === 0)) { F.charge = true; ev.push({ k: 'charge' }); }
    else if (F.foe.tr.includes('iyashi') && F.acts % 5 === 3) { const d = e.hp * .1; F.ehp = Math.min(e.hp, F.ehp + d); ev.push({ k: 'heal', to: 'e', d }); }
    else hitHero(F, 1, ev);
    done(F, ev);
  }
  return ev;
}
export const canSkill = (F) => !F.over && F.sp >= 100;
export const canGuard = (F) => !F.over && !F.guard && F.guardCd <= 0;
/** The special move. While the opponent winds up it also cancels the big attack. */
export function skill(F) {
  if (!canSkill(F)) return [];
  const { p } = F, k = JOBS[F.job].skill, ev = [], stop = F.charge;
  F.sp = 0;
  const die = k.dice ? 1 + Math.floor(R() * 6) : 0, m = (k.dice ? [.5, 1.2, 1.8, 2.6, 3.6, 7][die - 1] : k.m) * p.skill * (stop ? 1.5 : 1);
  ev.push({ k: 'skill', name: k.name, stop, die });
  if (stop) { F.charge = false; F.eg = 0; }
  for (let i = 0; i < (k.n ?? 1); i++) hitFoe(F, m, ev, { skill: true });
  if (k.burn) F.eb = Math.min(20, F.eb + k.burn);
  if (k.poison) F.ep = Math.min(40, F.ep + k.poison);
  if (k.heal) { const d = Math.min(p.hp - F.php, p.hp * k.heal); F.php += d; ev.push({ k: 'heal', to: 'p', d }); }
  if (k.shield) F.shield = Math.max(F.shield, p.hp * k.shield);
  if (k.self) F.php = Math.max(1, F.php - p.hp * k.self);
  if (k.stun) F.stun = k.stun;
  done(F, ev);
  return ev;
}
/** Brace for the next hit. The price: the hero's own attack starts over. */
export function guard(F) {
  if (!canGuard(F)) return [];
  F.guard = true; F.guardCd = 3.2; F.pg = 0;
  return [{ k: 'guard' }];
}

// ---------- after a fight ----------
export const need = (l) => Math.round(10 * u(l) * Math.min(30, 3 + l * .2));
export function gainXp(s, x) { let up = 0; s.xp += x; while (s.xp >= need(s.lv)) { s.xp -= need(s.lv); s.lv++; up++; } return up; }
export function makeItem(s, l, luck = 0) {
  const x = R() - luck, r = x < .03 ? 3 : x < .14 ? 2 : x < .42 ? 1 : 0, k = Math.floor(R() * 3), af = [], keys = Object.keys(AFFIX);
  while (af.length < r) { const a = pick(keys); if (!af.some((z) => z[0] === a)) af.push([a, +(AFFIX[a].v * (.7 + R() * .6)).toFixed(3)]); }
  return { id: s.id++, k, l: +l.toFixed(1), r, af, n: (r ? pick(PREFIX) : '') + pick(BASES[k]) };
}
export const price = (it) => 9 * u(it.l) * (1 + it.r);
export const itemGain = (s, it) => { const g = s.gear.slice(); g[it.k] = it; return power(stats(s, g)) / power(stats(s)) - 1; };
function stow(s, it) { s.bag.push(it); while (s.bag.length > T.bag) { let w = 0; s.bag.forEach((b, i) => { if (itemGain(s, b) < itemGain(s, s.bag[w])) w = i; }); s.gold += price(s.bag.splice(w, 1)[0]); } }
export function wear(s, id) { const i = s.bag.findIndex((b) => b.id === id); if (i < 0) return; const [it] = s.bag.splice(i, 1), old = s.gear[it.k]; s.gear[it.k] = it; if (old) s.bag.push(old); }
export function sell(s, id) { const i = s.bag.findIndex((b) => b.id === id); if (i >= 0) s.gold += price(s.bag.splice(i, 1)[0]); }
/** Sell everything that would not make the hero stronger. */
export function sellWeak(s) { let g = 0, n = 0; s.bag = s.bag.filter((b) => { if (itemGain(s, b) > 0) return true; g += price(b); n++; return false; }); s.gold += g; return { g, n }; }
export const forgeCost = (s, i) => 22 * 1.13 ** s.forge[i];
export function forge(s, i) { const c = forgeCost(s, i); if (s.gold < c) return false; s.gold -= c; s.forge[i]++; return true; }

export const mult = (streak) => 1 + .25 * streak;
/** Book the finished fight F. Returns a report for the screen. */
export function settle(s, F) {
  const win = F.over === 'win', l = F.foe.l, rep = { win, mode: F.mode, n: F.n, foe: F.foe, x: 0, g: 0, items: [], up: 0 };
  const z = isZoro(F.n) ? 5 : 1, k = (F.mode === 'throne' ? 1.5 * mult(s.streak) : F.mode === 'kiri' ? 5 : 1) * z;
  s.count++; rep.zoro = z > 1;
  if (win) {
    s.wins++;
    const x = 10 * u(l) * k * F.p.xp, g = 9 * u(l) * k * F.p.gold;
    const drop = F.mode === 'kiri' || R() < (F.mode === 'throne' ? .5 : .28) * F.p.gold ? makeItem(s, l, F.mode === 'kiri' ? .15 : F.mode === 'throne' ? s.streak * .006 : 0) : null;
    if (F.mode === 'throne') {
      s.pile.x += x; s.pile.g += g; if (drop) s.pile.items.push(drop);
      s.streak++; s.best = Math.max(s.best, s.streak);
      s.hp = Math.min(1, F.php / F.p.hp + T.rest + (s.relic.rest ?? 0) * RELICS.rest.v); s.sp = F.sp;
      if (s.streak === T.promote && s.room === s.open) { s.open++; rep.opened = s.open; }
      s.champ = makeThrone(s);
      rep.x = x; rep.g = g; if (drop) rep.items.push(drop); rep.piled = true;
    } else { s.gold += g; rep.x = x; rep.g = g; rep.up = gainXp(s, x); if (drop) { stow(s, drop); rep.items.push(drop); } }
    const j = s.jl[s.job] ??= { l: 1, x: 0 };
    j.x += F.mode === 'train' ? 1 : F.mode === 'throne' ? 2 : 6;
    while (j.x >= jobNeed(j.l)) { j.x -= jobNeed(j.l); j.l++; rep.job = j.l; }
  } else if (F.mode === 'throne') {
    const had = s.streak; Object.assign(rep, leave(s, .5), { had });
    s.champ = { ...F.foe, l: Math.min(F.foe.l, roomBase(s.room) + T.throneAdd + 1), run: 1 };
  } else { rep.x = 2 * u(l); rep.up = gainXp(s, rep.x); }
  if (F.mode === 'train') s.train = makeTrain(s);
  if (F.mode === 'kiri') { s.kiri = null; if (win) s.relicPick = Object.keys(RELICS).sort(() => R() - .5).slice(0, 3); }
  return rep;
}
/** Give up the seat: the pile becomes yours (all of it, or `share` after a defeat). */
export function leave(s, share = 1) {
  const x = s.pile.x * share, g = s.pile.g * share, items = s.pile.items.slice(0, Math.ceil(s.pile.items.length * share)), n = s.streak;
  s.gold += g; const up = gainXp(s, x); items.forEach((it) => stow(s, it));
  s.pile = { g: 0, x: 0, items: [] }; s.streak = 0; s.hp = 1; s.sp = 0; s.champ = makeThrone(s);
  return { x, g, items, up, n };
}
export function takeRelic(s, k) { if (!s.relicPick?.includes(k)) return; s.relic[k] = (s.relic[k] ?? 0) + 1; s.relicPick = null; }
