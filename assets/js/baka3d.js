// Shared three.js helpers for the "baka" games: renderer/scene setup with soft shadows and an
// environment map, procedural canvas textures, and a small Verlet ragdoll for floppy humans.
// Requires the global THREE (r128) to be loaded before this module.
const T = window.THREE;

// ---------- stage ----------
/**
 * @param {HTMLCanvasElement} canvas
 * @param {{bg?:number, fog?:[number,number]|null, fov?:number, shadowSize?:number}} opts
 */
export function createStage(canvas, { bg = 0xd9dde3, fog = [18, 60], fov = 50, shadowSize = 8 } = {}) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;

  const scene = new T.Scene();
  scene.background = new T.Color(bg);
  if (fog) scene.fog = new T.Fog(bg, fog[0], fog[1]);
  scene.environment = makeEnvironment(renderer);

  const camera = new T.PerspectiveCamera(fov, 1, 0.05, 300);
  const hemi = new T.HemisphereLight(0xffffff, 0x7d6f60, 0.45);
  const sun = new T.DirectionalLight(0xfff0dc, 1.25);
  sun.position.set(4, 10, 6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -shadowSize; sc.right = shadowSize; sc.top = shadowSize; sc.bottom = -shadowSize;
  sc.near = 0.5; sc.far = 40;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(hemi, sun, sun.target);

  let shake = 0;
  const shakeOff = new T.Vector3();
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setSize(w, h, false);
      camera.aspect = w / Math.max(1, h);
      camera.updateProjectionMatrix();
    }
  }
  return {
    renderer, scene, camera, sun, hemi,
    /** Camera shake in meters; decays by itself. */
    shake(amount) { shake = Math.max(shake, amount); },
    render(dt = 1 / 60) {
      resize();
      if (shake > 0.001) {
        shakeOff.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
        camera.position.add(shakeOff);
        renderer.render(scene, camera);
        camera.position.sub(shakeOff);
        shake *= Math.exp(-dt * 8);
      } else {
        renderer.render(scene, camera);
      }
    },
  };
}

/** Soft studio-like environment so MeshStandardMaterial gets believable reflections. */
function makeEnvironment(renderer) {
  const env = new T.Scene();
  const geo = new T.SphereGeometry(10, 32, 16);
  const colors = [];
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i) / 10;
    const c = new T.Color().lerpColors(new T.Color(0x6b6258), new T.Color(0xf4f1ea), (y + 1) / 2);
    colors.push(c.r, c.g, c.b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  env.add(new T.Mesh(geo, new T.MeshBasicMaterial({ vertexColors: true, side: T.BackSide })));
  const panel = new T.Mesh(new T.PlaneGeometry(6, 3), new T.MeshBasicMaterial({ color: 0xffffff }));
  panel.position.set(0, 7, 0); panel.rotation.x = Math.PI / 2;
  env.add(panel);
  const side = panel.clone(); side.position.set(8, 2, 3); side.rotation.set(0, -Math.PI / 2, 0); side.scale.set(0.6, 0.6, 1);
  env.add(side);
  const pmrem = new T.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(env, 0.04).texture;
  pmrem.dispose();
  return tex;
}

// ---------- textures & materials ----------
/**
 * Canvas texture. draw(ctx, w, h) paints it.
 * @param {{repeat?:[number,number], srgb?:boolean}} opts
 */
export function canvasTex(w, h, draw, { repeat = [1, 1], srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (srgb) t.encoding = T.sRGBEncoding;
  return t;
}

/** Sprinkle value noise over the whole canvas (for grime / grain). */
export function grain(ctx, w, h, amount = 18, alpha = 0.08) {
  const img = ctx.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * amount;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? '#000' : '#fff';
    ctx.beginPath();
    ctx.arc(Math.random() * w, Math.random() * h, Math.random() * w * 0.08, 0, 7);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function woodTex(repeat = [4, 4], base = '#a77a4f') {
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    const boards = 6;
    for (let b = 0; b < boards; b++) {
      const x = (b * w) / boards;
      g.fillStyle = `hsl(28, 40%, ${30 + Math.random() * 14}%)`;
      g.globalAlpha = 0.35; g.fillRect(x, 0, w / boards, h); g.globalAlpha = 1;
      for (let i = 0; i < 26; i++) {
        g.strokeStyle = `rgba(60,35,15,${0.08 + Math.random() * 0.12})`;
        g.lineWidth = 1 + Math.random() * 2;
        g.beginPath();
        const xx = x + Math.random() * (w / boards);
        g.moveTo(xx, 0);
        g.bezierCurveTo(xx + 6, h * 0.3, xx - 6, h * 0.6, xx + 3, h);
        g.stroke();
      }
      g.fillStyle = 'rgba(30,18,8,.55)'; g.fillRect(x, 0, 2, h);
      const seam = Math.random() * h;
      g.fillRect(x, seam, w / boards, 2);
    }
    grain(g, w, h, 14, 0.05);
  }, { repeat });
}

