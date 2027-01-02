// What fills each set: lamps, furniture, clutter and wear.
import * as THREE from './three.js';
import { PROPS } from './props.js';
import { column } from './arch.js';
import { inside } from '../core/layout.js';
import { clamp, TAU, rng } from '../core/util.js';

const PI = Math.PI, H2 = PI / 2;
export const SIGNS = {
  fastfood: ['ZAPIEKANKI', '#ffffff', '#1840b0'], chicken: ['BIG SHOT CHICKEN', '#ffe08a', '#7a1a10'], reststop: ['SAFE ROOM', '#bfe8d0', '#1c2a24'], kitchen: ['FREE MANA TOAST', '#cfe6ff', '#1a2430'],
  shelter: ['ABRI · SAFE ROOM', '#ffffff', '#1d4fa0'], gym: ['NO PAIN · NO GAIN', '#ff6a20', '#111'], rave: ['PORKCHOP EXPRESS', '#ff60d0', '#1a0020'], pound: ['CANIL MUNICIPAL', '#ffffff', '#204060'],
  distillery: ['LIVE · LAUGH · LOVE', '#fff0d0', '#5a3a20'], studio: ['AFTER HOURS', '#ffd890', '#1a0c40'], deathwatch: ['DEATH WATCH EXTREME', '#ff3020', '#100000'], guild: ['TUTORIAL GUILD', '#e8c890', '#2a1a10'],
  workshop: ['GOBLIN WORKS', '#ffa040', '#201008'], menagerie: ['PRIZE PENS', '#ffd060', '#301808'],
};
// props that stand with their backs to a wall
const BACKED = new Set(['weaponrack', 'caskstack', 'boxes', 'trough', 'cage', 'speaker', 'mopbucket']);
const TINTS = { banner: [0x7a1c1c, 0x1c3a6a, 0x2c5a2c, 0x5a2a6a], oildrum: [0x2a4a8a, 0x8a2a20, 0x3a6a3a] };
const FLAT = new Set(['debris', 'litter', 'grate', 'candles', 'shrooms', 'lantern', 'books', 'cone', 'bucket']);

/** A prop with a soft contact shadow beneath it. */
function put(w, n, x, z, ry = 0, s = 1, tint = null, y = 0) {
  const P = PROPS[n]; if (!P) return;
  w.prop(n, x, z, ry, s, tint, y);
  if (y > 0.2 || FLAT.has(n)) return;
  const b = P.box, sx = (b.max.x - b.min.x) * s, sz = (b.max.z - b.min.z) * s, cx = (b.max.x + b.min.x) / 2 * s, cz = (b.max.z + b.min.z) / 2 * s, c = Math.cos(ry), sn = Math.sin(ry);
  const ox = x + cx * c + cz * sn, oz = z - cx * sn + cz * c;
  w.D.owner = { x, z };
  w.D.floor('shade', ox, oz, sx * 1.5 + 0.4, sz * 1.5 + 0.4, ry, 0.8);
  if (b.min.y * s < 0.15) w.D.floor('contact', ox, oz, sx * 1.55 + 0.1, sz * 1.55 + 0.1, ry, 0.55);
  w.D.owner = null;
}
const depth = n => PROPS[n] ? -PROPS[n].box.min.z : 0.4;

export function dress(w) { furnish(w); if (w.def.style !== 'studio') finish(w); }

// Small things that gather along the foot of walls, and the marks left on floors and walls.
const LITTER = {
  hall: ['debris', 'bones', 'bucket'], tunnel: ['debris', 'bones'], floor2: ['litter', 'debris', 'cone'], kennel: ['bones', 'debris'], ruins2: ['debris', 'bones'],
  guild: ['books', 'candles'], fastfood: ['litter'], chicken: ['litter'], reststop: ['litter'], kitchen: ['bucket'], trailer: ['litter'],
  workshop: ['debris', 'bucket', 'scrap'], ruins: ['debris', 'bones'], camp: ['litter', 'luggage', 'watercans'], gym: ['kettles', 'weights'], shelter: ['luggage', 'watercans', 'litter'],
  distillery: ['jugpile', 'debris'], pound: ['bones', 'bucket', 'litter'], menagerie: ['bones', 'debris', 'bucket'],
};
const MARKS = { guild: ['scuff', 'prints'], fastfood: ['scuff'], chicken: ['scuff', 'prints', 'papers'], reststop: ['scuff', 'papers', 'prints'], kitchen: ['scuff', 'prints'], trailer: ['scuff'], greenroom: [],
  gym: ['scuff', 'scuff'], shelter: ['scuff', 'papers', 'prints'], camp: ['papers', 'prints', 'grit'], workshop: ['grit', 'scuff', 'prints'], pound: ['prints', 'grit'], distillery: ['prints', 'grit'] };
// Sets where daylight or lamplight falls through the dusty air in visible shafts: colour and strength.
const SHAFTS = { hall: [[0.55, 0.65, 1], 0.1], tunnel: [[0.5, 0.65, 1], 0.1], camp: [[0.7, 0.75, 1], 0.07], workshop: [[1, 0.7, 0.4], 0.08], ruins: [[1, 0.5, 0.25], 0.1], menagerie: [[1, 0.8, 0.5], 0.09],
  nest: [[1, 0.75, 0.45], 0.1], hoard: [[1, 0.6, 0.35], 0.08], distillery: [[0.8, 1, 0.6], 0.08], floor2: [[0.8, 0.9, 1], 0.07], ruins2: [[1, 0.5, 0.25], 0.1], gym: [[0.9, 0.95, 1], 0.05], shelter: [[0.85, 0.92, 1], 0.05], pound: [[1, 0.7, 0.6], 0.06] };

