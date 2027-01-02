// Views for act vega: set builders, model factories, screens and activity dressing.
import { PILLARS, STALLS } from './sets.js';
import { model, instance } from '../../gfx/kit.js';
import { cave, baked } from '../../app/kit.js';
const PI = Math.PI;

async function temple(B, def) {
  const R = B.rand, night = def.variant === 'night', rock = 0xd8c8b8, stone = 0xd8ccb8, L = night ? 0.55 : 1;
  B.box('flag', 0, -0.4, -6, 24, 0.4, 52, 0xc8b8a8, { shell: true });
  const door = p => p[0] > 8 && Math.abs(p[2] - 1) < 2.4 && p[1] < 4.8, mouth = p => p[2] < -17 && Math.abs(p[0]) < 3.3 && p[1] < 6.5;
  cave(B, 'rock', rock, { w: 10.6, h: 7, top: 15, z0: -18.5, z1: 18.5, rough: 1.3, skip: p => door(p) || mouth(p) });
  cave(B, 'rock', rock, { w: 3.5, h: 7.5, top: 10.5, z0: -31, z1: -17.5, rough: 0.6, seed: 4, ends: [true, false] });
  for (let i = 0; i < 16; i++) B.box('pale', 0, 0, -22.25 - i * 0.5 - (i === 15 ? 0.5 : 0), 7.6, (i + 1) * 0.25, i === 15 ? 1.5 : 0.5, stone);
  B.box('glow', 0, 4, -30.4, 3, 3.5, 0.05, night ? [0.04, 0.06, 0.16] : [0.5, 0.42, 0.3], { shadow: false });
  B.model('vega/gateframe', 0, 4, -30.2, { s: 0.72 });
  B.light(0, 7, -27, night ? 0x6080ff : 0xffd8a0, 14, 14);
  B.model('vega/gateframe', 0, 0, -18.2, { s: 1.5 });
  // colonnade
  for (const [x, z] of PILLARS) { B.model('vega/pillar', x, 0, z, { yaw: x < 0 ? PI / 2 : -PI / 2 }); B.blob(x, z, 1.8); }
  for (const s of [-1, 1]) {
    B.box('pale', s * 6.5, 8.6, -2, 2.4, 1.2, 27, stone); B.box('old', s * 6.5, 9.8, -2, 2.8, 0.4, 27.4, stone);
    for (let z = -14; z <= 10; z += 3) B.box('old', s * 5.25, 8.9, z, 0.2, 0.6, 1.2, stone);
  }
  for (let z = -14; z <= 10; z += 6) B.light((z / 6) % 2 ? 3 : -3, 4, z, 0xffa860, 20 * L, 15, true);
  B.light(0, 6, 6, 0xffc080, 34 * L, 20, true); B.light(-4, 9, 7, 0x90a0c0, 14 * L, 16);
  for (const s of [-1, 1]) for (let z = -11; z <= 13; z += 6) {
    if (s > 0 && z === 1) continue;
    B.model('vega/idolsmall', s * 9, 0, z, { yaw: -s * PI / 2 });
    B.model('vega/stalag', s * 10, 0, z + 2.2, { yaw: R() * 6, s: R.range(0.8, 1.3) });
  }
  for (let i = 0; i < 14; i++) B.model('vega/stalac', R.range(-4, 4), 14.3, -16 + i * 2.4, { yaw: R() * 6, s: R.range(0.7, 1.3) });
  // dais and apse behind the statue
  B.box('pale', 0, 0, 16.8, 22, 0.5, 3.6, stone); B.box('pale', 0, 0.5, 17.4, 22, 0.5, 2.4, stone);
  for (let i = -3; i <= 3; i++) if (Math.abs(i) > 1) B.model('vega/pillar', i * 2.6, 1, 17.6 - Math.abs(i) * 0.3, { s: 0.8, yaw: PI });
  B.cyl('steel', 0, 7.5, 17.6, 4.2, 0.3, 0x6a5030, { rx: PI / 2, mid: true });
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; B.box('steel', Math.cos(a) * 4.8, 7.5 + Math.sin(a) * 4.8, 17.5, 1.6, 0.25, 0.2, 0x8a6a3a, { rz: a, mid: true }); }
  for (const s of [-1, 1]) for (const z of [9, -16]) { B.model('vega/brazier', s * 4.6, 0, z); B.light(s * 4.6, 2.4, z, 0xff8030, 10, 10, true); }
  // the secret door
  B.box('glow', 10.9, 0, 1, 0.05, 5, 5, [0.3, 0.22, 0.12], { shadow: false });
  B.model('vega/gateframe', 10.1, 0, 1, { yaw: -PI / 2 });
  B.box('pale', 0, 0, -4, 3.4, 0.02, 27, 0xe0d0c0, { shadow: false });
  if (night) for (const k of ['bed1', 'bed2', 'bed3', 'bed4']) { const m = def.marks[k]; B.model('vega/cushion', m[0], 0, m[2], { yaw: m[3] }); }
  B.scatter(24, [-9.8, -17, 9.8, 14.5], (x, y, z) => { if (Math.abs(x) < 7.8 || (x > 0 && Math.abs(z - 1) < 4)) return false; B.model(R() < 0.6 ? 'vega/urn' : 'vega/rubble', x, 0, z, { yaw: R() * 6, s: R.range(0.7, 1.2) }); });
  B.scatter(30, [-9, -17, 9, 14], (x, y, z) => B.decal(R.pick(['dust', 'crack', 'stain', 'scorch', 'grime']), x, z, R.range(1.5, 4), { y: 0.025 }));
  if (!night) B.shaft([0, 14, 8], [0, 0, 10.5], 1.5, 0xffc890, 0.08, 4);
  return { props: { gate: async () => { const root = instance(await model('vega/gate')); return { root, update: (dt, p) => { root.position.y = (p.st.open || 0) * 4.3; } }; } } };
}

