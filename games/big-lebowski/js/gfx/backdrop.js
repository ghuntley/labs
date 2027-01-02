// Scenery outside the windows of an interior, or beyond the edge of an outdoor set.
// Views: la, downtown, valley, estate, beach, hills. Older names map onto these.
// Set metadata: view, viewY (ground height), viewR (clear radius), viewDir ([x, z] toward the sea, the skyline or the hills),
// viewDrop (how far the basin lies below a `hills` view), viewGain, viewFog.
import * as THREE from './three.js';
import { buildTrees } from './flora.js';
import { Scenery, K, sceneryLight, sceneryMaterial, sparkMaterial } from './scenery.js';

const ALIAS = { street: 'la', upper: 'downtown', oxford: 'downtown', suburb: 'valley', garden: 'estate', park: 'estate', wood: 'estate', sea: 'beach' };
export const VIEWS = ['la', 'downtown', 'valley', 'estate', 'beach', 'hills'];
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export async function buildBackdrop(view, d, opts = {}) {
  const v = VIEWS.includes(d.view) ? d.view : ALIAS[d.view] || 'la';
  const out = !!d.hf, near = !out, low = view.q.mat <= 1;
  let cx = 0, cz = 0, R0, y0 = d.viewY ?? -0.3;
  if (out) { cx = d.hf.x + d.hf.size / 2; cz = d.hf.z + d.hf.size / 2; R0 = d.viewR ?? d.hf.size / 2; y0 = d.viewY ?? (view.land ? view.land.h(cx + d.hf.size / 2 - 1, cz) : 0); }
  else { const b = d.bounds || [-5, -5, 5, 5]; cx = (b[0] + b[2]) / 2; cz = (b[1] + b[3]) / 2; R0 = d.viewR ?? Math.max(14, Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 + 8); }
  const dir = d.viewDir || d.seaDir || [0, -1], A0 = Math.atan2(dir[1], dir[0]);
  const toward = (a, w = 1) => smooth(1 - w, 1 - w * 0.4, Math.cos(a - A0));
  const S = new Scenery(d.name.length * 31 + 7), trees = [], R = S.R;
  const tree = (kind, x, z, s = 1, y = y0) => trees.push([kind, x, y, z, s, R() * 6]);
  const polar = (a, r) => [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
  const face = (x, z) => Math.atan2(cx - x, cz - z); // turns a front toward the middle
  const FAR = 1400, dens = low ? 0.5 : 1, half = out ? d.hf.size / 2 - 1 : 0;
  const clear = (x, z, pad = 0) => !out || Math.max(Math.abs(x - cx), Math.abs(z - cz)) > half + pad;
  // ground, left open over an outdoor set's own terrain
  const ground = (color, k, r1 = FAR, y = y0, hole = half) => {
    if (!hole) return S.flat(cx - r1, cz - r1, cx + r1, cz + r1, y, color, k);
    S.flat(cx - r1, cz - r1, cx + r1, cz - hole, y, color, k); S.flat(cx - r1, cz + hole, cx + r1, cz + r1, y, color, k);
    S.flat(cx - r1, cz - hole, cx - hole, cz + hole, y, color, k); S.flat(cx + hole, cz - hole, cx + r1, cz + hole, y, color, k);
  };
  const ring = (r, step, fn) => { const n = Math.max(3, Math.floor(2 * Math.PI * r / step)); for (let i = 0; i < n; i++) { const a = i / n * 6.2832, [x, z] = polar(a, r); fn(x, z, a, i); } };
  const blocks = (r0, r1, pitch, fn) => {
    const n = Math.ceil(r1 / pitch);
    for (let i = -n; i < n; i++) for (let j = -n; j < n; j++) { const x = cx + (i + 0.5) * pitch, z = cz + (j + 0.5) * pitch, r = Math.hypot(x - cx, z - cz); if (r < r0 || r > r1 || !clear(x, z, pitch * 0.4)) continue; fn(x, z, r, i, j); }
  };
  const road = (z, hw, c) => { for (let x = -300; x < 300; x += 24) S.quad([cx + x, y0 + 0.03, z + hw], [cx + x + 24, y0 + 0.03, z + hw], [cx + x + 24, y0 + 0.03, z - hw], [cx + x, y0 + 0.03, z - hw], c, K.ROAD, [hw, x, hw, x + 24, -hw, x + 24, -hw, x]); };
  let gt = 'tarmac';

  if (v === 'la') {
    ground('#5c5852', K.GROUND, 420); ground('#ffffff', K.CITY, FAR, y0, 420);
    if (near) { // the street outside
      for (const sg of [-1, 1]) {
        const z = cz + sg * (R0 + 4), back = sg > 0 ? Math.PI : 0;
        road(z, 7, '#4a4846');
        S.flat(cx - 300, Math.min(z + sg * 7, z + sg * 11), cx + 300, Math.max(z + sg * 7, z + sg * 11), y0 + 0.12, '#a09a90');
        for (let x = cx - 160; x < cx + 160;) {
          const w = S.rnd(10, 22), t = R();
          if (t < 0.6) S.shop(x + w / 2, y0, z + sg * 18, back, w - 0.5, 14, R() < 0.3 ? 8 : 4.6);
          else if (t < 0.88) S.flats(x + w / 2, y0, z + sg * 20, back, w - 2, 14, 2 + ((R() * 3) | 0));
          else S.billboard(x + w / 2, y0, z + sg * 16, back + 0.5);
          x += w + (R() < 0.2 ? 8 : 0);
        }
        let prev = null;
        for (let x = cx - 150; x < cx + 150; x += 30) {
          const p = [x, y0 + 10.2, z + sg * 8]; S.pole(x, y0, z + sg * 8, Math.PI / 2);
          if (prev) for (const o of [-1.1, 0, 1.1]) { const dy = o ? 0 : 3.5; S.wire([prev[0], prev[1] - dy, prev[2] + o], [p[0], p[1] - dy, p[2] + o]); }
          prev = p; S.lamp(x + 15, y0, z + sg * 7.6, back);
        }
        for (let x = cx - 120; x < cx + 120; x += S.rnd(7, 16)) if (R() < 0.6) S.car(x, y0, z + sg * 5.6, sg * Math.PI / 2);
        for (let x = cx - 100; x < cx + 100; x += S.rnd(14, 26)) tree(R() < 0.75 ? 'fanpalm' : 'ficus', x, z + sg * 8.6, S.rnd(0.8, 1.15));
      }
      S.flat(cx - 300, cz - R0 + 3, cx + 300, cz + R0 - 3, y0 + 0.1, '#8e887e');
    }
    blocks(near ? R0 + 50 : R0, 400, low ? 60 : 44, (x, z) => {
      if (near && Math.abs(z - cz) < R0 + 34) return;
      const t = R(), ry = Math.round(face(x, z) / 1.5708) * 1.5708;
      if (t < 0.3) S.flats(x, y0, z, ry, S.rnd(16, 26), 16, 2 + ((R() * 4) | 0)); else if (t < 0.5) S.shop(x, y0, z, ry, S.rnd(18, 30), 16, 5); else if (t < 0.62) S.works(x, y0, z, ry, 26, 22, S.rnd(8, 14));
      else if (t < 0.7) S.tower(x, y0, z, S.rnd(20, 30), S.rnd(30, 70), 0.6); else { S.house(x - 8, y0, z, ry); S.house(x + 8, y0, z + 6, ry); S.tree(x, y0, z - 10, 1.3); }
      if (R() < 0.7) for (let i = 0; i < 3; i++) S.palm(x + 18, y0, z - 12 + i * 11, S.rnd(15, 24));
    });
    const [sx, sz] = polar(A0, Math.max(750, R0 + 400)); S.skyline(sx, y0, sz, low ? 10 : 18, 170, 230);
    S.hills(cx, y0, cz, 1000, 1400, 190, '#8a7458', a => 0.25 + 0.75 * toward(a + 1.2, 1.6), 128, 6, 1);
  } else if (v === 'downtown') {
    ground('#55524e', K.GROUND, 520); ground('#ffffff', K.CITY, FAR, y0, 520);
    blocks(near ? R0 + 22 : R0, 500, low ? 64 : 52, (x, z, r, i, j) => {
      const ry = (i + j) % 2 ? 0 : Math.PI / 2, core = toward(Math.atan2(z - cz, x - cx), 1.3), t = R();
      if (r > 110 && t < 0.25 + core * 0.6) S.tower(x + S.rnd(-6, 6), y0, z, S.rnd(24, 36), S.rnd(50, 110) + core * S.rnd(40, 150), (i & 1) * 0.6);
      else if (t < 0.75) S.works(x, y0, z, ry, S.rnd(26, 40), S.rnd(24, 36), S.rnd(10, 26));
      else S.box(x, y0, z, 34, S.rnd(18, 40), 30, S.pick(['#b8ac98', '#a89c88', '#c4b8a0', '#8a6a58']), K.BRICK);
      if (r < 220) { S.spark(x + 24, y0 + 8, z + 24, '#ffa850', 6); if (R() < 0.4) S.palm(x + 23, y0, z, 20); }
    });
    if (near) for (let i = 0; i < 6; i++) { const [x, z] = polar(i * 1.05 + 0.3, R0 + 4); tree('fanpalm', x, z, 1); }
    S.hills(cx, y0, cz, 1000, 1400, 220, '#86725a', a => toward(a, 1.8), 128, 6, 3);
  } else if (v === 'valley') {
    gt = 'lawn'; ground('#6a6a48', K.GROUND, 400); ground('#e8e0d0', K.CITY, FAR, y0, 400);
    if (near) for (const sg of [-1, 1]) {
      const z = cz + sg * (R0 + 6), back = sg > 0 ? Math.PI : 0; road(z, 5.5, '#55524e');
      let i = 0;
      for (let x = cx - 130; x < cx + 130; x += 17, i++) {
        S.house(x, y0, z + sg * 17, back, 12, 9); S.flat(x + 2, Math.min(z + sg * 5.5, z + sg * 12.5), x + 5.5, Math.max(z + sg * 5.5, z + sg * 12.5), y0 + 0.05, '#a8a296');
        if (R() < 0.5) S.car(x + 3.7, y0, z + sg * 9.5, 0); if (R() < 0.35) S.car(x - 3, y0, z + sg * 4.3, Math.PI / 2);
        if (Math.abs(x - cx) < 90) tree(S.pick(['ficus', 'fanpalm', 'jacaranda', 'palm', 'pine', 'fanpalm']), x - 6, z + sg * 8, S.rnd(0.7, 1)); else S.tree(x - 6, y0, z + sg * 8);
        if (i % 3 === 0) S.lamp(x + 8, y0, z + sg * 6, back);
      }
    }
    blocks(near ? R0 + 45 : R0, 390, low ? 34 : 24, (x, z) => {
      if (near && Math.abs(z - cz) < R0 + 36) return;
      S.house(x + S.rnd(-3, 3), y0, z + S.rnd(-3, 3), R() < 0.5 ? 0 : Math.PI / 2, 12, 9);
      if (R() < 0.75) S.tree(x + 9, y0, z + 8, S.rnd(0.9, 1.5)); if (R() < 0.22) S.palm(x - 8, y0, z + 9, S.rnd(14, 22));
    });
    const h0 = Math.max(620, R0 + 300);
    S.hills(cx, y0, cz, h0, h0 + 400, 150, '#9a8058', a => 0.45 + 0.55 * toward(a, 2), 128, 7, 5);
    S.hills(cx, y0, cz, h0 + 430, h0 + 800, 300, '#8a7a68', a => toward(a, 1.5), 96, 5, 9);
  } else if (v === 'estate') {
    gt = 'lawn'; ground('#56663a', K.GROUND, FAR);
    const kinds = ['oak', 'ficus', 'sycamore', 'pine', 'datepalm', 'eucalyptus', 'jacaranda'];
    if (near) {
      for (let i = 0; i < 46 * dens; i++) { const [x, z] = polar(R() * 6.283, R0 + 6 + R() * 60); tree(kinds[i % kinds.length], x, z, S.rnd(0.8, 1.2)); }
      ring(R0 + 3, 5, (x, z, a, i) => { if (i % 7 < 5) tree(i % 3 ? 'hedge' : S.pick(['birdofparadise', 'bougainvillea', 'oleander', 'agave']), x, z, 1.1); });
      for (let i = 0; i < 8; i++) { const [x, z] = polar(A0 + 0.6 + (i % 2) * 0.12, R0 + 14 + (i >> 1) * 9); tree(i % 2 ? 'cypress' : 'fanpalm', x, z, 1); }
    }
    for (let i = 0; i < 300 * dens; i++) { const [x, z] = polar(R() * 6.283, (near ? R0 + 60 : R0) + R() * 280); if (!clear(x, z, 4)) continue; if (R() < 0.12) S.palm(x, y0, z, S.rnd(16, 24)); else S.tree(x, y0, z, S.rnd(1.3, 2.4)); }
    for (let i = 0; i < 10; i++) { const [x, z] = polar(R() * 6.283, Math.max(R0 * 1.4, 80) + 60 + R() * 150); S.at(x, y0, z, face(x, z), () => { S.box(0, 0, 0, 26, 7, 14, '#e0d4bc', K.HOUSE, null); S.hip(0, 7, 0, 26, 3.5, 14, '#a85a3c'); }); }
    const h0 = Math.max(400, R0 * 1.5 + 150), hh = S.hills(cx, y0, cz, h0, h0 + 520, 170, '#7e7448', a => 0.3 + 0.7 * toward(a, 2), 128, 8, 2);
    for (let i = 0; i < 160 * dens; i++) { const a = R() * 6.283, t = 0.05 + R() * 0.5, [x, z] = polar(a, h0 + 520 * t); S.blob(x, hh(a, t) + 3, z, 9, 7, '#3c4a26', 5); }
  } else if (v === 'beach') {
    gt = 'sand';
    // laid out in a frame where the sea lies toward -Z
    let ry = Math.atan2(-dir[0], -dir[1]); if (out) ry = Math.round(ry / (Math.PI / 2)) * Math.PI / 2;
    const shore = near ? R0 + 22 : half, sea = near ? y0 - 1.2 : (d.water?.find(w => w.sea)?.y ?? y0 - 1), side = d.pier ?? 1, E = 2400;
    S.at(cx, 0, cz, ry, () => {
      const z0 = -shore, water = (xa, xb, za, zb, s0 = 0) => S.quad([xa, sea, zb], [xb, sea, zb], [xb, sea, za], [xa, sea, za], '#1e4a58', K.SEA, [xa, z0 - zb + s0, xb, z0 - zb + s0, xb, z0 - za + s0, xa, z0 - za + s0]);
      if (near) {
        S.flat(-E, -R0 - 4, E, E, y0, '#8a8068', K.GROUND);
        S.quad([E, sea - 0.4, z0 - 8], [-E, sea - 0.4, z0 - 8], [-E, y0, -R0 - 4], [E, y0, -R0 - 4], '#c8b48c', K.SAND);
        water(-E, E, -E, z0 + 10);
      } else {
        const wl = d.shore ?? 0; // where the waterline crosses the set, in this frame
        water(-E, E, -E, z0, shore + wl); water(-E, -half, z0, wl, shore + wl); water(half, E, z0, wl, shore + wl);
        for (const [a, b] of [[-E, -half], [half, E]]) { S.quad([b, sea - 0.3, wl - 4], [a, sea - 0.3, wl - 4], [a, y0, wl + 30], [b, y0, wl + 30], '#c0ac88', K.SAND); S.flat(a, wl + 30, b, half, y0, '#8a8068'); }
        S.flat(-E, half, E, E, y0, '#8a8068');
      }
      if (side) { // a pier off to one side, and the lights strung round the bay
        const px = (Math.max(260, R0 + 120)) * side;
        S.box(px, sea + 6, z0 - 150, 22, 1.2, 320, '#6a5a48', K.PLAIN, '#7a6a58');
        for (let i = 0; i < 26; i++) for (const s of [-9, 9]) { S.box(px + s, sea - 2, z0 - i * 12, 0.8, 8, 0.8, '#3a3028', K.PLAIN, null); if (i % 2) S.spark(px + s, sea + 11, z0 - i * 12, '#ffd8a0', 5); }
        S.box(px, sea + 7, z0 - 260, 16, 7, 30, '#d8d0c0', K.HOUSE);
        for (let i = 0; i < 32; i++) { const a = i / 32 * 6.283; S.spark(px + 4, sea + 28 + Math.sin(a) * 16, z0 - 200 + Math.cos(a) * 16, ['#ff4080', '#40c0ff', '#ffd040'][i % 3], 5, 1.4); }
        for (let i = 0; i < 200 * dens; i++) { const t = R(); S.spark(-side * (500 + t * 900 + S.rnd(-30, 30)), sea + 3 + R() * R() * 70, z0 - 100 - t * t * 1100, R() < 0.7 ? '#ffb060' : '#fff0d8', 8, 1.3); }
      }
      const z1 = near ? -R0 + 6 : (d.shore ?? 0) + 45;
      for (let x = -600; x < 600; x += S.rnd(14, 24)) {
        if (Math.abs(x) < R0 + 12) continue;
        S.at(x, y0, z1 + S.rnd(0, 8), Math.PI, () => S.box(0, 0, 0, S.rnd(9, 14), R() < 0.6 ? 6 : 3, 10, S.pick(['#d8d0c0', '#a8b8c0', '#c8b8a0', '#e0e0d8', '#8a9aa0']), K.HOUSE, '#77736c'));
        if (R() < 0.6) S.palm(x + 8, y0, z1 - 8, S.rnd(14, 22));
      }
      for (let i = 0; i < 110 * dens; i++) {
        const x = S.rnd(-600, 600), z = R0 + 25 + R() * 320;
        if (R() < 0.15) S.flats(x, y0, z, Math.PI, 20, 16, 3 + ((R() * 5) | 0)); else S.house(x, y0, z, Math.PI);
        if (R() < 0.5) S.palm(x + 9, y0, z, S.rnd(15, 24)); else S.tree(x - 9, y0, z, 1.2);
      }
    });
    if (near) {
      const c = Math.cos(ry), s = Math.sin(ry), W = (x, z) => [cx + x * c + z * s, cz - x * s + z * c];
      for (let i = 0; i < 12; i++) { const [x, z] = W((i % 2 ? 1 : -1) * (R0 * 0.7 + R() * 50), -R0 + R() * 10 - 2); tree(i % 3 ? 'fanpalm' : 'datepalm', x, z, S.rnd(0.8, 1.1)); }
      for (let i = 0; i < 14; i++) { const [x, z] = W(S.rnd(-60, 60), R0 + 4 + R() * 16); tree(S.pick(['palm', 'fanpalm', 'ficus', 'eucalyptus']), x, z, 1); }
    }
    const sd = side || 1, h0 = Math.max(800, R0 + 500);
    // in the frame above, local -X lies at angle A0 - 90 degrees
    S.hills(cx, sea, cz, h0, h0 + 600, 240, '#857058', a => { const rel = Math.atan2(Math.sin(a - A0), Math.cos(a - A0)) * sd; return Math.max(smooth(0.7, 1.5, -rel), smooth(1.5, 2.3, rel) * 0.7); }, 128, 7, 4);
  } else { // hills: chaparral ridges on one side, the basin glittering below on the other
    gt = 'drygrass';
    const drop = d.viewDrop ?? (near ? 80 : 40), yb = y0 - drop, basin = a => toward(a, 1.3);
    const ri = near ? R0 + 12 : half, seg = 72, P = (t, r, y) => [cx + Math.cos(t) * r, y, cz + Math.sin(t) * r];
    const edge = (a, r) => { if (near) return r; const c = Math.cos(a), s = Math.sin(a); return r / Math.max(Math.abs(c), Math.abs(s)); };
    const top = a => { if (near) return y0; const p = P(a, edge(a, ri), 0); return view.land ? view.land.h(p[0], p[2]) : y0; };
    if (near) for (let i = 0; i < seg; i++) S.quad([cx, y0, cz], P((i + 1) / seg * 6.2832, ri, y0), P(i / seg * 6.2832, ri, y0), [cx, y0, cz], '#8a7650', K.GROUND);
    for (let i = 0; i < seg; i++) {
      const a = i / seg * 6.2832, b = (i + 1) / seg * 6.2832, ra = edge(a, ri), rb = edge(b, ri), run = 40 + drop * 2;
      S.quad(P(a, ra, top(a) - 0.2), P(a, ra + run, yb - 1), P(b, rb + run, yb - 1), P(b, rb, top(b) - 0.2), '#8a7650', K.HILL, [0, 60, 0, 5, 1, 5, 1, 60]);
    }
    S.flat(cx - 3000, cz - 3000, cx + 3000, cz + 3000, yb, '#ffffff', K.CITY);
    const h0 = Math.max(240, ri * 1.5 + 60);
    S.hills(cx, yb - 10, cz, h0, h0 + 600, 170 + drop, '#94805a', a => 1 - basin(a), 128, 9, 6);
    S.hills(cx, yb - 10, cz, h0 + 550, h0 + 1200, 340 + drop, '#8a7862', a => 1 - basin(a) * 0.9, 128, 7, 8);
    S.hills(cx, yb, cz, 2300, 2900, 300, '#7a7080', a => 0.4 + 0.6 * basin(a), 96, 4, 11);
    const [sx, sz] = polar(A0 + 0.25, 1500); S.skyline(sx, yb, sz, 14, 160, 200);
    if (near) for (let i = 0; i < 44 * dens; i++) { const [x, z] = polar(R() * 6.283, R0 - 2 + R() * 12); const a = Math.atan2(z - cz, x - cx); if (basin(a) > 0.3 && i % 3) continue; tree(basin(a) < 0.1 && i % 7 === 0 ? 'eucalyptus' : basin(a) < 0.1 && i % 9 === 0 ? 'oak' : S.pick(['scrub', 'scrub', 'scrub', 'yucca', 'agave']), x, z, S.rnd(0.9, 1.8)); }
  }

  if (near && d.trees?.length) trees.push(...d.trees); // planting the set itself puts outside its windows
  const light = sceneryLight(view.look, view.sunDir, view.lookName);
  const gain = opts.viewGain ?? d.viewGain ?? (out ? 1 : 1.1);
  const mat = await sceneryMaterial(light, { ground: gt, gain, fog: d.viewFog ?? (v === 'hills' ? 2.2 : 1) });
  const grp = new THREE.Group(); grp.name = 'backdrop';
  const m = S.mesh(mat); m.frustumCulled = false; m.userData.ownMat = true; grp.add(m);
  const sm = sparkMaterial(light, (view.H || 720) * 0.9), sp = S.sparks(sm);
  if (sp) { sp.userData.ownMat = true; sp.visible = light.night > 0; grp.add(sp); } else sm.dispose();
  view.world.add(grp);

  const tm = [], treeCol = l => l.amb.clone().multiplyScalar(1.0).add(l.sunC.clone().multiplyScalar(0.4)).multiplyScalar(gain);
  if (trees.length) {
    const f = await buildTrees(view, { trees, bounds: [cx - R0 - 10, cz - R0 - 10, cx + R0 + 10, cz + R0 + 10] }, { season: 'summer' });
    const mats = new Map();
    f.grp.traverse(o => {
      if (!o.isInstancedMesh) return;
      o.castShadow = o.receiveShadow = false; const src = o.material;
      if (!mats.has(src)) {
        const bm = new THREE.MeshBasicMaterial({ map: src.map, alphaTest: src.alphaTest, side: THREE.DoubleSide, vertexColors: true, color: treeCol(light), fog: false });
        const U = { uHaze: mat.uniforms.uHaze, uFogD: mat.uniforms.uFogD };
        bm.onBeforeCompile = s => {
          Object.assign(s.uniforms, U);
          s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 bake; varying float vD;').replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb *= 0.4 + 0.8 * bake.x;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvD = -mvPosition.z;');
          s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uHaze; uniform float uFogD; varying float vD;')
            .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + clamp(vD / 60.0, 0.0, 1.5);\n#include <alphatest_fragment>')
            .replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, uHaze, min(0.9, 1.0 - exp(-vD / uFogD)));\n#include <opaque_fragment>');
        };
        bm.customProgramCacheKey = () => 'backdrop-tree';
        mats.set(src, bm); tm.push(bm);
      }
      o.material = mats.get(src); o.userData.ownMat = true; o.userData.own = true; o.userData.keepGeo = true;
    });
    grp.add(f.grp);
  }
  return view.backdrop = { grp, mat, relight() { const l = sceneryLight(view.look, view.sunDir, view.lookName); mat.userData.light(l); sm.uniforms.uNight.value = l.night; if (sp) sp.visible = l.night > 0; for (const b of tm) b.color.copy(treeCol(l)); } };
}
