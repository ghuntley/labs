// Dresses a finished level from its own seed: decals on walls and floors, clutter along the
// edges of rooms and streets, and the vents, pipes and aerials that break up a roofline.
// Nothing here touches collision or the level's own random stream.
import { rng } from './util.js';
import { SIZES } from './sizes.js';

// cells of assets/tex/decals.webp
export const D = { crack: 0, crack2: 1, stain: 2, leak: 3, oil: 4, rust: 5, poster: 6, poster2: 7, poster3: 8, leaves: 9, manhole: 10, scuff: 11, litter: 12, patch: 13, moss: 14, grate: 15 };
const MASONRY = /^(brick2?|stone|sandstone|rubble|block|concrete|stucco|plaster|peel|siding|paper)$/;
const PAVED = /^(paving|asphalt|slab|tarmac|cobble|concrete)$/;
const CLEAN = new Set(['bank', 'vault', 'museum', 'chapel', 'theater', 'clinic', 'terminal', 'cabin', 'den', 'office']);
const SKIP = new Set(['sky', 'heli', 'flight', 'train', 'cabin', 'tower']);
const BLOCKS = /^(tenement\d|store\d|apartments|brownstone|cinema|office)$/;

// `roof(prop)` gives the height of a building's flat roof, when known.
export const isBlock = m => BLOCKS.test(m);
export function dress(L, k = 1, roof) {
  const r = rng(L.seed ^ 0x5bd1e995), decals = [], geo = [], props = [];
  const out = { decals, geo, props };
  if (SKIP.has(L.id) || k <= 0) return out;
  const clean = CLEAN.has(L.id), gritty = ['hotel', 'station', 'street', 'harbor', 'times', 'stage'].includes(L.id);
  const boxes = L.geo.filter(g => g.t === 'box'), quads = L.geo.filter(g => g.t === 'quad');
  const n = v => { const x = v * k; return Math.floor(x) + (r() < x % 1 ? 1 : 0); };
  const box = (m, x0, y0, z0, x1, y1, z1, c) => geo.push({ t: 'box', m, a: [x0, y0, z0], b: [x1, y1, z1], c });
  const cyl = (m, x, y, z, rad, h, c, o) => geo.push({ t: 'cyl', m, x, y, z, r: rad, h, c, n: 10, ...o });
  const put = (m, x, y, z, o = {}) => props.push({ m, x, y, z, ry: 0, s: 1, many: true, ...o });
  const wall = (cell, x, y, z, w, h = w, a = 1) => decals.push({ cell, x, y, z: z + 0.012, w, h, up: false, rot: 0, a });
  const floor = (cell, x, y, z, w, h = w, a = 1) => decals.push({ cell, x, y, z, w, h, up: true, rot: r() * 6.28, a });
  const inRoom = (x, y, z) => (L.rooms || []).find(q => x > q.x0 && x < q.x1 && y >= q.y - 0.2 && y < q.y + q.h && z > -q.d - 0.3 && z < 1.5);
  const size = p => { const s = SIZES[p.m] || [1, 1, 1], f = Array.isArray(p.s) ? p.s[0] : p.s ?? 1, turned = Math.abs(Math.sin(p.ry || 0)) > 0.7; return [(turned ? s[2] : s[0]) * f, s[1] * f, (turned ? s[0] : s[2]) * f]; };
  const taken = L.props.filter(p => p.z > -16 && p.z < 8 && Math.abs(p.x - (L.x0 + L.x1) / 2) < (L.x1 - L.x0) / 2 + 30).map(p => { const [w, h, d] = size(p); return { x0: p.x - w / 2, x1: p.x + w / 2, y0: p.y, y1: p.y + h, z0: p.z - d / 2, z1: p.z + d / 2 }; });
  const free = (x, y, z, w, h, d) => {
    const hit = (a0, a1, b0, b1, c0, c1) => x + w / 2 > a0 && x - w / 2 < a1 && y + h > b0 + 0.02 && y + 0.03 < b1 && z + d / 2 > c0 && z - d / 2 < c1;
    return !taken.some(t => hit(t.x0, t.x1, t.y0, t.y1, t.z0, t.z1)) && !boxes.some(b => hit(b.a[0], b.b[0], b.a[1], b.b[1], b.a[2], b.b[2]));
  };
  const claim = (x, y, z, w, h, d) => taken.push({ x0: x - w / 2, x1: x + w / 2, y0: y, y1: y + h, z0: z - d / 2, z1: z + d / 2 });
  const bare = (x, y, z, w, h) => !quads.some(q => Math.abs(q.z - z) < 0.4 && Math.abs(q.x - x) < (q.w + w) / 2 + 0.1 && y + h / 2 > q.y - 0.1 && y - h / 2 < q.y + q.h + 0.1) && free(x, y - h / 2, z + 0.1, w, h, 0.18);
  const nearMark = (x, y) => Object.values(L.marks).some(m => Math.abs(m.x - x) < 0.8 && Math.abs(m.y - y) < 1);

  // ------------------------------------------------------------ small things built on the spot
  const can = (x, y, z) => cyl('steel', x, y, z, 0.033, 0.12, r.pick([0xb03028, 0x3050a0, 0xc0c0c0, 0x3a8040]), { n: 8 });
  const bottle = (x, y, z) => { const c = r.pick([0x2a4a20, 0x5a3010, 0x8098a0]); cyl('gloss', x, y, z, 0.038, 0.17, c, { n: 8 }); cyl('gloss', x, y + 0.17, z, 0.036, 0.08, c, { n: 8, r2: 0.014 }); };
  const carton = (x, y, z, s = 1) => { const w = r.range(0.3, 0.55) * s, h = r.range(0.25, 0.45) * s, d = r.range(0.3, 0.45) * s; box('plain', x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2, r.pick([0x9a7a52, 0xa88a60, 0x8a6c48])); box('plain', x - 0.03, y + h, z - d / 2, x + 0.03, y + h + 0.004, z + d / 2, 0xc8b088); return h; };
  const books = (x, y, z) => { let h = 0; for (let i = r.int(3, 7); i--;) { const t = r.range(0.03, 0.06), o = r.range(-0.02, 0.02); box('plain', x - 0.12 + o, y + h, z - 0.09, x + 0.12 + o, y + h + t, z + 0.09, r.pick([0x7a2a24, 0x2a4060, 0x3a5a3a, 0xb09050, 0x50404a, 0xc8c0b0])); h += t; } };
  const papers = (x, y, z) => { const h = r.range(0.03, 0.14); box('plain', x - 0.11, y, z - 0.15, x + 0.11, y + h, z + 0.15, 0xd8d4c8); };
  const pallet = (x, y, z) => { for (let i = 0; i < 5; i++) box('planks', x - 0.6, y + 0.1, z - 0.5 + i * 0.22, x + 0.6, y + 0.13, z - 0.36 + i * 0.22, 0xc0a080); for (const o of [-0.55, 0, 0.55]) box('planks', x + o - 0.05, y, z - 0.5, x + o + 0.05, y + 0.1, z + 0.5, 0xa08060); };
  const bricks = (x, y, z) => { for (let i = r.int(2, 6); i--;) { const a = x + r.range(-0.3, 0.3), b = z + r.range(-0.2, 0.2); box('brick', a, y, b, a + 0.22, y + 0.07, b + 0.11); } };
  const cone = (x, y, z) => { box('plain', x - 0.18, y, z - 0.18, x + 0.18, y + 0.03, z + 0.18, 0xc85018); cyl('plain', x, y + 0.03, z, 0.13, 0.5, 0xe06018, { r2: 0.03 }); cyl('plain', x, y + 0.25, z, 0.09, 0.1, 0xe8e8e0, { r2: 0.07 }); };
  const shoes = (x, y, z) => { const c = r.pick([0x2a2420, 0x5a3a24, 0xb8b8b0, 0x30384a]); for (const o of [0, 0.13]) box('leather', x + o, y, z, x + o + 0.1, y + 0.09, z + 0.27, c); };
  const aerial = (x, y, z) => { const h = r.range(1.8, 3.5); box('steel', x - 0.02, y, z - 0.02, x + 0.02, y + h, z + 0.02, 0x707478); for (let i = 0; i < 5; i++) { const w = 0.6 - i * 0.08; box('steel', x - w, y + h - 0.1 - i * 0.18, z - 0.012, x + w, y + h - 0.08 - i * 0.18, z + 0.012, 0x707478); } };
  const chimney = (x, y, z) => { const h = r.range(1, 2.2); box('brick', x - 0.4, y, z - 0.4, x + 0.4, y + h, z + 0.4); box('stone', x - 0.48, y + h, z - 0.48, x + 0.48, y + h + 0.12, z + 0.48, 0x908880); cyl('plain', x, y + h + 0.12, z, 0.14, 0.4, 0x8a4a30); };
  const pipe = (x, y, z) => { const h = r.range(0.6, 1.6); cyl('steel', x, y, z, 0.12, h, 0x80848a); cyl('steel', x, y + h, z, 0.24, 0.15, 0x80848a, { r2: 0.05 }); };
  const hut = (x, y, z) => { box('concrete', x - 1.2, y, z - 1.2, x + 1.2, y + 2.4, z + 1.2, 0x8a847c); box('concrete', x - 1.3, y + 2.4, z - 1.3, x + 1.3, y + 2.55, z + 1.3, 0x6a665e); box('steel', x - 0.45, y, z + 1.2, x + 0.45, y + 2, z + 1.24, 0x4a4e52); };

  // ------------------------------------------------------------ rooms
  for (const q of L.rooms || []) {
    const z = -q.d, w = q.x1 - q.x0;
    const back = boxes.find(b => Math.abs(b.b[2] - z) < 0.05 && b.a[0] <= q.x0 + 0.2 && b.b[0] >= q.x1 - 0.2 && b.a[1] <= q.y + 0.1 && b.b[1] >= q.y + q.h - 0.1);
    const fl = boxes.find(b => Math.abs(b.b[1] - q.y) < 0.02 && b.a[0] <= q.x0 + 0.2 && b.b[0] > q.x0 + 1);
    const home = L.amb === 'room' || L.amb === 'suburb' || L.amb === 'party' || L.id === 'cliff';
    if (back && MASONRY.test(back.m)) {
      for (let i = n(w / (clean ? 14 : gritty ? 3 : 6)); i--;) {
        const cell = r.pick(clean ? [D.scuff, D.grate] : gritty ? [D.crack, D.crack2, D.stain, D.leak, D.scuff, D.grate] : [D.crack, D.stain, D.scuff, D.grate]);
        const s = cell === D.grate ? 0.7 : cell === D.scuff ? 1 : r.range(0.9, 1.6);
        const x = r.range(q.x0 + 0.8, q.x1 - 0.8), y = cell === D.leak ? q.y + q.h - s / 2 : cell === D.scuff || cell === D.grate ? q.y + 0.2 + s / 2 : q.y + r.range(1.2, Math.max(1.3, q.h - s / 2));
        if (bare(x, y, z, s * 0.7, s * 0.7)) wall(cell, x, y, z, s, s, clean ? 0.5 : gritty ? 1 : 0.6);
      }
      if (home && !clean && r() < 0.8) { const x = r.range(q.x0 + 1, q.x1 - 1); if (bare(x, q.y + 1.7, z, 0.7, 0.9)) wall(r.pick([D.poster, D.poster2, D.poster3]), x, q.y + 1.7, z, 0.8, 0.9, 0.9); }
      // sockets and switches
      for (let i = n(w / 5); i--;) { const x = r.range(q.x0 + 0.5, q.x1 - 0.5); if (bare(x, q.y + 0.35, z, 0.1, 0.14)) box('plain', x - 0.04, q.y + 0.29, z, x + 0.04, q.y + 0.41, z + 0.012, 0xd8d2c4); }
    }
    if (fl && fl.m !== 'carpet') for (let i = n(w / (clean ? 10 : 4)); i--;) {
      const x = r.range(q.x0 + 0.7, Math.min(q.x1, fl.b[0]) - 0.7), s = r.range(0.7, 1.3);
      floor(r.pick(clean ? [D.scuff] : [D.scuff, D.stain, D.scuff]), x, q.y + 0.008, r.range(z + 0.8, 0.6), s, s, clean ? 0.35 : 0.6);
    }
    if (!back || !fl || L.id === 'vault' || L.id === 'chapel' || L.id === 'theater' || L.id === 'museum') continue;
    // clutter against the back wall
    for (let i = n(w / (clean ? 8 : 3.2)); i--;) {
      const x = r.range(q.x0 + 0.6, Math.min(q.x1, fl.b[0]) - 0.6), zz = z + 0.4;
      if (!free(x, q.y, zz, 0.8, 0.8, 0.6) || nearMark(x, q.y)) continue;
      claim(x, q.y, zz, 0.8, 0.8, 0.6);
      const pick = r();
      if (L.amb === 'party') { for (let j = 0; j < 4; j++) (r() < 0.5 ? can : bottle)(x + r.range(-0.3, 0.3), q.y, zz + r.range(-0.15, 0.2)); }
      else if (clean) { if (pick < 0.5) papers(x, q.y, zz); else put('ficus', x, q.y, zz + 0.1, { s: 0.7, ry: r() * 6 }); }
      else if (home || L.amb === 'library') { if (pick < 0.4) books(x, q.y, zz); else if (pick < 0.65) { const h = carton(x, q.y, zz); if (r() < 0.5) carton(x + 0.03, q.y + h, zz, 0.7); } else if (pick < 0.85) shoes(x, q.y, zz); else put('radiator', x, q.y, z + 0.12, { many: false }); }
      else if (L.amb === 'cafe') { if (pick < 0.5) for (let j = 0; j < 5; j++) bottle(x + j * 0.1 - 0.2, q.y, zz); else carton(x, q.y, zz); }
      else if (L.amb === 'ship') { if (pick < 0.5) put('suitcase', x, q.y, zz, { ry: r.range(-0.3, 0.3) }); else carton(x, q.y, zz); }
      else if (pick < 0.4) { const h = carton(x, q.y, zz, 1.2); carton(x, q.y + h, zz, 0.8); } else if (pick < 0.7) put('bucket', x, q.y, zz); else put('suitcase', x, q.y, zz, { ry: r.range(-0.4, 0.4) });
    }
  }
  if (L.sealed) return out;

  // ------------------------------------------------------------ walls outdoors
  for (const b of boxes) {
    const [x0, y0] = b.a, [x1, y1, z] = b.b, w = x1 - x0, h = y1 - y0;
    if (z > 3 || z < -30 || x1 < L.x0 - 20 || x0 > L.x1 + 20 || inRoom((x0 + x1) / 2, y0 + 0.5, z + 0.1)) continue;
    const lo = Math.max(x0, L.x0 - 20), hi = Math.min(x1, L.x1 + 20);
    if (MASONRY.test(b.m) && h > 2 && w > 2) {
      const base = Math.max(y0, y0 < 0 ? 0 : y0);
      for (let i = n((hi - lo) / 4); i--;) {
        const cell = r.pick([D.crack, D.crack2, D.leak, D.stain, D.moss, D.grate, ...(L.city ? [D.poster, D.poster2, D.poster3] : [])]);
        const s = cell >= D.poster && cell <= D.poster3 ? 1 : cell === D.grate ? 0.9 : r.range(1.2, 2.4);
        const x = r.range(lo + 1, hi - 1), y = cell === D.leak ? y1 - 0.4 - s / 2 : cell === D.moss || cell === D.grate ? base + s / 2 : base + r.range(1.2, Math.max(1.3, Math.min(h - 1, 5)));
        if (y + s / 2 <= y1 && bare(x, y, z, s * 0.7, s * 0.7)) wall(cell, x, y, z, s, s, 0.9);
      }
      // a downpipe and a plinth
      if (h > 4 && r() < 0.7) { const x = r() < 0.5 ? x0 + 0.3 : x1 - 0.3; cyl('steel', x, base, z + 0.1, 0.06, y1 - base, 0x5a5c5e, { n: 8 }); }
      if (h > 5 && w > 5 && y1 < 60) roofline(x0, x1, y1, b.a[2], z);
    } else if (/^(iron|shutter|metal|steel|gloss)$/.test(b.m) && h > 1.5 && w > 2) {
      for (let i = n((hi - lo) / 6); i--;) { const x = r.range(lo + 0.8, hi - 0.8), s = Math.min(h, 1.6); if (bare(x, y1 - s / 2, z, s * 0.6, s * 0.6)) wall(D.rust, x, y1 - s / 2, z, s, s, 0.8); }
    }
    // ---------------------------------------------------------- paved ground
    if (PAVED.test(b.m) && w > 4 && z - b.a[2] > 1.5 && y1 < 40) {
      const za = Math.max(b.a[2], -14), zb = Math.min(z, 12); if (zb - za < 1.2) continue;
      const road = b.m === 'asphalt' || b.m === 'tarmac';
      const open = (x, zz) => !boxes.some(o => o !== b && o.b[1] > y1 + 0.005 && o.a[1] < y1 + 0.5 && x > o.a[0] - 0.5 && x < o.b[0] + 0.5 && zz > o.a[2] - 0.5 && zz < o.b[2] + 0.5);
      for (let i = n((hi - lo) * (zb - za) / (road ? 22 : 12)); i--;) {
        const cell = r.pick(road ? [D.oil, D.oil, D.crack2, D.patch, D.manhole] : [D.crack, D.crack2, D.stain, D.litter, D.leaves, D.scuff]);
        const s = Math.min(zb - za - 0.2, cell === D.manhole ? 0.9 : r.range(1, 2.6)), x = r.range(lo, hi), zz = r.range(za + s / 2, zb - s / 2);
        if (open(x, zz)) floor(cell, x, y1 + 0.01, zz, s, s, road ? 0.6 : 0.8);
      }
      if (!road && b.a[2] > -14 && y1 < 1) for (let i = n((hi - lo) / 7); i--;) {
        const x = r.range(lo, hi), zz = b.a[2] + 0.6;
        if (!open(x, zz) || !free(x, y1, zz, 1.3, 1.2, 1.1) || nearMark(x, y1)) continue;
        claim(x, y1, zz, 1.3, 1.2, 1.1); street(x, y1, zz);
      }
    }
  }
  function street(x, y, z) {
    const p = r();
    if (L.amb === 'tarmac' || L.id === 'harbor') { if (p < 0.3) cone(x, y, z); else if (p < 0.6) { put('barrel', x, y, z); put('barrel', x + 0.6, y, z + 0.2); } else { pallet(x, y, z); carton(x - 0.2, y + 0.13, z, 1.3); carton(x + 0.3, y + 0.13, z + 0.1); } }
    else if (p < 0.25) { put('trash', x, y, z, { ry: r() * 6 }); put('trash', x + 0.5, y, z + 0.1, { ry: r() * 6, s: 0.85 }); }
    else if (p < 0.45) { const h = carton(x, y, z, 1.2); carton(x + 0.05, y + h, z, 0.8); carton(x + 0.6, y, z + 0.1, 0.8); }
    else if (p < 0.6) put('litterBin', x, y, z);
    else if (p < 0.72) put('utility', x, y, z);
    else if (p < 0.85) bricks(x, y, z);
    else { can(x, y, z); bottle(x + 0.2, y, z + 0.1); can(x - 0.3, y, z + 0.2); }
  }
  function roofline(x0, x1, y, z0, z1) {
    if (L.floors.some(f => Math.abs(f.y0 - y) < 0.6 && f.x0 < x1 && f.x1 > x0 && f.walk !== false) && z1 > -1) return; // keep walkable roofs clear
    const zb = Math.min(z1, -3) - 1; if (zb - z0 < 1.5) return;
    for (let i = n((x1 - x0) / 5); i--;) {
      const x = r.range(x0 + 1.5, x1 - 1.5), z = r.range(Math.max(z0 + 1.2, zb - 6), zb), p = r();
      if (p < 0.25) aerial(x, y, z); else if (p < 0.45) chimney(x, y, z); else if (p < 0.65) pipe(x, y, z); else if (p < 0.85) put('acUnit', x, y, z, { ry: r.int(0, 1) * 1.57 }); else if (p < 0.93) put('vent', x, y, z, { s: 0.7 }); else hut(x, y, z - 0.5);
    }
  }

  // ------------------------------------------------------------ buildings from the kit
  for (const p of L.props) {
    if (!BLOCKS.test(p.m) || p.z < -60 || Math.abs(p.ry || 0) > 0.1) continue;
    const [w, , d] = size(p);
    const top = roof?.(p); if (w > 6 && top) roofline(p.x - w * 0.4, p.x + w * 0.4, top, p.z - d * 0.4, p.z + d * 0.4);
    const front = p.z + d / 2;
    if (front > -16 && front < -1.5 && p.y < 1) for (let i = n(w / 6); i--;) {
      const x = p.x + r.range(-w / 2 + 1, w / 2 - 1), z = front + 0.7;
      if (free(x, p.y, z, 1.3, 1.2, 1) && !nearMark(x, p.y)) { claim(x, p.y, z, 1.3, 1.2, 1); street(x, p.y, z); }
    }
  }

  // ------------------------------------------------------------ open country
  if (L.ground && L.height) {
    const dry = /desert|gravel/.test(L.ground.a), sand = L.ground.a === 'sand';
    const ok = (x, z) => !inRoom(x, 0.5, z) && !(L.clip && z > L.clip[3] - 0.5) && !(L.rooms || []).some(q => x > q.x0 - 1 && x < q.x1 + 1 && z > -q.d - 1) && !boxes.some(b => x > b.a[0] && x < b.b[0] && z > b.a[2] && z < b.b[2] && b.b[1] > L.height(x, z) - 0.05) && !(L.water && L.height(x, z) < (L.water.y ?? 0) + 0.1);
    for (let i = n((L.x1 - L.x0) * 1.6); i--;) {
      const x = r.range(L.x0 - 15, L.x1 + 15), z = r() < 0.75 ? r.range(-22, -1.6) : r.range(1.8, 5);
      if (!ok(x, z)) continue;
      const y = L.height(x, z), p = r();
      if (dry) { if (p < 0.5) put('pebble', x, y, z, { s: r.range(0.8, z > 0 ? 1.6 : 3), ry: r() * 6, c: 0xc8a080 }); else if (p < 0.75) put('stones', x, y - 0.03, z, { s: r.range(0.25, 0.6), ry: r() * 6 }); else if (z < 0) put('dryGrass', x, y, z, { s: r.range(0.4, 0.9), ry: r() * 6 }); }
      else if (sand) { if (p < 0.4) put('pebble', x, y, z, { s: r.range(0.6, 1.5), ry: r() * 6, c: 0xe0d8c8 }); }
      else if (p < 0.3) put('pebble', x, y, z, { s: r.range(0.8, 2.2), ry: r() * 6 });
      else if (p < 0.5) { const l = r.range(0.3, 0.9); box('bark', x, y, z, x + l, y + 0.04, z + 0.04, 0x8a7058); }
      else if (z < 0) put('tuftGrass', x, y - 0.05, z, { s: r.range(0.35, 0.7), ry: r() * 6 });
    }
  }
  return out;
}
