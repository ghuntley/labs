// Procedurally modelled and animated locals, drawn through the part batcher.
import { CAST } from './cast.js';

const SKIN = [0xf1c7a5, 0xd9a07a, 0xa86e4a, 0x7a4a30, 0xf5d0b5, 0xc68a60];
const HAIR = [0x2a1c14, 0x5a3a20, 0xc89a50, 0x15110f, 0x8a4a24, 0x3a2a20];
const pick = (a, v, s = 0) => a[(v * 7 + s * 13 + ((v >> 3) % 5)) % a.length];

// Outfit per character.
function look(kind, v) {
  const L = { skin: pick(SKIN, v), hair: pick(HAIR, v, 1), hairdo: 'short', top: 0xdddddd, legs: 0x34405a, shoes: 0x333333, sleeve: 'short', shorts: false, build: 1, h: 1, hat: null, prop: null };
  switch (kind) {
    case 'tradie': Object.assign(L, { top: pick([0xff7a1a, 0xd8f020, 0xff8a2a], v), vest: 0x23324f, legs: 0x2c3a55, shorts: true, shoes: 0x9a6a3a, build: 1.18, hat: 'hardhat', hatC: pick([0xffffff, 0xffc21a, 0x3a8ae0], v, 2), prop: 'pie', socks: 0x555555 }); break;
    case 'jogger': Object.assign(L, { top: pick([0xff3d7f, 0x22c5d8, 0x9b5cff, 0x7ee03a], v), legs: pick([0x23263a, 0x3a2a5a, 0x1f4a5a], v, 1), shoes: pick([0xffffff, 0xd8ff3a, 0xff6a3a], v, 2), sleeve: 'none', hairdo: 'pony', build: 0.9, h: 0.96, hat: 'visor', hatC: 0xffffff, prop: 'bottle', crop: true }); break;
    case 'hipster': Object.assign(L, { top: pick([0xb8322a, 0x2f6a4a, 0xd8a030, 0x3a5a9a], v), check: true, legs: 0x3b4a66, shoes: 0x6a3a20, sleeve: 'long', hairdo: 'bun', beard: true, glasses: true, build: 0.95, prop: 'coffee', rolled: true }); break;
    case 'skater': Object.assign(L, { top: pick([0x8a3ae8, 0x20b8a0, 0xf04a3a], v), legs: 0x8a8068, shorts: true, shoes: 0x222222, socks: 0xffffff, hat: 'capback', hatC: pick([0xffc21a, 0xffffff, 0x22c5d8], v, 1), prop: 'cap', h: 0.95, build: 0.92, hood: true }); break;
    case 'tubhead': Object.assign(L, { top: pick([0x6a8ac8, 0xc8b088, 0x88b088], v), legs: 0x6a5a48, shoes: 0x3a2a20, sleeve: 'long', build: 1.12, hat: 'tub', prop: 'tub', belly: 1 }); break;
    case 'tourist': Object.assign(L, { skin: 0xf5b8a0, top: pick([0x18b8c8, 0xff6a4a, 0xffc21a], v), floral: true, legs: 0xd8c8a0, shorts: true, socks: 0xffffff, shoes: 0x7a5a3a, hat: 'bucket', hatC: 0xe8dcc0, prop: 'phone', build: 1.15, belly: 1, pack: 0x3a6a3a }); break;
    case 'fixie': Object.assign(L, { top: pick([0xf2e6c8, 0x7ac8b8, 0xe88a6a], v), stripes: 0x2a4a7a, legs: 0x4a5a3a, shoes: 0xffffff, hat: 'beanie', hatC: pick([0xd8a030, 0xc8402a, 0x3a8a6a], v, 1), prop: 'flowers', build: 0.92, rolled: true }); break;
    case 'mayor': Object.assign(L, { top: 0x23283a, legs: 0x23283a, shoes: 0x111111, sleeve: 'long', build: 1.3, belly: 1.3, hat: 'top', hatC: 0x1a1a22, prop: 'hat', chain: true, sash: 0xd0202a, hair: 0xdddddd, tie: 0xd0202a }); break;
    case 'postie': Object.assign(L, { top: 0xe8f020, vest: 0xd0202a, legs: 0x2a2f3a, shoes: 0x1a1a1a, sleeve: 'long', hat: 'helmet', hatC: 0xf4f4f4, prop: 'letters' }); break;
    case 'cyclist': Object.assign(L, { top: pick([0xff2a8a, 0x00d0ff, 0xff5a00], v), stripes: 0x111111, legs: 0x15151a, shorts: true, socks: 0xffffff, shoes: 0xffffff, hat: 'spikes', hatC: pick([0xffe000, 0xff2a2a, 0x40ff60], v, 1), shades: true, build: 0.92 }); break;
    case 'grump': Object.assign(L, { top: 0x8a6a4a, cardigan: 0xe8e0c8, legs: 0x5a5a60, shoes: 0x2a1a10, sleeve: 'long', hair: 0xeeeeee, hairdo: 'bald', hat: 'flat', hatC: 0x6a6458, prop: 'hat', glasses: true, h: 0.96, build: 1.05, tash: true }); break;
    case 'shopper': Object.assign(L, { top: pick([0xd85a9a, 0x5a9ad8, 0xe8a03a, 0x6ab87a], v), legs: 0xf0ece0, shoes: 0xc84a4a, hairdo: 'bob', hair: pick([0xd8b060, 0x8a3a20, 0x2a1c14], v), prop: 'groceries', h: 0.95, build: 1.08, shades: v % 2 === 0 }); break;
    case 'ranger': Object.assign(L, { top: 0xdfe8f0, vest: 0x2a3a6a, legs: 0x2a3a6a, shoes: 0x111111, hat: 'peaked', hatC: 0x2a3a6a, prop: 'tickets', tie: 0x2a3a6a }); break;
    case 'surfer': Object.assign(L, { skin: pick([0xd89a6a, 0xc08050, 0xe0a878], v), top: null, legs: pick([0xff5a3a, 0x2ab8d8, 0xffc21a, 0x8a5ae8], v, 1), floralLegs: true, shorts: true, long: true, shoes: null, hair: pick([0xf0d080, 0xd8b060, 0x6a4a2a], v), hairdo: 'shag', prop: 'thongs' }); break;
    case 'lifeguard': Object.assign(L, { top: 0xffd21f, legs: 0xe0202a, shorts: true, shoes: null, hat: 'cap', hatC: 0xe0202a, capTop: 0xffd21f, prop: 'cap', zinc: true, sleeve: 'long', build: 1.05 }); break;
  }
  return L;
}
const looks = new Map();
export function lookOf(p) {
  const k = p.kind + (p.variant % 12);
  let L = looks.get(k); if (!L) looks.set(k, (L = look(p.kind, p.variant % 12)));
  return L;
}

