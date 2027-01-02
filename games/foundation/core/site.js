// What stands on the surface of a world: a seeded plan of its spaceport that
// follows the state of the sector. Pure data; js/gfx/site.js builds it.
import { SECTORS, rng } from './galaxy.js';

const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const q = (v, n = 8) => Math.round(clamp(v) * n) / n;

// Footprint radius of each large piece, in metres.
export const FOOT = { pad: 17, terminal: 19, control: 8, hangar: 18, gantry: 4, tanks: 9, rotunda: 18, temple: 16, spire: 11, obelisk: 3, hab: 10, block: 10, reactor: 11, pylon: 2.5, rampart: 6.5, bastion: 5, gate: 9, ruin: 8, brokenwall: 7, statue: 2, kiosk: 2.2, stall: 2.6, container: 3.4, car: 2.6, crag: 20 };

// The facts about sector i that its surface shows, coarsely stepped so that
// small drifts do not rebuild the scene.
export function describe(sim, i) {
  const w = SECTORS[i], o = sim.own[i], f = sim.f[o];
  const sacked = i === 0 && sim.sack > 0 && o !== 1;
  const ruin = sacked ? 0.9 : clamp((sim.unrest[i] - 0.35) * 1.6) * 0.7 + clamp((0.4 - sim.dev[i]) * 2.5) * (i === 1 && sim.year < 60 ? 0 : 0.5);
  return {
    id: w.id, kind: w.kind, seed: i + 1, realm: f.kind, color: f.color, capital: f.cap === i,
    dev: q(sim.dev[i]), tech: q(sim.tech[i]), ruin: q(ruin), unrest: q(sim.unrest[i]), fort: q(sim.fort[i]), infl: q(o === 1 ? 1 : sim.infl[i]),
    faith: o === 1 || sim.infl[i] > 0.3 ? q(sim.g.faith / 100 * (sim.year < 200 ? 1.5 : 0.6)) : 0,
    trade: q((o === 1 ? sim.g.trade / 100 : 0.3 + sim.dev[i] * 0.4) * (sim.embargo[o] > sim.year ? 0 : 1)),
    embargo: sim.embargo[o] > sim.year,
    ...(i === 1 ? { sky: 'gold' } : {}), // the home world is seen in its best light
  };
}
export const siteKey = d => JSON.stringify(d);
// Whether events have changed a place enough to be worth rebuilding it under the eye.
export const changed = (a, b) => a.realm !== b.realm || a.color !== b.color || a.embargo !== b.embargo || a.capital !== b.capital
  || ['dev', 'tech', 'ruin', 'fort', 'trade', 'faith'].some(k => Math.abs(a[k] - b[k]) >= 0.25);

