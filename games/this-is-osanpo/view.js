// Everything that is drawn: camera, light, street, dog, people, what flies and what it leaves behind.
// It only reads the simulation (rules.js) and never changes it.
import { createStage } from '../../assets/js/baka3d.js';
import { Bake, Swarm, flatMat } from './mesh.js';
import { DogView } from './dog.js';
import { PeopleView } from './people.js';
import { Street, Things, THEMES, swirl } from './street.js';
import { forecast, TUNE } from './rules.js';
import { STAGES } from './course.js';

const T = window.THREE, PI = Math.PI;
const lerp = (a, b, k) => a + (b - a) * k, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOT = [0xffd23e, 0xffa62b, 0xff6a35, 0xff3b30];

/** Small round bits: dust, drops, splats, sparkles. */
class Bits {
  constructor(scene, max = 150) { this.swarm = new Swarm(new T.IcosahedronGeometry(1, 0), max, { material: new T.MeshBasicMaterial() }); scene.add(this.swarm.mesh); this.list = []; this.max = max; }
  add(x, y, z, vx, vy, vz, size, life, color, { g = 0, grow = 0, drag = 0 } = {}) { if (this.list.length < this.max - 24) this.list.push({ x, y, z, vx, vy, vz, size, life, t: 0, color, g, grow, drag }); }
  burst(x, y, z, n, speed, size, life, colors, opt = {}) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.28, s = speed * (.4 + Math.random() * .8); this.add(x, y, z, Math.cos(a) * s, (opt.up ?? 1.6) * (.5 + Math.random()), Math.sin(a) * s, size * (.6 + Math.random() * .7), life * (.7 + Math.random() * .6), colors[i % colors.length], opt); } }
  update(dt) {
    const w = this.swarm; w.begin();
    this.list = this.list.filter((b) => (b.t += dt) < b.life);
    for (const b of this.list) {
      b.vy -= b.g * dt; const k = 1 - Math.min(1, b.drag * dt); b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
      if (b.y < .03 && b.g) { b.y = .03; b.vy = 0; b.vx *= .8; b.vz *= .8; }
      const u = b.t / b.life, s = b.size * (b.grow ? (.5 + b.grow * u) * Math.min(1, (1 - u) * 2.4) : 1 - u * u);
      w.put(b.x, b.y, b.z, s, s, s, b.color);
    }
    w.end();
  }
}

export class View {
  constructor(canvas) {
    this.canvas = canvas;
    const s = this.stage = createStage(canvas, { bg: 0xcfeaf5, fog: [36, 92], fov: 58, shadowSize: 11 });
    s.renderer.toneMapping = T.NoToneMapping; s.scene.environment = null; s.renderer.shadowMap.type = T.PCFShadowMap;
    s.sun.shadow.mapSize.set(1536, 1536); s.sun.shadow.camera.far = 46; s.sun.shadow.camera.updateProjectionMatrix();
    const scene = this.scene = s.scene;
    this.bits = new Bits(scene);
    this.shots = new Swarm(swirl(new Bake(), 1.15, -.17).geometry(), 28, { material: flatMat, cast: true });
    this.stains = new Swarm(splatShape(), 20, { material: new T.MeshLambertMaterial() });
    const ground = (opacity) => new T.MeshBasicMaterial({ transparent: true, opacity, depthWrite: false });
    this.rings = new Swarm(new T.RingGeometry(.8, 1, 30).rotateX(-PI / 2), 24, { material: ground(.95) }); this.discs = new Swarm(new T.CircleGeometry(1, 26).rotateX(-PI / 2), 24, { material: ground(.26) });
    this.dots = new Swarm(new T.IcosahedronGeometry(1, 1), 70, { material: new T.MeshBasicMaterial() });
    for (const w of [this.shots, this.stains, this.rings, this.discs, this.dots]) scene.add(w.mesh);
    this.far = skyline(); scene.add(this.far);
    this.look = new T.Vector3(); this.kick = 0; this.act = 0; this.time = 0; this.slow = 0; this.level = 0; this.front = 1;
    this.v = new T.Vector3();
  }