function finish(w) {
  const L = w.L, d = w.def, set = L.set, r = rng(L.seed * 31 + 7), hi = !!w.q.detail, room = d.style === 'room', round = d.arch === 'cave' || d.arch === 'dome';
  const taken = w.B.list.map(o => [o.x, o.z]), clear = (x, z, m) => !taken.some(p => Math.abs(p[0] - x) < m && Math.abs(p[1] - z) < m) && !w.piers.some(p => Math.hypot(p.x - x, p.z - z) < 1) && !w.posts.some(p => Math.hypot(p.x - x, p.z - z) < p.r + 0.5);
  const litter = LITTER[set] || [], marks = MARKS[set] || (round ? ['grit'] : d.arch === 'concrete' ? ['grit', 'prints', 'papers', 'scuff'] : ['grit', 'grit', 'prints']);
  const modern = d.arch === 'concrete' || d.arch === 'shed';
  if (!round) for (const e of w.E) {
    const ry = Math.atan2(e.nx, e.nz);
    // occlusion gathers where wall meets floor
    for (let t = 0; t < e.len - 0.5; t += 6) { const len = Math.min(7, e.len - t + 0.5), [x, z] = w.along(e, t + len / 2, 0.45); w.D.floor('skirt', x, z, len + 1, 1.1, ry + PI, room ? 0.35 : 0.5); }
    for (let t = r.range(0.8, 3); t < e.len - 0.8; t += r.range(2.5, 6) * (hi ? 1 : 2.2)) {
      const [x, z] = w.along(e, t, r.range(0.45, 0.9));
      if (marks.length && r() < 0.5) w.D.floor(r.pick(marks), x, z, r.range(1.2, 2.4), undefined, r() * TAU, room ? 0.5 : 0.8);
      if (litter.length && r() < (room ? 0.35 : 0.55) && clear(x, z, 1.3) && !w.nearSpot(x, z, room ? 1.6 : 2.5) && !(L.keep || []).some(k => x > k.x0 - 0.5 && x < k.x1 + 0.5 && z > k.z0 - 0.5)) {
        const n = r.pick(litter), big = !FLAT.has(n);
        if (!(room && big)) { put(w, n, x, z, r() * TAU, n === 'scrap' ? 0.5 : r.range(0.7, 1.05)); taken.push([x, z]); }
      }
      if (!room && r() < 0.25) { const [wx, wz] = w.along(e, t); if (clear(wx, wz, 1.5)) { if (modern) w.D.wall('leak', wx, L.h - 2.2, wz, ry, 1.6, 2.6, 0.7); else if (d.style === 'dungeon' && r() < 0.12) w.D.wall('tally', wx, 1.6, wz, ry, 0.9, 0.9, 0.4); else w.D.wall('moss', wx, 1.0, wz, ry, 2.4, 1.6, 0.8); } }
      else if (room && d.grime && r() < 0.4) { const [wx, wz] = w.along(e, t, d.wainscot ? 0.045 : 0); w.D.wall('scuff', wx, 0.5, wz, ry, 1.6, 0.8, 0.6); }
    }
  }
  if (modern && !round) for (const m of w.mouths) w.D.floor('hazard', m.x, m.z, m.span - 0.6, 1.6, m.ry, 0.8);
  if (!room && set !== 'rave') for (const q of L.rects) {
    const n = Math.round((q.x1 - q.x0) * (q.z1 - q.z0) / (hi ? 70 : 200));
    for (let i = 0; i < n && marks.length; i++) w.D.floor(r.pick(marks), r.range(q.x0 + 1, q.x1 - 1), r.range(q.z0 + 1, q.z1 - 1), r.range(1.5, 3), undefined, r() * TAU, 0.6);
  }
  const S = SHAFTS[set];
  if (S && !L.open) {
    const spots = [];
    for (const q of L.rects) {
      const cx = (q.x0 + q.x1) / 2, cz = (q.z0 + q.z1) / 2, len = q.z1 - q.z0, wid = q.x1 - q.x0;
      if (L.rects.length === 1) { const k = Math.max(1, Math.min(3, Math.round(len / 16))); for (let i = 0; i < k; i++) spots.push([cx + (i % 2 ? 1 : -1) * wid * 0.22, q.z0 + (i + 0.6) / (k + 0.2) * len]); }
      else if (q.tag === 'room' && r() < 0.6) spots.push([cx + r.range(-2, 2), cz + r.range(-2, 2)]);
    }
    spots.slice(0, hi ? 6 : 2).forEach(([x, z]) => {
      const top = (w.ceilAt ? w.ceilAt(x, z) : w.top || L.h) + 0.5, R = L.rects.length === 1 ? 2.6 : 1.8;
      const b = w.shaft(x - 1.2, top, z + 0.8, R, top * 1.05, S[0], S[1]); b.rotation.set(0.12, 0, 0.16);
      w.light(x, 2.5, z, S[0], 0.35, 9).glow = 0;
    });
  }
}

function furnish(w) {
  const L = w.L, d = w.def;
  if (d.style === 'dungeon') return dungeon(w);
  if (d.style === 'studio') return w.studio(L.rects[0].x1, L.rects[0].z1, L.h);
  const q = L.rects[0], X = q.x1, Z = q.z1, r = w.r;
  const K = {
    w, L, d, r, X, Z, H: L.h, S: L.spots, set: L.set, hi: !!w.q.detail,
    put: (...a) => put(w, ...a),
    // against a wall: back (+z), front (-z), left (+x), right (-x)
    back: (n, x, s = 1, t = null, gap = 0.1) => put(w, n, x, Z - depth(n) * s - gap, PI, s, t),
    front: (n, x, s = 1, t = null, gap = 0.1) => put(w, n, x, -Z + depth(n) * s + gap, 0, s, t),
    left: (n, z, s = 1, t = null, gap = 0.1) => put(w, n, X - depth(n) * s - gap, z, -H2, s, t),
    right: (n, z, s = 1, t = null, gap = 0.1) => put(w, n, -X + depth(n) * s + gap, z, H2, s, t),
    on: (side, n, a, y, s = 1, t = null, gap = 0) => { const [x, z, ry] = wallAt(side, a, X, Z, gap); w.B.add(n, x, y, z, ry, s, t); },
    decal: (side, k, a, y, wd, ht, al = 1, col = null) => { const [x, z, ry] = wallAt(side, a, X, Z, 0.05); w.D.wall(k, x, y, z, ry, wd, ht, al, col); },
    sign: (side, a, y, text, fg, bg, wd = 3, k = 1) => { const [x, z, ry] = wallAt(side, a, X, Z, d.style === 'room' ? 0.08 : 0.75); return w.sign(text, fg, bg, x, y, z, ry, wd, k); },
    scatter: (list, n, inset = [1, 3.5]) => { for (let i = 0; i < (w.q.detail ? n : n / 2); i++) { const side = r() < 0.5 ? -1 : 1, x = side * (X - r.range(...inset)), z = r.range(-Z + 2, Z - 2); if (w.nearSpot(x, z, 3)) continue; const nm = r.pick(list); put(w, nm, x, z, r() * TAU, r.range(0.9, 1.3), TINTS[nm] ? r.pick(TINTS[nm]) : null); } },
    strew: (list, n, rad = 1) => { for (let i = 0; i < (w.q.detail ? n : n / 3); i++) put(w, r.pick(list), r.range(-X + 1, X - 1) * rad, r.range(-Z + 1, Z - 1) * rad, r() * TAU, r.range(0.8, 1.3)); },
    wear: (k, n, s0 = 2, s1 = 5, a = 0.8) => { for (let i = 0; i < n; i++) w.D.floor(k, r.range(-X + 1, X - 1), r.range(-Z + 1, Z - 1), r.range(s0, s1), undefined, r() * TAU, a); },
    screens: (x, y, z, s = 1) => { w.B.add('screens', x, y, z, PI, s); w.screenAt = { x, y: y + 0.5 * s, z: z - 0.07 * s, ry: PI, s }; },
  };
  if (d.style === 'room') return room(K);
  hall(K);
}
function wallAt(side, a, X, Z, gap) { return side === 'b' ? [a, Z - gap, PI] : side === 'f' ? [a, -Z + gap, 0] : side === 'l' ? [X - gap, a, -H2] : [-X + gap, a, H2]; }

// ------------------------------------------------------------------ corridors
function sconce(w, e, t, y = 2.3, s = 1.3, power = 1.25) {
  const [x, z, ry] = w.along(e, t), d = w.def;
  w.B.add('sconce', x, y, z, ry, s);
  const [fx, fz] = w.along(e, t, 0.32 * s), fy = y + 0.42 * s;
  w.fires.push({ x: fx, y: fy, z: fz, s: 0.25 * s });
  const [lx, lz] = w.along(e, t, 1.2); w.light(lx, y + 0.7, lz, d.light, power, 15, 1).at = { x: fx, y: fy + 0.25, z: fz };
  w.D.wall('soot', x, fy + 0.9, z, ry, 1.3, 2.2, 0.8);
}