const LABEL = { shirt: ['THE UNDERSHIRT', '#b02828'], book: ['COLORING PAGES', '#2850b0'], lunch: ['THE LUNCH PAIL', '#208040'], cereal: ['BREAKFAST FLAKES', '#c87010'], flamer: ['THE FLAMETHROWER', '#d04010'], doll: ['THE ACTION FIGURE', '#7040a0'] };
async function shop(B) {
  const R = B.rand;
  B.box('flag', 0, -0.4, 0, 18, 0.4, 20, 0xd8c8b8, { shell: true });
  cave(B, 'rock', 0xe8d8c8, { w: 7.6, h: 3.6, top: 6.5, z0: -8.6, z1: 8.6, rough: 0.6, seed: 7 });
  for (const [k, [x, z]] of Object.entries(STALLS)) {
    const yaw = x ? (x < 0 ? PI / 2 : -PI / 2) : PI, px = x ? x + Math.sign(x) * 0.8 : x, pz = x ? z : z + 0.6;
    B.model('vega/g_' + k, px, 0, pz, { yaw }); B.blob(px, pz, 1.6, 1.6, 0.4);
    const [t, c] = LABEL[k], fx = Math.sin(yaw), fz = Math.cos(yaw);
    B.sign(['SPACEBALLS', t], px - fx * 0.04, 3.45, pz - fz * 0.04, 3, 0.75, { yaw, bg: c, fg: '#fff', border: '#ffd040', glow: 0.8 });
    B.light(px + fx * 2.2, 3.4, pz + fz * 2.2, 0xffe0b8, 9, 9);
  }
  B.sign(['OFFICIAL MERCHANDISE', 'ALL SALES FINAL'], 0, 3.4, -8, 5, 1.1, { bg: '#111', fg: '#ffc93c' });
  // collector plates and pennants
  for (let i = 0; i < 10; i++) { const x = (i < 5 ? -1 : 1) * (2.6 + (i % 5) * 0.9), y = 1.8 + (i % 2) * 0.9; B.cyl('gloss', x, y, 8, 0.36, 0.05, 0xf0ece0, { rx: PI / 2, mid: true }); B.cyl('gloss', x, y, 7.97, 0.24, 0.02, [0xc03030, 0x3050b0, 0xd0a020][i % 3], { rx: PI / 2, mid: true }); }
  for (const z of [-5, -1, 3]) {
    B.box('plain', 0, 4.3, z, 14, 0.02, 0.02, 0x302820);
    for (let i = 0; i < 14; i++) B.box('cloth', -6.5 + i, 4.15, z, 0.3, 0.3, 0.02, [0xd03030, 0xe0b020, 0x3060c0, 0x30a060][i % 4], { rz: 0.78, mid: true });
  }
  for (const [x, z, a] of [[5.6, -7.4, 0], [4.5, 7.2, PI], [-5.2, 7.2, PI]]) B.model('vega/stock', x, 0, z, { yaw: a });
  for (const [x, z] of [[-7, 6.5], [7, 6.5], [-7, -7.5], [7, -7.5]]) B.model('vega/stalag', x, 0, z, { s: 0.7, yaw: R() * 6 });
  B.light(0, 4.5, -3, 0xffd0a0, 14, 14);
  B.scatter(10, [-6, -7, 6, 7], (x, y, z) => B.decal(R.pick(['scuff', 'papers', 'stain', 'dust']), x, z, 1.2, { a: 0.5 }));
}

