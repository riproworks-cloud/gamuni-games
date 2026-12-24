// The neighbourhood: the road, the houses on both sides, the park at the end and everything that stands in the way.
import { Bake, flatMat, lambert } from './mesh.js';

const T = window.THREE, PI = Math.PI;
const LOT = 16; // length of one piece of scenery

/** The time of day tints the light; the houses are baked with the same colours. */
export const THEMES = {
  morning: { sky: ['#5cc3f2', '#d9f3ff'], fog: 0xcfeaf5, sun: 0xfff1d6, sunPower: .74, sunAt: [-6, 11, 5], hemi: [0xe3f4ff, 0xc9b79a, .54], glass: 0x8fd0ea, lawn: 0x8cc46a, road: '#8f95a3', path: '#dccfb6' },
  evening: { sky: ['#e8603f', '#ffd08a'], fog: 0xffb27c, sun: 0xffb35e, sunPower: .86, sunAt: [-10, 6.5, -3], hemi: [0xffc9ae, 0x8b6a86, .5], glass: 0xffe79a, lawn: 0x9aa65a, road: '#8d8399', path: '#dcb995' },
  rain: { sky: ['#7fb4cf', '#e6f1ef'], fog: 0xd3e6e8, sun: 0xfffbe8, sunPower: .6, sunAt: [5, 11, 4], hemi: [0xe6f3fb, 0x9fb0a4, .64], glass: 0xa6d3e6, lawn: 0x7dbb74, road: '#6f7b8c', path: '#b9bdb6' },
  endless: { sky: ['#2f9be8', '#c9ecff'], fog: 0xc3e6fa, sun: 0xffffff, sunPower: .78, sunAt: [6, 12, 4], hemi: [0xe0f1ff, 0xc4b48d, .52], glass: 0x86c8ec, lawn: 0x86c95f, road: '#878ea0', path: '#e2d3b4' },
};

const C = {
  white: 0xfdfbf5, cream: 0xffeccb, peach: 0xffc9a6, mint: 0xbfe6cf, sky: 0xbcdcf2, lemon: 0xffe690, pink: 0xffc2cc, wood: 0xa8754a, dark: 0x4b4a58,
  tile: 0xd9603f, navy: 0x3e5f93, moss: 0x4f8a63, slate: 0x646b7d, brick: 0xc27a56, block: 0xc4bfb5, block2: 0xb1aba0, leaf: 0x4f9d4b, leaf2: 0x6fb850, leaf3: 0x3c8350,
  red: 0xe2413f, blue: 0x3f7fd6, yellow: 0xffc933, grey: 0x9a9ca6, iron: 0x6e7280, soil: 0xa57c57,
};