const ease = u => 1 - (1 - u) * (1 - u);
const sat = u => (u < 0 ? 0 : u > 1 ? 1 : u);

// ---------- held and dropped props ----------
export function drawProp(B, kind, L, s = 1) {
  switch (kind) {
    case 'pie': B.add('taper', 0xd89a48, 0, 0, 0, 0.17 * s, 0.07 * s, 0.17 * s, Math.PI); B.add('ball', 0xe8b060, 0, 0.035 * s, 0, 0.17 * s, 0.06 * s, 0.17 * s); B.add('bead', 0xd0202a, 0, 0.065 * s, 0, 0.06 * s, 0.03 * s, 0.06 * s); break;
    case 'coffee': B.add('taper', 0xf6f1e8, 0, 0, 0, 0.11 * s, 0.15 * s, 0.11 * s, Math.PI); B.add('cyl', 0x9a6a40, 0, 0, 0, 0.105 * s, 0.06 * s); B.add('cyl', 0x2a2a2a, 0, 0.08 * s, 0, 0.12 * s, 0.025 * s); break;
    case 'bottle': B.add('cyl', 0x40c8ff, 0, 0, 0, 0.08 * s, 0.2 * s); B.add('cyl', 0xffffff, 0, 0.12 * s, 0, 0.05 * s, 0.05 * s); break;
    case 'phone': B.seg('cyl', 0x333333, 0, 0, 0, 0.35 * s, 0.4 * s, 0, 0.025 * s); B.add('box', 0x222222, 0.37 * s, 0.44 * s, 0, 0.03 * s, 0.12 * s, 0.2 * s); break;
    case 'letters': for (let i = 0; i < 3; i++) B.add('cube', i === 1 ? 0xf0d8a0 : 0xffffff, 0, i * 0.025 * s, 0, 0.24 * s, 0.02 * s, 0.14 * s, 0, i * 0.4); break;
    case 'tickets': B.add('box', 0x333a44, 0, 0, 0, 0.08 * s, 0.16 * s, 0.12 * s); B.add('cube', 0xffffff, 0, 0.12 * s, 0, 0.01, 0.1 * s, 0.08 * s); break;
    case 'flowers': for (let i = 0; i < 5; i++) { const a = i * 1.3; B.seg('cyl', 0x4a8a3a, 0, -0.1, 0, Math.cos(a) * 0.08, 0.15, Math.sin(a) * 0.08, 0.02); B.add('bead', [0xff5a7a, 0xffd21f, 0xffffff, 0xff8a2a, 0xc070ff][i], Math.cos(a) * 0.09, 0.17 + (i % 2) * 0.05, Math.sin(a) * 0.09, 0.1); } break;
    case 'thongs': B.add('box', 0x2a8ae0, 0, 0, 0.06, 0.26, 0.03, 0.11); B.add('box', 0x2a8ae0, 0.03, 0.03, -0.06, 0.26, 0.03, 0.11, 0, 0.4); break;
    case 'cap': case 'hat': case 'tub': drawHat(B, L, 0, -0.08, 0); break;
  }
}

function drawHat(B, L, x, y, z) {
  const c = L.hatC;
  switch (L.hat) {
    case 'hardhat': B.add('dome', c, x, y + 0.02, z, 0.36, 0.34, 0.34); B.add('cyl', c, x + 0.04, y + 0.03, z, 0.44, 0.025, 0.38); B.add('box', c, x, y + 0.17, z, 0.26, 0.05, 0.06); break;
    case 'visor': B.add('cyl', c, x, y + 0.05, z, 0.325, 0.05, 0.315); B.add('cyl', c, x + 0.17, y + 0.04, z, 0.2, 0.02, 0.26); break;
    case 'cap': case 'capback': { const d = L.hat === 'cap' ? 1 : -1; B.add('dome', c, x, y + 0.03, z, 0.35, 0.3, 0.34); if (L.capTop) B.add('dome', L.capTop, x, y + 0.08, z, 0.3, 0.22, 0.29); B.add('cyl', c, x + d * 0.19, y + 0.05, z, 0.24, 0.025, 0.26); break; }
    case 'bucket': B.add('taper', c, x, y + 0.11, z, 0.36, 0.16, 0.36); B.add('taper', c, x, y + 0.03, z, 0.52, 0.05, 0.52); B.add('cyl', 0x8a6a4a, x, y + 0.07, z, 0.355, 0.04); break;
    case 'beanie': B.add('dome', c, x, y + 0.03, z, 0.35, 0.4, 0.34); B.add('cyl', c, x, y + 0.05, z, 0.36, 0.08, 0.35); break;
    case 'top': B.add('cyl', c, x, y + 0.06, z, 0.5, 0.03); B.add('cyl', c, x, y + 0.24, z, 0.31, 0.36); B.add('cyl', 0xd0202a, x, y + 0.12, z, 0.32, 0.07); break;
    case 'flat': B.add('ball', c, x + 0.03, y + 0.09, z, 0.4, 0.16, 0.35); B.add('cyl', c, x + 0.18, y + 0.05, z, 0.2, 0.03, 0.28); break;
    case 'peaked': B.add('taper', c, x, y + 0.12, z, 0.42, 0.14, 0.42, Math.PI); B.add('cyl', 0x111111, x + 0.17, y + 0.05, z, 0.2, 0.025, 0.26, 0, 0, -0.2); B.add('cyl', 0xffffff, x, y + 0.08, z, 0.345, 0.05); B.add('bead', 0xffc21a, x + 0.18, y + 0.14, z, 0.06); break;
    case 'helmet': B.add('ball', c, x - 0.01, y + 0.02, z, 0.42, 0.4, 0.4); B.add('box', 0x1a2030, x + 0.15, y - 0.03, z, 0.14, 0.11, 0.32); B.add('box', 0xd0202a, x - 0.02, y + 0.2, z, 0.3, 0.05, 0.08); break;
    case 'tub':
      B.add('box', 0xfafafa, x, y + 0.1, z, 0.36, 0.3, 0.46); B.add('box', 0x3a7ae0, x, y + 0.25, z, 0.38, 0.05, 0.48); B.add('cube', 0x8a4a2a, x, y + 0.0, z, 0.365, 0.06, 0.465);
      for (const s of [-1, 1]) for (const f of [-1, 1]) { B.add('ball', 0xffffff, x + f * 0.18, y + 0.13, z + s * 0.11, 0.04, 0.13, 0.13); B.add('bead', 0x111111, x + f * 0.2, y + 0.13, z + s * 0.11, 0.03, 0.07, 0.07); }
      for (const s of [-1, 1]) { B.add('ball', 0x111111, x + s * 0.08, y + 0.13, z + 0.232, 0.09, 0.11, 0.02); B.add('ball', 0x111111, x + s * 0.08, y + 0.13, z - 0.232, 0.09, 0.11, 0.02); B.add('bead', 0xffffff, x + s * 0.08, y + 0.14, z + 0.242, 0.04, 0.04, 0.02); B.add('bead', 0xffffff, x + s * 0.08, y + 0.14, z - 0.242, 0.04, 0.04, 0.02); }
      break;
    case 'spikes':
      B.add('ball', c, x - 0.03, y + 0.08, z, 0.46, 0.26, 0.34);
      for (let i = 0; i < 9; i++) {
        const a = (i / 8 - 0.5) * 2.6, zz = ((i % 3) - 1) * 0.1, len = 0.42 + (i % 2) * 0.12;
        const dx = Math.sin(a), dy = Math.cos(a);
        B.seg('cone', i % 2 ? 0xff2020 : 0xffffff, x + dx * 0.14, y + 0.08 + dy * 0.08, z + zz, x + dx * (0.14 + len), y + 0.08 + dy * (0.08 + len), z + zz * 2.6, 0.06);
      }
      break;
  }
}

