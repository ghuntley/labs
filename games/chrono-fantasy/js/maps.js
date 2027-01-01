// Map layouts. Pure data plus a tiny builder, so collision and reachability
// can be tested without a browser. Coordinates are in tiles.
import { rng, noise } from './pix.js';

export const SOLID_TILES = new Set(['~', '#', ' ', 'W', 'w']);

class Builder {
  constructor(id, w, h, fill, o = {}) {
    Object.assign(this, { id, w, h, g: new Array(w * h).fill(fill), props: [], spawns: {}, seed: 7, solids: [], ...o });
    this.r = rng(this.seed * 101 + w);
  }
  in(x, y) { return x >= 0 && y >= 0 && x < this.w && y < this.h; }
  get(x, y) { return this.in(x, y) ? this.g[y * this.w + x] : ' '; }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (this.in(x, y)) this.g[y * this.w + x] = c; return this; }
  rect(x, y, w, h, c, only) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (!only || only.includes(this.get(i, j))) this.set(i, j, c); return this; }
  ell(cx, cy, rx, ry, c, rough = 0, only) {
    for (let j = Math.floor(cy - ry - 2); j <= cy + ry + 2; j++) for (let i = Math.floor(cx - rx - 2); i <= cx + rx + 2; i++) {
      const d = Math.hypot((i - cx) / rx, (j - cy) / ry) + (rough ? (noise(i / 3, j / 3, this.seed) - 0.5) * rough : 0);
      if (d <= 1 && (!only || only.includes(this.get(i, j)))) this.set(i, j, c);
    }
    return this;
  }
  path(pts, wd, c, only) {
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const [x0, y0, x1, y1] = pts.slice(k, k + 4), n = Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 2);
      for (let s = 0; s <= n; s++) {
        const x = x0 + (x1 - x0) * s / n, y = y0 + (y1 - y0) * s / n;
        for (let j = Math.floor(y - wd); j <= y + wd; j++) for (let i = Math.floor(x - wd); i <= x + wd; i++)
          if (Math.hypot(i - x, j - y) <= wd && (!only || only.includes(this.get(i, j)))) this.set(i, j, c);
      }
    }
    return this;
  }
  // prop at tile coords (anchor = bottom centre). foot defaults per kind.
  prop(k, x, y, o = {}) { this.props.push({ k, x, y, ...o }); return this; }
  block(x, y, w, h) { this.solids.push([x, y, w, h]); return this; }
  spawn(n, x, y, dir = 0) { this.spawns[n] = { x, y, dir }; return this; }
  scatter(k, n, area, o = {}, test) {
    const [x0, y0, x1, y1] = area; let tries = 0, made = 0;
    while (made < n && tries++ < n * 30) {
      const x = x0 + this.r() * (x1 - x0), y = y0 + this.r() * (y1 - y0), c = this.get(Math.floor(x), Math.floor(y));
      if (!(o.on ?? '.,').includes(c)) continue;
      if (test && !test(x, y)) continue;
      if (this.props.some(p => Math.hypot(p.x - x, p.y - y) < (o.gap ?? 2))) continue;
      if ((this.keep ?? []).some(([kx, ky, kr]) => Math.hypot(kx - x, ky - y) < kr)) continue;
      const kind = Array.isArray(k) ? k[Math.floor(this.r() * k.length)] : k;
      this.prop(kind, +x.toFixed(2), +y.toFixed(2), { v: Math.floor(this.r() * 4), ...o.p });
      made++;
    }
    return this;
  }
  // ring of trees on and along cliff tops / borders
  border(k, depth, gap = 2.2, skip) {
    for (let y = 1; y < this.h + 1; y += gap * 0.8) for (let x = 0; x < this.w + 1; x += gap) {
      const px = x + (this.r() - 0.5) * 1.4 + ((Math.round(y / gap) % 2) * gap) / 2, py = y + (this.r() - 0.5);
      const edge = Math.min(px, py, this.w - px, this.h - py);
      if (edge > depth + (noise(px / 5, py / 5, this.seed) - 0.5) * 3) continue;
      if (skip && skip(px, py)) continue;
      const kind = Array.isArray(k) ? k[Math.floor(this.r() * k.length)] : k;
      this.prop(kind, +px.toFixed(2), +py.toFixed(2), { v: Math.floor(this.r() * 4) });
    }
    return this;
  }
  // Trees standing on top of high ground, kept off the cliff faces.
  plateau(k, gap = 2.4, fill = 0.8) {
    for (let y = 1.5; y < this.h; y += gap * 0.75) for (let x = (Math.round(y) % 2) * gap / 2; x < this.w; x += gap) {
      const px = x + (this.r() - 0.5) * 1.2, py = y + (this.r() - 0.5) * 0.8;
      if (this.r() > fill) continue;
      let ok = true;
      for (let j = -1; j <= 3; j++) for (let i = -1; i <= 1; i++) { const tx = Math.floor(px + i), ty = Math.floor(py + j); if (this.in(tx, ty) && this.get(tx, ty) !== '#') ok = false; }
      if (ok) this.prop(Array.isArray(k) ? k[Math.floor(this.r() * k.length)] : k, +px.toFixed(2), +py.toFixed(2), { v: Math.floor(this.r() * 4), ghost: 1 });
    }
    return this;
  }
  grove(k, cx, cy, r, n, test) { return this.scatter(k, n, [cx - r, cy - r * 0.8, cx + r, cy + r * 0.8], { gap: 2.1 }, (x, y) => Math.hypot(x - cx, (y - cy) * 1.25) < r && (!test || test(x, y))); }
  done() { delete this.r; return this; }
}

