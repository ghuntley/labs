// Routes for hauling, running, skiing, driving and rowing. Each runs toward -z.
import { land, fbm } from './world.js';
import { smooth, clamp, rng, hashStr } from './util.js';

// w: half width. wind: how far the line meanders. climb: metres gained per metre.
// surf: [[kind, share]] patches. obs: obstacle models per 100 m. crev: crevasses per 100 m.
const SNOWY = { ground: { a: 'snow', b: 'drift' }, snowy: 1 };
const GREEN = { ground: { a: 'grass', b: 'mud', tintA: 0xa0b080, cap: 250 }, green: 1, grass: { color: 0x4a5a24, tip: 0x9a9a50, tall: 0.45 } };
export const COURSES = {
  parade: { set: 'street', w: 4, wind: 0, town: 'street', len: 150 },
  flight: { ...SNOWY, set: 'domain', w: 12, wind: 14, climb: 0.02, mtn: 600, obs: [['rock1', 'thore', 'thore2', 'cairn'], 5], side: [['thore', 'thore2', 'vate'], 60], cold: 0.6, swell: 1, woods: 1 },
  pering: { ...SNOWY, set: 'ice', w: 16, wind: 10, obs: [['iceBlock', 'drift'], 3], side: [['serac1', 'drift'], 8], surf: [['soft', 0.4]], cold: 1.2, shelter: 2, swell: 1.5, drifts: 1 },
  escape: { ...SNOWY, set: 'white', w: 12, wind: 8, obs: [['whiteTree'], 5], side: [['whiteTree'], 40], grass: { color: 0xc8d0e0, tip: 0xffffff, tall: 0.5 } },
  charuthe: { ...SNOWY, set: 'hills', w: 12, wind: 18, climb: 0.04, mtn: 700, amp: 2, obs: [['rock1', 'rock2', 'thore'], 3], side: [['thore', 'vate', 'rock2'], 40], surf: [['soft', 0.35]], goal: 'hallOut', cold: 0.7, swell: 1, woods: 1 },
  kargav: { ...SNOWY, set: 'pass', w: 8, wind: 40, wave: 0.006, climb: 0.07, road: 1, mtn: 1600, range: 'karakoram', from: 150, valley: 1, obs: [['rock1', 'drift'], 1.2], side: [['rock2', 'vate', 'vate'], 18], ground: { a: 'snow', b: 'trodden', tintB: 0xd0d0d0 } },
  kuseben: { ...GREEN, set: 'road', w: 10, wind: 20, road: 1, mtn: 400, from: 500, obs: [['cart', 'rock1', 'haystack'], 2], side: [['serem', 'hemmen2', 'stoneWall', 'cottage'], 30], goal: 'gatehouse', ground: { a: 'grass', b: 'mud', tintA: 0x98a878, cap: 250 } },
  gulf: { set: 'sea', w: 30, wind: 20, sea: 1, obs: [['floe', 'rock2', 'launch'], 2.2] },
  survey: { ...SNOWY, set: 'ice', w: 14, wind: 10, climb: 0.03, obs: [['iceBlock'], 2], side: [['serac1', 'serac2'], 8], cold: 0.5, far: 'crag', swell: 1.5, drifts: 1 },
  harvest: { ...GREEN, set: 'fields', w: 10, wind: 22, road: 1, mtn: 300, from: 700, obs: [['haystack', 'cart'], 2], side: [['haystack', 'haystack', 'serem', 'fence'], 16], goal: 'bridge', ground: { a: 'stubble', b: 'mud', tintA: 0xe0c090 }, grass: { color: 0x7a6020, tip: 0xd8b050, tall: 0.8 } },
  raid: { set: 'burning', w: 9, wind: 12, obs: [['cart', 'barrels', 'pyre', 'woodpile', 'pyre'], 5], side: [['haystack', 'fence', 'bare'], 14], burn: 1, ground: { a: 'mud', b: 'stubble', tintA: 0x908880, tintB: 0x706860 }, green: 1 },
  grain: { ...GREEN, set: 'grain', w: 7, wind: 25, wave: 0.004, road: 1, mtn: 0, hills: 20, obs: [['car', 'truck', 'cart'], 1.2], side: [['haystack', 'haystack', 'lampPost', 'warehouse', 'serem'], 10], goal: 'ministry', ground: { a: 'stubble', b: 'floor', tintA: 0xc8b080 }, grass: { color: 0x6a6a28, tip: 0xc0a850, tall: 0.7 }, checks: 3 },
  icefoot: { ...SNOWY, set: 'lake', w: 16, wind: 14, mtn: 700, from: 250, obs: [['iceBlock'], 3], side: [['thore', 'thore2'], 30], surf: [['ice', 0.5]], crev: 2, cold: 1.1, shelter: 2, goal: 'hutOut', ground: { a: 'snow', b: 'ice', gloss: 0.9 } },
  estre: { ...SNOWY, set: 'estre', w: 16, wind: 30, wave: 0.008, climb: -0.28, mtn: 900, from: 200, amp: 1.5, obs: [['thore', 'rock1', 'thore2'], 6], side: [['thore', 'thore2', 'vate'], 70], gates: 1, woods: 1 },
  esagel: { ...SNOWY, set: 'thore', w: 10, wind: 20, climb: 0.02, mtn: 600, obs: [['thore', 'rock1', 'log'], 3.5], side: [['thore', 'thore2'], 90], surf: [['soft', 0.3]], cold: 0.5, swell: 1, woods: 1 },
  dothe: { ...SNOWY, set: 'thore', w: 13, wind: 22, climb: 0.03, amp: 2, mtn: 700, obs: [['thore', 'thore2', 'rock1'], 5], side: [['thore', 'thore2'], 110], surf: [['soft', 0.4]], cold: 0.6, swell: 1, woods: 1 },
  tarrenpeth: { ...SNOWY, set: 'thore', w: 12, wind: 24, climb: 0.025, amp: 2.5, mtn: 800, obs: [['thore', 'thore2', 'rock1'], 4], side: [['thore', 'thore2'], 110], surf: [['soft', 0.4], ['crust', 0.2]], cold: 0.8, forage: 6, swell: 1, woods: 1 },
  sembensyen: { set: 'firehills', w: 13, wind: 22, climb: 0.08, amp: 2, mtn: 900, range: 'karakoram', from: 150, obs: [['rock1', 'rock2', 'rock4', 'basalt1'], 5], side: [['rock2', 'rock3', 'rock4', 'basalt2'], 30], surf: [['slush', 0.5], ['crust', 0.2]], cold: 0.8, ground: { a: 'trodden', b: 'mud', cap: 200 }, forage: 3 },
  firehills: { ...SNOWY, set: 'firehills', w: 18, wind: 30, wave: 0.007, climb: -0.25, mtn: 900, range: 'karakoram', from: 250, amp: 1.5, obs: [['basalt1', 'rock1', 'basalt2'], 5], side: [['basalt2', 'basalt1', 'rock2'], 25], gates: 1, volcano: 1, wall: 1, ground: { a: 'snow', b: 'scree', rock: 'basalt', tintB: 0x8a8a90 } },
  drumner: { ...SNOWY, set: 'volcano', w: 18, wind: 20, climb: 0.05, amp: 1.5, mtn: 600, range: 'karakoram', from: 300, hills: 20, obs: [['serac1', 'iceBlock', 'basalt1'], 3], side: [['serac1', 'serac2', 'ridge'], 30], crev: 3.2, surf: [['ice', 0.3], ['ash', 0.3]], cold: 1, volcano: 2, forage: 3, ground: { a: 'snow', b: 'ice', tintA: 0xb8b0b0, rock: 'basalt', gloss: 0.7 }, swell: 1.5 },
  rim: { ...SNOWY, set: 'ice', w: 18, wind: 20, climb: 0.02, amp: 1.5, mtn: 0, obs: [['serac1', 'iceBlock', 'ridge'], 4], side: [['serac1', 'serac2', 'ridge'], 30], crev: 2.4, surf: [['ice', 0.35]], cold: 1, far: 'cone', forage: 3, ground: { a: 'snow', b: 'ice', gloss: 0.8 }, swell: 1.5 },
  haharath: { ...SNOWY, set: 'dawnice', w: 14, wind: 16, mtn: 300, from: 600, obs: [['iceBlock', 'serac1'], 4], side: [['serac1', 'serac2'], 16], swell: 1 },
  gobrin: { ...SNOWY, set: 'ice', w: 20, wind: 26, amp: 2, mtn: 0, hills: 30, obs: [['iceBlock', 'ridge'], 1.5], side: [['sastruga', 'sastruga', 'drift', 'serac1'], 40], crev: 1, surf: [['sastrugi', 0.3], ['soft', 0.2], ['crust', 0.25]], cold: 1.1, forage: 5, far: 'crag', swell: 2.2, drifts: 1 },
  storm: { ...SNOWY, set: 'ice', w: 16, wind: 20, amp: 1.5, mtn: 0, obs: [['iceBlock', 'drift'], 2], side: [['sastruga', 'drift'], 30], surf: [['soft', 0.5]], cold: 1.5, shelter: 4, swell: 1.5, drifts: 1 },
  unshadow: { ...SNOWY, set: 'ice', w: 22, wind: 30, amp: 1, mtn: 0, obs: [['iceBlock'], 1], crev: 0.8, cold: 0.9, far: 'crag', flags: 1, swell: 0.8 },
  bridges: { ...SNOWY, set: 'ice', w: 18, wind: 16, climb: -0.02, amp: 1.2, mtn: 0, obs: [['iceBlock', 'serac1'], 2], side: [['serac1', 'serac2'], 24], crev: 4, surf: [['ice', 0.3]], cold: 1, far: 'crag', ground: { a: 'snow', b: 'ice', gloss: 0.8 }, swell: 1.2 },
  bay: { ...SNOWY, set: 'bay', w: 22, wind: 30, wave: 0.006, climb: -0.03, mtn: 700, range: 'fjord', from: 200, coast: 1, obs: [['iceBlock', 'ridge', 'floe'], 3.5], side: [['ridge', 'serac1'], 20], gates: 1, ground: { a: 'snow', b: 'ice', gloss: 0.9, tintR: 0xd09070 } },
  border: { ...SNOWY, set: 'border', w: 16, wind: 26, wave: 0.008, climb: -0.08, amp: 1.5, mtn: 500, from: 400, obs: [['hemmen2', 'rock1', 'fence'], 5], side: [['hemmen', 'hemmen2'], 70], gates: 1, goal: 'border', woods: 1 },
  kerm: { ...GREEN, set: 'kerm', w: 12, wind: 24, climb: 0.03, amp: 2.5, mtn: 900, from: 200, road: 1, obs: [['rock1', 'thore'], 2], side: [['thore', 'rock2', 'thore2', 'cairn'], 50], goal: 'keep', woods: 1 },
  // the shared crossing
  coop: { ...SNOWY, set: 'ice', w: 22, wind: 26, amp: 2, mtn: 0, hills: 30, obs: [['iceBlock', 'serac1'], 2], side: [['sastruga', 'drift', 'serac1', 'serac2'], 30], crev: 1.8, surf: [['sastrugi', 0.25], ['soft', 0.2], ['ice', 0.2]], cold: 1, forage: 10, shelter: 3, far: 'crag', ground: { a: 'snow', b: 'ice', gloss: 0.8 }, swell: 2, drifts: 1 },
};

