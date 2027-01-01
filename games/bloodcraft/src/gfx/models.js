// Rigged characters and creatures. Models face +Z, feet at y=0.
import { Kit, lathe, tube, blob, sphere, box, bevel, slab, cyl, cone, torus, octa, sheet, mix, shade } from './kit.js';

const PI = Math.PI;
const GOLD = 0xe0a848, STEEL = 0x8a8c9c, IRON = 0x3a3a48, SKIN = 0xd8a088, BONE = 0xd8ccb0, BLOOD = 0xff2040, LEATHER = 0x4a2c22;

// ------------------------------------------------------------ humanoid rig
function rig(k, o = {}) {
  const w = o.w ?? 1, hip = 1.0;
  k.defBone('root', -1, 0, 0, 0);
  k.defBone('hips', 'root', 0, hip, 0);
  k.defBone('chest', 'hips', 0, 1.15, 0);
  k.defBone('head', 'chest', 0, 1.72, 0);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    k.defBone('arm' + n, 'chest', s * 0.36 * w, 1.6, 0);
    k.defBone('fore' + n, 'arm' + n, s * 0.42 * w, 1.25, 0);
    k.defBone('hand' + n, 'fore' + n, s * 0.45 * w, 0.95, 0.02);
    k.defBone('leg' + n, 'hips', s * 0.15 * w, 0.98, 0);
    k.defBone('shin' + n, 'leg' + n, s * 0.17 * w, 0.52, 0);
  }
  k.defBone('cape', 'chest', 0, 1.62, -0.2);
  k.defBone('cape2', 'cape', 0, 1.0, -0.26);
  k.defBone('skirt', 'hips', 0, 1.0, 0);
}
const bx = (k, w, h, d, at, c, o = {}) => k.add(bevel(w, h, d, Math.min(w, h, d) * 0.18), c, { at, ...o });
const ball = (k, at, s, c, o = {}) => k.add(sphere(10, 8), c, { at, s, ...o });

function body(k, o) {
  const w = o.w ?? 1, skin = o.skin ?? SKIN;
  const top = o.top, top2 = o.top2 ?? shade(top, 1.5), low = o.low ?? 0x2a2028, boot = o.boot ?? 0x2a1c1a, trim = o.trim ?? GOLD;
  // pelvis & torso
  k.on('hips');
  k.add(lathe([[0.16, 0.86], [0.23 * w, 0.98], [0.21 * w, 1.12]], 10, { sz: 0.72 }), low, { c2: shade(low, 1.4) });
  k.add(cyl(0.235 * w, 0.24 * w, 0.1, 10), o.belt ?? LEATHER, { at: [0, 1.08, 0], s: [1, 1, 0.76] });
  bx(k, 0.13, 0.12, 0.06, [0, 1.08, 0.18 * w], trim);
  k.on('chest');
  const ch = o.chest ?? 1;
  k.add(lathe([[0.2 * w, 1.08], [0.21 * w, 1.22], [0.29 * w * ch, 1.42], [0.31 * w * ch, 1.56], [0.2 * w, 1.68], [0.08, 1.72]], 12, { sz: 0.68 }), shade(top, 0.6), { c2: top2 });
  k.add(cyl(0.075, 0.09, 0.16, 8), shade(skin, 0.8), { at: [0, 1.74, 0] });
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const ax = 0.36 * w * s, fx = 0.42 * w * s, hx = 0.45 * w * s, th = o.limb ?? 1;
    k.on('arm' + n);
    ball(k, [ax, 1.58, 0], 0.12 * th, top);
    k.add(tube([[ax, 1.6, 0, 0.105 * th], [fx, 1.25, 0, 0.085 * th]], 8), shade(o.sleeve ?? top, 1.2), { c2: shade(o.sleeve ?? top, 0.8), along: true });
    k.on('fore' + n);
    ball(k, [fx, 1.25, 0], 0.088 * th, o.sleeve ?? top);
    k.add(tube([[fx, 1.26, 0, 0.088 * th], [hx, 1.0, 0.02, o.cuff ?? 0.075 * th]], 8), o.fore ?? o.sleeve ?? top, { c2: shade(o.fore ?? o.sleeve ?? top, 1.35), along: true });
    if (o.bracer) k.add(tube([[fx + (hx - fx) * 0.3, 1.18, 0.005, 0.105 * th], [hx, 1.0, 0.02, 0.1 * th]], 8), shade(o.bracer, 0.7), { c2: o.bracer, along: true });
    k.on('hand' + n);
    ball(k, [hx, 0.93, 0.03], [0.085 * th, 0.1 * th, 0.095 * th], o.glove ?? skin);
    if (!o.robe || o.legs) {
      const lx = 0.16 * w * s;
      k.on('leg' + n);
      k.add(tube([[lx, 1.0, 0, 0.135 * th], [lx * 1.06, 0.52, 0, 0.1 * th]], 8), shade(low, 1.3), { c2: low, along: true });
      k.on('shin' + n);
      ball(k, [lx * 1.06, 0.52, 0.02], 0.105 * th, o.knee ?? low);
      k.add(tube([[lx * 1.06, 0.54, 0, 0.1 * th], [lx * 1.08, 0.12, 0, 0.085 * th]], 8), boot, { c2: shade(boot, 1.5) });
      k.add(tube([[lx * 1.06, 0.42, 0, 0.125 * th], [lx * 1.08, 0.1, 0, 0.105 * th]], 8), shade(boot, 1.5), { c2: boot, along: true });
      k.add(bevel(0.19 * th, 0.15, 0.36, 0.05), boot, { at: [lx * 1.08, 0.075, 0.07], c2: shade(boot, 1.6) });
    }
  }
  if (o.robe) {
    const hips = k.bi('hips'), sk = k.bi('skirt'), L = k.bi('legL'), Rr = k.bi('legR');
    const len = o.robeLen ?? 0.08;
    k.add(lathe([[0.44 * w, len], [0.36 * w, 0.45], [0.27 * w, 0.8], [0.225 * w, 1.08]], 14, { sz: 0.85, wob: (s, j) => (j === 0 ? (s % 2) * 0.08 : 0), jag: o.rag ? (s, j) => (j === 0 ? (s % 2) * o.rag : 0) : null }),
      shade(o.robe, 0.55), { c2: o.robe, two: !!o.rag, skin: (x, y) => { const t = Math.min(1, Math.max(0, (1.0 - y) / 0.8)); return Math.abs(x) < 0.05 ? [sk, hips, 0] : [sk, x > 0 ? L : Rr, t * 0.55]; } });
    k.on('skirt').add(lathe([[0.455 * w, len - 0.01], [0.435 * w, len + 0.1]], 14, { sz: 0.86 }), trim, { skin: (x, y) => [sk, x > 0 ? L : Rr, Math.abs(x) < 0.05 ? 0 : 0.55], glow: o.trimGlow || 0 });
    if (o.tabard) k.add(sheet(0.24, 0.3, 0.85, 2, 4), shade(o.tabard, 0.7), { at: [0, 1.06, 0.2], rot: [-0.2, 0, 0], c2: o.tabard, two: true });
  } else if (o.tabard) {
    k.on('skirt');
    for (const s of [1, -1]) k.add(sheet(0.26, 0.3, 0.62, 2, 3, 0, 0.08), shade(o.tabard, 0.6), { at: [0, 1.06, s * 0.19], rot: [s * -0.12, 0, 0], c2: o.tabard, two: true });
  }
  if (o.cape) {
    const a = k.bi('cape'), b = k.bi('cape2');
    k.add(sheet(0.6 * w, 1.0 * w, o.capeLen ?? 1.35, 8, 6, 0.16, o.rag ?? 0.06), shade(o.cape, 0.5), { at: [0, 1.64, -0.2], rot: [0.1, 0, 0], c2: o.cape, two: true,
      skin: (x, y, z, t) => [a, b, Math.min(1, Math.max(0, (t - 0.25) * 1.8))] });
  }
}
function head(k, o) {
  const skin = o.skin ?? SKIN;
  k.on('head');
  k.add(sphere(12, 10), shade(skin, 0.82), { at: [0, 1.9, 0.01], s: [0.155, 0.185, 0.17], c2: skin });
  k.add(sphere(8, 6), shade(skin, 0.85), { at: [0, 1.81, 0.06], s: [0.11, 0.09, 0.11] });
  k.add(cone(0.03, 0.07, 4), shade(skin, 0.95), { at: [0, 1.885, 0.165], rot: [PI / 2 + 0.3, 0, 0] });
  for (const s of [1, -1]) {
    k.add(sphere(6, 4), o.eye ?? 0x1a1010, { at: [s * 0.06, 1.925, 0.158], s: [0.026, 0.018, 0.02], glow: o.eye ? 3 : 0 });
    k.add(box(), o.hair ?? 0x2a1a14, { at: [s * 0.062, 1.962, 0.165], s: [0.065, 0.018, 0.02], rot: [0, 0, s * 0.25] });
  }
  if (o.hair && !o.hood) {
    k.add(sphere(12, 8), shade(o.hair, 0.7), { at: [0, 1.96, -0.025], s: [0.172, 0.16, 0.185], c2: shade(o.hair, 1.4) });
    if (o.long) k.add(tube([[0, 1.98, -0.1, 0.15], [0, 1.75, -0.17, 0.14], [0, 1.45, -0.2, 0.04]], 8, { smooth: 2 }), shade(o.hair, 1.3), { c2: shade(o.hair, 0.6), along: true });
    if (o.beard) { k.add(cone(0.1, 0.2, 7), shade(o.hair, 0.8), { at: [0, 1.79, 0.1], rot: [PI - 0.3, 0, 0], s: [1.1, 1, 0.7] }); k.add(box(), shade(o.hair, 0.8), { at: [0, 1.85, 0.172], s: [0.11, 0.025, 0.03] }); }
  }
  if (o.hood) {
    k.add(lathe([[0.2, 1.68], [0.215, 1.85], [0.2, 2.0], [0.12, 2.12], [0, 2.17]], 12, { arc: PI * 1.45, a0: PI * 0.275, sz: 1.12 }), shade(o.hood, 0.6), { at: [0, 0, -0.01], c2: shade(o.hood, 1.4), two: true });
    k.add(cone(0.12, 0.3, 6), o.hood, { at: [0, 2.05, -0.1], rot: [-1.9, 0, 0] });
    k.add(sphere(10, 6), shade(o.hood, 0.5), { at: [0, 2.04, 0.06], s: [0.17, 0.08, 0.16] });
  }
}
function pauldron(k, s, w, c, trim, size = 1, spikes = 0, glow = 0) {
  k.on(s > 0 ? 'armL' : 'armR');
  const x = s * 0.4 * w;
  k.push(x, 1.66, 0, 0, size, 0, -s * 0.35);
  k.add(lathe([[0.25, -0.08], [0.27, 0.0], [0.22, 0.12], [0.1, 0.2], [0, 0.21]], 10, { sz: 1.1 }), shade(c, 0.55), { c2: shade(c, 1.35) });
  k.add(torus(0.255, 0.035, PI * 2, 5, 14), trim, { at: [0, -0.05, 0], rot: [PI / 2, 0, 0], s: [1, 1.1, 1], glow });
  k.add(lathe([[0.29, -0.17], [0.25, -0.06]], 10, { sz: 1.1, arc: PI, a0: s > 0 ? 0 : PI }), shade(c, 0.5), { c2: c, two: true });
  for (let i = 0; i < spikes; i++) k.add(cone(0.05, 0.3 - i * 0.05, 5), trim, { at: [s * 0.05, 0.14, (i - (spikes - 1) / 2) * 0.13], rot: [(i - (spikes - 1) / 2) * 0.4, 0, -s * 0.5] });
  k.pop();
}

