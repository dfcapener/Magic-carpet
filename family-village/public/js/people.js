// Villagers, drawn pixel by pixel from their saved look. No image files.

export const W = 20, H = 30; // sprite size; feet stand on the bottom row
const OUT = '#3a2233';

export const make = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
};
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
/** Mix a hex colour towards another by t (0..1). */
export const mix = (a, b, t) => {
  const x = rgb(a), y = rgb(b);
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
};
const dark = (c, t = 0.28) => mix(c, '#2a1840', t);
const light = (c, t = 0.25) => mix(c, '#fff4d0', t);

/** A new dog's look: curly black, tan muzzle and legs. */
export const DOG = { size: 'dog', hair: 'curly', extra: 'none', skin: '#d8a273', hairColor: '#3b3436', shirt: '#d98f9a', trousers: '#4a4a6a' };

/** Empty rows above each kind of villager's head. */
export const headroom = (m) => ({ kid: 4, dog: 10 }[m.size] || 0);

const cache = new Map();

/**
 * dir: 'down' | 'up' | 'right' ('left' is flipped by the caller)
 * pose: 'stand' | 'walk1' | 'walk2' | 'cheer' | 'blink'
 */
export function person(m, dir = 'down', pose = 'stand', hat = false) {
  const key = [m.size, m.hair, m.extra, m.skin, m.hairColor, m.shirt, m.trousers, dir, pose, hat].join();
  let c = cache.get(key);
  if (!c) {
    if (cache.size > 1500) cache.clear();
    cache.set(key, (c = draw(m, dir, pose, hat)));
  }
  return c;
}