  /** Builds the place for a new walk; keeps the street when only the walk starts over. */
  load(run) {
    const stage = STAGES[run.stageId], themeId = THEMES[run.stageId] ? run.stageId : 'morning';
    if (this.placeId !== run.stageId) {
      this.street?.dispose(); this.placeId = run.stageId;
      this.street = new Street(this.scene, themeId, stage.length, this.stage.renderer);
      const th = this.theme = this.street.theme, { sun, hemi } = this.stage;
      sun.color = new T.Color(th.sun).convertSRGBToLinear(); sun.intensity = th.sunPower; hemi.color = new T.Color(th.hemi[0]).convertSRGBToLinear(); hemi.groundColor = new T.Color(th.hemi[1]).convertSRGBToLinear(); hemi.intensity = th.hemi[2];
      this.scene.fog.color = new T.Color(th.fog).convertSRGBToLinear(); this.scene.background?.dispose?.(); this.scene.background = skyTexture(th);
      this.far.material.color = new T.Color(th.fog).convertSRGBToLinear().lerp(new T.Color(th.sky[0]).convertSRGBToLinear(), .3);
    }
    if (this.street.park) this.street.park.userData.ribbon.visible = true;
    this.things?.dispose(); this.things = new Things(this.scene);
    if (this.breed !== run.breed) { this.dog?.dispose(); this.dog = new DogView(this.scene, run.breed); this.breed = run.breed; }
    if (this.people?.list.length !== run.owners.length) { this.people?.dispose(); this.people = new PeopleView(this.scene, run.owners.length); }
    this.people.list.forEach((p) => { p.fresh = true; p.rope.forEach((n) => { n.set = false; }); });
    this.bits.list = []; this.act = 0; this.kick = 0; this.camD = run.cam.d; this.camX = run.cam.x;
  }

  /** One picture. front: 1 = in front of the dog (title), 0 = behind everybody (playing). */
  frame(run, dt, { front = 0, still = false, covered = 0 } = {}) {
    this.covered = covered;
    this.time += dt; const time = this.time, g = run.dog;
    this.front = lerp(this.front, front, ease(front ? 20 : 3.4, dt)); if (Math.abs(this.front - front) < .004) this.front = front;
    this.street.update(run.cam.d, this.front > .02 || run.phase === 'clear' ? 74 : 16);
    this.things.update(run, time);
    this.dog.update(this.dogNow(run, dt), dt, time);
    this.people.update(run, this.dog, dt, time);
    if (!still) this.trails(run, dt);
    this.litter(run, time); this.warnings(run, time);
    this.bits.update(dt);
    this.camera(run, dt);
    this.stage.render(dt);
    this.govern(dt);
  }
  dogNow(run, dt) {
    const g = run.dog;
    if (run.phase !== 'fail' || g.mode !== 'fall') { this.act = run.phase === 'fail' || run.phase === 'clear' ? this.act + dt : 0; return g; }
    this.act += dt; // it is fine: the head comes back up, looking pleased
    const k = clamp((this.act - .8) / .4, 0, 1), up = 1 - (1 - k) * (1 - k);
    return this.act < .8 ? g : { ...g, mode: 'balk', side: 1, y: lerp(-1.7, -.6 * this.dog.look.size, up) + Math.sin(this.time * 5) * .015, pull: 0, heat: 0, speed: 0, gaze: 0 };
  }