// ---------- the body ----------
// pose: { lean, crouch, legs:[[swing,bend],[..]], arms:[[swing,bend,out],[..]], headYaw, headPitch, mouth, wide }
function body(B, L, P, st) {
  const w = L.build, skin = L.skin, top = L.top ?? skin;
  const hipY = 0.92 - (P.crouch || 0);
  B.push(0, hipY, 0, 0, 0, 0);
  // legs
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, [sw, bend, out = 0] = P.legs[i];
    B.push(0, 0, s * 0.1 * w, -s * out, 0, sw);
    const th = 0.17 * Math.min(w, 1.15);
    if (L.shorts) {
      B.seg('limb', skin, 0, 0, 0, 0, -0.44, 0, th * 0.85);
      B.seg('limb', L.legs, 0, 0.02, 0, 0, L.long ? -0.4 : -0.27, 0, th * 1.15);
      if (L.floralLegs) B.add('bead', 0xffffff, 0.02, -0.2, s * th * 0.55, 0.07, 0.07, 0.03);
    } else B.seg('limb', L.legs, 0, 0, 0, 0, -0.44, 0, th);
    B.push(0, -0.44, 0, 0, 0, -bend);
    B.seg('limb', L.shorts ? skin : L.legs, 0, -0.42, 0, 0, 0, 0, th * (L.shorts ? 0.72 : 0.85));
    if (L.socks) B.seg('cyl', L.socks, 0, -0.4, 0, 0, -0.24, 0, th * 0.72);
    if (L.rolled) B.seg('cyl', skin, 0, -0.43, 0, 0, -0.33, 0, th * 0.8);
    B.add('ball', L.shoes ?? skin, 0.06, -0.44, 0, 0.27, L.shoes ? 0.13 : 0.09, 0.14);
    B.pop(); B.pop();
  }
  B.add('ball', L.legs, 0, 0.0, 0, 0.27 * w, 0.24, 0.38 * w);
  // torso
  B.push(0, 0.02, 0, P.roll || 0, P.twist || 0, -(P.lean || 0));
  B.add('torso', L.crop ? skin : top, 0, 0.3, 0, 0.27 * w, 0.6, 0.42 * w);
  if (L.crop) B.add('torso', top, 0, 0.42, 0, 0.285 * w, 0.36, 0.435 * w);
  if (L.belly) B.add('ball', top, 0.07 * L.belly, 0.2, 0, 0.3 * w, 0.36, 0.4 * w);
  if (L.vest) {
    B.add('torso', L.vest, 0, 0.14, 0, 0.285 * w, 0.26, 0.435 * w);
    B.glow = 1.25; B.add('cyl', 0xe8eef0, 0, 0.3, 0, 0.275 * w, 0.045, 0.425 * w); B.add('cyl', 0xe8eef0, 0, 0.4, 0, 0.28 * w, 0.045, 0.43 * w); B.glow = 0;
  }
  if (L.check) for (let i = 0; i < 3; i++) { B.add('cyl', 0x2a1a1a, 0, 0.16 + i * 0.14, 0, 0.262 * w + i * 0.006, 0.025, 0.405 * w + i * 0.01); }
  if (L.check) for (const s of [-1, 1]) B.add('cube', 0x2a1a1a, 0.02, 0.32, s * 0.205 * w, 0.03, 0.44, 0.02);
  if (L.stripes) for (let i = 0; i < 3; i++) B.add('cyl', L.stripes, 0, 0.2 + i * 0.11, 0, 0.268 * w + i * 0.004, 0.04, 0.415 * w + i * 0.006);
  if (L.floral) for (let i = 0; i < 8; i++) { const a = i * 2.4, y = 0.12 + (i % 4) * 0.11; B.add('bead', i % 2 ? 0xffffff : 0xffe14a, Math.cos(a) * 0.15 * w + 0.04, y, Math.sin(a) * 0.215 * w, 0.08, 0.08, 0.08); }
  if (L.cardigan) B.add('box', L.cardigan, 0.125 * w, 0.36, 0, 0.04, 0.4, 0.12);
  if (L.hood) B.add('ball', top, -0.13, 0.58, 0, 0.18, 0.16, 0.3);
  if (L.tie) { B.add('box', 0xffffff, 0.13 * w + (L.belly ? 0.02 : 0), 0.45, 0, 0.04, 0.2, 0.14); B.add('box', L.tie, 0.15 * w + (L.belly ? 0.03 : 0), 0.4, 0, 0.03, 0.26, 0.05); }
  if (L.sash) B.add('cyl', L.sash, 0.04, 0.32, 0, 0.36 * w, 0.09, 0.47 * w, 0.6);
  if (L.chain) { B.glow = 1.3; B.add('tyre', 0xffc21a, 0.1, 0.5, 0, 0.3, 0.3, 0.3, 0, Math.PI / 2, 0); B.add('cyl', 0xffc21a, 0.2 * w, 0.36, 0, 0.13, 0.03, 0.13, 0, 0, Math.PI / 2); B.glow = 0; }
  if (L.pack) B.add('box', L.pack, -0.22 * w, 0.34, 0, 0.2, 0.42, 0.34);
  if (L.top === null) B.add('bead', 0xffffff, 0.13, 0.5, 0, 0.04, 0.05, 0.2);

  // head
  B.add('cyl', skin, 0, 0.62, 0, 0.12, 0.14);
  B.push(0.01, 0.66, 0, 0, P.headYaw || 0, P.headPitch || 0);
  B.push(0, 0.15, 0);
  const hideHead = L.hat === 'helmet';
  if (!hideHead) {
    B.add('ball', skin, 0, 0, 0, 0.31, 0.34, 0.3);
    B.add('bead', skin, 0.16, -0.02, 0, 0.07, 0.07, 0.07); // nose
    if (L.zinc) B.add('bead', 0x40e0ff, 0.175, 0.0, 0, 0.06, 0.04, 0.09);
    for (const s of [-1, 1]) {
      B.add('bead', skin, -0.01, -0.01, s * 0.15, 0.06, 0.08, 0.04);
      const e = P.wide ? 1.35 : 1;
      if (L.shades) B.add('box', 0x15151c, 0.135, 0.03, s * 0.065, 0.05, 0.06, 0.1);
      else {
        B.add('bead', 0xffffff, 0.128, 0.03, s * 0.062, 0.05, 0.075 * e, 0.06 * e);
        B.add('bead', 0x15151c, 0.15, 0.03 + (P.lookUp ? 0.015 : 0), s * 0.064, 0.03, 0.042, 0.036);
        if (L.glasses) B.add('ring', 0x15151c, 0.155, 0.03, s * 0.066, 0.1, 0.1, 0.3, 0, Math.PI / 2);
      }
      B.add('cube', L.hair === 0xeeeeee || L.hair === 0xdddddd ? 0xbbbbbb : 0x2a1c14, 0.14, 0.095 + (P.wide ? 0.02 : 0), s * 0.065, 0.02, 0.018, 0.07, s * (P.angry ? 0.45 : P.wide ? -0.3 : 0));
    }
    const m = P.mouth || 0;
    B.add('bead', 0x5a1418, 0.135, -0.09, 0, 0.04, 0.022 + m * 0.08, 0.08 - m * 0.01);
    if (L.beard) { B.add('ball', L.hair, 0.06, -0.1, 0, 0.24, 0.2, 0.29); B.add('bead', 0x5a1418, 0.175, -0.085, 0, 0.03, 0.02 + m * 0.07, 0.07); }
    if (L.tash) B.add('ball', 0xf4f4f4, 0.15, -0.06, 0, 0.06, 0.05, 0.17);
    // hair
    const hc = L.hair, hatOn = L.hat && !st.hatless && L.hat !== 'visor';
    if (L.hairdo === 'bald') B.add('ball', hc, -0.07, 0.0, 0, 0.22, 0.16, 0.32);
    else {
      if (!hatOn || L.hairdo !== 'short') B.add('ball', hc, -0.035, 0.06, 0, 0.31, hatOn ? 0.24 : 0.29, 0.325);
      else B.add('ball', hc, -0.06, 0.0, 0, 0.24, 0.24, 0.315);
      if (L.hairdo === 'pony') { B.push(-0.15, 0.08, 0, 0, 0, -0.5 - (P.pony || 0)); B.add('ball', hc, -0.04, -0.14, 0, 0.11, 0.3, 0.11); B.pop(); }
      if (L.hairdo === 'bun') B.add('ball', hc, -0.1, 0.2, 0, 0.15);
      if (L.hairdo === 'bob') B.add('ball', hc, -0.06, -0.03, 0, 0.3, 0.36, 0.37);
      if (L.hairdo === 'shag') { B.add('ball', hc, -0.08, -0.04, 0, 0.28, 0.4, 0.36); B.add('ball', hc, 0.06, 0.13, 0.03, 0.22, 0.12, 0.3, 0.2); }
    }
  }
  if (L.hat && !st.hatless) drawHat(B, L, 0, 0.06, 0);
  if (st.splat) { B.add('ball', 0xffffff, 0, L.hat && !st.hatless ? 0.27 : 0.19, 0, 0.26, 0.08, 0.26); B.add('ball', 0xffffff, 0.08, 0.12, 0.13, 0.07, 0.16, 0.06); B.add('bead', 0x8a8a70, 0.02, L.hat && !st.hatless ? 0.31 : 0.23, 0.02, 0.08, 0.03, 0.08); }
  B.pop(); B.pop();

  // arms
  for (let i = 0; i < 2; i++) {
    const s = i ? 1 : -1, [sw, bend, out = 0.08] = P.arms[i];
    B.push(0, 0.52, s * 0.235 * w, -s * out, 0, sw);
    const aw = 0.115 * Math.min(1.15, w);
    const upper = L.sleeve === 'none' || L.top === null ? skin : top, fore = L.sleeve === 'long' ? top : skin;
    B.seg('limb', upper, 0, -0.02, 0, 0, L.sleeve === 'short' ? -0.17 : -0.28, 0, aw * 1.08);
    if (L.sleeve === 'short') B.seg('limb', skin, 0, -0.28, 0, 0, -0.1, 0, aw * 0.85);
    B.push(0, -0.28, 0, 0, 0, bend);
    B.seg('limb', fore, 0, -0.25, 0, 0, 0, 0, aw * 0.85);
    B.add('bead', skin, 0, -0.29, 0, 0.11, 0.12, 0.1);
    if (st.hold && st.hold[i]) { B.push(0.02, -0.32, 0, 0, 0, st.along === i ? Math.PI + (st.alongTilt || 0) : -(sw + bend) + (P.lean || 0)); st.hold[i](B); B.pop(); }
    B.pop(); B.pop();
  }
  if (st.extra) st.extra(B);
  B.pop(); B.pop();
}