function draw(m, dir, pose, hat) {
  const g = Array.from({ length: H }, () => Array(W).fill(null));
  const r = (x, y, w, h, col) => {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (j >= 0 && j < H && i >= 0 && i < W) g[j][i] = col;
  };
  if (m.size === 'dog') { dog(r, m, dir, pose, hat); return paint(g, '#1d1420'); }
  const kid = m.size === 'kid';
  const side = dir === 'right', up = dir === 'up';
  const step = pose === 'walk1' ? 1 : pose === 'walk2' ? -1 : 0;
  const skin = m.skin, skinD = mix(m.skin, '#a03c3c', 0.25);
  const hair = m.hairColor, hairD = dark(hair), hairL = light(hair, 0.22);
  const shirt = m.shirt, shirtD = dark(shirt), shirtL = light(shirt);
  const tr = m.trousers, trD = dark(tr), shoe = '#5a3a2e';

  // Layout, measured up from the feet.
  const legH = kid ? 3 : 5, bodyH = kid ? 5 : 7;
  const legY = H - 2 - legH, bodyY = legY - bodyH, hy = bodyY - 9; // hy = top of head
  const bob = step ? 1 : 0;
  const hx = 5;

  // Legs
  if (side) {
    const s = step * 2;
    r(8 - s, legY, 3, legH, trD); r(8 - s, H - 2, 4, 1, dark(shoe));
    r(8 + s, legY, 3, legH, tr); r(8 + s, H - 2, 4, 1, shoe);
  } else {
    r(6, legY, 3, legH - (step > 0 ? 1 : 0), tr); r(11, legY, 3, legH - (step < 0 ? 1 : 0), tr);
    r(6, H - 2 - (step > 0 ? 1 : 0), 3, 1, shoe); r(11, H - 2 - (step < 0 ? 1 : 0), 3, 1, shoe);
    r(8, legY, 4, 1, trD);
  }

  // Body
  const by = bodyY + bob;
  if (side) {
    r(7, by, 6, bodyH, shirt); r(7, by, 2, bodyH, shirtD);
    const ax = 9 - step * 2;
    if (pose === 'cheer') { r(10, by - 4, 2, 5, shirtL); r(10, by - 5, 2, 1, skin); }
    else { r(ax, by + 1, 2, bodyH - 3, shirtL); r(ax, by + bodyH - 2, 2, 1, skin); }
  } else {
    r(6, by, 8, bodyH, shirt); r(6, by + bodyH - 1, 8, 1, shirtD);
    r(12, by, 2, bodyH, shirtD); r(7, by, 3, 1, shirtL);
    if (!up) r(9, by, 2, 1, skin);
    if (pose === 'cheer') {
      r(3, by - 3, 2, 5, shirtL); r(15, by - 3, 2, 5, shirtD); r(3, by - 5, 2, 2, skin); r(15, by - 5, 2, 2, skin);
    } else {
      const l = step > 0 ? 1 : 0, q = step < 0 ? 1 : 0;
      r(4, by + 1 - l, 2, bodyH - 3, shirtL); r(14, by + 1 - q, 2, bodyH - 3, shirtD);
      r(4, by + bodyH - 2 - l, 2, 1, skin); r(14, by + bodyH - 2 - q, 2, 1, skin);
    }
  }

  // Head
  const y = hy + bob;
  const bald = m.hair === 'none';
  const hc = bald ? skin : hair, hd = bald ? skinD : hairD, hl = bald ? light(skin, 0.4) : hairL;
  r(hx, y + 1, 10, 7, skin); r(hx + 1, y, 8, 9, skin); r(hx + 1, y + 8, 8, 1, skinD);
  if (up) {
    r(hx, y + 1, 10, 6, hc); r(hx + 1, y, 8, bald ? 8 : 9, hc); r(hx + 1, y + 7, 8, 1, hd); r(hx + 3, y + 1, 4, 1, hl);
  } else if (side) {
    r(hx, y + 1, 10, 2, hc); r(hx + 1, y, 8, 3, hc); r(hx, y + 1, 4, 6, hc); r(hx + 4, y + 3, 1, 1, hc); r(hx + 1, y + 7, 2, 1, hd);
    r(hx, y + 4, 1, 3, hd); r(hx + 4, y + 1, 4, 1, hl);
    r(hx + 4, y + 4, 1, 2, skinD); // ear
  } else {
    r(hx, y + 1, 10, 2, hc); r(hx + 1, y, 8, 2, hc); r(hx, y + 3, 1, 3, hc); r(hx + 9, y + 3, 1, 3, hd);
    if (!bald) { r(hx + 1, y + 3, 3, 1, hc); r(hx + 7, y + 3, 2, 1, hc); }
    r(hx + 2, y + 1, 4, 1, hl);
  }

  // Face
  const eye = '#2b1b33', blink = pose === 'blink', happy = pose === 'cheer';
  const eyeAt = (x) => {
    if (blink || happy) r(x, y + 5, 1, 1, eye); else { r(x, y + 4, 1, 2, eye); }
  };
  const blush = mix(skin, '#f0506a', 0.35);
  if (side) { eyeAt(hx + 7); r(hx + 6, y + 6, 1, 1, blush); } else if (!up) {
    eyeAt(hx + 3); eyeAt(hx + 6); r(hx + 2, y + 6, 1, 1, blush); r(hx + 7, y + 6, 1, 1, blush);
    if (happy) r(hx + 4, y + 7, 2, 1, '#a03c4a');
  }

  // Hairstyles sit on top of the short base
  switch (m.hair) {
    case 'long':
      if (up) { r(hx, y + 2, 10, 11, hair); r(hx + 1, y + 13, 8, 1, hairD); r(hx + 4, y + 3, 1, 9, hairD); r(hx + 3, y + 1, 4, 1, hairL); }
      else if (side) { r(hx - 1, y + 3, 4, 9, hair); r(hx - 1, y + 10, 4, 2, hairD); }
      else { r(hx - 1, y + 3, 2, 9, hair); r(hx + 9, y + 3, 2, 9, hairD); }
      break;
    case 'bun':
      r(side ? hx + 1 : hx + 3, y - 3, 4, 3, hair); r(side ? hx + 1 : hx + 3, y - 1, 4, 1, hairD);
      break;
    case 'ponytail':
      if (up) { r(hx + 3, y + 4, 4, 8, hairD); r(hx + 4, y + 4, 2, 9, hair); r(hx + 3, y + 3, 4, 1, shirtL); }
      else if (side) { r(hx - 2, y + 3, 2, 7, hair); r(hx - 3, y + 5, 1, 5, hairD); r(hx - 1, y + 2, 1, 2, shirtL); }
      else { r(hx + 10, y + 3, 2, 6, hairD); r(hx + 10, y + 2, 1, 2, shirtL); }
      break;
    case 'curly':
      for (const [x, yy, c] of [[-1, 1, hair], [1, -1, hair], [4, -2, hairL], [7, -1, hair], [9, 1, hairD]]) r(hx + x, y + yy, 3 - (x === 9 ? 1 : 0), 3, c);
      r(hx - 1, y + 4, 2, 3, hair); if (!side) r(hx + 9, y + 4, 2, 3, hairD);
      if (!up && !side) r(hx + 1, y + 3, 8, 1, hair);
      break;
    case 'spiky':
      for (const x of [0, 3, 6]) { r(hx + x + 1, y - 2, 1, 2, hair); r(hx + x, y - 1, 3, 1, hair); }
      r(hx + 9, y, 1, 1, hairD);
      break;
    default:
  }

  // Extras
  if (m.extra === 'glasses' && !up) {
    const f = '#2b3a55', gl = '#d8f0ff';
    if (side) { r(hx + 6, y + 4, 3, 2, gl); r(hx + 6, y + 6, 3, 1, f); r(hx + 7, y + 4, 1, 2, eye); r(hx + 4, y + 4, 2, 1, f); } else {
      r(hx + 1, y + 4, 3, 3, gl); r(hx + 6, y + 4, 3, 3, gl); r(hx + 4, y + 4, 2, 1, f);
      r(hx + 1, y + 6, 3, 1, f); r(hx + 6, y + 6, 3, 1, f); r(hx + 2, y + 4, 1, 2, eye); r(hx + 7, y + 4, 1, 2, eye);
    }
  }
  if (m.extra === 'beard' && !up) {
    const b = bald ? '#6a4632' : hair, bd = dark(b);
    if (side) { r(hx + 4, y + 7, 6, 2, b); r(hx + 5, y + 9, 4, 1, bd); r(hx + 8, y + 6, 2, 1, b); } else {
      r(hx, y + 6, 1, 2, b); r(hx + 9, y + 6, 1, 2, bd); r(hx + 1, y + 7, 8, 2, b); r(hx + 2, y + 9, 6, 1, bd); r(hx + 4, y + 7, 2, 1, skinD);
    }
  }
  if (hat) {
    for (let i = 0; i < 5; i++) r(hx + 5 - Math.ceil((i + 1) / 2) - 0, y - 5 + i, 1 + i, 1, i % 2 ? '#ffd84a' : '#ee4b7a');
    r(hx + 4, y - 6, 2, 1, '#ffffff');
  } else if (m.extra === 'cap') {
    r(hx, y, 10, 3, shirt); r(hx + 1, y - 1, 8, 1, shirtL); r(hx, y + 2, 10, 1, shirtD);
    if (side) r(hx + 9, y + 2, 4, 1, shirtD); else if (!up) r(hx + 1, y + 3, 8, 1, shirtD);
  } else if (m.extra === 'bow') {
    const b = '#ff5d8f', x = side ? hx + 1 : hx + 5;
    r(x, y - 2, 2, 3, b); r(x + 3, y - 2, 2, 3, b); r(x + 2, y - 1, 1, 1, '#c22f63');
  }

  return paint(g, OUT);
}

