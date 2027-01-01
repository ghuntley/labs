// Turns prop descriptors into cached sprites and bakes a map's static layer.
import * as P from './props.js';
import { paintTerrain, shadowEll, TS } from './terrain.js';
import { C, mix, alpha, hash, fbm, bayer, noise } from './pix.js';

const cache = new Map();
export function propArt(p) {
  const { x, y, id, ghost, ...spec } = p;
  const key = JSON.stringify(spec);
  let a = cache.get(key);
  if (!a) { a = make(spec); cache.set(key, a); }
  return a;
}
function make(s) {
  const v = s.v ?? 0, sc = [1, 0.85, 1.12, 0.95][v % 4];
  switch (s.k) {
    case 'oak': case 'oak2': case 'autumn': case 'blossom': return P.tree(s.k, v * 7 + 1, sc);
    case 'skytree': return P.tree('sky', v * 7 + 1, sc * 0.9);
    case 'pine': case 'snowpine': return P.tree(s.k, v + 1, sc);
    case 'dead': return P.tree('dead', v * 13 + 2, sc);
    case 'crystal': return P.tree('crystal', v);
    case 'bigtree': return P.sapling(2);
    case 'sapling': return P.sapling(s.stage ?? 0);
    case 'bush': return P.bush('oak', v + 1);
    case 'bush2': return P.bush('oak2', v + 3);
    case 'rock': return P.rock(s.c ?? '#857c88', v + 1, [1, 0.7, 1.2, 0.85][v % 4]);
    case 'snowrock': return P.rock('#6e6c88', v + 1, [1, 0.7, 1.2, 0.85][v % 4], true);
    case 'house': return P.house(s);
    case 'tower': return P.tower(s);
    case 'castle': return P.castle(s);
    case 'lamp': return P.lamp(s.c);
    case 'post': return P.lanternPost(s.c);
    case 'barrel': return P.barrel();
    case 'crate': return P.crate();
    case 'fence': return P.fence(s.n ?? 3, s.snow);
    case 'stall': return P.stall(s.c, '#f4e8d0', v);
    case 'well': return P.well();
    case 'sign': return P.signpost();
    case 'fire': return P.campfire();
    case 'pillar': return P.pillar(s.c, s.h, s.broken, v + (s.h ?? 1));
    case 'statue': return P.statue(s.c);
    case 'tent': return P.tent(s.c);
    case 'snowman': return P.snowman();
    case 'machine': return P.machine(v + 1, s.c, s.glow);
    case 'dome': return P.dome(s);
    case 'scrap': return P.scrap(v + 1);
    case 'spire': return P.spireRock('#4a3a64', s.h ?? 70, v + 1);
    case 'skytower': return P.skyTower(s);
    case 'aeon': return P.frozenAeon();
    case 'farstep': return P.farstep();
    case 'ship': return P.airship();
    case 'throne': return P.throne();
    case 'pew': return P.pew(3);
    case 'curtain': return P.curtain(s.flip, s.h);
    case 'candle': return P.candelabra();
    case 'flowers': return P.flowers(s.c);
    case 'grave': return P.grave();
    case 'banner': return P.banner(s.c);
    case 'table': return P.table();
    case 'anvil': return P.anvil();
    case 'rubble': return P.rubble('#7a6a70', v + 1);
    case 'bones': return P.bones();
    case 'console': return P.console_();
    case 'obelisk': return P.obelisk(s.c);
    case 'reeds': return P.reeds(v + 1);
    case 'tuft': return P.tuft(s.c ?? ['#4f9a44', '#5aa848', '#3f8a44', '#6ab04c'][v % 4], v + 1);
    case 'arch': return P.gateArch(s.c, s.glow);
    case 'bell': return P.bell();
    case 'flat': return P.flat(s.kind);
    case 'roses': return P.rosebush();
  }
  throw new Error('unknown prop ' + s.k);
}