// weapons are built along +Y from the grip, then laid forward in the hand
function grip(k, side, w, fn, tilt = PI / 2) {
  const s = side === 'L' ? 1 : -1;
  k.on('hand' + side); k.push(s * 0.45 * w, 0.93, 0.04, 0, 1, tilt, 0); fn(); k.pop();
}
function axe(k, metal, glowC, g) {
  k.add(cyl(0.03, 0.035, 1.5, 6), LEATHER, { at: [0, 0.35, 0] });
  k.add(octa(), GOLD, { at: [0, -0.42, 0], s: 0.06 });
  for (const s of [1, -1]) {
    const big = s > 0 ? 1 : 0.7;
    k.add(slab([[0, 0.75], [0.18 * big, 0.72], [0.42 * big, 0.52], [0.5 * big, 0.85], [0.42 * big, 1.2], [0.18 * big, 1.02], [0, 1.0]], 0.04, 0.02), shade(metal, 0.6), { rot: [0, s > 0 ? PI / 2 : -PI / 2, 0], c2: shade(metal, 1.4) });
    k.add(slab([[0.42 * big, 0.52], [0.5 * big, 0.85], [0.42 * big, 1.2], [0.47 * big, 1.22], [0.56 * big, 0.85], [0.47 * big, 0.5]], 0.05), glowC, { rot: [0, s > 0 ? PI / 2 : -PI / 2, 0], glow: g });
  }
  k.add(cone(0.05, 0.3, 5), metal, { at: [0, 1.08, 0] });
}
function staff(k, wood, gem, g, kind) {
  k.add(tube([[0, -0.9, 0, 0.025], [0.02, 0, 0, 0.035], [-0.02, 0.8, 0, 0.04], [0, 1.15, 0, 0.05]], 6), shade(wood, 0.6), { c2: wood, along: true });
  k.add(cyl(0.055, 0.055, 0.08, 6), GOLD, { at: [0, 1.05, 0] });
  if (kind === 'sun') {
    k.add(torus(0.2, 0.035, PI * 2, 5, 16), GOLD, { at: [0, 1.38, 0] });
    for (let i = 0; i < 8; i++) { const a = i * PI / 4; k.add(cone(0.035, 0.16, 4), GOLD, { at: [Math.cos(a) * 0.22, 1.38 + Math.sin(a) * 0.22, 0], rot: [0, 0, a - PI / 2] }); }
    ball(k, [0, 1.38, 0], 0.11, gem, { glow: g + 1.5 });
  } else {
    for (let i = 0; i < 3; i++) { const a = i * 2.09; k.add(tube([[0, 1.1, 0, 0.035], [Math.cos(a) * 0.17, 1.3, Math.sin(a) * 0.17, 0.03], [Math.cos(a + 0.6) * 0.08, 1.62, Math.sin(a + 0.6) * 0.08, 0.005]], 5, { smooth: 3 }), wood); }
    k.add(octa(), gem, { at: [0, 1.36, 0], s: [0.1, 0.19, 0.1], glow: g + 1.5 });
  }
}
function dagger(k, metal, glowC, g) {
  k.add(cyl(0.025, 0.025, 0.2, 5), LEATHER, {});
  bx(k, 0.05, 0.04, 0.22, [0, 0.11, 0], GOLD);
  k.add(slab([[-0.05, 0.12], [0.06, 0.12], [0.09, 0.4], [0.0, 0.72], [-0.03, 0.4]], 0.025, 0.01), shade(metal, 0.7), { rot: [0, PI / 2, 0], c2: shade(metal, 1.5) });
  k.add(slab([[0.06, 0.14], [0.09, 0.4], [0.0, 0.72], [0.03, 0.72], [0.125, 0.4], [0.09, 0.14]], 0.03), glowC, { rot: [0, PI / 2, 0], glow: g });
}