// ---------- pieces of a house (every lot is built on the right-hand side, facing the road at -x) ----------
function pane(b, x, y, z, w, h, glass, toCamera = false) {
  if (toCamera) { b.box(w + .16, h + .16, .08, x, y - .08, z, C.white); b.box(w, h, .1, x, y, z + .02, glass); b.box(.05, h, .12, x, y, z + .03, C.white); return; }
  b.box(.08, h + .16, w + .16, x, y - .08, z, C.white); b.box(.1, h, w, x - .02, y, z, glass); b.box(.12, h, .05, x - .03, y, z, C.white);
}
function house(b, x, z, w, d, floors, wall, roof, glass, { flat = false, balcony = false, door = true } = {}) {
  const h = floors * 2.5 + .3, face = x - w / 2, near = z + d / 2;
  b.box(w, h, d, x, 0, z, wall); b.box(w + .06, .35, d + .06, x, 0, z, C.block2);
  if (flat) { b.box(w + .2, .28, d + .2, x, h, z, roof); b.box(w * .4, .9, d * .35, x + w * .1, h, z - d * .1, wall); } else b.roof(d + 1, floors * .55 + 1.1, w + 1, x, h, z, roof, PI / 2);
  for (let f = 0; f < floors; f++) {
    const y = f * 2.5 + 1;
    pane(b, face, y, z - d * .24, 1.3, 1.15, glass);
    if (f || !door) pane(b, face, y, z + d * .24, 1.3, 1.15, glass);
    pane(b, x - w * .18, y, near, 1.1, 1.1, glass, true);
    if (w > 5.5) pane(b, x + w * .25, y, near, 1, 1.1, glass, true);
  }
  if (door) { b.box(.12, 2.05, 1, face - .02, .05, z + d * .24, C.wood); b.box(.9, .1, 1.7, face - .4, 2.25, z + d * .24, roof); b.box(.9, .14, 1.4, face - .4, 0, z + d * .24, C.block); }
  if (balcony) {
    b.box(1, .12, d * .8, face - .5, 2.65, z, C.white); b.box(.07, .85, d * .8, face - 1, 2.7, z, C.white);
    [[-.3, C.sky], [-.05, C.pink], [.2, C.lemon]].forEach(([k, c]) => b.box(.13, .95, d * .19, face - 1.04, 2.78, z + d * k, c)); // bedding out to air
  }
}
function blockWall(b, z0, z1, h = 1.25, color = C.block) {
  const len = z0 - z1, z = (z0 + z1) / 2;
  b.box(.2, h, len, 4.75, 0, z, color); b.box(.3, .09, len, 4.75, h, z, C.block2);
  for (let i = 1; i < h / .4; i++) b.box(.205, .025, len, 4.745, i * .4, z, C.block2);
}
function hedge(b, z0, z1, h = 1.05) {
  const n = Math.max(1, Math.round((z0 - z1) / .95));
  for (let i = 0; i < n; i++) b.rock(.6, 4.98, h * .5, z0 - (i + .5) * (z0 - z1) / n, i % 3 ? C.leaf : C.leaf2, { sx: .72, sy: h * 1.05, sz: 1, ry: i });
}
function fence(b, z0, z1, color = C.white) {
  const len = z0 - z1, z = (z0 + z1) / 2, n = Math.round(len / .7);
  b.box(.05, .07, len, 4.75, .4, z, color); b.box(.05, .07, len, 4.75, .85, z, color);
  for (let i = 0; i <= n; i++) b.box(.07, 1.02, .1, 4.72, 0, z0 - i * len / n, color);
}
function tree(b, x, z, s = 1, leaf = C.leaf, fruit = 0) {
  b.cyl(.16 * s, 1.7 * s, x, 0, z, 0x8a6242, { seg: 7, top: .7 });
  b.rock(1.05 * s, x, 2.35 * s, z, leaf, { d: 1, sy: .9 }); b.rock(.75 * s, x - .5 * s, 2.95 * s, z + .3 * s, leaf === C.leaf ? C.leaf2 : C.leaf, { d: 1 }); b.rock(.7 * s, x + .6 * s, 2 * s, z + .4 * s, leaf, { d: 1 });
  for (let i = 0; i < fruit; i++) b.ball(.12 * s, x + Math.sin(i * 2.4) * .85 * s, (2 + (i * .37) % 1) * s, z + (.62 + Math.cos(i * 1.7) * .4) * s, 0xf08a24, { seg: 6 });
}
function pot(b, x, z, flower) { b.cyl(.13, .22, x, 0, z, 0xc36a3f, { seg: 8, top: 1.3 }); b.rock(.2, x, .36, z, C.leaf2); b.ball(.08, x - .06, .53, z + .06, flower, { seg: 6 }); }
function vending(b, x, z, color) {
  b.box(.72, 1.75, .95, x, .05, z, color); b.box(.04, .85, .82, x - .36, .78, z, 0xf2fbff);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) b.box(.05, .17, .1, x - .38, .84 + r * .27, z - .29 + i * .195, [C.red, C.blue, C.yellow, C.moss, C.dark][(r * 2 + i) % 5]);
  b.box(.05, .22, .6, x - .36, .3, z, C.dark);
}
function car(b, x, z, color, ry = 0) {
  b.group(x, 0, z, ry, () => {
    b.box(1.5, .62, 3, 0, .28, 0, color); b.box(1.38, .62, 1.9, 0, .9, .1, color); b.box(1.42, .42, 1.6, 0, .98, .1, 0x5b7488); b.box(1.2, .4, 1.94, 0, .98, .1, 0x6f8a9e);
    b.box(.34, .14, .06, -.5, .55, 1.5, 0xff6b5e); b.box(.34, .14, .06, .5, .55, 1.5, 0xff6b5e); b.box(.5, .17, .05, 0, .42, 1.51, C.lemon);
    for (const s of [-1, 1]) for (const e of [-1, 1]) b.cyl(.28, .2, .7 * s, .28, .95 * e, 0x33333d, { seg: 10, rz: PI / 2 });
  });
}
function mirror(b, z) { b.cyl(.045, 2.6, 4.55, 0, z, 0xf29a2e, { seg: 6 }); b.cyl(.36, .06, 4.42, 2.7, z + .05, 0xf29a2e, { seg: 16, rx: PI / 2 - .2 }); b.cyl(.3, .07, 4.42, 2.7, z + .07, 0xd3ecf7, { seg: 16, rx: PI / 2 - .2 }); }
function utilityPole(b, z) {
  b.cyl(.15, 7.6, 4.95, 0, z, 0xaaa79f, { seg: 8, top: .75 });
  for (const y of [6.5, 7.1]) { b.box(1.5, .1, .1, 4.75, y, z, C.iron); for (const x of [4.15, 4.6, 5.3]) b.cyl(.05, .18, x, y + .1, z, C.white, { seg: 6 }); }
  b.cyl(.27, .75, 4.6, 5.3, z, 0xb9bcc2, { seg: 9 });
  for (const [x, y] of [[4.15, 6.8], [4.6, 7.4], [5.3, 7.4]]) b.box(.025, .025, LOT, x, y, -LOT / 2, 0x3b3b46);
}