// Footprints [w, h] in pixels for collision, by prop kind.
export const FOOT = {
  tree: [14, 8], bigtree: [40, 16], pine: [12, 8], bush: [18, 8], rock: [22, 10], house: [0, 0], lamp: [6, 4], post: [6, 4], barrel: [12, 8], crate: [14, 8],
  stall: [48, 16], well: [28, 12], sign: [8, 4], tent: [52, 20], snowman: [14, 6], pillar: [16, 8], statue: [22, 10], machine: [36, 16], dome: [84, 30],
  scrap: [28, 10], spire: [28, 10], skytower: [40, 18], aeon: [48, 16], farstep: [0, 0], castle: [196, 44], tower: [34, 16], throne: [30, 10], pew: [48, 10],
  candle: [8, 4], flowers: [8, 4], grave: [12, 6], banner: [6, 4], table: [28, 10], anvil: [18, 8], rubble: [0, 0], bones: [0, 0], console: [28, 10],
  obelisk: [18, 8], fire: [16, 8], bell: [44, 8], arch: [0, 0], fence: [48, 6], reeds: [0, 0], tuft: [0, 0], curtain: [0, 0], gear: [0, 0], clock: [0, 0], ship: [0, 0], sapling: [10, 6], flat: [44, 10], roses: [18, 8],
};

const MAPS = {};
const def = (id, fn) => { MAPS[id] = fn; };

// ------------------------------------------------------------------ Frostfang Pass
def('pass', v => {
  const b = new Builder('pass', 40, 64, '#', { theme: 'snow', seed: 11, name: 'Frostfang Pass', era: 'Year 1000', music: 'march',
    amb: [0.42, 0.48, 0.72], weather: 'snow', dark: 1 });
  b.path([20, 66, 20, 54, 14, 46, 14, 40, 24, 32, 25, 24, 20, 16], 5.5, '.');
  b.ell(14, 43, 10, 6, '.', 0.3).ell(25, 28, 10, 6.5, '.', 0.3).ell(20, 12, 11, 7, '.', 0.15);
  b.path([20, 66, 20, 54, 14, 46, 14, 40, 24, 32, 25, 24, 20, 16], 1.6, ':');
  b.ell(20, 11, 7, 4, '*', 0.2);
  b.ell(6, 44, 3, 2.5, '~', 0.3, '.');
  b.rect(0, 0, 40, 4, '#');
  b.prop('aeon', 20, 10.5, { id: 'aeon' });
  for (const [x, y] of [[12, 10], [28, 10], [14, 15], [26, 15]]) b.prop('pillar', x, y, { c: '#8a90b0', broken: x === 26 || x === 12, h: 44 });
  b.prop('fire', 16.5, 56, { cold: 0 }).prop('crate', 23.5, 58).prop('barrel', 24.5, 58.6).prop('banner', 16, 60, { c: '#7a1e28' });
  b.keep = [[20, 12, 8], [14, 43, 6], [25, 28, 6], [20, 58, 5]];
  b.scatter('snowpine', 46, [2, 4, 38, 64], { gap: 2.2 }, (x, y) => near(b, x, y, '#', 2) && !near(b, x, y, ':', 3));
  b.scatter('snowrock', 10, [2, 4, 38, 64], { gap: 3 }, (x, y) => !near(b, x, y, ':', 2.5));
  b.plateau('snowpine', 2.6, 0.75);
  b.spawn('start', 20, 57, 1).spawn('gate', 20, 17, 1);
  return b.done();
});
function near(b, x, y, c, r) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (c.includes(b.get(Math.floor(x + i), Math.floor(y + j)))) return true; return false; }
function all(b, x, y, c, r) { for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (!c.includes(b.get(Math.floor(x + i), Math.floor(y + j)))) return false; return true; }