  trails(run, dt) {
    const B = this.bits, g = run.dog, sand = [0xf3e6cf, 0xe4d3b6, 0xffffff], r = Math.random;
    if (g.speed > 4.4 && g.y > -.1 && r() < dt * 34) B.add(g.x + (r() - .5) * .3, .08, -g.d + .4, (r() - .5) * .8, .5 + r() * .7, .8 + r(), .1, .5, sand[Math.floor(r() * 3)], { grow: 1.6, drag: 2 });
    for (const o of run.owners) {
      if (o.hole) continue;
      const v = Math.hypot(o.vx, o.vd);
      if (o.brace > .2 && v > .7 && r() < dt * 46 * o.brace) B.add(o.x + (r() - .5) * .3, .07, -o.d - .15, (r() - .5) * 1.3, .5 + r() * .9, -v * .35 + r() * .6, .1, .55, sand[Math.floor(r() * 3)], { grow: 1.7, drag: 2 });
      if (o.drag > .4 && r() < dt * 30) B.add(o.x + (r() - .5) * .4, .07, -o.d + .3, (r() - .5) * 1.4, .5 + r(), .4 + r(), .11, .55, sand[Math.floor(r() * 3)], { grow: 1.7, drag: 2 });
      if (o.slip > .2 && v > 1 && r() < dt * 22) B.add(o.x + (r() - .5) * .3, .05, -o.d, (r() - .5) * 1.6, .8 + r(), r(), .045, .45, 0x8a5a30, { g: 7 });
      if (o.kind !== 'ai' && o.brace && o.grip < .45 && r() < dt * 16) B.add(o.x + (r() - .5) * .3, 1.15, -o.d, (r() - .5) * 2, 1.4 + r(), (r() - .5), .04, .45, 0x7fd4ff, { g: 8 });
    }
  }
  litter(run, time) {
    const q = _q, S = this.shots, P = this.stains; S.begin(); P.begin(); // in the air it stays upright: upside down it looks like a mushroom
    for (const s of run.shots) { if (s.lump) q.setFromAxisAngle(UP, s.id); else q.setFromEuler(_e.set(Math.sin(s.t * 11 + s.id) * .4, s.t * 9 + s.id, Math.cos(s.t * 9) * .3)); const k = s.lump ? 1.25 - Math.max(0, .2 - s.t) * 1.6 : 1.3; S.put(s.x, s.lump ? .19 : s.y, -s.d, k, s.lump ? 1.25 + Math.max(0, .2 - s.t) * -2 : k, k, 0xffffff, q); }
    for (const p of run.stains) { const k = p.r * Math.min(1, .45 + p.t * 6) * (1 - Math.max(0, p.t - 8) * .1); P.put(p.x, .016 + (p.id % 5) * .0012, -p.d, k, 1, k, p.t > 6 ? 0xa57e55 : 0x855629, q.setFromAxisAngle(UP, p.id * 2.4)); }
    S.end(); P.end();
    // stars round a bumped head
    run.owners.forEach((o, i) => { if (o.stun > .15 && !o.drag && !o.hole && run.phase === 'go') { const h = this.people.above(i, this.v); for (let k = 0; k < 3; k++) { const a = time * 7 + k * 2.1; this.bits.swarm.n < this.bits.max && this.bits.add(h.x + Math.cos(a) * .3, h.y - .08, h.z + Math.sin(a) * .3, 0, 0, 0, .05, .06, 0xffe14d); } } });
  }
  /** Rings where it will come down, and the arc towards them. */
  warnings(run, time) {
    const R = this.rings, D = this.discs, A = this.dots; R.begin(); D.begin(); A.begin();
    const plan = run.phase === 'go' ? forecast(run) : null;
    if (plan) {
      const hot = HOT[Math.min(3, Math.floor(plan.heat * 4))], beat = .5 + .5 * Math.sin(time * lerp(8, 26, plan.heat)), rump = this.dog.root.position;
      const back = -run.dog.d + .4 * this.dog.look.size, top = .62 * this.dog.look.size;
      for (const s of plan.spots) {
        const r = plan.kind === 'burst' ? .42 + (1 - plan.heat) * .14 : (plan.kind === 'drop' ? .36 : .5) + (1 - plan.heat) * .45;
        R.put(s.x, .035, -s.d, r + beat * .05, 1, r + beat * .05, hot); D.put(s.x, .03, -s.d, r, 1, r, hot);
        if (plan.kind !== 'lob') continue; // five arcs at once say nothing
        const n = 11;
        for (let i = 0; i < n; i++) { const u = (i + (time * 1.6) % 1) / n, x = lerp(rump.x, s.x, u), z = lerp(back, -s.d, u), y = lerp(top, .1, u) + Math.sin(u * PI) * 1.75; if (u < .2 + plan.heat * 1.2) A.put(x, y, z, .05 - u * .012, .05 - u * .012, .05 - u * .012, hot); }
      }
    }
    for (const s of run.shots) {
      if (s.lump || s.kind === 'drop') continue;
      const t = (s.vy + Math.sqrt(Math.max(0, s.vy * s.vy + 19.6 * (s.y - .1)))) / 9.8, x = s.x + s.vx * t, z = -(s.d + (s.vd - (s.kind === 'drop' ? 0 : s.pace)) * t), r = .3 + Math.min(1, t) * (s.kind === 'burst' ? .26 : .5);
      R.put(x, .035, z, r, 1, r, 0xff3b30); D.put(x, .03, z, r, 1, r, 0xff3b30);
    }
    for (const o of run.owners) if (!o.on && o.kind !== 'ai' && run.phase === 'go') { const r = .42 + Math.sin(time * 9) * .08; R.put(o.endX, .04, -o.endD, r, 1, r, 0xffffff); D.put(o.endX, .035, -o.endD, r, 1, r, 0x59d4ff); }
    R.end(); D.end(); A.end();
  }