/** Lots, 16 m long: z runs from 0 (near) to -16 (far). */
const LOTS = [
  (b, g) => { blockWall(b, 0, -5); blockWall(b, -6.6, -16); house(b, 9, -8, 6, 8, 2, C.cream, C.navy, g, { balcony: true }); tree(b, 6.4, -2.2, .85); tree(b, 6.3, -14, .7, C.leaf3); pot(b, 4.4, -5.3, C.pink); pot(b, 4.4, -6.3, C.yellow); },
  (b, g) => { hedge(b, 0, -6); hedge(b, -8, -16); house(b, 8.6, -4.8, 5.6, 7, 2, C.peach, C.tile, g); house(b, 9.4, -13, 6, 5, 1, C.white, C.moss, g, { door: false }); b.box(.16, 1.3, .16, 4.8, 0, -6.1, C.brick); b.box(.16, 1.3, .16, 4.8, 0, -7.9, C.brick); b.box(.24, .3, .36, 4.74, .95, -6.1, C.red); tree(b, 6.2, -10.4, .8, C.leaf2, 9); },
  (b, g) => { // a block of flats
    fence(b, 0, -16, C.moss); b.box(6.4, 8.6, 13, 9.6, 0, -8, 0xf4e3d3); b.box(6.8, .3, 13.4, 9.6, 8.6, -8, C.slate);
    for (let f = 0; f < 3; f++) { b.box(1.1, .14, 12.4, 5.95, .4 + f * 2.8, -8, C.white); b.box(.08, .9, 12.4, 5.42, .5 + f * 2.8, -8, 0xe7bfa0); for (let i = 0; i < 4; i++) { b.box(.1, 1.75, 1.9, 6.4, .55 + f * 2.8, -3.1 - i * 3.2, g); if ((i + f) % 2) b.box(.13, .8, 1.2, 5.37, .68 + f * 2.8, -3 - i * 3.2, [C.sky, C.pink, C.lemon, C.mint][(i + f * 2) % 4]); } }
    for (let i = 0; i < 3; i++) pane(b, 9.6, 1.2 + i * 2.8, -1.5, 1.1, 1.1, g, true);
    b.box(.5, .9, 1.6, 5, 0, -14.6, C.blue);
  },
  (b, g) => { // a car park with a vending machine
    b.box(7, .02, 11, 8.4, 0, -6, 0xb7b9c1); [0, 1, 2, 3].forEach((i) => b.box(5, .03, .1, 8.4, 0, -1.1 - i * 2.9, C.white));
    car(b, 8.2, -2.6, C.sky, PI / 2); car(b, 8.3, -8.3, C.yellow, PI / 2); vending(b, 5, -12.6, C.red); vending(b, 5, -13.7, C.white); blockWall(b, -14.4, -16, 1.5);
    house(b, 14.5, -6, 5, 11, 2, C.mint, C.slate, g, { flat: true, door: false }); b.box(1.6, .8, .06, 5.4, 1.5, -.3, C.blue); b.cyl(.05, 1.6, 5.4, 0, -.34, C.iron, { seg: 6 });
  },
  (b, g) => { // the sweet shop
    b.box(6, 3.1, 7.4, 8.2, 0, -5, 0xe6cfa6); b.roof(8.6, 1.6, 7, 8.2, 3.1, -5, C.slate, PI / 2); b.box(.1, 2.1, 6.4, 5.18, .1, -5, 0x6d4a33); b.box(.12, 1.7, 5.6, 5.13, .25, -5, g);
    for (let i = 0; i < 9; i++) b.box(1.15, .07, .72, 4.75, 2.35, -1.9 - i * .77, i % 2 ? C.white : C.red, 0, 0, -.22);
    b.box(.12, .75, 3.6, 5.05, 2.95, -5, C.lemon); for (let i = 0; i < 4; i++) b.box(.14, .38, .45, 5.02, 3.13, -3.9 - i * .74, C.dark);
    [[-2.4, C.pink], [-3.4, C.lemon], [-6.6, C.mint], [-7.6, C.peach]].forEach(([z, c]) => { b.box(.5, .5, .8, 4.72, 0, z, C.wood); b.box(.44, .1, .72, 4.72, .5, z, c); });
    vending(b, 5, -9.8, C.blue); hedge(b, -10.8, -16, .9); tree(b, 7.4, -13.4, 1.05, C.leaf2); mirror(b, -10.6);
  },
  (b, g) => { // a kitchen garden
    fence(b, 0, -16, C.wood); b.box(9, .04, 15, 9.8, 0, -8, C.soil);
    for (let r = 0; r < 4; r++) { b.box(.7, .14, 13, 6.4 + r * 1.5, .02, -8, 0x8d6646); for (let i = 0; i < 9; i++) b.rock(.26, 6.4 + r * 1.5, .3, -2.2 - i * 1.4, [C.leaf2, C.leaf, 0xa8cf58, C.leaf3][r], { ry: i }); }
    b.box(2.4, 2, 2.6, 12.6, 0, -4, C.wood); b.roof(3, .8, 2.9, 12.6, 2, -4, C.iron); b.box(.1, 1.5, .1, 8, 0, -12, C.wood); b.box(1.1, .1, .1, 8, 1.05, -12, C.wood); b.ball(.22, 8, 1.65, -12, C.cream, { seg: 8 }); b.cyl(.36, .12, 8, 1.78, -12, C.yellow, { seg: 9, top: .4 }); b.box(.6, .55, .22, 8, .72, -12, C.blue); tree(b, 6.2, -15.2, .8, C.leaf, 8); house(b, 15.6, -11.4, 5, 6, 2, C.white, C.tile, g, { door: false });
  },
  (b, g) => { // modern boxes
    house(b, 8.6, -4.6, 5.4, 6.4, 2, C.white, C.dark, g, { flat: true }); b.box(.14, 5.3, 2, 5.85, 0, -2.6, C.slate); blockWall(b, -8.4, -16, .8, C.brick); house(b, 9, -12.6, 5.6, 5.6, 2, C.sky, C.white, g, { flat: true, balcony: true });
    b.box(2.2, .06, 2.6, 5.7, 0, -7.4, C.block); tree(b, 5.7, -9.6, .6, C.leaf2); [0, 1, 2].forEach((i) => pot(b, 4.55, -1.6 - i * .5, [C.red, C.yellow, C.pink][i]));
  },
  (b) => { // a small shrine under tall trees
    for (const z of [-5, -8.4]) b.cyl(.19, 3.6, 5.2, 0, z, C.red, { seg: 9 }); b.box(.34, .3, 5, 5.2, 3.55, -6.7, C.red); b.box(.24, .22, 4, 5.2, 2.85, -6.7, C.red); b.box(.46, .12, 5.3, 5.2, 3.85, -6.7, C.dark);
    b.box(6, .06, 2, 8.2, 0, -6.7, C.block); b.box(3, 2, 3.2, 12, .4, -6.7, C.wood); b.roof(4.6, 1.7, 4.4, 12, 2.4, -6.7, C.moss, PI / 2); b.box(3.6, .4, 4, 12, 0, -6.7, C.block);
    blockWall(b, 0, -3.8, .9, 0xaaa99a); blockWall(b, -9.6, -16, .9, 0xaaa99a); tree(b, 6.9, -2.2, 1.35, C.leaf3); tree(b, 7.2, -11.8, 1.5, C.leaf3); tree(b, 10.6, -14, 1.3, C.leaf); tree(b, 10.4, -1.8, 1.2, C.leaf);
    for (const z of [-4.2, -9.2]) { b.box(.3, .7, .3, 5.2, 0, z, C.block); b.box(.42, .34, .42, 5.2, .75, z, C.block2); b.roof(.6, .25, .6, 5.2, 1.09, z, C.block); }
  },
];

