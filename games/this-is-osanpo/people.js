// The ones being walked. A pose says where every joint would like to be; springs and bone lengths decide where it ends up,
// so people lean, trail behind and flap like a flag when the dog does what it wants.
import { Bake, Swarm, flatMat } from './mesh.js';
import { swirl } from './street.js';

const T = window.THREE, PI = Math.PI;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const doubleMat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });

/** 0 is you. Two heads and a half tall, bright enough to find at a glance. */
export const LOOKS = [
  { name: 'あなた', top: 0xffc72e, trim: 0xffffff, bottom: 0x34508c, shoe: 0xf0453f, hair: 0x3a2a26, hat: 0xf0453f, leash: 0xffd23e, style: 'cap' },
  { name: '相方', top: 0x35b7a8, trim: 0xffffff, bottom: 0x2b7f78, shoe: 0xffffff, hair: 0xe9e4ee, hat: 0, leash: 0x4fe0cc, style: 'bun' },
  { name: '3人目', top: 0xff7fa5, trim: 0xffe2ea, bottom: 0x7a4a86, shoe: 0x7a4a86, hair: 0x6b3f2a, hat: 0, leash: 0xff8fb2, style: 'tails' },
  { name: '4人目', top: 0x4a66c9, trim: 0xf2f4ff, bottom: 0x34407e, shoe: 0x2a2430, hair: 0x2a2430, hat: 0, leash: 0x8fa6ff, style: 'tie' },
];
const SKIN = 0xffd2ad;
const HEAD = 0, CHEST = 1, HIP = 2, HAND_L = 3, HAND_R = 4, ELBOW_L = 5, ELBOW_R = 6, FOOT_L = 7, FOOT_R = 8, KNEE_L = 9, KNEE_R = 10;
const BONES = [[HEAD, CHEST, .32], [CHEST, HIP, .3], [CHEST, ELBOW_L, .23], [ELBOW_L, HAND_L, .22], [CHEST, ELBOW_R, .23], [ELBOW_R, HAND_R, .22], [HIP, KNEE_L, .21], [KNEE_L, FOOT_L, .21], [HIP, KNEE_R, .21], [KNEE_R, FOOT_R, .21]];
const ROPE = 11;

