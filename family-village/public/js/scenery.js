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
/** The family home: two brick gables with a set-back middle and a glazed porch. */
export function house(lit, snow) {
  const W = 136, BASE = 100, [c, r] = brush(W, 104);
  const brick = (i, j, [base, joint, hi]) => {
    const row = Math.floor(j / 3);
    if (j % 3 === 2 || (i + (row % 2) * 3) % 6 === 0) return joint;
    return hash(Math.floor((i + (row % 2) * 3) / 6), row) > 0.72 ? hi : base;
  };
  const OLD = ['#96503f', '#7d4236', '#a55c48'], NEW = ['#a9563f', '#8f4735', '#b96449'];
  const tile = (i, j, cols) => (j % 4 === 3 || (i + (Math.floor(j / 4) % 2) * 2) % 5 === 0 ? cols[1] : hash(i >> 2, j >> 2) > 0.7 ? cols[2] : cols[0]);
  const MOSS = ['#7d6a4c', '#655339', '#8b8350'], RED = ['#8d5646', '#744436', '#a06854'];

  // Middle roof, sloping down to the front: old tiles meeting the newer red ones
  for (let j = 14; j < 35; j++) for (let i = 20; i < 98; i++) {
    const edge = 22 + (34 - j) * 0.9;
    if (i < edge) continue;
    r(i, j, 1, 1, j === 14 ? K : snow && j < 24 + noise(i / 6, 9) * 9 ? (j < 17 ? '#ffffff' : '#edf4fc') : tile(i, j, i - j * 0.6 > 46 ? RED : MOSS));
  }
  // Middle wall, in shade as it sits further back
  for (let j = 36; j < BASE; j++) for (let i = 38; i < 68; i++) r(i, j, 1, 1, mix(brick(i, j, OLD), '#2a1840', j < 41 ? 0.42 : 0.14));
  r(36, 34, 32, 1, K); r(36, 35, 32, 2, '#efe9df'); r(36, 37, 32, 1, K);

  const gable = (x0, x1, top, eave, cols, trim) => {
    const mid = (x0 + x1) / 2, slope = (mid - x0 + 3) / (eave - top);
    for (let j = top; j < BASE; j++) {
      const half = j < eave ? (j - top) * slope : mid - x0;
      const a = Math.ceil(mid - half), z = Math.floor(mid + half);
      if (j >= eave) { r(x0 - 1, j, 1, 1, K); r(x1 + 1, j, 1, 1, K); }
      for (let i = a; i <= z; i++) if (i >= x0 && i <= x1) r(i, j, 1, 1, i > x1 - 2 && j > eave ? cols[1] : brick(i, j, cols));
    }
    // Roof edge: tile, then a pale verge against the brick
    for (let j = top - 3; j < eave + 1; j++) for (const d of [-1, 1]) {
      const x = Math.round(mid + d * (j - top + 3) * slope);
      const put = (o, w, col) => r(d < 0 ? x + o : x - o - w + 1, j, w, 1, col);
      put(-1, 1, K); put(0, 2, snow ? '#ffffff' : trim); put(2, 1, '#d9c8a4'); if (j > top + 2) put(3, 2, cols[1]);
    }
    r(Math.floor(mid) - 1, top - 4, 3, 1, K);
    r(x0 - 4, eave + 1, 5, 1, K); r(x1, eave + 1, 5, 1, K);
    for (const x of [x0 - 3, x1]) r(x, eave - 1, 4, 2, '#cfc6b4');
  };
  gable(4, 37, 19, 41, OLD, '#6b5c40');
  gable(69, 131, 5, 33, NEW, '#7b5a48');

  // White casement windows, all with tall narrow panes
  const win = (x, y, panes, pw, h) => {
    const w = panes * (pw + 1) + 1;
    r(x - 1, y - 1, w + 2, h + 2, K); r(x, y, w, h, '#ffffff');
    for (let n = 0; n < panes; n++) {
      const i = x + 1 + n * (pw + 1);
      r(i, y + 1, pw, h - 2, lit ? '#ffd261' : '#7fa9c4');
      if (lit) r(i, y + 1, pw, Math.floor(h / 3), '#ffe9a0'); else { r(i, y + 1, pw, 2, '#5f86a3'); r(i + 1, y + 4, 1, h - 8, '#c3e2f0'); }
    }
    r(x - 2, y + h, w + 4, 2, K); r(x - 1, y + h, w + 2, 1, '#f4f1ea');
  };
  win(10, 45, 4, 4, 13); win(10, 73, 4, 4, 15); win(46, 43, 3, 4, 12);
  win(83, 36, 4, 6, 15); win(82, 68, 4, 7, 19);

  // Drainpipe where the two halves meet
  r(66, 38, 2, 62, '#241a2c'); r(67, 38, 1, 62, '#4b4358');

  // Porch: tiled lean-to over a white glazed front
  for (let j = 60; j < 69; j++) { const o = Math.floor((68 - j) / 3); for (let i = 38 + o; i < 65; i++) r(i, j, 1, 1, snow && j < 65 ? '#f4f9ff' : tile(i, j, RED)); r(37 + o, j, 1, 1, K); }
  r(39, 59, 26, 1, K); r(36, 69, 29, 1, K);
  r(39, 70, 25, 30, K); r(40, 70, 23, 29, '#ffffff');
  const glass = lit ? '#ffd261' : '#8fbad2', shine = lit ? '#fff0b8' : '#cbe7f3';
  r(42, 72, 19, 4, glass); r(47, 72, 1, 4, '#ffffff'); r(54, 72, 1, 4, '#ffffff');
  r(42, 78, 6, 19, glass); r(43, 79, 1, 9, shine); r(59, 78, 2, 19, glass);
  r(50, 78, 8, 21, '#3a2233'); r(51, 79, 6, 20, '#3f6f78'); r(52, 81, 4, 7, glass); r(52, 81, 1, 5, shine); r(52, 91, 4, 5, '#345d66'); r(56, 89, 1, 2, '#ffd84a');
  r(37, 100, 29, 3, K); r(38, 100, 27, 2, '#cfc3b0'); r(38, 100, 27, 1, snow ? '#ffffff' : '#e3d8c6');

  // Aerial
  r(21, 6, 1, 10, '#4b4358'); r(14, 6, 14, 1, '#4b4358'); for (const x of [15, 18, 24, 27]) r(x, 4, 1, 4, '#4b4358');
  r(3, BASE, 35, 1, K); r(64, BASE, 69, 1, K);
  return c;
}
/** Tall pampas grass with cream plumes. */
export function pampas(snow) {
  const [c, r] = brush(38, 44), rand = rng(5);
  for (let n = 0; n < 60; n++) {
    const lean = (n / 59 - 0.5) * 30, len = 15 + rand() * 11, col = ['#5f7f3c', '#7d9a4a', '#97ae5c', '#48662f'][n % 4];
    for (let k = 0; k < len; k++) { const t = k / len; r(Math.round(19 + lean * 0.22 + lean * t * t * 0.62), Math.round(43 - k * (1 - t * 0.25)), 1, 1, snow && t > 0.75 ? '#edf4fc' : col); }
  }
  for (const [x, y, h] of [[9, 9, 11], [15, 3, 13], [21, 1, 13], [26, 6, 12], [31, 12, 10]]) {
    for (let j = y + h; j < 34; j++) r(Math.round(x + (19 - x) * ((j - y - h) / (34 - y - h)) * 0.7) + 1, j, 1, 1, '#b7a772');
    r(x, y, 3, h, '#c9b88c'); r(x - 1, y + 3, 5, h - 5, '#c9b88c'); r(x, y + 1, 2, h - 2, '#f3e8c8'); r(x - 1, y + 4, 2, h - 7, '#fff8e2'); r(x + 1, y - 1, 1, 2, '#f3e8c8');
  }
  return c;
}
/** A rounded evergreen with yellow-edged leaves. */
export function bush(snow) {
  const [c, r] = brush(26, 26), rand = rng(9);
  const inside = (i, j) => ((i - 13) / 12) ** 2 + ((j - 13) / 12) ** 2 < 1;
  for (let j = 0; j < 26; j++) for (let i = 0; i < 26; i++) {
    if (!inside(i, j)) continue;
    const edge = !inside(i - 1, j) || !inside(i + 1, j) || !inside(i, j - 1) || !inside(i, j + 1), v = rand();
    r(i, j, 1, 1, edge ? '#1f3528' : snow && j < 8 && v > 0.3 ? '#f4f9ff' : v > 0.72 ? '#d8d072' : v > 0.4 ? '#4f7d46' : j > 17 ? '#2b4d33' : '#3a6439');
  }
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