// ------------------------------------------------------------------ The valley, shared by four ages
// Geography: a river runs north→south down the east third, bending west at the
// bottom. High ground to the north holds the castle / old quarter. The heart
// tree stands on the western knoll.
function valley(b) {
  const { w, h } = b;
  b.rect(0, 0, w, 5, '#');
  for (let x = 0; x < w; x++) { const d = 4 + Math.round(noise(x / 6, 0, 3) * 3); b.rect(x, 0, 1, d, '#'); }
  // river
  b.path(RIVER, 2.3, '~');
  b.ell(50, 44, 6, 4, '~', 0.3);
  return b;
}
const RIVER = [46, -2, 45, 8, 47, 16, 44, 24, 45, 32, 48, 40, 50, 52];
const KNOLL = [9, 15];

function town(ruin) {
  const b = new Builder(ruin ? 'ruin' : 'hearth', 60, 48, '.', ruin
    ? { theme: 'ruin', seed: 21, name: 'Hearthmoor in Cinders', era: 'Year 1001', music: 'ruin', amb: [0.78, 0.6, 0.58], weather: 'ash', grade: '#ff7a40' }
    : { theme: 'snow', seed: 21, name: 'Hearthmoor', era: 'Year 1000', music: 'jubilee', amb: [0.74, 0.72, 0.9], weather: 'snow', grade: '#ffb070', dusk: 1 });
  valley(b);
  b.ell(10, 36, 7, 5, ',', 0.5).ell(36, 40, 6, 4, ',', 0.5).ell(55, 20, 4, 8, ',', 0.4);
  // streets
  b.rect(20, 18, 16, 12, '=');
  b.path([28, 30, 28, 48], 1.6, ':').path([20, 24, 8, 24, 9, 18], 1.4, ':').path([36, 24, 43, 24], 1.4, ':').path([28, 18, 28, 9], 1.5, ':');
  b.path([28, 38, 14, 38], 1.2, ':').path([28, 38, 38, 37], 1.2, ':');
  b.rect(42, 23, 7, 3, 'H'); b.path([49, 24, 55, 24, 55, 14], 1.3, ':', '.,');
  b.ell(55, 13, 3.5, 3, '.', 0, '.,:');
  const H = (x, y, o) => b.prop('house', x, y, { snow: !ruin, ruined: ruin, lit: !ruin, ...o });
  H(15, 16.5, { w: 84, roof: '#3e5a8e', wall: '#d8c8b0', seed: 1, sign: 'gear', id: 'workshop' });
  H(22.5, 14, { w: 64, roof: '#8e3a44', wall: '#e0d0b8', seed: 2 });
  H(35, 14.5, { w: 76, roof: '#3e6a5a', wall: '#b0a090', stone: true, seed: 3, sign: 'item' });
  H(12, 34, { w: 72, roof: '#7a4a8a', wall: '#d8c0a0', seed: 4 });
  H(38, 35, { w: 68, roof: '#a0602e', wall: '#e4d4bc', seed: 5 });
  H(55, 34, { w: 56, roof: '#4a6a7a', wall: '#cfc0a8', seed: 6, gable: false });
  b.prop('tower', 28, 9.5, { w: 40, h: 70, rh: 40, c: '#8a8498', roof: '#7a2a3a', ruined: ruin, flag: '#f0c040', id: 'clocktower' });
  b.prop('anvil', 18.5, 18).prop('barrel', 11.5, 17.5).prop('crate', 12.3, 18.4).prop('barrel', 38.5, 15.5).prop('crate', 39.3, 16.3);
  if (!ruin) {
    b.prop('farstep', 28, 23.5, { id: 'farstep' });
    b.prop('stall', 22.5, 20.5, { c: '#c83a48', v: 1 }).prop('stall', 33.5, 20.5, { c: '#3a6ac8', v: 2 });
    b.prop('tent', 19, 43.5, { c: '#b8483a' }).prop('tent', 35.5, 43.5, { c: '#3a7a8a' });
    b.prop('snowman', 24, 34).prop('snowman', 6, 27);
    for (const [x, y, c] of [[20, 30.5, '#ff7a4a'], [36, 30.5, '#ffc04a'], [26, 33, '#ff5a7a'], [30.5, 41, '#ffc04a'], [25.8, 44, '#ff7a4a'], [19.5, 22.5, '#ffc04a'], [37, 22.5, '#ff5a7a'], [26, 16, '#ff7a4a'], [30.5, 12, '#ffc04a']]) b.prop('post', x, y, { c });
    b.bunting = [[20.3, 30.5, 36.3, 30.5]];
    b.prop('fire', 23.5, 42);
  } else {
    b.prop('rubble', 27, 22, { v: 1 }).prop('rubble', 31, 26, { v: 2 }).prop('rubble', 22, 27, { v: 3 }).prop('scrap', 33, 20);
    b.prop('fire', 25, 26).prop('tent', 19, 43.5, { c: '#6a5a4a' });
    b.prop('grave', 33, 40).prop('grave', 35, 40.5).prop('grave', 37, 40);
    b.ell(30, 23, 2.5, 1.6, 'm');
  }
  b.prop('well', 32, 33.5);
  b.prop('fence', 8, 40, { n: 3, snow: !ruin });
  b.prop('sapling', KNOLL[0] - 3, KNOLL[1] + 12, { id: 'tree' });
  b.keep = [[28, 24, 10], [6, 27, 4], [55, 13, 5], [28, 44, 5], [15, 19, 4], [22, 36, 3]];
  const T = ruin ? 'dead' : 'snowpine';
  b.border(T, 2.6, ruin ? 3.4 : 2.3, (x, y) => (Math.abs(x - 28) < 4 && y > 40) || (y > 40 && ((x > 15 && x < 23) || (x > 32 && x < 39)) && y < 45.5) || near(b, x, y, '~#', 1));
  const okT = (x, y) => !near(b, x, y, ':=~H', 2) && !b.props.some(p => (p.k === 'house' || p.k === 'tent' || p.k === 'tower') && Math.abs(p.x - x) < 4.5 && y > p.y - 7 && y < p.y + 3.5);
  for (const [x, y, r, n] of [[6, 11, 5, 7], [40, 10, 4, 5], [54, 42, 5, 6], [41, 42, 3, 3], [6, 33, 3, 3], [52, 29, 2, 1], [21, 40, 2, 1]]) b.grove(T, x, y, r, ruin ? n >> 1 : n, okT);
  b.plateau(T, 2.6, ruin ? 0.3 : 0.8);
  b.scatter(ruin ? 'rock' : 'snowrock', 6, [3, 8, 58, 46], { gap: 4 }, (x, y) => !near(b, x, y, ':=~H', 2));
  b.block(0, 0, 1.5, 48).block(58.5, 0, 1.5, 48).block(0, 46.8, 60, 1.2);
  b.spawn('start', 15, 19, 0).spawn('plaza', 28, 27, 1).spawn('gate', 28, 27, 0).spawn('south', 28, 44, 1);
  return b.done();
}
def('hearth', () => town(false));
def('ruin', () => town(true));