function makeHead(L) {
  const b = new Bake(), hairy = (n) => (n.z > -.28 || n.y > .5 ? L.hair : SKIN); // the face is on -z
  b.ball(.235, 0, 0, 0, hairy, { seg: 20, sy: .96 });
  for (const s of [-1, 1]) { b.ball(.03, .085 * s, -.005, -.212, 0x2a2024, { seg: 8, sy: 1.35 }); b.ball(.045, .14 * s, -.065, -.175, 0xffab9a, { seg: 7, sz: .4 }); b.ball(.05, .232 * s, -.02, 0, SKIN, { seg: 8 }); }
  b.ball(.034, 0, -.085, -.205, 0xb8403f, { seg: 8, sy: 1.25 });
  if (L.style === 'cap') { b.ball(.25, 0, .035, .012, (n) => (n.y > .02 ? L.hat : L.hair), { seg: 20, sy: .93 }); b.box(.3, .035, .2, 0, .075, -.27, L.hat, 0, .12); b.ball(.03, 0, .265, .01, L.trim, { seg: 7 }); b.box(.16, .06, .03, 0, .045, .235, L.trim); }
  if (L.style === 'bun') { b.ball(.247, 0, .03, .03, L.hair, { seg: 18, sy: .95 }); b.ball(.11, 0, .25, .06, L.hair, { seg: 12 }); b.ring(.1, 0, .19, .055, 0xe0559a, { seg: 14, tube: .22, rx: PI / 2 }); for (const s of [-1, 1]) b.ring(.055, .085 * s, 0, -.232, 0x4b4a58, { seg: 12, tube: .16 }); }
  if (L.style === 'tails') { b.ball(.247, 0, .03, .025, L.hair, { seg: 18, sy: .95 }); for (const s of [-1, 1]) { b.ball(.085, .26 * s, .07, .05, L.hair, { seg: 10, sy: 1 }); b.ball(.07, .32 * s, -.05, .07, L.hair, { seg: 10, sy: 1.7 }); b.ball(.045, .235 * s, .1, .04, 0xffe14d, { seg: 8 }); } }
  if (L.style === 'tie') { b.ball(.243, 0, .05, .02, L.hair, { seg: 18, sy: .92 }); b.box(.16, .07, .16, -.05, .2, -.1, L.hair, .3); }
  return b.mesh();
}
function makeBody(L) {
  const b = new Bake();
  b.ball(1, 0, .02, 0, (n) => (n.y < -.52 ? L.bottom : L.top), { seg: 18, sx: .2, sy: .31, sz: .175 });
  b.ball(1, 0, -.17, 0, L.bottom, { seg: 14, sx: .185, sy: .13, sz: .165 });
  if (L.style === 'cap') { b.ball(.13, 0, .2, .13, L.top, { seg: 12, sy: .75, sz: .7 }); b.box(.2, .03, .02, 0, .02, .172, L.trim); b.box(.13, .03, .02, 0, -.04, .17, L.trim); }
  if (L.style === 'bun') { b.ring(.185, 0, .07, 0, L.trim, { seg: 18, tube: .1, rx: PI / 2 }); b.ring(.19, 0, .01, 0, L.trim, { seg: 18, tube: .06, rx: PI / 2 }); }
  if (L.style === 'tails') { b.cyl(.27, .2, 0, -.26, 0, L.top, { seg: 16, top: .66 }); b.ball(.07, 0, .06, .18, L.trim, { seg: 8, sx: 1.6 }); }
  if (L.style === 'tie') { b.box(.05, .24, .02, 0, -.06, -.18, 0xf0453f); b.box(.26, .2, .1, 0, -.1, .17, 0x8a5a34); }
  return b.mesh();
}
function makeUmbrella(L) {
  const g = new T.Group(), b = new Bake(), dome = new T.SphereGeometry(1, 16, 5, 0, PI * 2, 0, PI * .4).toNonIndexed();
  dome.computeVertexNormals();
  b.add(dome, (n, p) => (Math.floor((Math.atan2(p.z, p.x) / PI + 1) * 4 + 1e-4) % 2 ? L.top : 0xffffff), 0, -.31, 0, .94, .94, .94);
  g.add(b.mesh({ material: doubleMat }));
  const s = new Bake(); s.cyl(.016, .95, 0, -.4, 0, 0xf0f0f5, { seg: 6 }); s.cyl(.02, .1, 0, .6, 0, 0x4b4a58, { seg: 6, top: .4 }); s.ring(.06, .06, -.4, 0, L.shoe, { arc: PI, seg: 8, tube: .32, rz: PI });
  g.add(s.mesh());
  return g;
}
function makeNet(L) { // origin: the middle of the ring; the handle points back (+z) and down
  const g = new T.Group(), b = new Bake();
  b.ring(.43, 0, 0, 0, L.trim === 0xffffff ? L.top : L.trim, { seg: 22, tube: .06 });
  g.add(b.mesh());
  const bag = new T.CylinderGeometry(.42, .13, .55, 12, 3, true).rotateX(PI / 2); bag.translate(0, 0, -.27);
  const mesh = new T.Mesh(bag, new T.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: .42, side: T.DoubleSide, depthWrite: false })); g.add(mesh);
  const wire = new T.LineSegments(new T.WireframeGeometry(bag), new T.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: .5 })); g.add(wire);
  g.userData.load = [0, 1, 2, 3].map((i) => { const m = swirl(new Bake(), .95).mesh(); m.position.set([-.1, .11, -.06, .07][i], -.2 + [.0, .02, .17, .19][i], -.3 - (i % 2) * .08); m.visible = false; g.add(m); return m; });
  return g;
}

export class PeopleView {
  constructor(scene, count) {
    this.group = new T.Group(); scene.add(this.group);
    this.limbs = new Swarm(new T.CylinderGeometry(1, 1, 1, 8, 1), 8 * count + ROPE * count * 2, { cast: true });
    this.balls = new Swarm(new T.SphereGeometry(1, 10, 8), 10 * count + 4, { cast: true });
    this.group.add(this.limbs.mesh, this.balls.mesh);
    this.list = Array.from({ length: count }, (_, i) => {
      const L = LOOKS[i % LOOKS.length], v = () => new T.Vector3();
      const p = { L, i, joints: Array.from({ length: 11 }, () => ({ p: v(), q: v(), want: v() })), rope: Array.from({ length: ROPE }, () => ({ p: v(), q: v() })), phase: i * 2, base: v(), fresh: true, lookBack: 0, turned: 0, umbrellaT: 0, netT: 0, flip: 0, pop: 0 };
      p.head = makeHead(L); p.body = makeBody(L); p.umbrella = makeUmbrella(L); p.net = makeNet(L);
      p.dirt = new Bake().ball(.17, -.06, .13, .13, 0x7a4c28, { seg: 9, sy: .7 }).ball(.11, .13, .04, .19, 0x8a5a30, { seg: 8 }).ball(.08, .02, -.09, .23, 0x7a4c28, { seg: 7 }).ball(.07, -.2, -.02, .1, 0x8a5a30, { seg: 7 }).mesh();
      p.head.add(p.dirt); this.group.add(p.head, p.body, p.umbrella, p.net);
      return p;
    });
  }