function gait(ph, amp, run) {
  const s = Math.sin(ph), c = Math.cos(ph);
  const k = run ? 1.5 : 0.7;
  return {
    legs: [[s * amp + (run ? 0.15 : 0), Math.max(0, c) * k * Math.min(1, amp * 2.5) + 0.08], [-s * amp + (run ? 0.15 : 0), Math.max(0, -c) * k * Math.min(1, amp * 2.5) + 0.08]],
    arms: [[-s * amp * 1.1, run ? 1.5 : 0.25], [s * amp * 1.1, run ? 1.5 : 0.25]],
    bob: Math.abs(c) * (run ? 0.07 : 0.03) * Math.min(1, amp * 3),
    lean: run ? 0.28 : 0.05,
  };
}

// Per-person animation state lives on the render side.
export function anim(p) { return { ph: (p.variant % 100) * 0.37, yaw: Math.PI, flinch: -9, dir: 1, react: p.variant % 4, hatless: false, lost: false, splat: false, bowled: -9, whack: -9, x: p.x }; }


export function drawPerson(B, p, a, t, dt, X, Z, bird) {
  const L = lookOf(p), c = CAST[p.kind];
  const since = t - a.flinch, speed = Math.max(0, p.v);
  const running = speed > 2.0 || (since < 3 && since > 0.4 && speed > 1.6);
  a.ph += dt * (c.ride ? speed * 2.2 : (running ? 5 + speed * 2.6 : 3 + speed * 4.2) * (speed > 0.05 ? 1 : 0));
  // Face along x, cheated toward the camera.
  const face = p.face;
  let target = face < 0 ? Math.PI + 0.4 : Math.PI * 2 - 0.4;
  if (c.ride) target = Math.PI + 0.12;
  a.yaw += (target - a.yaw) * (dt ? 1 - Math.exp(-12 * dt) : 1);

  const camArm = face < 0 ? 0 : 1;
  const st = { hatless: a.hatless, splat: a.splat, hold: [null, null] };
  const y0 = Z > 0.75 ? -0.12 : 0;

  if (c.ride === 'moto') return moto(B, p, a, L, st, t, since, X, y0, Z);
  if (c.ride === 'bike' || c.ride === 'road') return bike(B, p, a, L, st, t, since, X, y0, Z, c.ride === 'road');

  const moving = sat(speed / 0.8);
  const G = gait(a.ph, (running ? 0.75 : 0.42) * moving, running);
  const P = { legs: G.legs, arms: G.arms, lean: G.lean * moving + (p.kind === 'grump' ? 0.15 : 0), crouch: -G.bob + 0.02, mouth: 0, pony: Math.sin(a.ph * 2) * 0.2 + (running ? 0.6 : 0) };
  let lift = 0, spin = 0, tilt = 0;

  // idle business
  const holdK = !a.lost && ['pie', 'coffee', 'bottle', 'phone', 'tickets', 'thongs'].includes(L.prop) ? L.prop : null;
  if (holdK) {
    st.hold[camArm] = B => drawProp(B, holdK, L, 1.25);
    const sip = holdK === 'coffee' || holdK === 'pie' || holdK === 'bottle' ? sat(Math.sin(t * 0.9 + p.variant) * 3 - 2) : 0;
    P.arms[camArm] = holdK === 'phone' ? [1.5, 0.5, 0.1] : holdK === 'thongs' ? [0.2, 0.9] : [0.35 + sip * 0.5, 1.3 + sip * 0.8, 0.05];
    if (holdK === 'tickets') { P.arms[1 - camArm] = [0.6, 1.2 + Math.sin(t * 12) * 0.1]; P.headPitch = -0.25; }
    if (holdK === 'phone') { P.mouth = 0.4; P.headPitch = 0.2; }
  }
  if (p.kind === 'mayor' && since > 3) P.arms[camArm] = [2.4, 0.5 + Math.sin(t * 7) * 0.35, 0.5];
  if (p.kind === 'lifeguard' && since > 3) { P.headYaw = Math.sin(t * 1.3 + p.variant) * 0.6; }
  if (p.kind === 'surfer') st.extra = B => { B.push(0, 0.12, (camArm ? 1 : -1) * -0.36, 0, 0, 0.12); B.add('ball', pick([0x7fe0d0, 0xffb040, 0xff6a8a, 0xf4f4f0], p.variant), 0.1, 0, 0, 2.1, 0.52, 0.08); B.add('cube', 0xffffff, 0.1, 0, 0, 1.7, 0.05, 0.085); B.pop(); };
  if (p.kind === 'surfer') P.arms[1 - camArm] = [0.1, 0.5, 0.45];

  // glance up at a nearby magpie
  if (bird && since > 3) {
    const dx = (bird.x - p.x) * face;
    if (Math.abs(dx) < 5 && bird.swoop) { P.headPitch = 0.35; P.lookUp = true; if (dx < 0) P.headYaw = (camArm ? 1 : -1) * 0.9; }
  }

  if (c.ride === 'skate') {
    P.legs = [[0.35, 0.5, 0.1], [-0.3, 0.45, 0.1]]; P.arms = [[0.5, 0.4, 0.7], [-0.5, 0.4, 0.7]]; P.crouch = 0.1; P.lean = 0.15; P.twist = 0; lift = 0.13;
    P.arms[0][2] += Math.sin(t * 3 + p.variant) * 0.15;
  }
  if (p.kind === 'shopper') { P.arms = [[1.0, 0.35, 0.05], [1.0, 0.35, 0.05]]; P.lean = 0.15; }

  // guard stance with raised brolly
  if (p.guard) {
    const shake = Math.sin(t * 16) * 0.12, hitw = sat(1 - (t - a.whack) / 0.35);
    P.legs = [[0.3, 0.25], [-0.3, 0.2]]; P.lean = -0.05 + hitw * 0.3; P.crouch = 0.05;
    P.arms[camArm] = [2.7 + shake - hitw * 1.6, 0.3, 0.15]; P.arms[1 - camArm] = [1.2, 1.4, 0.2];
    P.angry = true; P.mouth = 0.5 + Math.sin(t * 10) * 0.3; P.headPitch = 0.3;
    st.along = camArm; st.alongTilt = -0.3; st.hold[camArm] = B => brolly(B);
  } else if (p.kind === 'grump') {
    st.hold[camArm] = B => { B.push(0, 0, 0, 0, 0, Math.PI); brolly(B, 0.8); B.pop(); };
    P.arms[camArm] = [0.5 + Math.sin(a.ph) * 0.15, 0.5];
  }

  // reactions
  const bowled = t - a.bowled;
  if (bowled < 1.6) {
    const u = bowled / 1.6;
    if (u < 0.55) { const k = u / 0.55; lift += Math.sin(k * Math.PI) * 1.5; spin = k * Math.PI * 2 * (a.dir * face); }
    else tilt = Math.sin(((u - 0.55) / 0.45) * Math.PI) * 1.3;
    P.arms = [[2.6, 0.3, 0.8], [2.8, 0.2, 0.8]]; P.legs = [[0.6, 0.4, 0.3], [-0.4, 0.8, 0.3]]; P.mouth = 1; P.wide = true;
  } else if (since < 2.6 && !p.guard) {
    const fl = Math.sin(t * 28 + p.variant);
    P.mouth = since < 1.6 ? 0.7 + fl * 0.3 : 0.3; P.wide = true;
    const k = ease(sat(since / 0.12));
    if (since < 0.6) {
      lift += Math.sin(sat(since / 0.35) * Math.PI) * 0.28;
      switch (a.react) {
        case 0: P.arms = [[2.5, 1.9, 0.5], [2.5, 1.9, 0.5]]; P.crouch = 0.22 * k; P.lean = 0.5 * k; P.legs = [[0.7, 1.2], [0.5, 1.1]]; lift *= 0.3; break; // cower
        case 1: P.arms = [[2.9 + fl * 0.3, 0.3, 0.6], [2.9 - fl * 0.3, 0.3, 0.6]]; P.lean = -0.25 * k; P.headPitch = 0.4; break; // flail
        case 2: P.arms = [[1.6, 0.2, 1.2], [1.6, 0.2, 1.2]]; P.legs = [[0.9, 1.3], [-0.2, 0.3]]; lift *= 1.8; P.lean = -0.15; break; // leap
        default: P.arms = [[2.2, 2.2, 0.3], [0.4, 0.4, 0.9]]; tilt = -0.3 * Math.sin(sat(since / 0.6) * Math.PI); P.legs = [[0.8, 0.3], [-0.3, 0.5]]; // stagger
      }
    } else if (!c.ride && p.kind !== 'shopper') {
      const R = gait(a.ph, 0.85, true);
      P.legs = R.legs; P.lean = 0.32; P.crouch = -R.bob;
      if (a.react === 1 || p.kind === 'jogger' && a.react !== 2) { P.arms = [[-1.3, 0.05, 0.25], [-1.3, 0.05, 0.25]]; P.lean = 0.6; P.headPitch = 0.4; } // arms-back sprint
      else if (a.react === 2) P.arms = [[2.8 + fl * 0.35, 0.4, 0.4], [2.8 - fl * 0.35, 0.4, 0.4]];
      else if (a.react === 0) P.arms = [[2.4, 2.0, 0.45], [2.4, 2.0, 0.45]];
      else P.arms = R.arms;
      if (a.react === 3) P.headYaw = (camArm ? 1 : -1) * 1.1;
    }
  }

  B.push(X, y0 + lift, Z, 0, a.yaw, 0, L.h * 0.98);
  if (c.ride === 'skate') {
    B.push(0, -0.02, 0, 0, 0, since < 0.5 ? Math.sin(since * 6.28) * 0.5 : 0);
    B.add('box', pick([0xff5a3a, 0x22c5d8, 0xffc21a], p.variant, 3), 0, 0, 0, 0.95, 0.04, 0.26);
    for (const sx of [-0.3, 0.3]) for (const sz of [-0.1, 0.1]) B.add('cyl', 0xf4f4e0, sx, -0.06, sz, 0.09, 0.06, 0.09, Math.PI / 2);
    B.pop();
  }
  if (spin || tilt) { B.push(0, 0.9, 0, 0, 0, spin + tilt); B.push(0, -0.9 + (tilt > 0.5 ? -0.5 * tilt : 0), 0); body(B, L, P, st); B.pop(); B.pop(); }
  else body(B, L, P, st);
  if (p.kind === 'shopper') trolley(B, a, t);
  B.pop();
  if (p.kind === 'grump') dog(B, p, a, t, dt, X, Z);
}