  camera(run, dt) {
    const { camera, sun } = this.stage, c = run.cam, g = run.dog, aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
    this.kick = lerp(this.kick, g.mode === 'zoomies' && run.phase === 'go' && !calm ? 1 : 0, ease(4, dt));
    const wide = clamp((aspect - .75) / .9, 0, 1); // a desktop window is wider than a phone
    const fov = lerp(59, 42, wide) + this.kick * 6, h = lerp(4.6, 4.2, wide), back = lerp(8.2, 9.2, wide);
    const pitch = Math.atan2(h, back - TUNE.lineBack) - fov * PI / 360, z = -c.d + back, me = run.owners[0];
    // whatever the dog does, you stay in the picture
    const depth = (back - (me.d - c.d) * -1) * Math.cos(pitch) + (h - .6) * Math.sin(pitch), half = Math.max(.5, depth * Math.tan(fov * PI / 360) * aspect - .7);
    this.camX = lerp(this.camX, clamp(c.x, me.x - half, me.x + half), ease(9, dt)); const x = this.camX;
    const P = _p.set(x, h, z), L = _l.set(x, h - Math.tan(pitch) * 14, z - 14);
    let f = fov;
    if (run.phase === 'fail' || run.phase === 'clear') { // go and have a look
      const clear = run.phase === 'clear', k = clamp(this.act / (clear ? .9 : 1.5), 0, 1), s = k * k * (3 - 2 * k), j = clamp((this.act - .3) / 1.9, 0, 1), turn = clear ? j * j * (3 - 2 * j) * 2.98 : .12; // at the park: round to the front
      const cx = g.x, cd = clear ? g.d - .5 : g.d, dist = clear ? 5.1 : 5.2, up = clear ? 1.45 : 3;
      P.lerp(_a.set(cx + Math.sin(turn) * dist, up + (clear ? Math.sin(turn) * 1.2 : 0), -cd + Math.cos(turn) * dist), s); L.lerp(_a.set(cx, clear ? 1.02 : .35, -cd), s); f = lerp(f, 50, s);
    }
    if (this.front > 0) { // the title: face to face with the dog
      const k = this.front, s = this.dog.look.size, a = Math.sin(this.time * .35) * .16 + .34;
      P.lerp(_a.set(g.x + Math.sin(a) * 2.9 * s, .84 * s, -g.d - Math.cos(a) * 2.9 * s), k * k * (3 - 2 * k)); L.lerp(_a.set(g.x - .42, .56 * s, -g.d + 1), k * k * (3 - 2 * k)); f = lerp(f, 47, k);
    }
    camera.position.copy(P); camera.lookAt(L);
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight, off = Math.round(this.front * this.covered * H / 2);
    if (off) camera.setViewOffset(W, H, 0, off, W, H); else if (camera.view?.enabled) camera.clearViewOffset();
    if (Math.abs(camera.fov - f) > .02) { camera.fov = f; camera.updateProjectionMatrix(); }
    const at = this.theme.sunAt, sx = c.x * .4, sz = -c.d - 1.5;
    sun.target.position.set(sx, 0, sz); sun.position.set(sx + at[0] * 1.7, at[1] * 1.7, sz + at[2] * 1.7);
    this.far.position.z = -c.d - 84;
  }
  /** Keeps the frame rate on slow phones: first fewer pixels, then no shadows. */
  govern(dt) {
    this.slow = lerp(this.slow, dt > .037 ? 1 : 0, .02); // a phone that saves power draws 30 a second on purpose
    if (this.slow < .75 || this.level > 2 || this.time < 3) return;
    this.level++; this.slow = 0;
    if (this.level < 3) this.stage.renderer.setPixelRatio([2, 1.4, 1][this.level] * Math.min(1, (window.devicePixelRatio || 1) / [2, 1.4, 1][this.level])); else this.stage.sun.castShadow = false;
  }