  /** Puts everybody where the simulation says; dog: DogView (for the collar). */
  update(run, dog, dt, time) {
    this.limbs.begin(); this.balls.begin();
    run.owners.forEach((o, i) => { const p = this.list[i]; this.pose(p, o, run, dt, time); this.springs(p, o, run, dt); this.tools(p, o, run, dt, time); this.leash(p, o, run, dog, dt, time); this.draw(p, o); });
    this.limbs.end(); this.balls.end();
  }

  pose(p, o, run, dt, time) {
    const g = run.dog, speed = Math.hypot(o.vx, o.vd), done = run.phase === 'clear' && speed < 1.1, failed = run.phase === 'fail';
    p.speed = speed;
    const spin = o.spin > 0 ? o.spin * o.spin * 9 : 0;
    p.yaw = o.yaw + spin;
    const sin = Math.sin(p.yaw), cos = Math.cos(p.yaw), bx = o.x, by = o.y, bz = -o.d;
    const at = (j, r, u, f) => p.joints[j].want.set(bx + cos * r + sin * f, by + u, bz + sin * r - cos * f);
    p.phase += dt * (speed > .3 ? 5 + speed * 2.6 : 0);
    const s = Math.sin(p.phase), c = Math.cos(p.phase), stride = Math.min(.36, .07 + speed * .062), lift = Math.min(.24, .05 + speed * .035);
    const pull = o.on ? clamp(o.tension / 900, 0, 1) : 0, dragged = o.drag, limp = o.stun > 0, side = clamp(o.want?.x ?? 0, -1, 1);
    p.stiff = limp ? 7 : dragged > .5 ? 12 : 30;

    if (o.hole) { // only the head and the hands are left
      const w = Math.sin(time * 9 + p.i) * .06;
      at(HIP, 0, .18, 0); at(CHEST, 0, .46, .02); at(HEAD, w, .86 + Math.abs(w), .05); at(HAND_L, -.46, .68, .16); at(HAND_R, .46, .68 + w, .16); at(ELBOW_L, -.36, .56, .06); at(ELBOW_R, .36, .56, .06); at(FOOT_L, -.1, -.2, 0); at(FOOT_R, .1, -.2, 0); at(KNEE_L, -.1, 0, .05); at(KNEE_R, .1, 0, .05);
      return;
    }
    if (dragged > .02 || (limp && speed > 1.4)) { // flat out behind the leash
      const k = Math.max(dragged, limp ? .7 : 0), hop = Math.abs(Math.sin(time * 7.5 + p.i * 2)) * (.1 + Math.min(.34, speed * .045)) * k, w1 = Math.sin(time * 19 + p.i * 3) * .13, w2 = Math.sin(time * 19 + 2 + p.i * 3) * .13, u = .2 + hop;
      at(CHEST, 0, lerp(.72, u + .12, k), lerp(.08, .16, k)); at(HEAD, 0, lerp(1.03, u + .36, k), lerp(.1, .34, k)); at(HIP, w1 * .4, lerp(.42, u + .06 + w1 * .3, k), lerp(0, -.14, k));
      at(HAND_R, .05, lerp(.72, u + .3, k), lerp(.4, .56, k)); at(HAND_L, -.09, lerp(.7, u + .26, k), lerp(.3, .52, k)); at(ELBOW_R, .13, lerp(.62, u + .2, k), lerp(.2, .38, k)); at(ELBOW_L, -.16, lerp(.62, u + .18, k), lerp(.16, .36, k));
      at(FOOT_L, -.12 + w1, lerp(.06, u + .1 + w1, k), lerp(0, -.56, k)); at(FOOT_R, .12 + w2, lerp(.06, u + .1 + w2, k), lerp(0, -.56, k)); at(KNEE_L, -.11 + w1 * .5, lerp(.24, u + .02 - w1 * .4, k), lerp(0, -.36, k)); at(KNEE_R, .11 + w2 * .5, lerp(.24, u + .02 - w2 * .4, k), lerp(0, -.36, k));
      return;
    }
    if (limp) { // seeing stars
      const w = Math.sin(time * 6 + p.i) * .1;
      at(HIP, w * .4, .36, 0); at(CHEST, w, .62, -.04); at(HEAD, w * 1.9, .9, -.02); at(HAND_L, -.4 + w, .56, .12); at(HAND_R, .4 + w, .5, .1); at(ELBOW_L, -.27, .58, .02); at(ELBOW_R, .27, .56, .02); at(FOOT_L, -.17, .05, .1); at(FOOT_R, .17, .05, -.06); at(KNEE_L, -.16, .2, .1); at(KNEE_R, .16, .2, .02);
      return;
    }
    if (done || failed) {
      const hop = done ? Math.abs(Math.sin(time * 6 + p.i * 1.3)) * .16 : 0, up = done ? 1 : .15;
      at(HIP, 0, (done ? .42 : .3) + hop, 0); at(CHEST, 0, (done ? .74 : .55) + hop, done ? 0 : .08); at(HEAD, 0, (done ? 1.05 : .8) + hop, done ? 0 : .16);
      at(HAND_L, -.3 * (.5 + up * .5), lerp(.24, 1.16, up) + hop, .06); at(HAND_R, .3 * (.5 + up * .5), lerp(.24, 1.16, up) + hop, .06); at(ELBOW_L, -.29, lerp(.42, .93, up) + hop, .04); at(ELBOW_R, .29, lerp(.42, .93, up) + hop, .04);
      at(FOOT_L, -.12, .06 + hop, done ? 0 : .2); at(FOOT_R, .12, .06 + hop, done ? 0 : .16); at(KNEE_L, -.12, .24 + hop, .04); at(KNEE_R, .12, .24 + hop, .04);
      return;
    }
    const b = o.brace * (o.rally ? 1.25 : 1), jit = b * Math.sin(time * 47 + p.i) * .02, lean = pull * .16 + speed * .012, bob = Math.abs(c) * Math.min(.06, speed * .014);
    // upright and running, leaning with the leash; digging in tips everything backwards with the heels in front
    at(HIP, side * -.03, lerp(.43 + bob, .3, b), lerp(lean * .3, -.12, b)); at(CHEST, side * .09 + jit, lerp(.74 + bob, .57, b), lerp(lean + .02, -.2, b)); at(HEAD, side * .13 + jit, lerp(1.06 + bob, .88, b), lerp(lean * 1.35 + .02, -.2, b));
    at(FOOT_L, lerp(-.1 - side * .06, -.27, b), lerp(.06 + Math.max(0, c) * lift, .05, b), lerp(s * stride, .16 + jit, b)); at(FOOT_R, lerp(.1 - side * .06, .27, b), lerp(.06 + Math.max(0, -c) * lift, .05, b), lerp(-s * stride, .1 - jit, b));
    at(KNEE_L, lerp(-.11 - side * .03, -.26, b), lerp(.25 + Math.max(0, c) * lift * .8, .25, b), lerp(s * stride * .6 + .07, .08, b)); at(KNEE_R, lerp(.11 - side * .03, .26, b), lerp(.25 + Math.max(0, -c) * lift * .8, .25, b), lerp(-s * stride * .6 + .07, .05, b));
    if (!o.on) { at(HAND_L, -.13, .86 + s * .09, .4); at(HAND_R, .13, .86 - s * .09, .4); at(ELBOW_L, -.2, .72, .2); at(ELBOW_R, .2, .72, .2); } else {
      const reach = .27 + pull * .13; // the leash hand goes where the dog goes
      at(HAND_R, .07, lerp(.66, .6, b), lerp(reach, .2, b)); at(ELBOW_R, .2, lerp(.55, .5, b), lerp(.08, -.02, b));
      if (o.tool) { at(HAND_L, -.17, .84, .27); at(ELBOW_L, -.27, .64, .1); } else if (b > .2) { at(HAND_L, -.05, .59, .17); at(ELBOW_L, -.2, .49, -.04); } else { at(HAND_L, -.24, .5 + Math.abs(s) * .1, -s * .24); at(ELBOW_L, -.27, .52, -.05 - s * .1); }
    }
  }