/** The park: gate, lawn, swings, a slide and a sandpit. z = 0 is the goal line. */
function park(theme) {
  const b = new Bake();
  b.box(44, .06, 44, 0, -.02, -22, theme.lawn); b.box(4.4, .08, 15, 0, -.01, -7.4, 0xe6d3ab); b.cyl(4.2, .09, 0, -.01, -14, 0xe6d3ab, { seg: 22 });
  for (const s of [-1, 1]) {
    b.box(.55, 3.4, .55, 3.75 * s, 0, 0, C.brick); b.box(.75, .2, .75, 3.75 * s, 3.4, 0, C.white); b.box(9, .9, .3, 8.6 * s, 0, 0, C.brick);
    for (let i = 0; i < 6; i++) { b.rock(.42, (4.8 + i * 1.5) * s, .95, 0, i % 2 ? C.leaf : C.leaf2, { ry: i }); b.ball(.13, (4.6 + i * 1.5) * s, 1.3, .22, [C.pink, C.yellow, C.white][i % 3], { seg: 6 }); }
    for (let i = 0; i < 4; i++) tree(b, (7 + (i % 2) * 4 + i) * s, -5 - i * 6, 1.25 + (i % 2) * .3, i % 2 ? C.leaf : C.leaf2);
    b.box(.5, .1, 1.8, 3.2 * s, .45, -6.4, C.wood); b.box(.1, .5, 1.8, 3.45 * s, .55, -6.4, C.wood);
  }
  b.ring(3.75, 0, 3.35, 0, C.leaf, { arc: PI, seg: 26, tube: .085 });
  for (let i = 0; i < 11; i++) { const a = PI * (i + .5) / 11; b.ball(.24, Math.cos(a) * 3.75, 3.35 + Math.sin(a) * 3.75, .28, [C.pink, C.yellow, C.white, 0xff8a5c][i % 4], { seg: 7 }); }
  // swings
  for (const x of [-7.4, -4.4]) for (const s of [-1, 1]) b.box(.12, 2.7, .12, x, 1.3, -16 + s * .55, C.blue, 0, -.38 * s);
  b.box(3.2, .12, .12, -5.9, 2.55, -16, C.blue); for (const x of [-6.6, -5.2]) { b.box(.5, .06, .3, x, .6, -16, C.red); for (const s of [-1, 1]) b.box(.03, 1.9, .03, x + .22 * s, .64, -16, C.iron); }
  // slide
  b.box(1, .12, 1, 6.2, 1.9, -17.4, C.yellow); for (const s of [-1, 1]) { b.box(.1, 1.95, .1, 6.2 + .45 * s, 0, -17.8, C.yellow); b.box(.1, 1.95, .1, 6.2 + .45 * s, 0, -17, C.yellow); }
  b.box(.8, .08, 3.4, 6.2, 1, -15.4, C.sky, 0, .6); for (const s of [-1, 1]) b.box(.07, .3, 3.4, 6.2 + .42 * s, 1.12, -15.4, C.red, 0, .6);
  b.cyl(1.7, .25, 1.6, 0, -20, C.wood, { seg: 8 }); b.cyl(1.5, .28, 1.6, 0, -20, 0xf2dfae, { seg: 8 });
  const m = b.mesh({ receive: true });
  const sign = new T.Mesh(new T.PlaneGeometry(2.9, .92), new T.MeshLambertMaterial({ map: signTexture('さんぽ公園') }));
  sign.position.set(0, 5.95, .42); m.add(sign);
  // ribbon to run through
  const tape = new Bake(); for (let i = 0; i < 14; i++) tape.box(.5, .16, .03, -3.25 + i * .5, .72, 0, i % 2 ? C.white : C.red);
  const ribbon = tape.mesh(); m.add(ribbon); m.userData.ribbon = ribbon;
  return m;
}
function signTexture(text) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 164;
  const g = c.getContext('2d');
  g.fillStyle = '#3f8f4f'; g.fillRect(0, 0, 512, 164); g.strokeStyle = '#fff'; g.lineWidth = 9; g.strokeRect(13, 13, 486, 138);
  g.fillStyle = '#fff'; g.font = '700 88px "BIZ UDPGothic", "Hiragino Sans", "Yu Gothic", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 87);
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t;
}