def('vale', v => {
  const b = new Builder('vale', 64, 56, '.', { theme: 'vale', seed: 31, name: 'Aldermoor Vale', era: 'Year 400', music: 'vale', amb: [1, 0.98, 0.94], weather: 'leaves', rays: 1, clouds: 1 });
  b.rect(0, 0, 64, 5, '#');
  for (let x = 0; x < 64; x++) b.rect(x, 0, 1, 4 + Math.round(noise(x / 6, 0, 3) * 3), '#');
  const river = [47, -2, 47.5, 10, 51, 18, 46, 27, 40, 33, 30, 36, 20, 37, 10, 40, -2, 41];
  b.ell(14, 47, 8, 4, ',', 0.5).ell(52, 44, 8, 6, ',', 0.5).ell(12, 24, 7, 6, ',', 0.5).ell(38, 22, 5, 4, ',', 0.5);
  // bluff in the north-east holding the spring
  b.ell(60, 10, 8, 9, '#', 0.2);
  b.ell(3, 7, 9, 7, '#', 0.15);
  b.path(river, 2.2, '~');
  b.ell(57, 30, 5, 4, '~', 0.3); // mill pond
  // roads
  b.path([30, 56, 30, 46, 28, 39], 1.5, ':', '.,');
  b.rect(27, 33, 3, 7, 'V');
  b.path([28, 33, 28, 18], 1.5, ':', '.,');
  b.rect(22, 15, 13, 5, '=');
  b.path([30, 46, 44, 46, 54, 40, 56, 36], 1.3, ':', '.,');
  b.path([28, 26, 40, 24, 45, 22], 1.3, ':', '.,').rect(46, 21, 7, 3, 'H').path([53, 22, 57, 22, 57, 25], 1.3, ':', '.,');
  b.path([28, 24, 16, 24, 12, 20], 1.2, ':', '.,');
  b.path([30, 49, 16, 49], 1.1, ':', '.,');
  b.prop('castle', 28.5, 15.5, { id: 'castle' });
  b.prop('banner', 23, 19.5, { c: '#2e5a9a' }).prop('banner', 34, 19.5, { c: '#2e5a9a' });
  b.prop('house', 38, 44, { w: 64, roof: '#b0803a', wall: '#e0cca8', seed: 8, boxes: true, lit: false, sign: 'item' });
  b.prop('house', 20, 47, { w: 60, roof: '#9a4a34', wall: '#d8c4a0', seed: 9, boxes: true, lit: false, gable: false });
  b.prop('well', 34, 49).prop('fence', 40, 51, { n: 3 }).prop('fence', 14, 52, { n: 2 }).prop('barrel', 41, 44.5).prop('crate', 17, 47.6);
  // graveyard & grove west
  for (let i = 0; i < 4; i++) b.prop('grave', 8 + i * 2.4, 27 + (i % 2) * 0.6);
  b.prop('statue', 12, 18.5, { id: 'statue' });
  b.prop('sapling', 18, 29.5, { id: 'tree' });
  // sluice works east of the river
  b.prop('machine', 58, 25.5, { c: '#5a6a58', glow: '#90f060', id: 'sluice', v: 2 });
  b.prop('crate', 61, 27).prop('barrel', 54.5, 25.8);
  b.prop('sign', 32.5, 42);
  b.keep = [[28, 20, 9], [28, 30, 5], [28, 43, 5], [30, 52, 5], [12, 22, 7], [18, 29, 4], [56, 25, 6], [54, 40, 5], [44, 22, 4], [14, 49, 4], [36, 28, 4], [60, 48, 3], [8, 33, 3]];
  const T = ['oak', 'oak2', 'oak', 'oak2', 'autumn'];
  const clear = (x, y) => !near(b, x, y, ':=~HV#', 1.6);
  b.border(T, 3.2, 2.5, (x, y) => (Math.abs(x - 30) < 4 && y > 48) || near(b, x, y, '~#:HV', 1.5) || (x > 18 && x < 39 && y < 16));
  const okT = (x, y) => clear(x, y) && !near(b, x, y, ':', 2.2) && !(x > 19 && x < 38 && y < 22) && !b.props.some(p => p.k === 'house' && Math.abs(p.x - x) < 4 && y > p.y - 6 && y < p.y + 3);
  for (const [x, y, r, n] of [[15, 11, 6, 9], [41, 12, 6, 10], [6, 22, 4, 5], [22, 30, 3, 2], [35, 30, 3, 2], [8, 46, 5, 6], [46, 39, 4, 4], [48, 51, 5, 6], [60, 38, 4, 5], [24, 53, 3, 2], [38, 19, 2, 1]]) b.grove(T, x, y, r, n, okT);
  b.plateau(T, 2.8, 0.85);
  b.scatter(['bush', 'bush2'], 26, [3, 8, 61, 54], { gap: 2 }, clear);
  b.scatter('rock', 8, [3, 8, 61, 54], { gap: 4 }, clear);
  b.scatter('reeds', 22, [2, 8, 62, 54], { gap: 1.5 }, (x, y) => near(b, x, y, '~', 1) && !near(b, x, y, 'HV:', 2));
  b.scatter('tuft', 70, [2, 8, 62, 54], { gap: 1.2 });
  b.block(0, 0, 1.5, 56).block(62.5, 0, 1.5, 56).block(0, 54.8, 64, 1.2);
  b.spawn('start', 30, 52, 1).spawn('gate', 31, 50, 1);
  if (v.clean === false) b.over = { water: ['#2a2a3a', '#3a3a4e', '#4a5040', '#6a7a40', '#a0b060'] };
  return b.done();
});