async function bedroom(B) {
  B.room(12, 4.2, 10.4, { floor: 'cloth', wall: 'plaster', ceil: 'plaster', ft: 0x707890, wt: 0xb0b4bc, ct: 0xa0a4ac });
  for (let i = -5; i <= 5; i++) { B.box('gloss', i * 1.1, 0, 5.17, 1.06, 4.2, 0.06, 0x8c9098); if (Math.abs(i) > 2) B.box('gloss', i * 1.1, 0, -5.17, 1.06, 4.2, 0.06, 0x8c9098); }
  for (const s of [-1, 1]) { B.box('steel', s * 5.97, 0, 0, 0.06, 0.15, 10.4, 0x9aa0a8); B.box('glow', s * 5.5, 4.15, 0, 0.1, 0.04, 9, [0.3, 0.32, 0.4], { shadow: false }); }
  B.model('vega/bed', 0, 0, 3.4, { yaw: PI }); B.blob(0, 3.4, 2.2);
  for (const s of [-1, 1]) { B.model('vega/nightstand', s * 2.8, 0, 4.5, { yaw: PI }); B.light(s * 2.8, 1.7, 4, 0xffd8b0, 7, 9); }
  B.light(0, 3.6, 0, 0xe0e8ff, 10, 12);
  B.box('gloss', 0, 0, -5.17, 5.5, 4.2, 0.06, 0x7c8088);
  B.monitor('main', 0, 2, -5.05, 3.6, 2.1); B.box('steel', 0, 0.88, -5.1, 3.75, 2.24, 0.06, 0x50545c);
  const win = B.canvas(5, 2.4, (c, w, h) => {
    const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a1030'); g.addColorStop(1, '#404a70'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { const x = (i * 97) % w, r = 14 + (i * 31) % 36, y = h - 60 + (i % 5) * 16; c.fillStyle = `rgb(${90 + i % 5 * 12},${100 + i % 5 * 12},${130 + i % 5 * 12})`; c.beginPath(); c.arc(x, y, r, PI, 0); c.fill(); c.fillRect(x - r, y, r * 2, r); c.fillRect(x - 1.5, y - r - 14, 3, 14); c.fillStyle = '#ffe0a0'; c.fillRect(x - r / 2, y - r / 3, r, 2.5); }
  }, { glow: 0.8 });
  win.position.set(5.97, 2, 0); win.rotation.y = -PI / 2;
  for (let i = 0; i < 12; i++) B.box('steel', 5.92, 0.85 + i * 0.2, 0, 0.06, 0.02, 5, 0x808890);
  for (const y of [0.75, 3.2]) B.box('steel', 5.93, y, 0, 0.1, 0.08, 5.2, 0x9aa0a8);
  B.light(4.5, 2.5, 0, 0x7090ff, 8, 10);
  B.box('gloss', -5.96, 0, -2, 0.08, 2.6, 1.6, 0x60666e); B.box('glow', -5.9, 1.2, -1, 0.03, 0.15, 0.1, [0.1, 0.6, 0.2]);
  B.sign(['PRESIDENT FOR LIFE', '(PROBABLY)'], -5.96, 2.2, 1.5, 2.4, 1.4, { yaw: PI / 2, bg: '#203060', fg: '#ffd040', border: '#ffd040', lit: true });
  B.cyl('cloth', 0, 0, -0.5, 2.2, 0.02, 0xa0a8c0, { shadow: false });
  B.model('vega/stock', -5, 0, 4.2, { s: 0.7, yaw: 0.4 });
  B.decal('papers', 1.5, 1, 1.2); B.decal('papers', -2, 0.5, 1); B.decal('stain', 3, -2, 1.5, { a: 0.4 });
}

export const sets = { temple, shop, bedroom };
export const models = { bigdryer: baked('vega/dryer'), campfire: baked('vega/campfire'), log: baked('vega/log') };
export const screens = {};
export const plays = {};