const ROAD_W = 9.3, ROAD_L = 9.3;
/** Asphalt, white lines and paving: one repeated picture, so that the ground tells how fast you are going. */
function roadTexture(theme, wet) {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d'), m = S / ROAD_W, X = (x) => (x + ROAD_W / 2) * m;
  let s = 9; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  g.fillStyle = theme.road; g.fillRect(0, 0, S, S);
  for (let i = 0; i < 5200; i++) { g.fillStyle = r() < .5 ? 'rgba(255,255,255,.10)' : 'rgba(30,25,50,.11)'; const q = 1.5 + r() * 3.5; g.fillRect(r() * S, r() * S, q, q); }
  // patches where the road was dug up, and cracks
  for (const [x, y, w, h] of [[-1.9, 1.2, 1.7, 2.4], [.7, 5.6, 1.4, 1.5]]) { g.fillStyle = 'rgba(35,30,55,.13)'; g.fillRect(X(x), y * m, w * m, h * m); g.strokeStyle = 'rgba(30,25,45,.24)'; g.lineWidth = 4; g.strokeRect(X(x), y * m, w * m, h * m); }
  g.strokeStyle = 'rgba(35,30,50,.3)'; g.lineWidth = 3;
  for (const [x, y] of [[1.4, 1], [-2.2, 6.4]]) { g.beginPath(); g.moveTo(X(x), y * m); for (let i = 1; i < 7; i++) g.lineTo(X(x + (r() - .5) * .7), (y + i * .3) * m); g.stroke(); }
  for (const [x, y] of [[1.9, 7.9]]) { g.beginPath(); g.arc(X(x), y * m, .36 * m, 0, 7); g.fillStyle = 'rgba(70,66,86,.75)'; g.fill(); g.strokeStyle = 'rgba(225,225,235,.35)'; g.lineWidth = 6; g.stroke(); g.lineWidth = 4; for (let i = -2; i < 3; i++) { g.beginPath(); g.moveTo(X(x - .22), (y + i * .11) * m); g.lineTo(X(x + .22), (y + i * .11) * m); g.stroke(); } }
  if (wet) for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(190,225,240,.2)'; g.beginPath(); g.ellipse(X(-2.6 + r() * 5.2), r() * S, (.25 + r() * .6) * m, (.15 + r() * .3) * m, 0, 0, 7); g.fill(); }
  for (const side of [-1, 1]) {
    const a = side < 0 ? X(-ROAD_W / 2) : X(3.12);
    g.fillStyle = theme.path; g.fillRect(a, 0, (ROAD_W / 2 - 3.12) * m, S);
    g.strokeStyle = 'rgba(90,70,60,.24)'; g.lineWidth = 3;
    for (let i = 0; i < 18; i++) { const y = i * S / 18; g.beginPath(); g.moveTo(a, y); g.lineTo(a + 1.53 * m, y); g.stroke(); for (let k = 0; k < 3; k++) { const x = a + (k + (i % 2 ? .5 : 0)) * .51 * m; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + S / 18); g.stroke(); } }
    g.fillStyle = 'rgba(70,65,85,.45)'; g.fillRect(X(3.1 * side) - 5, 0, 10, S);
    g.fillStyle = 'rgba(255,255,255,.93)'; g.fillRect(X(2.82 * side) - 7, 0, 14, S);
  }
  const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}