const TIER = [0x9a8a80, 0x6aa86a, 0x5a8ad8, 0xb070f0];
export function heroModel(cls, look = 0) {
  const k = new Kit(true), tier = look & 3, helm = look & 4, inf = look & 8, champ = look & 16;
  const g = inf ? 2.2 : tier >= 2 ? 1.0 : 0.25, tc = tier >= 2 ? GOLD : tier ? 0xb0a090 : 0x7a6a60, gem = inf ? BLOOD : [0xc03040, 0x50e070, 0x50a0ff, 0xc060ff][tier];
  if (cls === 0) {
    const w = 1.22, plate = mix(0x5a5664, TIER[tier], tier * 0.12), red = 0x8a1428;
    rig(k, { w });
    body(k, { w, top: plate, top2: shade(plate, 1.6), low: 0x3a2a30, boot: 0x4a4654, knee: tc, bracer: plate, glove: IRON, limb: 1.3, chest: 1.12, trim: tc, tabard: red, cape: 0x6a0c1e, belt: 0x2a1a1a });
    k.on('chest');
    k.add(slab([[-0.2, 0], [0.2, 0], [0.26, 0.25], [0, 0.36], [-0.26, 0.25]], 0.06, 0.03), shade(plate, 0.9), { at: [0, 1.24, 0.2], rot: [0.12, 0, 0], c2: shade(plate, 1.7) });
    k.add(octa(), gem, { at: [0, 1.45, 0.27], s: [0.06, 0.09, 0.04], glow: g + 0.8 });
    k.add(cyl(0.2, 0.26, 0.14, 10), tc, { at: [0, 1.68, 0], s: [1.1, 1, 0.9] });
    for (const s of [1, -1]) { pauldron(k, s, w, plate, tc, 1.0 + tier * 0.07, tier >= 1 ? 2 : 0); k.on('hips'); bx(k, 0.1, 0.3, 0.3, [s * 0.3, 0.92, 0], plate, { rot: [0, 0, s * 0.25], c2: shade(plate, 1.5) }); }
    if (helm) {
      k.on('head');
      k.add(lathe([[0.17, 1.72], [0.2, 1.85], [0.2, 2.0], [0.13, 2.12], [0, 2.15]], 10, { sz: 1.1 }), shade(plate, 0.6), { c2: shade(plate, 1.6) });
      k.add(box(), 0x100808, { at: [0, 1.93, 0.2], s: [0.26, 0.05, 0.06] });
      k.add(box(), 0xff5030, { at: [0, 1.93, 0.215], s: [0.2, 0.022, 0.05], glow: 3 });
      bx(k, 0.05, 0.42, 0.4, [0, 1.96, 0.03], tc);
      for (const s of [1, -1]) k.add(tube([[s * 0.17, 2.0, 0, 0.06], [s * 0.34, 2.05, 0, 0.05], [s * 0.4, 2.25, 0.05, 0.03], [s * 0.36, 2.4, 0.1, 0.005]], 6, { smooth: 2 }), BONE, { c2: 0x6a5a50 });
    } else head(k, { hair: 0x4a2a1c, beard: true, skin: 0xc89078 });
    grip(k, 'R', w, () => { k.push(0, 0, 0, 0, 0.82); axe(k, 0x6a6c7c, gem, g); k.pop(); });
    // tower shield on the left forearm
    k.on('foreL'); k.push(0.56 * w, 1.12, 0.05, PI / 2 - 0.5, 1);
    const sh = [[-0.36, 0.5], [0, 0.62], [0.36, 0.5], [0.34, -0.1], [0, -0.68], [-0.34, -0.1]];
    k.add(slab(sh, 0.06, 0.03), tc, { c2: shade(tc, 1.3) });
    k.add(slab(sh.map(([x, y]) => [x * 0.8, y * 0.82]), 0.06, 0.02), shade(red, 0.7), { at: [0, 0, 0.04], c2: shade(red, 1.5) });
    k.add(lathe([[0, 0], [0.1, 0.08], [0.09, 0.17], [0, 0.32]], 8), gem, { at: [0, -0.12, 0.1], s: [1, 1, 0.4], glow: g + 0.5 });
    k.pop();
  } else if (cls === 1) {
    const w = 0.95, robe = mix(0x6a0c24, 0x3a1050, tier * 0.15);
    rig(k, { w });
    body(k, { w, top: robe, top2: 0xb01c3c, robe, sleeve: robe, cuff: 0.15, glove: 0x2a1420, trim: tc, tabard: 0x1e0c18, skin: 0xd8b0a8, cape: tier >= 2 ? 0x2a0c24 : null, belt: 0x1e0c18 });
    k.on('chest');
    k.add(lathe([[0.2, 1.6], [0.36, 1.95], [0.4, 2.15]], 10, { arc: PI * 1.1, a0: PI * 0.45, sz: 0.8 }), 0x1e0c18, { c2: 0xc02040, two: true });
    k.add(octa(), gem, { at: [0, 1.45, 0.2], s: [0.06, 0.1, 0.04], glow: 2 });
    for (const s of [1, -1]) {
      k.on(s > 0 ? 'armL' : 'armR');
      k.add(cone(0.16, 0.42 + tier * 0.05, 6), shade(robe, 0.8), { at: [s * 0.36, 1.6, 0], rot: [0, 0, -s * 1.0], c2: tc, s: [1, 1, 1.2] });
      ball(k, [s * 0.36, 1.62, 0], [0.17, 0.12, 0.18], 0x2a0c1c, { c2: robe });
    }
    head(k, { hair: 0xe8e0e8, long: true, skin: 0xe0b8b0, eye: 0xff3050 });
    k.on('head');
    if (helm) { k.add(cyl(0.175, 0.175, 0.05, 10), tc, { at: [0, 2.02, 0] }); for (let i = -2; i <= 2; i++) k.add(cone(0.03, 0.26 - Math.abs(i) * 0.05, 4), i ? tc : gem, { at: [Math.sin(i * 0.5) * 0.17, 2.03, Math.cos(i * 0.5) * 0.17], glow: i ? 0 : 2 }); }
    grip(k, 'R', w, () => staff(k, 0x3a1c24, 0xff2040, g), 0.25);
    k.on('handL'); k.add(octa(), BLOOD, { at: [0.45 * w, 0.95, 0.25], s: 0.08, glow: 3 });
  } else if (cls === 2) {
    const w = 1.0, lea = mix(0x2e2438, 0x4a2a6a, tier * 0.2);
    rig(k, { w });
    body(k, { w, top: lea, top2: shade(lea, 2.0), low: 0x231c2a, boot: 0x1c1620, bracer: 0x5a4a6a, glove: 0x1c1620, trim: tc, cape: 0x4a2a6a, capeLen: 1.0, rag: 0.18, knee: 0x5a4a6a });
    k.on('chest');
    bx(k, 0.07, 0.75, 0.05, [0, 1.4, 0.19], 0x6a4a3a, { rot: [0, 0, 0.7] }); bx(k, 0.07, 0.75, 0.05, [0, 1.4, 0.19], 0x6a4a3a, { rot: [0, 0, -0.7] });
    k.add(torus(0.17, 0.08, PI * 2, 6, 12), 0xa01838, { at: [0, 1.7, 0.02], rot: [PI / 2, 0, 0] });
    k.on('cape').add(sheet(0.16, 0.2, 0.9, 1, 4, 0, 0.1), 0x600c24, { at: [0.12, 1.7, -0.3], c2: 0xc02040, two: true, skin: (x, y, z, t) => [k.bi('cape'), k.bi('cape2'), t] });
    pauldron(k, 1, w, 0x4a4058, tc, 0.8, 2); pauldron(k, -1, w, lea, 0x5a4a6a, 0.65, 0);
    head(k, { hood: helm ? 0x3a2a50 : 0x2e2438, eye: 0xd090ff, skin: 0xb08878 });
    k.on('head'); k.add(sphere(10, 6), 0x1c1620, { at: [0, 1.83, 0.06], s: [0.15, 0.1, 0.15] });
    grip(k, 'R', w, () => dagger(k, STEEL, inf ? BLOOD : 0xc080ff, g + 0.4)); grip(k, 'L', w, () => dagger(k, STEEL, inf ? BLOOD : 0xc080ff, g + 0.4));
  } else {
    const w = 1.0, robe = 0xd8c8b0;
    rig(k, { w });
    body(k, { w, top: robe, top2: 0xfff4e0, robe: 0xc8b098, sleeve: robe, cuff: 0.14, trim: GOLD, tabard: 0xa01830, glove: 0xc89078, belt: 0xa01830, cape: tier >= 1 ? 0xa01830 : null, capeLen: 1.2 });
    k.on('chest');
    k.add(lathe([[0.42, 1.42], [0.36, 1.58], [0.16, 1.72]], 12, { sz: 0.8 }), 0x8a1428, { c2: 0xd03048, two: true });
    k.add(torus(0.41, 0.025, PI * 2, 4, 16), GOLD, { at: [0, 1.43, 0], rot: [PI / 2, 0, 0], s: [1, 0.8, 1] });
    k.add(octa(), 0xffc040, { at: [0, 1.5, 0.3], s: [0.06, 0.08, 0.04], glow: 2.5 });
    if (tier >= 2) for (const s of [1, -1]) pauldron(k, s, w, GOLD, 0xfff0c0, 0.75, 0);
    head(k, { hair: 0x8a4a20, long: !helm, hood: null, skin: 0xd8a088 });
    k.on('head');
    if (helm) { k.add(lathe([[0.17, 1.98], [0.19, 2.15], [0.1, 2.35], [0, 2.45]], 8, { sz: 0.8 }), 0xd8c8b0, { c2: 0xffffff }); k.add(cyl(0.185, 0.18, 0.06, 8), GOLD, { at: [0, 2.02, 0], s: [1, 1, 0.82] }); k.add(octa(), BLOOD, { at: [0, 2.17, 0.15], s: [0.04, 0.07, 0.03], glow: 2 }); }
    k.add(torus(0.27, 0.018, PI * 2, 4, 24), 0xffc860, { at: [0, 2.0, -0.2], glow: 2.2 });
    grip(k, 'R', w, () => staff(k, 0x8a6a40, 0xffb040, g, 'sun'), 0.25);
  }
  if (champ) { k.on('head'); k.add(torus(0.2, 0.02, PI * 2, 4, 20), 0xffa030, { at: [0, 2.55, 0], rot: [PI / 2, 0, 0], glow: 3 }); }
  return k;
}