def('ash', v => {
  const b = new Builder('ash', 60, 52, '.', { theme: 'ash', seed: 41, name: 'The Cinder Wastes', era: 'Year 2300', music: 'ash', amb: [0.78, 0.74, 0.8], weather: 'dust', fog: '#8a7a80' });
  if (v.clean) b.over = { water: ['#1e4a6a', '#2a6488', '#3a84a4', '#62aac4', '#b8e8f0'], toxic: false };
  b.rect(0, 0, 60, 5, '#');
  for (let x = 0; x < 60; x++) b.rect(x, 0, 1, 4 + Math.round(noise(x / 6, 0, 3) * 3), '#');
  b.ell(12, 40, 8, 5, ',', 0.5).ell(30, 30, 8, 5, ',', 0.6).ell(50, 44, 6, 4, ',', 0.5);
  b.path([48, -2, 47, 10, 49, 18, 45, 26, 46, 34, 52, 42, 54, 54], 2.2, '~');
  b.ell(36, 40, 5, 3, '~', 0.4);
  // old rail line across the north
  b.rect(2, 17, 56, 3, '=');
  b.rails = [18.5];
  b.rect(43, 17, 10, 3, '%');
  b.path([14, 50, 16, 40, 26, 32, 28, 20], 1.5, ':', '.,');
  b.path([26, 32, 40, 30], 1.3, ':', '.,').rect(42, 29, 8, 3, 'H').path([50, 30, 55, 28, 55, 22], 1.3, ':', '.,');
  b.rect(8, 30, 12, 7, '%');
  b.path([16, 40, 14, 36], 1.4, ':', '.,');
  b.prop('castle', 16, 14.5, { ruined: true, c: '#6e6670' });
  b.prop('dome', 13.5, 31.5, { dead: false, id: 'dome' });
  b.prop('dome', 36, 14, { w: 64, h: 48, dead: true, c: '#7a7078', glow: '#ff6040' });
  b.prop('console', 22, 33, { id: 'console' });
  b.prop('machine', 55, 25, { glow: '#ff7040', v: 3 }).prop('machine', 6, 24, { v: 4, c: '#6a5a58', glow: '#ffb040' });
  b.prop('fire', 18, 35.5).prop('crate', 9, 35).prop('barrel', 10, 36).prop('crate', 24.5, 33.5);
  b.prop('sapling', 8, 44, { id: 'tree' });
  b.prop('bones', 34, 25).prop('sign', 29.5, 22);
  b.keep = [[14, 47, 5], [14, 35, 8], [26, 30, 6], [28, 21, 6], [36, 31, 5], [54, 28, 5], [8, 44, 5], [40, 46, 4], [55, 12, 4], [22, 44, 4]];
  const clear = (x, y) => !near(b, x, y, ':=~H%#', 1.8);
  b.border('dead', 3, 3.2, (x, y) => near(b, x, y, '~=#', 1.5) || y < 6);
  b.plateau('dead', 4, 0.4);
  b.scatter('dead', 16, [3, 8, 58, 50], { gap: 4 }, clear);
  b.scatter('scrap', 14, [3, 8, 58, 50], { gap: 4 }, clear);
  b.scatter('rock', 12, [3, 8, 58, 50], { gap: 4, p: { c: '#5e5254' } }, clear);
  b.scatter('rubble', 14, [3, 8, 58, 50], { gap: 3 }, clear);
  b.block(0, 0, 1.5, 52).block(58.5, 0, 1.5, 52).block(0, 50.8, 60, 1.2);
  b.spawn('start', 14, 47, 1).spawn('gate', 15, 46, 1);
  return b.done();
});