function brolly(B, s = 1) {
  B.seg('cyl', 0x222222, 0, -0.1, 0, 0, 0.95 * s, 0, 0.03);
  B.seg('taper', 0x6a2a8a, 0, 0.85 * s, 0, 0, 0.25, 0, 0.13);
  B.add('tyre', 0x8a5a2a, 0.05, -0.12, 0, 0.1, 0.1, 0.3);
}

function trolley(B, a, t) {
  B.push(0.95, Math.abs(Math.sin(a.ph * 2)) * 0.01, 0, 0, Math.sin(t * 9) * 0.03, 0);
  const m = 0xc8d0d8;
  for (const y of [0.5, 0.95]) { for (const s of [-0.26, 0.26]) B.seg('cube', m, -0.4, y, s, 0.4, y, s * 0.85, 0.025); for (const x of [-0.4, 0.4]) B.seg('cube', m, x, y, -0.25, x, y, 0.25, 0.025); }
  for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) { const x = -0.4 + i * 0.133; B.seg('cube', m, x, 0.5, s * 0.25, x, 0.95, s * 0.25, 0.018); }
  for (const s of [-0.22, 0.22]) { B.seg('cube', m, -0.4, 0.95, s, -0.5, 0.1, s, 0.03); B.seg('cube', m, -0.5, 0.12, s, 0.35, 0.12, s, 0.03); for (const x of [-0.45, 0.33]) B.add('cyl', 0x222222, x, 0.06, s, 0.12, 0.04, 0.12, Math.PI / 2); }
  B.seg('cyl', 0xe0302a, -0.48, 1.02, -0.28, -0.48, 1.02, 0.28, 0.045);
  B.add('cube', m, 0, 0.5, 0, 0.8, 0.02, 0.48);
  const n = a.lost ? 2 : 6;
  const items = [[0xffffff, 'box'], [0x4a8a2a, 'ball'], [0xffa020, 'ball'], [0xe8c080, 'ball'], [0xd0202a, 'box'], [0x3a8ae0, 'box']];
  for (let i = 0; i < n; i++) B.add(items[i][1], items[i][0], -0.25 + (i % 3) * 0.25, 0.72 + (i > 2 ? 0.2 : 0) + (a.lost ? -0.1 : 0), (i % 2 - 0.5) * 0.2, 0.22, i === 3 ? 0.16 : 0.3, 0.2, 0, i, i === 3 ? 0.8 : 0);
  if (!a.lost) B.seg('limb', 0xe0b070, 0.1, 0.7, 0.1, 0.35, 1.35, 0.15, 0.09); // baguette
  B.pop();
}