/** Dogs reuse the same looks: hairColor is the coat, skin the markings, shirt the harness. */
function dog(r, m, dir, pose, hat) {
  const coat = m.hairColor, curl = mix(coat, '#ffffff', 0.17), deep = mix(coat, '#120a18', 0.35), pale = mix(coat, '#ffffff', 0.68);
  const tan = m.skin, tanD = dark(tan, 0.2), band = m.shirt, black = '#1d1420';
  const step = pose === 'walk1' ? 1 : pose === 'walk2' ? -1 : 0, happy = pose === 'cheer', shut = pose === 'blink' || pose === 'sleep';
  const curls = (list) => list.forEach(([x, y, c = curl]) => r(x, y, 2, 1, c));
  let hx, hy; // top middle of the head, for hats
  if (pose === 'sleep') {
    r(4, 21, 12, 7, coat); r(3, 23, 14, 5, coat); r(6, 20, 8, 1, coat); r(3, 27, 14, 2, deep);
    curls([[6, 21], [10, 22], [13, 24], [8, 24], [5, 24]]);
    r(9, 22, 7, 6, coat); r(8, 23, 3, 5, pale); r(8, 23, 1, 5, coat); r(12, 25, 5, 3, tan); r(16, 25, 1, 1, black); r(13, 24, 2, 1, tanD); // nose on tail
    r(3, 26, 7, 2, curl); hx = 12; hy = 22;
  } else if (dir === 'right') {
    const s = step * 2, up = happy || step > 0 ? 15 : 16;
    r(5 - s, 24, 2, 5, tanD); r(12 - s, 24, 2, 5, tanD); r(4 + s, 24, 3, 5, tan); r(11 + s, 24, 3, 5, tan);
    r(4, 18, 10, 6, coat); r(5, 17, 8, 1, coat); r(4, 23, 10, 2, deep); r(4, 22, 3, 3, coat);
    curls([[5, 18], [7, 20], [5, 22]]);
    r(1, up, 2, 4, coat); r(2, 18, 2, 2, coat); r(1, up, 1, 1, curl);
    r(13, 20, 2, 3, pale); r(9, 17, 2, 7, band); r(9, 23, 2, 1, dark(band));
    r(10, 11, 7, 8, coat); r(11, 10, 5, 1, coat); curls([[11, 10], [14, 11], [12, 12]]);
    r(14, 15, 5, 3, tan); r(14, 17, 4, 1, tanD); r(18, 15, 1, 1, black); r(15, 13, 2, 1, tan);
    if (shut) r(15, 14, 2, 1, black); else { r(15, 14, 1, 1, '#ffffff'); r(16, 14, 1, 1, black); }
    r(9, 13, 4, 6, deep); r(10, 14, 1, 5, pale); r(12, 14, 1, 4, coat);
    if (happy) r(16, 18, 2, 2, '#ff7f93');
    hx = 13; hy = 10;
  } else {
    const up = dir === 'up', l = step > 0 ? 1 : 0, q = step < 0 ? 1 : 0;
    r(6, 25, 3, 4 - l, up ? tanD : tan); r(11, 25, 3, 4 - q, up ? tanD : tan);
    r(6, 19, 8, 7, coat); r(6, 25, 8, 1, deep); r(6, 20, 8, 1, band);
    if (up) { curls([[7, 22], [11, 23]]); r(9, happy || step ? 17 : 18, 2, 6, curl); } else { r(8, 21, 4, 4, pale); r(11, 24, 1, 1, tan); r(9, 20, 2, 1, dark(band)); }
    r(5, 11, 10, 8, coat); r(6, 10, 8, 1, coat); curls([[6, 10], [10, 10], [8, 12], [12, 12], [5, 13]]);
    if (!up) {
      r(7, 16, 6, 3, tan); r(6, 17, 8, 1, tan); r(7, 18, 6, 1, tanD); r(9, 16, 2, 1, black); r(7, 13, 2, 1, tan); r(11, 13, 2, 1, tan);
      if (shut) { r(7, 15, 2, 1, black); r(11, 15, 2, 1, black); } else { r(7, 14, 1, 2, '#ffffff'); r(8, 14, 1, 2, black); r(12, 14, 1, 2, '#ffffff'); r(11, 14, 1, 2, black); }
      if (happy) r(9, 18, 2, 2, '#ff7f93');
    } else curls([[7, 15], [11, 16]]);
    r(3, 12, 3, 7, deep); r(14, 12, 3, 7, deep); r(4, 13, 1, 5, pale); r(15, 13, 1, 5, pale);
    hx = 10; hy = 10;
  }
  if (hat) { for (let i = 0; i < 4; i++) r(hx - 1 - (i >> 1), hy - 4 + i, 2 + (i >> 1) * 2, 1, i % 2 ? '#ffd84a' : '#ee4b7a'); r(hx - 1, hy - 5, 2, 1, '#ffffff'); } else if (m.extra === 'bow') { r(hx - 3, hy - 1, 2, 3, '#ff5d8f'); r(hx + 1, hy - 1, 2, 3, '#ff5d8f'); r(hx - 1, hy, 2, 1, '#c22f63'); }
}