export function concreteTex(repeat = [3, 3], base = '#9b9890') {
  return canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    grain(g, w, h, 30, 0.035);
  }, { repeat });
}

/** Standard PBR-ish material. */
export function mat(color, roughness = 0.7, metalness = 0, extra = {}) {
  return new T.MeshStandardMaterial({ color, roughness, metalness, ...extra });
}

/** Box helper that casts/receives shadows. */
export function box(w, h, d, material, x = 0, y = 0, z = 0, parent) {
  const m = new T.Mesh(new T.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}

/** Big text label on a plane (signs, documents, speech). */
export function textPlane(lines, { w = 1, h = 0.5, px = 512, bg = '#ffffff', fg = '#222', font = 'bold 64px sans-serif' } = {}) {
  const tex = canvasTex(px, Math.round((px * h) / w), (g, cw, ch) => {
    g.fillStyle = bg; g.fillRect(0, 0, cw, ch);
    g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    const arr = Array.isArray(lines) ? lines : [lines];
    arr.forEach((s, i) => g.fillText(s, cw / 2, (ch * (i + 0.5)) / arr.length));
  });
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  m.receiveShadow = true;
  return m;
}

// ---------- Verlet ragdoll ----------
// Joint rest positions for a ~1.7m person standing at the origin, facing +Z (their left is +X).
const REST = {
  head: [0, 1.6, 0], neck: [0, 1.44, 0], chest: [0, 1.22, 0], pelvis: [0, 0.96, 0],
  lSh: [0.19, 1.4, 0], lEl: [0.22, 1.12, 0], lHa: [0.23, 0.86, 0.02],
  rSh: [-0.19, 1.4, 0], rEl: [-0.22, 1.12, 0], rHa: [-0.23, 0.86, 0.02],
  lHip: [0.1, 0.92, 0], lKn: [0.1, 0.5, 0.01], lFt: [0.1, 0.07, 0],
  rHip: [-0.1, 0.92, 0], rKn: [-0.1, 0.5, 0.01], rFt: [-0.1, 0.07, 0],
};
// [a, b, stiffness]; stiffness 1 = bone, lower = soft tissue / posture helpers.
const STICKS = [
  ['head', 'neck', 1], ['neck', 'chest', 1], ['chest', 'pelvis', 1],
  ['neck', 'lSh', 1], ['neck', 'rSh', 1], ['lSh', 'rSh', 1], ['lSh', 'chest', 1], ['rSh', 'chest', 1],
  ['lSh', 'lEl', 1], ['lEl', 'lHa', 1], ['rSh', 'rEl', 1], ['rEl', 'rHa', 1],
  ['pelvis', 'lHip', 1], ['pelvis', 'rHip', 1], ['lHip', 'rHip', 1],
  ['lHip', 'lKn', 1], ['lKn', 'lFt', 1], ['rHip', 'rKn', 1], ['rKn', 'rFt', 1],
  ['lSh', 'lHip', 0.9], ['rSh', 'rHip', 0.9], ['lSh', 'rHip', 0.9], ['rSh', 'lHip', 0.9],
  ['chest', 'lHip', 0.9], ['chest', 'rHip', 0.9],
  ['head', 'chest', 0.6], ['head', 'lSh', 0.4], ['head', 'rSh', 0.4],
];
// Limb segments drawn as tapered cylinders: [a, b, radiusA, radiusB, part]
const LIMBS = [
  ['lSh', 'lEl', 0.055, 0.045, 'shirt'], ['lEl', 'lHa', 0.045, 0.035, 'skin'],
  ['rSh', 'rEl', 0.055, 0.045, 'shirt'], ['rEl', 'rHa', 0.045, 0.035, 'skin'],
  ['lHip', 'lKn', 0.075, 0.058, 'pants'], ['lKn', 'lFt', 0.058, 0.045, 'pants'],
  ['rHip', 'rKn', 0.075, 0.058, 'pants'], ['rKn', 'rFt', 0.058, 0.045, 'pants'],
  ['neck', 'head', 0.045, 0.045, 'skin'],
];

const _v = new T.Vector3(), _a = new T.Vector3(), _b = new T.Vector3(), _up = new T.Vector3(0, 1, 0);
const _m = new T.Matrix4(), _x = new T.Vector3(), _y = new T.Vector3(), _z = new T.Vector3();

export class Ragdoll {
  /**
   * @param {THREE.Object3D} parent
   * @param {{x?:number, z?:number, rotY?:number, scale?:number, skin?:number, shirt?:number, pants?:number,
   *          hair?:number, shoes?:number, tie?:number|null, gravity?:number, damping?:number}} o
   */
  constructor(parent, o = {}) {
    const s = o.scale ?? 1;
    this.gravity = o.gravity ?? 9.8;
    this.damping = o.damping ?? 0.985;
    this.floor = 0;
    this.collide = null; // optional (pos:Vector3, radius) => void for scene colliders
    this.names = Object.keys(REST);
    this.idx = Object.fromEntries(this.names.map((n, i) => [n, i]));
    const rot = new T.Matrix4().makeRotationY(o.rotY ?? 0);
    this.pos = this.names.map((n) => new T.Vector3(...REST[n]).multiplyScalar(s).applyMatrix4(rot).add(new T.Vector3(o.x ?? 0, 0, o.z ?? 0)));
    this.prev = this.pos.map((p) => p.clone());
    this.force = this.pos.map(() => new T.Vector3());
    this.inv = this.names.map((n) => (n === 'head' ? 0.8 : n === 'pelvis' || n === 'chest' ? 0.5 : 1));
    this.pins = new Map(); // index -> Vector3 target (kinematic)
    this.sticks = STICKS.map(([a, b, k]) => {
      const i = this.idx[a], j = this.idx[b];
      return { i, j, k, len: this.pos[i].distanceTo(this.pos[j]) };
    });

    const m = {
      skin: mat(o.skin ?? 0xf1c9a5, 0.55),
      shirt: mat(o.shirt ?? 0xf3f3f0, 0.8),
      pants: mat(o.pants ?? 0x2d3340, 0.75),
      hair: mat(o.hair ?? 0x1d1a17, 0.6),
      shoes: mat(o.shoes ?? 0x1b1b1b, 0.35),
      eye: mat(0x111111, 0.3),
    };
    this.materials = m;
    this.group = new T.Group();
    parent.add(this.group);
    const cyl = (ra, rb, part) => {
      const g = new T.CylinderGeometry(rb, ra, 1, 12, 1);
      g.translate(0, 0.5, 0);
      const mesh = new T.Mesh(g, m[part]);
      mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.limbs = LIMBS.map(([a, b, ra, rb, part]) => ({ i: this.idx[a], j: this.idx[b], mesh: cyl(ra * s, rb * s, part) }));
    const ball = (r, part) => {
      const mesh = new T.Mesh(new T.SphereGeometry(r, 14, 10), m[part]);
      mesh.castShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    this.joints = [
      ['lEl', 0.046, 'shirt'], ['rEl', 0.046, 'shirt'], ['lHa', 0.045, 'skin'], ['rHa', 0.045, 'skin'],
      ['lKn', 0.06, 'pants'], ['rKn', 0.06, 'pants'], ['lSh', 0.06, 'shirt'], ['rSh', 0.06, 'shirt'],
    ].map(([n, r, part]) => ({ i: this.idx[n], mesh: ball(r * s, part) }));

    // Torso: a rounded body + hips, oriented by the shoulder/hip frame.
    this.torso = new T.Group();
    const body = new T.Mesh(new T.SphereGeometry(1, 20, 14), m.shirt);
    body.scale.set(0.17 * s, 0.26 * s, 0.11 * s); body.position.y = 0.11 * s; body.castShadow = true;
    const hips = new T.Mesh(new T.SphereGeometry(1, 16, 12), m.pants);
    hips.scale.set(0.16 * s, 0.11 * s, 0.11 * s); hips.position.y = -0.14 * s; hips.castShadow = true;
    this.torso.add(body, hips);
    if (o.tie != null) {
      const tie = new T.Mesh(new T.BoxGeometry(0.04 * s, 0.26 * s, 0.01 * s), mat(o.tie, 0.5));
      tie.position.set(0, 0.15 * s, 0.108 * s); tie.castShadow = true;
      this.torso.add(tie);
    }
    this.group.add(this.torso);

    // Head with hair, eyes and nose so facing is readable.
    this.head = new T.Group();
    const skull = new T.Mesh(new T.SphereGeometry(0.105 * s, 20, 16), m.skin);
    skull.scale.set(1, 1.12, 1.02); skull.castShadow = true;
    const hair = new T.Mesh(new T.SphereGeometry(0.112 * s, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), m.hair);
    hair.position.set(0, 0.012 * s, -0.012 * s); hair.rotation.x = -0.25; hair.castShadow = true;
    const eyeL = new T.Mesh(new T.SphereGeometry(0.012 * s, 8, 6), m.eye); eyeL.position.set(0.035 * s, 0.015 * s, 0.098 * s);
    const eyeR = eyeL.clone(); eyeR.position.x *= -1;
    const nose = new T.Mesh(new T.SphereGeometry(0.016 * s, 8, 6), m.skin); nose.position.set(0, -0.012 * s, 0.108 * s);
    this.head.add(skull, hair, eyeL, eyeR, nose);
    this.group.add(this.head);

    this.feet = ['lFt', 'rFt'].map((n) => {
      const f = new T.Mesh(new T.BoxGeometry(0.1 * s, 0.07 * s, 0.25 * s), m.shoes);
      f.castShadow = true;
      this.group.add(f);
      return { i: this.idx[n], mesh: f };
    });
    this.update();
  }

  p(name) { return this.pos[this.idx[name]]; }
  /** Velocity estimate (m/step) of a joint. */
  vel(name, out = new T.Vector3()) { const i = this.idx[name]; return out.subVectors(this.pos[i], this.prev[i]); }
  addForce(name, f) { this.force[this.idx[name]].add(f); }
  /** Push every joint (e.g. a vehicle's inertia). */
  addForceAll(f) { this.force.forEach((v, i) => v.addScaledVector(f, 1 / Math.max(0.3, this.inv[i]))); }
  /** Pin a joint to a world point (kinematic). Pass null to release. */
  pin(name, target) {
    const i = this.idx[name];
    if (target) this.pins.set(i, target); else this.pins.delete(i);
  }
  /** Teleport every joint by an offset, keeping velocities. */
  translate(d) { this.pos.forEach((p) => p.add(d)); this.prev.forEach((p) => p.add(d)); }

  /** Fixed-step Verlet integration. */
  step(dt, iterations = 10) {
    const g = this.gravity * dt * dt;
    for (let i = 0; i < this.pos.length; i++) {
      const p = this.pos[i], q = this.prev[i];
      _v.subVectors(p, q).multiplyScalar(this.damping);
      q.copy(p);
      p.add(_v);
      p.y -= g;
      p.addScaledVector(this.force[i], this.inv[i] * dt * dt);
      this.force[i].set(0, 0, 0);
    }
    for (let it = 0; it < iterations; it++) {
      for (const st of this.sticks) {
        const a = this.pos[st.i], b = this.pos[st.j];
        _v.subVectors(b, a);
        const d = _v.length() || 1e-6;
        const diff = ((d - st.len) / d) * st.k;
        const wa = this.pins.has(st.i) ? 0 : this.inv[st.i];
        const wb = this.pins.has(st.j) ? 0 : this.inv[st.j];
        const sum = wa + wb;
        if (sum === 0) continue;
        a.addScaledVector(_v, (diff * wa) / sum);
        b.addScaledVector(_v, (-diff * wb) / sum);
      }
      for (const [i, t] of this.pins) this.pos[i].copy(t);
      for (let i = 0; i < this.pos.length; i++) {
        const p = this.pos[i];
        const r = i === this.idx.head ? 0.11 : 0.05;
        if (p.y < this.floor + r) {
          p.y = this.floor + r;
          // ground friction
          const q = this.prev[i];
          q.x += (p.x - q.x) * 0.25; q.z += (p.z - q.z) * 0.25;
        }
        this.collide?.(p, r, i);
      }
    }
  }

  /** Frame of the torso: x = their left, y = up the spine, z = forward. */
  frame(outX = _x, outY = _y, outZ = _z) {
    outX.subVectors(this.p('lSh'), this.p('rSh')).add(_a.subVectors(this.p('lHip'), this.p('rHip'))).normalize();
    outY.subVectors(this.p('neck'), this.p('pelvis')).normalize();
    outZ.crossVectors(outX, outY).normalize();
    outX.crossVectors(outY, outZ).normalize();
    return [outX, outY, outZ];
  }

  update() {
    for (const l of this.limbs) {
      const a = this.pos[l.i], b = this.pos[l.j];
      _v.subVectors(b, a);
      const len = _v.length();
      l.mesh.position.copy(a);
      l.mesh.quaternion.setFromUnitVectors(_up, _v.multiplyScalar(1 / (len || 1)));
      l.mesh.scale.set(1, len, 1);
    }
    for (const j of this.joints) j.mesh.position.copy(this.pos[j.i]);
    const [x, y, z] = this.frame();
    _m.makeBasis(x, y, z);
    this.torso.quaternion.setFromRotationMatrix(_m);
    this.torso.position.addVectors(this.p('chest'), this.p('pelvis')).multiplyScalar(0.5);
    // Head: up from neck to head, forward from the torso.
    _y.subVectors(this.p('head'), this.p('neck')).normalize();
    _x.crossVectors(_y, z).normalize();
    _z.crossVectors(_x, _y).normalize();
    _m.makeBasis(_x, _y, _z);
    this.head.quaternion.setFromRotationMatrix(_m);
    this.head.position.copy(this.p('head'));
    for (const f of this.feet) {
      f.mesh.position.copy(this.pos[f.i]);
      f.mesh.position.addScaledVector(z, 0.06);
      f.mesh.position.y = Math.max(this.floor + 0.035, f.mesh.position.y - 0.02);
      f.mesh.rotation.set(0, Math.atan2(z.x, z.z), 0);
    }
  }
}

/** Fixed-timestep loop helper. tick(dt) runs at `hz`, draw(frameDt) once per frame. Time stands still while a dialog (the help) is open. */
export function loop(tick, draw, hz = 120) {
  const dt = 1 / hz;
  let acc = 0, last = performance.now();
  function frame(now) {
    const fdt = document.querySelector('dialog[open]') ? 0 : Math.min(0.05, (now - last) / 1000);
    last = now;
    acc += fdt;
    while (acc >= dt) { tick(dt); acc -= dt; }
    draw(fdt);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/** Tiny WebAudio blips so impacts feel physical without audio files. */
let actx;
export function sfx(type = 'thud', vol = 0.4) {
  try {
    actx ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    const g = actx.createGain();
    g.connect(actx.destination);
    if (type === 'thud' || type === 'bonk') {
      const o = actx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(type === 'bonk' ? 420 : 140, t);
      o.frequency.exponentialRampToValueAtTime(type === 'bonk' ? 90 : 40, t + 0.25);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      o.connect(g); o.start(t); o.stop(t + 0.3);
    } else {
      // noise burst: 'stamp', 'swish'
      const len = type === 'swish' ? 0.25 : 0.08;
      const buf = actx.createBuffer(1, Math.floor(actx.sampleRate * len), actx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = actx.createBufferSource();
      src.buffer = buf;
      const f = actx.createBiquadFilter();
      f.type = type === 'swish' ? 'bandpass' : 'lowpass';
      f.frequency.value = type === 'swish' ? 1800 : 900;
      g.gain.value = vol;
      src.connect(f); f.connect(g); src.start(t);
    }
  } catch { /* audio not available */ }
}
