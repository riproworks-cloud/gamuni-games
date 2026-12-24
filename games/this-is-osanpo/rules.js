// The walk itself: the dog, the leashes, the people and what the dog leaves behind.
// Nothing is drawn here and the DOM is never touched, so tools/bot-osanpo.mjs can play thousands of walks in Node.
//   x: metres to the right of the middle of the road, d: metres walked, y: height.
// Forces, masses and gauges are the measured values of the original game; the road and the leashes are
// narrower and shorter so that everything fits a phone held upright.
import { STAGES, endlessTile } from './course.js';

export const BREEDS = {
  shiba: { name: '柴犬', mass: 24, trot: 3.5, sprint: 5.3, acc: 60, drive: 1250, sprintDrive: 1.6, gap: 6, heat: .17, zoom: 4, zoomSpeed: 6.8, stubborn: 1.3, voice: .95 },
  golden: { name: 'ゴールデンレトリバー', mass: 28, trot: 3.6, sprint: 5.5, acc: 60, drive: 1300, sprintDrive: 1.6, gap: 6, heat: .16, zoom: 4, zoomSpeed: 7, stubborn: 1, voice: 1.2 },
  pit: { name: 'ピットブル', mass: 24, trot: 3.8, sprint: 5.5, acc: 72, drive: 1500, sprintDrive: 1.85, gap: 6, heat: .19, zoom: 4, zoomSpeed: 7, stubborn: .7, voice: 1.25 },
  bernard: { name: 'セントバーナード', mass: 55, trot: 2.9, sprint: 4.5, acc: 46, drive: 1500, sprintDrive: 1.6, gap: 8, heat: .13, zoom: 4, zoomSpeed: 5.8, stubborn: 1.5, voice: 1.7 },
  samoyed: { name: 'サモエド', mass: 22, trot: 3.8, sprint: 5.5, acc: 63, drive: 1250, sprintDrive: 1.6, gap: 4, heat: .23, zoom: 5, zoomSpeed: 7, stubborn: 1.1, voice: 1.05 },
};

export const TUNE = {
  half: 4.2, // walkable half width: the road is +-3.1, then the footpaths
  leash: 4.6, stretch: 1200, damp: 180, maxPull: 2200,
  strain: 1000, snapAfter: 3, mend: .15,
  mass: 60, speed: 5.5, grip: 200, side: 460, braceGrip: 1.4, braceDrag: 3, footing: 60,
  braceDrain: .2, recover: .3, recoveredAt: .5, exhausted: 1.1,
  rallyWindow: .5, rallyTime: 1.5, rallyEvery: 6, rallyCalm: .25,
  poop: .036, warn: .74, refill: .3, flight: 1.15,
  canopy: 1, blockCost: .34, mendUmbrella: 4,
  netR: .8, netReach: .75, netCap: 4,
  treats: 3, maxTreats: 5, calm: .4, treatEvery: .7,
  lineBack: 4.7, // the bottom edge of the screen, measured from the middle of the group
  chase: 8,
};