/** Paint the pixels, then trace an outline round the whole shape. */
function paint(g, OUT) {
  const c = make(W, H), x = c.getContext('2d');
  const at = (i, j) => (j >= 0 && j < H && i >= 0 && i < W ? g[j][i] : null);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const col = at(i, j) || ((at(i - 1, j) || at(i + 1, j) || at(i, j - 1) || at(i, j + 1)) ? OUT : null);
    if (col) { x.fillStyle = col; x.fillRect(i, j, 1, 1); }
  }
  return c;
}

/** A head-and-shoulders canvas for menus. */
export function portrait(m, scale = 4) {
  const src = person(m), from = { kid: 6, dog: 9 }[m.size] ?? 2;
  const c = make(W * scale, 18 * scale), x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, from, W, 18, 0, 0, W * scale, 18 * scale);
  c.className = 'pix';
  return c;
}

// ---- 12x12 event icons ----------------------------------------------------
const INK = { k: '#3a2233', w: '#fff8e7', r: '#e5484d', R: '#a82c3f', b: '#3f7fd6', B: '#27508f', y: '#ffcf3f', Y: '#d99a1e', g: '#58b04a', G: '#357a37', n: '#a86b3c', N: '#6f4326', p: '#ff7fae', c: '#7fd4ee', s: '#b9b6c6' };
const ART = {
  school: ['............', '.kkkkk.kkkk.', 'kbbbbbkbbbbk', 'kbwwwbkbwwbk', 'kbwwwbkbwwbk', 'kbwwwbkbwwbk', 'kbwwwbkbwwbk', 'kbwwwbkbwwbk', 'kbbbbbkbbbbk', '.kkkkkBkkkk.', '.....kkk....', '............'],
  work: ['............', '....kkkk....', '...kk..kk...', '.kkkkkkkkkk.', 'knnnnnnnnnnk', 'knnnnnnnnnnk', 'kNNNNyyNNNNk', 'knnnnyynnnnk', 'knnnnnnnnnnk', 'kNNNNNNNNNNk', '.kkkkkkkkkk.', '............'],
  sport: ['...kkkkkk...', '..kwwkkwwk..', '.kwwkkkkwwk.', 'kwwwwkkwwwwk', 'kkwwwwwwwwkk', 'kkkwwwwwwkkk', 'kkkwwwwwwkkk', 'kkwwwkkwwwkk', 'kwwwkkkkwwwk', '.kwwkkkkwwk.', '..kwwkkwwk..', '...kkkkkk...'],
  swim: ['............', '.......kkk..', '......kyykrr', '..kk..kyyyk.', '.kyykkyyyk..', '.kyyyyyyyyk.', '..kyyYYyyyk.', '.cc.yyyyycc.', 'cbbccbbccbbc', 'bbbbbbbbbbbb', 'bcbbbcbbbcbb', '.bbbbbbbbbb.'],
  club: ['.....kkkkkk.', '.....kpppppk', '.....kpppppk', '.....kkkkkpk', '.....kpk.kpk', '.....kpk.kpk', '.....kpk.kpk', '..kkkkpkkkpk', '.krrrpkrrrpk', '.krrrrkrrrrk', '.krrrkkrrrk.', '..kkk..kkk..'],
  food: ['..w..w..w...', '...w..w..w..', '..w..w..w...', '............', 'kkkkkkkkkkkk', 'kyyryygyyryk', 'krrrrrrrrrrk', 'krrwrrrrrrrk', '.krrrrrrrrk.', '..kRRRRRRk..', '...kkkkkk...', '............'],
  party: ['.....yk.....', '....kkkk....', '....krrk....', '...kyyyyk...', '...krrrrk...', '..kyyyyyyk..', '..krrrrrrk..', '.kyyyyyyyyk.', '.krrrrrrrrk.', 'kwpwpwpwpwpk', '.kkkkkkkkkk.', '............'],
  birthday: ['..y..y..y...', '..r..b..g...', '..w..w..w...', '.kkkkkkkkkk.', 'kppppppppppk', 'kwppwwppwwpk', 'kwwwwwwwwwwk', 'knnnnnnnnnnk', 'kppppppppppk', 'knnnnnnnnnnk', '.kkkkkkkkkk.', '............'],
  health: ['............', '..kkk..kkk..', '.krrrkkrrrk.', 'krrrrrrrrrrk', 'krrrrwwrrrrk', 'krrwwwwwwrrk', '.krwwwwwwrk.', '..krrwwrrk..', '...krwwrk...', '....krrk....', '.....kk.....', '............'],
  trip: ['............', '.kkkkkkkkkk.', 'kyyyyyyyyyyk', 'kckcckcckcck', 'kckcckcckcck', 'kyyyyyyyyyyk', 'krrrrrrrrrrk', 'kyyyyyyyyywk', 'kYkkYYYYkkYk', '.kssk..kssk.', '..kk....kk..', '............'],
  walk: ['............', '...kk..kk...', '..knnkknnk..', '..knnkknnk..', 'kk.kk..kk.kk', 'knk..kk..knk', 'knk.knnk.knk', '.k.knnnnk.k.', '..knnnnnnk..', '..knnnnnnk..', '...kkkkkk...', '............'],
  home: ['.....kk.....', '....krrk....', '...krrrrk...', '..krrrrrrk..', '.krrrrrrrrk.', 'kkkkkkkkkkkk', '.kwwwwwwwwk.', '.kwccwnnwwk.', '.kwccwnnwwk.', '.kwwwwnnwwk.', '.kkkkkkkkkk.', '............'],
  other: ['.....kk.....', '....kyyk....', '....kyyk....', 'kkkkyyyykkkk', 'kyyyywyyyyYk', '.kyyyyyyyYk.', '..kyyyyyYk..', '..kyyyyyYk..', '.kyyyYYyyYk.', '.kyYkkkkYYk.', '..kk....kk..', '............'],
};
const icons = new Map();
export function icon(kind) {
  if (!icons.has(kind)) {
    const c = make(12, 12), x = c.getContext('2d');
    (ART[kind] || ART.other).forEach((row, j) => [...row].forEach((ch, i) => { if (INK[ch]) { x.fillStyle = INK[ch]; x.fillRect(i, j, 1, 1); } }));
    icons.set(kind, c);
  }
  return icons.get(kind);
}
export function iconImg(kind, px = 24) {
  const c = make(12, 12);
  c.getContext('2d').drawImage(icon(kind), 0, 0);
  c.className = 'pix';
  c.style.width = c.style.height = px + 'px';
  return c;
}