function dungeon(w) {
  const L = w.L, d = w.def, r = w.r, H = L.h, hi = !!w.q.detail, set = L.set;
  const nearPier = (x, z, m) => w.piers.some(p => Math.hypot(p.x - x, p.z - z) < m) || w.mouths.some(p => Math.hypot(p.x - x, p.z - z) < p.span / 2 + m);
  const taken = [];
  const free = (x, z, m) => !taken.some(p => Math.hypot(p[0] - x, p[1] - z) < m);
  let k = 0;
  for (const e of w.E) {
    const n = Math.max(e.len > 3 ? 1 : 0, Math.floor(e.len / 9));
    for (let i = 0; i < n; i++) {
      let t = (i + 0.5) / n * e.len + (k % 2 ? 1.3 : -1.3) * (e.len > 8 ? 1 : 0); k++;
      if (k % 2 && e.len < 12 && w.E.length > 12) continue;
      t = clamp(t, 1, e.len - 1);
      for (const o of [0, 1.2, -1.2, 2]) { const tt = clamp(t + o, 0.8, e.len - 0.8), [x, z] = w.along(e, tt); if (!nearPier(x, z, 0.9)) { t = tt; break; } }
      const [x, z, ry] = w.along(e, t); taken.push([x, z]);
      if (d.lamp === 'fire') { const [fx, fz] = w.along(e, t, 1); put(w, 'charred', fx, fz, r() * 6, 0.8); w.fire(fx, 0.3, fz, 0.9, 1.3); w.D.floor('scorch', fx, fz, 4); }
      else if (d.lamp === 'cage') { w.B.add('cagelamp', x, 2.8, z, ry, 1.5); const [fx, fz] = w.along(e, t, 0.3), [lx, lz] = w.along(e, t, 1.2); w.light(lx, 3, lz, d.light, 1.2, 15, r() < 0.15 ? 1 : 0).at = { x: fx, y: 2.8, z: fz }; }
      else sconce(w, e, t);
    }
    for (let t = 1.5; t < e.len - 1.5; t += r.range(3.5, 8)) {
      if (r() < (hi ? 0.25 : 0.55)) continue;
      const n2 = r.pick(d.clutter), off = BACKED.has(n2) ? depth(n2) + 0.25 : 0.85, [x, z, ry] = w.along(e, t, off);
      if (w.nearSpot(x, z, 3) || nearPier(x, z, 1.3)) continue;
      taken.push([x, z]);
      put(w, n2, x, z, ry + (BACKED.has(n2) ? 0 : r.range(-0.6, 0.6)), 1, TINTS[n2] ? r.pick(TINTS[n2]) : null);
      if ((n2 === 'cask' || n2 === 'crate' || n2 === 'oildrum') && t + 1.2 < e.len - 1) { const [x2, z2] = w.along(e, t + 1.15, 0.7); if (!nearPier(x2, z2, 0.8)) put(w, n2, x2, z2, r() * 3, 0.85, TINTS[n2] ? r.pick(TINTS[n2]) : null); }
      if (n2 === 'crate' && r() < 0.4) put(w, 'crate', x, z, r() * 3, 0.65, null, 0.9);
      if (r() < 0.5) w.D.floor('stain', x, z, 3.5, 3.5, r() * 6, 0.9);
    }
    // things on the walls
    for (let t = 2.5; t < e.len - 2; t += r.range(5, 10)) {
      const [x, z, ry] = w.along(e, t);
      if (r() < 0.6) w.D.wall(r() < 0.6 ? 'drip' : 'crack', x, r() < 0.5 ? H - 1.6 : 1.8, z, ry, r.range(2, 3.5), r.range(2, 3), 0.7);
      if (!d.walls?.length || r() < 0.45 || nearPier(x, z, 1.2) || !free(x, z, 1.8)) continue;
      const n2 = r.pick(d.walls);
      w.B.add(n2, x, { banner: Math.min(H - 1.1, 4.2), shackles: 2.1, fusebox: 1.5, vent: 3.2 }[n2] || 2, z, ry, n2 === 'banner' ? 1.2 : 1.2, TINTS[n2] ? r.pick(TINTS[n2]) : null);
    }
  }
  // floors and ceilings of each stretch
  const areas = L.rects.map(q => ({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, hx: (q.x1 - q.x0) / 2, hz: (q.z1 - q.z0) / 2, q }));
  for (const a of areas) {
    const area = a.hx * a.hz * 4, n = Math.round(area / (hi ? 45 : 120));
    for (let i = 0; i < n; i++) {
      const x = a.x + r.range(-0.85, 0.85) * a.hx, z = a.z + r.range(-0.85, 0.85) * a.hz;
      w.D.floor(d.lamp === 'fire' ? 'scorch' : set === 'kennel' ? r.pick(['blood', 'stain']) : r.pick(['stain', 'stain', 'crack', d.arch === 'stone' ? 'moss' : 'stain']), x, z, r.range(2, 5), undefined, r() * TAU, 0.75);
      if (d.litter?.length && r() < 0.3) { const nm = r.pick(d.litter); if (nm !== 'bones' || r() < 0.4) put(w, nm, x, z, nm === 'grate' ? 0 : r() * TAU, r.range(0.8, 1.2)); }
    }
    if (d.hang?.length && a.q.tag !== 'nook' && r() < (hi ? 0.8 : 0.4)) {
      const nm = r.pick(d.hang), x = a.x + r.range(-0.6, 0.6) * a.hx, z = a.z + r.range(-0.6, 0.6) * a.hz, top = (w.ceilAt ? w.ceilAt(x, z) : H + (d.arch === 'stone' ? 1.2 : 0));
      if (nm === 'hangcage' && top < 6.5) w.B.add('chain', x, top, z, 0, 0.8); else w.B.add(nm, x, top, z, r() * TAU, nm === 'hangcage' ? 0.9 : top > 7 ? 1.5 : 0.9);
    }
    if (a.q.tag === 'room' && d.lichen && hi) for (let i = 0; i < 2; i++) { // glowing growth in the corners
      const x = a.x + (r() < 0.5 ? -1 : 1) * (a.hx - 1.1), z = a.z + (r() < 0.5 ? -1 : 1) * (a.hz - 1.1);
      if (inside(L, x, z) && !w.nearSpot(x, z, 2)) { const c = new THREE.Color(...d.lichen); put(w, 'shrooms', x, z, r() * 6, 1.6, c.getHex()); }
    }
    if (a.q.tag === 'room' && d.arch === 'concrete' && set === 'floor2') { w.B.add('striplight', a.x, H - 0.6, a.z, 0, 1.4); w.light(a.x, H - 1, a.z, [0.85, 0.92, 1], 0.7, 14); }
  }
  if (L.spots.stash) { const s = L.spots.stash; put(w, 'candles', s.x + 1.3, s.z + 0.8, 0, 1.4); put(w, 'candles', s.x - 1.2, s.z - 0.6, 2, 1.2); w.light(s.x, 1.2, s.z, [1, 0.7, 0.35], 0.6, 8, 1); w.D.floor('rug', s.x, s.z, 3, 3.4, 0, 1); }

  // landmark at the far end
  const end = L.spots.end;
  if (L.open) return;
  if (L.lay === 'entry') {
    w.clearNear(5, 34, 2); w.prop('neonsign', 4.8, 34.2, -H2, 1.1); w.light(3.5, 3.5, 34.2, [1, 0.3, 0.8], 1.4, 14);
    w.prop('door', -25.8, 23.5, H2, 1.1); w.sign('TUTORIAL GUILD', '#ffd890', '#2a1a10', -25.5, 3.6, 23.5, H2, 3);
    w.light(-23, 3, 23.5, [1, 0.8, 0.5], 1.2, 10);
    for (const e of w.lights) if (e.x > 6) e.power *= 0.25;
    // the great doors behind
    w.clearNear(0, -6, 3.6); w.prop('gate', 0, -5.6, 0, 0.62);
    w.geo('trim').push(5.3, 0, 39, H2); w.geo('trim').spandrel(6, 4.2, 1.6, H + 3, 0.7, 9, { ring: 0.4 }); w.geo('trim').pop();
    w.geo('trim').push(-5.3, 0, 23.5, H2); w.geo('trim').spandrel(7, 4.2, 1.8, H + 3, 0.7, 9, { ring: 0.4 }); w.geo('trim').pop();
  } else if (L.lay === 'road') {
    if (set === 'hall') { w.prop('portcullis', 0, 70, PI, 1.6); const g = w.geo('trim'); g.push(0, 0, 70.5); g.spandrel(14, 8.5, 0.4, w.top + 1, 1.2, 8); g.pop(); for (const s of [-1, 1]) g.box(s * 6.3, 0, 70.5, 1.6, 9, 1.4); }
    else { w.prop('door', 0, 68, PI, 1.3); const g = w.geo('wall'); g.box(0, 0, 69, 14, H, 1); w.sign('SAFE ROOM', '#a0ffb0', '#10281a', 0, 4.6, 68.3, PI, 3.4); w.light(0, 4, 65, [0.5, 1, 0.6], 1.5, 16); w.B.add('exitsign', 0, 4.0, 68.5, PI, 1.5); }
  } else {
    const e = w.E.filter(e => e.len > 4).sort((a, b) => Math.hypot((a.ax + a.bx) / 2 - end.x, (a.az + a.bz) / 2 - end.z) - Math.hypot((b.ax + b.bx) / 2 - end.x, (b.az + b.bz) / 2 - end.z))[0];
    if (e) {
      // keep the doorway clear of lamps
      const [x, z, ry] = w.along(e, e.len / 2, 0.15);
      w.clearNear(x, z, 2.6);
      w.prop(L.seed % 10 > 1 || r() < 0.5 ? 'door' : 'bossdoor', x, z, ry, L.h < 5.2 ? 0.9 : 1); const [lx, lz] = w.along(e, e.len / 2, 2); w.light(lx, 3.2, lz, [0.6, 1, 0.7], 1, 10);
    }
  }
}