/** Solid things. r: collision radius, w: half width of long ones, loose: flies away when hit. */
export const PROPS = {
  pole: { r: .17, solid: true, stun: .7, knock: 3.4, snag: true },
  post: { r: .24, solid: true, stun: .6, knock: 3, snag: true },
  barricade: { r: .2, w: .8, solid: true, stun: .75, knock: 3.6 },
  bin: { r: .34, loose: true, mass: 12, stun: .22 },
  cone: { r: .2, loose: true, mass: 3, stun: 0 },
  hurdle: { r: .2, w: .7, loose: true, mass: 9, stun: .3 },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;
const RAD = Math.PI / 180;

export function rng(seed) {
  let a = seed >>> 0;
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/** Smooth noise in -1..1. */
function sway(t, seed) {
  const i = Math.floor(t), f = t - i, u = f * f * (3 - 2 * f);
  const h = (n) => { const s = Math.sin((n + seed) * 127.1) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  return lerp(h(i), h(i + 1), u);
}

// ---------- setting out ----------
/** people: 'you' and human friends are played from outside, 'ai' walks by itself. */
export function newRun(stageId, { seed = 1, people = ['you', 'ai'], breed: chosen } = {}) {
  const stage = STAGES[stageId], breedId = chosen ?? stage.breed, breed = BREEDS[breedId];
  const run = {
    stageId, breed: breedId, seed, rand: seed, t: 0, clock: 0, phase: 'ready', fail: null, events: [],
    dog: {
      x: 0, d: 0, y: 0, vx: 0, vd: 0, vy: 0, yaw: 0, speed: 0, mode: 'trot', modeT: 0, side: 1,
      excite: .1, gauge: .1, warned: false, plan: null, heat: 0, shots: 0,
      steer: 0, tug: 0, pull: 0, gaze: 0, nextSprint: stage.firstSprint ?? breed.gap, grace: 0, blind: null, tease: 0, seenPark: false,
    },
    owners: people.map((kind, i) => newOwner(kind, i, people.length)),
    items: [], shots: [], stains: [], treats: [],
    cam: { d: -2.2, x: 0, march: 0, line: 0, margin: 9 },
    chase: 0, checkpoint: -1, retries: 0, laid: 0, nextId: 1,
    stats: { thrown: 0, caught: 0, blocked: 0, scooped: 0, hits: 0, stained: 0, wiped: 0, dumped: 0, rallies: 0, calls: 0, fits: 0, lost: 0, downs: 0, bumps: 0, mood: 0, bestCombo: 0 },
    call: { t: 0, by: -1, wait: 3 }, rallyWait: 0,
  };
  run.cam.line = run.cam.d - TUNE.lineBack;
  if (stage.items) stage.items.forEach((it) => addItem(run, it));
  else for (let i = 0; i < 6; i++) layTile(run);
  return run;
}
function newOwner(kind, i, n) {
  return {
    i, kind, x: (i - (n - 1) / 2) * 1.5, d: -TUNE.leash * .98, y: 0, vx: 0, vd: 0, vy: 0,
    yaw: 0, stun: 0, spin: 0, hole: 0, holeItem: 0, grip: 1, tired: false, brace: 0, braceAt: -9, rally: 0, drag: 0, slip: 0, dirt: 0,
    on: true, wear: 1, wrap: 0, wrapSide: 0, sides: {}, tension: 0, endX: 0, endD: 0,
    tool: null, umbrella: 1, broken: 0, net: 0, combo: 0, aim: 0, treats: TUNE.treats, treatWait: 0,
    hits: 0, saves: 0, want: { x: 0, y: 0 }, ai: { side: i % 2 ? 1 : -1, react: 0, tool: null, toolT: 0, pullT: 0, say: 0 },
  };
}
function addItem(run, it) { run.items.push({ id: run.nextId++, x: 0, y: 0, ...it, hit: 0, used: false }); }
function layTile(run) {
  endlessTile(run.laid, rng(run.seed * 7919 + run.laid * 104729), run.dog?.x).forEach((it) => addItem(run, it));
  run.laid++;
  run.items = run.items.filter((i) => i.d > run.cam.d - 20); // the road behind is gone for good
}
function rnd(run) { run.rand = (Math.imul(run.rand ^ run.rand >>> 15, 0x2c1b3c6d) + 0x9e3779b9) >>> 0; let z = run.rand; z = Math.imul(z ^ z >>> 16, 0x21f0aaad); z = Math.imul(z ^ z >>> 15, 0x735a2d97); return ((z ^ z >>> 15) >>> 0) / 4294967296; }
const say = (run, type, data) => run.events.push({ type, ...data });

/** The dog has waited long enough. */
export function go(run) { if (run.phase === 'ready') { run.phase = 'go'; say(run, 'go'); } }

// ---------- one step ----------
/** inputs[i]: { x, y, umbrella, net, treat } for people played from outside. x: right, y: 1 = run up, -1 = dig in. */
export function step(run, dt, inputs = []) {
  run.t += dt;
  const { dog, owners } = run, stage = STAGES[run.stageId];
  if (run.phase === 'go') run.clock += dt;
  const live = run.phase === 'go';

  if (live) { think(run, dt); digest(run, dt); } else if (run.phase === 'clear') restAtPark(run, dt);
  callOut(run, dt);
  owners.forEach((o) => { o.want = steerOwner(run, o, inputs[o.i], dt); });
  const pull = { x: 0, d: 0 };
  owners.forEach((o) => moveOwner(run, o, dt, pull));
  moveDog(run, dt, pull);
  collide(run, dt);
  flyShots(run, dt);
  tidy(run, dt);
  scroll(run, dt, stage);
  if (live) judge(run, dt, stage);
}

// ---------- the dog's mind ----------
function setMode(run, mode) {
  const g = run.dog;
  if (g.mode === mode) return;
  g.mode = mode; g.modeT = 0;
  if (mode === 'zoomies') { run.stats.fits++; g.excite = 1; g.tease = 0; }
  say(run, 'mode', { mode });
}
function think(run, dt) {
  const g = run.dog, b = BREEDS[run.breed];
  g.modeT += dt; g.grace = Math.max(0, g.grace - dt);
  if (g.mode === 'fall' || g.mode === 'dizzy') { if (g.mode === 'dizzy' && g.modeT > 1.2) setMode(run, 'trot'); return; }
  if (g.mode === 'trot') {
    g.excite = Math.max(0, g.excite - .05 * dt);
    g.nextSprint -= dt;
    if (g.nextSprint <= 0) setMode(run, 'sprint');
  } else if (g.mode === 'sprint') {
    g.excite += b.heat * dt;
    if (g.modeT > 2.5) { setMode(run, 'trot'); g.nextSprint = b.gap + rnd(run) * 4; }
  } else if (g.mode === 'zoomies') {
    g.excite = Math.max(0, 1 - g.modeT / b.zoom);
    g.tease = clamp(g.tease + (rnd(run) - .5) * 9 * dt * 12, -1, 1);
    if (g.modeT >= b.zoom) { g.excite = .1; setMode(run, 'trot'); g.nextSprint = b.gap + rnd(run) * 4; }
  } else if (g.mode === 'balk') {
    g.excite = Math.min(.95, g.excite + .04 * dt);
    if (g.modeT > g.balkFor) cross(run, 'tired');
  }
  if (g.excite >= 1 && g.mode !== 'zoomies' && g.mode !== 'balk') setMode(run, 'zoomies');

  // Something ahead that it refuses to walk on: nothing dangerous, it simply will not.
  if (g.mode === 'trot' || g.mode === 'sprint') {
    const wet = run.items.find((it) => (it.type === 'puddle' || it.type === 'grate') && !it.used && it.d - it.len / 2 - g.d < 1.1 && it.d - it.len / 2 - g.d > -.4);
    if (wet && !g.grace) { g.balkItem = wet.id; g.balkFor = (wet.type === 'grate' ? 4.6 : 3.6) * b.stubborn; g.side = g.x > 0 ? -1 : 1; setMode(run, 'balk'); }
  }
  if (!g.seenPark && STAGES[run.stageId].sight && g.d > STAGES[run.stageId].sight) { g.seenPark = true; say(run, 'park'); if (g.mode !== 'balk') { g.excite = 1; setMode(run, 'zoomies'); } }
}
function cross(run, why) {
  const g = run.dog, it = run.items.find((i) => i.id === g.balkItem);
  if (it) it.used = true;
  g.grace = 3; setMode(run, 'trot'); say(run, 'cross', { why });
}

/** Which way the dog wants to go right now, in degrees off straight ahead. */
function headingFor(run) {
  const g = run.dog, zoom = g.mode === 'zoomies', half = TUNE.half - .45;
  let a = sway(run.t * .35, run.seed % 97) * (g.mode === 'sprint' ? 5 : 12);
  if (zoom) a = g.tease * 34;
  // A treat on the road beats everything except a mad dash.
  const bone = !zoom && run.treats.find((b) => b.y <= .6 && b.d - g.d > -.2 && b.d - g.d < 9);
  if (bone) a = Math.atan2(bone.x - g.x, Math.max(.4, bone.d - g.d)) / RAD;
  g.blind = null;
  if (!zoom && !bone) {
    let near = null;
    for (const it of run.items) {
      const gap = it.d - g.d;
      if (gap < -.3 || gap > 9 || it.gone || it.fly) continue;
      if (it.type === 'hole' && it.blind) {
        if (gap < 8.5 && Math.abs(it.x - g.x) < 2.6) { g.blind = it.id; a = clamp((it.x - g.x) * 34, -17, 17); }
        continue;
      }
      const p = PROPS[it.type], r = it.type === 'hole' ? it.r : p && !(it.type === 'cone') ? (p.w ?? p.r) : 0;
      if (!r || gap > 4.6 || Math.abs(it.x - g.x) > r + .55) continue;
      if (!near || it.d < near.d) near = { ...it, reach: r };
    }
    if (near) { // go round it on the roomier side, or stay beside a hole that is already passed
      const room = (s) => { const x = near.x + s * (near.reach + .75); return Math.abs(x) > half ? -9 : -Math.abs(x - g.x) - (run.items.some((o) => o !== near && o.id !== near.id && Math.abs(o.d - near.d) < 1.6 && Math.abs(o.x - x) < .8 && (o.type === 'hole' || PROPS[o.type]?.solid)) ? 6 : 0); };
      const past = g.x - near.x, s = near.type === 'hole' && Math.abs(past) > near.reach * .82 + .1 ? Math.sign(past) : room(1) > room(-1) ? 1 : -1;
      a = clamp((near.x + s * (near.reach + .75) - g.x) * 60, -44, 44);
      if (near.type === 'hole' && !run.items.find((i) => i.id === near.id).noticed) { run.items.find((i) => i.id === near.id).noticed = true; say(run, 'noticed'); }
    }
  }
  a += g.tug * (zoom ? 20 : 40); // pulled sideways, it drifts to that side; pulled back, it only slows down
  if (g.x > half) a = Math.min(a, -14); else if (g.x < -half) a = Math.max(a, 14);
  return clamp(a, -58, 58);
}

function moveDog(run, dt, pull) {
  const g = run.dog, b = BREEDS[run.breed], T = TUNE;
  if (g.mode === 'fall') { g.vy -= 14 * dt; g.y += g.vy * dt; g.vx = g.vd = 0; return; }
  g.tug = lerp(g.tug, clamp(pull.side / 520, -1, 1), 1 - Math.exp(-9 * dt));
  g.pull = lerp(g.pull, clamp(Math.hypot(pull.x, pull.d) / 1300, 0, 1), 1 - Math.exp(-7 * dt));
  let want = 0, power = 1;
  if (run.phase === 'go') {
    if (g.mode === 'trot') want = b.trot;
    else if (g.mode === 'sprint') { want = b.sprint; power = b.sprintDrive; }
    else if (g.mode === 'zoomies') { want = b.zoomSpeed; power = 2.4; }
    else if (g.mode === 'balk') power = .5;
  } else if (run.phase === 'clear') want = g.d < STAGES[run.stageId].length + 4 ? 3.2 : 0;
  const a = run.phase === 'go' && want ? headingFor(run) * RAD : clamp(-g.x * 20, -30, 30) * RAD * (want ? 1 : 0);
  let fx = (Math.sin(a) * want - g.vx) * b.acc * b.mass, fd = (Math.cos(a) * want - g.vd) * b.acc * b.mass;
  const f = Math.hypot(fx, fd), max = b.drive * power;
  if (f > max) { fx *= max / f; fd *= max / f; }
  const skid = slipAt(run, g.x, g.d);
  if (skid) fx += sway(run.t * 2.4, 31) * skid * 240;
  g.vx += (fx + pull.x) / b.mass * dt; g.vd += (fd + pull.d) / b.mass * dt;
  g.x += g.vx * dt; g.d += g.vd * dt;
  if (Math.abs(g.x) > T.half - .15) { g.x = Math.sign(g.x) * (T.half - .15); g.vx *= -.2; }
  g.speed = Math.hypot(g.vx, g.vd);
  const yaw = g.speed > .4 ? Math.atan2(g.vx, Math.max(.2, g.vd)) : 0;
  g.yaw = lerp(g.yaw, clamp(yaw, -1, 1), 1 - Math.exp(-11 * dt));
  g.gaze = g.blind ? Math.sin(run.t * 5) * .5 : clamp(a * 1.2, -.9, .9);
}

// ---------- what comes out ----------
function digest(run, dt) {
  const g = run.dog, stage = STAGES[run.stageId], T = TUNE;
  if (g.mode === 'balk' || g.mode === 'dizzy' || g.mode === 'fall') { return; }
  if (g.d > stage.length - 14) { g.warned = false; g.heat = 0; g.plan = null; return; } // it holds on for the park
  const hard = stage.length === Infinity ? Math.min(1, g.d / 700) : 0;
  g.gauge += (stage.poop ?? T.poop) * (1 + hard * .45) * Math.max(0, g.speed) * dt + .05 * g.excite * dt;
  if (!g.warned && g.gauge >= T.warn) { g.warned = true; planShot(run); say(run, 'warn', { kind: g.plan.kind }); }
  if (g.warned && g.mode === 'zoomies' && g.plan.kind !== 'burst') planShot(run);
  g.heat = g.warned ? clamp((g.gauge - T.warn) / (1 - T.warn), .05, 1) : 0;
  aim(run, dt);
  if (g.gauge >= 1) { fire(run); g.gauge = -T.refill; g.warned = false; g.heat = 0; g.plan = null; }
}
/** Decided when the warning starts, so the rings on the road never lie. */
function planShot(run) {
  const g = run.dog, stage = STAGES[run.stageId], T = TUNE, edge = T.half - .7;
  const script = stage.shots?.[g.shots];
  const kind = g.mode === 'zoomies' ? 'burst' : script ?? (g.mode === 'sprint' || rnd(run) < .62 ? 'lob' : 'drop');
  if (kind === 'burst') g.plan = { kind, at: [-2.5, -1.2, 0, 1.2, 2.5].map((x) => clamp(run.cam.x + x + (rnd(run) - .5) * .7, -edge, edge)) };
  else if (kind === 'lob') {
    const people = run.owners.filter((o) => !o.hole), humans = people.filter((o) => o.kind !== 'ai');
    const who = (rnd(run) < .7 && humans.length ? humans : people.length ? people : run.owners);
    const o = who[Math.floor(rnd(run) * who.length)], near = rnd(run) < .62;
    const off = (near ? rnd(run) * .3 : .5 + rnd(run) * .6) * (rnd(run) < .5 ? -1 : 1);
    g.plan = { kind, who: o.i, off, at: [clamp(g.x, -edge, edge)] };
  } else g.plan = { kind, at: [0] };
}
/** Until it is launched the ring creeps after the person it is meant for. */
function aim(run, dt) {
  const p = run.dog.plan;
  if (p?.kind !== 'lob') return;
  const o = run.owners[p.who], edge = TUNE.half - .7;
  p.at[0] = clamp(p.at[0] + clamp(o.x + p.off - p.at[0], -3 * dt, 3 * dt), -edge, edge);
}
/** Where the planned shot will come down if the walk goes on like this: for the rings. */
export function forecast(run) {
  const g = run.dog;
  if (!g.plan) return null;
  if (g.plan.kind === 'drop') return { kind: 'drop', heat: g.heat, spots: [{ x: g.x, d: g.d - 1.1 }] };
  const front = meetLine(run);
  return { kind: g.plan.kind, heat: g.heat, spots: g.plan.at.map((x) => ({ x, d: front })) };
}
function meetLine(run) { const on = run.owners.filter((o) => !o.hole); const list = on.length ? on : run.owners; return list.reduce((s, o) => s + o.d, 0) / list.length + .35; }
const paceOf = (run) => clamp(run.owners.reduce((s, o) => s + o.vd, 0) / run.owners.length, 0, 7);
function fire(run) {
  const g = run.dog, T = TUNE, from = { x: g.x, d: g.d - .45, y: .6 };
  g.shots++;
  const pace = paceOf(run);
  const add = (vx, vd, vy, kind) => { run.stats.thrown++; run.shots.push({ id: run.nextId++, ...from, vx, vd, vy, kind, pace, t: 0 }); };
  if (g.plan.kind === 'drop') { add((rnd(run) - .5) * .5, g.vd * .35, .6, 'drop'); say(run, 'drop'); return; }
  g.plan.at.forEach((x, i) => {
    const t = T.flight + (g.plan.kind === 'burst' ? [.1, -.05, .18, 0, .08][i] : 0);
    const d = meetLine(run) + pace * t;
    add((x - from.x) / t, (d - from.d) / t, (1.05 - from.y + 4.9 * t * t) / t, g.plan.kind);
  });
  say(run, g.plan.kind === 'burst' ? 'burst' : 'launch', { x: g.x, d: g.d });
}

function flyShots(run, dt) {
  const T = TUNE, now = paceOf(run);
  for (const s of run.shots) {
    s.t += dt;
    if (s.lump) continue;
    s.vy -= 9.8 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
    s.d += (s.vd + (s.kind === 'drop' ? 0 : now - s.pace)) * dt; // the ring stays with the people when the dog slows down
    if (s.kind !== 'drop') {
      for (const o of run.owners) {
        if (s.gone || o.hole) continue;
        const dx = s.x - o.x, dd = s.d - o.d;
        if (o.tool === 'umbrella' && Math.hypot(dx, dd - .3, s.y - 1.35) < T.canopy && dd > -.5) {
          s.gone = true; o.umbrella -= T.blockCost; o.saves++; run.stats.blocked++;
          say(run, 'guard', { o: o.i, x: s.x, d: s.d, y: s.y });
          if (o.umbrella <= .02) { o.umbrella = 0; o.broken = T.mendUmbrella; say(run, 'umbrellaBreak', { o: o.i }); }
        } else if (o.tool === 'net' && Math.hypot(dx - o.aim, dd - T.netReach, s.y - 1.15) < T.netR) {
          if (o.net >= T.netCap) { if (!s.full) { s.full = true; s.vy = 2; s.vx += (dx < 0 ? -1 : 1) * 2.4; say(run, 'full', { o: o.i }); } continue; }
          s.gone = true; o.net++; o.combo++; o.saves++; run.stats.caught++;
          run.stats.bestCombo = Math.max(run.stats.bestCombo, o.combo);
          say(run, 'catch', { o: o.i, combo: o.combo, x: s.x, d: s.d, y: s.y });
        } else if (Math.hypot(dx, dd) < .5 && s.y < 1.55 && s.y > .1) {
          s.gone = true; o.hits++; o.combo = 0; run.stats.hits++;
          o.dirt = Math.min(7, o.dirt + 3.5); stun(o, .8); say(run, 'hit', { o: o.i, x: s.x, d: s.d, y: s.y });
        }
      }
    }
    if (!s.gone && s.y <= .1) {
      s.y = .1;
      if (s.kind === 'drop') { s.lump = true; s.t = 0; say(run, 'lump', { x: s.x, d: s.d }); } else { s.gone = true; stain(run, s.x, s.d, .95); run.owners.forEach((o) => { if (o.kind !== 'ai') o.combo = 0; }); say(run, 'splat', { x: s.x, d: s.d }); }
    }
  }
  // what lies on the road: scoop it with the net, or somebody steps in it
  for (const s of run.shots) {
    if (!s.lump || s.gone) continue;
    for (const o of run.owners) {
      if (o.hole || s.gone) continue;
      const near = Math.hypot(s.x - o.x, s.d - o.d);
      if (o.tool === 'net' && o.net < T.netCap && near < 1.15) { s.gone = true; o.net++; o.saves++; run.stats.scooped++; say(run, 'scoop', { o: o.i, x: s.x, d: s.d }); } else if (near < .36 && o.y < .1) { s.gone = true; stain(run, s.x, s.d, .8); o.combo = 0; stun(o, .55); o.vx += (rnd(run) - .5) * 5; say(run, 'step', { o: o.i, x: s.x, d: s.d }); }
    }
    if (!s.gone && s.d < run.cam.line - 1) { s.gone = true; run.stats.stained++; }
  }
  if (run.shots.some((s) => s.gone)) run.shots = run.shots.filter((s) => !s.gone);
  for (const o of run.owners) if (o.tool === 'net' && !o.hole) for (const p of run.stains) if (!p.gone && Math.hypot(p.x - o.x, p.d - o.d - .4) < 1.1) { p.gone = true; o.saves++; run.stats.wiped++; say(run, 'wipe', { o: o.i, x: p.x, d: p.d }); }
}
function stain(run, x, d, r) { run.stats.stained++; run.stains.push({ id: run.nextId++, x, d, r, t: 0 }); }
/** 0..1: how slippery it is here. A stain dries in 12 seconds. */
export function slipAt(run, x, d) {
  let s = 0;
  for (const p of run.stains) { const k = 1 - Math.hypot(x - p.x, d - p.d) / p.r; if (k > 0) s = Math.max(s, Math.min(1, k * 1.6) * lerp(.35, 1, 1 - p.t / 12)); }
  return s;
}

// ---------- the people ----------
function stun(o, sec) { o.stun = Math.max(o.stun, sec); o.brace = 0; o.tool = null; }

function steerOwner(run, o, input, dt) {
  o.stun = Math.max(0, o.stun - dt); o.dirt = Math.max(0, o.dirt - dt); o.rally = Math.max(0, o.rally - dt); o.treatWait = Math.max(0, o.treatWait - dt);
  if (o.broken) { o.broken = Math.max(0, o.broken - dt); if (!o.broken) { o.umbrella = 1; say(run, 'umbrellaBack', { o: o.i }); } }
  const free = run.phase === 'go' && !o.stun && !o.hole;
  const w = !free ? { x: 0, y: 0 } : o.kind === 'ai' ? aiThink(run, o, dt) : input ?? { x: 0, y: 0 };
  // one hand for the leash, one for the tool
  o.tool = !free ? null : w.umbrella && !o.broken ? 'umbrella' : w.net ? 'net' : null;
  const inc = run.shots.find((s) => !s.lump && !s.gone && s.vy < 1.5 && s.d > o.d - .2 && s.d - o.d < 3.5);
  o.aim = lerp(o.aim, o.tool === 'net' && inc ? clamp(inc.x - o.x, -.45, .45) : 0, 1 - Math.exp(-14 * dt));
  if (w.treat && free) tossTreat(run, o, w);
  if (free && o.on && w.y < -.3 && !o.tired) {
    if (!o.brace) { o.braceAt = run.t; o.brace = 1; tryRally(run); }
    o.brace = clamp((-w.y - .3) / .5, .25, 1) * (o.tool ? .35 : 1);
  } else o.brace = 0;
  return w;
}

function moveOwner(run, o, dt, pull) {
  const g = run.dog, T = TUNE, m = T.mass;
  pull.side ??= 0;
  if (o.hole) { inHole(run, o, dt, pull); return; }
  if (run.phase === 'clear') { lineUp(run, o, dt); return; }
  const w = o.want, limp = o.stun > 0 || run.phase !== 'go';
  o.slip = slipAt(run, o.x, o.d);
  const foot = 1 - o.slip * .72;
  let fx = 0, fd = 0;
  if (!limp) {
    const pace = T.speed * (o.tool ? .62 : 1) * (o.dirt ? .75 : 1);
    let wx = clamp(w.x, -1, 1) * pace * .8, wd = Math.max(0, w.y) * pace;
    if (!o.on) { // nothing in the hand: run after the end of the leash
      const ax = o.endX - o.x, ad = o.endD + .3 - o.d, l = Math.hypot(ax, ad) || 1, auto = Math.hypot(w.x, w.y) < .25;
      if (auto) { wx = ax / l * pace * .95; wd = ad / l * pace * .95; } else wd = w.y * pace * 1.08;
    }
    const grip = o.brace ? 1 + (T.braceGrip * (o.rally ? 2 : 1) - 1) * o.brace : 1, boost = o.on ? 1 : 3.2;
    fx = clamp((wx - o.vx) * 14 * m, -T.side, T.side) * foot;
    fd = (clamp((wd - o.vd) * 14 * m, -T.grip * grip, T.grip * grip * boost * (w.y > 0 ? 2.2 : 1)) + (wd - o.vd) * T.footing) * foot;
    if (o.brace) { const k = T.braceDrag * m * o.brace * (o.rally ? 2 : 1) * foot; fx -= o.vx * k * .5; fd -= o.vd * k; }
    if (o.slip) fx += sway(run.t * 1.6, o.i * 17) * o.slip * 260;
  } else { fx = -o.vx * 70; fd = -o.vd * (run.phase === 'go' ? 55 : 160); }

  if (o.brace) {
    o.grip -= T.braceDrain * o.brace * (g.mode === 'zoomies' ? 2 : 1) * dt;
    if (o.grip <= 0) { o.grip = 0; o.tired = true; stun(o, T.exhausted); letGo(run, o, 'tired'); }
  } else { o.grip = Math.min(1, o.grip + T.recover * dt); if (o.tired && o.grip > T.recoveredAt) o.tired = false; }

  if (o.on) {
    const p = leashPull(run, o, dt);
    fx += p.ox; fd += p.od;
    pull.x += p.gx; pull.d += p.gd;
    pull.side += (p.gx * .8 + (limp ? 0 : clamp(w.x, -1, 1) * 400 * (o.tool ? .5 : 1) * clamp(p.taut, 0, 1))) * (o.kind === 'ai' && g.blind ? .4 : 1);
  } else trailEnd(run, o);

  o.vx += fx / m * dt; o.vd += fd / m * dt;
  const v = Math.hypot(o.vx, o.vd);
  if (v > 12) { o.vx *= 12 / v; o.vd *= 12 / v; }
  o.x += o.vx * dt; o.d += o.vd * dt;
  if (o.y > 0 || o.vy > 0) { o.vy -= 14 * dt; o.y = Math.max(0, o.y + o.vy * dt); if (!o.y) o.vy = 0; }
  if (Math.abs(o.x) > T.half) { o.x = Math.sign(o.x) * T.half; o.vx *= -.25; }
  // legs keep up to a point; beyond it the owner simply flies behind the dog
  const flying = o.on && (v > 6 || (o.stun && v > 2.2));
  o.drag = clamp(o.drag + (flying ? 3.2 : -2.6) * dt, 0, 1);
  o.yaw = lerp(o.yaw, Math.abs(g.x - o.x) + Math.abs(g.d - o.d) > .1 ? clamp(Math.atan2(g.x - o.x, g.d - o.d) * .7, -1.6, 1.6) : 0, 1 - Math.exp(-8 * dt));
}

/** At the park everybody stands beside the dog, for the picture. */
function lineUp(run, o, dt) {
  const g = run.dog, n = run.owners.length, ax = g.x + (o.i - (n - 1) / 2) * (n > 2 ? 1 : 1.75) - o.x, ad = g.d - (n > 2 && o.i % 2 ? 1.3 : .75) - o.d;
  const l = Math.hypot(ax, ad) || 1, v = Math.min(4.6, l * 3.4), e = 1 - Math.exp(-7 * dt);
  Object.assign(o, { on: true, wrap: 0, stun: 0, brace: 0, tension: 0, drag: Math.max(0, o.drag - 3 * dt), y: 0, vy: 0 });
  o.vx = lerp(o.vx, ax / l * v, e); o.vd = lerp(o.vd, ad / l * v, e); o.x += o.vx * dt; o.d += o.vd * dt; o.yaw = lerp(o.yaw, l > .4 ? Math.atan2(ax, ad) * .7 : 0, e);
}

/** A leash only pulls. It can catch on a pole, and then both ends pull towards the pole. */
function leashPull(run, o, dt) {
  const g = run.dog, T = TUNE;
  let pole = o.wrap ? run.items.find((i) => i.id === o.wrap) : null;
  for (const it of run.items) {
    if (!PROPS[it.type]?.snag || it.d < o.d - 1.5 || it.d > g.d + 1.5) { if (o.sides[it.id]) delete o.sides[it.id]; continue; }
    const ax = o.x - g.x, ad = o.d - g.d, px = it.x - g.x, pd = it.d - g.d;
    const side = Math.sign(ax * pd - ad * px), along = (px * ax + pd * ad) / (ax * ax + ad * ad || 1);
    const was = o.sides[it.id];
    if (!pole && was && side && side !== was && along > .04 && along < .96) { pole = it; o.wrap = it.id; o.wrapSide = was; say(run, 'snag', { o: o.i }); }
    if (side) o.sides[it.id] = side;
  }
  if (pole) {
    const bend = (pole.x - g.x) * (o.d - pole.d) - (pole.d - g.d) * (o.x - pole.x);
    if (Math.sign(bend) !== o.wrapSide) { o.wrap = 0; pole = null; say(run, 'unsnag', { o: o.i }); }
  }
  const tx = pole ? pole.x : g.x, td = pole ? pole.d : g.d, fx = pole ? pole.x : o.x, fd = pole ? pole.d : o.d;
  const lo = Math.hypot(tx - o.x, td - o.d) || 1e-4, lg = Math.hypot(fx - g.x, fd - g.d) || 1e-4;
  const len = pole ? lo + lg : lo;
  const uox = (tx - o.x) / lo, uod = (td - o.d) / lo, ugx = (fx - g.x) / lg, ugd = (fd - g.d) / lg;
  const rate = -(o.vx * uox + o.vd * uod) - (g.vx * ugx + g.vd * ugd);
  const over = len - T.leash;
  let f = over > .05 ? clamp(T.stretch * over + T.damp * rate, 0, T.maxPull) : 0;
  o.tension = f;
  if (f > T.strain) { o.wear -= dt / T.snapAfter * (f / T.strain); if (o.wear <= 0) { o.wear = 0; letGo(run, o, 'snap'); } } else o.wear = Math.min(1, o.wear + T.mend * dt);
  let ox = uox * f, od = uod * f;
  if (pole && f > 0) { const s = o.wrapSide * 170; ox += uod * s; od -= uox * s; } // slides round the pole little by little
  return { ox, od, gx: ugx * f, gd: ugd * f, taut: (len - T.leash * .93) / (T.leash * .07) };
}
function letGo(run, o, why) {
  if (!o.on) return;
  o.on = false; o.wrap = 0; o.tension = 0; o.sides = {}; run.stats.lost++;
  o.reach = why === 'snap' ? 2.2 : TUNE.leash * .9; o.endX = o.x; o.endD = o.d;
  if (why === 'snap') { stun(o, .9); o.vd *= .3; }
  say(run, why === 'snap' ? 'snap' : 'letGo', { o: o.i });
}
function trailEnd(run, o) {
  const g = run.dog, ax = o.endX - g.x, ad = o.endD - g.d, l = Math.hypot(ax, ad) || 1;
  if (l > o.reach) { o.endX = g.x + ax / l * o.reach; o.endD = g.d + ad / l * o.reach; }
  if (!o.stun && Math.hypot(o.endX - o.x, o.endD - o.d) < .7) {
    o.on = true; o.wear = 1; o.sides = {}; o.grip = Math.max(o.grip, .55); o.tired = false; say(run, 'grab', { o: o.i });
  }
}
function inHole(run, o, dt, pull) {
  const g = run.dog, T = TUNE;
  o.hole += dt; o.vx = o.vd = 0; o.brace = 0; o.tool = null; o.drag = 0; o.y = -.62;
  if (!o.on) { trailEnd(run, o); if (o.hole > 1.4) climb(run, o); return; }
  const p = leashPull(run, o, dt);
  pull.x += p.gx; pull.d += p.gd; pull.side += p.gx * .5;
  const mates = run.owners.some((m) => m !== o && m.on && !m.hole && m.brace);
  if (o.hole > (mates ? .7 : 1.1) && p.taut > .9) climb(run, o);
  if (o.hole > 3) climb(run, o);
}
function climb(run, o) {
  const g = run.dog, l = Math.hypot(g.x - o.x, g.d - o.d) || 1;
  o.hole = 0; o.y = .05; o.vy = 4.4; o.vx = (g.x - o.x) / l * 3.6; o.vd = Math.max(2.8, (g.d - o.d) / l * 4.6); o.x += o.vx * .05; o.stun = .7; o.sides = {};
  say(run, 'popOut', { o: o.i });
}

// ---------- 'one, two, heave': pull at the same moment and even this dog slows down ----------
function callOut(run, dt) {
  const c = run.call, g = run.dog;
  run.rallyWait = Math.max(0, run.rallyWait - dt); c.wait = Math.max(0, c.wait - dt);
  if (run.phase !== 'go') return;
  if (c.t > 0) {
    c.t += dt;
    if (!c.said && c.t > .85) { c.said = true; say(run, 'callGo', { o: c.by }); }
    if (c.t > 1.6) { c.t = 0; c.wait = 8; }
    return;
  }
  const mate = run.owners.find((o) => o.kind === 'ai' && o.on && !o.stun && !o.hole && o.grip > .6 && !o.wrap);
  const reason = g.mode === 'sprint' && g.modeT < .9 && g.heat < .5;
  if (mate && reason && !c.wait && !run.rallyWait) { c.t = .001; c.said = false; c.by = mate.i; run.stats.calls++; say(run, 'call', { o: mate.i }); }
}
function tryRally(run) {
  if (run.rallyWait || run.owners.length < 2) return;
  const up = run.owners.filter((o) => o.on && !o.stun && !o.hole);
  if (up.length < 2 || !up.every((o) => o.brace && run.t - o.braceAt < TUNE.rallyWindow)) return;
  run.rallyWait = TUNE.rallyEvery; run.stats.rallies++;
  up.forEach((o) => { o.rally = TUNE.rallyTime; });
  const g = run.dog;
  g.excite = Math.max(0, g.excite - TUNE.rallyCalm);
  if (g.mode === 'sprint') { setMode(run, 'trot'); g.nextSprint = BREEDS[run.breed].gap; }
  say(run, 'rally');
}

// ---------- treats ----------
function tossTreat(run, o, w) {
  if (o.treatWait) return;
  if (o.treats <= 0) { o.treatWait = .6; say(run, 'noTreat', { o: o.i }); return; }
  o.treats--; o.treatWait = TUNE.treatEvery;
  const g = run.dog, edge = TUNE.half - .6;
  let d = g.d + 4.6, x = g.x + clamp(w.x, -1, 1) * 2.2;
  if (g.mode === 'balk') { const it = run.items.find((i) => i.id === g.balkItem); d = (it ? it.d + it.len / 2 : g.d) + 1.4; x = g.x; } else {
    const hole = run.items.filter((i) => i.type === 'hole' && i.d > g.d - .3 && i.d < g.d + 8).sort((a, b) => a.d - b.d)[0];
    if (hole && Math.abs(hole.x - x) < hole.r + .9) { // lands beside the hole: where the dog is, where the hand points, or where there is more road
      const off = g.x - hole.x, fits = (s) => Math.abs(hole.x + s * (hole.r + 1.1)) < edge;
      const s = Math.abs(off) > .45 && fits(Math.sign(off)) ? Math.sign(off) : Math.abs(w.x) > .4 && fits(Math.sign(w.x)) ? Math.sign(w.x) : hole.x > 0 ? -1 : 1;
      x = hole.x + s * (hole.r + 1.1); d = Math.max(d, hole.d + .6);
    }
  }
  run.treats.push({ id: run.nextId++, x0: o.x, d0: o.d, x: clamp(x, -edge, edge), d, y: 1, t: 0, fly: .55 });
  say(run, 'toss', { o: o.i });
}

// ---------- bumping into things ----------
function collide(run, dt) {
  const g = run.dog, T = TUNE;
  for (const it of run.items) {
    if (it.gone || it.d < run.cam.line - 3 || it.d > g.d + 4) { if (it.fly) flyProp(it, dt); continue; }
    if (it.fly) { flyProp(it, dt); continue; }
    const p = PROPS[it.type];
    if (it.type === 'hole') {
      if (g.mode !== 'fall' && run.phase === 'go' && Math.hypot(g.x - it.x, g.d - it.d) < it.r * .82) { g.x = lerp(g.x, it.x, .6); g.d = lerp(g.d, it.d, .6); setMode(run, 'fall'); g.vy = 2.2; say(run, 'dogFell'); fail(run, 'hole'); }
      for (const o of run.owners) if (!o.hole && o.y < .1 && Math.hypot(o.x - it.x, o.d - it.d) < it.r * .72 && o.holeItem !== it.id) { o.hole = .001; o.holeItem = it.id; o.x = it.x; o.d = it.d; o.stun = 0; run.stats.downs++; say(run, 'ownerFell', { o: o.i }); }
      continue;
    }
    if (it.type === 'treat') {
      for (const o of run.owners) if (Math.hypot(o.x - it.x, o.d - it.d) < .75) { it.gone = true; const me = run.owners.find((m) => m.kind !== 'ai') ?? o, who = o.kind === 'ai' ? me : o; who.treats = Math.min(T.maxTreats, who.treats + 1); say(run, 'pickup', { o: who.i, x: it.x, d: it.d }); break; }
      continue;
    }
    if (it.type === 'dustbox') {
      for (const o of run.owners) if (o.net && !o.hole && Math.hypot(o.x - it.x, o.d - it.d) < 1.9) { run.stats.dumped += o.net; say(run, 'dump', { o: o.i, n: o.net, id: it.id, x: it.x, d: it.d }); o.net = 0; }
      continue;
    }
    if (it.type === 'puddle') { for (const b of [g, ...run.owners]) if (Math.abs(b.d - it.d) < it.len / 2 && Math.abs(b.vd) > 1 && rnd(run) < dt * 5) say(run, 'splash', { x: b.x, d: b.d }); continue; }
    if (!p) continue;
    const bump = (b, r, isDog) => {
      const nx = b.x - clamp(b.x, it.x - (p.w ?? 0), it.x + (p.w ?? 0)), nd = b.d - it.d, l = Math.hypot(nx, nd), reach = p.r + r;
      if (l >= reach || b.y > .5 || b.y < -.2) return;
      const ux = l > .001 ? nx / l : 0, ud = l > .001 ? nd / l : -1, v = -(b.vx * ux + b.vd * ud);
      if (p.loose) {
        if (v < 1.2) { b.x += ux * (reach - l); b.d += ud * (reach - l); return; }
        const k = Math.min(1, 24 / p.mass);
        it.fly = true; it.t = 0; it.y = .1; it.vx = b.vx * .7 - ux * 1.6 + (rnd(run) - .5) * 2; it.vd = b.vd * (1 + .25 * k) + 1; it.vy = 2.2 + v * .45 * k; it.spin = (rnd(run) - .5) * 14; it.tumble = 0;
        b.vd *= 1 - .35 * Math.min(1, p.mass / 12);
        if (!isDog && p.stun) { stun(b, p.stun); run.stats.bumps++; }
        say(run, 'clatter', { x: it.x, d: it.d, light: it.type === 'cone' });
        return;
      }
      b.x += ux * (reach - l); b.d += ud * (reach - l);
      if (v < 1.6) { const s = b.vx * -ud + b.vd * ux; b.vx = -ud * s; b.vd = ux * s; return; }
      if (it.hit > run.t - .5) return;
      it.hit = run.t;
      b.vx = ux * p.knock; b.vd = ud * p.knock * .8;
      if (isDog) { if (g.mode === 'zoomies' || v > 4.4) { g.excite = .15; setMode(run, 'dizzy'); g.nextSprint = 5; } } else { stun(b, p.stun); b.spin = 1; run.stats.bumps++; }
      say(run, 'bonk', { o: isDog ? -1 : b.i, x: it.x, d: it.d });
    };
    if (g.mode !== 'fall') bump(g, .24, true);
    for (const o of run.owners) if (!o.hole) bump(o, .24, false);
  }
  // people do not stand inside each other or the dog
  const all = [...run.owners.filter((o) => !o.hole), g];
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j], dx = b.x - a.x, dd = b.d - a.d, l = Math.hypot(dx, dd) || 1e-3, r = b === g ? .62 : .66;
    if (l < r) { const k = (r - l) / l * (b === g ? 1 : .5); a.x -= dx * k; a.d -= dd * k; if (b !== g) { b.x += dx * k; b.d += dd * k; } }
  }
  run.owners.forEach((o) => { o.spin = Math.max(0, o.spin - dt * 1.4); if (o.holeItem && !o.hole) { const h = run.items.find((i) => i.id === o.holeItem); if (!h || Math.hypot(h.x - o.x, h.d - o.d) > h.r + .4) o.holeItem = 0; } });
}
function flyProp(it, dt) {
  it.t += dt; it.vy -= 13 * dt; it.x += it.vx * dt; it.d += it.vd * dt; it.y += it.vy * dt; it.tumble += it.spin * dt;
  if (it.y < 0) { it.y = 0; it.vy *= -.35; it.vx *= .6; it.vd *= .55; it.spin *= .55; if (Math.abs(it.vy) < .5) { it.vy = 0; it.spin = 0; it.vx *= .8; it.vd *= .8; } }
  if (Math.abs(it.x) > TUNE.half + .2) { it.x = Math.sign(it.x) * (TUNE.half + .2); it.vx *= -.4; }
}

// ---------- housekeeping ----------
function tidy(run, dt) {
  const g = run.dog;
  for (const b of run.treats) {
    b.t += dt;
    if (b.t < b.fly) { b.y = 1; continue; }
    b.y = 0;
    if (g.mode === 'zoomies' || g.mode === 'fall') continue;
    if (g.mode === 'balk' && b.d > g.d) { cross(run, 'treat'); continue; }
    if (Math.hypot(b.x - g.x, b.d - g.d) < .55) { b.gone = true; g.excite = Math.max(0, g.excite - TUNE.calm); if (g.mode === 'sprint') { setMode(run, 'trot'); g.nextSprint = BREEDS[run.breed].gap; } say(run, 'bite', { x: b.x, d: b.d }); }
  }
  if (run.treats.some((b) => b.gone || b.t > 6 || b.d < g.d - 3)) run.treats = run.treats.filter((b) => !(b.gone || b.t > 6 || b.d < g.d - 3));
  for (const p of run.stains) p.t += dt;
  if (run.stains.some((p) => p.gone || p.t > 12 || p.d < run.cam.line - 2)) run.stains = run.stains.filter((p) => !p.gone && p.t <= 12 && p.d >= run.cam.line - 2);
}
/** The camera never goes back and never quite stops: what drops off the bottom of the screen is left behind. */
function scroll(run, dt, stage) {
  const c = run.cam, g = run.dog, on = run.owners;
  const mid = on.reduce((s, o) => s + o.d, 0) / on.length, midX = on.reduce((s, o) => s + o.x, 0) / on.length;
  const target = g.mode === 'fall' ? c.d : Math.min(g.d - 2.2, mid * .5 + g.d * .5);
  if (run.phase === 'go') {
    const full = stage.length === Infinity ? lerp(stage.march, 2.9, Math.min(1, g.d / 700)) + clamp((g.d - 700) / 1000, 0, 1) * .7 : stage.march;
    const k = clamp((run.clock - 2) / 2.5, 0, 1);
    c.march = Math.min(full, BREEDS[run.breed].trot) * k * k * (3 - 2 * k); // never faster than this dog can trot
  } else c.march = 0;
  c.d = Math.max(c.d + c.march * dt, lerp(c.d, target, 1 - Math.exp(-3.2 * dt)));
  c.x = lerp(c.x, clamp(on[0].x * .3 + midX * .28 + g.x * .3, -2.1, 2.1), 1 - Math.exp(-3 * dt));
  c.line = c.d - TUNE.lineBack;
  c.margin = g.d - c.line;
  if (run.phase !== 'go') return;
  for (const o of on) if (!o.hole && o.d < c.line + .35) { // shoved along by the edge of the screen
    if (o.d < c.line + .1 && !o.shoved) { o.shoved = true; say(run, 'shoved', { o: o.i }); }
    o.d = c.line + .35; o.vd = Math.max(o.vd, c.march + 1.2);
  } else if (o.d > c.line + 1.2) o.shoved = false;
}

function judge(run, dt, stage) {
  const g = run.dog;
  run.stats.mood += g.excite * dt;
  if (stage.length === Infinity) {
    while (run.laid * 24 < g.d + 130) layTile(run);
    if (run.items.length > 160) run.items = run.items.filter((i) => i.d > run.cam.line - 6);
  }
  if (g.mode !== 'fall' && g.d >= stage.length) { run.phase = 'clear'; run.shots = run.shots.filter((s) => s.lump); run.owners.forEach((o) => { run.stats.dumped += o.net; o.net = 0; }); say(run, 'goal'); return; }
  if (run.cam.margin < .2) return fail(run, 'left');
  if (stage.limit && run.clock >= stage.limit) return fail(run, 'time');
  if (run.owners.every((o) => !o.on)) {
    if (!run.chase) { run.chase = TUNE.chase; say(run, 'runaway'); }
    run.chase -= dt;
    if (run.chase <= 0) return fail(run, 'away');
  } else run.chase = 0;
  const cp = (stage.checkpoints?.filter((d) => g.d >= d).length ?? 0) - 1;
  if (cp > run.checkpoint && g.mode !== 'fall') { run.checkpoint = cp; run.saved = snapshot(run); say(run, 'checkpoint'); }
}
function fail(run, why) { if (run.phase !== 'go') return; run.phase = 'fail'; run.fail = why; say(run, 'fail', { why }); }
function restAtPark(run) { const g = run.dog; if (g.mode !== 'sit' && g.d > STAGES[run.stageId].length + 4) g.mode = 'sit'; else if (g.mode !== 'sit') g.mode = 'trot'; g.heat = 0; g.plan = null; }

// ---------- starting over ----------
function snapshot(run) {
  const keep = { ...run, events: [], saved: null, shots: [], treats: [] };
  return JSON.parse(JSON.stringify(keep));
}
/** Back to the last checkpoint, or to the start. The clock and the tidy-up record go back too; the retry itself is counted. */
export function retry(run) {
  const retries = run.retries + 1;
  let next;
  if (run.saved) {
    next = JSON.parse(JSON.stringify(run.saved));
    next.saved = JSON.parse(JSON.stringify(run.saved));
    const g = next.dog;
    Object.assign(g, { vx: 0, vd: 1, x: clamp(g.x, -1, 1), y: 0, mode: 'trot', modeT: 0, excite: Math.min(g.excite, .3), gauge: Math.min(g.gauge, .3), warned: false, plan: null, heat: 0, nextSprint: 5, tug: 0, pull: 0, grace: 1 });
    next.owners.forEach((o, i) => Object.assign(o, newOwner(o.kind, i, next.owners.length), { d: g.d - TUNE.leash * .95, net: o.net, hits: o.hits, saves: o.saves, treats: Math.max(o.treats, 1) }));
    next.cam.d = g.d - 2.2; next.chase = 0; next.call = { t: 0, by: -1, wait: 3 }; next.phase = 'ready';
    if (run.fail === 'time') { const st = STAGES[run.stageId]; next.clock = next.saved.clock = Math.min(next.clock, st.limit - (st.length - g.d) / 2); } // enough time to get there
  } else next = newRun(run.stageId, { seed: run.seed, people: run.owners.map((o) => o.kind), breed: run.breed });
  next.retries = retries;
  return next;
}

// ---------- the report card ----------
export function tally(run) {
  const s = run.stats, stage = STAGES[run.stageId], inv = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
  const saved = s.caught + s.blocked + s.scooped, mess = s.stained + s.caught + s.scooped;
  const rows = [
    { key: 'time', label: 'タイム', rate: inv(stage.limit, stage.par, run.clock), note: clockText(run.clock) },
    { key: 'save', label: '受け止めた', rate: s.thrown ? saved / s.thrown : 1, note: s.thrown ? `${saved}/${s.thrown}` : '出番なし' },
    { key: 'clean', label: '道のきれいさ', rate: mess ? clamp((s.dumped + s.wiped) / mess, 0, 1) : 1, note: mess ? `片付け${s.dumped + s.wiped} 残り${Math.max(0, mess - s.dumped - s.wiped)}` : '汚さずゴール' },
    { key: 'mood', label: '犬のごきげん', rate: clamp(1 - s.mood / Math.max(1, run.clock) - Math.max(0, s.fits - (stage.sight ? 1 : 0)) * .15, 0, 1), note: `大暴走${s.fits}回` },
    { key: 'sync', label: '息の合い方', rate: clamp(s.rallies / Math.max(1, Math.min(3, s.calls || 1)) - s.lost * .25, 0, 1), note: `ソレッ！ ${s.rallies}回` },
    { key: 'safe', label: '無事故', rate: clamp(1 - s.downs * .15 - run.retries * .35 - s.bumps * .04, 0, 1), note: run.retries ? `やり直し${run.retries}回` : `転落${s.downs} 衝突${s.bumps}` },
  ];
  const all = rows.reduce((a, r) => a + r.rate, 0) / rows.length;
  const top = [...run.owners].sort((a, b) => b.saves - a.saves)[0], wet = [...run.owners].sort((a, b) => b.hits - a.hits)[0];
  return { rows, points: Math.round(all * 100), stars: all >= .8 ? 3 : all >= .58 ? 2 : 1, mvp: top.saves ? top : null, soaked: wet.hits ? wet : null };
}
export const clockText = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- a friend who walks by itself ----------
function aiThink(run, o, dt) {
  const g = run.dog, a = o.ai, T = TUNE, me = run.owners.find((m) => m.kind !== 'ai') ?? null;
  if (!o.on) return { x: 0, y: 0, umbrella: false, net: false, treat: false }; // hands empty: moveOwner runs after the leash
  // stay on the other side of the dog from the player
  if (me && !me.hole) { const s = me.x - g.x; if (Math.abs(s) > .5) a.side = s > 0 ? -1 : 1; }
  let tx = clamp(g.x + a.side * (run.owners.length > 2 ? .9 + .8 * (o.i % 2) : 1), -T.half + .5, T.half - .5), y = 0;
  // look where the feet go: holes, poles, what lies on the road
  let near = null;
  const see = (x, d, r) => { const gap = d - o.d; if (gap > -.2 && gap < 4.4 && Math.abs(x - tx) < r + .5 && (!near || d < near.d)) near = { x, d, r }; };
  for (const it of run.items) if (!it.gone && !it.fly && it.d - o.d < 4.5 && it.d > o.d - .3) { if (it.type === 'hole') see(it.x, it.d, it.r); else if (PROPS[it.type]) see(it.x, it.d, PROPS[it.type].w ?? PROPS[it.type].r); }
  for (const s of run.shots) if (s.lump) see(s.x, s.d, .3);
  for (const p of run.stains) see(p.x, p.d, .5);
  if (near) { const s = Math.abs(near.x + (near.r + .75)) > T.half - .2 ? -1 : Math.abs(near.x - (near.r + .75)) > T.half - .2 ? 1 : o.x > near.x ? 1 : -1; tx = near.x + s * (near.r + .75); }
  if (o.wrap) { const pole = run.items.find((i) => i.id === o.wrap); if (pole) { tx = g.x + (g.x - pole.x) * .4; } }
  // help to turn the dog away from a hole it has not seen, but never as firmly as a person would
  const hole = g.blind && run.items.find((i) => i.id === g.blind);
  if (hole && me && Math.abs(me.want.x) > .35) tx = Math.sign(me.want.x) * (T.half - .6);
  // you dig in and it joins, too late to count as pulling together
  const helped = a.help > .6;
  a.help = me?.brace && o.grip > (helped ? .3 : .6) && !g.blind ? (a.help ?? 0) + dt : 0;
  if (a.help > .6 && !helped && !run.call.t) say(run, 'help', { o: o.i });
  // the call: pull when it says 'heave'
  if (run.call.by === o.i && run.call.t > .85 && run.call.t < 1.5 && o.grip > .2) y = -1;
  else if (a.help > .6) y = -1;
  else if (o.d < run.cam.line + 1.6 || g.mode === 'balk') y = .6;
  // an umbrella when something is coming this way, a little late; now and then it is looking elsewhere
  if (a.shot !== g.shots) { a.shot = g.shots; a.dream = rnd(run) < .35; }
  const hot = !a.dream && run.shots.some((s) => !s.lump && s.t > .3 && Math.abs(s.x + s.vx * .3 - o.x) < 1.3 && s.d > o.d - .3);
  a.toolT = hot ? a.toolT + dt : Math.max(0, a.toolT - dt * 2);
  const umbrella = a.toolT > .16 && !o.broken && o.i % 2 === 1 || (a.toolT > .3 && !o.broken);
  if (o.on && o.tension > T.strain * 1.05) y = Math.max(y, .7);
  return { x: clamp((tx - o.x) * 1.5, -.8, .8), y, umbrella, net: false, treat: false };
}