function decorate(map, p) {
  if (map.rails) for (const ry of map.rails) {
    const y = Math.round(ry * TS);
    for (let x = 32; x < map.w * TS - 32; x++) {
      if (x % 8 < 4) { p.rect(x, y - 9, 1, 18, '#3a2a26'); if (x % 8 === 0) p.vl(x, y - 9, 18, '#5a4034'); }
      for (const o of [-6, 5]) { p.px(x, y + o - 1, '#b0a8b0'); p.px(x, y + o, '#6a6070'); p.px(x, y + o + 1, '#2a2028'); }
    }
  }
  if (map.stage) {
    const [sx, sy, sw, sh] = map.stage.map(v => v * TS);
    // painted backdrop: a moonlit sea and a far-off castle
    const BH = 120, top = sy - BH, hz = top + 78, mx = sx + sw * 0.66, my = top + 40;
    for (let y = top; y < sy; y++) for (let x = sx; x < sx + sw; x++) {
      let c; const d = Math.hypot(x - mx, y - my);
      if (y < hz) {
        const t = Math.floor(((y - top) / 78) * 14 + bayer(x, y) * 0.9) / 14;
        c = t < 0.5 ? mix('#0e1238', '#4a3a80', t * 2) : mix('#4a3a80', '#e88a8a', (t - 0.5) * 2);
        if (hash(x, y, 4) < 0.006 && t < 0.6) c = C(hash(x, y, 5) < 0.3 ? '#ffe8a0' : '#ffffff');
        const cl = fbm(x / 50, y / 9, 3, 3); if (cl > 0.58 && t > 0.25) c = mix(c, t > 0.6 ? '#ffb0a0' : '#8a70b0', 0.35);
        if (d < 15) c = C(fbm(x / 6, y / 6, 9, 2) > 0.58 ? '#e8d8c0' : d > 13.5 ? '#f0dcc0' : '#fff6e0');
        else if (d < 44) c = mix(c, '#f8d0d0', Math.floor((44 - d) / 8) * 0.07);
      } else {
        const t = (y - hz) / (BH - 78);
        c = mix('#6a5a9a', '#18204a', Math.floor(t * 8 + bayer(x, y)) / 8);
        const wv = hash(Math.floor((x + y * 13) / 9), y >> 1, 2);
        if (y % 3 === 0 && wv < 0.3) c = mix(c, '#c8a0c8', 0.35);
        if (Math.abs(x - mx) < 5 + t * 26 && y % 2 === 0 && wv < 0.65) c = C(wv < 0.3 ? '#fff0d0' : '#e0b0b0');
      }
      const cx = x - (sx + 150);
      const hill = Math.max(0, 16 - (cx * cx) / 260, cx < -40 ? Math.min(18, (-cx - 40) * 0.4) + noise(x / 9, 2, 1) * 5 : 0);
      let hgt = Math.abs(cx) < 34 ? 30 : 0;
      [[-32, 44], [-10, 58], [12, 50], [32, 40]].forEach(([o, hh]) => { const q = Math.abs(cx - o); if (q < 6) hgt = Math.max(hgt, hh + (6 - q) * 2.2); });
      const mtn = 10 + fbm(x / 60, 1, 5, 3) * 40 - 8;
      if (y < hz && hz - y < mtn * 0.6) c = mix(c, '#3a2a60', 0.6);
      if (y < hz + 3 && hz - y < Math.max(hgt, hill)) c = C(hgt > hill && (x % 7 < 2) && (y % 9 < 3) && hash(x / 7 | 0, y / 9 | 0, 1) < 0.35 ? '#ffd070' : '#1a1636');
      p.px(x, y, c);
    }
    for (let j = 0; j < 8; j++) p.rect(sx, sy + j, sw, 1, alpha('#1a0c20', 0.45 - j * 0.055));
    // gilded proscenium and valance
    for (const x0 of [sx - 12, sx + sw]) for (let y = top - 14; y < sy + sh; y++) for (let i = 0; i < 12; i++) { p.px(x0 + i, y, ['#5a3a18', '#a07830', '#f0d080', '#d8a848', '#c09038', '#8a6028'][Math.min(5, i >> 1)]); }
    for (let x = sx - 12; x < sx + sw + 12; x++) {
      p.rect(x, top - 16, 1, 8, '#c8983c'); p.px(x, top - 16, '#fff0b0'); p.px(x, top - 9, '#6a4a20');
      const u = ((x - sx + 512) % 64) / 64, d = 8 + Math.round(Math.sin(u * Math.PI) * 14);
      for (let y = 0; y < d; y++) p.px(x, top - 8 + y, y >= d - 2 ? '#e8c050' : ['#4a0c20', '#7a1630', '#a02038', '#c03848'][Math.max(0, Math.min(3, Math.floor(1.6 + Math.sin(y * 0.7 - u * 3) * 1.3 + (u < 0.5 ? 0.5 : 0))))]);
      if (u < 0.03) { p.rect(x, top - 8, 1, 26, '#e8c050'); }
    }
    for (let x = sx; x < sx + sw; x++) {
      const gap = x >= 20 * TS && x < 24 * TS;
      for (let y = 0; y < 10; y++) p.px(x, sy + sh + y - 4, gap ? ['#e8c890', '#c08a5a', '#7a4a30', '#4a2a20'][y % 4 === 3 ? 3 : (y / 4) | 0] : y === 0 ? '#f0d090' : y < 3 ? '#b88050' : y === 9 ? '#1a0c10' : y === 5 ? '#c8983c' : (x % 24 < 2 ? '#2a1418' : '#5a2a2c'));
      if (!gap && x % 32 === 16) { p.rect(x - 3, sy + sh - 7, 7, 3, '#6a4a20'); p.rect(x - 2, sy + sh - 8, 5, 2, '#fff0b0'); }
    }
  }
  if (map.id === 'still' || map.id === 'spire' || map.id === 'sky') {
    // inlaid circles
    const rings = map.id === 'still' ? [[22.5, 18.5, 60, '#d8b060']] : map.id === 'spire' ? [[22.5, 10.5, 90, '#ff5a6a'], [22.5, 41.5, 50, '#c04a8a']] : [[30.5, 27.5, 40, '#e0b860'], [30.5, 50.5, 34, '#e0b860']];
    for (const [tx, ty, r, c] of rings) {
      const cx = tx * TS, cy = ty * TS, col = alpha(c, 0.75);
      for (const rr of [r, r - 5, r * 0.55]) for (let a = 0; a < 6.2832; a += 0.4 / rr) { const x = Math.round(cx + Math.cos(a) * rr), y = Math.round(cy + Math.sin(a) * rr * 0.62); if (p.get(x, y)) p.px(x, y, col); }
      for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; for (let k = 0.55; k < 1; k += 0.01) { if (i % 2 && k < 0.9) continue; const x = Math.round(cx + Math.cos(a) * r * k), y = Math.round(cy + Math.sin(a) * r * k * 0.62); if (p.get(x, y)) p.px(x, y, col); } }
    }
  }
}

