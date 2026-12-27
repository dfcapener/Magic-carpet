// Ground, buildings, trees and props for the village. All drawn in code.
import { make, mix } from './people.js';

export const SEASONS = {
  spring: { grass: ['#7cc05a', '#6fb350', '#8bcb66', '#62a449'], leaf: ['#5aa348', '#7cc35a', '#a5dc77', '#3c7a3c'], blossom: '#ffb3d1', flowers: ['#ffd84a', '#ff8fb8', '#ffffff', '#b48cf0'], crop: '#7ed06a' },
  summer: { grass: ['#6cb84c', '#60ab43', '#7cc558', '#529a3b'], leaf: ['#3f8f3f', '#5fae4a', '#8fd062', '#2a6538'], flowers: ['#ffcf3f', '#ff6b6b', '#ffffff', '#5b8def'], crop: '#ffb52e' },
  autumn: { grass: ['#a9ac4c', '#9a9d43', '#bab95a', '#87893a'], leaf: ['#cf6a2c', '#ea9238', '#ffc152', '#93401f'], flowers: ['#d9772c', '#c2412d', '#f0c040'], crop: '#f08a24' },
  winter: { grass: ['#e6eef7', '#d8e4f1', '#f6fafe', '#c6d6e8'], leaf: ['#4f8a78', '#6ba58f', '#f4f9ff', '#33615a'], flowers: [], crop: '#b9cbdc' },
};
export const seasonOf = (month) => (month < 2 || month === 11 ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn');

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash = (x, y) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const segDist = (px, py, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
};

/** Signed-ish distance to the pond edge: below 1 is water. */
export const pondAt = (L, x, y) => Math.hypot((x - L.pond.x) / L.pond.rx, (y - L.pond.y) / L.pond.ry) + (noise(x / 14, y / 14) - 0.5) * 0.28;

export function drawGround(w, h, L, seasonName) {
  const S = SEASONS[seasonName], winter = seasonName === 'winter';
  const c = make(w, h), x = c.getContext('2d'), rand = rng(7);
  const px = (i, j, col, ww = 1, hh = 1) => { x.fillStyle = col; x.fillRect(i, j, ww, hh); };
  const path = winter ? ['#cdbfa8', '#dccfb8', '#b7a78e'] : ['#d9b577', '#e6c78b', '#b98f56'];
  const water = winter ? ['#a9d3ec', '#bfe2f5', '#8cbfe0'] : ['#4aa3df', '#5fb6ea', '#3b8ccc'];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = noise(i / 22, j / 22), d = hash(i, j);
    let col = S.grass[n + (d - 0.5) * 0.12 > 0.6 ? 2 : n + (d - 0.5) * 0.12 < 0.34 ? 1 : 0];
    let pd = 99;
    for (const [a, b] of L.paths) pd = Math.min(pd, segDist(i, j, a, b));
    pd = Math.min(pd, Math.hypot(i - L.fire.x, (j - L.fire.y) * 1.35) - 17);
    pd += (noise(i / 5, j / 5) - 0.5) * 3.5;
    if (pd < 6) col = pd > 4.8 ? path[2] : d > 0.93 ? path[2] : d > 0.8 ? path[1] : path[0];
    const p = pondAt(L, i, j);
    if (p < 1.16) col = p < 1 ? (p > 0.94 ? water[2] : noise(i / 9, j / 4) > 0.62 ? water[1] : water[0]) : p < 1.04 ? '#8a6b43' : winter ? '#e9ddc8' : '#ecd9a0';
    px(i, j, col);
  }
  const plain = (i, j, m = 10) => pondAt(L, i, j) > 1.25 && L.paths.every(([a, b]) => segDist(i, j, a, b) > m)
    && Math.hypot(i - L.fire.x, j - L.fire.y) > 26 && !(Math.abs(i - L.garden.x) < 28 && Math.abs(j - L.garden.y) < 18);
  // Football pitch lines
  const P = L.pitch, line = winter ? '#b9cbdf' : 'rgba(255,255,255,.65)';
  x.strokeStyle = line; x.lineWidth = 1;
  x.strokeRect(P.x - 38.5, P.y - 17.5, 77, 35);
  px(P.x, P.y - 17, line, 1, 35);
  for (let a = 0; a < 40; a++) px(Math.round(P.x + Math.cos(a / 6.37) * 8), Math.round(P.y + Math.sin(a / 6.37) * 6), line);
  // Tufts and flowers
  for (let k = 0; k < (w * h) / 170; k++) {
    const i = Math.floor(rand() * w), j = Math.floor(rand() * h);
    if (!plain(i, j)) continue;
    px(i, j, S.grass[3], 1, 2); px(i + 2, j, S.grass[3], 1, 2); px(i + 1, j + 1, S.grass[3]);
  }
  for (let k = 0; S.flowers.length && k < (w * h) / 900; k++) {
    const i = Math.floor(rand() * w), j = Math.floor(rand() * h);
    if (!plain(i, j)) continue;
    const f = S.flowers[Math.floor(noise(i / 40, j / 40) * 1.6 * S.flowers.length) % S.flowers.length];
    px(i - 1, j, f, 3, 1); px(i, j - 1, f, 1, 3); px(i, j, '#ffe9a0'); px(i, j + 2, S.grass[3]);
  }
  // Garden beds
  const G = L.garden;
  for (let row = 0; row < 3; row++) {
    const y = G.y - 13 + row * 10;
    px(G.x - 22, y, '#7a4e2f', 44, 7); px(G.x - 22, y, '#94623c', 44, 1); px(G.x - 22, y + 6, '#5b3823', 44, 1);
    for (let i = 0; i < 6; i++) {
      const cx = G.x - 19 + i * 7;
      if (winter) { px(cx, y + 1, '#f2f7fd', 4, 2); continue; }
      px(cx, y - 1, '#3f8f3f', 1, 4); px(cx + 2, y - 2, '#5fb04a', 1, 5); px(cx + 1, y, '#3f8f3f', 1, 3);
      if (row !== 1) px(cx + 1, y - 3, S.crop, 2, 2);
    }
  }
  return c;
}