export class Street {
  constructor(scene, themeId, length, renderer) {
    const theme = this.theme = THEMES[themeId], g = this.group = new T.Group(); scene.add(g); this.length = length;
    const tex = roadTexture(theme, themeId === 'rain'); tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); tex.repeat.set(1, 14);
    this.road = new T.Mesh(new T.PlaneGeometry(ROAD_W, ROAD_L * 14).rotateX(-PI / 2), new T.MeshLambertMaterial({ map: tex })); this.road.receiveShadow = true;
    this.lawn = new T.Mesh(new T.PlaneGeometry(120, 150).rotateX(-PI / 2), lambert(theme.lawn)); this.lawn.position.y = -.03; this.lawn.receiveShadow = true;
    g.add(this.road, this.lawn);
    this.shapes = LOTS.map((f) => { const b = new Bake(); f(b, theme.glass); utilityPole(b, -3); return b.geometry(); });
    this.lots = new Map();
    if (length < Infinity) { this.park = park(theme); this.park.position.z = -length; g.add(this.park); }
  }
  pick(i, side) { // never the same house twice in a row, nor opposite itself
    const n = this.shapes.length;
    return ((i * 3 + (side > 0 ? 0 : 4) + Math.floor(i / n) * 2) % n + n) % n;
  }
  /** back: how far behind the camera the street has to exist. */
  update(d, back = 16) {
    this.road.position.z = -Math.floor(d / ROAD_L) * ROAD_L - ROAD_L * 5; this.lawn.position.z = -d - 50;
    const from = Math.floor((d - back) / LOT), to = Math.floor((d + 88) / LOT);
    for (let i = from; i <= to; i++) for (const side of [-1, 1]) {
      const key = `${i}/${side}`;
      if (this.lots.has(key) || (i + 1) * LOT > this.length - 1) continue;
      const m = new T.Mesh(this.shapes[this.pick(i, side)], flatMat);
      m.castShadow = m.receiveShadow = true;
      if (side > 0) m.position.z = -i * LOT; else { m.rotation.y = PI; m.position.z = -(i + 1) * LOT; }
      this.group.add(m); this.lots.set(key, m);
    }
    for (const [key, m] of this.lots) { const i = parseInt(key, 10); if (i < from || i > to) { this.group.remove(m); this.lots.delete(key); } }
  }
  dispose() {
    this.group.parent?.remove(this.group); this.shapes.forEach((s) => s.dispose());
    this.group.traverse((o) => { if (o.geometry && !this.shapes.includes(o.geometry)) o.geometry.dispose(); o.material?.map?.dispose(); });
  }
}