  /** What an event of the simulation looks like. */
  react(e, run) {
    const B = this.bits, z = -(e.d ?? 0), brown = [0x8a5a30, 0x6e4422, 0xa9713f];
    const shake = (m) => { if (!calm) this.stage.shake(m); };
    if (e.type === 'hit') { B.burst(e.x, e.y, z, 18, 2.6, .07, .6, brown, { g: 9, up: 2.4 }); shake(.14); } else if (e.type === 'splat' || e.type === 'step') B.burst(e.x, .1, z, 13, 2, .055, .5, brown, { g: 9, up: 2 });
    else if (e.type === 'guard') { B.burst(e.x, e.y, z, 14, 2.6, .055, .5, brown, { g: 9, up: 2.6 }); this.people.list[e.o].pop = 1; shake(.04); } else if (e.type === 'umbrellaBreak') { this.people.list[e.o].flip = 1; shake(.08); }
    else if (e.type === 'catch' || e.type === 'scoop') { B.burst(e.x, e.y ?? .5, z, 12, 2.2, .05, .5, [0xfff3a0, 0xffffff, 0x7be3ff], { up: 2 }); this.people.list[e.o].pop = 1; } else if (e.type === 'wipe') B.burst(e.x, .12, z, 10, 1.5, .05, .5, [0xffffff, 0xbdf0ff], { up: 1.2 });
    else if (e.type === 'dump') B.burst(e.x, 1.2, z, 14, 1.4, .06, .7, [0x7be3a4, 0xffffff, 0xfff3a0], { up: 2.6, g: 3 });
    else if (e.type === 'splash') B.burst(e.x, .06, z, 7, 1.5, .05, .45, [0xbfe9ff, 0xffffff, 0x8fd0f0], { g: 9, up: 2.2 });
    else if (e.type === 'bonk') { B.burst(e.x, .9, z + .2, 9, 2, .07, .4, [0xffe14d, 0xffffff], { up: 1.6 }); shake(.1); } else if (e.type === 'clatter') { B.burst(e.x, .4, z, e.light ? 4 : 9, 1.8, .06, .5, e.light ? [0xffffff] : [0xffffff, 0xf0e3b0, 0x9fd3ec], { g: 7, up: 2 }); if (!e.light) shake(.05); }
    else if (e.type === 'rally') { run.owners.forEach((o) => B.burst(o.x, .1, -o.d, 14, 2.4, .1, .6, [0xf3e6cf, 0xffffff], { grow: 1.6, drag: 3, up: 1 })); shake(.09); } else if (e.type === 'burst') { B.burst(e.x, .7, z + .4, 16, 2.6, .07, .6, brown, { g: 8, up: 2.5 }); shake(.12); }
    else if (e.type === 'dogFell') { B.burst(run.dog.x, .1, -run.dog.d, 18, 2, .11, .8, [0xf3e6cf, 0xffffff], { grow: 1.8, drag: 2, up: 1.4 }); shake(.16); } else if (e.type === 'ownerFell') { const o = run.owners[e.o]; B.burst(o.x, .1, -o.d, 14, 1.8, .1, .7, [0xf3e6cf, 0xffffff], { grow: 1.7, drag: 2 }); shake(.08); } else if (e.type === 'popOut') { const o = run.owners[e.o]; B.burst(o.x, .2, -o.d, 12, 1.8, .08, .6, [0xf3e6cf, 0xffffff], { grow: 1.6, up: 2 }); }
    else if (e.type === 'bite' || (e.type === 'cross' && e.why === 'treat')) { const g = run.dog; B.burst(g.x, .9, -g.d - .3, 9, 1, .06, .8, [0xff8fb2, 0xffc2d4, 0xffffff], { up: 1.9 }); } else if (e.type === 'pickup') B.burst(e.x, .6, z, 9, 1.4, .05, .5, [0xffffff, 0xffe14d], { up: 1.8 });
    else if (e.type === 'goal') { if (this.street.park) this.street.park.userData.ribbon.visible = false; this.confetti(run.dog.d); }
    else if (e.type === 'call' && this.people.list[e.o]) this.people.list[e.o].lookBack = .8;
  }
  /** Paper over the place where everybody will stand in a moment. */
  confetti(d) { const r = Math.random; this.bits.list = []; for (let i = 0; i < 100; i++) this.bits.add((r() - .5) * 6.4, 3 + r() * 4.2, -d - 1.6 - r() * 5, (r() - .5) * 1.4, r() * .7, (r() - .5) * 1.4, .045 + r() * .035, 3.2 + r() * 2.2, [0xff5e7a, 0xffd23e, 0x59d4ff, 0x7be36a, 0xffffff][i % 5], { g: .9, drag: .6 }); }