function dog(B, p, a, t, dt, X, Z) {
  const guard = !!p.guard;
  const goal = guard ? X + p.guard * 1.0 : X - 1.3 + Math.sin(t * 0.7 + p.variant) * 0.4;
  if (a.dogX === undefined || !dt && Math.abs(a.dogX - goal) > 3) a.dogX = goal;
  const d = goal - a.dogX;
  a.dogX += d * Math.min(1, dt * 4);
  a.dogPh = (a.dogPh || 0) + dt * (6 + Math.abs(d) * 10);
  const f = guard ? p.guard : -1;
  const hop = guard ? Math.abs(Math.sin(t * 9)) * 0.35 : Math.abs(Math.sin(a.dogPh)) * 0.04;
  B.push(a.dogX, hop, Z + 0.55, 0, f < 0 ? Math.PI + 0.3 : -0.3, guard ? 0.35 : 0, 1.15);
  const c1 = 0x8a4a24, c2 = 0xd89a58;
  B.add('ball', c1, 0, 0.42, 0, 0.62, 0.3, 0.28);
  for (let i = 0; i < 4; i++) { const sx = i < 2 ? 0.2 : -0.2, sz = i % 2 ? 0.08 : -0.08, sw = Math.sin(a.dogPh + i * 1.7 + (i > 1 ? 1.5 : 0)) * 0.5; B.seg('limb', c2, sx + Math.sin(sw) * 0.3, 0.42 - 0.38, sz, sx, 0.4, sz, 0.08); }
  B.push(0.3, 0.58, 0, 0, 0, guard ? 0.4 : 0.1);
  B.add('ball', c1, 0.05, 0.05, 0, 0.26, 0.24, 0.23); B.add('ball', c2, 0.19, 0.0, 0, 0.2, 0.12, 0.13); B.add('bead', 0x111111, 0.29, 0.03, 0, 0.06);
  if (guard) B.add('bead', 0xc03040, 0.18, -0.08, 0, 0.14, 0.06 + Math.sin(t * 20) * 0.03, 0.09);
  for (const s of [-1, 1]) { B.add('cone', c1, 0.0, 0.2, s * 0.08, 0.09, 0.16, 0.06); B.add('bead', 0x111111, 0.15, 0.09, s * 0.07, 0.04); }
  B.pop();
  B.add('cyl', 0xe0202a, 0.24, 0.5, 0, 0.22, 0.05, 0.24, 0, 0, -0.6);
  B.seg('limb', c1, -0.28, 0.48, 0, -0.5, 0.68, Math.sin(t * 18) * 0.12, 0.07);
  B.pop();
  if (!guard) B.seg('cube', 0xe0202a, X - 0.25, 1.0, Z + 0.2, a.dogX + f * 0.28, 0.58 + hop, Z + 0.55, 0.02);
}