// ---------- things on the road ----------
const stripes = (b, w, h, x, y, z, n, a, c) => { for (let i = 0; i < n; i++) b.box(w / n, h, .05, x - w / 2 + (i + .5) * w / n, y, z, i % 2 ? a : c); };
export function swirl(b, s = 1, y = 0) { // the famous coil
  const dark = (n) => (n.y > .1 ? 0xa56a35 : 0x83502a);
  b.ring(.115 * s, 0, y + .06 * s, 0, dark, { seg: 14, tube: .55, rx: PI / 2 }); b.ring(.078 * s, 0, y + .15 * s, 0, dark, { seg: 12, tube: .62, rx: PI / 2 });
  b.ball(.075 * s, 0, y + .22 * s, 0, dark, { seg: 9, sy: .9 }); b.cyl(.045 * s, .1 * s, .012 * s, y + .26 * s, 0, dark, { seg: 7, top: .1 });
  b.ball(.02 * s, -.05 * s, y + .19 * s, .09 * s, 0xffffff, { seg: 5 });
  return b;
}
const MAKE = {
  pole: (b) => { b.cyl(.17, 6.4, 0, 0, 0, 0xb5b1a8, { seg: 12, top: .8 }); for (let i = 0; i < 6; i++) b.cyl(.182, .2, 0, .3 + i * .2, 0, i % 2 ? 0x2e2d38 : C.yellow, { seg: 12 }); b.cyl(.2, .03, 0, 1.95, .19, C.white, { seg: 18, rx: PI / 2 }); b.ring(.19, 0, 1.95, .21, C.red, { seg: 20, tube: .15 }); b.group(0, 1.82, .2, 0, () => swirl(b, .62)); b.box(.32, .04, .025, 0, 1.95, .29, C.red, 0, 0, -.78); b.box(1.3, .1, .1, 0, 5.7, 0, C.iron); },
  post: (b) => { b.cyl(.27, .12, 0, 0, 0, 0xa92a2e, { seg: 14 }); b.cyl(.23, 1.05, 0, .1, 0, C.red, { seg: 14 }); b.cyl(.27, .1, 0, 1.13, 0, C.red, { seg: 14 }); b.ball(.25, 0, 1.22, 0, C.red, { seg: 12, sy: .55 }); b.box(.26, .05, .06, 0, .95, .21, 0x3a2228); b.box(.2, .035, .03, 0, .78, .225, C.white); b.box(.2, .035, .03, 0, .7, .225, C.white); b.box(.035, .16, .03, 0, .56, .225, C.white); },
  barricade: (b) => { stripes(b, 1.6, .24, 0, .72, .02, 8, C.yellow, 0x2e2d38); stripes(b, 1.6, .2, 0, .34, .02, 8, 0x2e2d38, C.yellow); for (const x of [-.66, .66]) { b.box(.07, 1.02, .07, x, .5, .14, C.iron, 0, -.22); b.box(.07, 1.02, .07, x, .5, -.14, C.iron, 0, .22); b.ball(.085, x, 1.08, 0, 0xff5a3c, { seg: 9 }); } },
  bin: (b) => { b.cyl(.25, .62, 0, 0, 0, 0x3f8fe0, { seg: 14, top: 1.3 }); b.cyl(.35, .07, 0, .62, 0, 0x2f70b8, { seg: 14 }); b.cyl(.3, .06, 0, .69, 0, 0x4aa0f0, { seg: 14, top: .8 }); b.box(.2, .05, .06, 0, .76, 0, 0x2f70b8); for (const s of [-1, 1]) b.box(.06, .06, .16, .33 * s, .48, 0, 0x2f70b8); },
  cone: (b) => { b.box(.42, .04, .42, 0, 0, 0, 0xe8552e); b.cyl(.16, .55, 0, .04, 0, 0xff6a35, { seg: 12, top: .2 }); b.cyl(.122, .13, 0, .24, 0, C.white, { seg: 12, top: .76 }); },
  hurdle: (b) => { stripes(b, 1.4, .16, 0, .74, 0, 7, C.red, C.white); for (const x of [-.6, .6]) { b.box(.055, .8, .055, x, 0, 0, C.white); b.box(.055, .05, .5, x, 0, .2, C.white); } },
  dustbox: (b) => { b.box(.72, .82, .72, 0, .06, 0, 0x37a768); b.box(.8, .1, .8, 0, .88, 0, 0x2b8a54); b.roof(.8, .22, .8, 0, .98, 0, 0x37a768); b.box(.46, .17, .05, 0, .66, .36, 0x17452c); b.cyl(.19, .03, 0, .36, .365, C.white, { seg: 16, rx: PI / 2 }); b.group(0, .24, .37, 0, () => swirl(b, .72)); },
  treat: (b) => { b.cyl(.055, .34, 0, .12, 0, C.white, { seg: 9, rz: PI / 2 }); for (const s of [-1, 1]) for (const k of [-1, 1]) b.ball(.082, .18 * s, .12 + .055 * k, 0, C.white, { seg: 9 }); },
};
const FLAT = {
  hole: (it) => { const b = new Bake(), r = it.r; b.disc(r * 1.17, 0, .012, 0, 0xd8d3c8, { seg: 26 }); b.disc(r * 1.03, 0, .016, 0, 0x6d6673, { seg: 26 }); b.disc(r, 0, .02, 0, 0x4a4353, { seg: 26 }); b.disc(r * .9, 0, .024, r * .1, 0x15121d, { seg: 26 }); const s = it.x > 0 ? -1 : 1; b.cyl(r * .92, .09, s * r * 1.55, .03, -.45, 0x8e8b96, { seg: 22 }); b.cyl(r * .76, .1, s * r * 1.55, .035, -.45, 0x7a7783, { seg: 22 }); for (let i = -2; i < 3; i++) b.box(r * .9, .02, .07, s * r * 1.55, .13, -.45 + i * .2, 0xa6a3ae); return b; },
  puddle: (it) => { const b = new Bake(), L = it.len; let s = Math.round(it.d * 7) || 3; const r = () => (s = s * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 8; i++) { const x = -3.1 + i * .88, w = .85 + r() * .3; b.disc(1, x, .012, (r() - .5) * .3, 0x5f86a3, { seg: 18, sx: w, sz: L * (.44 + r() * .1) }); } for (let i = 0; i < 8; i++) { const x = -3 + i * .86; b.disc(1, x, .017, (r() - .5) * .2, 0x9fd3ec, { seg: 18, sx: .74, sz: L * (.33 + r() * .08) }); } for (let i = 0; i < 5; i++) b.disc(1, -2.6 + r() * 5.2, .022, (r() - .5) * L * .5, 0xe9f8ff, { seg: 12, sx: .34 + r() * .2, sz: .06 }); return b; },
  grate: (it) => { const b = new Bake(); b.box(8.6, .012, it.len, 0, .003, 0, 0x2b2934); b.box(8.6, .03, .09, 0, 0, it.len / 2, 0xa9adb8); b.box(8.6, .03, .09, 0, 0, -it.len / 2, 0xa9adb8); for (let i = 0; i < 31; i++) b.box(.1, .028, it.len, -4.2 + i * .28, 0, 0, 0x8a8f9c); return b; },
};
const shapes = {};