// ------------------------------------------------------------------ The Still Hour
def('still', () => {
  const b = new Builder('still', 44, 34, ' ', { theme: 'still', seed: 51, name: 'The Still Hour', era: 'Outside Time', music: 'still', amb: [0.62, 0.6, 0.82], weather: 'motes', floating: 34, sky: 'void', bridgeOver: ' ', bridgeColor: '#6a5a7a' });
  b.ell(22, 18, 11, 7.5, '=');
  b.ell(7, 11, 3.6, 2.6, '=').ell(37, 11, 3.6, 2.6, '=').ell(22, 5, 5, 2.8, '=').ell(37, 25, 3.6, 2.6, '=').ell(7, 25, 3.6, 2.6, '=');
  b.rect(21, 7, 2, 5, 'V');
  b.rect(9, 12, 6, 2, 'H').rect(29, 12, 6, 2, 'H').rect(9, 23, 7, 2, 'H').rect(28, 23, 7, 2, 'H');
  // ensure bridge ends land on stone
  for (const [x, y] of [[14, 12], [28, 12], [15, 23], [27, 23]]) b.rect(x, y, 2, 2, '=');
  for (const [x, y] of [[9, 12], [34, 12], [9, 23], [34, 23]]) b.rect(x, y, 2, 2, '=');
  b.gates = [[6.5, 11.5], [15.5, 15], [18.5, 13], [26, 13], [29, 15], [37.5, 11.5]];
  b.prop('lamp', 16, 21.5, { c: '#ffd890' }).prop('lamp', 29, 21.5, { c: '#ffd890' });
  b.prop('bell', 37.5, 25.5, { id: 'bell' });
  b.prop('arch', 22.5, 5.5, { c: '#5a5078', glow: '#40e0ff', id: 'rift' });
  b.prop('table', 7, 25.5).prop('crate', 5, 26.5).prop('barrel', 9.3, 26.3);
  b.prop('pillar', 12.5, 18.5, { c: '#7a7496', h: 40 }).prop('pillar', 32, 18.5, { c: '#7a7496', h: 40, broken: true });
  b.spawn('start', 22.5, 21, 1).spawn('gate', 22.5, 20.5, 1);
  return b.done();
});