function wheel(B, x, y, r, ph, kind = 'ring', c = 0x1c1c1e) {
  B.add(kind, c, x, y, 0, r * 2, r * 2, kind === 'ring' ? r * 2.4 : r * 2);
  for (let i = 0; i < 3; i++) B.add('cube', 0xc8ccd0, x, y, 0, r * 1.9, 0.012, 0.012, 0, 0, -ph + i * 1.047);
  B.add('cyl', 0x888888, x, y, 0, 0.07, 0.1, 0.07, Math.PI / 2);
}

function bike(B, p, a, L, st, t, since, X, y0, Z, road) {
  const wob = since < 1.5 ? Math.sin(since * 22) * 0.18 * (1 - since / 1.5) : 0;
  const fc = road ? pick([0xff2a2a, 0x15151a, 0x00b0ff], p.variant, 2) : pick([0x2ab8a0, 0xf0f0e0, 0xffb020], p.variant, 2);
  B.push(X, y0, Z, wob, a.yaw, 0, 1.05);
  const r = 0.36, ph = a.ph * 1.6;
  wheel(B, 0.58, r, r, ph); wheel(B, -0.55, r, r, ph);
  const crank = [0, 0.34, 0], seat = [-0.2, 0.92, 0], head = [0.4, 0.92, 0];
  const tube = (u, v, w = 0.045) => B.seg('cyl', fc, u[0], u[1], 0, v[0], v[1], 0, w);
  tube(crank, seat); tube(seat, head); tube(crank, head); tube(crank, [-0.55, r], 0.035); tube(seat, [-0.55, r], 0.03); tube(head, [0.58, r], 0.04);
  B.add('box', 0x1a1a1a, -0.22, 1.0, 0, 0.26, 0.06, 0.13); tube(seat, [-0.22, 1.0], 0.03);
  tube(head, [0.44, 1.06], 0.035); B.seg('cyl', 0x1a1a1a, 0.46, 1.06, -0.24, 0.46, 1.06, 0.24, 0.035);
  if (road) for (const s of [-0.22, 0.22]) B.add('tyre', 0x1a1a1a, 0.52, 0.98, s, 0.16, 0.16, 0.15);
  else { B.add('box', 0xb88a50, 0.68, 1.0, 0, 0.3, 0.24, 0.36); if (!a.lost) { B.push(0.68, 1.15, 0); drawProp(B, 'flowers', L); B.pop(); } }
  const c = Math.cos(a.ph * 2.4), s = Math.sin(a.ph * 2.4);
  const P = { legs: [[1.0 + s * 0.4, 1.2 + c * 0.5], [1.0 - s * 0.4, 1.2 - c * 0.5]], arms: road ? [[1.75, 0.3, 0.05], [1.75, 0.3, 0.05]] : [[1.35, 0.25, 0.05], [1.35, 0.25, 0.05]], lean: road ? 1.0 : 0.5, crouch: -0.12, headPitch: road ? 0.85 : 0.4 };
  if (since < 1.5) { P.mouth = 1; P.wide = true; P.lean = 0.15; P.arms[0] = [2.8 + Math.sin(t * 25) * 0.3, 0.4, 0.5]; P.headPitch = 0.2; }
  if (road && t - a.whack < 1) { P.arms[0] = [3.6, 0.3, 0.3]; P.mouth = 0.8; }
  B.push(-0.2, road ? 0.02 : 0.04, 0); body(B, L, P, st); B.pop();
  B.pop();
}