export function npcModel(look) {
  const k = new Kit(true);
  const H = (o, h, extra) => { rig(k, o); body(k, o); if (h) head(k, { skin: o.skin, ...h }); extra?.(o.w ?? 1); };
  switch (look) {
    case 'provost': H({ top: 0x5a1020, top2: 0xa02038, robe: 0x6a1428, cape: 0x2a1830, trim: GOLD, cuff: 0.13, tabard: 0xd8b060 }, { hair: 0xd8d8e0, long: true },
      () => { k.on('head'); k.add(cyl(0.18, 0.175, 0.06, 10), GOLD, { at: [0, 2.03, 0] }); for (let i = 0; i < 5; i++) k.add(cone(0.03, 0.16, 4), GOLD, { at: [Math.sin(i * 1.256) * 0.17, 2.05, Math.cos(i * 1.256) * 0.17] });
        k.on('chest').add(torus(0.24, 0.1, PI * 2, 6, 12), 0xe8e0d8, { at: [0, 1.66, 0], rot: [PI / 2, 0, 0] }); grip(k, 'R', 1, () => staff(k, 0x4a3020, 0xff3050, 1), 0.2); }); break;
    case 'smith': H({ w: 1.3, limb: 1.35, top: 0x6a4a3a, sleeve: 0xb07858, glove: 0x2a1a14, low: 0x3a2a24, tabard: 0x5a3a28, skin: 0xb07858, bracer: 0x2a1a14 }, { hair: 0xc04a20, long: true },
      (w) => grip(k, 'R', w, () => { k.add(cyl(0.03, 0.03, 0.8, 5), LEATHER, { at: [0, 0.3, 0] }); bx(k, 0.22, 0.24, 0.42, [0, 0.7, 0], IRON, { c2: STEEL }); })); break;
    case 'ranger': H({ top: 0x4a3a24, top2: 0x7a6038, low: 0x2e2a20, cape: 0x6a2a1a, bracer: LEATHER, glove: LEATHER, capeLen: 1.1 }, { hood: 0x6a2a1a, hair: 0x3a2a1a },
      () => grip(k, 'L', 1, () => k.add(tube([[0, -0.8, -0.1, 0.015], [0, -0.4, 0.12, 0.03], [0, 0, 0.15, 0.035], [0, 0.4, 0.12, 0.03], [0, 0.8, -0.1, 0.015]], 5, { smooth: 2 }), 0x6a4028), 0.3)); break;
    case 'sister': H({ top: 0x1e4a48, top2: 0x3a8a80, robe: 0x24504c, trim: 0x9ad8c0, cuff: 0.14, tabard: 0xc8d8c8 }, { hood: 0x2a6a60, eye: 0x60ffc0 },
      () => grip(k, 'R', 1, () => staff(k, 0x4a4a40, 0x50ffc0, 1), 0.2)); break;
    case 'marshal': H({ w: 1.2, limb: 1.25, top: 0x4a4a6a, top2: 0x8a8ab0, low: 0x2a2a3a, boot: 0x3a3a50, bracer: STEEL, glove: IRON, cape: 0x3a2a7a, tabard: 0x3a2a7a }, { hair: 0x8a8a90, beard: true },
      (w) => { for (const s of [1, -1]) pauldron(k, s, w, 0x6a6a8a, GOLD, 1.05, 1); grip(k, 'R', w, () => axe(k, STEEL, 0xa080ff, 1)); }); break;
    case 'crier': H({ w: 0.9, top: 0x8a5a20, top2: 0xd09a40, low: 0x4a2a3a, tabard: 0x8a1428 }, { hair: 0x4a2a14 },
      () => { k.on('head'); k.add(cyl(0.3, 0.3, 0.03, 10), 0x6a1428, { at: [0, 2.05, 0] }); k.add(cone(0.16, 0.3, 8), 0x8a1428, { at: [0, 2.05, 0] }); k.add(cone(0.04, 0.5, 4), 0xf0e0c0, { at: [0.12, 2.1, 0], rot: [-0.9, 0, -0.5] });
        grip(k, 'R', 0.9, () => k.add(cyl(0.05, 0.05, 0.4, 6), 0xe8d8b0, { rot: [0, 0, PI / 2] })); }); break;
    case 'hermit': H({ top: 0x3a4a3a, robe: 0x3a4a3a, rag: 0.12, trim: 0x60c090, cuff: 0.14 }, { hood: 0x34443a, hair: 0xdddddd, eye: 0x60ffa0 },
      () => { k.on('head').add(cone(0.1, 0.4, 6), 0xdddddd, { at: [0, 1.82, 0.13], rot: [PI - 0.2, 0, 0] }); grip(k, 'R', 1, () => staff(k, 0x5a4a30, 0x50ffa0, 1), 0.2); }); break;
    case 'checker': H({ w: 1.3, limb: 1.3, top: 0x8a7040, top2: 0xe0c080, robe: 0x4a4060, robeLen: 0.3, trim: 0x60d0ff, trimGlow: 1.5, glove: GOLD, sleeve: 0x6a5a50, bracer: GOLD }, null, (w) => {
      k.on('head'); k.add(octa(), 0x60c0ff, { at: [0, 2.0, 0], s: [0.2, 0.3, 0.2], glow: 2.5 });
      k.add(torus(0.36, 0.025, PI * 2, 4, 24), GOLD, { at: [0, 2.0, 0], rot: [0.4, 0, 0] }); k.add(torus(0.3, 0.02, PI * 2, 4, 6), 0x60d0ff, { at: [0, 2.0, 0], rot: [0, 1.2, 0], glow: 2 });
      for (const s of [1, -1]) pauldron(k, s, w, 0x8a7040, 0x60d0ff, 1, 0, 1.5);
      k.on('chest').add(torus(0.12, 0.03, PI * 2, 4, 6), 0x60d0ff, { at: [0, 1.45, 0.27], glow: 2.5 });
    }); break;
  }
  return k;
}