// ------------------------------------------------------------------ rooms
function room(K) {
  const { w, d, X, Z, H, S, set, put: P } = K, sg = SIGNS[set];
  if (set === 'greenroom') w.B.add('rounddoor', 0, 0, -Z, 0, 1, 0x60a0ff);
  else if (set === 'guild') w.prop('door', 0, -Z + 0.12, 0, 1);
  else { w.B.add('wc', 0, 0, -Z + 0.08, 0, 1.25, 0x5a6068); w.B.add('exitsign', 0, 3.05, -Z, 0, 1.2); }

  if (set === 'guild') {
    w.lit('hearth', 0, Z - 0.5, PI, 1, 1.6); w.D.floor('shade', 0, Z - 0.6, 4, 2.4);
    P('logs', 2.0, Z - 0.45, 0.2); P('armchair', 2.5, Z - 1.7, -1.9);
    P('desk', S.desk.x, S.desk.z + 0.3, PI); P('chair', S.desk.x + 0.2, S.desk.z - 0.6, 0.3);
    K.back('shelf', 3.5); K.back('curios', 5.4); K.back('shelf', -2.6 + 0.1, 0.8);
    // the sideboard Donut sits on
    P('cabinet', S.shelf.x + 0.6, S.shelf.z, -H2, 1);
    K.left('curios', 1.2 - 0.1); K.left('shelf', -0.75);
    P('bed', S.bed.x + 0.8, S.bed.z - 0.6, 0); P('books', S.bed.x - 0.3, -Z + 0.5, 0.4); P('candles', X - 0.35, -1.95, 0, 1.1);
    w.D.floor('oval', -2.4, 0.2, 5.4, 4, 0.2, 1);
    for (const [x, z, a] of [[-4.7, 1.3, 1.9], [-4.2, 0.1, 2.5], [-5.0, -1.0, 1.2], [-3.9, -2.5, 0.5], [-5.3, -3.2, 2.2]]) P('schooldesk', x, z, a);
    w.B.add('schooldesk', -2.8, 0.24, -4.4, 0.8, 1, null, 0, H2);
    K.on('r', 'chalkboard', -0.8, 2.1, 1.1);
    K.right('shelf', 1.6); P('globe', -X + 0.7, -Z + 0.8); P('urns', -4.6, -Z + 0.45, 0.5, 0.9); P('books', -X + 0.6, 0.5 - 3.0, 1);
    K.on('f', 'banner', 2.6, 3.6, 1, 0x6a1c2a); K.on('f', 'banner', -2.6, 3.6, 1, 0x1c3a6a); K.on('b', 'banner', -4.4, 3.8, 0.9, 0x2c5a2c);
    w.B.add('chandelier', 0, H - 1.0, 0, 0, 1.1); w.light(0, H - 1.1, 0, d.light, 0.55, 11, 1).glow = 0.6;
    for (const [x, z, ry] of [[X, -3.4, -H2], [-X, -3.4, H2], [-X, 3.6, H2]]) { w.B.add('sconce', x, 2.1, z, ry, 1.1); const fx = x + Math.sin(ry) * 0.35, fz = z + Math.cos(ry) * 0.35; w.fires.push({ x: fx, y: 2.58, z: fz, s: 0.25 }); w.light(x + Math.sin(ry), 2.6, z + Math.cos(ry), d.light, 0.9, 10, 1).at = { x: fx, y: 2.8, z: fz }; }
    return;
  }

  // ceiling lamps
  const nl = X > 5 ? 2 : 1;
  for (let i = 0; i < nl * 2; i++) {
    const x = nl === 1 ? 0 : (i % 2 ? 1 : -1) * X * 0.45, z = (i < nl ? -1 : 1) * Z * 0.4;
    if (d.lamp === 'strip') { w.B.add('striplight', x, H - 0.35, z, 0, 1.1); w.light(x, H - 0.8, z, d.light, 1.05, 13, set === 'reststop' && i === 1 ? 1 : 0); }
    else if (set === 'greenroom') { w.light(x, H - 0.6, z, d.light, 0.9, 12).glow = 0.3; w.glow(0xffe0b0, 2.5).cyl(x, H - 0.03, z, 0.14, 0.14, 0.03, 10); }
    else { w.B.add('lamp', x, H - 1.1, z, 0, 1.2); w.light(x, H - 1.2, z, d.light, 1.1, 13); }
  }
  if (sg) w.sign(...sg, set === 'fastfood' ? 1.5 : 0, H - 0.42, Z - 0.06, PI, set === 'chicken' ? 2.8 : 3.2, 1.0);
  const posters = (list, spots) => spots.forEach(([s, a], i) => K.decal(s, list[i % list.length], a, 2.1, 1.0, 1.25));

  switch (set) {
    case 'fastfood': case 'chicken': {
      const ff = set === 'fastfood', cx = S.counter.x, tint = ff ? 0x2050c0 : 0xc06a20, seat = ff ? 0x2a58c8 : 0x8a2018;
      P('counter', cx, Z - 2.3, PI, 1.0, tint); w.geo('trim').box(cx, 0, Z - 1.45, 3.8, 0.35, 0.9); K.screens(cx, ff ? 2.45 : 2.3, Z - 0.08, ff ? 1.05 : 0.95); // the step lets the cook see over
      P('kitchenline', cx, Z - 0.5, PI, 0.9); K.back('drinks', cx - 3.4, 1, tint);
      if (ff) {
        for (let i = 0; i < 4; i++) P('booth2', -X + 0.75, -Z + 1.6 + i * 2.7, H2, 1, seat);
        P('playground', X - 1.9, Z - 1.7, -H2 - 0.7, 0.8);
        for (let i = 0; i < 2; i++) P('booth2', X - 0.75, -Z + 1.6 + i * 2.7, -H2, 1, seat);
        K.front('trashbin', -2.2, 1, tint); K.front('trashbin', 2.2, 1, tint); P('plantpot', 3.4, -Z + 0.5); P('plantpot', -3.4, -Z + 0.5);
        K.back('wc', -5.2, 1, 0x3050a0, 0.08); K.back('wc', -6.6, 1, 0xa04070, 0.08);
        posters(['poster1', 'poster2'], [['r', -Z + 2.9], ['r', -Z + 5.6], ['r', -Z + 8.3], ['l', -Z + 2.95], ['f', 5.2], ['f', -5.2]]);
        K.sign('f', 0, 3.7, 'SMACZNEGO!', '#ffffff', '#1840b0', 3, 0.9);
      } else {
        for (let i = 0; i < 3; i++) P('booth2', X - 0.75, -Z + 4.6 + i * 2.7, -H2, 1, seat);
        P('booth2', -X + 0.75, -Z + 1.6, H2, 1, seat); K.right('vending', 2.4); K.right('wirerack', 4.4);
        K.front('trashbin', 2.4, 1, 0x6a4a30); K.front('wc', -4.5, 1, 0x806040, 0.08); K.front('wc', 4.8, 1, 0x806040, 0.08);
        posters(['poster3'], [['l', -Z + 5.95], ['l', -Z + 8.65], ['r', 0.2], ['f', -2.6]]);
        K.wear('stain', 8, 2, 4, 0.8); K.on('r', 'wallclock', -2.5, 2.8);
      }
      w.light(cx, 2.8, Z - 1, [0.5, 0.7, 1], 0.6, 8).glow = 0.4;
      break;
    }
    case 'reststop':
      K.screens(0, 1.75, Z - 0.08, 1);
      K.back('waitchairs', -3.9, 1, 0x3a6a5a); K.back('waitchairs', 3.9, 1, 0x3a6a5a);
      // cots behind curtains along the left wall; the one at the bed is the story's
      for (const z of [S.bed.z + 2.2, S.bed.z + 4.4, S.bed.z + 6.6]) if (z < Z - 1.4) P('cot', X - 1.3, z, -H2);
      for (const z of [S.bed.z - 1.1, S.bed.z + 1.1, S.bed.z + 3.3, S.bed.z + 5.5]) w.B.add('curtain', X - 1.25, 0, z, H2, 1);
      K.right('wc', 2.6, 1, 0x607080, 0.08); K.right('wc', 1.1, 1, 0x806070, 0.08); K.on('r', 'fountain', -0.6, 0); K.on('r', 'sink', -2.2, 0);
      K.front('waitchairs', -3.8, 1, 0x3a6a5a); K.on('f', 'wallclock', 3, 2.6); K.front('trashbin', 2.2, 1, 0x4a5a50); P('mopbucket', -X + 0.8, -Z + 2.2, 0.5);
      K.wear('stain', 8, 2, 4); K.decal('b', 'drip', -4, H - 1, 3, 2, 0.6); K.decal('r', 'crack', -3.8, 2.2, 2, 2, 0.6);
      w.light(0, 2.4, Z - 1, [0.5, 0.7, 1], 0.6, 8).glow = 0.4;
      break;
    case 'kitchen': {
      K.screens(0, 2.0, Z - 0.08, 1);
      P('counter', 0, Z - 0.6, PI, 1, 0x8890a0); w.B.add('toastertop', 0.2, 1.065, Z - 0.65, PI, 1.3);
      K.right('freezer', 2.6, 1.1); w.light(-X + 3, 2.2, 2.6, [0.6, 0.8, 1], 0.4, 6).glow = 0;
      K.left('wc', 3.2, 1, 0x708090, 0.08); K.left('wc', 1.6, 1, 0x708090, 0.08); K.on('l', 'sink', 0, 0);
      P('cot', -X + 1, -Z + 2, 0); P('foldchair', -X + 2.4, -0.4, 1.2); P('foldchair', -X + 2.7, 0.5, 1.9);
      K.front('wirerack', 3.6); K.back('wirerack', 4.2); K.front('prep', -3.2);
      // the hood and capped pipes where the appliances stood
      const g = w.geo('trim', ['plate', 1.5, [0.9, 0.9, 0.95]]);
      g.box(-X + 0.6, 2.3, -3.2, 1.2, 0.5, 3.2, { bottom: true }); g.box(-X + 0.4, 2.8, -3.2, 0.7, H - 2.8, 0.8);
      g.tube([[-X + 0.1, 0.6, -4.8], [-X + 0.1, 0.6, -1.6]], 0.03); for (let i = 0; i < 4; i++) g.tube([[-X + 0.1, 0.6, -4.4 + i * 0.8], [-X + 0.3, 0.6, -4.4 + i * 0.8]], 0.025);
      g.box(0, H - 0.5, 0, X * 2, 0.4, 0.6, { bottom: true });
      K.wear('stain', 6, 2, 3.5); put(w, 'grate', 1.5, 1.5, 0, 0.8);
      break;
    }
    case 'greenroom': {
      const p = w.L.spread[2];
      P('bar', 0, Z - 1.3, PI, 1); K.on('b', 'backbar', 0, 1.25); w.light(0, 2.6, Z - 0.8, [1, 0.75, 0.45], 0.7, 7).glow = 0.5;
      for (const x of [-1.1, 1.1]) P('stool', x, Z - 2.1);
      K.right('sofa', 0.3, 1.1, 0x2840b0); K.front('sofa', 3.2, 1, 0x2840b0); P('coffeetable', -X + 2.3, 0.3);
      for (const z of [-2.6, 2.8]) { K.on('l', 'seaview', z, 1.8, 1, null, 0.06); w.light(X - 1, 1.8, z, [0.5, 0.65, 1], 0.45, 6).glow = 0.3; }
      K.on('l', 'seaview', p[1], 1.6, 1.3, null, 0.06); w.light(X - 1, 1.7, p[1], [0.5, 0.65, 1], 0.6, 6).glow = 0.3;
      K.on('r', 'seaview', 0.3, 2.2, 1.1, null, 0.06);
      for (const [x, z] of [[X - 0.6, Z - 0.6], [-X + 0.6, Z - 0.6], [-X + 0.6, -Z + 0.6]]) { P('floorlamp', x, z); w.light(x * 0.9, 1.7, z * 0.9, [1, 0.8, 0.55], 0.4, 5).glow = 0.6; }
      P('plantpot', X - 0.6, -Z + 0.6, 0, 1.3); P('plantpot', -2.2, -Z + 0.5, 1, 1.2); P('cushion', 2.6, -1.6, 0, 0.8);
      w.glow(0xffc070, 1.5).box(0, H - 0.2, Z - 0.12, X * 2 - 0.4, 0.04, 0.04); w.glow(0xffc070, 1.5).box(0, H - 0.2, -Z + 0.12, X * 2 - 0.4, 0.04, 0.04);
      break;
    }
    case 'trailer':
      P('trailerchair', -0.7, Z - 1.6, PI); P('trailerchair', 0.7, Z - 1.6, PI);
      K.on('b', 'console', 0, 0.1); K.on('l', 'console', 0.5, 0.1, 0.8); K.on('r', 'vent', 0, 2.4); K.on('r', 'fusebox', -1.5, 1.4);
      w.glow(0x40a0ff, 1.6).lathe([[1.3, 0.01], [1.2, 0.012]], 32, 0, TAU, { z: 0.6 });
      for (const s of [-1, 1]) for (let z = -Z + 1; z < Z; z += 1.75) w.geo('trim').box(s * (X - 0.08), 0, z, 0.16, H, 0.2);
      w.light(0, 1.5, Z - 1, [0.3, 0.6, 1], 0.6, 6);
      break;
  }
}