function moto(B, p, a, L, st, t, since, X, y0, Z) {
  const wob = since < 1.5 ? Math.sin(since * 20) * 0.14 * (1 - since / 1.5) : 0;
  const buzz = Math.sin(t * 60) * 0.006;
  B.push(X, y0 + buzz, Z, wob, a.yaw, since < 0.6 ? Math.sin((since / 0.6) * Math.PI) * 0.25 : 0, 1.05);
  const red = 0xd8202a, r = 0.27;
  wheel(B, 0.62, r, r, a.ph * 2, 'tyre'); wheel(B, -0.58, r, r, a.ph * 2, 'tyre');
  B.add('ball', red, -0.3, 0.62, 0, 0.95, 0.36, 0.36);
  B.add('ball', red, 0.42, 0.72, 0, 0.2, 0.78, 0.44, 0, 0, -0.3);
  B.add('box', 0x2a2a2e, 0.12, 0.42, 0, 0.5, 0.06, 0.34);
  B.add('box', 0x8a8a90, 0.0, 0.38, 0, 0.4, 0.24, 0.26);
  B.add('box', 0x1e1e22, -0.22, 0.82, 0, 0.7, 0.12, 0.32);
  B.seg('cyl', 0x999999, 0.62, r, 0, 0.42, 1.12, 0, 0.06);
  B.add('ball', red, 0.62, 0.56, 0, 0.5, 0.1, 0.18);
  B.seg('cyl', 0x222222, 0.42, 1.14, -0.32, 0.42, 1.14, 0.32, 0.04);
  B.glow = 1.8; B.add('ball', 0xfff4d0, 0.56, 1.08, 0, 0.1, 0.16, 0.18); B.glow = 0;
  B.seg('cyl', 0xbbbbbb, -0.1, 0.3, -0.18, -0.75, 0.4, -0.18, 0.08);
  // panniers and front crate
  for (const s of [-1, 1]) { B.add('box', 0xe8b020, -0.66, 0.66, s * 0.26, 0.42, 0.34, 0.16); B.add('cube', red, -0.66, 0.68, s * 0.345, 0.26, 0.08, 0.01); }
  B.add('box', red, -0.72, 1.02, 0, 0.4, 0.3, 0.4); B.add('cube', 0xffffff, -0.72, 1.02, -0.205, 0.22, 0.08, 0.01);
  B.add('box', 0x333333, 0.68, 1.0, 0, 0.3, 0.2, 0.36);
  if (!a.lost) B.add('box', 0xf4f0e0, 0.68, 1.13, 0, 0.24, 0.1, 0.28);
  const P = { legs: [[1.25, 1.35, 0.22], [1.25, 1.35, 0.22]], arms: [[1.2, 0.3, 0.15], [1.2, 0.3, 0.15]], lean: 0.25, crouch: 0.04, headPitch: 0.15 };
  if (p.armed) {
    const w = sat(1 - (t - a.whack) / 0.4), wave = Math.sin(t * 11 + p.variant) * 0.25;
    const sw = 2.9 + wave - Math.sin(w * Math.PI) * 1.8;
    P.arms[0] = [sw, 0.25, 0.25];
    st.along = 0; st.alongTilt = -0.35; st.hold[0] = newspaper;
  }
  if (since < 1.6) { P.arms[0] = [2.6 + Math.sin(t * 26) * 0.4, 0.6, 0.5]; P.lean = -0.1; P.headPitch = 0.3; }
  B.push(-0.2, 0.0, 0); body(B, L, P, st); B.pop();
  B.pop();
}

function newspaper(B) {
  B.add('cyl', 0xf6f3e8, 0, 0.3, 0, 0.13, 0.85, 0.13);
  B.add('cyl', 0x333333, 0, 0.55, 0, 0.135, 0.06, 0.135); B.add('cyl', 0x777777, 0, 0.42, 0, 0.135, 0.03, 0.135); B.add('cyl', 0x777777, 0, 0.34, 0, 0.135, 0.03, 0.135);
  B.add('cyl', 0xe0202a, 0, 0.15, 0, 0.14, 0.05, 0.14);
}

// The summoned heavy: a cassowary at full charge.
export function drawCassowary(B, x, y, z, t, kick, s = 1.25) {
  const ph = t * 17, sw = Math.sin(ph), bob = Math.abs(Math.cos(ph)) * 0.12;
  B.push(x, y, z, 0, -0.25, 0, s);
  const blk = 0x17161c, blk2 = 0x24222c;
  for (let i = 0; i < 2; i++) {
    const sd = i ? 1 : -1; let a = (i ? sw : -sw) * 0.9, bend = 0.5 + Math.max(0, Math.cos(ph + i * Math.PI)) * 0.9;
    if (i === 1 && kick > 0) { a = 0.9 + kick * 0.9; bend = 0.9 - kick * 0.8; }
    B.push(0, 0.95 + bob, sd * 0.17, 0, 0, a);
    B.seg('limb', 0x8a8478, 0, -0.5, 0, 0, 0, 0, 0.17);
    B.push(0, -0.48, 0, 0, 0, -bend);
    B.seg('limb', 0x9a9484, 0, -0.5, 0, 0, 0, 0, 0.11);
    for (const o of [-0.5, 0, 0.5]) B.seg('cone', 0x6a6458, 0, -0.5, 0, 0.26 * Math.cos(o), -0.52, 0.26 * Math.sin(o), 0.07);
    B.pop(); B.pop();
  }
  B.push(0, 1.15 + bob, 0, 0, 0, -0.15 + kick * 0.35);
  B.add('ball', blk, -0.1, 0.05, 0, 1.25, 0.9, 0.8, 0, 0, 0.15);
  B.add('ball', blk2, -0.55, -0.12, 0, 0.8, 0.7, 0.66, 0, 0, 0.5);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, fx = -0.15 - (i % 3) * 0.22, cy = Math.cos(a), cz = Math.sin(a); B.add('ball', i % 2 ? blk : blk2, fx - 0.12, -0.1 + cy * 0.28 + Math.sin(t * 30 + i) * 0.015, cz * 0.29, 0.46, 0.24, 0.24, 0, cz * 0.15, 0.5 - cy * 0.25); }
  // neck and head
  const nod = Math.sin(ph * 2) * 0.05;
  B.push(0.3, 0.15, 0, 0, -0.15, 0, 1.18); B.push(-0.3, -0.15, 0);
  B.seg('limb', 0x2a6ae8, 0.35, 0.15, 0, 0.62 + nod, 0.72, 0, 0.24);
  B.seg('limb', 0xe8402a, 0.3, 0.2, 0, 0.5 + nod, 0.6, 0, 0.2);
  B.add('ball', 0x3a8aff, 0.68 + nod, 0.82, 0, 0.36, 0.28, 0.25);
  B.add('ball', 0xb89a70, 0.62 + nod, 1.05, 0, 0.34, 0.36, 0.09, 0, 0, 0.5); // casque
  B.seg('cone', 0x2a2a2a, 0.8 + nod, 0.82, 0, 1.12 + nod, 0.74 - kick * 0.02, 0, 0.12);
  B.seg('cone', 0x2a2a2a, 0.8 + nod, 0.76, 0, 1.06 + nod, 0.66 - 0.08 * Math.abs(Math.sin(t * 12)), 0, 0.08);
  for (const sd of [-1, 1]) {
    B.add('ball', 0xff2a3a, 0.68 + nod, 0.5, sd * 0.06, 0.1, 0.3, 0.07, 0, 0, 0.3 + Math.sin(t * 20) * 0.2);
    B.glow = 1.4; B.add('bead', 0xffb020, 0.76 + nod, 0.86, sd * 0.115, 0.08); B.glow = 0;
    B.add('bead', 0x000000, 0.775 + nod, 0.86, sd * 0.145, 0.04);
    B.add('cube', 0x101030, 0.76 + nod, 0.92, sd * 0.12, 0.13, 0.03, 0.03, 0, 0, -0.5);
  }
  B.pop(); B.pop(); B.pop(); B.pop();
}