export function tree(kind, seasonName, seed) {
  const pine = kind === 'pine';
  // Pines stay green through autumn.
  const S = pine && seasonName === 'autumn' ? { leaf: ['#3f7d4a', '#558f52', '#7aa85c', '#2b5a3c'] } : SEASONS[seasonName];
  const c = make(34, 42), x = c.getContext('2d'), rand = rng(seed);
  const winter = seasonName === 'winter', out = mix(S.leaf[3], '#1c1030', 0.4);
  const px = (i, j, col, w = 1, h = 1) => { x.fillStyle = col; x.fillRect(i, j, w, h); };
  px(14, 30, '#3a2233', 6, 11); px(15, 30, '#8a5a35', 3, 10); px(17, 30, '#6b4226', 2, 10);
  const g = new Map(), set = (i, j, v) => g.set(i + j * 64, v), get = (i, j) => g.get(i + j * 64);
  if (pine) {
    for (let t = 0; t < 3; t++) for (let j = 0; j < 13; j++) {
      const half = 2 + j * (0.55 + t * 0.12);
      for (let i = -Math.floor(half); i <= half; i++) set(17 + i, 3 + t * 8 + j, j > 10 ? 3 : i < -half * 0.2 ? 1 : 0);
      if (winter && j < 5) for (let i = -Math.floor(half); i <= half; i++) if (rand() > j * 0.14) set(17 + i, 3 + t * 8 + j, 2);
    }
  } else {
    const blobs = [[17, 12, 10], [9, 18, 8], [25, 18, 8], [17, 22, 10]];
    for (const [bx, by, br] of blobs) for (let j = -br; j <= br; j++) for (let i = -br; i <= br; i++) {
      if (i * i + j * j > br * br + rand() * 6 - 3) continue;
      const lit = (-i * 0.5 - j) / br + (rand() - 0.5) * 0.35;
      set(bx + i, by + j, lit > 0.72 ? 2 : lit > 0.1 ? 1 : lit > -0.55 ? 0 : 3);
    }
  }
  for (const [k, v] of g) {
    const i = k % 64, j = (k - i) / 64;
    const edge = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => get(i + a, j + b) === undefined);
    let col = edge ? out : S.leaf[v];
    if (!edge && S.blossom && !pine && seed % 2 && rand() > 0.72) col = S.blossom;
    px(i, j, col);
  }
  return c;
}

