// Low-poly building blocks. Shapes are baked into one geometry with vertex colours,
// so a whole block of the street costs a single draw call on a phone.
const T = window.THREE;

const linear = new Map();
/** Hex colour -> linear RGB, as the renderer expects for vertex colours. */
export function rgb(hex) {
  let c = linear.get(hex);
  if (!c) { c = new T.Color(hex).convertSRGBToLinear(); linear.set(hex, c); }
  return c;
}
export const flatMat = new T.MeshLambertMaterial({ vertexColors: true });
export const lambert = (hex, extra = {}) => new T.MeshLambertMaterial({ color: rgb(hex), ...extra });

const flat = (g) => { const n = g.index ? g.toNonIndexed() : g; return n; };
function gable() { // a roof: 1 x 1 x 1, ridge along z
  const v = [[-.5, 0, .5], [.5, 0, .5], [0, 1, .5], [-.5, 0, -.5], [.5, 0, -.5], [0, 1, -.5]];
  const f = [[0, 1, 2], [4, 3, 5], [1, 4, 5], [1, 5, 2], [3, 0, 2], [3, 2, 5], [3, 4, 1], [3, 1, 0]];
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(f.flat().flatMap((i) => v[i]), 3));
  g.computeVertexNormals();
  return g;
}
const cache = {};
const unit = {
  box: () => (cache.box ??= flat(new T.BoxGeometry(1, 1, 1))),
  gable: () => (cache.gable ??= gable()),
  cyl: (seg, k = 1) => (cache[`c${seg}_${k}`] ??= flat(new T.CylinderGeometry(k, 1, 1, seg, 1))),
  ball: (seg) => (cache[`b${seg}`] ??= flat(new T.SphereGeometry(1, seg, Math.max(5, Math.round(seg * .7))))),
  rock: (d = 0) => (cache[`r${d}`] ??= flat(new T.IcosahedronGeometry(1, d))),
  disc: (seg) => (cache[`d${seg}`] ??= flat(new T.CircleGeometry(1, seg).rotateX(-Math.PI / 2))),
  torus: (arc, seg = 14, tube = .3) => (cache[`t${arc}_${seg}_${tube}`] ??= flat(new T.TorusGeometry(1, tube, 8, seg, arc))),
};

const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _p = new T.Vector3(), _s = new T.Vector3(), _v = new T.Vector3(), _n3 = new T.Matrix3(), _c = new T.Color();

export class Bake {
  constructor() { this.p = []; this.n = []; this.c = []; this.stack = []; }
  /** Everything added inside fn is moved and turned together. */
  group(x, y, z, ry, fn) {
    this.stack.push(new T.Matrix4().makeRotationY(ry).setPosition(x, y, z));
    fn(this); this.stack.pop();
    return this;
  }
  /** color: hex, or (normal, position) => hex for two-tone shapes. */
  add(g, color, x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0) {
    _m.compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    for (let i = this.stack.length - 1; i >= 0; i--) _m.premultiply(this.stack[i]);
    _n3.getNormalMatrix(_m);
    const pos = g.attributes.position.array, nor = g.attributes.normal.array;
    const fixed = typeof color === 'function' ? null : rgb(color);
    for (let i = 0; i < pos.length; i += 3) {
      const c = fixed ?? rgb(color({ x: nor[i], y: nor[i + 1], z: nor[i + 2] }, { x: pos[i], y: pos[i + 1], z: pos[i + 2] }));
      _v.set(pos[i], pos[i + 1], pos[i + 2]).applyMatrix4(_m); this.p.push(_v.x, _v.y, _v.z);
      _v.set(nor[i], nor[i + 1], nor[i + 2]).applyMatrix3(_n3).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(c.r, c.g, c.b);
    }
    return this;
  }
  /** Boxes, roofs and cylinders stand on y. Balls are centred on it. */
  box(w, h, d, x, y, z, color, ry = 0, rx = 0, rz = 0) { return this.add(unit.box(), color, x, y + (rx || rz ? 0 : h / 2), z, w, h, d, rx, ry, rz); }
  roof(w, h, d, x, y, z, color, ry = 0) { return this.add(unit.gable(), color, x, y, z, w, h, d, 0, ry, 0); }
  cyl(r, h, x, y, z, color, { seg = 8, top = 1, rx = 0, ry = 0, rz = 0 } = {}) { return this.add(unit.cyl(seg, top), color, x, y + (rx || rz ? 0 : h / 2), z, r, h, r, rx, ry, rz); }
  ball(r, x, y, z, color, { seg = 12, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0 } = {}) { return this.add(unit.ball(seg), color, x, y, z, r * sx, r * sy, r * sz, rx, ry, rz); }
  rock(r, x, y, z, color, { d = 0, sx = 1, sy = 1, sz = 1, ry = 0 } = {}) { return this.add(unit.rock(d), color, x, y, z, r * sx, r * sy, r * sz, 0, ry, 0); }
  disc(r, x, y, z, color, { seg = 20, sx = 1, sz = 1 } = {}) { return this.add(unit.disc(seg), color, x, y, z, r * sx, 1, r * sz); }
  ring(r, x, y, z, color, { arc = Math.PI * 2, seg = 14, tube = .3, rx = 0, ry = 0, rz = 0 } = {}) { return this.add(unit.torus(arc, seg, tube), color, x, y, z, r, r, r, rx, ry, rz); }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3));
    return g;
  }
  mesh({ cast = true, receive = false, material = flatMat } = {}) {
    const m = new T.Mesh(this.geometry(), material);
    m.castShadow = cast; m.receiveShadow = receive;
    return m;
  }
}

/** Many copies of one shape that move every frame (limbs, leashes, puffs): one draw call for all of them. */
export class Swarm {
  constructor(geometry, max, { material = new T.MeshLambertMaterial(), cast = false } = {}) {
    this.mesh = new T.InstancedMesh(geometry, material, max);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.set(0xffffff)); // creates the colour buffer
    this.mesh.instanceColor.setUsage(T.DynamicDrawUsage);
    this.mesh.castShadow = cast; this.mesh.frustumCulled = false;
    this.max = max; this.n = 0;
  }
  begin() { this.n = 0; }
  put(x, y, z, sx, sy, sz, color, q = null) {
    if (this.n >= this.max) return;
    _m.compose(_p.set(x, y, z), q ?? _q.identity(), _s.set(sx, sy, sz));
    this.mesh.setMatrixAt(this.n, _m);
    this.mesh.setColorAt(this.n++, rgb(color));
  }
  /** A unit cylinder (centred, along y) stretched from a to b. */
  link(a, b, r, color) {
    _v.subVectors(b, a);
    const len = _v.length() || 1e-5;
    _q.setFromUnitVectors(UP, _v.divideScalar(len));
    this.put((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, r, len, r, color, _q);
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor.needsUpdate = true;
  }
}
const UP = new T.Vector3(0, 1, 0);
