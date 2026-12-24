// The dog: the player looks at its back for the whole walk, so the rump and the tail carry the acting.
// Local axes: -z is forward, +z points at the camera.
import { Bake, lambert } from './mesh.js';

const T = window.THREE;

/** Looks only. How each breed behaves is in rules.js. */
export const LOOKS = {
  shiba: { size: 1.27, wide: 1, main: 0xd9833a, sub: 0xfff4e2, ear: 'up', tail: 'curl', leg: 1, snout: 1, collar: 0xe23b4e },
  golden: { size: 1.45, wide: .95, main: 0xe2ab5a, sub: 0xf6dca6, ear: 'flop', tail: 'plume', leg: 1.05, snout: 1.25, collar: 0x2f7de0 },
  pit: { size: 1.32, wide: 1.2, main: 0x7f8794, sub: 0xf4f1ec, ear: 'fold', tail: 'whip', leg: .95, snout: .95, collar: 0x2b2b33 },
  bernard: { size: 1.72, wide: 1.18, main: 0xb5602c, sub: 0xfffaf2, ear: 'flop', tail: 'plume', leg: .92, snout: 1.05, collar: 0x8a4b1f, saddle: true },
  samoyed: { size: 1.42, wide: 1.28, main: 0xffffff, sub: 0xffffff, ear: 'up', tail: 'curl', leg: .9, snout: .95, collar: 0x59b6e8, fluff: true },
};

const lerp = (a, b, k) => a + (b - a) * k;
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