  springs(p, o, run, dt) {
    const J = p.joints, dx = o.x - p.base.x, dy = o.y - p.base.y, dz = -o.d - p.base.z, jump = p.fresh || Math.hypot(dx, dz) > 3;
    p.base.set(o.x, o.y, -o.d); p.fresh = false;
    const k = ease(p.stiff, dt), keep = Math.pow(.0016, dt), fall = (1 - Math.min(1, p.stiff / 26)) * 5 * dt * dt;
    for (const j of J) {
      if (jump) { j.p.copy(j.want); j.q.copy(j.want); continue; }
      j.p.x += dx; j.p.z += dz; j.q.x += dx; j.q.z += dz; if (o.hole || o.y > .02) { j.p.y += dy; j.q.y += dy; }
      const vx = (j.p.x - j.q.x) * keep, vy = (j.p.y - j.q.y) * keep, vz = (j.p.z - j.q.z) * keep;
      j.q.copy(j.p); j.p.x += vx; j.p.y += vy - fall; j.p.z += vz; j.p.lerp(j.want, k);
    }
    for (let n = 0; n < 3; n++) for (const [a, b, len] of BONES) {
      const A = J[a].p, B = J[b].p; _d.subVectors(B, A); const l = _d.length() || 1e-4; _d.multiplyScalar((l - len) / l * .5); A.add(_d); B.sub(_d);
    }
    if (!o.hole) for (const j of J) if (j.p.y < .06) j.p.y = .06;
  }