const K = '#3a2233';
function brush(w, h) {
  const c = make(w, h), x = c.getContext('2d');
  return [c, (i, j, ww, hh, col) => { x.fillStyle = col; x.fillRect(i, j, ww, hh); }];
}
function roof(r, x0, y0, w, h, inset, cols, snow) {
  for (let j = 0; j < h; j++) {
    const s = Math.round(inset * (1 - j / (h - 1)));
    r(x0 + s - 1, y0 + j, w - s * 2 + 2, 1, K);
    r(x0 + s, y0 + j, w - s * 2, 1, j % 5 === 4 ? cols[1] : cols[0]);
    for (let i = x0 + s + ((Math.floor(j / 5) % 2) * 4) + 2; i < x0 + w - s; i += 8) if (j % 5 !== 4) r(i, y0 + j, 1, 1, cols[1]);
    if (j % 5 === 0) r(x0 + s + 1, y0 + j, w - s * 2 - 2, 1, cols[2]);
    if (snow && j < h * 0.55) for (let i = x0 + s; i < x0 + w - s; i++) if (j < h * 0.3 + noise(i / 5, 3) * h * 0.4) r(i, y0 + j, 1, 1, j < 2 ? '#ffffff' : '#edf4fc');
  }
  r(x0 + inset - 1, y0 - 1, w - inset * 2 + 2, 1, K);
  r(x0 - 1, y0 + h, w + 2, 1, K);
}
function windowAt(r, x, y, lit, w = 12, h = 11) {
  r(x - 1, y - 1, w + 2, h + 2, K); r(x, y, w, h, '#fff3d6');
  r(x + 1, y + 1, w - 2, h - 2, lit ? '#ffd766' : '#8fd0ee');
  if (lit) r(x + 2, y + 2, w - 5, h - 6, '#fff0a8'); else { r(x + 2, y + 2, 2, 3, '#d9f3ff'); r(x + 4, y + 2, 1, 1, '#d9f3ff'); }
  r(x + w / 2 - 0.5 | 0, y, 1, h, '#fff3d6'); r(x, y + (h >> 1), w, 1, '#fff3d6');
  r(x - 2, y + h + 1, w + 4, 2, K); r(x - 1, y + h + 1, w + 2, 1, '#b5713d');
}
export function house(lit, snow) {
  const [c, r] = brush(88, 76);
  r(62, 4, 11, 20, K); r(63, 5, 9, 19, '#b0584a'); r(63, 9, 9, 1, '#8b3f38'); r(63, 14, 9, 1, '#8b3f38'); r(61, 3, 13, 3, K); r(62, 4, 11, 1, snow ? '#fff' : '#d47a62');
  r(9, 37, 70, 37, K); r(10, 37, 68, 36, '#f7e2b8');
  for (let j = 42; j < 72; j += 5) r(10, j, 68, 1, '#e6c992');
  r(10, 37, 68, 3, '#cda56c'); r(10, 69, 68, 4, '#a9836a'); for (let i = 12; i < 78; i += 7) r(i, 70, 1, 3, '#86634f');
  r(10, 40, 3, 29, '#a8693a'); r(75, 40, 3, 29, '#8a5330');
  roof(r, 4, 12, 80, 26, 14, ['#d8503f', '#a83436', '#f07a58'], snow);
  windowAt(r, 18, 46, lit); windowAt(r, 58, 46, lit);
  for (const x of [17, 57]) { r(x, 60, 14, 4, K); r(x + 1, 61, 12, 3, '#9a5f36'); for (let i = 0; i < 4; i++) { r(x + 1 + i * 3, 58, 3, 3, snow ? '#f4f9ff' : ['#ff7fae', '#ffd84a', '#ffffff', '#ff7fae'][i]); } }
  r(36, 45, 17, 29, K); r(37, 46, 15, 28, '#6f4326'); r(38, 47, 13, 26, '#a8653a'); r(42, 47, 1, 26, '#8a5030'); r(46, 47, 1, 26, '#8a5030');
  r(42, 50, 5, 5, K); r(43, 51, 3, 3, lit ? '#ffe58a' : '#8fd0ee'); r(48, 60, 2, 2, '#ffd84a');
  r(33, 74, 23, 2, K); r(34, 73, 21, 2, '#c9b8a4');
  r(34, 41, 21, 4, K); r(35, 41, 19, 3, snow ? '#fff' : '#5f9e55');
  return c;
}
export function school(lit, snow) {
  const [c, r] = brush(96, 80);
  r(7, 42, 82, 36, K); r(8, 42, 80, 35, '#cf7850');
  for (let j = 43; j < 77; j += 4) { r(8, j + 3, 80, 1, '#b5603f'); for (let i = 8 + ((j >> 2) % 2) * 4; i < 88; i += 8) r(i, j, 1, 3, '#b5603f'); }
  r(8, 42, 80, 3, '#f3e3c2'); r(8, 73, 80, 4, '#8f7f86');
  roof(r, 3, 24, 90, 18, 9, ['#4a6fa5', '#345380', '#6e93c6'], snow);
  // Bell tower with a clock
  r(37, 9, 22, 34, K); r(38, 10, 20, 33, '#f3e3c2'); r(38, 10, 2, 33, '#fff4dc'); r(56, 10, 2, 33, '#d8c49c');
  for (let j = 0; j < 9; j++) { r(47 - j * 1.3 | 0, 1 + j, 3 + j * 2.6 | 0, 1, K); if (j) r(48 - j * 1.3 | 0, 1 + j, 1 + j * 2.6 | 0, 1, snow && j < 6 ? '#fff' : '#4a6fa5'); }
  r(42, 14, 12, 12, K); r(43, 15, 10, 10, '#fff'); r(47, 17, 1, 4, K); r(47, 20, 4, 1, '#e5484d');
  r(43, 29, 10, 9, K); r(44, 30, 8, 8, '#7a5a48'); r(46, 31, 4, 4, '#ffcf3f'); r(45, 35, 6, 1, '#d99a1e');
  windowAt(r, 14, 51, lit, 10); windowAt(r, 28, 51, lit, 10); windowAt(r, 58, 51, lit, 10); windowAt(r, 73, 51, lit, 10);
  r(41, 50, 15, 28, K); r(42, 51, 13, 27, '#2f6f62'); r(48, 51, 1, 27, '#1f4f48'); r(43, 53, 4, 7, lit ? '#ffd766' : '#9adbe8'); r(50, 53, 4, 7, lit ? '#ffd766' : '#9adbe8'); r(46, 64, 1, 3, '#ffd84a'); r(50, 64, 1, 3, '#ffd84a');
  r(37, 78, 23, 2, K); r(38, 77, 21, 2, '#c9b8a4');
  return c;
}
export function board(snow) {
  const [c, r] = brush(40, 36);
  r(5, 8, 4, 28, K); r(6, 8, 2, 27, '#8a5a35'); r(31, 8, 4, 28, K); r(32, 8, 2, 27, '#8a5a35');
  r(1, 7, 38, 21, K); r(2, 8, 36, 19, '#a8693a'); r(4, 10, 32, 15, '#d9a869');
  r(6, 11, 8, 6, '#fff8e7'); r(7, 13, 6, 1, '#b9a98c'); r(7, 15, 4, 1, '#b9a98c'); r(16, 12, 7, 9, '#fff1a8'); r(17, 14, 5, 1, '#c9a94c'); r(17, 16, 5, 1, '#c9a94c'); r(17, 18, 3, 1, '#c9a94c');
  r(25, 11, 9, 7, '#cfe8ff'); r(26, 13, 7, 1, '#7fa8cc'); r(26, 15, 5, 1, '#7fa8cc'); r(7, 19, 6, 5, '#ffc9da'); r(26, 20, 7, 4, '#d3f0c0');
  for (const [i, j] of [[9, 11], [19, 12], [29, 11], [9, 19], [29, 20]]) r(i, j, 1, 1, '#e5484d');
  r(0, 3, 40, 5, K); r(1, 4, 38, 3, snow ? '#ffffff' : '#c4473c'); r(3, 1, 34, 3, K); r(4, 2, 32, 2, snow ? '#ffffff' : '#e0604c');
  return c;
}
export function busStop(snow) {
  const [c, r] = brush(38, 42);
  r(4, 6, 3, 36, K); r(5, 6, 1, 35, '#b9b6c6'); r(0, 0, 11, 11, K); r(1, 1, 9, 9, '#e5484d'); r(3, 3, 5, 4, '#fff'); r(3, 5, 5, 1, '#e5484d'); r(3, 7, 1, 1, '#fff'); r(7, 7, 1, 1, '#fff');
  r(13, 28, 25, 6, K); r(14, 29, 23, 4, '#b5713d'); r(14, 29, 23, 1, snow ? '#fff' : '#d9955a'); r(13, 20, 25, 6, K); r(14, 21, 23, 4, '#b5713d'); r(14, 21, 23, 1, snow ? '#fff' : '#d9955a');
  r(15, 25, 3, 16, K); r(33, 25, 3, 16, K); r(16, 26, 1, 14, '#6d6a7c'); r(34, 26, 1, 14, '#6d6a7c');
  return c;
}
export function table(snow) {
  const [c, r] = brush(40, 24);
  r(5, 12, 3, 11, K); r(32, 12, 3, 11, K);
  r(0, 3, 40, 12, K); r(1, 4, 38, 7, snow ? '#f4f9ff' : '#fff8e7'); r(1, 11, 38, 3, '#d9cdb5');
  for (let i = 1; i < 39; i += 6) { r(i, 4, 3, 7, snow ? '#e3edf8' : '#ff9aa8'); r(i, 11, 3, 3, '#d9707f'); }
  r(6, 3, 7, 5, K); r(7, 3, 5, 4, '#ffb7cf'); r(7, 3, 5, 1, '#fff'); r(9, 1, 1, 2, '#ffd84a');
  r(19, 5, 6, 4, K); r(20, 5, 4, 3, '#7ed06a'); r(29, 3, 4, 6, K); r(30, 4, 2, 4, '#7fd4ee');
  return c;
}
export function goal() {
  const [c, r] = brush(16, 26);
  for (let j = 3; j < 25; j += 3) r(2, j, 12, 1, 'rgba(255,255,255,.55)');
  for (let i = 2; i < 14; i += 3) r(i, 2, 1, 23, 'rgba(255,255,255,.55)');
  r(0, 0, 16, 3, K); r(1, 1, 14, 1, '#fff'); r(0, 0, 3, 26, K); r(1, 1, 1, 24, '#fff'); r(13, 0, 3, 26, K); r(14, 1, 1, 24, '#fff');
  return c;
}
export function lamp(lit) {
  const [c, r] = brush(9, 30);
  r(3, 9, 3, 21, K); r(4, 9, 1, 20, '#5c5a78'); r(2, 28, 5, 2, K);
  r(1, 1, 7, 9, K); r(2, 2, 5, 7, lit ? '#ffe27a' : '#cfe3ea'); if (lit) r(3, 3, 3, 4, '#fff8cf'); r(2, 0, 5, 1, K);
  return c;
}
function mirror(c) {
  const f = make(c.width, c.height), x = f.getContext('2d');
  x.scale(-1, 1); x.drawImage(c, -c.width, 0);
  return f;
}
// Animals are redrawn constantly, so keep each frame once painted.
const keep = (fn) => { const m = new Map(); return (...a) => { const k = a.map(Number).join(); if (!m.has(k)) m.set(k, fn(...a)); return m.get(k); }; };
export const chicken = keep((frame, flip) => {
  const [c, r] = brush(12, 11);
  const p = frame === 1 ? 2 : 0; // pecking
  r(1, 3, 8, 6, K); r(0, 2, 2, 4, K); r(2, 4, 6, 4, '#fff8e7'); r(1, 3, 1, 2, '#fff8e7'); r(3, 6, 3, 1, '#d9cdb5');
  r(7, 1 + p, 4, 5, K); r(8, 2 + p, 2, 3, '#fff8e7'); r(8, p, 2, 2, '#e5484d'); r(9, 3 + p, 1, 1, K); r(10, 4 + p, 2, 1, '#ffb52e');
  r(3, 9, 1, 2, '#d98a1e'); r(6, 9, 1, 2, '#d98a1e');
  return flip ? mirror(c) : c;
});
export const duck = keep((flip) => {
  const [c, r] = brush(12, 10);
  r(1, 4, 9, 5, K); r(2, 5, 7, 3, '#ffd84a'); r(1, 4, 1, 1, '#ffd84a'); r(3, 6, 4, 1, '#d99a1e'); r(6, 0, 5, 5, K); r(7, 1, 3, 4, '#ffd84a'); r(9, 2, 1, 1, K); r(10, 3, 2, 1, '#f08a24');
  return flip ? mirror(c) : c;
});
export const sheep = keep((frame, flip) => {
  const [c, r] = brush(20, 16), p = frame ? 3 : 0; // grazing
  r(4, 11, 3, 5, K); r(11, 11, 3, 5, K);
  r(2, 2, 13, 10, K); r(1, 4, 15, 6, K); r(3, 3, 11, 8, '#fffaf0'); r(2, 5, 13, 4, '#fffaf0'); r(3, 9, 11, 2, '#ddd3c4');
  for (const [i, j] of [[5, 4], [9, 5], [6, 7], [11, 7], [4, 8]]) r(i, j, 2, 1, '#ddd3c4');
  r(13, 3 + p, 6, 7, K); r(14, 4 + p, 4, 5, '#5c4a5e'); r(13, 3 + p, 4, 2, '#fffaf0'); r(16, 5 + p, 1, 2, '#fff');
  return flip ? mirror(c) : c;
});
export const cat = keep((tail) => {
  const [c, r] = brush(18, 13);
  r(3, 6, 11, 7, K); r(4, 7, 9, 5, '#e8923a'); r(6, 7, 1, 3, '#b9651f'); r(9, 7, 1, 3, '#b9651f');
  r(10, 2, 7, 7, K); r(10, 0, 2, 3, K); r(15, 0, 2, 3, K); r(11, 3, 5, 5, '#e8923a'); r(12, 5, 1, 1, K); r(14, 5, 1, 1, K); r(13, 6, 1, 1, '#ffb7cf');
  if (tail) { r(0, 3, 3, 8, K); r(1, 4, 1, 7, '#e8923a'); } else { r(0, 8, 4, 4, K); r(1, 9, 3, 2, '#e8923a'); }
  return c;
});