// ------------------------------------------------------------ creatures
function quad(k, o) {
  // four-legged rig sharing humanoid bone names so one animator fits loosely
  const L = o.len, H = o.h, W = o.w;
  k.defBone('root', -1, 0, 0, 0); k.defBone('hips', 'root', 0, H, 0); k.defBone('chest', 'hips', 0, H, L * 0.3); k.defBone('head', 'chest', 0, H + 0.15, L * 0.55); k.defBone('jaw', 'head', 0, H + 0.05, L * 0.62);
  k.defBone('tail', 'hips', 0, H + 0.1, -L * 0.5);
  for (const [n, x, z] of [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]]) { k.defBone(n, 'hips', x * W, H - 0.05, z * L * 0.36); k.defBone(n + '2', n, x * W, H * 0.5, z * L * 0.36); }
}
function legs4(k, o, c, c2, hoof) {
  for (const [n, x, z] of [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]]) {
    const X = x * o.w, Z = z * o.len * 0.36, t = o.th * (z < 0 ? 1.25 : 1);
    k.on(n).add(tube([[X, o.h + 0.1, Z, t * 1.3], [X, o.h * 0.5, Z + (z < 0 ? -0.08 : 0), t * 0.75]], 6), c2, { c2: c, along: true });
    k.on(n + '2').add(tube([[X, o.h * 0.52, Z + (z < 0 ? -0.08 : 0), t * 0.75], [X, 0.05, Z + 0.03, t * 0.55]], 6), c, { c2: shade(c, 0.6), along: true });
    k.add(hoof ? cyl(t * 0.6, t * 0.8, 0.14, 6) : sphere(6, 4), hoof || shade(c, 0.6), hoof ? { at: [X, 0.07, Z + 0.04] } : { at: [X, 0.06, Z + 0.08], s: [t * 0.8, t * 0.55, t * 1.1] });
  }
}
function wolf() {
  const k = new Kit(true), o = { len: 1.7, h: 0.85, w: 0.2, th: 0.11 }, c = 0x3a2c30, c2 = 0x76605e;
  quad(k, o);
  const hp = k.bi('hips'), ch = k.bi('chest');
  k.add(tube([[0, 0.85, -0.85, 0.12], [0, 0.88, -0.6, 0.27], [0, 0.86, -0.1, 0.25], [0, 0.95, 0.45, 0.38], [0, 1.05, 0.85, 0.24]], 9, { smooth: 2, sy: 0.85 }), c, { c2, skin: (x, y, z) => [hp, ch, Math.min(1, Math.max(0, z + 0.3))] });
  for (let i = 0; i < 7; i++) k.on(i < 3 ? 'chest' : 'hips').add(cone(0.09, 0.4 - i * 0.03, 4), i % 2 ? 0x8a1428 : 0x2a1c20, { at: [(i % 2 - 0.5) * 0.12, 1.22 - Math.max(0, i - 1) * 0.035 - (i > 3 ? 0.05 : 0), 0.6 - i * 0.2], rot: [-0.8, 0, (i % 2 - 0.5) * 0.6], c2: 0xd03040 });
  k.on('chest').add(blob(1, 0.3, 4), 0x4a1a22, { at: [0, 1.02, 0.6], s: [0.42, 0.45, 0.4], c2: 0xa02a34 });
  k.on('head');
  k.add(tube([[0, 1.05, 0.8, 0.24], [0, 1.12, 1.1, 0.22], [0, 1.06, 1.4, 0.12], [0, 1.03, 1.62, 0.06]], 8), c, { c2: shade(c2, 1.2) });
  ball(k, [0, 1.06, 1.63], 0.055, 0x100808);
  for (const s of [1, -1]) {
    k.add(cone(0.09, 0.32, 4), c, { at: [s * 0.14, 1.25, 0.98], rot: [-0.4, 0, -s * 0.35], c2: 0xa02a34 });
    k.add(sphere(6, 4), 0xffb030, { at: [s * 0.13, 1.17, 1.27], s: [0.045, 0.03, 0.05], glow: 4 });
    k.add(cone(0.025, 0.13, 4), 0xffffff, { at: [s * 0.07, 0.99, 1.5], rot: [PI, 0, 0] });
  }
  k.on('jaw').add(tube([[0, 0.95, 1.05, 0.13], [0, 0.9, 1.5, 0.05]], 6), 0x5a1420, { c2: c });
  k.on('tail').add(tube([[0, 0.95, -0.8, 0.1], [0, 0.9, -1.2, 0.17], [0, 0.65, -1.6, 0.03]], 6, { smooth: 2 }), c, { c2: 0xa02a34, along: true });
  legs4(k, o, c, c2);
  return k;
}
function stag() {
  const k = new Kit(true), o = { len: 2.0, h: 1.45, w: 0.3, th: 0.13 }, c = 0x2a2024, c2 = 0x6a5058;
  quad(k, o);
  const hp = k.bi('hips'), ch = k.bi('chest');
  k.add(tube([[0, 1.5, -1.0, 0.15], [0, 1.5, -0.7, 0.38], [0, 1.45, 0, 0.36], [0, 1.6, 0.6, 0.48], [0, 1.95, 1.0, 0.28], [0, 2.2, 1.15, 0.2]], 9, { smooth: 2, sy: 0.85 }), c, { c2, skin: (x, y, z) => [hp, ch, Math.min(1, Math.max(0, z + 0.3))] });
  k.on('chest');
  for (let i = 0; i < 5; i++) for (const s of [1, -1]) k.add(torus(0.43 - i * 0.01, 0.035, PI * 0.55, 4, 8), BONE, { at: [0, 1.55, 0.75 - i * 0.2], rot: [0, 0, s > 0 ? -PI * 0.4 : PI * 0.85], s: [0.95, 1.1, 1] });
  ball(k, [0, 1.5, 0.75], 0.25, BLOOD, { glow: 2.5 });
  k.add(blob(1, 0.35, 2), 0x5a0c1c, { at: [0, 1.95, 0.75], s: [0.5, 0.5, 0.55], c2: 0xc02038 });
  k.on('head');
  k.add(tube([[0, 2.2, 1.05, 0.2], [0, 2.3, 1.3, 0.2], [0, 2.1, 1.75, 0.1], [0, 2.05, 1.85, 0.05]], 7), shade(BONE, 0.6), { c2: BONE });
  for (const s of [1, -1]) {
    ball(k, [s * 0.15, 2.33, 1.42], 0.05, 0xff3020, { glow: 5 });
    const a = [[s * 0.12, 2.4, 1.2, 0.07], [s * 0.6, 2.75, 1.05, 0.06], [s * 1.1, 3.0, 1.2, 0.05], [s * 1.4, 3.5, 1.5, 0.01]];
    k.add(tube(a, 5), 0x3a2a24, { c2: 0xc8a888, along: true });
    for (let i = 1; i < 4; i++) { const p = a[i - 1], q = a[i], m = [(p[0] + q[0]) / 2 + s * 0.1, (p[1] + q[1]) / 2 + 0.05, (p[2] + q[2]) / 2];
      k.add(tube([[...m, 0.045], [m[0] + s * 0.1, m[1] + 0.4, m[2] + 0.25, 0.03], [m[0] + s * 0.05, m[1] + 0.7, m[2] + 0.3, 0.005]], 4), 0x4a3a30, { c2: 0xff4050, along: true, glow: 0.5 }); }
  }
  k.on('tail').add(cone(0.12, 0.4, 5), c2, { at: [0, 1.6, -1], rot: [-2, 0, 0] });
  legs4(k, o, c, c2, 0x151012);
  return k;
}
function leech(big) {
  const k = new Kit(true), n = 6;
  k.defBone('root', -1, 0, 0, 0);
  const pts = [];
  // The body rears up and hooks forward so the mouth faces its prey.
  const spine = [[0.2, -1.3], [0.27, -0.9], [0.3, -0.5], [0.42, -0.12], [0.78, 0.12], [1.12, 0.3], [1.2, 0.68]];
  for (let i = 0; i <= n; i++) { const t = i / n; pts.push([0, spine[i][0], spine[i][1], 0.08 + Math.sin(Math.min(1, t * 1.1 + 0.08) * PI * 0.85) * 0.3]); }
  for (let i = 0; i <= n; i++) k.defBone('s' + i, i ? 's' + (i - 1) : 'root', ...pts[i].slice(0, 3));
  const c = big ? 0x2a3a24 : 0x3a1a2a, c2 = big ? 0x7a8a48 : 0x9a4a68;
  k.add(tube(pts, 10, { smooth: 3 }), c, { c2, fn: (cc, x, y, z) => { if (Math.sin((z + y) * 22) > 0.5) cc.multiplyScalar(0.6); }, skin: (x, y, z, t) => { const f = t * n, i = Math.min(n - 1, Math.floor(f)); return [i + 1, i + 2, f - i]; } });
  const e = pts[n];
  k.on('s' + n); k.push(e[0], e[1], e[2], 0, 1, Math.atan2(e[2] - pts[n - 1][2], e[1] - pts[n - 1][1]));
  k.add(torus(0.24, 0.09, PI * 2, 6, 14), 0xc04060, { rot: [PI / 2, 0, 0], at: [0, 0.05, 0] });
  k.add(cyl(0.2, 0.2, 0.05, 10), big ? 0x80ff60 : 0xff2040, { at: [0, 0.06, 0], glow: 1.5 });
  for (let i = 0; i < 9; i++) { const a = i * 0.698; k.add(cone(0.035, 0.16, 4), 0xfff0e0, { at: [Math.cos(a) * 0.19, 0.1, Math.sin(a) * 0.19], rot: [-Math.sin(a) * 0.9, 0, Math.cos(a) * 0.9] }); }
  k.pop();
  for (let i = 1; i < n; i++) { k.on('s' + i); for (const s of [1, -1]) ball(k, [s * pts[i][3] * 0.8, pts[i][1] + 0.12, pts[i][2]], big ? 0.04 : 0.06, big ? 0xa0ff50 : 0x50ffc0, { glow: big ? 1.2 : 2.5 }); }
  if (big) {
    for (let i = 1; i < 5; i++) { k.on('s' + i); k.add(cone(0.1, 0.5, 5), BONE, { at: [0, pts[i][1] + pts[i][3] * 0.8, pts[i][2] - 0.1], rot: [-0.6, 0, 0] }); }
    k.on('s5'); for (const s of [1, -1]) for (let j = 0; j < 3; j++) ball(k, [s * (0.12 + j * 0.08), pts[5][1] + 0.3 - j * 0.1, pts[5][2] + 0.12 - j * 0.06], 0.045, 0xffe040, { glow: 2 });
    k.on('s2'); for (let j = 0; j < 6; j++) k.add(box(), 0x60ffb0, { at: [Math.cos(j) * 0.5, 0.9 + (j % 3) * 0.2, Math.sin(j * 2) * 0.4], s: [0.04, 0.16, 0.1], glow: 2, rot: [j, j, 0] });
  }
  return k;
}
function husk() {
  const k = new Kit(true), c = 0x4a3a34, w = 1.15; rig(k, { w });
  body(k, { w, top: c, top2: 0x7a6458, low: 0x3a2e2a, boot: c, skin: 0x6a5a50, glove: c, limb: 1.15, robe: 0x3a3030, robeLen: 0.5, rag: 0.2, legs: true, trim: 0x3a3030 });
  k.on('head'); k.add(blob(1, 0.2, 3), c, { at: [0, 1.9, 0.05], s: [0.19, 0.23, 0.2], c2: 0x8a7464 });
  for (const s of [1, -1]) { ball(k, [s * 0.07, 1.93, 0.23], 0.035, 0xffa040, { glow: 5 });
    k.add(tube([[s * 0.1, 2.05, 0, 0.04], [s * 0.3, 2.35, -0.05, 0.03], [s * 0.35, 2.6, 0, 0.005]], 4), c);
    k.on(s > 0 ? 'handL' : 'handR'); for (let i = -1; i <= 1; i++) k.add(cone(0.035, 0.4, 4), 0x2a201c, { at: [s * 0.52 + i * 0.05, 0.9, 0.05], rot: [PI - 0.3, 0, 0] });
    k.on('head'); }
  k.on('chest'); k.add(blob(1, 0.3, 5), 0x6a1420, { at: [0, 1.6, -0.15], s: [0.5, 0.35, 0.35], c2: 0xc03038 });
  for (let i = 0; i < 4; i++) k.add(cone(0.06, 0.5, 4), 0x2a201c, { at: [(i - 1.5) * 0.2, 1.75, -0.25], rot: [-0.7, 0, (i - 1.5) * -0.4] });
  // cut strings still hang from their shoulders
  for (const s of [1, -1]) k.add(tube([[s * 0.3, 1.75, -0.2, 0.015], [s * 0.36, 1.4, -0.42, 0.015], [s * 0.33, 0.9, -0.45, 0.01]], 3), 0xffc080, { glow: 1.2 });
  return k;
}
function caster(c, c2, glowC, mask) {
  const k = new Kit(true); rig(k);
  body(k, { top: c, top2: c2, robe: c, rag: 0.15, robeLen: 0.15, trim: shade(glowC, 0.5), trimGlow: 0.3, cuff: 0.16, glove: 0x1a1a1a, sleeve: c });
  head(k, { hood: c, skin: 0x15101a, eye: glowC });
  k.on('head');
  if (mask) { k.add(slab([[-0.12, 0.1], [0, 0.2], [0.12, 0.1], [0.08, -0.12], [0, -0.2], [-0.08, -0.12]], 0.04), BONE, { at: [0, 1.9, 0.17] }); for (const s of [1, -1]) ball(k, [s * 0.05, 1.93, 0.2], 0.025, glowC, { glow: 5 });
    k.add(torus(0.34, 0.02, PI * 2, 4, 6), glowC, { at: [0, 1.95, -0.2], glow: 2.5 }); }
  else for (const s of [1, -1]) k.add(tube([[s * 0.12, 2.05, 0, 0.05], [s * 0.3, 2.2, 0, 0.04], [s * 0.32, 2.45, 0.1, 0.005]], 5, { smooth: 2 }), BONE);
  for (const s of [1, -1]) { k.on(s > 0 ? 'armL' : 'armR').add(cone(0.15, 0.4, 5), c, { at: [s * 0.33, 1.6, 0], rot: [0, 0, -s * 0.9], c2 }); }
  grip(k, 'R', 1, () => staff(k, 0x2a2a2a, glowC, 1), 0.25);
  return k;
}
function revenant(ghost) {
  const k = new Kit(true), c = ghost ? 0x8a1030 : 0x3a3a50, g = ghost ? 0xff4060 : 0x70c0ff; rig(k, { w: 1.05 });
  body(k, { w: 1.05, top: c, top2: ghost ? 0xff5070 : 0x7a7a9a, low: 0x22222e, boot: c, bracer: c, glove: IRON, skin: BONE, cape: ghost ? 0xc02040 : 0x2a2440, rag: 0.3, capeLen: 1.2, robe: ghost ? c : 0x2a2440, robeLen: ghost ? 0.3 : 0.6, legs: !ghost, trim: c, limb: 1.1 });
  k.on('head'); k.add(lathe([[0.16, 1.72], [0.19, 1.9], [0.17, 2.05], [0, 2.25]], 8), shade(c, 0.7), { c2: shade(c, 1.8) });
  k.add(box(), g, { at: [0, 1.93, 0.18], s: [0.22, 0.04, 0.05], glow: 4 });
  k.add(cone(0.05, 0.5, 4), g, { at: [0, 2.15, -0.05], rot: [-0.8, 0, 0], glow: 1 });
  for (const s of [1, -1]) pauldron(k, s, 1.05, c, shade(c, 1.8), 0.95, 2);
  k.on('chest').add(octa(), g, { at: [0, 1.45, 0.21], s: [0.07, 0.12, 0.05], glow: 3 });
  grip(k, 'R', 1.05, () => { k.add(cyl(0.03, 0.03, 0.3, 5), IRON); bx(k, 0.06, 0.06, 0.4, [0, 0.16, 0], IRON);
    k.add(slab([[-0.07, 0.18], [0.07, 0.18], [0.06, 1.2], [0, 1.45], [-0.06, 1.2]], 0.03), shade(STEEL, 0.6), { rot: [0, PI / 2, 0], c2: g, glow: 0.5 }); });
  if (ghost) k.X = k.X.map((v, i) => (i % 2 ? v : Math.max(v, 0.5)));
  return k;
}
function golem(spin) {
  const k = new Kit(true), w = 1.6, c = spin ? 0x2a2440 : 0x34303c, c2 = spin ? 0x7a68a8 : 0x7a7088, g = spin ? 0xc060ff : 0xff3050;
  rig(k, { w });
  const rockB = (at, s, seed, o = {}) => k.add(blob(1, 0.25, seed, 1.3, true), c, { at, s, c2, jit: 0.2, ...o });
  k.on('hips'); rockB([0, 1.0, 0], [0.36, 0.24, 0.28], 1);
  k.on('chest'); rockB([0, 1.5, 0], [0.62, 0.48, 0.42], 2); rockB([0, 1.2, 0], [0.36, 0.25, 0.3], 3);
  k.add(octa(), g, { at: [0, 1.5, 0.4], s: [0.16, 0.22, 0.1], glow: 3.5 });
  for (let i = 0; i < 4; i++) k.add(lathe([[0.12, 0], [0.1, 0.4], [0, 0.6]], 5, { flat: true }), shade(g, 0.4), { at: [(i - 1.5) * 0.25, 1.75, -0.25], rot: [-0.6, 0, (i - 1.5) * -0.35], c2: g, glow: 1.2 });
  k.on('head'); rockB([0, 1.98, 0.15], [0.2, 0.18, 0.2], 4); k.add(box(), g, { at: [0, 2.0, 0.34], s: [0.22, 0.05, 0.05], glow: 5 });
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    k.on('arm' + n); rockB([s * 0.72, 1.72, 0], [0.36, 0.32, 0.34], 5); rockB([s * 0.74, 1.4, 0], [0.18, 0.24, 0.18], 6);
    k.on('fore' + n); rockB([s * 0.76, 1.08, 0.03], [0.24, 0.3, 0.24], 7);
    k.on('hand' + n); rockB([s * 0.78, 0.72, 0.06], [0.3, 0.28, 0.3], 8); k.add(octa(), g, { at: [s * 0.78, 0.75, 0.33], s: 0.09, glow: 3 });
    k.on('leg' + n); rockB([s * 0.28, 0.75, 0], [0.2, 0.28, 0.2], 9);
    k.on('shin' + n); rockB([s * 0.3, 0.3, 0.03], [0.24, 0.34, 0.27], 10);
  }
  if (spin) { k.on('chest'); for (let i = 0; i < 2; i++) k.add(torus(1.0 + i * 0.2, 0.035, PI * 1.5, 4, 28), g, { at: [0, 1.5, 0], rot: [PI / 2 + (i - 0.5) * 0.7, 0, i * 2], glow: 2.5 });
    k.on('head'); for (const s of [1, -1]) k.add(cone(0.08, 0.6, 5), g, { at: [s * 0.15, 2.05, 0.1], rot: [0, 0, -s * 0.6], glow: 1.5 }); }
  return k;
}
function boss() {
  const k = new Kit(true), w = 1.35, arm = 0x2a2230, arm2 = 0x6a5878, red = 0x9a0c28;
  rig(k, { w });
  body(k, { w, top: arm, top2: arm2, limb: 1.3, chest: 1.15, robe: 0x5a0a1e, robeLen: 0.12, trim: GOLD, bracer: arm2, glove: arm, cape: 0x8a0c24, capeLen: 1.6, rag: 0.25, tabard: 0x1a1020, skin: BONE });
  k.on('chest');
  for (let i = 0; i < 4; i++) k.add(torus(0.3 - i * 0.02, 0.03, PI, 4, 10), BONE, { at: [0, 1.58 - i * 0.1, 0.08], rot: [PI / 2, 0, 0], s: [1.25, 0.85, 1] });
  k.add(lathe([[0, 0], [0.1, 0.08], [0.11, 0.16], [0, 0.3]], 8), BLOOD, { at: [0, 1.32, 0.33], glow: 4 });
  k.add(lathe([[0.25, 1.62], [0.42, 1.95], [0.5, 2.25]], 12, { arc: PI * 1.1, a0: PI * 0.45, sz: 0.7, jag: (s, j) => (j === 2 ? (s % 2) * 0.18 : 0) }), 0x14080f, { c2: 0x7a1028, two: true });
  // breastplate over the ribs' flanks and a belt of skulls
  for (const s of [1, -1]) k.add(slab([[0, 0], [0.16, 0.08], [0.2, 0.36], [0.02, 0.3]], 0.05, 0.02), arm, { at: [s * 0.2, 1.22, 0.22], rot: [0, s > 0 ? 0.5 : PI - 0.5, 0], c2: arm2 });
  k.on('hips'); k.add(cyl(0.27 * w, 0.28 * w, 0.12, 12), arm, { at: [0, 1.1, 0], s: [1, 1, 0.85], c2: arm2 });
  k.add(torus(0.275 * w, 0.02, PI * 2, 4, 16), GOLD, { at: [0, 1.16, 0], rot: [PI / 2, 0, 0], s: [1, 0.85, 1] });
  ball(k, [0, 1.1, 0.32], [0.09, 0.1, 0.06], BONE);
  for (const s of [1, -1]) k.add(slab([[-0.14, 0], [0.14, 0], [0.1, -0.45], [0, -0.55], [-0.1, -0.45]], 0.04, 0.02), arm, { at: [s * 0.36, 1.08, 0.12], rot: [0, s * 0.9, s * 0.2], c2: arm2 });
  k.on('chest');
  // halo of broken brackets
  k.add(torus(0.75, 0.03, PI * 1.6, 4, 40), 0xff3050, { at: [0, 2.05, -0.5], rot: [0, 0, -PI * 0.3], glow: 3 });
  for (let i = 0; i < 9; i++) { const a = -PI * 0.3 + (i / 8) * PI * 1.6; k.add(octa(), i % 2 ? GOLD : 0xff3050, { at: [Math.cos(a) * 0.75, 2.05 + Math.sin(a) * 0.75, -0.5], s: [0.05, 0.16, 0.04], rot: [0, 0, a - PI / 2], glow: 2 }); }
  for (const s of [1, -1]) {
    pauldron(k, s, w, 0x4a3c58, GOLD, 1.3, 3);
    k.on(s > 0 ? 'handL' : 'handR'); for (let i = -1; i <= 1; i++) k.add(cone(0.03, 0.3, 4), BONE, { at: [s * 0.61 + i * 0.05, 0.86, 0.06], rot: [PI, 0, 0] });
  }
  k.on('head');
  const sk = 0xa89880;
  k.add(sphere(14, 10), shade(sk, 0.6), { at: [0, 1.95, 0.0], s: [0.16, 0.18, 0.18], c2: sk });
  k.add(lathe([[0.06, 1.72], [0.1, 1.78], [0.13, 1.88], [0.14, 1.95]], 8, { sz: 1.1 }), shade(sk, 0.5), { at: [0, 0, 0.06], c2: sk });
  k.add(box(), 0x100404, { at: [0, 1.8, 0.165], s: [0.13, 0.05, 0.04] });
  for (let i = -2; i <= 2; i++) k.add(cone(0.013, 0.05, 4), 0xe8dcc0, { at: [i * 0.026, 1.83, 0.185 - Math.abs(i) * 0.008], rot: [PI, 0, 0] });
  k.add(cone(0.025, 0.05, 3), 0x100404, { at: [0, 1.86, 0.2] });
  for (const s of [1, -1]) { bx(k, 0.11, 0.035, 0.06, [s * 0.07, 1.995, 0.17], shade(sk, 0.8), { rot: [0, s * 0.3, s * 0.35] });
    bx(k, 0.06, 0.12, 0.16, [s * 0.16, 1.9, 0.06], arm, { rot: [0, s * 0.2, 0], c2: arm2 }); }
  for (const s of [1, -1]) { ball(k, [s * 0.065, 1.945, 0.165], [0.05, 0.04, 0.035], 0x100000); ball(k, [s * 0.065, 1.945, 0.195], 0.022, 0xff4020, { glow: 6 });
    k.add(tube([[s * 0.14, 2.02, 0, 0.06], [s * 0.4, 2.1, -0.05, 0.055], [s * 0.55, 2.35, 0, 0.035], [s * 0.5, 2.65, 0.1, 0.005]], 6, { smooth: 3 }), 0x1a1020, { c2: 0xc0a0a0, along: true }); }
  k.add(cyl(0.19, 0.18, 0.09, 10), GOLD, { at: [0, 2.07, 0.01] });
  for (let i = 0; i < 7; i++) { const a = (i / 7) * PI * 2; k.add(cone(0.04, i === 0 ? 0.42 : 0.24, 4), GOLD, { at: [Math.sin(a) * 0.17, 2.1, Math.cos(a) * 0.17] }); }
  k.add(octa(), BLOOD, { at: [0, 2.1, 0.2], s: 0.05, glow: 4 });
  grip(k, 'R', w, () => {
    k.add(cyl(0.035, 0.035, 0.5, 6), IRON, { at: [0, 0.05, 0] }); k.add(octa(), BLOOD, { at: [0, -0.25, 0], s: 0.07, glow: 3 });
    k.push(0, 0, 0, 0.9);
    k.add(slab([[-0.36, 0.45], [0, 0.3], [0.36, 0.45], [0.28, 0.3], [0, 0.2], [-0.28, 0.3]], 0.08, 0.02), GOLD, { rot: [0, PI / 2, 0] });
    k.add(slab([[-0.13, 0.35], [0.13, 0.35], [0.17, 0.8], [0.12, 1.5], [0, 1.85], [-0.12, 1.5], [-0.17, 0.8]], 0.05, 0.02), 0x8a8498, { rot: [0, PI / 2, 0], c2: 0xc8c0d8 });
    k.add(slab([[-0.09, 0.38], [0.09, 0.38], [0.12, 0.8], [0.08, 1.45], [0, 1.7], [-0.08, 1.45], [-0.12, 0.8]], 0.1), 0x1e1826, { rot: [0, PI / 2, 0], c2: 0x4a3c5a });
    k.add(slab([[-0.025, 0.45], [0.025, 0.45], [0.035, 1.0], [0, 1.55], [-0.035, 1.0]], 0.12), BLOOD, { rot: [0, PI / 2, 0], glow: 3 });
    k.pop();
  });
  return k;
}
function dummy() {
  const k = new Kit(true); rig(k);
  k.on('root'); k.add(cyl(0.07, 0.09, 1.9, 6), 0x5a3a28, { at: [0, 0.95, 0] }); bx(k, 0.9, 0.1, 0.15, [0, 0.05, 0], 0x4a2e22); bx(k, 0.15, 0.1, 0.9, [0, 0.05, 0], 0x4a2e22);
  k.on('chest'); k.add(cyl(0.05, 0.05, 1.5, 5), 0x5a3a28, { at: [0, 1.5, 0], rot: [0, 0, PI / 2] });
  k.add(lathe([[0.2, 0.95], [0.3, 1.2], [0.3, 1.5], [0.15, 1.68]], 9), 0x8a6a40, { c2: 0xd0b078, jit: 0.2 });
  k.add(cyl(0.16, 0.16, 0.03, 12), 0xc01828, { at: [0, 1.35, 0.3], rot: [PI / 2, 0, 0] }); k.add(cyl(0.08, 0.08, 0.04, 10), 0xf0e0c0, { at: [0, 1.35, 0.31], rot: [PI / 2, 0, 0] });
  k.on('head'); ball(k, [0, 1.88, 0], 0.2, 0xc8a870, { jit: 0.2 }); k.add(cone(0.24, 0.3, 8), IRON, { at: [0, 1.98, 0] });
  return k;
}

// kind -> [builder, scale, rigType, height]
export const MOB_MODELS = {
  wolf: [wolf, 1.15, 'quad', 1.7], husk: [husk, 1.3, 'brute', 3.0], stag: [stag, 1.55, 'quad', 5],
  leech: [() => leech(false), 1.15, 'worm', 1.6], maw: [() => leech(true), 3.4, 'worm', 4.6],
  acolyte: [() => caster(0x1e3a34, 0x3a7a64, 0x50ffb0, false), 1.1, 'caster', 2.6], seer: [() => caster(0x2e2050, 0x6a4ab0, 0xd080ff, true), 1.15, 'caster', 2.7],
  revenant: [() => revenant(false), 1.15, 'biped', 2.7], shard: [() => revenant(true), 1.2, 'biped', 2.8],
  golem: [() => golem(false), 1.75, 'brute', 4], twins: [() => golem(true), 2.3, 'brute', 5.6],
  boss: [boss, 3.3, 'boss', 8.6], dummy: [dummy, 1.1, 'dummy', 2.5],
};