// ------------------------------------------------------------------ Opera Vesperine
def('opera', () => {
  const b = new Builder('opera', 44, 48, 'W', { theme: 'opera', seed: 61, name: 'Opera Vesperine', era: 'Year 1000', music: 'hall', amb: [0.62, 0.52, 0.6], wall: 'opera', faceH: 3, indoor: 1, weather: 'motes' });
  b.over = { ground: ['#5a3426', '#7a4a30', '#94603c', '#a87048', '#c08a5a'], pave: ['#4a3a48', '#6a5864', '#86727a', '#9a868a', '#b8a4a0'] };
  b.rect(6, 11, 32, 11, '_');           // stage
  b.rect(4, 22, 36, 15, '=');           // stalls
  b.rect(12, 38, 20, 8, '=');
  b.rect(20, 22, 4, 25, '+');
  b.rect(6, 23, 13, 13, '+').rect(25, 23, 13, 13, '+');
  b.rect(19, 37, 6, 1, '^');
  b.rect(1, 13, 5, 6, '_').rect(38, 13, 5, 6, '_');   // wings
  b.marble = true;
  b.stage = [6, 11, 32, 11];
  for (let r = 0; r < 4; r++) for (const x of [9, 12.5, 16.5, 27.5, 31.5, 35]) b.prop('pew', x, 26.5 + r * 2.8);
  b.prop('flat', 12, 14.5, { kind: 'tower' }).prop('flat', 31, 13, { kind: 'wave', soft: 1 }).prop('flat', 27, 12.2, { kind: 'wave', soft: 1 });
  b.prop('roses', 16.5, 13.5).prop('roses', 35, 16);
  b.prop('curtain', 7.5, 22.2, { h: 170 }).prop('curtain', 36.5, 22.2, { h: 170, flip: true });
  for (const [x, y] of [[5, 24], [39, 24], [5, 36.5], [39, 36.5], [13, 40], [31, 40], [13, 45.5], [31, 45.5]]) b.prop('candle', x, y);
  b.prop('flowers', 17.5, 39.5).prop('flowers', 26.5, 39.5, { c: '#ffd060' }).prop('statue', 15, 43.5, { c: '#d8c8b8' }).prop('statue', 29, 43.5, { c: '#d8c8b8' });
  b.prop('crate', 2.5, 15).prop('barrel', 3.8, 14.6).prop('table', 41, 15).prop('flowers', 39.3, 14.5, { c: '#ff4060' });
  b.spawn('start', 22, 44, 1).spawn('gate', 22, 43, 1).spawn('stage', 22, 18, 0);
  return b.done();
});

// ------------------------------------------------------------------ Ilios
def('sky', v => {
  const b = new Builder('sky', 60, 60, ' ', { theme: 'sky', seed: 71, name: 'Ilios, Throne of the Sky', era: '12,000 B.E.', music: 'sky', amb: [0.96, 0.94, 1.04], weather: 'sparkle', floating: 40, sky: 'dawn', bridgeOver: ' ', bridgeColor: '#d8c8b0', rays: 1 });
  if (v.fallen) Object.assign(b, { name: 'The Shards of Ilios', amb: [0.7, 0.62, 0.8], sky: 'dusk', weather: 'ash', music: 'sorrow', rays: 0 });
  b.ell(30, 50, 10, 6, '.', 0.2);
  b.ell(14, 36, 9, 6.5, '.', 0.25).ell(46, 36, 9, 6.5, ',', 0.25);
  b.ell(30, 27, 8, 5.5, '.', 0.2);
  b.ell(30, 12, 13, 7, '=', 0.1);
  b.ell(46, 37, 3.5, 2.2, '~', 0.2);
  b.ell(30, 50, 4, 2.5, '=');
  b.ell(30, 27, 4.5, 3, '=');
  b.rect(29, 32, 3, 13, 'V').rect(29, 18, 3, 5, 'V');
  b.rect(21, 35, 8, 2, 'H').rect(32, 35, 8, 2, 'H');
  b.rect(28, 34, 5, 4, '=');
  b.path([30, 47, 30, 44], 1.2, '=', '.').path([22, 36, 14, 36], 1, '=', '.').path([39, 36, 42, 36], 1, '=', ',');
  b.ell(13, 36, 3, 2, '=');
  b.prop('skytower', 30.5, 10.5, { w: 54, h: 120, id: 'palace', dome: '#7a5ad8' });
  b.prop('skytower', 21.5, 12, { w: 30, h: 70 }).prop('skytower', 40, 11, { w: 30, h: 70, dome: '#d86aa8' });
  b.prop('throne', 30.5, 13);
  for (const x of [21, 25.5, 35.5, 40]) b.prop('pillar', x, 16.5, { h: 46, broken: !!v.fallen });
  b.prop('statue', 11, 34, { c: '#d8d0f0' }).prop('skytower', 14, 32.5, { w: 28, h: 50, dome: '#4ab8c8' });
  b.prop('ship', 44, 55, { id: 'ship', ghost: 1 });
  b.keep = [[30, 50, 6], [30, 27, 6], [13, 36, 5], [46, 36, 6], [22, 36, 3], [39, 36, 3]];
  const clear = (x, y) => all(b, x, y, '.,', 1) && !near(b, x, y, '=~VH', 1.5);
  b.scatter(['skytree', 'blossom', 'crystal'], 22, [4, 18, 56, 58], { gap: 3 }, clear);
  b.scatter('tuft', 40, [4, 18, 56, 58], { gap: 1.5, p: { c: '#88bcaa' } });
  b.spawn('start', 30.5, 52, 1).spawn('gate', 30.5, 51, 1);
  return b.done();
});