export class DogView {
  constructor(parent, breed) {
    const L = this.look = LOOKS[breed] ?? LOOKS.shiba;
    this.root = new T.Group(); this.root.scale.setScalar(L.size); parent.add(this.root);
    this.body = new T.Group(); this.root.add(this.body);
    const w = L.wide, dark = 0x2a2226;
    const coat = (n) => (n.y < -.3 ? L.sub : L.saddle && Math.abs(n.x) < .55 && n.y > .2 && n.z > -.5 ? L.sub : L.main);

    // trunk, chest and the round rump that faces the camera
    const b = new Bake();
    b.ball(1, 0, .5, .02, coat, { seg: 20, sx: .2 * w, sy: .205, sz: .37 });
    b.ball(1, 0, .52, -.27, (n) => (n.y < .05 && n.z < .2 ? L.sub : L.main), { seg: 18, sx: .19 * w, sy: .215, sz: .2 });
    const rump = (n) => (n.z > .12 && n.y < .42 ? L.sub : L.main);
    for (const s of [-1, 1]) b.ball(1, .083 * s * w, .49, .29, rump, { seg: 18, sx: .135 * w, sy: .165, sz: .145 });
    if (L.fluff) { b.ball(1, 0, .6, -.2, L.main, { seg: 14, sx: .25, sy: .2, sz: .24 }); b.ball(1, 0, .55, .12, L.main, { seg: 14, sx: .26, sy: .2, sz: .28 }); }
    this.body.add(this.trunk = b.mesh());

    // tail: its own part so that it can wag
    this.tail = new T.Group(); this.tail.position.set(0, .63, .33); this.body.add(this.tail);
    const t = new Bake();
    if (L.tail === 'curl') {
      const k = L.fluff ? 1.35 : 1;
      t.ring(.092 * k, 0, .1, .02, L.main, { arc: Math.PI * 1.55, seg: 16, tube: .52, ry: Math.PI / 2, rx: 0 });
      t.ball(.052 * k, 0, .1, .07, L.sub, { seg: 10 });
    } else if (L.tail === 'plume') {
      for (let i = 0; i < 6; i++) t.ball(.05 + Math.sin(i / 5 * Math.PI) * .035, 0, .03 + i * .062, .03 + i * .045, i > 3 ? L.sub : L.main, { seg: 8 });
    } else for (let i = 0; i < 6; i++) t.ball(.036 - i * .004, 0, .02 + i * .045, .03 + i * .05, L.main, { seg: 7 });
    this.tail.add(t.mesh());

    // legs hang from the hip so that they can swing
    this.legs = [[-1, -.25], [1, -.25], [-1, .27], [1, .27]].map(([s, z]) => {
      const g = new T.Group(); g.position.set(.115 * s * w, .42, z); this.body.add(g);
      const k = new Bake(), len = .38 * L.leg;
      k.cyl(.052 * w, len, 0, -len, 0, (n, p) => (p.y < -.05 ? L.sub : L.main), { seg: 9, top: 1.3 });
      k.ball(.062 * w, 0, -len + .03, -.02, L.sub, { seg: 9, sy: .7, sz: 1.25 });
      g.add(k.mesh()); g.userData = { front: z < 0, side: s };
      return g;
    });

    // head
    this.neck = new T.Group(); this.neck.position.set(0, .64, -.36); this.body.add(this.neck);
    const c = new Bake();
    c.cyl(.12 * w, .2, 0, -.05, .06, L.main, { seg: 12, top: .9, rx: .6 });
    c.ring(.128 * w, 0, .0, .03, L.collar, { seg: 18, tube: .17, rx: Math.PI / 2 - .55 });
    c.ball(.028, 0, -.1, -.06, 0xffd34d, { seg: 8 });
    this.neck.add(c.mesh());
    this.head = new T.Group(); this.head.position.set(0, .17, -.1); this.neck.add(this.head);
    const h = new Bake(), sn = L.snout;
    h.ball(1, 0, 0, 0, (n) => (n.y < -.25 ? L.sub : L.saddle && Math.abs(n.x) < .22 ? L.sub : L.main), { seg: 18, sx: .17 * (w * .5 + .5), sy: .155, sz: .16 });
    h.ball(1, 0, -.045, -.15, L.sub, { seg: 12, sx: .07, sy: .058, sz: .09 * sn });
    h.ball(.026, 0, -.012, -.16 - .082 * sn, dark, { seg: 8, sx: 1.25 });
    for (const s of [-1, 1]) {
      h.ball(.021, .073 * s, .035, -.143, dark, { seg: 8, sy: 1.25 });
      h.ball(.007, .069 * s, .045, -.162, 0xffffff, { seg: 6 });
      if (L.sub !== L.main) h.ball(.021, .058 * s, .092, -.122, L.sub, { seg: 7, sy: .7 });
      if (L.ear === 'up') {
        h.cyl(.062, .13, .1 * s, .1, .015, L.main, { seg: 7, top: .05, rz: 0 });
        h.cyl(.036, .085, .1 * s, .112, -.022, 0xe9a79c, { seg: 6, top: .05 });
      } else if (L.ear === 'flop') h.ball(1, .155 * s, -.02, .02, L.saddle ? 0x6d3416 : L.main, { seg: 10, sx: .035, sy: .115, sz: .07, rz: .22 * s });
      else h.cyl(.05, .07, .11 * s, .1, .01, L.main, { seg: 6, top: .3 });
    }
    this.head.add(h.mesh());
    // the cheeks swell when the collar rides up: the face of a dog that will not go
    this.cheeks = [-1, 1].map((s) => {
      const m = new Bake().ball(1, 0, 0, 0, (n) => (n.y > .55 ? L.main : L.sub), { seg: 14 }).mesh();
      m.position.set(.088 * s, -.055, -.055); m.scale.set(.075, .07, .08); m.userData.side = s;
      this.head.add(m); return m;
    });
    this.tongue = new T.Mesh(new T.SphereGeometry(1, 8, 6), lambert(0xff7f93));
    this.tongue.scale.set(.026, .012, .055); this.tongue.position.set(.012, -.098, -.19); this.head.add(this.tongue);

    this.phase = 0; this.turn = 0; this.sit = 0; this.squash = 0; this.wag = 0; this.look2 = 0; this.pitch = 0;
    this.collar = new T.Vector3();
  }