  tools(p, o, run, dt, time) {
    p.umbrellaT = lerp(p.umbrellaT, o.tool === 'umbrella' ? 1 : 0, ease(o.tool === 'umbrella' ? 20 : 16, dt)); p.netT = lerp(p.netT, o.tool === 'net' ? 1 : 0, ease(18, dt)); p.pop = Math.max(0, p.pop - dt * 3); p.flip = Math.max(0, p.flip - dt * 1.6);
    const u = p.umbrella, n = p.net, z = -o.d;
    u.visible = p.umbrellaT > .04 || p.flip > 0;
    if (u.visible) { const k = p.flip > 0 ? 1 : p.umbrellaT, open = .25 + .75 * k + p.pop * .12; u.position.set(o.x - .06, o.y + 1.5 + (p.flip > 0 ? (1 - p.flip) * 2.2 : 0), z - .34 - p.pop * -.1); u.rotation.set(-.42 - p.pop * .25, time * .15, Math.sin(time * 9) * .03); u.scale.set(open, (p.flip > 0 ? -1 : 1) * (1.25 - .25 * k), open); }
    n.visible = p.netT > .04;
    if (n.visible) { const k = p.netT; n.position.set(o.x + o.aim * 1, o.y + lerp(.5, 1.12, k) + p.pop * .12, z - lerp(.4, .8, k)); n.rotation.set(-.35 - p.pop * .5, -o.aim * .5, Math.sin(time * 8) * .04); n.scale.setScalar(.4 + .6 * k + p.pop * .14); n.userData.load.forEach((m, i) => { m.visible = i < o.net; }); }
  }

  leash(p, o, run, dog, dt, time) { // at the park nobody holds a heap of slack
    const R = p.rope, a = o.on ? p.joints[HAND_R].p : _end.set(o.endX, .07, -o.endD), z = dog.collar, pole = o.on && o.wrap ? run.items.find((i) => i.id === o.wrap) : null;
    const total = !o.on ? o.reach : run.phase === 'clear' ? Math.min(4.6, a.distanceTo(z) * 1.1 + .1) : 4.6, seg = total / (ROPE - 1), far = Math.abs(R[0].p.z - a.z) > 6;
    R.forEach((n, i) => {
      if (far || !n.set) { n.p.lerpVectors(a, z, i / (ROPE - 1)); n.q.copy(n.p); n.set = true; return; }
      const vx = (n.p.x - n.q.x) * .93, vy = (n.p.y - n.q.y) * .93, vz = (n.p.z - n.q.z) * .93; n.q.copy(n.p); n.p.x += vx; n.p.y += vy - 9.8 * dt * dt; n.p.z += vz;
    });
    let mid = -1;
    if (pole) { const lo = Math.hypot(a.x - pole.x, a.z + pole.d), lg = Math.hypot(z.x - pole.x, z.z + pole.d); mid = clamp(Math.round((ROPE - 1) * lo / (lo + lg || 1)), 1, ROPE - 2); }
    for (let k = 0; k < 9; k++) {
      R[0].p.copy(a); R[ROPE - 1].p.copy(z); if (mid > 0) R[mid].p.set(pole.x - o.wrapSide * -.19, .62, -pole.d);
      for (let i = 0; i < ROPE - 1; i++) { const A = R[i].p, B = R[i + 1].p; _d.subVectors(B, A); const l = _d.length() || 1e-4; if (l < seg) continue; _d.multiplyScalar((l - seg) / l * .5); A.add(_d); B.sub(_d); }
      for (const n of R) if (n.p.y < .03) n.p.y = .03;
    }
    R[0].p.copy(a); R[ROPE - 1].p.copy(z);
    const strain = 1 - o.wear, color = o.on && strain > .12 ? (Math.sin(time * 26) > 0 ? 0xff4a3a : p.L.leash) : p.L.leash, hum = o.on ? clamp(o.tension / 1500, 0, 1) * .014 : 0;
    for (let i = 0; i < ROPE - 1; i++) { _a.copy(R[i].p); _b.copy(R[i + 1].p); if (hum) { _a.y += i ? Math.sin(time * 90 + i * 2.2) * hum : 0; _b.y += i < ROPE - 2 ? Math.sin(time * 90 + (i + 1) * 2.2) * hum : 0; } this.limbs.link(_a, _b, .023, color); }
    if (!o.on) this.balls.put(a.x, .1, a.z, .1, .06, .1, 0xffffff);
  }

