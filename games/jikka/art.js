// Pixel drawing for the closet: one 16x16 tile per kind, joined to its neighbours, and the mother's face.
const COL = {
  fuku: ['#3f7fd6', '#2a5aa3', '#8fc0ff'], hon: ['#b5523b', '#7e3325', '#f0c9a0'], futon: ['#e9e2f4', '#b3a6cf', '#f28bb0'],
  omocha: ['#f0b429', '#b57a12', '#fff0a8'], shokki: ['#46b7a4', '#2a7d72', '#e8fffb'], kenko: ['#8c62d9', '#5d3a9e', '#d9c4ff'],
};
export const colorOf = (k) => COL[k][0];
/** Draw one cell. same(dx, dy): is the neighbour part of the same thing? */
export function tile(c, k, X, Y, same, seed = 0) {
  const [a, d, l] = COL[k], R = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(X + x, Y + y, w, h); };
  R(a, 0, 0, 16, 16);
  if (k === 'fuku') { R(d, 7, 0, 1, 16); R(l, 4, 3, 2, 2); R(l, 4, 10, 2, 2); R(d, 10, 6, 4, 1); }
  if (k === 'hon') { for (let i = 0; i < 4; i++) { R([d, l, a, '#d8a24a'][(i + seed) % 4], i * 4, 2, 3, 13); R(l, i * 4 + 1, 5, 1, 3); } R(d, 0, 0, 16, 1); }
  if (k === 'futon') { R(l, 0, 5, 16, 3); R(d, 0, 9, 16, 1); R(l, 0, 12, 16, 1); R('#fff', 3, 2, 4, 1); }
  if (k === 'omocha') { R(d, 4, 4, 8, 8); R(l, 5, 5, 6, 6); R('#e0483e', 6, 6, 4, 4); }
  if (k === 'shokki') { R(l, 4, 3, 8, 10); R(l, 3, 4, 10, 8); R(a, 5, 5, 6, 6); R(l, 6, 6, 4, 4); }
  if (k === 'kenko') { R(d, 2, 6, 12, 4); R(l, 2, 6, 12, 1); R(d, 6, 2, 4, 12); R(l, 7, 7, 2, 2); }
  // A dark outline only where the thing ends, so its shape stays readable.
  const o = '#15111f';
  if (!same(-1, 0)) { R(o, 0, 0, 1, 16); R(l, 1, 1, 1, 14); } if (!same(1, 0)) { R(o, 15, 0, 1, 16); R(d, 14, 1, 1, 14); }
  if (!same(0, -1)) { R(o, 0, 0, 16, 1); R(l, 1, 1, 14, 1); } if (!same(0, 1)) { R(o, 0, 15, 16, 1); R(d, 1, 14, 14, 1); }
}
/** The mother's "keep this" note: a pink slip with a heart, readable without its colour. */
export function note(c, X, Y) {
  const R = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(X + x, Y + y, w, h); };
  R('#15111f', 2, 3, 12, 10); R('#ffe3ef', 3, 4, 10, 8); R('#e0317f', 5, 5, 2, 3); R('#e0317f', 9, 5, 2, 3); R('#e0317f', 5, 6, 6, 2); R('#e0317f', 6, 8, 4, 1); R('#e0317f', 7, 9, 2, 1);
}
const FACE = ['................', '....hhhhhhhh....', '...hhhhhhhhhh...', '..hhhHhhhhHhhh..', '..hhhhhhhhhhhh..', '..hhssssssssHh..', '..hssssssssssh..', '..hsebsssbessh..', '..hseessseessh..', '..hsssssssssch..', '...sccsmmsccs...', '....sssmmsss....', '.....ssssss.....', '...aawssssaaa...', '..aaawwssawwaa..', '..aaaawwwwaaaa..'];
export function mother(cv, mood) {
  const c = cv.getContext('2d'), P = { h: '#4b3a4f', H: '#77607c', s: '#f5cda6', e: '#2a1d2b', b: '#f5cda6', c: '#ef9a8a', m: '#c8513f', a: '#ff7aa8', w: '#fff3dc' };
  c.clearRect(0, 0, 16, 16);
  FACE.forEach((row, y) => [...row].forEach((q, x) => { if (P[q]) { c.fillStyle = P[q]; c.fillRect(x, y, 1, 1); } }));
  const R = (col, x, y, w, h) => { c.fillStyle = col; c.fillRect(x, y, w, h); };
  R(P.s, 4, 7, 8, 2);
  if (mood === 'happy') { R(P.e, 4, 8, 1, 1); R(P.e, 5, 7, 1, 1); R(P.e, 6, 8, 1, 1); R(P.e, 9, 8, 1, 1); R(P.e, 10, 7, 1, 1); R(P.e, 11, 8, 1, 1); R(P.m, 6, 10, 4, 1); R(P.m, 7, 11, 2, 1); }
  else if (mood === 'alert') { R(P.e, 4, 6, 2, 3); R(P.e, 10, 6, 2, 3); R('#fff', 5, 6, 1, 1); R('#fff', 11, 6, 1, 1); R(P.m, 7, 10, 2, 2); }
  else { R(P.e, 5, 7, 1, 2); R(P.e, 10, 7, 1, 2); R(P.s, 7, 10, 2, 1); R(P.m, 7, 11, 2, 1); }
}