  /** s: the dog of the simulation (x, d, y, yaw, speed, mode, heat, pull ...). */
  update(s, dt, time) {
    const running = s.mode === 'sprint' || s.mode === 'zoomies', balk = s.mode === 'balk';
    this.turn = lerp(this.turn, balk ? 1 : 0, ease(balk ? 9 : 12, dt));
    this.sit = lerp(this.sit, balk || s.mode === 'sit' ? 1 : 0, ease(10, dt));
    this.squash = lerp(this.squash, balk ? .55 + .45 * Math.min(1, s.pull) : 0, ease(9, dt));
    this.root.position.set(s.x, s.y, -s.d);
    this.root.rotation.set(0, -s.yaw + this.turn * Math.PI * (s.side ?? 1), 0);

    // gait: a trot moves diagonal pairs, a run throws both front legs forward together
    this.phase += dt * Math.min(26, 5.5 + s.speed * 3.1) * (s.speed > .25 ? 1 : 0);
    const p = this.phase, amp = Math.min(1.05, .12 + s.speed * .17) * (1 - this.sit) * (s.speed > .25 ? 1 : 0);
    this.legs.forEach((g) => {
      const { front, side } = g.userData;
      const a = running ? (front ? 0 : Math.PI * .8) + side * .25 : (front === side > 0 ? 0 : Math.PI);
      g.rotation.x = Math.sin(p + a) * amp + this.sit * (front ? -.12 : 1.25);
      g.position.y = .42 - this.sit * (front ? 0 : .17);
      if (s.mode === 'fall') g.rotation.x = Math.sin(time * 40 + a * 2) * 1.1;
    });
    const bounce = Math.abs(Math.sin(p)) * Math.min(.075, s.speed * .013) * (1 - this.sit);
    this.pitch = running ? Math.sin(p + .6) * .13 : Math.sin(p * 2) * .025;
    this.body.position.y = bounce;
    this.body.rotation.x = this.pitch * (1 - this.sit) + this.sit * .34 + (s.mode === 'fall' ? -.5 : 0);

    // the sign that something is coming: the rump shivers and squats a little
    const heat = s.heat ?? 0;
    this.trunk.rotation.z = heat ? Math.sin(time * 58) * .05 * (.4 + heat) : 0;
    this.trunk.position.x = heat ? Math.sin(time * 71) * .014 * (.4 + heat) : 0;
    this.trunk.scale.setScalar(1 + heat * .05);
    this.body.position.y -= heat * .035;

    const wagRate = s.mode === 'zoomies' ? 34 : 11 + (s.excite ?? 0) * 16;
    this.wag += dt * wagRate;
    this.tail.rotation.set(heat ? -.45 * heat : 0, Math.sin(this.wag) * (balk ? .08 : .3 + (s.excite ?? 0) * .4), Math.sin(this.wag) * .22);

    // head: looks where it wants to go; when it digs its heels in, the collar squeezes the face
    this.look2 = lerp(this.look2, balk ? 0 : s.gaze ?? 0, ease(7, dt));
    this.neck.rotation.set(-this.sit * .5 + (running ? .2 : 0), -this.look2 * .5, 0);
    this.head.rotation.set((running ? -.12 : .05 + Math.sin(p) * .04) + this.sit * .28, -this.look2 * .5, balk ? Math.sin(time * 17) * .05 : 0);
    this.head.scale.set(1 + this.squash * .16, 1 - this.squash * .13, 1);
    this.cheeks.forEach((m) => {
      const q = this.squash;
      m.scale.set(.075 + q * .06, .07 + q * .05, .08 + q * .035);
      m.position.set((.088 + q * .035) * m.userData.side, -.055 + q * .012, -.055 - q * .02);
    });
    const pant = balk ? 0 : .5 + .5 * Math.sin(time * (running ? 22 : 13));
    this.tongue.visible = !balk; this.tongue.scale.y = .012 + pant * .004; this.tongue.rotation.x = .35 + pant * .3;

    this.root.updateMatrixWorld(true);
    this.collar.set(0, .02, .02).applyMatrix4(this.neck.matrixWorld);
  }
  dispose() { this.root.parent?.remove(this.root); this.root.traverse((o) => o.geometry?.dispose()); }
}