// ------------------------------------------------------------------ halls and arenas
function hall(K) {
  const { w, L, d, r, X, Z, H, S, set, put: P, hi, scatter, strew, wear } = K, sg = SIGNS[set];
  const round = d.arch === 'cave' || d.arch === 'dome';
  // a point around the edge of the fighting floor
  const rim = (a, k = 1) => { const R = Math.min(X, Z) * k; return round ? [Math.sin(a) * R, Math.cos(a) * R] : [clamp(Math.sin(a) * R * 1.3, -X + 1.5, X - 1.5), clamp(Math.cos(a) * R * 1.3, -Z + 1.5, Z - 1.5)]; };
  const per = d.style === 'arena' ? 8 : 6;
  for (let i = 0; i < per; i++) {
    const side = i % 2 ? 1 : -1, k = Math.floor(i / 2), n = per / 2; let z = -Z + (k + 0.5) / n * Z * 2, x = side * (X - 1.6);
    if (round) [x, z] = rim((i + 0.5) / per * TAU, 1.0);
    if (set === 'menagerie' && k === 2) { z = 17.5; x = side * 6.5; }
    if (d.lamp === 'brazier') { w.lit('brazier', x, z, 0, 1.4, 1.8); w.D.floor('shade', x, z, 2.4); }
    else if (d.lamp === 'fire') { if (set === 'ruins' && (k < 1 || i % 3 === 0)) continue; P(set === 'hoard' ? 'bags' : 'charred', x, z, r() * 6, 1.5); w.fire(x, 0.6, z, 1.5, 2.2); w.D.floor('scorch', x, z, 6); }
    else if (d.lamp === 'rave') { const c = [[1, 0.2, 0.8], [0.2, 0.6, 1], [0.6, 0.2, 1], [1, 0.5, 0.1]][i % 4]; const l = w.light(x * 0.7, 6, z * 0.7, c, 2.2, 24); l.pulse = i; l.glow = 0.8; }
    else { const y = Math.min(H - 2.5, 7.5), lx = x * 0.55; w.B.add(d.lamp === 'strip' ? 'striplight' : 'lamp', lx, y, z, d.lamp === 'strip' ? H2 : 0, 2.2); w.light(lx, y - 0.5, z, d.light, 2.3, 24).glow = 0.5; }
  }
  w.light(0, H - 2, 0, d.light, d.style === 'arena' ? 1.5 : 1.0, 30);
  if (sg && !round && set !== 'distillery' && set !== 'pound') w.sign(...sg, set === 'workshop' ? 1.5 : 0, set === 'workshop' ? 6.4 : Math.min(H - 1.5, 6.8), Z - 0.75, PI, set === 'workshop' ? 6 : 8, 1.2);
  const tr = w.geo('trim');

  switch (set) {
    case 'hoard':
      for (let i = 0, n = hi ? 20 : 12; i < n; i++) { const a = i / n * TAU, [x, z] = rim(a, r.range(1.2, 1.28) + (Math.cos(a) < -0.8 ? 0.15 : 0)); P(hi && i % 2 ? 'trash' : 'heap', x, z, r() * 6, r.range(1.8, 2.6), null, -0.3); }
      for (let i = 0, n = hi ? 12 : 6; i < n; i++) { const [x, z] = rim((i + 0.5) / n * TAU, 1.42); w.prop('heap', x, z, r() * 6, r.range(2.4, 3.0), null, 2); }
      for (let i = 0; i < 8; i++) { const [x, z] = rim(i * 0.785 + 0.2, 1.04); P(i % 2 ? 'junk' : 'tyres', x, z, r() * 6, 1.3); }
      for (let i = 0; i < 22; i++) { const [x, z] = rim(r() * TAU, r.range(0.95, 1.1)); P(r.pick(['bags', 'bags', 'crate', 'cask']), x, z, r() * 6, r.range(1, 1.4)); }
      strew(['litter'], 22, 0.85); wear('stain', 14, 3, 7); wear('goo', 5, 2, 4, 0.6);
      // the corrugated walls of a dumpster, half buried
      { const g = w.geo('trim', ['corrugated', 4, [0.25, 0.45, 0.3]]); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + 0.3, [x, z] = rim(a, 1.5); g.push(x, 0, z, a, 0.12 * (i % 3 - 1)); g.box(0, 0, 0, 9, 7 + (i % 3) * 2, 0.3); g.box(0, 7 + (i % 3) * 2, 0, 9.4, 0.4, 0.6, { bottom: true }); g.pop(); } }
      break;
    case 'workshop': case 'ruins': {
      const burnt = set === 'ruins';
      const eng = w.live('engine', -6.2, 0, Z - 3.2, PI, 1.1); w.prop('bossdoor', 1.5, Z - 0.5, PI, 1.05); if (!burnt) w.anim.push(dt => { eng.userData.parts.fly.rotation.x += dt * 3; }); else eng.rotation.z = 0.12;
      w.D.floor('shade', -6.2, Z - 3.2, 8, 5);
      w.light(-5, 3, Z - 7, [1, 0.5, 0.15], 2.5, 20, 1); w.sparks = burnt ? null : { x: -8.7, y: 2.9, z: Z - 2.5 };
      const pg = w.geo('trim', ['rust', 2, [0.9, 0.7, 0.55]]);
      for (const s of [-1, 1]) { pg.tube([[-5, 4, Z - 2.5], [-5, 7.6, Z - 1], [s * (X - 1), 7.6, Z - 1], [s * (X - 1), 6.5, Z - 4], [s * (X - 1), 6.5, -Z + 2]], 0.25, 8); pg.tube([[s * (X - 1), 6.5, 4], [s * (X - 1), 0, 4]], 0.2, 8); }
      if (!burnt) for (const [z, y, s] of [[-8, 5.2, 1.3], [-5.6, 6.2, 0.8], [9, 5.4, 1.1]]) { const g = w.live('gear', -X + 0.7, y, z, H2, s); w.anim.push(dt => { g.rotation.z += dt * 0.5 / s * (s < 1 ? -1 : 1); }); }
      for (let i = 0; i < 3; i++) { if (!burnt || i === 1) P('dozer', -X + 3.2, -11 + i * 9, H2 + (burnt ? 0.5 : 0), 0.9); }
      if (!burnt) {
        for (let i = 0; i < 4; i++) { K.left('workbench', -12 + i * 7, 1.1, null, 0.5); P('anvil', X - 3.2, -10 + i * 7, 0.4, 1.2); }
        for (let i = 0; i < 8; i++) P(i % 3 ? 'barrel' : 'crate', r.range(5.5, 9.5), Z - r.range(1.2, 3.5), r() * 6);
        P('coal', -8, Z - 7.5, 0, 1.4); P('chopper', X - 3, 12.5, -2);
        P('tyres', -X + 1.6, -6.5); P('tyres', -X + 1.8, 11.5, 2); P('spools', X - 1.5, -15.5); P('spools', -X + 1.8, 2.5, 1); P('scrap', X - 2, 9.8, 3, 1.0);
        for (let i = 0; i < 6; i++) { const x = r.range(-7, 7); w.B.add('chain', x, w.ceilAt ? w.ceilAt(x, 0) : H, -14 + i * 5.5, 0, 1.6); }
        wear('stain', 16, 3, 6); strew(['debris'], 10);
      } else {
        // a wall of fire across the north end
        for (let i = 0; i < 9; i++) { const x = -X + 1.5 + i * (X * 2 - 3) / 8; if (Math.abs(x - 1) < 3.2) continue; w.prop('coal', x, Z - 1.5 - (i % 2), i, 1.6); w.fires.push({ x, y: 0.5, z: Z - 2 - (i % 2), s: 1.8 + (i % 3) * 0.5, a: 0.55 }); }
        for (const x of [-6, 6]) w.light(x, 3, Z - 5, d.light, 2.2, 24, 1).glow = 0.5;
        scatter(['rubble', 'rubble', 'charred', 'scrap', 'boulder'], 22); strew(['debris'], 24); wear('scorch', 14, 4, 8);
        for (let i = 0; i < 6; i++) { tr.push((i % 2 ? 1 : -1) * r.range(5, 9), 0, r.range(-14, 12), r() * 3, r.range(-0.3, 0.3), r.range(-0.3, 0.3)); tr.block(0, -0.3, 0, 1.6, 1.1, 1.2, 0.15); tr.pop(); }
      }
      break;
    }
    case 'camp': {
      const cols = [0x8a4a4a, 0x5a7a6a, 0x6a5a8a, 0x5a6a8a, 0xa08a5a];
      for (let i = 0; i < 12; i++) { const s = i % 2 ? 1 : -1, z = -13 + Math.floor(i / 2) * 4.6 + r.range(-0.5, 0.5); P('mattress', s * (X - 1.8), z, H2 + r.range(-0.15, 0.15), 1, r.pick(cols)); if (r() < 0.6) P(r.pick(['luggage', 'walker', 'blankets', 'foldchair']), s * (X - 1.4), z + 1.9, r() * 6); if (i % 3 === 0) { w.B.add('lantern', s * (X - 3.1), 0, z + 0.9, 0, 1.5); } }
      for (let i = 0; i < 12; i++) P(r.pick(['blankets', 'wheelchair', 'mattress', 'walker', 'luggage']), r.range(-8, 8), r.range(15.5, 18.5), r() * 6, 1, r.pick(cols));
      for (const [x, z] of [[-6.5, 11], [6.5, 12.5], [-7, -9]]) { w.lit('firebarrel', x, z, 0, 1, 1.5); w.D.floor('scorch', x, z, 3); P('foldchair', x + 1.3, z + 0.4, -1.8); P('foldchair', x - 0.3, z - 1.4, 0.2); }
      P('shopcart', S.side.x + 1.6, S.side.z - 0.5, 2); scatter(['crate', 'bags', 'boxes', 'watercans'], 10);
      K.decal('r', 'smiley', 4, 3, 3.2, 3.2); K.decal('l', 'smiley', -6, 3.2, 2.6, 2.6);
      for (let i = 0; i < 4; i++) K.on(i % 2 ? 'l' : 'r', 'banner', -12 + i * 8, 7.2, 1.6, cols[i], 0.1);
      wear('stain', 10);
      break;
    }
    case 'gym': {
      for (let i = 0; i < 4; i++) { K.left('rack', -11 + i * 3, 1.3, null, 0.6); P('treadmill', -X + 2.4, -12 + i * 2.2, -H2, 1.2); }
      for (let i = 0; i < 3; i++) { P('squat', X - 2.6, 3 + i * 4.2, -H2, 1.2); P('bench', [-11, -8, 8][i], Z - 3, PI, 1.3); }
      P('bench', 11, Z - 3, PI, 1.3);
      K.back('cables', -4.5, 1.3, null, 0.6); K.back('cables', 4.5, 1.3, null, 0.6);
      K.right('lockers', 6, 1.3, 0x2a4a8a, 0.6); K.right('lockers', 10.5, 1.3, 0x2a4a8a, 0.6);
      for (let i = 0; i < 3; i++) w.B.add('punchbag', -X + 3, 5.2, -1 + i * 2.2, 0, 1.4);
      tr.box(-X + 3, 5.2, 1.2, 0.2, 0.2, 6, { bottom: true }); for (const z of [-1.8, 4.2]) tr.box(-X + 3, 5.2, z, 0.1, H - 5.2, 0.1);
      for (const [x, z] of [[-13.5, -14], [13.5, -14], [-13.5, 14], [13.5, 14]]) { tr.block(x, 0, z, 1.2, H, 1.2, 0.08); w.geo('trim', ['plaster', 2, [0.9, 0.3, 0.08]]).block(x, 0.3, z, 1.4, 2.2, 1.4, 0.1); w.posts.push({ x, z, r: 0.9 }); }
      // mirrors behind the racks, and the front desk
      const mg = w.glow(0x8090a8, 0.12); for (let i = 0; i < 5; i++) mg.box(X - 0.5, 1.2, -12.4 + i * 2.6, 0.04, 2.6, 2.5);
      P('counter', -7, -Z + 3, 0, 0.9, 0x303848); P('turnstile', -3.6, -Z + 3, 0, 1.1); P('turnstile', 3.6, -Z + 3, PI, 1.1);
      scatter(['weights', 'kettles'], 10, [1.5, 4.5]);
      K.sign('l', 4, 6, 'TODAY IS THE DAY YOU GAIN', '#ffffff', '#c03010', 10, 0.9); K.sign('r', 0, 6, "EXCUSES DON'T BURN CALORIES", '#ffffff', '#103080', 10, 0.9); K.sign('f', 0, 6, 'RELEASE THE BEAST', '#ffcc30', '#151515', 9, 0.9);
      break;
    }
    case 'rave': {
      const ball = w.live('disco', 0, w.top - 6, 0, 0, 3); w.anim.push(dt => { ball.rotation.y += dt * 0.8; });
      const cols = [0xff30c0, 0x30a0ff, 0xa040ff, 0xff8020];
      for (let i = 0; i < 16; i++) { const a = (i + 0.5) / 16 * TAU, R = w.domeR - 0.4; w.glow(cols[i % 4], 2.5).push(Math.sin(a) * R, 0, Math.cos(a) * R, a).box(0, 0.8, 0, 0.25, w.domeH - 1.8, 0.2).pop(); }
      for (let k = 0; k < 3; k++) { const y = 2 + k * 1.8, R = w.domeR - 0.5; w.glow(cols[(k + 1) % 4], 1.6).lathe([[R, y + 0.12], [R, y]], 64); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + 0.4, [x, z] = rim(a, 1.12); if (i % 2) { P('speaker', x, z, a + PI, 2.2); P('speaker', x + Math.cos(a) * 2.4, z - Math.sin(a) * 2.4, a + PI, 1.7); } else { column(tr, x, z, 9, 0.8); w.glow(cols[i % 4], 2).lathe([[1.0, 3], [1.0, 3.3]], 14, 0, TAU, { x, z }); w.glow(cols[i % 4], 2).lathe([[0.95, 6], [0.95, 6.3]], 14, 0, TAU, { x, z }); } }
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; w.B.add('truss', Math.sin(a) * 9, 11, Math.cos(a) * 9, a, 2, cols[i]); }
      w.sign(...sg, 0, 5.5, w.domeR - 1.2, PI, 12, 1.4);
      w.beams(10, 12);
      break;
    }
    case 'shelter':
      for (let i = 0; i < 12; i++) for (const s of [-1, 1]) { const z = -15 + i * 2.5; P(i % 4 === 3 ? 'bunk' : 'cot', s * (X - 1.7), z, H2); if (i % 2 && hi && Math.abs(z) > 6 && !(s > 0 && z > 9)) P('cot', s * (X - 4.4), z + 0.6, H2 + r.range(-0.1, 0.1)); }
      K.screens(0, 2.6, Z - 0.7, 1.5); tr.box(0, 2.2, Z - 0.3, 8, 2.4, 0.6); P('mailbox', 4.6, 17.4, PI, 1.2);
      for (const [x, t] of [[-8, 'HOMMES'], [-6.2, 'FEMMES'], [8, 'DOUCHES']]) { w.B.add('wc', x, 0, Z - 0.1, PI, 1.15, 0x3050a0); w.sign(t, '#ffffff', '#1d4fa0', x, 2.9, Z - 0.2, PI, 1.6, 0.9); }
      for (let i = 0; i < 3; i++) K.on('l', 'sink', 16 + i * 1.1, 0, 1.1);
      P('watercans', -X + 1.5, 16.5, 0.3, 1.2); P('watercans', -X + 1.6, -17.5, 1, 1.2); P('boxes', X - 1.6, -17.5, 0.2, 1.2);
      K.sign('r', 0, 4.5, 'SORTIE DE SECOURS', '#ffffff', '#1a7a40', 4, 1); K.sign('l', -6, 4.5, 'DÉFENSE DE FUMER', '#ffffff', '#a02020', 4, 0.9);
      wear('stain', 12); break;
    case 'distillery': {
      const arena = L.lay === 'arena';
      // the tube from the boss chamber down into a filthy tub
      const pg = w.geo('trim', ['plate', 2, [0.9, 0.9, 0.95]]), tx = arena ? -X + 4 : -5.5, tz = arena ? 6 : 9;
      pg.tube([[0, H - 1.2, Z], [0, H - 1.2, tz + 3], [tx * 0.6, H - 1.6, tz + 1], [tx, H - 3, tz], [tx, 2.2, tz]], 0.3, 10);
      pg.push(tx, 0, tz, 0, 0, 0, [1.6, 1, 1]); pg.lathe([[0.9, 0, 0.6], [1.15, 0.9], [1.2, 0.95], [1.1, 0.95], [0.9, 0.2]], 18); pg.pop();
      w.glow(0x50801a, 0.5).push(tx, 0, tz, 0, 0, 0, [1.6, 1, 1]).cyl(0, 0.7, 0, 1.08, 1.08, 0.02, 18).pop();
      w.light(tx, 2, tz, [0.5, 1, 0.25], 1.2, 10); w.D.floor('goo', tx, tz, 7, 6); w.posts.push({ x: tx, z: tz, r: 1.6 });
      w.lit('still', X - 3.5, Z - 4, -PI * 0.8, 1.4, 1.6);
      P('vat', -X + 3, arena ? -6 : -2, 0, 1.2); w.light(-X + 3, 2, arena ? -6 : -2, [0.4, 1, 0.3], 0.9, 10);
      for (const z of arena ? [-12, 0, 13] : [-14, -8, 15]) K.right('casks', z, 1.1, null, 0.5);
      if (!arena) { for (let i = 0; i < 2; i++) P('bike', X - 2.2, S.side.z - 1.5 + i * 3, -H2, 1.1); const b = w.sign('REV-UP SMOOTHIES!', '#ffffff', '#d0408a', X - 1.2, 5.5, S.side.z, -H2, 5, 0.9); b.rotation.z = 1.25; }
      else for (let i = 0; i < 3; i++) P('bike', X - 2.2, -10 + i * 2.4, -H2, 1.2);
      K.left('alchemy', arena ? 2 : 4, 1.1, null, 0.5); K.left('alchemy', arena ? 6 : -11, 1.1, null, 0.5);
      scatter(['jugpile', 'cask', 'jugpile', 'crate', 'caskstack'], 16); wear('goo', 8, 2, 5, 0.6); wear('stain', 10);
      if (!arena) { w.prop('bossdoor', 0, Z - 0.6, PI, 1.1); w.sign(...sg, 0, 6.4, Z - 0.8, PI, 6, 1.0); }
      else w.sign(...sg, 0, 8, Z - 0.8, PI, 9, 1.0);
      break;
    }
    case 'nest':
      for (let i = 0; i < 16; i++) { const [x, z] = rim(i / 16 * TAU, r.range(0.95, 1.1)); (w.pupae ||= []).push([x, z, r.range(1, 1.8)]); }
      for (let i = 0; i < (hi ? 30 : 12); i++) { const [x, z] = rim(r() * TAU, r.range(1.05, 1.3)), nm = r.pick(['cocoon', 'cocoon', 'eggs', 'boulder']); P(nm, x, z, r() * 6, nm === 'eggs' ? r.range(0.8, 1.3) : r.range(1.2, 2.4)); }
      for (let i = 0; i < (hi ? 14 : 6); i++) { const [x, z] = rim(r() * TAU, r.range(0.5, 1)); w.B.add('roots', x, H + 3, z, r() * 6, 3); }
      for (let i = 0; i < 8; i++) { const [x, z] = rim(i * 0.8, 0.9); P('shrooms', x * 1.12, z * 1.12, i, 2.2, 0xc06020); }
      strew(['bones', 'debris'], 10, 0.8); wear('goo', 12, 3, 6, 0.6);
      break;
    case 'pound':
      for (let i = 0; i < 12; i++) for (const s of [-1, 1]) P('kennel', s * (X - 1.3), -16 + i * 2.6, -s * H2, 1.0);
      w.prop('barndoor', 0, Z - 0.5, PI, 1.15); w.sign(...sg, 0, 7.6, Z - 0.8, PI, 7, 1.1);
      for (const s of [-1, 1]) P('speaker', s * 6, Z - 1.5, PI - s * 0.3, 1.6);
      K.sign('l', -8, 4.6, 'CUIDADO: CÃO BRAVO', '#111111', '#e0b020', 4.5, 0.8); K.sign('r', 4, 4.6, 'ADOTE UM AMIGO', '#ffffff', '#207040', 4.5, 0.8); K.sign('l', 8, 4.6, 'PROIBIDA A ENTRADA', '#ffffff', '#a01818', 4.5, 0.8);
      for (let z = -14; z < 14; z += 7) put(w, 'grate', 0, z, H2, 1.2);
      wear('stain', 14); wear('blood', 5, 2, 3.5, 0.6); strew(['bones'], 5); break;
    case 'menagerie':
      P('bonepile', X - 2.5, -6, 0, 1.8); w.prop('bonepile', X - 1.8, -5.5, 2, 1.4, null, 2.2); w.prop('bonepile', X - 1.2, -6.2, 4, 1.0, null, 4.2); w.posts.push({ x: X - 3, z: -6, r: 3 });
      w.pets = [];
      ['scatterer', 'vespa', 'slime', 'ralph', 'rat', 'sticker', 'grub', 'thug', null].forEach((look, i) => { const [x, z] = L.cages[i]; P('cage', x, z, PI + (i - 4) * 0.12, 1.25); if (look) w.pets.push([x, z, look]); });
      w.light(0, 4, 10, [1, 0.8, 0.55], 1.2, 14);
      for (let i = 0; i < 22; i++) { const a = i / 22 * TAU; if (Math.abs(Math.sin(a)) < 0.35 || (Math.sin(a) > 0 && Math.cos(a) < 0.1)) continue; P('chair', Math.sin(a) * 9, Math.cos(a) * 9 - 3, a + PI + r.range(-0.2, 0.2), 1.2); }
      for (const [x, z, y] of [[-9.6, -17, 0], [-9.6, -15.4, 0], [-9.6, -16.2, 0.72], [9.6, -16, 0], [-9.6, 17, 0], [-9.6, 18.6, 0], [9.6, 17.5, 0]]) P('haybale', x, z, H2 + r.range(-0.2, 0.2), 1.2, null, y);
      for (let i = 0; i < 5; i++) K.on(i % 2 ? 'l' : 'r', 'banner', -13 + i * 6.6, 7.5, 1.5, i % 2 ? 0x8a1c1c : 0xa07a20, 0.3);
      wear('blood', 9, 2, 4.5, 0.7); break;
  }
}
