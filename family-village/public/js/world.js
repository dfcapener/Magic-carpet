// The living village: lays out the map, moves everyone about, and draws it.
import { person, icon, make, mix, headroom, W as PW, H as PH } from './people.js';
import * as Art from './scenery.js';

const CELL = 8;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 0 = full day, 1 = deep night. Follows the length of a UK day. */
export function darkness(d) {
  const day = (Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - Date.UTC(d.getFullYear(), 0, 0)) / 864e5;
  const half = 6.1 + 2.2 * Math.sin(((day - 81) / 365) * Math.PI * 2);
  const offset = d.getTimezoneOffset() < new Date(d.getFullYear(), 0, 1).getTimezoneOffset() ? 13 : 12.1;
  const h = d.getHours() + d.getMinutes() / 60;
  return clamp((Math.abs(h - offset) - half) / 1.3 + 0.35, 0, 1);
}

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.people = [];
    this.bits = []; // particles
    this.t = 0;
    this.now = new Date();
    this.season = '';
  }

  /** Fit the village to the screen. `foot` is CSS px hidden by the bottom bar. */
  resize(cssW, cssH, dpr, foot) {
    const tall = cssH > cssW * 1.05;
    const fit = tall ? Math.min(cssW / 235, cssH / 505) : Math.min(cssW / 390, cssH / 262);
    // Whole device pixels per art pixel keeps every pixel square.
    const s = Math.max(1, Math.round(fit * dpr - 0.15));
    this.scale = s / dpr;
    this.w = Math.ceil(cssW / this.scale);
    this.h = Math.ceil(cssH / this.scale);
    this.canvas.width = this.w; this.canvas.height = this.h;
    this.canvas.style.width = this.w * this.scale + 'px';
    this.canvas.style.height = this.h * this.scale + 'px';
    this.tall = tall;
    this.foot = foot / this.scale;
    this.layout();
  }

  layout() {
    const { w, tall } = this, h = this.h - this.foot;
    // Laid out like a real plot, from the bottom of the screen up: road,
    // pavement, drive, house, then the back garden running up to the trees.
    // B is the last visible row; the house front always sits just behind the pavement.
    const p = (x, y) => ({ x: Math.round(x), y: Math.round(y) });
    const B = Math.round(h), front = B - (tall ? 54 : Math.round(clamp(h * 0.24, 54, 74))), back = front - 88, walk = B - 34;
    let L;
    if (tall) {
      // Narrow screens: the school goes on the lane beyond the garden.
      const lane = 197, g = lane + 8;
      L = {
        house: p(w / 2, front), school: p(w - 58, lane - 9), garden: p(32, lane - 26), field: p(76, lane - 50),
        pitch: p(60, g + 22), pond: p(w - 50, g + 24), fire: p(54, back - 32), table: p(w - 54, back - 28), palm: p(w / 2 + 11, g + 46),
        board: p(30, walk - 3), bus: p(w - 40, walk), hedge: { x: [6, w - 7], from: lane + 8, to: front + 8 },
        shrubs: [p(17, back + 28), p(w - 18, back + 34), p(17, back + 48)],
        paths: [[p(-10, lane), p(w + 10, lane)], [p(w / 2 - 8, lane), p(w / 2 - 8, back)], [p(28, back), p(28, walk)], [p(w - 28, back), p(w - 28, walk)], [p(28, back), p(w - 28, back)]],
      };
      L.pond.rx = 36; L.pond.ry = 18;
    } else {
      // Wide screens: the school is next door along the street.
      const x0 = 8, x1 = w - 118, mid = (x0 + x1) / 2, g = 34;
      L = {
        house: p(mid, front), school: p(w - 60, front), garden: p(x0 + 32, back - 6), field: p(w - 54, (g + back) / 2 + 2),
        pitch: p(mid, g + (back - g) * 0.52), pond: p(x1 - 46, g + (back - g) * 0.72), fire: p((mid + 68 + x1) / 2, front - 42), table: p((mid - 68 + x0) / 2 + 4, front - 34), palm: p(mid + 60, g + (back - g) * 0.36),
        board: p(x0 + 28, walk - 3), bus: p(x1 - 14, walk), hedge: { x: [x0, x1], from: 26, to: front + 8 },
        shrubs: [p(x0 + 15, back + 34), p(x1 - 15, back + 28), p(x1 - 17, front + 2), p(x0 + 14, front - 2)],
        paths: [[p(mid - 60, back - 3), p(mid - 78, back - 3)], [p(mid - 78, back - 3), p(mid - 78, walk)], [p(mid + 60, back - 3), p(mid + 78, back - 3)], [p(mid + 78, back - 3), p(mid + 78, walk)]],
        frontTree: p(mid - 86, walk - 2),
      };
      L.pond.rx = 34; L.pond.ry = Math.min(24, (back - g) * 0.3);
      L.paths.push([p(mid + 78, L.fire.y), L.fire], [p(L.school.x, front + 3), p(L.school.x, walk)]);
    }
    L.B = B;
    this.L = L;

    // Solid things, for walking round.
    this.solid = [
      [L.house.x - 68, L.house.y - 84, 136, 84], [L.house.x - 72, L.house.y - 2, 22, 7], [L.house.x + 56, L.house.y - 2, 16, 7],
      [L.school.x - 44, L.school.y - 62, 88, 61], [L.board.x - 20, L.board.y - 9, 40, 9],
      [L.fire.x - 8, L.fire.y - 7, 16, 12], [L.table.x - 20, L.table.y - 14, 40, 14], [L.bus.x - 8, L.bus.y - 10, 34, 10],
      [L.garden.x - 24, L.garden.y - 15, 48, 32], [L.pitch.x - 46, L.pitch.y - 14, 12, 24], [L.pitch.x + 34, L.pitch.y - 14, 12, 24],
      [L.palm.x - 4, L.palm.y - 5, 8, 6], ...L.shrubs.map((q) => [q.x - 8, q.y - 7, 16, 8]),
      ...L.hedge.x.map((x) => [x - 5, L.hedge.from, 10, L.hedge.to - L.hedge.from]),
    ];
    const rand = Art.rng(42);
    this.trees = L.frontTree ? [{ ...L.frontTree, kind: 'oak', seed: 1 }] : [];
    const clear = (x, y) => Art.pondAt(L, x, y) > 1.35
      && L.paths.every(([a, b]) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - a.x - dx * t, y - a.y - dy * t) > 17; })
      // Don't grow over a building or stand in front of one.
      && this.solid.every(([a, b, c, d]) => x < a - 16 || x > a + c + 16 || y < b - 26 || y > b + d + 36)
      && !(Math.abs(x - L.field.x) < 46 && y > L.field.y - 22 && y < L.field.y + 50)
      && !(Math.abs(x - L.pitch.x) < 52 && y > L.pitch.y - 22 && y < L.pitch.y + 56) && Math.hypot(x - L.fire.x, y - L.fire.y) > 34 && !(Math.abs(x - L.fire.x) < 26 && y > L.fire.y && y < L.fire.y + 62);
    for (let k = 0; k < 900 && this.trees.length < (w * h) / 1900; k++) {
      const x = Math.round(rand() * w), y = Math.round(22 + rand() * (tall ? 118 : x > L.hedge.x[1] ? back - 40 : 24));
      if (!clear(x, y) || this.trees.some((t) => Math.abs(t.x - x) < 17 && Math.abs(t.y - y) < 12)) continue;
      this.trees.push({ x, y, kind: rand() < 0.4 ? 'pine' : 'oak', seed: k % 6 });
    }
    this.lamps = [...(tall ? [{ x: L.house.x - 15, y: walk + 2 }] : [{ x: L.house.x + 88, y: walk + 2 }, { x: L.board.x + 28, y: walk + 2 }]), { x: L.school.x + (tall ? -54 : -46), y: tall ? L.school.y + 4 : walk + 2 }, { x: L.house.x - (tall ? 26 : 58), y: back - 1 }];
    this.car = { wait: 5, x: 0 };

    this.gw = Math.ceil(w / CELL); this.gh = Math.ceil(h / CELL);
    this.grid = new Uint8Array(this.gw * this.gh);
    for (let j = 0; j < this.gh; j++) for (let i = 0; i < this.gw; i++) {
      const x = i * CELL + 4, y = j * CELL + 4;
      this.grid[j * this.gw + i] = (i < 1 || i >= this.gw - 1 || y < 34 || y > B - 25 || Art.pondAt(L, x, y) < 1.12
        || this.solid.some(([a, b, c, d]) => x > a - 5 && x < a + c + 5 && y > b - 2 && y < b + d + 5)
        || this.trees.some((t) => Math.abs(t.x - x) < 8 && Math.abs(t.y - 1 - y) < 6)) ? 1 : 0;
    }
    const herd = (n, art, x, y, rx, ry, speed) => Array.from({ length: n }, (_, i) => ({ art, hx: x, hy: y, rx, ry, speed, x: x + (i - 1) * rx * 0.6, y: y + (i % 2) * 5, tx: 0, ty: 0, wait: 1 + i * 2, f: 0 }));
    this.critters = [
      ...herd(3, Art.chicken, L.garden.x + (tall ? 52 : 8), L.garden.y + (tall ? 10 : 24), tall ? 14 : 22, 4, 12),
      ...herd(3, Art.sheep, L.field.x, L.field.y, tall ? 18 : 30, 6, 7),
    ];
    for (const p of this.people) this.place(p);
    this.season = ''; // forces a repaint of the scenery
  }

  paint() {
    const name = Art.seasonOf(this.now.getMonth());
    const lit = darkness(this.now) > 0.3;
    if (name === this.season && lit === this.lit) return;
    if (name !== this.season) {
      this.ground = Art.drawGround(this.w, this.h, this.L, name);
      this.treeArt = {};
      for (const k of ['oak', 'pine']) for (let i = 0; i < 6; i++) this.treeArt[k + i] = Art.tree(k, name, i + 1);
    }
    const snow = name === 'winter';
    this.season = name; this.lit = lit;
    this.art = { house: Art.house(lit, snow), school: Art.school(lit, snow), board: Art.board(snow), pampas: Art.pampas(snow), bush: Art.bush(snow), palm: Art.palm(snow), shrubs: this.L.shrubs.map((_, i) => Art.shrub(name, i + 2)), bus: Art.busStop(snow), table: Art.table(snow), goal: Art.goal(), lamp: Art.lamp(lit) };
  }

  /** plans: [{ member, kind, soon, hat, asleep }] in family order. `soon` = not started yet. */
  setPlans(plans, now) {
    this.now = now;
    const old = new Map(this.people.map((p) => [p.member.id, p]));
    this.people = plans.map((plan, i) => {
      let p = old.get(plan.member.id);
      const spot = plan.asleep ? 'sleep' : plan.kind || '';
      if (!p) {
        p = { x: 0, y: 0, dir: 'down', flip: false, path: [], wait: 0, step: 0, hop: 0, seed: i * 1.7, spot: null };
        Object.assign(p, plan, { i });
        p.spot = spot;
        p.fresh = true;
      } else {
        Object.assign(p, plan, { i });
        if (p.spot !== spot) { p.spot = spot; p.arrived = false; p.wait = 0; p.path = []; }
      }
      return p;
    });
    for (const p of this.people) if (p.fresh) { p.fresh = false; this.place(p); }
  }

  spotFor(p) {
    const L = this.L, i = p.i, row = (b, dy, gap = 16) => ({ x: b.x + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap, y: b.y + dy });
    switch (p.spot) {
      case 'school': return { ...row(L.school, 13, 22), face: 'down' };
      case 'work': case 'trip': case 'health': return { x: L.bus.x + 4 - i * 13, y: L.bus.y + 7, face: 'down' };
      case 'sport': return { x: L.pitch.x - 20 + (i % 4) * 14, y: L.pitch.y + (i % 2 ? 8 : -4), face: 'right' };
      case 'swim': return { x: L.pond.x + (i % 2 ? 1 : -1) * (6 + i * 4), y: L.pond.y + 4 + (i % 3) * 4, face: 'down', wade: true };
      case 'food': case 'party': case 'birthday': return { x: L.table.x + ((i >> 1) % 2 ? 1 : -1) * (14 + (i >> 2) * 24), y: L.table.y + (i % 2 ? 25 : -13), face: i % 2 ? 'up' : 'down' };
      case 'club': return { x: L.fire.x + [-24, 24, 0][i % 3], y: L.fire.y + [8, 8, 24][i % 3] + Math.floor(i / 3) * 10, face: 'down' };
      case 'home': return { x: L.garden.x + (i % 2 ? 31 : -4 - i * 4), y: L.garden.y + (i % 2 ? 2 + i * 3 : -18), face: i % 2 ? 'right' : 'down', flip: true };
      case 'other': return { ...row(L.board, 12), face: 'up' };
      case 'sleep': {
        // People in a ring round the fire; dogs take the warm spot behind it.
        const dog = p.member.size === 'dog', kin = this.people.filter((q) => (q.member.size === 'dog') === dog);
        const at = Math.max(0, kin.indexOf(p));
        if (dog) return { x: L.fire.x + 1 + at * 22, y: L.fire.y - 30, face: 'right' };
        const a = Math.PI * (1.12 - (at / Math.max(1, kin.length)) * 1.3);
        return { x: L.fire.x + Math.cos(a) * 36, y: L.fire.y + 14 + Math.sin(a) * 16, face: 'down' };
      }
      default: return null;
    }
  }

  free(x, y) {
    let ci = clamp(Math.floor(x / CELL), 0, this.gw - 1), cj = clamp(Math.floor(y / CELL), 0, this.gh - 1);
    for (let r = 0; r < 40; r++) for (let j = cj - r; j <= cj + r; j++) for (let i = ci - r; i <= ci + r; i++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== r) continue;
      if (i >= 0 && j >= 0 && i < this.gw && j < this.gh && !this.grid[j * this.gw + i]) return [i, j];
    }
    return [ci, cj];
  }

  /** Shortest walkable route (breadth first; the map is tiny). */
  route(p, to) {
    const [si, sj] = this.free(p.x, p.y), [ti, tj] = this.free(to.x, to.y), { gw, gh, grid } = this;
    const from = new Int32Array(gw * gh).fill(-1), S = sj * gw + si, T = tj * gw + ti, q = [S];
    from[S] = S;
    for (let k = 0; k < q.length && from[T] < 0; k++) {
      const c = q[k], i = c % gw, j = (c - i) / gw;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
        const x = i + a, y = j + b, n = y * gw + x;
        if (x < 0 || y < 0 || x >= gw || y >= gh || grid[n] || from[n] >= 0) continue;
        if (a && b && (grid[j * gw + x] || grid[y * gw + i])) continue;
        from[n] = c; q.push(n);
      }
    }
    if (from[T] < 0) return [];
    const path = [];
    for (let c = T; c !== S; c = from[c]) path.unshift({ x: (c % gw) * CELL + 4, y: Math.floor(c / gw) * CELL + 5 });
    return path;
  }

  /** Put someone straight where they belong (first load, or a new screen size). */
  place(p) {
    const s = this.spotFor(p);
    if (s) { p.x = s.x; p.y = s.y; this.settle(p, s); } else {
      const L = this.L, [i, j] = p.i % 2 ? this.free(L.pitch.x - 30 + p.i * 18, L.pitch.y + 4) : this.free(L.house.x - 34 + p.i * 20, L.B - 30);
      p.x = i * CELL + 4; p.y = j * CELL + 5; p.arrived = false; p.wade = false;
    }
    p.path = [];
    p.wait = 1 + (p.i * 1.3) % 4;
  }
  settle(p, s) { p.arrived = true; p.dir = s.face; p.flip = !!s.flip; p.wade = !!s.wade; }

  wave(id) { const p = this.people.find((q) => q.member.id === id); if (p) { p.hop = 1.2; p.dir = 'down'; } }

  update(dt) {
    this.t += dt;
    for (const p of this.people) {
      p.hop = Math.max(0, p.hop - dt);
      if (p.hop > 0) continue;
      if (p.path.length) {
        const n = p.path[0], dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy), v = (p.spot && p.spot !== 'walk' ? 34 : p.member.size === 'dog' ? 30 : 22) * dt;
        p.step += dt * (p.spot ? 9 : 6.5);
        if (d <= v) { p.x = n.x; p.y = n.y; p.path.shift(); if (!p.path.length && p.goal) { this.settle(p, p.goal); p.goal = null; } } else { p.x += (dx / d) * v; p.y += (dy / d) * v; }
        if (d > 0.5) { if (Math.abs(dx) >= Math.abs(dy) * 0.9) { p.dir = 'right'; p.flip = dx < 0; } else { p.dir = dy < 0 ? 'up' : 'down'; p.flip = false; } }
        continue;
      }
      const s = this.spotFor(p);
      if (s && !p.arrived) { p.wade = false; p.path = this.route(p, s); p.path.push(s); p.goal = s; continue; }
      if (s) continue;
      p.wade = false;
      p.wait -= dt;
      if (p.wait > 0) continue;
      p.wait = 3 + Math.random() * 7;
      p.arrived = false;
      if (Math.random() < 0.3) { p.dir = Math.random() < 0.6 ? 'down' : 'right'; p.flip = Math.random() < 0.5; continue; }
      // Dogs would rather be wherever somebody else is.
      const walkers = this.people.filter((q) => q.member.size !== 'dog' && (p.spot !== 'walk' || q.spot === 'walk'));
      const pal = p.member.size === 'dog' && (p.spot === 'walk' || Math.random() < 0.65) && walkers[Math.floor(Math.random() * walkers.length)];
      if (pal) { p.wait = p.spot === 'walk' ? 0.4 : 1 + Math.random() * 4; p.path = this.route(p, { x: pal.x + (Math.random() < 0.5 ? -15 : 15), y: pal.y + 2 }); continue; }
      const L = this.L, near = [L.board, L.fire, L.house, L.school, L.pitch, L.table, L.garden, L.pond][Math.floor(Math.random() * 8)];
      p.path = this.route(p, { x: near.x + (Math.random() - 0.5) * 80, y: near.y + 12 + Math.random() * 20 }).slice(0, 40);
    }
    for (const c of this.critters) {
      const d = Math.hypot(c.tx - c.x, c.ty - c.y);
      if (c.wait > 0) {
        c.wait -= dt; c.f = Math.sin(this.t * 4 + c.hx + c.speed * c.x) > 0.6 ? 1 : 0;
        if (c.wait <= 0) { c.tx = clamp(c.hx + (Math.random() - 0.5) * 2 * c.rx, 10, this.w - 12); c.ty = c.hy + (Math.random() - 0.5) * 2 * c.ry; }
      } else if (d < 1) c.wait = 2 + Math.random() * 6;
      else { c.f = 0; c.x += ((c.tx - c.x) / d) * c.speed * dt; c.y += ((c.ty - c.y) / d) * c.speed * dt; c.flip = c.tx < c.x; }
    }
    // Now and then a car goes by.
    const c = this.car;
    if (c.dir) { c.x += c.dir * 55 * dt; if (c.x < -40 || c.x > this.w + 40) { c.dir = 0; c.wait = 12 + Math.random() * 25; } } else if (!calm.matches && (c.wait -= dt) < 0) { c.dir = Math.random() < 0.5 ? 1 : -1; c.x = c.dir > 0 ? -30 : this.w + 30; c.n = Math.floor(Math.random() * Art.CARS.length); }
    this.particles(dt);
  }

  particles(dt) {
    const add = (b) => { if (this.bits.length < 160) this.bits.push(b); };
    const often = (perSec) => Math.random() < perSec * dt;
    const L = this.L;
    if (!calm.matches) {
      if (this.season === 'winter' && often(16)) add({ x: Math.random() * this.w * 1.2, y: -2, vx: -5, vy: 14 + Math.random() * 8, life: 26, size: Math.random() < 0.25 ? 2 : 1, col: '#ffffff', sway: 6, over: 1 });
      if (this.season === 'autumn' && often(1.6)) add({ x: Math.random() * this.w * 1.3, y: -2, vx: -10, vy: 13, life: 26, size: 2, col: ['#ea9238', '#cf6a2c', '#ffc152'][Math.random() * 3 | 0], sway: 14, over: 1 });
      if (this.season === 'spring' && often(1.4)) add({ x: Math.random() * this.w * 1.3, y: -2, vx: -12, vy: 11, life: 28, size: 2, col: '#ffc4dc', sway: 12, over: 1 });
      if (this.season === 'summer' && darkness(this.now) > 0.5 && often(2)) add({ x: Math.random() * this.w, y: this.h * (0.3 + Math.random() * 0.5), vx: 4, vy: -3, life: 4, size: 1, col: '#f4ff8a', sway: 9, over: 1, glow: 1 });
      for (const p of this.people) {
        if (!p.arrived || p.path.length) continue;
        if (p.spot === 'club' && often(0.9)) add({ x: p.x + 5, y: p.y - 22, vx: 3, vy: -9, life: 2.2, note: 1, col: ['#ff7fae', '#5b8def', '#ffcf3f'][Math.random() * 3 | 0], sway: 8, over: 1 });
        if ((p.spot === 'party' || p.spot === 'birthday') && often(5)) add({ x: p.x + (Math.random() - 0.5) * 34, y: p.y - 40, vx: 0, vy: 16, life: 2.4, size: 2, col: ['#ff5d8f', '#ffcf3f', '#5b8def', '#58b04a'][Math.random() * 4 | 0], sway: 14, over: 1 });
      }
    }
    if ((this.lit || this.season === 'winter') && often(6)) add({ x: L.fire.x - 3 + Math.random() * 6, y: L.fire.y - 9, vx: 0, vy: -14, life: 1.3, size: 1, col: '#ffb52e', sway: 10, glow: 1, over: 1 });
    for (const b of this.bits) { b.life -= dt; b.age = (b.age || 0) + dt; b.x += (b.vx + (b.sway ? Math.sin(b.age * 2.4 + b.vy) * b.sway : 0)) * dt; b.y += b.vy * dt; }
    this.bits = this.bits.filter((b) => b.life > 0 && b.y < this.h);
  }

  draw() {
    this.paint();
    const { ctx: x, L, art, t } = this;
    x.drawImage(this.ground, 0, 0);
    // Water glints
    if (this.season !== 'winter') {
      for (let i = 0; i < 9; i++) {
        const gx = L.pond.x + Math.sin(i * 2.4) * L.pond.rx * 0.65, gy = L.pond.y + Math.cos(i * 1.9) * L.pond.ry * 0.6;
        if (Math.sin(t * 1.3 + i * 1.7) > 0.1) { x.fillStyle = 'rgba(255,255,255,.55)'; x.fillRect(Math.round(gx + Math.sin(t * 0.6 + i) * 2), Math.round(gy), 4, 1); }
      }
    }
    const list = [];
    const put = (img, px, py, base = py, shadow = 0) => list.push({ base, go: () => { if (shadow) this.shadow(px, py, shadow); x.drawImage(img, Math.round(px - img.width / 2), Math.round(py - img.height)); } });
    put(art.house, L.house.x, L.house.y + 4, L.house.y); put(art.pampas, L.house.x - 62, L.house.y + 6, L.house.y + 5, 9); put(art.bush, L.house.x + 65, L.house.y + 6, L.house.y + 5, 9);
    put(art.palm, L.palm.x, L.palm.y, L.palm.y, 9);
    L.shrubs.forEach((q, i) => put(art.shrubs[i], q.x, q.y, q.y, 8));
    if (this.car.dir) put(Art.car(this.car.n, this.car.dir < 0, Math.floor(this.car.x / 4) % 2 === 0, this.lit), this.car.x, L.B - 1, L.B); put(art.school, L.school.x, L.school.y); put(art.board, L.board.x, L.board.y);
    put(art.bus, L.bus.x + 10, L.bus.y); put(art.table, L.table.x, L.table.y, L.table.y - 2);
    put(art.goal, L.pitch.x - 40, L.pitch.y + 12); put(art.goal, L.pitch.x + 40, L.pitch.y + 12);
    for (const l of this.lamps) put(art.lamp, l.x, l.y);
    for (const tr of this.trees) {
      // Go see-through while someone is behind, so nobody gets lost.
      const hides = this.people.some((p) => p.y < tr.y && p.y > tr.y - 48 && Math.abs(p.x - tr.x) < 20);
      tr.a = clamp((tr.a ?? 1) + (hides ? -0.08 : 0.08), 0.35, 1);
      list.push({ base: tr.y, go: () => { this.shadow(tr.x, tr.y, 11); x.globalAlpha = tr.a; x.drawImage(this.treeArt[tr.kind + tr.seed], tr.x - 17, tr.y - 42); x.globalAlpha = 1; } });
    }
    for (const c of this.critters) put(c.art(c.f, c.flip), c.x, c.y, c.y, c.art === Art.sheep ? 7 : 4);
    list.push({ base: L.school.y + 1, go: () => x.drawImage(Art.cat(Math.sin(t * 2) > 0.3), L.school.x + 16, L.school.y - 68) });
    if (this.season !== 'winter') for (let i = 0; i < 2; i++) {
      const a = t * 0.16 + i * 2.6;
      put(Art.duck(Math.sin(a) > 0), L.pond.x + Math.cos(a) * L.pond.rx * 0.5, L.pond.y + Math.sin(a) * L.pond.ry * 0.45 + 3);
    }
    list.push({ base: L.fire.y, go: () => this.fire() });
    for (const p of this.people) list.push({ base: p.wade ? p.y - 4 : p.y, go: () => this.drawPerson(p) });
    list.sort((a, b) => a.base - b.base);
    for (const o of list) o.go();

    for (const b of this.bits) if (!b.glow) this.bit(b);
    this.night();
    for (const b of this.bits) if (b.glow) this.bit(b);
    // A group doing the same thing shares one bubble, over whoever is furthest back.
    const lead = new Map();
    for (const p of this.people) {
      const k = p.kind && p.arrived && !p.path.length ? p.spot : p.member.id;
      const g = lead.get(k);
      if (!g) lead.set(k, { p, x0: p.x, x1: p.x, y: p.y }); else { g.x0 = Math.min(g.x0, p.x); g.x1 = Math.max(g.x1, p.x); if (p.y < g.y) { g.y = p.y; g.p = p; } }
    }
    for (const g of lead.values()) this.bubble(g.p, (g.x0 + g.x1) / 2);
  }

  bit(b) {
    const { ctx: x } = this, i = Math.round(b.x), j = Math.round(b.y);
    x.fillStyle = b.col;
    if (b.note) { x.fillRect(i, j, 3, 2); x.fillRect(i + 2, j - 5, 1, 6); x.fillRect(i + 2, j - 5, 3, 2); return; }
    const s = b.size + (b.grow ? Math.floor(b.age) : 0);
    if (b.grow) x.globalAlpha = clamp(b.life / 3, 0, 1);
    x.fillRect(i, j, s, s);
    x.globalAlpha = 1;
  }

  shadow(px, py, r) {
    const { ctx: x } = this;
    x.fillStyle = 'rgba(40,24,64,.22)';
    px = Math.round(px); py = Math.round(py);
    x.fillRect(px - r, py - 2, r * 2, 2); x.fillRect(px - r + 2, py - 3, r * 2 - 4, 4);
  }

  fire() {
    const { ctx: x, L } = this, fx = L.fire.x, fy = L.fire.y;
    const r = (i, j, w, h, c) => { x.fillStyle = c; x.fillRect(fx + i, fy + j, w, h); };
    for (const [i, j] of [[-9, -3], [-7, 0], [-3, 2], [2, 2], [6, 0], [8, -3], [-7, -6], [5, -6]]) { r(i, j, 4, 3, '#3a2233'); r(i, j, 3, 2, '#a9a4b8'); }
    r(-6, -2, 12, 3, '#6b4226'); r(-4, -4, 9, 2, '#8a5a35');
    if (this.lit || this.season === 'winter') {
      const f = Math.floor(this.t * 7) % 3;
      r(-4, -8, 8, 6, '#e8502e'); r(-3 + f, -12, 3, 5, '#e8502e'); r(-3, -7, 6, 5, '#ff9a2e'); r(-1 - (f === 1 ? 1 : 0), -10, 3, 4, '#ff9a2e'); r(-1, -5, 3, 3, '#ffe27a');
    }
  }

  drawPerson(p) {
    const { ctx: x, t } = this, m = p.member, px = Math.round(p.x), py = Math.round(p.y);
    if (p.spot === 'sleep' && p.arrived && !p.path.length && p.hop <= 0) {
      if (m.size === 'dog') {
        this.shadow(px, py, 8);
        x.drawImage(person(m, 'right', 'sleep', p.hat), px - PW / 2, py - PH + (Math.sin(t * 1.5 + p.seed) > 0 ? 0 : 1));
        return;
      }
      const img = person(m, 'down', 'blink'), top = m.size === 'kid' ? 8 : 4, len = m.size === 'kid' ? 12 : 16;
      const r = (i, j, w, h, c) => { x.fillStyle = c; x.fillRect(px + i, py + j, w, h); };
      r(-9, -26, 18, 11, '#3a2233'); r(-8, -25, 16, 9, '#fff8e7');
      x.drawImage(img, 0, top - 1, PW, 14, px - PW / 2, py - 28, PW, 14);
      const breathe = Math.sin(t * 1.5 + p.seed) > 0 ? 1 : 0;
      r(-8, -16 - breathe, 16, len + breathe, '#3a2233'); r(-7, -15 - breathe, 14, len - 2 + breathe, m.shirt); r(-7, -15 - breathe, 14, 3, mix(m.shirt, '#ffffff', 0.55)); r(5, -12, 2, len - 5, mix(m.shirt, '#2a1840', 0.25));
      return;
    }
    const walking = p.path.length > 0;
    let pose = 'stand', lift = 0;
    if (p.hop > 0) { pose = 'cheer'; lift = Math.abs(Math.sin(p.hop * 7)) * 6; } else if (walking) pose = ['walk1', 'stand', 'walk2', 'stand'][Math.floor(p.step) % 4];
    else if ((p.spot === 'party' || p.spot === 'birthday') && p.arrived) { pose = Math.sin(t * 4 + p.seed) > 0 ? 'cheer' : 'stand'; lift = pose === 'cheer' ? 2 : 0; } else if (p.spot === 'club') lift = Math.sin(t * 5 + p.seed) > 0 ? 1 : 0;
    else if (Math.sin(t * 1.1 + p.seed * 3) > 0.985) pose = 'blink';
    const playing = p.spot === 'sport' && p.arrived && !walking && p.hop <= 0;
    if (playing) pose = Math.sin(t * 5 + p.seed) > 0.5 ? 'walk1' : 'stand';
    const img = person(m, p.hop > 0 ? 'down' : p.dir, pose, p.hat), rows = p.wade ? PH - (m.size === 'dog' ? 6 : 10) : PH;
    const y = py - rows - Math.round(lift) + 1;
    if (!p.wade) this.shadow(px, py, 6);
    x.save();
    if (p.flip && p.dir === 'right' && p.hop <= 0) { x.translate(px * 2, 0); x.scale(-1, 1); }
    x.drawImage(img, 0, 0, PW, rows, px - PW / 2, y, PW, rows);
    x.restore();
    if (p.wade) {
      const w = 8 + Math.round(Math.sin(t * 2 + p.seed) * 1.5);
      x.fillStyle = '#d9f3ff'; x.fillRect(px - w, py, w * 2, 1); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(px - w - 3, py + 2, w * 2 + 6, 1);
    }
    if (playing) {
      const a = (t * 1.3 + p.seed) % 1, bx = px + 9 + Math.sin(a * Math.PI) * 10, by = py - 5 - Math.sin(a * Math.PI) * 9;
      x.drawImage(icon('sport'), 0, 0, 12, 12, Math.round(bx), Math.round(by), 6, 6);
    }
  }

  bubble(p, cx) {
    const { ctx: x, t } = this, px = Math.round(cx);
    const top = Math.round(p.y) - (31 - headroom(p.member)) - (p.wade ? -10 : 0) - (p.hat ? 5 : 0);
    if (p.spot === 'sleep' && p.arrived) {
      for (let i = 0; i < 2; i++) {
        const a = (t * 0.45 + i * 0.5 + p.seed) % 1, zx = px + 7 + Math.round(a * 7), zy = Math.round(p.y - 26 - a * 14);
        x.globalAlpha = 1 - a; x.fillStyle = '#fff';
        x.fillRect(zx, zy, 4, 1); x.fillRect(zx + 2, zy + 1, 1, 1); x.fillRect(zx + 1, zy + 2, 1, 1); x.fillRect(zx, zy + 3, 4, 1);
        x.globalAlpha = 1;
      }
      return;
    }
    const { kind, soon } = p;
    if (!kind) return;
    const by = top - 20 + (Math.sin(t * 2.5 + p.seed) > 0 ? 1 : 0);
    x.fillStyle = '#3a2233'; x.fillRect(px - 8, by, 17, 18); x.fillRect(px - 9, by + 1, 19, 16); x.fillRect(px - 2, by + 18, 5, 2); x.fillRect(px - 1, by + 20, 3, 1);
    x.fillStyle = soon ? '#ffe27a' : '#fffaf0'; x.fillRect(px - 8, by + 1, 17, 16); x.fillRect(px - 1, by + 17, 3, 2);
    if (soon && t % 2 > 1.35) { x.fillStyle = '#d13b3f'; x.fillRect(px - 1, by + 3, 3, 8); x.fillRect(px - 1, by + 13, 3, 2); } else x.drawImage(icon(kind), px - 6, by + 3);
  }

  night() {
    const d = darkness(this.now), { ctx: x, L } = this;
    if (d <= 0) return;
    if (!this.dark || this.dark.width !== this.w || this.dark.height !== this.h) this.dark = make(this.w, this.h);
    const n = this.dark.getContext('2d');
    n.globalCompositeOperation = 'source-over';
    n.clearRect(0, 0, this.w, this.h);
    // Dusk leans purple, midnight leans blue.
    n.fillStyle = `rgba(${Math.round(66 - 48 * d)},${Math.round(34 - 8 * d)},${Math.round(92 - 8 * d)},${0.62 * d})`;
    n.fillRect(0, 0, this.w, this.h);
    const lights = [[L.fire.x, L.fire.y - 5, 62 + Math.sin(this.t * 9) * 1.5, 0.95], [L.house.x - 43, L.house.y - 30, 44, 0.75], [L.house.x, L.house.y - 18, 34, 0.8], [L.house.x + 43, L.house.y - 30, 44, 0.75], [L.school.x - 26, L.school.y - 22, 28, 0.6], [L.school.x + 26, L.school.y - 22, 28, 0.6], ...this.lamps.map((l) => [l.x, l.y - 24, 36, 0.8])];
    if (this.car.dir) lights.push([this.car.x + this.car.dir * 34, L.B - 9, 24, 0.7]);
    const soft = this.season === 'winter' ? 0.72 : 1; // snow glares otherwise
    if (this.lit) for (const [mode, target, col, k] of [['destination-out', n, '0,0,0', soft], ['lighter', x, '255,150,50', 0.2 * d]]) {
      if (target === x) x.drawImage(this.dark, 0, 0);
      target.globalCompositeOperation = mode;
      for (const [i, j, r, a] of lights) {
        const g = target.createRadialGradient(i, j, 0, i, j, r);
        g.addColorStop(0, `rgba(${col},${a * k})`); g.addColorStop(0.5, `rgba(${col},${a * k * 0.55})`); g.addColorStop(1, `rgba(${col},0)`);
        target.fillStyle = g; target.fillRect(i - r, j - r, r * 2, r * 2);
      }
      target.globalCompositeOperation = 'source-over';
    } else x.drawImage(this.dark, 0, 0);
  }
}