const snowyIce = id => ['ice', 'lake', 'bay', 'dawnice', 'volcano'].includes(COURSES[id].set);

export function buildCourse(L, id, o) {
  const C = COURSES[id], len = o.len || C.len || 300, r = rng(hashStr(id) + (o.seed || 0)), seed = (hashStr(id) % 97) + (o.seed || 0);
  const wave = C.wave || 0.012, ph = r() * 6;
  const cx = d => (C.wind ? (Math.sin(d * wave + ph) - Math.sin(ph)) * C.wind + (Math.sin(d * wave * 2.3 + ph * 2) - Math.sin(ph * 2)) * C.wind * 0.3 : 0) * smooth(d / 60);
  const K = L.course = { id, C, len, w: C.w, cx, obs: [], crev: [], patches: [], items: [], gates: [], at: d => ({ x: cx(d), z: -d }) };
  L.r = r;
  if (C.town) {
    L.ground = { a: 'cobble', b: 'flag', mask: x => smooth((Math.abs(x) - 5) / 3), inner: 30, innerZ: len / 2 + 60, cz: -len / 2 };
    const H = { house1: [8, 5], house2: [10, 6], house3: [7, 4.5], house4: [12, 7] }, dyes = [0x8a2a24, 0x2e4a6a, 0x3a5a3a, 0xb08a30, 0x5a3a5a];
    for (const s of [-1, 1]) for (let z = 60; z > -len - 120;) {
      const m = r.pick(Object.keys(H)), [w, d] = H[m];
      L.put(m, s * (10 + d), z - w / 2, { ry: -s * Math.PI / 2, solid: false, many: true }); z -= w + 1 + r() * 2;
    }
    for (let z = 40; z > -len - 80; z -= 10) for (const s of [-1, 1]) {
      const std = (z / 10) % 2 === 0;
      L.put(std ? 'standard' : 'pennant', s * 6.6, z, { ry: s * Math.PI / 2, tint: std ? r.pick(dyes) : undefined, solid: false, many: !std });
      if (std) L.put('lantern', s * 8.6, z - 5, { solid: false });
    }
    for (let z = 30; z > -len - 80; z -= 14) L.put('bunting', 0, z, { solid: false, many: true, shadow: false });
    for (let z = 24; z > -len - 60; z -= 6.5) for (const s of [-1, 1]) if (r() < 0.85) L.put('throng', s * (7.2 + r() * 0.5), z + r(), { ry: -s * Math.PI / 2, solid: false, many: true });
    L.put('remny', 16, -len - 130, { s: 1.5, solid: false }); L.put('greatArch', 0, -len - 110, { solid: false });
    for (let i = 0; i < 24; i++) { const s = i % 2 ? 1 : -1; L.put(r.pick(['tower1', 'tower2']), s * r.range(40, 120), r.range(-len - 150, 60), { s: r.range(1, 1.6), solid: false, many: true }); }
    L.area(-5, 5, -len - 10, 20).cluster(0, 0).look(0, 15, -len);
    return;
  }

  // ---- hazards first, so the ground can be carved around them
  const per = n => Math.round(n * len / 100 * (C.gates || id === 'kargav' || id === 'grain' ? 1 : 1.25));
  if (C.crev) {
    const n = Math.max(1, Math.min(per(C.crev), Math.floor((len - 70) / 34))); let prev = 0;
    for (let i = 0; i < n; i++) {
      const d = 40 + (i + r() * 0.3) / n * (len - 70), gapX = clamp(prev + r.range(-10, 10), -C.w * 0.6, C.w * 0.6), gap = 5; prev = gapX;
      const c = { d, gapX, gap, half: r.range(1.8, 2.6), tilt: r.range(-0.15, 0.15) };
      // alternate full splits with one-sided ones
      c.x0 = i % 3 === 2 ? gapX + gap : -C.w - 30; c.x1 = i % 3 === 1 ? gapX - gap : C.w + 30;
      K.crev.push(c);
    }
  }
  K.crevAt = (off, d) => {
    for (const c of K.crev) {
      if (d < c.d - 16 || d > c.d + 16) continue;
      const dd = d - (c.d + off * c.tilt);
      if (Math.abs(dd) < c.half + 3 && off > c.x0 && off < c.x1 && Math.abs(off - c.gapX) > c.gap) return { c, dd, edge: Math.min(Math.abs(off - c.gapX) - c.gap, off - c.x0, c.x1 - off) };
    }
    return null;
  };
  for (const [kind, share] of C.surf || []) {
    const n = Math.max(1, Math.round(len * share / 18));
    for (let i = 0; i < n; i++) K.patches.push({ kind, d: r.range(30, len - 20), off: r.range(-C.w, C.w), rx: r.range(6, 12), rz: r.range(8, 16) });
  }
  K.surfAt = (off, d) => { for (const p of K.patches) { const a = (off - p.off) / p.rx, b = (d - p.d) / p.rz; if (a * a + b * b < 1) return p.kind; } return 'firm'; };

  // ---- ground
  const climb = C.climb || 0, amp = C.amp ?? (C.road ? 0.5 : 1);
  const grade = d => climb * (d < 0 ? 0 : d > len ? len + (d - len) * 0.2 : d);
  if (C.sea) {
    L.height = () => 0; L.water = { y: 0, color: 0x0c1824, shallow: 0x20364a, wave: 0.3, chop: 0.45 };
  } else {
    const side = (x, z) => Math.abs(x - cx(clamp(-z, 0, len)));
    const along = z => Math.max(0, z - 40, -z - len - 60);
    const base = land({ amp: 0, seed, mtn: C.mtn || 0, range: C.range || 'alps', from: C.from || 200, to: (C.from || 200) + 900, span: 6000, hills: C.hills ?? (C.mtn ? 50 : 15),
      dist: (x, z) => Math.max(side(x, z), along(z) * (C.wall || C.far ? 0.3 : 0.8)), mask: C.volcano === 2 ? (x, z) => smooth((Math.abs(x) - 900) / 500) * 0.8 + smooth((-z - len - 300) / 400) * 0.6 : C.coast ? (x, z) => smooth((cx(clamp(-z, 0, len)) - x) / 200) : C.wall ? (x, z) => smooth((side(x, z) - 200) / 400) : undefined });
    const swell = C.swell || 0;
    const surface = L.surface = (x, z) => {
      const d = -z, off = x - cx(clamp(d, 0, len)), a = Math.abs(off);
      let h = grade(d) + (fbm(x * 0.02, z * 0.02, seed, 3) - 0.5) * 2 * amp * (C.road ? smooth((a - C.w) / 15) : 1);
      if (C.road) h += (fbm(x * 0.01, z * 0.01, seed + 3, 3) - 0.3) * 14 * smooth((a - C.w - 4) / 60);
      if (C.valley) h += off > 0 ? smooth((a - C.w - 4) / 160) * 70 * (0.5 + fbm(z * 0.012, x * 0.012, 2)) : (id === 'kargav' ? -smooth((a - C.w - 3) / 90) * 80 : smooth((a - C.w - 10) / 140) * 50);
      else if (!C.road && climb < -0.05) h += smooth((a - C.w) / 50) * 14;
      // long frozen swells, and banks that rise beside the way
      if (swell) h += (Math.sin(d * 0.045 + off * 0.02 + ph) * 0.6 + Math.sin(d * 0.11 - off * 0.05) * 0.25) * swell + smooth((a - C.w - 2) / 40) * swell * 2.5 * (0.4 + fbm(x * 0.015, z * 0.015, seed + 7, 2));
      return h + base(x, z);
    };
    L.height = K.crev.length ? (x, z) => {
      const d = -z, off = x - cx(clamp(d, 0, len)), h = surface(x, z);
      if (Math.abs(off) < C.w + 32) { const q = K.crevAt(off, d); if (q) return h - 9 * (1 - smooth((Math.abs(q.dd) - q.c.half * 0.6) / (q.c.half * 0.8))) * smooth(q.edge / 2.5); }
      return h;
    } : surface;
    const g = { ...C.ground };
    const icy = g.b === 'ice';
    const pmask = (x, z) => { const d = -z, off = x - cx(d); let m = 0; for (const p of K.patches) { if (Math.abs(d - p.d) > p.rz * 1.3) continue; if (icy !== (p.kind === 'ice')) continue; const a = (off - p.off) / p.rx, b = (d - p.d) / p.rz; m = Math.max(m, 1 - smooth((Math.sqrt(a * a + b * b) - 0.7) / 0.5)); } return m; };
    if (!icy && !C.road && C.surf && g.a === 'snow') g.b = 'trodden';
    L.ground = { ...g, cx: 0, cz: -len / 2, inner: C.w + C.wind * 1.3 + 30, innerZ: len / 2 + 40, n: 150,
      mask: C.road ? (x, z) => (z < 30 && z > -len - 40 ? 1 - smooth((Math.abs(x - cx(clamp(-z, 0, len))) - (id === 'kargav' ? 7 : id === 'grain' ? 5 : 2)) / 2) * (id === 'kargav' ? 0.75 : 1) : 0)
        : icy ? (x, z) => { const d = -z, off = x - cx(d); let rim = 0; for (const c of K.crev) { const dd = Math.abs(d - (c.d + off * c.tilt)); if (dd < 9 && off > c.x0 && off < c.x1 && Math.abs(off - c.gapX) > c.gap) rim = 1 - smooth((dd - 3) / 6); } return Math.max(pmask(x, z), rim, K.patches.some(p => p.kind === 'ice') ? 0 : 0.3); }
        : g.b === 'trodden' ? (x, z) => pmask(x, z) * 0.55 : g.b === 'scree' ? (x, z) => smooth((fbm(x * 0.04, z * 0.04, 5) - 0.62) * 5) * 0.8 : undefined };
    if (C.grass) L.grass = { ...C.grass, mask: (x, z) => (C.road ? smooth((Math.abs(x - cx(clamp(-z, 0, len))) - 3) / 3) : 1) };
  }
  L.snowy = !!C.snowy; L.green = !!C.green;

  // ---- obstacles
  const RAD = { rock1: 1.5, rock2: 1.6, rock4: 1.6, thore: 0.7, thore2: 0.8, cairn: 0.7, iceBlock: 1.1, drift: 1.6, whiteTree: 0.6, cart: 1.4, haystack: 1.7, floe: 2.6, launch: 3, log: 1.4, basalt1: 1.7, basalt2: 1.8, serac1: 3, ridge: 3, barrels: 0.9, crates: 1, woodpile: 1, car: 1.5, truck: 2.4, hemmen2: 0.8, fence: 1.6, pyre: 1.4 };
  const clearOf = (off, d, pad) => !K.crev.some(c => Math.abs(c.d - d) < 9) && !K.obs.some(b => Math.hypot(b.off - off, b.d - d) < b.r + pad);
  if (C.obs) for (let i = 0, n = per(C.obs[1]), t = 0; i < n && t < n * 8; t++) {
    const m = r.pick(C.obs[0]), s = m === 'drift' ? 0.45 : m === 'ridge' ? 0.45 : m === 'launch' ? 0.8 : r.range(0.8, 1.2), rad = RAD[m] * s;
    const d = r.range(35, len - (C.goal === 'border' ? 30 : 15)), off = r.range(-C.w, C.w);
    if (!clearOf(off, d, rad + (C.road || C.gates ? 9 : 5))) continue;
    const x = cx(d) + off, ob = { m, d, off, x, z: -d, r: rad * 0.85, s };
    K.obs.push(ob); i++;
    L.put(m, x, -d, { s, ry: C.road && (m === 'car' || m === 'truck') ? Math.PI : r() * 6.28, solid: false, many: true, dy: C.sea ? (m === 'launch' ? -0.8 : -0.3) : -0.15 });
    if (m === 'pyre') L.fire(x, L.height(x, -d) + 0.3, -d, 2.4);
  }
  K.obs.sort((a, b) => a.d - b.d);
  const place = (kind, n, spread = 0.7) => { for (let i = 0; i < n; i++) { let d = (i + 0.6 + r() * 0.3) / (n + 0.4) * len, off = r.range(-C.w, C.w) * spread, t = 0; while (!clearOf(off, d, 3) && t++ < 20) { d += 4; off = r.range(-C.w, C.w) * spread; } K.items.push({ kind, d, off, x: cx(d) + off, z: -d, i: K.items.length }); } };
  if (C.forage) place('forage', C.forage);
  if (C.shelter) place('shelter', C.shelter, 0.5);
  if (C.gates) for (let d = 60; d < len - 20; d += 55) { const off = r.range(-C.w, C.w) * 0.6; K.obs = K.obs.filter(b => { const hit = Math.abs(b.d - d) < 10 && Math.abs(b.off - off) < 7; if (hit) L.items = L.items.filter(it => !(it.x === b.x && it.z === b.z)); return !hit; }); K.gates.push({ d, off, x: cx(d) + off, z: -d }); }
  if (C.checks) for (let i = 1; i <= C.checks; i++) { const d = len * i / (C.checks + 1); K.gates.push({ d, off: 0, x: cx(d), z: -d, check: 1 }); L.put('checkpoint', cx(d) - 9, -d, { solid: false }); }
  if (!C.sea && !C.gates && !C.road) for (let d = 40; d < len; d += C.flags ? 30 : 60) L.put('marker', cx(d) + (C.flags ? 0 : (d / 60) % 2 ? C.w : -C.w), -d, { solid: false, many: true });

  // ---- scenery
  if (C.side) {
    const n = Math.min(700, per(C.side[1]));
    for (let i = 0; i < n; i++) {
      const d = r.range(-40, len + 80), s = r() < 0.5 ? -1 : 1, m = r.pick(C.side[0]);
      const big = /cottage|barn|warehouse/.test(m);
      if ((m === 'cottage' || m === 'warehouse' || m === 'lampPost') && !C.burn && r() < 0.8) continue;
      const off = s * (C.w + (big ? 8 : C.burn ? 16 : 3) + r() ** 1.5 * (C.burn ? 30 : C.woods ? 90 : 70)), x = cx(clamp(d, 0, len)) + off;
      if (C.valley && id === 'kargav' && s < 0 && m !== 'spire') continue;
      if (m === 'spire' && Math.abs(off) < 50) continue;
      const laid = m === 'sastruga' || m === 'drift';
      L.put(m, x, -d, { s: m === 'grain' ? r.range(1, 1.6) : m.startsWith('thore') ? r.range(1, 1.9) : r.range(0.8, 1.5), ry: big ? -s * Math.PI / 2 : laid ? 1.2 + r.range(-0.2, 0.2) : r() * 6.28, solid: false, many: true, dy: -0.2 });
    }
  }
  // a village street in flames
  if (C.burn) for (let d = -10, i = 0; d < len + 60; d += 13, i++) for (const s of [-1, 1]) {
    const dd = d + (s > 0 ? 6 : 0), m = ['cottage', 'ruin', 'cottage2', 'ruin', 'barn'][(i + (s > 0 ? 2 : 0)) % 5], x = cx(clamp(dd, 0, len)) + s * (C.w + (m === 'barn' ? 12 : 8)), y = L.height(x, -dd);
    L.put(m, x, -dd, { ry: -s * Math.PI / 2 + r.range(-0.2, 0.2), solid: false, tint: m === 'ruin' ? undefined : 0x8a8078 });
    const top = m === 'ruin' ? 1 : m === 'barn' ? 7 : 5;
    L.fire(x, y + top, -dd, 9); L.emit('fire', x - s * 3.5, y + top * 0.6, -dd + 2.5, 6); L.emit('fire', x - s * 4, y + 0.3, -dd - 3, 4); L.emit('fire', x + s, y + top + 1, -dd - 2, 7);
    L.light(x - s * 8, y + 4, -dd, 0xff7028, 60, 30, true);
    if ((i + (s > 0)) % 2) L.emit('smoke', x, y + 10, -dd, 3);
  }
  // broken ice along the far lip, so a crevasse reads from eye level
  for (const c of K.crev) for (let off = Math.max(c.x0, -C.w - 8) + 3; off < Math.min(c.x1, C.w + 8) - 3; off += r.range(5, 9)) {
    if (Math.abs(off - c.gapX) < c.gap + 3) continue;
    const d = c.d + off * c.tilt + c.half * 1.5 + 0.8; L.put('iceBlock', cx(d) + off, -d, { s: r.range(0.5, 0.9), ry: r() * 6.28, solid: false, many: true, dy: -0.3 });
  }
  // low dressing the runners pass over
  if (C.drifts) for (let i = 0; i < per(14); i++) { const d = r.range(10, len), off = r.range(-C.w, C.w); if (clearOf(off, d, 2)) L.put('sastruga', cx(d) + off, -d, { s: r.range(0.5, 0.9), ry: 1.2 + r.range(-0.2, 0.2), solid: false, many: true, dy: -0.12, shadow: false }); }
  for (const p of K.patches) if (p.kind === 'sastrugi') for (let i = 0; i < 9; i++) { const a = r() * 6.28, q = Math.sqrt(r()), d = p.d + Math.sin(a) * p.rz * q; L.put('sastruga', cx(d) + p.off + Math.cos(a) * p.rx * q, -d, { s: r.range(0.8, 1.3), ry: 1.2 + r.range(-0.15, 0.15), solid: false, many: true, dy: -0.1 }); }
  if (C.woods) for (let i = 0; i < per(40); i++) { const d = r.range(-40, len + 100), s = r() < 0.5 ? -1 : 1; L.put(id === 'border' ? 'farTree' : 'farPine', cx(clamp(d, 0, len)) + s * (C.w + 40 + r() * 160), -d, { s: r.range(0.8, 1.5), ry: r() * 6.28, solid: false, many: true, dy: -0.5, shadow: false }); }
  if (!C.sea && !C.green && !snowyIce(id) && id !== 'escape') for (let i = 0; i < per(8); i++) { const d = r.range(0, len); L.put('stones', cx(d) + r.range(-C.w - 10, C.w + 10), -d, { s: r.range(0.8, 1.6), ry: r() * 6.28, solid: false, many: true, shadow: false }); }
  if (C.sea) {
    for (let i = 0; i < 3; i++) L.put('pier', -20 + i * 20, 22, { y: 1, solid: false });
    for (let i = 0; i < 12; i++) { L.put(r.pick(['house1', 'house2', 'house3', 'tower1']), -70 + i * 13, 50 + r() * 10, { y: 1, ry: Math.PI, solid: false, many: true }); }
    L.box('castle', 0, -5, 80, 300, 6.5, 80); L.light(0, 6, 12, 0xffb060, 60, 50); L.light(-20, 6, 12, 0xffb060, 40, 40);
  }
  const end = K.at(len + 30);
  if (C.goal === 'border') {
    for (let i = -14; i <= 14; i++) L.put('borderPost', end.x + i * 4, end.z + 12, { solid: false, many: true });
    L.put('borderGate', end.x + 14, end.z + 16, { solid: false, ry: -0.3 }); L.put('brazier', end.x + 6, end.z + 15, { solid: false }); L.put('brazier', end.x - 8, end.z + 15, { solid: false });
    L.put('watchtower', end.x - 16, end.z + 8, { solid: false });
  }
  else if (C.goal) {
    const far = C.goal === 'ministry' ? 160 : C.goal === 'bridge' ? 10 : 20, p = K.at(len + far);
    L.put(C.goal, p.x, p.z, { solid: false, s: C.goal === 'ministry' ? 1.6 : 1, ry: C.goal === 'bridge' ? Math.PI / 2 : 0, dy: C.goal === 'bridge' ? -5.3 : 0 });
    if (C.goal === 'hutOut' || C.goal === 'hallOut' || C.goal === 'keep') L.light(p.x, L.height(p.x, p.z + 12) + 3, p.z + (C.goal === 'hutOut' ? 4 : 12), 0xffa050, 40, 30, true);
    if (C.goal === 'ministry') for (let i = 0; i < 14; i++) L.put(r.pick(['block1', 'block2', 'temple']), p.x + (i - 7) * 45 + 20, p.z - r.range(0, 120), { s: r.range(1.3, 2.2), solid: false, many: i % 3 !== 2 });
  }
  if (id === 'kargav') { const p = K.at(len * 0.68); L.put('eyrie', p.x + 110, p.z - 60, { s: 1.6, solid: false, dy: 10 }); }
  if (C.far) for (let i = 0; i < 4; i++) { const p = K.at(len + 1300 + i * 250); L.put(C.far === 'crag' && i % 2 ? 'crag2' : C.far, p.x + (i - 1.5) * 700 + r.range(-80, 80), p.z, { s: C.far === 'cone' ? 1.3 : r.range(2.6, 4.2), ry: r() * 6, solid: false, dy: -10 }); }
  if (C.far && id !== 'unshadow') { const p = K.at(len * 0.3); L.put(C.far === 'crag' ? 'crag2' : C.far, p.x - 1500, p.z, { s: C.far === 'cone' ? 1 : 3.5, ry: 1, solid: false, dy: -10 }); }
  if (C.volcano) {
    const spots = C.volcano === 2 ? [[-560, 1.3, 'volcano', 0.9], [480, 1.5, 'cone', 1.2]] : [[-650, 1.3, 'volcano', 1], [560, 1.5, 'cone', 1.2]];
    for (const [x, f, m, s] of spots) { const d = len * f, y = grade(Math.min(d, len)) - 60; L.put(m, x, -d, { y, s, solid: false }); L.emit('plume', x, y + (m === 'volcano' ? 400 : 310) * s, -d, 1.1, m === 'volcano' ? 0x2a2222 : 0x55504e); }
  }
  if (C.wall) for (let i = -5; i <= 5; i++) { const d = len + 800 + (i % 2) * 30; L.put('iceWall', i * 210, -d, { y: grade(len) - 20, s: 3, ry: -i * 0.05, solid: false, many: true }); }
  L.area(-C.w - C.wind * 2 - 10, C.w + C.wind * 2 + 10, -len - 10, 10);
  L.cluster(0, 0, 0); L.mark('start', 0, 0, Math.PI); L.look(cx(len), grade(len) + 10, -len);
}