// Bake ground + static shadows. Returns pixel layer and the y-sorted prop list.
export function bake(map, extra = [], hide = []) {
  const t = paintTerrain(map);
  decorate(map, t.pix);
  const props = [];
  const lights = [], emitters = [];
  for (const s of [...map.props, ...extra]) {
    if (s.id && hide.includes(s.id)) continue;
    if (s.k === 'sapling' && s.stage === undefined) continue;
    const a = propArt(s), x = Math.round(s.x * TS), y = Math.round(s.y * TS);
    if (a.sh && !s.ghost) shadowEll(t.pix, x + a.sh[0] * 0.25, y - 1, a.sh[0], a.sh[1] + 1, 0.32);
    if (a.foot) { const [fw, fh] = a.foot; for (let j = 0; j < 6; j++) for (let i = -2; i < fw + 8; i++) { const px = x - fw / 2 + i, py = y + j - 1; if (t.pix.get(px | 0, py)) t.pix.px(px, py, alpha('#120a24', 0.3 * (1 - j / 6))); } shadowEll(t.pix, x + 8, y - fh / 2 + 4, fw / 2 + 6, fh / 2 + 4, 0.18); }
    if (s.k === 'rubble' || s.k === 'bones') { t.pix.blit(a.p, x - a.ax, y - a.ay); continue; }
    props.push({ s, a, x, y });
    if (a.light) lights.push({ x: x + (a.light[3] ?? 0), y: y + (a.light[2] ?? -20), c: a.light[0], r: a.light[1], fl: a.fire ? 1 : 0.3 });
    if (a.lights) for (const [lx, ly] of a.lights) lights.push({ x: x - a.ax + lx, y: y - a.ay + ly, c: '#ffb860', r: 34, fl: 0.15 });
    if (a.smoke) emitters.push({ k: 'smoke', x: x - a.ax + a.smoke[0], y: y - a.ay + a.smoke[1] });
    if (a.fire) emitters.push({ k: 'fire', x, y: y - 3 });
  }
  if (map.stage) { const [sx, sy, sw, sh] = map.stage.map(v => v * TS); for (let x = sx + 48; x < sx + sw; x += 96) lights.push({ x, y: sy + sh - 16, c: '#ffc880', r: 80, fl: 0.1 }); lights.push({ x: sx + sw / 2, y: sy + sh / 2, c: '#fff0e0', r: 130, fl: 0 }); }
  props.sort((a, b) => a.y - b.y);
  return { ...t, props, lights, emitters };
}