// ------------------------------------------------------------------ terrain
function hash2(x, y, s) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1442695041); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function vnoise(x, y, s) {
  const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
  const a = hash2(i, j, s), b = hash2(i + 1, j, s), c = hash2(i, j + 1, s), d = hash2(i + 1, j + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, s, oct = 5) { let t = 0, a = 0.5, n = 0; for (let k = 0; k < oct; k++) { t += a * vnoise(x, y, s + k); n += a; a *= 0.5; const nx = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = nx; } return t / n; }
function ridged(x, y, s, oct = 5) { let t = 0, a = 0.5, n = 0, w = 1; for (let k = 0; k < oct; k++) { let r = 1 - Math.abs(vnoise(x, y, s + k) * 2 - 1); r *= r * w; w = clamp(r * 1.6); t += a * r; n += a; a *= 0.5; const nx = x * 1.6 - y * 1.2; y = x * 1.2 + y * 1.6; x = nx; } return t / n; }
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export const LAND = {
  terra: { hills: 10, peaks: 220, flat: 105 },
  ocean: { hills: 7, peaks: 160, flat: 95, sea: -16 },
  desert: { hills: 8, peaks: 170, flat: 105, mesa: true },
  ice: { hills: 10, peaks: 300, flat: 105 },
  ember: { hills: 12, peaks: 260, flat: 105, sea: -8 },
  city: { hills: 0, peaks: 0, flat: 1e9 },
};

// Height of the land. The port sits on a level shelf around the origin.
export function terrain(kind, seed, side = 1) {
  const L = LAND[kind] || LAND.terra, s = seed * 31 + 7, R = rng(s);
  // the bay opens ahead of the first view, off to one side
  const seaDir = -side * (0.42 + 0.25 + R() * 0.3), sx = Math.sin(seaDir), sz = -Math.cos(seaDir);
  const ox = R() * 100, oz = R() * 100;
  const height = (x, z) => {
    if (!L.hills) return 0;
    const r = Math.hypot(x, z * 0.9), out = smooth(L.flat, L.flat + 160, r);
    if (out <= 0) return 0;
    const u = x / 160 + ox, v = z / 160 + oz;
    let h = (fbm(u, v, s, 4) - 0.42) * L.hills * 2.2 * out;
    const far = smooth(350, 1600, r);
    let m = Math.pow(ridged(x / 900 + ox, z / 900 + oz, s + 50, 6), 1.3) * L.peaks * 2.6 * far;
    if (L.mesa) { const t = m / 45, f = Math.floor(t); m = (f + smooth(0.55, 0.9, t - f)) * 45 * 0.8 + m * 0.2; }
    // keep the side behind the opening view lower
    const back = 0.45 + 0.55 * smooth(0.6, -0.4, z / (r || 1));
    h = Math.max(h, -1.5 * out) + m * back + out * 1.5;
    if (L.sea !== undefined) {
      let k;
      if (kind === 'ember') k = smooth(0.54, 0.6, fbm(x / 200 + ox, z / 200, s + 20, 3)) * smooth(130, 200, r) * (1 - smooth(500, 800, r));
      else {
        const along = (x * sx + z * sz) / r + (fbm(u * 0.6, v * 0.6, s + 9, 3) - 0.5) * 0.7;
        const isle = smooth(0.56, 0.68, fbm(x / 500 + ox, z / 500, s + 30, 4)) * smooth(500, 900, r);
        k = smooth(0.55, 0.8, along) * smooth(L.flat + 10, L.flat + 90, r) * (1 - isle);
      }
      h = h + (L.sea - 12 - h) * k;
    }
    return h;
  };
  return { height, sea: L.sea, flat: L.flat, seaDir: [sx, sz] };
}

// ------------------------------------------------------------------ plan
const PAD = 0.4; // height of the landing deck
const STYLE = { empire: 'imperial', found: 'civic', kingdom: 'feudal', outsider: 'martial', state: 'feudal' };

/**
 * d: a description (see describe). density scales clutter, 0..1.5.
 * Returns { items:[{k,x,y,z,r,s,tint,v}], ships, lights, decals, fires, plumes, style, land, apron }
 * Angles r turn a piece about the vertical; at r = 0 its front faces +z.
 */
export function plan(d, density = 1) {
  d = { kind: 'terra', seed: 1, realm: 'empire', color: '#c9a45c', dev: 0.6, tech: 0.7, ruin: 0, unrest: 0.1, fort: 0, infl: 0, faith: 0, trade: 0.5, ...d };
  const R = rng(d.seed * 7919 + 13), rr = (a, b) => a + (b - a) * R(), pick = a => a[Math.floor(R() * a.length)];
  // a second stream for what changes with history, so the bones of the place stay put
  const H = rng(d.seed * 104729 + 5), hr = (a, b) => a + (b - a) * H();
  const side = d.flip ?? (R() < 0.5 ? 1 : -1); // mirror the whole arrangement
  const land = terrain(d.kind, d.seed, side), style = d.style || STYLE[d.realm] || 'feudal';
  const items = [], taken = [], lights = [], decals = [], fires = [], plumes = [], ships = [];
  const old = d.tech < 0.45, rich = d.dev, ruined = d.ruin;
  const face = (x, z, tx = 0, tz = 0) => Math.atan2(tx - x, tz - z);
  const free = (x, z, r) => taken.every(t => (t[0] - x) ** 2 + (t[1] - z) ** 2 >= (t[2] + r) ** 2);
  const put = (k, x, z, o = {}) => {
    const it = { k, x, y: o.y ?? land.height(x, z), z, r: o.r ?? 0, s: o.s ?? 1, v: o.v ?? Math.floor(H() * 4), tint: o.tint ?? 1 };
    if (o.tag) it.tag = o.tag;
    items.push(it); if (o.foot !== 0) taken.push([x, z, (o.foot ?? FOOT[k] ?? 1) * it.s]);
    return it;
  };
  const claim = (x, z, r) => taken.push([x, z, r]);
  const count = n => Math.round(n * density);

  // ---- the pad and its ship
  const apron = d.kind === 'city' ? 400 : 40;
  const estate = !!d.estate, wreck = ruined > 0.8; // a palace forecourt; a port laid waste
  if (!estate) put('pad', 0, 0, { y: PAD });
  const shipKind = d.ship || (d.realm === 'found' || (d.trade > 0.6 && d.realm !== 'outsider' && R() < 0.6) ? 'trader' : 'escort');
  const SC = { trader: 1.2, escort: 1.7, liner: 1.3, cruiser: 1 };
  if (shipKind !== 'none') ships.push({ k: shipKind, x: 0, y: PAD, z: 0, r: side * (2.3 + rr(-0.2, 0.2)), s: SC[shipKind], landed: true });
  if (estate) { put('statue', 0, -6, { s: 1.5, r: side * 0.42, foot: 3 }); for (const e of [-1, 1]) { put('obelisk', e * 13, -10, { s: 0.8 }); put('brazier', e * 7, 2, { s: 1.3 }); fires.push([e * 7, 2.1, 2, 0.7]); lights.push({ p: [e * 7, 3, 2], c: 'fire', r: 14 }); } }
  else {
    decals.push({ c: 'pad', x: 0, z: 0, size: 25, a: [0.62, 0.42, 0.1], b: [0.7, 0.7, 0.68], alpha: 0.85 });
    decals.push({ c: 'scorch', x: rr(-2, 2), z: rr(-2, 2), size: 18, alpha: 0.7, rot: rr(0, 6) });
    for (let i = 0; i < 3; i++) decals.push({ c: 'oil', x: rr(-9, 9), z: rr(-9, 9), size: rr(3, 6), alpha: 0.6, rot: rr(0, 6) });
  }

  // ---- the way in: an avenue running back from the pad
  const AX = side * 6; // x of the avenue
  for (let z = -20; z > -50; z -= 6) claim(AX, z, 4.5);
  claim(side * 12.5, 28, 5); claim(side * 9.5, 21, 3.5); // keep the opening view clear
  if (!estate) {
    for (let i = 0; i < 4; i++) decals.push({ c: 'lane', x: AX, z: -27 - i * 6, size: 6, a: [0.8, 0.78, 0.7], alpha: 0.8 });
    decals.push({ c: 'chevron', x: AX, z: -21.5, size: 4, a: [0.8, 0.6, 0.15] });
  }

  // ---- principal buildings
  const S = side;
  const civic = d.landmark || (style === 'imperial' ? pick(['rotunda', 'spire', 'temple']) : style === 'civic' ? 'rotunda' : style === 'martial' ? 'spire' : pick(['temple', 'spire', 'temple']));
  const modern = !old && style !== 'feudal';
  const hall = d.hall || (modern || d.kind === 'city' || rich > 0.7 ? 'terminal' : 'gate');
  const at = (k, x, z, o = {}) => put(k, S * x, z, { r: face(S * x, z, 0, 10), ...o });
  if (wreck) { put('ruin', AX, -62, { r: 0, s: 1.8, tag: 'hall' }); put('brokenwall', AX + 22, -58, { r: -0.4, s: 1.4 }); }
  else put(hall, AX, hall === 'gate' ? -56 : -64, { r: 0, tag: 'hall' });
  if (hall === 'gate' && !estate && !wreck) put(ruined > 0.6 ? 'ruin' : civic === 'spire' ? 'temple' : 'hab', AX, -88, { r: 0 });
  const lm = ruined > 0.75 && civic !== 'rotunda' ? 'ruin' : civic;
  // bearings as seen from the opening camera: negative is toward the hangar side
  const seen = (b, r) => { const a = -S * 0.42 + S * b; return [S * 12 + Math.sin(a) * r, 28 - Math.cos(a) * r]; };
  const coast = land.sea !== undefined && d.kind === 'ocean';
  const [lx, lz] = seen((d.bearing ?? (coast ? 0.34 : pick([-0.32, -0.24, 0.3, 0.38]))) + rr(-0.04, 0.04), coast ? 150 : estate ? 118 : rr(150, 190));
  if (lm !== 'none') put(lm, lx, lz, { r: face(lx, lz, 0, 10), s: lm === 'ruin' ? 2 : civic === 'spire' ? 1.5 : 1.7, y: Math.max(-2, land.height(lx, lz)) - 1, tag: 'landmark' });
  const j = () => rr(-4, 4), swap = !coast && R() < 0.4, W = swap ? -1 : 1;
  const works = rich > 0.35 && !wreck ? (d.tech > 0.6 ? 'reactor' : 'tanks') : ruined > 0.2 || old ? 'brokenwall' : 'hab';
  if (wreck) at('ruin', W * 40, -60, { s: 1.5 });
  else if (modern || d.tech > 0.55) at('control', W * (40 + j()), -62 + j()); else { at('obelisk', 30 + j(), -54, { s: 1.4 }); if (R() < 0.6) at('obelisk', -22, -58, { s: 1.1 }); }
  if (estate) { at('hab', -W * 50, -34, { s: 1.4, tag: 'hangar' }); at('brokenwall', W * 52, -30, { s: 1.5 }); at('ruin', W * 44, -62, { s: 1.3 }); }
  else if (coast) { at('hangar', 62, -8, { r: face(S * 62, -8), tag: 'hangar' }); at(works, -62, 6); }
  else {
    const second = wreck ? 'ruin' : old && R() < 0.5 ? 'hab' : 'hangar';
    at(second, -W * 54, -30 + j(), { r: face(-S * W * 54, -30, 0, -5), tag: 'hangar', s: second === 'hab' ? 1.3 : wreck ? 2 : 1 });
    at(works, W * 58, -24 + j());
  }
  if (!old && !wreck) { if (R() < 0.6) at('gantry', -W * 24, -25, { r: face(-S * W * 24, -25) + Math.PI / 2 }); if (rich > 0.5 && d.tech > 0.6) at('tanks', W * 64, -64, { r: 0.4 }); }

  // ---- quarters
  const homes = Math.round(2 + rich * 9);
  const lots = [];
  for (let i = 0; i < 60; i++) { const a = rr(-2.1, 2.1), r = rr(72, 170); lots.push([Math.sin(a) * r, -Math.cos(a) * r]); }
  let built = 0;
  for (const [x, z] of lots) {
    if (built >= homes + Math.round(ruined * 5)) break;
    const y = land.height(x, z); if (y < -1 || y > 14) continue;
    const dead = H() < ruined * 0.9;
    const k = dead ? (H() < 0.5 ? 'ruin' : 'brokenwall') : (!old && rich > 0.55 && H() < 0.25 + rich * 0.5) || d.kind === 'city' ? 'block' : 'hab';
    if (!free(x, z, FOOT[k] + 3)) continue;
    put(k, x, z, { r: face(x, z) + hr(-0.3, 0.3), y: y - 0.3, s: hr(0.9, 1.25) }); built++;
  }

  // ---- defences
  const guard = Math.max(d.fort, style === 'martial' ? 0.8 : style === 'feudal' ? 0.45 : 0);
  if (guard > 0.2) {
    const n = 2 + Math.round(guard * 5);
    for (let i = 0; i < n; i++) {
      const a = (i % 2 ? 1 : -1) * (1.5 + (i >> 1) * 0.2), x = Math.sin(a) * 70, z = -Math.cos(a) * 70;
      if (free(x, z, 5)) put(i < 2 ? 'bastion' : 'rampart', x, z, { r: face(x, z) + Math.PI });
    }
  }

  // ---- skyline
  const towers = d.kind === 'city' ? 70 : Math.round(clamp((rich - 0.45) * 2.2) * (old ? 6 : 26) * (d.capital ? 1.5 : 1));
  const nt = Math.round(towers * Math.min(1, 0.4 + density * 0.6));
  for (let i = 0, tries = 0; i < nt && tries < nt * 6; tries++) {
    const city = d.kind === 'city', a = city ? rr(-Math.PI, Math.PI) : rr(-1.3, 1.3) - S * 0.3, r = city ? rr(230, 1300) : rr(420, 1000);
    const x = Math.sin(a) * r, z = -Math.cos(a) * r, y = land.height(x, z);
    if (y < -1) continue;
    const k = H() < ruined ? 'tower_ruin' : old ? 'spire' : pick(['tower_a', 'tower_b', 'tower_c', 'tower_a']);
    const s = (k === 'spire' ? 2.2 : 1) * rr(0.6, 1.3) * (city ? 0.8 + r / 1500 : 0.8);
    put(k, x, z, { r: rr(0, 3), s, y: y - 4, foot: 0, tag: 'far' }); i++;
  }
  if (d.kind === 'city') for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283 + rr(-0.1, 0.1), r = rr(150, 230), x = Math.sin(a) * r, z = -Math.cos(a) * r; if (free(x, z, 12)) put(H() < ruined ? 'ruin' : 'block', x, z, { r: face(x, z), s: rr(1.3, 2.2) }); }

  // ---- along the avenue
  const lit = old ? 'brazier' : 'lamp';
  for (let i = 0; i < 4; i++) for (const e of [-1, 1]) {
    const x = AX + e * 6, z = -25 - i * 8;
    if (i % 2 === 0) {
      put(lit, x, z, { r: -e * Math.PI / 2, foot: 0.6 });
      if (i !== 2 || e > 0) lights.push({ p: old ? [x, 2.2, z] : [x - e * 1.3, 5.2, z], c: old ? 'fire' : 'lamp', r: old ? 12 : 16 });
      if (old) fires.push([x, 1.6, z, 0.5]);
    } else if (ruined < 0.7) put('banner', x, z, { r: e * 0.25, foot: 0.6 });
    else put('rubble', x, z, { r: hr(0, 6), foot: 1 });
  }
  if (style === 'imperial' || style === 'civic' || d.capital) { const x = AX - S * 13, z = -44; if (free(x, z, 2)) put(d.faith > 0.3 || (style === 'civic' && !old && d.capital && d.id !== 'terminus') ? 'pylon' : 'statue', x, z, { r: face(x, z, AX, -30) }); }
  if (d.faith > 0.25 || (style === 'civic' && d.tech > 0.8)) for (const e of [-1, 1]) { if (e === S) continue; const x = e * 24, z = 14; put('pylon', x, z, { foot: 2 }); lights.push({ p: [x, 10.6, z], c: 'field', r: 22 }); }

  // ---- ring of the pad
  for (let i = 0; i < (estate ? 0 : 16); i++) {
    const a = (i + 0.5) / 16 * Math.PI * 2, x = Math.sin(a) * 20.5, z = Math.cos(a) * 20.5;
    if (Math.abs(x - AX) < 7 && z < 0) continue;
    if (z > 8 && x * S > -6) continue;
    if (free(x, z, 0.4)) put(i % 4 === 1 && !old ? 'barrier' : 'bollard', x, z, { r: a, foot: 0.5, v: 0 });
  }
  if (!old && !wreck) for (const [x, z] of [[-S * 31, 6], [S * 33, -14]]) if (free(x, z, 1)) { put('floodlight', x, z, { r: face(x, z), foot: 1 }); lights.push({ p: [x * 0.93, 9, z * 0.93], c: 'flood', r: 34 }); }
  if (!old && !wreck && free(S * 15, -17.5, 0.6)) put('console', S * 15, -17.5, { r: face(S * 15, -17.5, S * 14, 0), foot: 0.6 });

  // ---- cargo, gathered in purposeful clusters
  const cluster = (cx, cz, n, kinds, spread = 3) => {
    const base = hr(0, 3);
    for (let i = 0, t = 0; i < n && t < n * 5; t++) {
      const k = kinds[Math.floor(H() * kinds.length)], a = hr(0, 6.283), r = spread * Math.sqrt(H()), x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r;
      const f = { container: 3.2, crate_long: 1.4, cart: 1.6, pipes: 3, crate: 0.85, sacks: 1 }[k] || 0.55;
      if (!free(x, z, f)) continue;
      const it = put(k, x, z, { r: base + (H() < 0.7 ? (H() < 0.5 ? 0 : Math.PI / 2) + hr(-0.12, 0.12) : hr(0, 3)), foot: f });
      if (k === 'crate' && H() < 0.45) put(H() < 0.6 ? 'crate' : 'crate_small', x + hr(-0.1, 0.1), z + hr(-0.1, 0.1), { y: 1.2, r: it.r + hr(-0.4, 0.4), foot: 0, s: hr(0.75, 0.95) });
      if (k === 'crate_long' && H() < 0.5) put('crate_small', x, z, { y: 1.03, r: it.r + hr(-1, 1), foot: 0 });
      if (k === 'pallet') put(H() < 0.5 ? 'sacks' : 'crate_small', x, z, { y: 0.15, r: it.r, foot: 0, s: 0.8 });
      i++;
    }
  };
  const goods = old ? ['crate_small', 'sacks', 'barrel', 'crate_small', 'crate'] : ['crate', 'crate', 'crate_long', 'barrel', 'crate', 'crate_small', 'pallet', 'barrel'];
  const load = d.embargo ? 0.25 : d.crowd > 40 || estate ? 0.2 : 0.5 + d.trade;
  const C1 = [-S * 25, -4], C2 = [S * 26, 4], C3 = [-S * 30, -24], C4 = [S * 18, -38];
  cluster(...C1, Math.max(2, count(9 * load)), goods, 4.5);
  cluster(...C2, Math.max(2, count(6 * load)), goods, 3.5);
  cluster(...C3, count(8 * load), goods, 6);
  cluster(...C4, count(5), old ? ['barrel', 'sacks'] : ['canister', 'barrel', 'condenser', 'crate_small', 'barrel'], 3);
  if (!old) {
    for (let i = 0; i < Math.round(1 + load * 3); i++) { const x = -S * (37 + (i % 2) * 0.5), z = -2 + i * 3.4; if (free(x, z, 3)) { put('container', x, z, { r: hr(-0.05, 0.05), foot: 1.6 }); if (H() < 0.4) put('container', x, z, { y: 2.6, r: hr(-0.06, 0.06), foot: 0 }); } }
    if (free(-S * 27, -15, 2.2)) put('steps', -S * 27, -15, { r: face(-S * 27, -15), foot: 2.2 });
    if (free(-S * 20, -15, 1.5)) put('cart', -S * 20, -15, { r: 2.2 * S });
    if (free(S * 38, -6, 3)) put('pipes', S * 38, -6, { r: Math.PI / 2 + 0.2 });
    if (free(-S * 16, -36, 1.5)) put('antenna', -S * 16, -36, { r: hr(0, 6) });
    if (free(S * 33, 16, 3)) put('car', S * 33, 15, { r: hr(0, 6) });
  }
  // foreground dressing frames the opening view
  const fore = (b, r) => { const a = -S * 0.42 + S * b; return [Math.sin(S * 0.42) * 30 + Math.sin(a) * r, Math.cos(0.42) * 30 - Math.cos(a) * r]; };
  cluster(...fore(0.72, 17), Math.max(4, count(7)), goods, 2.4);
  cluster(...fore(-0.7, 19), Math.max(3, count(6)), goods, 2.4);

  // ---- market
  const stalls = d.embargo || estate || wreck || d.crowd > 40 ? 0 : Math.round(d.trade * 5 + (style === 'feudal' ? 2 : 0));
  for (let i = 0; i < stalls; i++) { const e = i % 2 ? 1 : -1, x = AX + e * 11, z = -28 - (i >> 1) * 7 - (e > 0 ? 3 : 0); if (free(x, z, 2.4)) put(modern && i % 2 ? 'kiosk' : 'stall', x, z, { r: face(x, z, AX, z) }); }
  if (ruined < 0.6 && !d.blackout) for (const e of [-1, 1]) for (const z of [-29, -45]) { const x = AX + e * 7.2; if (free(x, z, 1.1)) put('bench', x, z, { r: face(x, z, AX, z), foot: 1.1 }); }
  if (!old) for (let i = 0; i < 5; i++) { const x = -S * 43, z = -10 + i * 4; if (free(x, z, 1.5)) put('fence', x, z, { r: Math.PI / 2, foot: 0 }); }
  if (!old && rich > 0.5) for (const e of [-1, 1]) { const x = AX + e * 9.5, z = -37; if (free(x, z, 1.3)) { put('planter', x, z, { foot: 1.3 }); if (d.kind === 'terra' || d.kind === 'ocean' || d.kind === 'city') put('shrub', x, z, { y: 0.6, foot: 0, r: hr(0, 6) }); } }

  // ---- wear on the ground
  for (let i = 0; i < 12; i++) { const a = hr(0, 6.283), r = hr(18, 38); decals.push({ c: pick(['oil', 'crack', 'crack', 'oil']), x: Math.cos(a) * r, z: Math.sin(a) * r, size: hr(3, 7), rot: hr(0, 6), alpha: hr(0.5, 0.9) }); }
  if (!estate) {
    for (const e of [-1, 1]) decals.push({ c: 'hazard', x: e * 21, z: 0, size: [8, 5], rot: Math.PI / 2, a: [0.8, 0.55, 0.08], b: [0.05, 0.05, 0.05] });
    decals.push({ c: 'num', x: S * 4, z: 25, size: 5, rot: 0.2, a: [0.8, 0.8, 0.75], alpha: 0.8 });
  }
  const emblem = d.realm === 'empire' ? 'empire' : d.realm === 'found' ? 'foundation' : null;
  if (emblem) decals.push({ c: emblem, x: AX, z: -40, size: 7, a: d.realm === 'empire' ? [0.7, 0.45, 0.12] : [0.1, 0.3, 0.55], b: [0.85, 0.8, 0.7] });

  // ---- damage
  const scars = Math.round(ruined * 10);
  for (let i = 0; i < scars; i++) {
    const a = hr(0, 6.283), r = hr(22, 70), x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (r < apron) decals.push({ c: i % 2 ? 'scorch' : 'crack', x, z, size: hr(6, 12), rot: hr(0, 6) });
    if (free(x, z, 1.8)) { put('rubble', x, z, { r: hr(0, 6), s: hr(0.8, 1.8), foot: 1.8 }); if (i % 3 === 0 && z < 5 && (d.unrest > 0.4 || ruined > 0.7)) { fires.push([x, 0.6, z, 1.3]); plumes.push([x, 1, z, 0.8]); if (lights.length < 12) lights.unshift({ p: [x, 2.5, z], c: 'fire', r: 18 }); } }
  }

  // ---- people
  const folk = d.crowd ?? Math.round((4 + rich * 10 + d.trade * 6) * (1 - ruined * 0.7) * (d.embargo ? 0.4 : 1));
  const civ = ['man', 'woman', 'talker', 'walker', 'walker', 'man'], noble = style === 'feudal' || style === 'imperial' || d.faith > 0.3;
  const groups = [[S * 17, 13, 3], [-S * 19, 6, 3], [AX - 2, -29, 4], [AX + 2, -37, 4], [AX, -47, 5], [S * 21, -6, 2], [-S * 14, -17, 3]];
  let left = d.crowd ?? Math.max(2, count(folk));
  if (d.crowd > 40) { // a multitude before the ship
    const mid = -S * 0.42;
    const r0 = estate ? 8 : 18;
    if (d.flares) for (let i = 0; i < 6; i++) { const a = mid + (i % 2 ? 1 : -1) * (0.8 + (i >> 1) * 0.55), r = r0 + (i > 1 && i < 4 ? 12 : 8); lights.unshift({ p: [Math.sin(a) * r, 9, -Math.cos(a) * r], c: 'flare', r: 28 }); }
    for (let i = 0, n = 0, want = Math.max(40, count(d.crowd)); n < want && i < want * 3; i++) {
      const a = mid + (estate ? hr(-1.3, 1.3) : (i % 2 ? 1 : -1) * hr(0.5, 2.1)), r = r0 + Math.pow(H(), 1.2) * (estate ? 14 : 11), x = Math.sin(a) * r, z = -Math.cos(a) * r;
      if (free(x, z, 0.3)) { n++; put(H() < 0.2 ? 'waver' : civ[i % 6], x, z, { r: (estate ? face(x, z, AX, -80) : face(x, z)) + hr(-0.3, 0.3), s: hr(0.94, 1.06), foot: 0, tag: 'folk' }); }
    }
    left = 0;
  }
  for (let gi = 0; left > 0 && gi < 40; gi++) {
    const [gx, gz, gn] = groups[gi % groups.length], n = Math.min(left, gn), cx = gx + hr(-2, 2), cz = gz + hr(-2, 2);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + hr(0, 1), x = cx + Math.cos(a) * 0.9, z = cz + Math.sin(a) * 0.9;
      if (!free(x, z, 0.3)) continue;
      const k = (noble && gi === 0 && i < 2) || (d.faith > 0.3 && H() < 0.4) ? (H() < 0.5 ? 'envoy' : 'lady') : civ[Math.floor(H() * civ.length)];
      put(k, x, z, { r: face(x, z, cx, cz), s: hr(0.95, 1.05), foot: 0, tag: 'folk' }); left--;
    }
    if (gi > 20) left = 0;
  }

  // ---- the land around
  const wild = (n, r0, r1, fn, arc = Math.PI) => { for (let i = 0, t = 0; i < n && t < n * 4; t++) { const a = rr(-arc, arc), r = r0 + (r1 - r0) * Math.pow(R(), 1.3), x = Math.sin(a) * r, z = -Math.cos(a) * r, y = land.height(x, z); if (land.sea !== undefined && y < land.sea + 0.5) continue; if (fn(x, y, z, r) !== false) i++; } };
  const K = d.snow ? 'ice' : d.kind;
  if (K !== 'city') {
    const grove = (x, z) => fbm(x / 60, z / 60, d.seed, 2);
    const flora = { terra: ['tree', 'tree', 'cypress', 'pine'], ocean: ['tree', 'cypress', 'tree'], desert: ['deadtree', 'shrub'], ice: ['pine', 'pine', 'deadtree'], ember: ['deadtree'] }[K];
    const nf = { terra: 150, ocean: 90, desert: 16, ice: d.snow ? 60 : 40, ember: 16 }[K];
    wild(count(nf), 46, 300, (x, y, z, r) => { if (grove(x, z) < 0.4 || !free(x, z, 2.5) || (z > 20 && Math.abs(x - S * 16) < 30 && z < 70)) return false; let k = pick(flora); if (k === 'tree' && r > 95) k = 'tree_far'; put(k, x, z, { r: rr(0, 6.3), s: rr(0.8, 1.6), y: y - 0.2, foot: 2, tint: rr(0.8, 1.15) }); });
    if (K === 'terra' || K === 'ocean' || K === 'desert') wild(count(K === 'desert' ? 30 : 80), 42, 140, (x, y, z) => { if (!free(x, z, 1)) return false; put('shrub', x, z, { r: rr(0, 6.3), s: rr(0.7, 1.8), y: y - 0.1, foot: 0.8, tint: rr(0.8, 1.2) }); });
    if (K === 'terra' || K === 'ocean') wild(count(450), 40, 85, (x, y, z) => { if (grove(x * 3, z * 3) < 0.42) return false; put('tuft', x, z, { r: rr(0, 6.3), s: rr(0.8, 1.9), y: y - 0.03, foot: 0, tint: rr(0.7, 1.3) }); });
    wild(count(46), 44, 220, (x, y, z, r) => { const s = rr(0.5, 1.6) * (1 + r / 90); if (!free(x, z, s * 1.3)) return false; put(pick(['rock_a', 'rock_b', 'rock_c', 'rock_c']), x, z, { r: rr(0, 6.3), s, y: y - 0.15 * s, foot: 1.3 }); });
    wild(count(40), 41, 75, (x, y, z) => { put('pebbles', x, z, { r: rr(0, 6.3), s: rr(0.8, 2), foot: 0 }); });
    wild(count(K === 'desert' || K === 'ember' ? 10 : K === 'ice' ? 6 : 3), 300, 800, (x, y, z, r) => { put(K === 'desert' || (K !== 'ice' && K !== 'ember') || R() < 0.4 ? 'mesa' : 'crag', x, z, { r: rr(0, 6.3), s: rr(0.8, 1.8) * (0.6 + r / 400), y: y - 2, foot: 0, tag: 'far' }); }, 2.2);
    if (K === 'ice' && !d.snow) wild(count(22), 48, 200, (x, y, z, r) => { const s = rr(0.6, 1.5) * (1 + r / 80); if (!free(x, z, s)) return false; put('icecrystals', x, z, { r: rr(0, 6.3), s, y: y - 0.2, foot: 1.2 }); });
    if (K === 'ember' || K === 'desert') wild(count(K === 'ember' ? 18 : 5), 48, 120, (x, y, z) => { put('crystals', x, z, { r: rr(0, 6.3), s: rr(1, 3), foot: 0 }); });
    // a few stones at the rim of the apron, close to the eye
    for (let i = 0; i < 5; i++) { const a = S * (0.75 + i * 0.22) + (i > 2 ? -S * 2.2 : 0), r = rr(42, 47), x = Math.sin(a) * r, z = Math.cos(a) * r; if (free(x, z, 1.5)) put(i % 2 ? 'rock_c' : 'rock_a', x, z, { r: rr(0, 6), s: rr(0.6, 1.3), y: -0.1 }); }
  }

  // ---- traffic overhead
  const air = d.embargo ? 0 : Math.round(clamp(rich + d.trade * 0.5 - ruined) * 4 * Math.min(1, density + 0.3)) + (d.kind === 'city' ? 4 : 0);
  for (let i = 0; i < (d.air ?? air); i++) { const k = i === 0 && d.realm !== 'kingdom' ? 'liner' : pick(d.realm === 'empire' ? ['escort', 'cruiser', 'escort'] : ['trader', 'escort']); ships.push({ k, x: rr(-150, 150), y: rr(70, 150) + i * 12, z: rr(-480, -260), r: (R() < 0.5 ? 1 : -1) * Math.PI / 2 + rr(-0.5, 0.5), s: k === 'liner' || k === 'cruiser' ? rr(2.5, 3.5) : rr(1.5, 2.2), speed: rr(6, 16), ph: rr(0, 900) }); }

  if (d.blackout) {
    // only the temple still shines
    const t = items.find(i => i.tag === 'landmark');
    lights.length = fires.length = 0;
    if (t) { const L = Math.hypot(t.x, t.z), at = (m, y) => [t.x * (1 - m / L), t.y + y, t.z * (1 - m / L)]; lights.push({ p: at(34, 10), c: 'temple', r: 90 }, { p: at(20, 36), c: 'temple', r: 70 }); }
  }
  return { d, style, side, items, ships, lights, decals, fires, plumes, land, apron, emblem, old };
}