  /** A snapshot from the front: the dog, and behind it whoever is having a hard time (owner i). Returns a canvas. */
  photo(run, i = 0, W = 540, H = 432) {
    const r = this.stage.renderer, g = run.dog, o = run.owners[i], s = this.dog.look.size, together = run.phase === 'clear';
    if (this.film?.width !== W) { this.film?.dispose(); this.film = r.capabilities.isWebGL2 ? new T.WebGLMultisampleRenderTarget(W, H) : new T.WebGLRenderTarget(W, H); this.film.texture.encoding = T.sRGBEncoding; }
    const lens = this.lens ??= new T.PerspectiveCamera(40, 1, .1, 110), aspect = W / H, side = g.x > 0 ? -1 : 1;
    if (together) _p.set(g.x + .5, 1.2, -g.d - 4.2 - s); else _p.set(g.x + side * 2.9, .95 + .25 * s, -g.d - 2.7 * s);
    const a = _a.set(g.x, (together ? .85 : .55) * s, -g.d).sub(_p).normalize(), b = _l.set(together ? g.x : o.x, .65 + o.y, -o.d).sub(_p).normalize();
    const wide = clamp(a.angleTo(b) * 180 / PI + 15 * s, together ? 40 : 26, 66) * PI / 360;
    lens.aspect = aspect; lens.fov = Math.atan(Math.tan(wide) / Math.min(aspect, 1.25)) * 360 / PI; lens.updateProjectionMatrix();
    lens.position.copy(_p); a.add(b).multiplyScalar(.5).y += Math.tan(wide) * .22; lens.lookAt(a.add(_p)); // a little sky: that is where things fly
    const aids = [this.rings, this.discs, this.dots]; aids.forEach((w) => { w.mesh.visible = false; });
    this.street.update(run.cam.d, 74); r.setRenderTarget(this.film); r.clear(); r.render(this.scene, lens);
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(this.film, 0, 0, W, H, px); r.setRenderTarget(null); aids.forEach((w) => { w.mesh.visible = true; });
    const c = document.createElement('canvas'), q = c.getContext('2d'); c.width = W; c.height = H; const im = q.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4);
    q.putImageData(im, 0, 0); return c;
  }

  /** Screen position (CSS pixels inside the canvas) of a point in the world. */
  project(v, out = {}) { _a.copy(v).project(this.stage.camera); out.x = (_a.x + 1) / 2 * this.canvas.clientWidth; out.y = (1 - _a.y) / 2 * this.canvas.clientHeight; out.behind = _a.z > 1; return out; }
  headOf(i) { return this.people.above(i, this.v); }
  dogHead() { return this.v.set(this.dog.root.position.x, this.dog.root.position.y + 1.02 * this.dog.look.size, this.dog.root.position.z - .2); }
}
const UP = new T.Vector3(0, 1, 0), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _l = new T.Vector3(), _a = new T.Vector3();

function splatShape() { // one flat blot; the instance colour does the rest
  const parts = [[0, 0, .72], [.55, .2, .36], [-.5, .32, .34], [-.2, -.58, .38], [.42, -.45, .3], [.86, -.12, .13], [-.84, -.16, .14], [.12, .82, .15]];
  const p = []; for (const [x, z, r] of parts) { const n = r > .5 ? 18 : 10; for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 1) / n * PI * 2; p.push(x, 0, z, x + Math.cos(b) * r, 0, z + Math.sin(b) * r, x + Math.cos(a) * r, 0, z + Math.sin(a) * r); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); return g;
}
function skyTexture(th) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), k = g.createLinearGradient(0, 0, 0, 256);
  k.addColorStop(0, th.sky[0]); k.addColorStop(.17, th.sky[1]); k.addColorStop(1, th.sky[1]); g.fillStyle = k; g.fillRect(0, 0, 4, 256);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
}
function skyline() { // hills and a few towers, always at the same distance
  const b = new Bake(); let s = 5; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 13; i++) b.ball(1, -60 + i * 10, 0, r() * 4, 0xffffff, { seg: 14, sx: 9 + r() * 5, sy: 4.5 + r() * 4.5, sz: 2 });
  for (let i = 0; i < 9; i++) b.box(2.4 + r() * 2.5, 6 + r() * 6, 2, -48 + i * 12 + r() * 4, 0, 5, 0xffffff);
  const m = new T.Mesh(b.geometry(), new T.MeshBasicMaterial({ color: 0xffffff, fog: false })); m.frustumCulled = false; return m;
}