  draw(p, o) {
    const J = p.joints, L = p.L, at = (i) => J[i].p, sleeve = L.style === 'tails' ? SKIN : L.top;
    this.limbs.link(at(CHEST), at(ELBOW_L), .058, L.top); this.limbs.link(at(ELBOW_L), at(HAND_L), .05, sleeve); this.limbs.link(at(CHEST), at(ELBOW_R), .058, L.top); this.limbs.link(at(ELBOW_R), at(HAND_R), .05, sleeve);
    for (const [k, f] of [[KNEE_L, FOOT_L], [KNEE_R, FOOT_R]]) { this.limbs.link(at(HIP), at(k), .075, L.bottom); this.limbs.link(at(k), at(f), .06, L.style === 'tails' ? 0xffffff : L.bottom); this.balls.put(at(f).x, at(f).y, at(f).z, .082, .062, .115, L.shoe); this.balls.put(at(k).x, at(k).y, at(k).z, .068, .068, .068, L.bottom); }
    for (const h of [HAND_L, HAND_R]) this.balls.put(at(h).x, at(h).y, at(h).z, .066, .066, .066, SKIN);
    for (const e of [ELBOW_L, ELBOW_R]) this.balls.put(at(e).x, at(e).y, at(e).z, .055, .055, .055, L.top);
    const f = _f.set(Math.sin(p.yaw), 0, -Math.cos(p.yaw));
    basis(p.body, _a.copy(at(HIP)).lerp(at(CHEST), .52), _u.subVectors(at(CHEST), at(HIP)), f);
    p.turned = lerp(p.turned, p.lookBack > 0 ? 1 : 0, .16); p.lookBack = Math.max(0, p.lookBack - 1 / 60);
    const a = p.yaw + p.turned * 2.5 * (p.i % 2 ? -1 : 1); f.set(Math.sin(a), 0, -Math.cos(a));
    basis(p.head, at(HEAD), _u.subVectors(at(HEAD), at(CHEST)).normalize().lerp(UP, .55), f);
    p.dirt.visible = o.dirt > 0; if (o.dirt > 0) p.dirt.scale.setScalar(Math.min(1, .35 + o.dirt * .3));
  }
  /** World position above somebody's head, for the bubbles. */
  above(i, out) { return out.copy(this.list[i].joints[HEAD].p).setY(this.list[i].joints[HEAD].p.y + .34); }
  handAt(i) { return this.list[i].joints[HAND_R].p; }
  dispose() { this.group.parent?.remove(this.group); this.group.traverse((o) => { if (o.geometry && o.material !== flatMat) o.geometry.dispose(); else o.geometry?.dispose(); }); }
}
const UP = new T.Vector3(0, 1, 0), _d = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), _u = new T.Vector3(), _f = new T.Vector3(), _end = new T.Vector3(), _r = new T.Vector3(), _k = new T.Vector3(), _mat = new T.Matrix4();
/** Turns a mesh so that its +y follows `up` and its -z looks along `forward`. */
function basis(mesh, pos, up, forward) {
  up.normalize(); _k.copy(forward).negate().addScaledVector(up, forward.dot(up));
  if (_k.lengthSq() < 1e-5) _k.set(0, 0, 1); _k.normalize(); _r.crossVectors(up, _k);
  _mat.makeBasis(_r, up, _k); mesh.quaternion.setFromRotationMatrix(_mat); mesh.position.copy(pos);
}