// ------------------------------------------------------------------ Spire
def('spire', () => {
  const b = new Builder('spire', 44, 64, ' ', { theme: 'spire', seed: 81, name: 'Spire of the Last Hour', era: 'The End of Days', music: 'spire', amb: [0.66, 0.56, 0.74], weather: 'embers', floating: 30, sky: 'doom', bridgeOver: ' ', bridgeColor: '#5a4a6a' });
  b.ell(22, 57, 7, 4.5, '=');
  b.rect(20, 46, 4, 8, 'V');
  b.ell(22, 41, 11, 6.5, '.');
  b.rect(20, 28, 4, 8, 'V');
  b.ell(22, 24, 10, 5.5, ',');
  b.rect(20, 15, 4, 6, 'V');
  b.ell(22, 10, 15, 8, '=');
  b.rect(21, 36, 2, 26, '+'); b.rect(20, 46, 4, 8, 'V');
  b.rect(21, 6, 2, 12, '+'); b.rect(20, 17, 4, 3, 'V');
  b.ell(13, 41, 2.5, 1.6, '~').ell(31, 42, 2.5, 1.6, '~');
  b.ell(8, 25, 3.5, 2.5, '='); b.rect(11, 24, 3, 2, 'H');
  for (const [x, y] of [[9, 9], [35, 9], [13, 5], [31, 5], [16, 37], [28, 37], [15, 22], [29, 22], [17, 56], [27, 56]]) b.prop('obelisk', x, y, { c: y < 20 ? '#ffc040' : '#ff4a6a' });
  b.prop('spire', 12, 45, { v: 1 }).prop('spire', 32, 38.5, { v: 2, h: 56 }).prop('spire', 26, 21, { v: 3, h: 50 });
  b.prop('throne', 22, 6.5);
  b.spawn('start', 22, 58, 1).spawn('gate', 22, 58, 1);
  return b.done();
});

export const MAP_IDS = Object.keys(MAPS);
const built = new Map();
export function getMap(id, v = {}) {
  const key = id + JSON.stringify(v);
  if (!built.has(key)) { const m = MAPS[id](v); m.key = key; m.v = v; built.set(key, m); }
  return built.get(key);
}

// ------------------------------------------------------------------ collision
export function footprint(p) {
  if (p.ghost || p.soft) return null;
  let k = p.k;
  if (['oak', 'oak2', 'autumn', 'blossom', 'skytree', 'dead', 'crystal'].includes(k)) k = 'tree';
  if (k === 'snowpine') k = 'pine'; if (k === 'snowrock') k = 'rock'; if (k === 'bush2') k = 'bush';
  if (k === 'house') return [(p.w ?? 80) - 4, 34];
  if (k === 'fence') return [(p.n ?? 3) * 16, 6];
  if (k === 'dome') return [(p.w ?? 96) - 12, 28];
  if (k === 'tower') return [p.w ?? 36, 16];
  if (k === 'skytower') return [(p.w ?? 40) - 4, 16];
  const f = FOOT[k];
  return f && f[0] ? f : null;
}
// Collision on a 4px grid would be finer; 8px cells are plenty.
export function collision(map) {
  if (map.col) return map.col;
  const S = 8, cw = map.w * 2, ch = map.h * 2, col = new Uint8Array(cw * ch);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) if (SOLID_TILES.has(map.g[(y >> 1) * map.w + (x >> 1)])) col[y * cw + x] = 1;
  const fill = (x0, y0, x1, y1) => { for (let y = Math.max(0, Math.floor(y0 / S)); y < Math.min(ch, Math.ceil(y1 / S)); y++) for (let x = Math.max(0, Math.floor(x0 / S)); x < Math.min(cw, Math.ceil(x1 / S)); x++) { const cx = x * S + 4, cy = y * S + 4; if (cx >= x0 - 2 && cx <= x1 + 2 && cy >= y0 - 2 && cy <= y1 + 2) col[y * cw + x] = 1; } };
  for (const p of map.props) { const f = footprint(p); if (f) fill(p.x * 16 - f[0] / 2, p.y * 16 - f[1], p.x * 16 + f[0] / 2, p.y * 16); }
  for (const [x, y, w, h] of map.solids) fill(x * 16, y * 16, (x + w) * 16, (y + h) * 16);
  Object.defineProperty(map, 'col', { value: { S, cw, ch, col } });
  return map.col;
}
export function solidAt(map, x, y) {
  const { S, cw, ch, col } = collision(map);
  const cx = Math.floor(x / S), cy = Math.floor(y / S);
  return cx < 0 || cy < 0 || cx >= cw || cy >= ch || col[cy * cw + cx] === 1;
}