export class Things {
  constructor(scene) { this.group = new T.Group(); scene.add(this.group); this.map = new Map(); this.halo = new Bake().ring(.9, 0, 0, 0, 0xfff3b0, { seg: 26, tube: .06, rx: PI / 2 }).geometry(); this.area = new Bake().ring(1.75, 0, 0, 0, 0x7be3a4, { seg: 34, tube: .025, rx: PI / 2 }).geometry(); this.glow = new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .6 }); }
  make(it) {
    const flatShape = FLAT[it.type];
    const m = new T.Mesh(flatShape ? flatShape(it).geometry() : (shapes[it.type] ??= (() => { const b = new Bake(); MAKE[it.type](b); return b.geometry(); })()), flatMat);
    m.castShadow = !flatShape || it.type === 'hole'; m.receiveShadow = !!flatShape; m.userData.own = !!flatShape;
    if (it.type === 'treat') { const h = new T.Mesh(this.halo, this.glow); h.scale.setScalar(.5); h.position.y = -.5; m.add(h); }
    if (it.type === 'dustbox') { const h = new T.Mesh(this.area, this.glow); h.position.y = .03; m.add(h); m.rotation.y = it.x > 0 ? -.6 : .6; }
    if (it.type === 'post' || it.type === 'pole') m.rotation.y = it.x > 0 ? -.25 : .25;
    this.group.add(m); this.map.set(it.id, m); return m;
  }
  update(run, time) {
    const far = run.cam.d + 78, near = run.cam.line - 4, live = new Set();
    for (const it of run.items) {
      if (it.gone || it.d > far || it.d < near) continue;
      live.add(it.id);
      const m = this.map.get(it.id) ?? this.make(it);
      m.position.set(it.x, it.type === 'treat' ? .55 + Math.sin(time * 3 + it.id) * .07 : it.y, -it.d);
      if (it.type === 'treat') m.rotation.y = time * 2.2;
      if (it.fly) m.rotation.set(it.tumble, m.rotation.y, it.tumble * .6);
    }
    for (const [id, m] of this.map) if (!live.has(id)) { this.group.remove(m); if (m.userData.own) m.geometry.dispose(); this.map.delete(id); }
  }
  dispose() { this.group.parent?.remove(this.group); this.map.forEach((m) => m.userData.own && m.geometry.dispose()); this.halo.dispose(); this.area.dispose(); this.glow.dispose(); }
}
