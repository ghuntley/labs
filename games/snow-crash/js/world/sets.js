// Every place the story visits on foot. A set dresses either a walkable layout
// or a compact stage centred on the origin.
import * as THREE from '../gfx/three.js';
import * as sc from '../gfx/scenery.js';
import { sign, STRIP, META } from '../gfx/signs.js';
import { PAINTS } from './stage.js';
import { lit } from '../gfx/mats.js';
import { searchlights, raftMass } from './routes.js';
import { free } from '../../core/levels.js';

const { tree, pine, palm, bush, tuft, rock, shop, pole, billboard, tower, house, warehouse, streetlight, gate, metaTower, blackSun, room, lampPanel, shelf, crateS, containerS, tableS, counter, bottles, NEON } = sc;
const PI = Math.PI;

// ---------------------------------------------------------------- dressing for layout blocks
function block(S, b, style = {}) {
  const k = S.k, R = S.rand, { x, z, w, d, h } = b, along = d > w, ry = along ? PI / 2 : 0, L = Math.max(w, d), W = Math.min(w, d);
  switch (b.kind) {
    case 'car': S.prop(style.car || ['sedan', 'suv', 'coupe', 'van', 'pickup'][Math.floor(b.r * 5)], x, 0, z, (along ? 0 : PI / 2) + (b.r > 0.5 ? PI : 0), style.paint ?? PAINTS[Math.floor(b.r * 97) % PAINTS.length]); break;
    case 'wreck': S.prop('sedan_lo', x, 0, z, along ? 0.1 : PI / 2, 0x4a3020, 1, { rz: 0.08 }); break;
    case 'hedge': k.box('matte', 0x1f3318, x, 0, z, w, h * 0.85, d); for (let i = 0; i < L; i += 1.1) bush(k, R, along ? x : x - w / 2 + i + 0.5, along ? z - d / 2 + i + 0.5 : z, 1.1, 0.3); break;
    case 'shed': k.box('siding', 0xb0a090, x, 0, z, w, h - 0.6, d); k.gable('roof', 0x666666, x, h - 0.6, z, w, 1, d, 'siding', 0xb0a090); break;
    case 'table': if (style.low) { k.box('planks', 0xc0a080, x, h - 0.12, z, w, 0.12, d, { skip: '' }); for (const s of [-1, 1]) k.box('block', 0xaaaaaa, x + s * w * 0.35, 0, z, 0.3, h - 0.12, d * 0.8); } else tableS(k, x, z, w, d, h); break;
    case 'futon': k.box('fabric', 0x8a8478, x, 0, z, w, h, d); k.box('fabric', 0x6a3030, x, h, z + 0.3, w * 0.95, 0.08, d * 0.6); k.box('fabric', 0xcccccc, x, h, z - d * 0.38, 0.6, 0.12, 0.35); break;
    case 'crate': crateS(k, x, 0, z, Math.min(w, h)); if (b.r > 0.6) crateS(k, x + 0.1, Math.min(w, h), z, 0.6, 0.4); break;
    case 'amp': S.prop('amp', x, 0, z, -PI / 2); break;
    case 'cart': k.box('steel', 0x888888, x, 0.3, z, w, 0.1, d, { skip: '' }); crateS(k, x, 0.4, z, Math.min(w, d) * 0.8); for (const s of [-1, 1]) k.box('steel', 0x666666, x + s * w * 0.4, 0, z, 0.06, 1, d * 0.9); break;
    case 'kiosk': { const c = NEON[Math.floor(b.r * 7)]; k.cyl('gloss', 0x15151c, x, 0, z, w / 2, 1.1, { n: 16 }); k.cyl(4, c, x, 1.1, z, w / 2 + 0.05, 0.08, { n: 16 }); k.cyl('gloss', 0x15151c, x, 0, z, 0.3, h); k.ball(3, c, x, h, z, 0.6); sign(k, META[Math.floor(b.r * 12)], x, 2, z + 0.4, 3, 0, { gain: 2.5, anim: true, back: 2 }); k.light(x, 3, z, c, 10, 1); break; }
    case 'pillar': if (style.meta) { k.box('gloss', 0x15151c, x, 0, z, w, h, d); k.box(4, NEON[Math.floor(b.r * 7)], x, 0, z, w + 0.06, h, 0.15); k.box(4, NEON[Math.floor(b.r * 7)], x, 0, z, 0.15, h, d + 0.06); } else { k.box('concrete', 0x8a8680, x, 0, z, w, h, d); k.box('concrete', 0x7a7670, x, h - 2, z, w * 3, 2, d * 1.2, { skip: '' }); } break;
    case 'rtable': { const c = quadCol(x, z); S.prop('rtable', x, 0.05, z, 0, c, 1.3); k.cyl(2, c, x, 0, z, 0.5, 0.02, { n: 16 }); break; }
    case 'bar': break;
    case 'dumpster': S.prop('dumpster', x, 0, z, ry, 0x2a4a3a); break;
    case 'planter': k.box('concrete', 0xaaaaaa, x, 0, z, w, h * 0.7, d); for (let i = 0; i < L - 0.5; i += 1) bush(k, R, along ? x : x - w / 2 + 0.6 + i, along ? z - d / 2 + 0.6 + i : z, 0.8, h * 0.6); break;
    case 'firebarrel': S.prop('barrel', x, 0, z, 0, 0x4a2a20); S.fire(x, 0.9, z, 1.1); break;
    case 'barrier': S.prop('barrier', x, 0, z, along ? 0 : PI / 2); break;
    case 'sofa': S.prop('sofa', x, 0, z, ry + (b.r > 0.5 ? PI : 0), 0x6a5a4a); break;
    case 'shelf': shelf(k, R, x, z, ry, L, h); break;
    case 'wallseg': k.box('stucco', 0xd8d0c0, x, 0, z, w, h, d); break;
    case 'palm': palm(k, R, x, z, 0.9); break;
    case 'hay': k.cyl('carpet', 0xd8b060, x, 0, z, w / 2, h * 0.5, { n: 12 }); k.cyl('carpet', 0xc8a050, x, h * 0.5, z, w / 2, h * 0.6, { r2: 0.1, n: 12 }); break;
    case 'barrels': for (let i = 0; i < 4; i++) S.prop('barrel', x + (i % 2 - 0.5) * w * 0.5, 0, z + ((i >> 1) - 0.5) * d * 0.5, i, [0x7a3020, 0x30507a, 0x8a7a20, 0x406040][(i + Math.floor(b.r * 4)) % 4]); break;
    case 'rubble': for (let i = 0; i < 5; i++) rock(k, R, x + R.range(-w, w) * 0.3, 0.2, z + R.range(-d, d) * 0.3, R.range(0.7, 1.4), 0x888480); break;
    case 'container': containerS(k, R, x, 0, z, along ? 0 : PI / 2, L); if (b.r > 0.55) containerS(k, R, x, 2.6, z, along ? 0 : PI / 2, L); break;
    case 'desk': S.prop('desk', x, 0, z, 0); if (b.r < 0.7 || !k.lo) S.prop('chair', x, 0, z + 0.7, PI + (b.r - 0.5)); break;
    case 'tent': S.prop('tent', x, 0, z, ry + (b.r > 0.5 ? PI : 0), [0x806040, 0x506040, 0x704030, 0x405060, 0x707070][Math.floor(b.r * 5)]); break;
    case 'vent': k.cyl('concrete', 0x999999, x, 0, z, 0.4, 1); k.cyl('steel', 0x888888, x, 1, z, 0.9, 0.4, { r2: 0.3 }); S.steam = (S.steam || []).concat([[x, 1.4, z]]); break;
    case 'stall': { const c = NEON[Math.floor(b.r * 7)]; k.box('satin', 0x302838, x, 0, z, w, 1.1, d); k.box('fabric', c, x, h - 0.3, z, w + 0.4, 0.3, d + 0.4, { skip: '' }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box('steel', 0x888888, x + sx * w / 2 * 0.95, 0, z + sz * d / 2 * 0.95, 0.08, h, 0.08); k.box(4, c, x, 1.1, z, w + 0.05, 0.06, d + 0.05); sign(k, ['burger', 'donut', 'tap', 'towne', 'lucky'][Math.floor(b.r * 5)], x, h, z, 3, 0, { gain: 2.2, back: 2 }); k.light(x, 3, z + d, c, 9, 1); break; }
    case 'slot': for (let i = 0; i < 3; i++) { const o = (i - 1) * L / 3, px = along ? x : x + o, pz = along ? z + o : z; k.box('gloss', 0x401060, px, 0, pz, 0.8, 1.8, 0.8); k.box(3, NEON[(i + Math.floor(b.r * 7)) % 7], px, 1, pz, 0.84, 0.5, 0.84); } break;
    case 'sandbags': S.prop('sandbags', x, 0, z, ry); break;
    case 'shack': shack(k, R, x, z, w, d, h); break;
    case 'winch': k.box('steel', 0x6a7060, x, 0, z, w, 0.5, d); k.cyl('rust', 0xcccccc, along ? x : x - L / 2 + 0.3, 1, along ? z - L / 2 + 0.3 : z, 0.6, L - 0.6, along ? { rx: PI / 2 } : { rz: -PI / 2 }); break;
    case 'cabin': k.box('gloss', 0xe8e8e8, x, 0, z, w, h, d, { taper: 0.3 }); k.box('glass', 0x334455, x, 1.3, z, w - 0.25, 0.8, d - 0.25, { taper: 0.1 }); k.box(2, 0xffc080, x, 1.5, z, w - 0.3, 0.3, d * 0.6); break;
    case 'solid': { const c = [0xff2010, 0x1040ff, 0xffc010, 0x10c040][Math.floor(b.r * 4)], t = Math.floor(b.r * 31) % 3; if (t === 0) k.box('gloss', c, x, 0, z, w, h, d); else if (t === 1) k.cyl('gloss', c, x, 0, z, w / 2, h, { n: 20 }); else { k.box('gloss', c, x, 0, z, w, h * 0.4, d); k.ball('gloss', c, x, h * 0.4 + w / 2, z, w / 2); } k.light(x, h + 1, z, c, 10, 0.8, { real: false }); break; }
    case 'jetgear': S.prop('jet', x, 0, z, b.r > 0.5 ? 0 : PI, 0x203050, 1.1); break;
  }
}
const quadCol = (x, z) => (x > 0 ? (z > 0 ? 0x30c0ff : 0xff3080) : z > 0 ? 0xffb030 : 0xff3020);

function shack(k, R, x, z, w, d, h, y = 0) {
  const c = R.pick([0x8a6a50, 0x5a7a8a, 0x8a8a60, 0x7a5050, 0x60806a]);
  k.box(R() < 0.5 ? 'corrugated' : 'planks', c, x, y, z, w, h, d);
  k.box(R() < 0.5 ? 'rust' : 'fabric', R() < 0.5 ? 0xffffff : 0x3a6ab0, x, y + h, z, w + 0.6, 0.1, d + 0.6, { rz: 0.08, skip: '' });
  for (const s of [-1, 1]) { k.panel(k.night ? 2 : 'glass', k.night ? 0xffa850 : 0x222222, x, y + 1.2, z + s * (d / 2 + 0.02), 1, 0.7, s > 0 ? 0 : PI); k.panel('planks', 0x554433, x + s * (w / 2 + 0.02), y, z, 0.9, 1.9, s * PI / 2); }
  if (k.night) k.light(x, y + 2.5, z + d / 2 + 1.5, 0xffa050, 9, 1);
}
const ground = (S, mat, c, size = 400) => S.k.floor(mat, c, 0, 0, 0, size, size);
function ring(S, n, r0, r1, fn) { for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + S.rand() * 0.3, r = S.rand.range(r0, r1); fn(Math.cos(a) * r, Math.sin(a) * r, a, i); } }
const faceIn = (x, z) => Math.atan2(-x, -z);
// Neighbouring franchises and a road, so reverse shots on a lot have a backdrop.
function lotSides(S, left, right) {
  const k = S.k, R = S.rand;
  shop(k, R, -22, -10, PI / 2 - 0.25, left, { w: 18, pole: false }); shop(k, R, 22, -10, -PI / 2 + 0.25, right, { w: 18, pole: false });
  shop(k, R, -34, 12, PI / 2 - 0.5, 'burger', { w: 16, pz: 5 }); shop(k, R, 34, 12, -PI / 2 + 0.5, 'donut', { w: 16, pz: 5 });
  ['motel', 'hk', 'rest', 'snooze', 'chop', 'radiks'].forEach((id, i) => shop(k, R, -60 + i * 24, 48, PI, id, { w: 18, pz: 6 }));
  for (let x = -80; x < 80; x += 8) k.floor('matte', 0xbbbbbb, x, 0.02, 30, 4, 0.15);
  for (let x = -12; x <= 12; x += 3) k.floor('matte', 0x999999, x, 0.015, 12, 0.12, 5);
  for (const s of [-1, 1]) { palm(k, R, s * 13, -8); palm(k, R, s * 16, 16); streetlight(k, s * 14, 24, PI); }
  S.prop('sedan_lo', -9, 0, 12, 0, R.pick(PAINTS)); S.prop('suv_lo', 10.5, 0, 12, PI, R.pick(PAINTS));
  billboard(k, 'enzo', -48, -26, PI / 2 - 0.4, 16, 9);
}
function skyline(S, n = 30, r = 250, h = 150) { ring(S, Math.round(n * S.dens) + 6, r, r * 2, (x, z) => tower(S.k, S.rand, x, z, 30, 30, S.rand.range(30, h), S.rand() * 3)); }
function crowd(S, n, bodies, clips, area, o = {}) {
  const R = S.rand, cnt = Math.round(n * S.R.q.crowd);
  for (let i = 0, t = 0; i < cnt && t < cnt * 10; t++) {
    const [x, z] = area(R, i);
    if (S.L && !S.L.stage && !free(S.L, x, z, 0.6)) continue;
    if (S.L?.stage && Math.hypot(x, z) < (S.clearR || 5)) continue;
    S.crowd.push({ body: bodies[i % bodies.length], x, z, clip: clips[Math.floor(R() * clips.length)], a: o.face ? Math.atan2(o.face[0] - x, o.face[1] - z) : R() * 6.28, ...o }); i++;
  }
}
const CIV = ['civ', 'civ2', 'civ3'];
const inL = (L, m = 2) => R => [R.range(-L.hw + m, L.hw - m), R.range(-L.hl + m, L.hl - m)];
const around = (r0, r1) => R => { const a = R() * 6.28, r = R.range(r0, r1); return [Math.cos(a) * r, Math.sin(a) * r]; };
function sides(S, L, gap, off, fn) { for (const sd of [-1, 1]) for (let z = L.hl + 10; z > -L.hl - 20; z -= gap) fn(sd * (L.hw + off), z, sd > 0 ? -PI / 2 : PI / 2, sd); }
function lamps(S, w, l, h, c, gap = 6, o) { for (let x = -w / 2 + gap / 2; x < w / 2; x += gap) for (let z = -l / 2 + gap / 2; z < l / 2; z += gap) lampPanel(S.k, x, h, z, c, o); }
function stringLights(S, a, b, n = 10, c = 0xffb060) { let p = a; for (let i = 1; i <= n; i++) { const t = i / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * PI) * 0.8, a[2] + (b[2] - a[2]) * t]; S.k.rod('matte', 0x111111, p, q, 0.012, 3); S.k.ball(6, c, q[0], q[1] - 0.1, q[2], 0.07, { n: 6 }); p = q; } }
// A ring of rolling ridges on the horizon.
function mountains(S, c = 0x6a7068, r = 500, h = 200, mat = 'rock') {
  const N = 96, M = 6, pos = [], uv = [], idx = [], ph = S.rand() * 10;
  const H = a => 0.55 + 0.25 * Math.sin(a * 3 + ph) + 0.15 * Math.sin(a * 7 + ph * 2) + 0.08 * Math.sin(a * 17 + ph) + 0.04 * Math.sin(a * 41);
  for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
    const a = i / N * PI * 2, t = j / M, rr = r * (0.8 + t * 0.7), y = -25 + (H(a) * h + 25) * Math.sin(t * PI * 0.75) ** 1.5 * (1 + 0.08 * Math.sin(i * 1.7 + j * 2.3));
    pos.push(Math.cos(a) * rr, y, Math.sin(a) * rr); uv.push(i / N * 60, t * 8);
    if (i < N && j < M) { const q = i * (M + 1) + j; idx.push(q, q + M + 1, q + 1, q + 1, q + M + 1, q + M + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  if (g.attributes.normal.getY(2) < 0) { g.setIndex(idx.reverse()); g.computeVertexNormals(); }
  S.k.geo(mat, c, g, 0, 0, 0, { keepUv: true });
}
function heli(S, kind, x, y, z, ry = 0, beam = true) {
  const p = S.live(kind, x, y, z, ry, kind === 'heli' ? 0x2a3a2a : 0x808080);
  S.tick((dt, t, cam, fx) => {
    const o = p.obj, P = o.userData.parts; P.r0.rotation.y += dt * 22; if (P.r1) { if (kind === 'chinook') P.r1.rotation.y -= dt * 22; else P.r1.rotation.x += dt * 22; }
    o.position.y = y + (y > 1 ? Math.sin(t * 0.8) * 0.4 : 0);
    if (beam && y > 1) { fx.beam(x, y, z, x * 0.3, 0, z * 0.3, 1.6, 0xfff0d8, 0.12, 2); fx.sprite(x, y, z, 3, 0xfff0d8, 2); }
  });
  if (beam && y > 1) S.k.light(x * 0.3, 8, z * 0.3, 0xfff0e0, 16, 1.2, { p: 120 });
  return p;
}

// ---------------------------------------------------------------- outdoor sets
const OUT = {
  burbclave(S, L) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'grass', 0x90a088);
    sides(S, L, 20, 7, (x, z, ry) => house(k, R, x, z, ry, { garage: false }));
    for (let x = -30; x <= 30; x += 20) { house(k, R, x, -L.hl - 22, 0, {}); house(k, R, x, L.hl + 14, PI, {}); }
    k.floor('asphalt', 0x999999, 0, 0.02, -L.hl - 8, 200, 9);
    for (let x = -60; x < 60; x += 25) streetlight(k, x, -L.hl - 3, PI, 0xffd0a0, 6);
    sides(S, L, 9, 1, (x, z) => { k.box('planks', 0xb09878, x, 0, z, 0.1, 1.8, 6); tree(k, R, x * 1.05, z + 4.5, 1.2); });
    for (let z = -L.hl; z < L.hl; z += 22) { k.light(L.pathX ? L.pathX(z) : 0, 6, z, 0x8090c0, 16, 0.5, { real: false }); }
    const e = L.exit; if (e) { for (let i = 0; i < 3; i++) { S.prop('cop_lo', e.x + (i - 1) * 9, 0, L.hl + 5, 1.3 + i * 0.3, 0x15171c); } S.tick((dt, t, cam, fx) => { for (let i = 0; i < 3; i++) fx.sprite(e.x + (i - 1) * 9, 1.8, L.hl + 5, 2.5, Math.sin(t * 12 + i) > 0 ? 0xff2010 : 0x2040ff, 2); }); k.light(0, 3, L.hl, 0x4040ff, 20, 1.2); }
  },
  pool(S) {
    S.setMood('night'); const k = S.k, R = S.rand;
    // yard with a sunken, empty pool
    for (const [x, z, w, d] of [[0, -30, 100, 50], [0, 30, 100, 50], [-28, 0, 44, 10], [28, 0, 44, 10]]) k.floor('grass', 0x90a088, x, 0, z, w, d);
    k.box('tile', 0x70b0d0, 0, -2.2, 0, 12, 0.2, 10, { skip: 'b' });
    for (const s of [-1, 1]) { k.box('tile', 0x70b0d0, s * 6.1, -2, 0, 0.2, 2, 10); k.box('tile', 0x70b0d0, 0, -2, s * 5.1, 12.4, 2, 0.2); k.box('concrete', 0xcccccc, s * 7, 0, 0, 2, 0.05, 14); k.box('concrete', 0xcccccc, 0, 0, s * 6, 12, 0.05, 2); }
    S.prop('pizza', -2.5, -1.9, -1.5, 2.4, 0x111111, 1, { rz: 0.12, rx: 0.1 });
    house(k, R, 0, -16, 0, { col: 0x90b8e0, two: true }); house(k, R, -22, -4, PI / 2); house(k, R, 22, 0, -PI / 2);
    for (let i = 0; i < 8; i++) tree(k, R, R.range(-30, 30), R() < 0.5 ? -28 : 22, 1.5);
    k.light(0, 4, 4, 0xffc890, 16, 1.2, { p: 50 }); k.light(-4, 1, 0, 0xff6020, 8, 1);
    S.refl = null; S.mark = [1.5, 6.3]; S.steam = [[-3, -1, -2.5]];
    S.prop('cop_lo', 14, 0, 14, 2, 0x15171c); k.light(12, 3, 12, 0x3040ff, 20, 1);
  },
  columns(S, L, g) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'grass', 0x90a088);
    house(k, R, 0, -16, 0, { colonial: true, two: true, w: 16, d: 11 }); house(k, R, -26, -10, 0.5, { colonial: true, two: true, w: 14 }); house(k, R, 26, -10, -0.5, { colonial: true, two: true, w: 14 });
    k.floor('paving', 0xbbbbbb, 0, 0.02, 0, 3, 20); k.floor('asphalt', 0x999999, 0, 0.02, 16, 200, 10);
    for (const x of [-10, 10, -18, 18]) tree(k, R, x, 4 + R() * 4, 1.5);
    k.light(0, 5, -6, 0xffc890, 18, 1.2, { p: 50 }); k.light(3, 4, 5, 0xffd0a0, 12, 0.8, { p: 25 });
    crowd(S, 4, ['civ', 'civ2', 'suit'], ['crossed', 'idle', 'talk'], R => [R.range(-6, 6), R.range(-8, -5)], { face: [0, 0] });
  },
  gate(S) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'grass', 0x90a088); k.floor('asphalt', 0x999999, 0, 0.02, 0, 12, 200);
    gate(k, 0, -7, 0, 12, 'columns', { closed: true });
    S.prop('cop', -4, 0, 3, 2.6, 0x15171c);
    S.tick((dt, t, cam, fx) => fx.sprite(-4, 1.7, 3, 2.2, Math.sin(t * 10) > 0 ? 0xff2010 : 0x2040ff, 1.5));
    k.light(-3, 3, 3, 0x4060ff, 12, 1); k.light(3, 4, 2, 0xffc890, 12, 1, { p: 30 });
    for (let i = 0; i < 10; i++) tree(k, R, (i % 2 ? 1 : -1) * R.range(9, 30), R.range(-30, 20), 1.4);
  },
  strip(S, L, g) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0x999999);
    for (let z = -100; z < 100; z += 8) k.floor('matte', 0xcccccc, -3, 0.02, z, 0.15, 4);
    for (const sd of [-1, 1]) for (let z = -70; z < 60; z += 24) { shop(k, R, sd * 22, z, sd > 0 ? -PI / 2 : PI / 2, undefined, { pz: 8 }); palm(k, R, sd * 12, z + 10); streetlight(k, sd * 11, z, sd > 0 ? -PI / 2 : PI / 2); }
    for (let i = 0; i < 8; i++) S.prop(R.pick(['sedan_lo', 'suv_lo', 'van_lo']), (i % 2 ? 6 : -7), 0, -15 - i * 9, i % 2 ? PI : 0, R.pick(PAINTS));
    skyline(S);
    if (g.ch === 67) { S.prop('gunship', 0, 0.3, -12, 0.6, 0x808080, 1, { rz: 0.15 }); S.fire(2, 1, -13, 1.5); crowd(S, 10, ['kourier'], ['cheer', 'idle', 'crossed'], R => [(R() < 0.5 ? -1 : 1) * R.range(6, 13), R.range(-8, -2)], { face: [0, -12] }); S.tick((dt, t, cam, fx) => { for (const c of S.crowd) fx.beam(c.x, 1.2, c.z, 0, 2, -12, 0.012, 0xff9030, 0.8, 0); }); k.light(0, 5, -4, 0xff9050, 20, 1.5, { p: 80 }); }
  },
  chute(S) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0x999999);
    shop(k, R, 0, -5, 0, 'cosa', { w: 16, h: 6, wc: 0x302a2a, wall: 'brick', pole: false }); pole(k, 'cosa', 11, 2, 9);
    k.box('steel', 0x555555, 3.5, 0, -3.5, 1.2, 3.2, 1.2); k.rod('steel', 0xaaaaaa, [3.5, 3, -3.5], [3.5, 2.2, -1.5], 0.12); k.box(5, 0xff2010, 3.5, 2.6, -2.88, 0.8, 0.3, 0.05);
    S.prop('pizza', 4.5, 0, 1.5, PI / 2 + 0.2); k.light(3, 3, 0, 0xff3020, 10, 1.2, { p: 30 }); k.light(-2, 4, 3, 0xffd0a0, 12, 1, { p: 30 });
    S.steam = [[-3, 6.5, -8], [0, 3, -4.8]];
    lotSides(S, 'pearly', 'bnf'); skyline(S, 20);
    S.mark = [0, -1];
  },
  hoosegow(S) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0x999999);
    shop(k, R, 0, -6, 0, 'hoosegow', { w: 18, h: 6, wall: 'planks', wc: 0xd0a070, pole: false });
    k.push(-6, 0, -3); sc.cactus(k, 0, 0, 1.3); k.cyl('planks', 0xc09060, 0, 4.3, 0, 0.7, 0.05); k.cyl('planks', 0xc09060, 0, 4.3, 0, 0.35, 0.4); k.pop();
    lotSides(S, 'bnf', 'clink');
    S.prop('cop', 6, 0, 3, -2, 0x15171c); k.light(0, 4, 2, 0xffb070, 14, 1.2, { p: 40 }); skyline(S, 16);
  },
  lot(S, L, g) {
    const day = g.ch === 65 || g.ch === 35; S.setMood(g.ch === 65 ? 'golden' : day ? 'day' : 'night'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0x999999);
    for (let x = -L.hw; x < L.hw; x += 3) for (let z = -L.hl + 8; z < L.hl - 4; z += 16) k.floor('matte', 0xbbbbbb, x, 0.015, z, 0.12, 5);
    shop(k, R, 0, L.hl + 6, PI, g.ch === 35 ? 'radiks' : 'bnf', { w: 24, h: 6 });
    if (g.ch !== 35 && g.ch !== 65) sign(k, 'clink', 8, 1.5, L.hl + 5.7, 4, PI, { gain: 2.5 });
    sides(S, L, 26, 8, (x, z, ry) => shop(k, R, x, z, ry, R.pick(STRIP), { pole: false }));
    for (let x = -40; x <= 40; x += 26) shop(k, R, x, -L.hl - 14, 0, Math.abs(x) < 14 ? 'hk' : R.pick(STRIP));
    sides(S, L, 24, 2, (x, z, ry) => streetlight(k, x, z, ry));
    if (g.ch === 10) { S.style = { car: 'taxi', paint: 0xe0a810 }; S.prop('taxi', L.exit.x + 3, 0, L.exit.z - 1, 0.4, 0xe0a810); }
    if (g.ch === 35) { for (let i = 0; i < 5; i++) S.prop('bike', -6 + i * 2.2, 0, -6, 0.3); k.box('satin', 0x202020, 0, 4, -8, 16, 0.3, 6, { skip: '' }); }
    if (g.ch === 65) { S.prop('gunship', 0, 0, L.hl + 0, 1.2); mountains(S, 0xa08060, 400, 120); } else skyline(S, 20);
    if (!day) for (let z = -L.hl + 10; z < L.hl; z += 20) k.light(0, 8, z, 0xffc890, 22, 0.8, { p: 60 });
  },
  hongkong(S, L, g) {
    S.setMood(g.mode === 'hound' ? 'dog' : 'night'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0x888888, 500);
    k.floor('grass', 0x80c090, 0, 0.02, 0, L.w + 4, L.l + 4);
    for (let i = -L.hw; i <= L.hw; i += 4) k.floor(0.6, 0x30ff80, i, 0.03, 0, 0.04, L.l);
    for (let i = -L.hl; i <= L.hl; i += 4) k.floor(0.6, 0x30ff80, 0, 0.03, i, L.w, 0.04);
    shop(k, R, 0, -L.hl - 4, 0, 'hk', { w: 26, h: 7, wc: 0xd0e0d0, pole: false }); k.hip('tiles', 0x40a070, 0, 7.4, -L.hl - 10, 30, 4, 16, 5);
    pole(k, 'hk', L.hw + 4, L.hl, 10, 8);
    for (const sd of [-1, 1]) { k.box('stucco', 0xd8d8d0, sd * (L.hw + 2), 0, 0, 0.5, 2.5, L.l + 4); k.box('tiles', 0x40a070, sd * (L.hw + 2), 2.5, 0, 1.2, 0.3, L.l + 4); for (let z = -L.hl; z <= L.hl; z += 11) { k.box(5, 0x60ffa0, sd * (L.hw + 1.7), 2, z, 0.1, 0.3, 1); k.light(sd * (L.hw - 2), 4, z, 0xa0ffc0, 16, 0.9); } }
    S.prop('hutch', (L.exit?.x ?? 0) + 2.5, 0, -L.hl - 1.5, 0, 0x808080, 1.4); S.prop('hutch', -8, 0, -L.hl - 1.5, 0, 0x808080, 1.4);
    S.prop('taxi', 8, 0, L.hl + 5, 2.8, 0xe0a810); S.prop('sedan', -10, 0, L.hl + 12, 1.6, 0x080808, 1.1);
    for (let i = 0; i < 5; i++) S.prop('taxi_lo', -20 + i * 9, 0, L.hl + 16 + (i % 2) * 4, 1.4 + i * 0.2, 0xe0a810);
    k.light(0, 8, 0, 0xc0ffd8, 30, 0.7, { p: 80 }); skyline(S, 24);
    S.style = { car: 'sedan' };
  },
  compton(S, L, g) {
    S.setMood(g.ch === 18 ? 'golden' : 'day'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0xaaaaaa);
    shop(k, R, 0, -16, 0, 'sicilia', { w: 20, h: 7, wall: 'stucco', wc: 0xd89070 }); billboard(k, 'watch', -22, -20, 0.4, 12, 8);
    for (const sd of [-1, 1]) { for (let i = 0; i < 3; i++) { S.prop('suv', sd * (9 + i * 0.5), 0, -8 + i * 7, 0.2 * sd, 0x0c0c0e); S.prop('sandbags', sd * 6, 0, -6 + i * 6, PI / 2); } palm(k, R, sd * 14, -12, 1.3); palm(k, R, sd * 15, 6, 1.2); warehouse(k, R, sd * 30, 0, -sd * PI / 2); }
    S.prop('olds', 5, 0, 9, 2.8, 0x5a1a1a);
    for (let i = 0; i < 6; i++) S.prop('barrier', -12 + i * 4.8 + (i > 2 ? 4 : -4), 0, -11, PI / 2);
    crowd(S, 6, ['mafia', 'suit'], ['crossed', 'armed', 'idle'], R => [(R() < 0.5 ? -1 : 1) * R.range(5, 8), R.range(-12, 4)], { face: [0, 0] });
    skyline(S, 14, 400, 100);
  },
  chinatown(S) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'asphalt', 0x999999);
    ['noodles', 'jade', 'lucky', 'brew', 'hk'].forEach((id, i) => { const a = (i - 2) * 0.6, x = Math.sin(a) * 22, z = -Math.cos(a) * 22; shop(k, R, x, z, faceIn(x, z), id, { w: 13, pole: false }); k.box('fac0', 0x907060, x * 1.35, 0, z * 1.35, 13, 16, 8, { ry: faceIn(x, z) }); });
    for (let i = 0; i < 4; i++) stringLights(S, [-15, 7, -12 + i * 6], [15, 7, -10 + i * 6], 16, 0xff3010);
    k.light(0, 6, -4, 0xff5030, 18, 1.2, { p: 50 }); k.light(4, 4, 4, 0xffc090, 12, 1, { p: 30 });
    S.prop('cop', -7, 0, -5, 1, 0x1c3a24); S.prop('van', 8, 0, -6, -0.8, 0x1c3a24);
    S.tick((dt, t, cam, fx) => fx.sprite(-7, 1.7, -5, 2, Math.sin(t * 9) > 0 ? 0x30ff60 : 0x2040ff, 1.5));
    skyline(S, 20);
  },
  overpass(S, L, g) {
    S.setMood('night', { fog: 0.012 }); const k = S.k, R = S.rand; ground(S, 'dirt', 0x777068);
    const len = L.l + 80;
    k.box('concrete', 0x807c78, 0, 14, 0, 44, 2.5, len, { skip: '' });
    for (let z = -len / 2; z < len / 2; z += 6) k.box('concrete', 0x706c68, 0, 12.8, z, 44, 1.2, 1, { skip: '' });
    if (L.stage) for (const x of [-14, 14]) for (const z of [-16, 4, 24]) k.box('concrete', 0x8a8680, x, 0, z, 2.5, 14, 2.5);
    const e0 = L.hw + 1, e1 = L.hw + 12, hl = len / 2;
    k.quad('concrete', 0x8a847c, [e0, 0, -hl], [e1, 9, -hl], [e1, 9, hl], [e0, 0, hl], [0, 0, 0, 5, len / 3, 5, len / 3, 0]);
    k.quad('concrete', 0x8a847c, [-e0, 0, hl], [-e1, 9, hl], [-e1, 9, -hl], [-e0, 0, -hl], [0, 0, 0, 5, len / 3, 5, len / 3, 0]);
    for (const sd of [-1, 1]) k.box('concrete', 0x777068, sd * (e1 + 10), 0, 0, 20, 9, len);
    // stage on a flatbed
    const sz = L.stage ? -22 : -L.hl - 6;
    S.prop('flatbed', 0, 0, sz, PI / 2, 0x333333);
    for (const sd of [-1, 1]) { for (let i = 0; i < 3; i++) S.prop('amp', sd * 4 + i * 0.3 * sd, 1.35 + (i > 1 ? 1.1 : 0), sz + (i % 2), 0, 0x808080, 1.3); k.box('steel', 0x444444, sd * 8, 0, sz, 0.4, 9, 0.4); }
    k.box('steel', 0x444444, 0, 9, sz, 16.4, 0.4, 0.4, { skip: '' }); sign(k, 'meltdown', 0, 5, sz - 2, 10, 0, { gain: 2.5 });
    k.light(0, 6, sz + 5, 0xff3020, 30, 1.6, { p: 150 }); k.light(-8, 6, sz + 8, 0x8040ff, 24, 1.2, { p: 80 }); k.light(8, 6, sz + 8, 0x40ff60, 24, 1.2, { p: 80 });
    S.tick((dt, t, cam, fx) => { for (let i = 0; i < 6; i++) { const x = -7 + i * 2.8, a = Math.sin(t * 1.3 + i * 1.7); fx.beam(x, 9, sz, x + a * 14, 0, sz + 18 + Math.cos(t + i) * 8, 0.9, [0xff3020, 0x8040ff, 0x40ff60][i % 3], 0.35, 2); fx.sprite(x, 8.8, sz, 1.5, [0xff3020, 0x8040ff, 0x40ff60][i % 3], 3); } });
    S.prop('van', L.hw - 6, 0, sz + 6, 0.5, 0x8a8a80);
    if (!L.stage) for (let z = -L.hl; z < L.hl; z += 25) k.light(R.range(-10, 10), 8, z, R.pick([0xff4020, 0x6050ff, 0xff8030]), 22, 0.7);
    else { k.light(3, 4, 3, 0xffa070, 12, 1, { p: 30 }); S.prop('barrel', -5, 0, -3, 0, 0x4a2a20); S.fire(-5, 0.9, -3, 1.2); }
    if (g.p.cast === 'sushik') { S.prop('olds', 0, 0, -5, PI / 2, 0xf0f0f0, 1.15); }
    const late = g.ch === 19;
    if (!late) crowd(S, L.stage ? 14 : 26, ['civ', 'civ3', 'civ2', 'kourier'], ['dance', 'cheer', 'dance', 'idle'], L.stage ? R => [R.range(-14, 14), R.range(-18, -9)] : R => [R.range(-18, 18), R.range(-L.hl, L.hl * 0.3)], { face: [0, sz] });
    else { S.prop('cop', 6, 0, -6, 0.5, 0x1c3a24); S.tick((dt, t, cam, fx) => fx.sprite(6, 1.7, -6, 2, Math.sin(t * 9) > 0 ? 0x30ff60 : 0xffffff, 1.5)); }
    if (g.ch === 15) S.prop('chopper', 7, 0, -6, -1);
  },
  hops(S) {
    S.setMood('night', { fog: 0.02, exp: 1.8 }); const k = S.k, R = S.rand; ground(S, 'dirt', 0x807060, 200);
    for (let i = 0; i < 90 * Math.max(0.5, S.dens); i++) {
      const a = R() * 6.28, r = R.range(8.5, 30), x = Math.cos(a) * r, z = Math.sin(a) * r; if (Math.abs(x) < 7 && z < 0 && z > -12) continue;
      k.cyl('bark', 0xd0c090, x, 0, z, 0.05, 3.2, { n: 4 }); bush(k, R, x, z, 1.3, 0.3, 0xa0c080); bush(k, R, x, z, 1.1, 1.6, 0xb0d090);
    }
    for (let i = -30; i <= 30; i += 6) { k.rod('matte', 0x222222, [i, 3.2, -30], [i, 3.2, 30], 0.015, 3); }
    warehouse(k, R, 0, -40, 0, 40, 20, 10); sign(k, 'brew', 0, 6, -39.8, 10, 0, { gain: 2 });
    k.light(0, 6, 0, 0x90a0ff, 16, 0.8, { p: 40 }); k.light(6, 7, 5, 0xffa060, 18, 1); k.light(-6, 7, -4, 0x40ff80, 18, 0.8);
    S.tick((dt, t, cam, fx) => { if (Math.sin(t * 7.3) * Math.sin(t * 3.1) > 0.8) fx.sprite(Math.sin(Math.floor(t)) * 20, 1.5, -20, 3, 0xffc060, 3); });
  },
  canyon(S, L, g) {
    const night = g.ch === 34; S.setMood(night ? 'night' : 'golden'); const k = S.k, R = S.rand; ground(S, 'dirt', 0xa89878, 600);
    mountains(S, 0xa08868, 110, 55);
    ring(S, 12, 9, 22, (x, z, a) => S.prop('tent', x, 0, z, faceIn(x, z), R.pick([0x806040, 0x506040, 0x704030, 0x707070]), 1.3));
    ring(S, 40, 8, 45, (x, z) => (R() < 0.3 ? tree(k, R, x, z, 1.2, 0, 0xb0b090) : bush(k, R, x, z, 1.3, 0, 0xb0a880)));
    S.fire(-5, 0, -5, 1.6); S.fire(7, 0, -9, 1.4); S.prop('van_lo', 9, 0, 3, 0.7, 0x8a8070); S.prop('desk', -7, 0, 1, 1.2);
    for (let i = 0; i < 6; i++) rock(k, R, -5 + Math.cos(i) * 1.2, 0, -5 + Math.sin(i) * 1.2, 0.35);
    crowd(S, 10, ['drifter', 'falabala', 'worker'], ['crouch', 'dazed', 'cheer', 'idle'], around(6, 14), { face: [-5, -5] });
    if (night) S.thermal = 0.55;
  },
  zone(S, L) {
    S.setMood('night', { fog: 0.01, exp: 1.8 }); const k = S.k, R = S.rand; ground(S, 'mud', 0x7a7068, 500);
    sides(S, L, 40, 14, (x, z, ry) => warehouse(k, R, x, z, ry, 32, 20, 12, 0x6a6058));
    warehouse(k, R, 0, -L.hl - 16, 0, 50, 20, 14, 0x5a5048);
    for (let i = 0; i < 5; i++) { const z = L.hl - 12 - i * 13, x = (L.pathX?.(z) ?? 0) + (i % 2 ? 4 : -4); if (L.stage || free(L, x, z, 1)) { S.fire(x, 0, z, 1.5); for (let j = 0; j < 6; j++) rock(k, R, x + Math.cos(j) * 1, 0, z + Math.sin(j) * 1, 0.3); } }
    S.prop('ngvan', 6, 0, L.hl + 6, PI); k.light(4, 4, L.hl, 0xfff0d0, 20, 1.2, { p: 80 });
    for (let i = 0; i < 3; i++) k.cyl('rust', 0x999999, -60 + i * 60, 0, -L.hl - 60, 12, 18);
  },
  docks(S) {
    S.setMood('night'); const k = S.k, R = S.rand; ground(S, 'hangar', 0x888888);
    for (const sd of [-1, 1]) for (let i = 0; i < 5; i++) for (let j = 0; j < R.int(1, 3); j++) containerS(k, R, sd * 9, j * 2.6, -24 + i * 12.5, 0, 12);
    for (let j = 0; j < 3; j++) containerS(k, R, 0, j * 2.6, -16, PI / 2, 12);
    sign(k, 'ukod', 0, 3.2, -14.6, 8, 0, { gain: 2.5 });
    streetlight(k, -7, -6, PI / 2, 0xffc890, 10); streetlight(k, 7, 6, -PI / 2, 0xffc890, 10);
    k.light(0, 5, 0, 0xffd0a0, 14, 1, { p: 50 }); S.prop('barrel', 4, 0, -6, 0, 0x4a2a20); S.fire(4, 0.9, -6, 1);
    tableS(k, -3, -5); crateS(k, 3, 0, -9); crateS(k, -4, 0, -10, 1.2);
    crowd(S, 4, ['worker', 'brawler'], ['armed', 'crossed'], R => [R.range(-6, 6), R.range(-12, -8)], { face: [0, 0] });
  },
  delta(S, L) {
    S.setMood('golden', { top: '#4a78a8', hor: '#e8d0a8', fog: 0.004 }); const k = S.k, R = S.rand;
    // paddies either side of a raised dike
    S.water = { amp: 0.03, deep: 0x2a3a20, shallow: 0x4a5a30, y: -0.4 };
    k.box('dirt', 0xb0a080, 0, -1, 0, L.w + 2, 1, L.l + 60);
    for (let i = -6; i <= 6; i++) { k.box('grass', 0x90a060, i * 30 + 15, -1, 0, 1.5, 0.8, 500); k.box('grass', 0x90a060, 0, -1, i * 30, 500, 0.8, 1.5); }
    for (let i = 0; i < 500 * S.dens; i++) { const sd = R() < 0.5 ? -1 : 1; tuft(k, R, sd * R.range(L.hw + 2, L.hw + 60), R.range(-L.hl - 60, L.hl + 40), 0.9, -0.45, 0x90e060); }
    for (let i = 0; i < 40 * S.dens; i++) palm(k, R, (R() < 0.5 ? -1 : 1) * R.range(L.hw + 5, 120), R.range(-150, 100), R.range(0.9, 1.4), -0.5);
    // colonial villa
    const vz = -L.hl - (L.stage ? 0 : 14);
    k.at(0, 0, vz, 0, () => {
      k.box('dirt', 0xb0a080, 0, -1, -8, 60, 1.02, 30);
      k.box('stucco', 0xe8c890, 0, 0, -10, 26, 9, 12); k.hip('tiles', 0xffffff, 0, 9, -10, 29, 4, 15, 6);
      k.box('wood', 0xc0a080, 0, 0, -2, 26, 0.5, 4); k.box('tiles', 0xffffff, 0, 4.2, -2, 27, 0.3, 5, { skip: '' });
      for (let x = -12; x <= 12; x += 4) { k.cyl('stucco', 0xffffff, x, 0.5, -0.4, 0.25, 3.7); if (x < 12) for (const y of [1.2, 5.6]) k.panel('satin', 0x2a5a48, x + 2, y, -3.98, 1.6, 2.4); }
    });
    if (L.stage) { S.mark = [0, vz + 6]; tableS(k, 2.5, vz + 5, 0.8, 0.8); k.cyl('glass', 0xaaddcc, 2.5, 0.76, vz + 5, 0.04, 0.14); }
    else { k.box('gloss', 0x202028, 0, 12, L.hl + 6, 200, 1, 1.5, { skip: '' }); k.box(4, 0x40c0ff, 0, 11.9, L.hl + 6, 200, 0.1, 0.3); S.prop('monorail', 10, 13, L.hl + 6, PI / 2, 0x40c0ff); sign(k, 'm5', -6, 4, L.hl + 4, 6, PI, { gain: 2 }); }
    mountains(S, 0x5a7050, 450, 120, 'forest');
    crowd(S, 10, ['worker', 'drifter'], ['crouch', 'idle'], R => [(R() < 0.5 ? -1 : 1) * R.range(L.hw + 4, L.hw + 25), R.range(-L.hl, L.hl)], { y: -0.5 });
    S.refl = null;
  },
  camp(S, L) {
    S.setMood('overcast', { exp: 1.1 }); const k = S.k, R = S.rand; ground(S, 'sand', 0xb0a898, 600);
    k.box('fabric', 0xd8d8d0, 0, 12, 0, L.w + 10, 0.3, L.l + 10, { skip: '' });
    for (let x = -L.hw - 4; x <= L.hw + 4; x += (L.w + 8) / 3) for (let z = -L.hl; z <= L.hl; z += 17.5) if (Math.abs(x) > L.hw) k.cyl('steel', 0x888888, x, 0, z, 0.25, 12);
    for (let i = 0; i < 40; i++) { const x = R.range(-L.hw, L.hw), z = R.range(-L.hl, L.hl); if (free(L, x, z, 1.2) && Math.abs(x - L.pathX(z)) > 2) k.box('fabric', R.pick([0x6a4a3a, 0x3a5a6a, 0x5a6a3a, 0x777777]), x, 0, z, 0.9, 0.15, 2, { ry: R() * 3 }); }
    for (let i = 0; i < 120 * S.dens; i++) { const a = R() * 6.28, r = R.range(60, 160); pine(k, R, Math.cos(a) * r, Math.sin(a) * r, R.range(1.2, 2.2)); }
    for (let i = 0; i < 8; i++) S.prop('bago', (i % 2 ? 1 : -1) * (L.hw + 14), 0, -L.hl + i * 10, 0, R.pick(PAINTS));
    for (let z = -L.hl + 10; z < L.hl; z += 20) lampPanel(k, 0, 12, z, 0xffe0c0, { w: 3, d: 1, r: 20, p: 60 });
    mountains(S, 0x707880, 500, 220);
    crowd(S, 14, ['drifter', 'worker', 'civ'], ['crouch', 'idle', 'idle2', 'dazed'], inL(L));
  },
  harbor(S, L) {
    S.setMood('dawn', { fog: 0.006 }); const k = S.k, R = S.rand;
    S.water = { amp: 0.3, y: -2.5, deep: 0x081820, shallow: 0x183038 };
    k.box('asphalt', 0x999999, 0, -4, 60, 400, 4, L.l + 130);
    k.box('concrete', 0x888888, 0, -4, -L.hl - 5, 400, 4.3, 1);
    sides(S, L, 16, 3, (x, z, ry) => { if (z < L.hl + 5) { shop(k, R, x, z, ry, R.pick(['motel', 'tap', 'liquor', 'burger', 'hk', 'bnf', 'snooze']), { w: 15, wall: R.pick(['brick', 'siding', 'planks']), pole: false }); k.box('fac0', 0x8a7a70, x * 1.6, 0, z, 14, R.range(8, 14), 10, { ry }); } });
    for (let i = 0; i < 26 * S.dens + 6; i++) S.prop(R.pick(['trawler', 'yacht', 'sampan', 'houseboat', 'junk']), R.range(-200, 200), -2.5, -L.hl - R.range(30, 250), R() * 6, R.pick([0xe0e0e0, 0x804030, 0x405060, 0xd0d0d0]));
    mountains(S, 0x4a5a50, 600, 320, 'forest');
    for (let i = 0; i < 80 * S.dens; i++) pine(k, R, (R() < 0.5 ? -1 : 1) * R.range(45, 150), R.range(-40, 150), 1.8);
    S.prop('bike', 3, 0, L.hl + 1, 0.5);
    S.tick((dt, t, cam, fx) => { for (let i = 0; i < 4; i++) { const y = 120 - ((t * 4 + i * 30) % 110); fx.sprite(-100 + i * 70, y, -250, 8, 0xfff0e0, 4); } });
    crowd(S, 18, ['drifter', 'worker', 'civ', 'civ2'], ['idle', 'idle2', 'nervous', 'crossed'], inL(L));
  },
  pier(S, L, g) {
    S.setMood('dawn', { fog: 0.005 }); const k = S.k, R = S.rand;
    S.water = { amp: 0.25, y: -1.2, deep: 0x081820, shallow: 0x183038 };
    const w = L.stage ? 10 : L.w, l = L.stage ? 60 : L.l;
    k.box('planks', 0xb0a090, 0, -0.5, 0, w, 0.5, l + 10);
    for (let z = -l / 2; z <= l / 2; z += 6) for (const sd of [-1, 1]) { k.cyl('bark', 0x887766, sd * w / 2, -3, z, 0.2, 4); if ((z / 6 | 0) % 3 === 0) { k.cyl('steel', 0x444444, sd * (w / 2 - 0.3), 0, z, 0.06, 3.5); k.ball(6, 0xffc080, sd * (w / 2 - 0.3), 3.6, z, 0.18); k.light(sd * (w / 2 - 1), 3.5, z, 0xffb070, 10, 1); } }
    S.prop('kowloon', w / 2 + 6, -1.2, -l / 2 + 12, 0.05);
    const kq = S.live('trawler', -w / 2 - 22, -1.2, L.stage ? -30 : -10, 0.3, 0x6a2a20);
    if (g.p.blast) { let done = 0; S.blast = fx => { fx.splash(kq.x - 6, -1, kq.z, 4); fx.splash(kq.x + 6, -1, kq.z + 5, 4); fx.explode(kq.x, 4, kq.z, 4); done = 1; }; S.tick(dt => { if (done) { kq.obj.rotation.z = Math.min(0.3, kq.obj.rotation.z + dt * 0.05); kq.obj.position.y -= dt * 0.1; } }); S.look = [kq.x, 5, kq.z]; }
    for (let i = 0; i < 24 * S.dens + 6; i++) { const sd = i % 2 ? 1 : -1; S.prop(R.pick(['yacht', 'yacht', 'trawler', 'sampan', 'speedboat']), sd * R.range(w / 2 + 14, 120), -1.2, R.range(-l, l / 2), R() * 6, R.pick([0xf0f0f0, 0xe0e0e0, 0x405060])); }
    mountains(S, 0x4a5a50, 600, 320, 'forest');
    k.box('concrete', 0x777777, 0, -4, l / 2 + 60, 400, 5, 110);
    for (let i = -5; i <= 5; i++) shop(k, R, i * 20, l / 2 + 20, PI, R.pick(STRIP), { pole: false });
    if (!L.stage) crowd(S, 8, ['mafia', 'drifter'], ['crossed', 'idle', 'armed'], inL(L, 1));
  },
  raft(S, L) {
    S.setMood('gloom'); const k = S.k, R = S.rand;
    S.water = { amp: 0.3, y: -1, deep: 0x06120f, shallow: 0x1a2a20 };
    // lashed decks
    for (let z = -L.hl - 6; z < L.hl + 6; z += 8) for (let x = -L.hw; x < L.hw; x += L.w / 3) k.box(R() < 0.7 ? 'planks' : 'rust', R.pick([0xa89880, 0x908070, 0xb0a088, 0x807868]), x + L.w / 6, -1.5, z + 4, L.w / 3 - 0.08, 1.5, 7.92);
    for (let i = 0; i < 110 * S.dens + 20; i++) { const sd = i % 2 ? 1 : -1, kind = R.pick(['shanty', 'houseboat', 'sampan', 'junk', 'trawler', 'yacht']); S.prop(kind, sd * R.range(L.hw + 8, L.hw + 110), -1, R.range(-L.hl - 80, L.hl + 40), R() * 6, R.pick([0x8a5a40, 0x4a6a7a, 0x7a7a50, 0x6a4040, 0x909090])); }
    for (let z = -L.hl; z < L.hl; z += 14) { for (const sd of [-1, 1]) k.cyl('bark', 0x998877, sd * L.hw, 0, z, 0.12, 5); stringLights(S, [-L.hw, 4.8, z], [L.hw, 4.8, z + 5], 12); k.light(0, 4, z + 2, 0xffa050, 14, 1); }
    for (let i = 0; i < 6; i++) S.fire((i % 2 ? 1 : -1) * (L.hw - 0.8), 0, -L.hl + 10 + i * 16, 0.8);
    S.prop('carrier', 60, -1, -L.hl - 330, 1.3); S.prop('freighter', -150, -1, -L.hl - 150, 0.6, 0x402020); S.prop('tanker', 220, -1, -100, 0.2);
    searchlights(S, 60, -L.hl - 330, 4, 40);
    crowd(S, 14, ['drifter', 'worker', 'civ2'], ['idle', 'crouch', 'idle2', 'talk'], inL(L, 1));
  },
  core(S, L, g) {
    S.setMood('gloom', { fog: 0.004 }); const k = S.k, R = S.rand;
    if (g.mode === 'shoot') { // alongside the carrier from a small boat
      S.water = { amp: 0.25, y: -0.6, deep: 0x06121a, shallow: 0x14282e };
      k.box('steel', 0x6a7078, 0, -4, -90, 320, 23.5, 56, { top: 'hangar', topC: 0x555555 }); k.box('rust', 0x885544, 0, -2, -61.9, 320, 4, 0.3);
      k.box('steel', 0x5a6068, 0, 18.5, -63, 320, 1, 4, { skip: '' });
      for (let x = -150; x < 150; x += 12) { k.box('steel', 0x50565c, x, 4, -61.8, 1, 14, 0.6); if (R() < 0.6) k.box('matte', 0x0a0a0a, x + 6, 10, -61.9, 7, 5, 0.3); }
      k.box('steel', 0x707880, 50, 19.5, -95, 40, 22, 10); k.box(3, 0xffb050, 50, 36, -95, 40.3, 1.2, 10.3); k.cyl('steel', 0x707880, 50, 41, -95, 1, 20, { r2: 0.4 });
      for (let i = -3; i <= 3; i++) k.light(i * 20, 26, -55, 0xffd8b0, 30, 1, { p: 200 });
      searchlights(S, 0, -90, 4, 30);
      for (let i = 0; i < 30 * S.dens + 6; i++) { const sd = i % 2 ? 1 : -1; S.prop(R.pick(['shanty', 'junk', 'trawler', 'houseboat']), sd * R.range(40, 160), -0.6, R.range(-40, 80), R() * 6, R.pick(PAINTS)); }
      k.light(0, 3, 1, 0xffe0c0, 6, 0.6, { p: 6 });
      return;
    }
    S.water = { amp: 0.5, y: -12, deep: 0x06121a, shallow: 0x14282e };
    k.box('steel', 0x7a6a60, 0, -14, 0, L.w + 2, 14, L.l + 30, { top: 'plate', topC: 0x8a8078 });
    for (const sd of [-1, 1]) { k.box('rust', 0xaaaaaa, sd * (L.hw + 0.8), 0, 0, 0.4, 1.2, L.l + 30); for (let z = -L.hl; z < L.hl; z += 30) { k.cyl('steel', 0x555555, sd * L.hw, 0, z, 0.15, 10); k.box(8, 0xffe0b0, sd * (L.hw - 0.5), 10, z, 1, 0.4, 0.6); k.light(sd * (L.hw - 5), 8, z, 0xffd0a0, 24, 1.1, { p: 100 }); } }
    k.box('stucco', 0xc8c8c0, 0, 0, L.hl + 22, L.w, 22, 12); k.box('fac1', 0xaaaaaa, 0, 22, L.hl + 20, L.w + 6, 5, 8);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) { const n = R.int(2, 4); for (let h = 0; h < n; h++) containerS(k, R, -12 + j * 6, h * 2.6, -L.hl - 4 - i * 2.6, PI / 2, 6); }
    S.prop('carrier', L.hw + 90, -12, -40, 0.05); S.prop('tanker', -L.hw - 70, -12, 20, -0.05);
    for (let z = -40; z <= 40; z += 40) { k.ball('matte', 0x1a1a1a, L.hw + 30, -8, z, 7, { sz: 1.6 }); k.rod('matte', 0x222222, [L.hw, 1, z], [L.hw + 60, 6, z + 10], 0.15); }
    searchlights(S, L.hw + 90, -40, 3, 30);
    crowd(S, 8, ['wirehead', 'guard', 'worker'], ['idle', 'dazed', 'crossed'], inL(L, 1));
  },
  deck(S, L, g) {
    S.setMood(g.ch === 53 ? 'gloom' : 'seanight', { exp: 1.9 }); const k = S.k, R = S.rand;
    S.water = { amp: 0.6, y: -1.6, deep: 0x041820, shallow: 0x0c3a40 };
    const w = L.stage ? 13 : L.w + 0.6, l = L.stage ? 22 : L.l + 2;
    k.box('gloss', 0xd8d8d8, 0, -3, 0, w, 2.98, l); k.floor('wood', 0xc8a888, 0, 0, 0, w - 0.2, l - 0.2);
    k.box('gloss', 0xd8d8d8, 0, -3, -l / 2 - 3, w * 0.7, 2.98, 6);
    for (const sd of [-1, 1]) { k.rod('chrome', 0xcccccc, [sd * w / 2, 1, -l / 2], [sd * w / 2, 1, l / 2], 0.03); for (let z = -l / 2; z <= l / 2; z += 2) k.cyl('chrome', 0xcccccc, sd * w / 2, 0, z, 0.025, 1, { n: 4 }); }
    if (L.stage) { k.box('gloss', 0xe0e0e0, 0, 0, -10, 8, 3, 5, { taper: 0.4 }); k.box('glass', 0x334455, 0, 1.5, -7.6, 6.5, 1, 0.3); k.box(2, 0xffb060, 0, 1.7, -7.42, 5, 0.4, 0.05); }
    k.light(0, 4, 0, 0xffc890, 14, 1, { p: 40 }); k.light(0, 5, -8, 0x80a0ff, 14, 0.8, { p: 30 });
    k.cyl('steel', 0xaaaaaa, 0, 0, l / 2, 0.08, 5); k.ball(8, 0xffe0b0, 0, 5, l / 2, 0.15);
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28, r = R.range(22, 50), x = Math.cos(a) * r, z = Math.sin(a) * r; S.prop(R.pick(['sampan', 'speedboat', 'zodiac', 'junk']), x, -1.6, z, a, 0x403830); if (i % 2) S.fire(x, 0, z, 1.3); }
    raftMass(S, { x: 200, z: -700 }, 0.5);
    S.refl = null;
  },
  carrier(S, L, g) {
    S.setMood(g.ch === 61 ? 'dawn' : 'gloom', { fog: 0.0015 }); const k = S.k, R = S.rand;
    S.water = { amp: 0.8, y: -20, deep: 0x06121a, shallow: 0x14282e };
    k.box('hangar', 0x55585c, 0, -2, -40, 70, 2, 300);
    for (let z = -180; z < 100; z += 14) k.floor('matte', 0xdddddd, -8, 0.02, z, 0.6, 8);
    for (const x of [-20, 20]) k.floor('matte', 0xc8a020, x, 0.02, -40, 0.4, 290);
    k.box('steel', 0x707880, 26, 0, -30, 10, 22, 40); k.box('steel', 0x707880, 26, 22, -28, 12, 8, 26); k.box('glass', 0x223344, 26, 25, -28, 12.2, 2, 26.2); k.box(3, 0xffb050, 26, 23, -28, 12.3, 0.6, 20);
    k.cyl('steel', 0x707880, 26, 30, -30, 1, 22, { r2: 0.4 }); k.box('steel', 0x555555, 26, 44, -30, 14, 0.8, 1, { skip: '' }); k.ball('satin', 0xdddddd, 26, 33, -38, 3);
    for (let i = 0; i < 4; i++) S.prop(i % 2 ? 'heli' : 'gunship', -24, 0, -20 - i * 30, 0.6 + i, 0x404850);
    if (g.ch === 60) S.prop('gunship', -6, 0, -14, 0.8);
    for (let i = 0; i < 6; i++) { k.light(R.range(-15, 15), 8, R.range(-30, 10), 0xffd8b0, 25, 0.8, { p: 80 }); }
    k.light(2, 5, 3, 0xffe0c0, 14, 1, { p: 50 });
    S.prop('tanker', -110, -20, -60, 0); for (let i = 0; i < 5; i++) S.prop('freighter', R.range(-400, 400), -20, R.range(-600, -300), R() * 3, 0x403030);
    for (let i = 0; i < 120 * S.dens; i++) { const a = R() * 6.28, r = R.range(220, 600); S.prop(R.pick(['shanty', 'junk', 'trawler', 'houseboat']), Math.cos(a) * r, -20, Math.sin(a) * r, R() * 6, R.pick(PAINTS), 1.5); }
    crowd(S, g.ch === 61 ? 16 : 8, ['wirehead', 'guard'], g.ch === 61 ? ['cheer', 'idle', 'dazed'] : ['dazed', 'armed', 'idle'], around(9, 22), { face: [0, 0] });
  },
  lax(S, L, g) {
    S.setMood(g.ch === 69 ? 'gloom' : 'dawn', { fog: 0.004, top: '#2a3448', hor: '#8a7078' }); const k = S.k, R = S.rand; ground(S, 'hangar', 0x8a8a8a, 1200);
    for (let z = -300; z < 300; z += 20) k.floor('matte', 0xc8a020, L.hw + 10, 0.02, z, 0.4, 20);
    if (L.stage) { S.prop('airliner', -10, 0, -48, 1.2, 0x802020); S.prop('jet', 16, 0, -14, -0.8, 0x203050); for (let i = 0; i < 3; i++) S.prop('sedan', -16 - i * 3, 0, -6 + i * 5, 1.2, 0x080808); S.prop('airliner', 40, 0, -30, -2.2, 0x204080); S.prop('airliner', -45, 0, -28, 2.2, 0x806020); }
    else { S.style = { paint: 0x080808, car: 'sedan' }; for (let i = 0; i < 4; i++) S.prop('airliner', (i % 2 ? 1 : -1) * (L.hw + 40), 0, -60 + i * 45, i % 2 ? -1.4 : 1.4, R.pick([0x802020, 0x204080])); }
    k.box('fac1', 0x8090a0, 0, 0, -L.hl - 110, 400, 22, 40);
    k.cyl('concrete', 0xcccccc, 120, 0, -200, 5, 70); k.cyl('glass', 0x6688aa, 120, 70, -200, 7, 8, { r2: 10 });
    // theme building arches
    for (let i = 0; i < 2; i++) { let p = null; for (let j = 0; j <= 12; j++) { const t = j / 12, u = (t - 0.5) * 70, q = [-150 + (i ? u : 0), Math.sin(t * PI) * 40, -220 + (i ? 0 : u)]; if (p) k.rod('satin', 0xeeeeee, p, q, 1.5); p = q; } }
    k.cyl('satin', 0xdddddd, -150, 18, -220, 14, 5);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28, x = Math.cos(a) * (L.hw + 15), z = Math.sin(a) * (L.hl + 15); k.cyl('steel', 0x666666, x, 0, z, 0.3, 22); k.box(8, 0xffe8c8, x, 22, z, 3, 1, 1); k.light(x * 0.6, 10, z * 0.6, 0xffe0c0, 40, 0.8, { p: 200, at: [x, 21.5, z] }); }
    k.light(0, 8, 0, 0xffe0c0, 20, 0.6, { p: 60 });
    for (let i = 0; i < 30; i++) k.box(6, 0x3060ff, (i % 2 ? 1 : -1) * (L.hw + 4), 0, -150 + i * 10, 0.25, 0.3, 0.25);
  },
  dogyard(S) {
    S.setMood('dog'); const k = S.k, R = S.rand; ground(S, 'grass', 0xaaaaaa, 800);
    ring(S, 26, 14, 70, (x, z) => { tree(k, R, x, z, R.range(1.2, 2)); for (let i = 0; i < 3; i++) k.box(1.5, 0xffffff, x + R.range(-1.5, 1.5), R.range(2.5, 3.5), z + R.range(-1.5, 1.5), 0.4, 0.3, 0.1); });
    for (let x = -30; x <= 30; x += 0.6) k.box('satin', 0xffffff, x, 0, -12, 0.12, 1.1, 0.05);
    k.box('satin', 0xffffff, 0, 0.7, -12, 60, 0.08, 0.05);
    house(k, R, 10, -30, -0.3, { two: true });
    S.tick((dt, t, cam, fx) => { for (let i = 0; i < 5; i++) { const a = t * 0.5 + i * 1.3; fx.sprite(Math.cos(a) * 10, 4 + Math.sin(t + i) * 1.5, Math.sin(a) * 10 - 6, 0.5, 0xffffff, 2, 2); } });
  },
  liferaft(S, L, g) {
    S.setMood('overcast', { fog: 0.006 }); S.water = { amp: 0.12, y: -0.2, deep: 0x0a2028, shallow: 0x1c4048 };
    if (g.mode !== 'shoot') S.prop('liferaft', 0, -0.2, 0, 0.3, 0x808080, 1.25);
    if (g.mode !== 'shoot') { S.k.box('gloss', 0x111111, 0, 0, 0, 0.7, 0.5, 0.45); S.steam = [[3.6, 0, -1]]; }
    if (g.ch === 49 && g.mode !== 'shoot') { S.prop('trawler', 10, -0.3, -55, 1.2, 0x6a3028); for (let i = 0; i < 4; i++) S.prop(i % 2 ? 'zodiac' : 'speedboat', -25 + i * 14, -0.3, -28 - (i % 2) * 8, 0.3 * i, 0x553333); S.k.box('fabric', 0xc01010, 10, 15, -55, 3, 2, 0.05); }
    S.k.light(0, 4, 2, 0xffffff, 8, 0.5, { p: 8 }); S.seated = g.mode !== 'shoot'; S.ringR = 1.5;
  },
};

// ---------------------------------------------------------------- Metaverse
function floating(S, n, geo, cols, r0, r1, y0, y1, gain = 2) {
  const m = new THREE.InstancedMesh(geo, lit({ color: 0xffffff }, { gain: 0.9, body: 0.5, rough: 0.3, metal: 0.3, key: 'float' }), n), R = S.rand, d = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { d.push({ a: R() * 6.28, r: R.range(r0, r1), y: R.range(y0, y1), v: R.range(0.02, 0.08) * (R() < 0.5 ? 1 : -1), s: R.range(0.6, 1.4), ph: R() * 6 }); m.setColorAt(i, c.set(R.pick(cols)).multiplyScalar(gain)); }
  m.frustumCulled = false; S.add(m);
  const up = (dt, t) => { d.forEach((o, i) => { const a = o.a + t * o.v; p.set(Math.cos(a) * o.r, o.y + Math.sin(t * 0.5 + o.ph) * 0.4, Math.sin(a) * o.r); M.compose(p, q.setFromEuler(e.set(Math.sin(o.ph) * 0.4, -a + PI / 2 + t * 0.2 * o.s, 0)), s.setScalar(o.s)); m.setMatrixAt(i, M); }); m.instanceMatrix.needsUpdate = true; };
  up(0, 0); S.tick(up); return m;
}
const VIRT = {
  street(S, L, g) {
    S.setMood('meta'); const k = S.k, R = S.rand; ground(S, 'mirror', 0x0a0a10, 1200);
    const hw = L.stage ? 22 : L.hw;
    for (const sd of [-1, 1]) { for (let z = 120; z > -260; z -= 30) metaTower(k, R, sd * (hw + 8), z, sd > 0 ? -PI / 2 : PI / 2); for (let z = 100; z > -400; z -= 70) metaTower(k, R, sd * (hw + 90), z, sd > 0 ? -PI / 2 : PI / 2, 2.2); k.box(3, 0x6040ff, sd * hw, 0, -60, 0.2, 0.03, 400); }
    k.box('gloss', 0x303040, -hw + 6, 12, -80, 1.5, 1, 500, { skip: '' }); k.box(3, 0x40c0ff, -hw + 6, 11.9, -80, 0.3, 0.1, 500);
    for (let z = 100; z > -300; z -= 40) k.box('gloss', 0x303040, -hw + 6, 0, z, 1, 12, 1);
    const cars = [0, 1, 2].map(() => S.live('monorail', 0, 13, 0, 0, 0x40c0ff));
    S.tick((dt, t) => cars.forEach((c, i) => c.obj.position.set(-hw + 6, 13, 150 - ((t * 30 + i * -27 + 600) % 450))));
    if (g.p.goal === 'blacksun') blackSun(k, 0, -L.hl - 30, 0);
    else if (!L.stage && g.ch === 3) { // Hiro's house
      k.at(hw - 2, 0, L.hl - 6, -PI / 2, () => { k.box('panel', 0xffffff, 0, 0, -6, 16, 5, 10); k.hip('roof', 0x404858, 0, 5, -6, 20, 3.5, 14, 5); k.box('panel', 0xffffff, 0, 7, -6, 9, 3, 6); k.hip('roof', 0x404858, 0, 10, -6, 12, 3, 9, 4); for (let x = -6; x <= 6; x += 3) k.panel(1.5, 0xffc890, x, 0.8, -0.98, 2.2, 3); k.light(0, 3, 3, 0xffb070, 16, 1.2); });
    }
    if (L.stage) { k.light(2, 4, 3, 0xc0b0ff, 12, 1, { p: 30 }); k.light(-4, 3, -3, 0xff40a0, 10, 1, { p: 20 }); }
    floating(S, Math.round(40 * S.dens), new THREE.OctahedronGeometry(0.8), NEON, 30, 120, 15, 80, 2);
    S.style = { meta: true };
    crowd(S, L.stage ? 12 : 26, ['civ', 'civ2', 'suit', 'clint', 'civ3'], ['idle', 'talk', 'idle2', 'crossed', 'cheer'], L.stage ? around(7, 20) : inL(L), { wander: !L.stage, meta: true });
  },
  door(S, L, g) {
    S.setMood('meta'); const k = S.k, R = S.rand; ground(S, 'mirror', 0x0a0a10, 800);
    blackSun(k, 0, -32, 0);
    for (let i = 0; i < 12; i++) { const a = 0.9 + i / 11 * 4.5, x = Math.sin(a) * 70, z = -Math.cos(a) * 70; metaTower(k, R, x, z, faceIn(x, z), 1.3); }
    k.light(3, 4, 3, 0xb0a0ff, 12, 1, { p: 30 });
    crowd(S, 18, ['civ', 'civ2', 'suit', 'clint'], ['cheer', 'idle', 'talk', 'dance'], R => [(R() < 0.5 ? -1 : 1) * R.range(5, 18), R.range(3, 14)], { face: [0, -8], meta: true });
  },
  blacksun(S, L, g) {
    S.setMood('club'); const k = S.k, R = S.rand, duel = g.mode === 'duel';
    const off = L.stage ? (duel ? 17 : 16) : 0; // shift the hall so the stage sits in a quadrant
    k.push(off * 0.7, 0, -off);
    k.floor('mirror', 0x08080a, 0, 0, 0, 90, 90);
    for (let i = 0; i < 4; i++) k.at(0, 0, 0, i * PI / 2, () => { k.quad('matte', 0x0e0e12, [40, 0, -40], [-40, 0, -40], [-22, 26, -22], [22, 26, -22]); k.rod(3, NEON[i], [-40, 0.1, -39.8], [40, 0.1, -39.8], 0.06); k.rod(2, 0x6050ff, [40, 0, -40], [22, 26, -22], 0.08); });
    k.ceil('matte', 0x050506, 0, 26, 0, 46, 46);
    // the bar
    k.cyl('gloss', 0x101014, 0, 0, 0, 7, 1.15, { n: 40 }); k.cyl(4, 0xff6020, 0, 1.0, 0, 7.05, 0.06, { n: 40, open: true }); k.cyl(3, 0xff6020, 0, 0.02, 0, 7.1, 0.05, { n: 40, open: true });
    k.cyl('gloss', 0x15151a, 0, 0, 0, 3, 5, { n: 24 }); for (let y = 1.5; y < 5; y += 0.8) k.cyl(2.5, y > 3 ? 0xff8030 : 0x8060ff, 0, y, 0, 3.05, 0.12, { n: 24, open: true });
    k.ball('matte', 0x000000, 0, 13, 0, 6, { n: 32 });
    k.geo(5, 0xff7030, new THREE.TorusGeometry(6.6, 0.08, 6, 64), 0, 13, 0, { rx: 1.2 }); k.geo(3, 0xffa060, new THREE.TorusGeometry(7.4, 0.04, 6, 64), 0, 13, 0, { rx: 1.4, ry: 0.5 });
    for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; k.light(Math.cos(a) * 10, 5, Math.sin(a) * 10, 0xff7040, 18, 1.2, { p: 60 }); }
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { k.light(x * 18, 6, z * 18, quadCol(x, z), 22, 1, { p: 70 }); k.box(3, quadCol(x, z), x * 20, 0.01, 0, 20, 0.02, 0.08); k.box(3, quadCol(x, z), 0, 0.01, z * 20, 0.08, 0.02, 20); for (let j = 0; j < 5; j++) k.cyl(3, quadCol(x, z), x * (10 + j * 4), 8 + (j % 2) * 2, z * (26 - j * 4), 0.05, 6, { n: 5 }); }
    // Sushi K's rising sun
    for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; k.rod(3, 0xff6a10, [18 + Math.cos(a) * 1.5, 6 + Math.sin(a) * 1.5, -24], [18 + Math.cos(a) * 7, 6 + Math.sin(a) * 7, -24], 0.12, 4); }
    if (L.stage) for (let i = 0; i < 40; i++) { const x = R.range(-30, 30), z = R.range(-30, 30), w = k.world(x, 0, z); if (Math.hypot(x, z) > 10 && Math.hypot(w.x, w.z) > (duel ? 10 : 4)) S.prop('rtable', w.x, 0.05, w.z, 0, quadCol(x, z), 1.3); }
    k.pop();
    const cx = off * 0.7, cz = -off;
    S.tick((dt, t, cam, fx) => { fx.sprite(cx, 13, cz, 16, 0xff5010, 0.35); for (let i = 0; i < 4; i++) { const a = t * 0.2 + i * 1.57; fx.beam(cx + Math.cos(a) * 20, 24, cz + Math.sin(a) * 20, cx + Math.cos(a + 1) * 12, 0, cz + Math.sin(a + 1) * 12, 1.5, NEON[i], 0.12, 2); } });
    if (L.stage) { k.light(2.5, 4, 2.5, 0xffd8c0, 12, 1, { p: duel ? 60 : 25 }); k.light(-3, 3, -3, 0x8060ff, 10, 1, { p: 25 }); if (!duel && g.p.cast !== 'none') { S.prop('rtable', 0, 0.05, -1.6, 0, 0x30c0ff, 1.1); } }
    if (duel) { k.geo(3, 0xff5020, new THREE.RingGeometry(7.2, 7.35, 64), 0, 0.02, 0, { rx: -PI / 2 }); }
    crowd(S, L.stage ? 14 : 24, ['suit', 'civ2', 'clint', 'civ3', 'civ'], duel ? ['cheer', 'idle', 'crossed'] : ['talk', 'idle', 'talk2', 'crossed', 'listen'], duel ? around(9.5, 15) : L.stage ? around(5, 16) : inL(L), duel ? { face: [0, 0], meta: true } : { meta: true });
    S.bounds = [-60, -70, 70, 60];
  },
  babel(S) {
    S.setMood('void', { fog: 0.01, hor: '#0a0c18', exp: 1.5, neon: 0 }); const k = S.k;
    k.cyl('satin', 0x14141c, 0, -0.2, 0, 14, 0.2, { n: 48 }); S.refl = null; k.geo(3, 0xc8a060, new THREE.RingGeometry(13.8, 14, 64), 0, 0.02, 0, { rx: -PI / 2 });
    floating(S, Math.round(900 * S.dens), new THREE.PlaneGeometry(0.3, 0.2), [0xffffff, 0xc8d8ff, 0xffe8c8, 0x8090c0], 5, 40, 0.5, 22, 0.9).material.side = THREE.DoubleSide;
    // three artifacts: clay envelope, Hammurabi stele, asherah
    const ped = (x, z) => { k.cyl('marble', 0x555555, x, 0, z, 0.6, 1, { n: 20 }); k.light(x, 4, z + 1.5, 0xffd8a0, 8, 1.2, { p: 30 }); };
    ped(-4, -5); S.prop('tablet', -4, 1.5, -5, 0.3, 0x808080, 2.2);
    k.cyl('rock', 0x303034, 0, 0, -8, 0.7, 3.2, { r2: 0.5, n: 14 }); k.ball('rock', 0x303034, 0, 3.2, -8, 0.5, { sy: 0.8 }); for (let y = 0.5; y < 2.4; y += 0.12) k.cyl(0.8, 0xc8a060, 0, y, -8, 0.69 - y * 0.06, 0.015, { n: 14, open: true }); k.light(0, 5, -5.5, 0xffd8a0, 9, 1.2, { p: 40 });
    ped(4, -5); k.cyl('bark', 0xc0a080, 4, 1, -5, 0.18, 2.6, { r2: 0.12 }); let p = null; for (let i = 0; i <= 40; i++) { const t = i / 40, q = [4 + Math.cos(t * 18) * 0.24, 1.2 + t * 2.2, -5 + Math.sin(t * 18) * 0.24]; if (p) k.rod('metal', 0xc8a040, p, q, 0.04, 5); p = q; }
    k.light(0, 4, 4, 0xa0b0ff, 12, 0.8, { p: 20 });
  },
  flatland(S) {
    S.setMood('void', { neon: 0 }); const k = S.k; ground(S, 'satin', 0x020403, 400);
    for (let i = -40; i <= 40; i += 2) { k.box(1.2, 0x20ff60, i, 0, 0, 0.02, 0.01, 80); k.box(1.2, 0x20ff60, 0, 0, i, 80, 0.01, 0.02); }
    floating(S, Math.round(500 * S.dens), new THREE.BoxGeometry(0.08, 0.3, 0.08), [0x20ff60, 0x80ffa0, 0x108040], 4, 40, 0, 20, 1.5);
  },
  rifeland(S, L) {
    S.setMood('club', { fog: 0.008, hor: '#080c20', top: '#04060c', sunK: 1.6, amb: 1 }); const k = S.k, R = S.rand;
    k.floor('mirror', 0x101018, 0, 0, 0, L.w + 40, L.l + 40);
    for (let x = -L.hw; x <= L.hw; x += 5) k.box(1, 0x2040ff, x, 0, 0, 0.05, 0.01, L.l);
    for (let z = -L.hl; z <= L.hl; z += 5) k.box(1, 0x2040ff, 0, 0, z, L.w, 0.01, 0.05);
    for (let i = 0; i < 26; i++) { // fibre
      const c = i % 2 ? 0xff2010 : 0x2060ff; let p = [R.range(-40, 40), R.range(8, 30), R.range(-70, 70)];
      for (let j = 0; j < 8; j++) { const q = [p[0] + R.range(-15, 15), Math.max(6, p[1] + R.range(-6, 6)), p[2] + R.range(-15, 15)]; k.rod(c === 0xff2010 ? 3 : 1.5, c, p, q, c === 0xff2010 ? 0.08 : 0.2, 5); p = q; }
    }
    for (let i = 0; i < 8; i++) { const x = (i % 2 ? 1 : -1) * (L.hw + 6), z = -L.hl + i * 14; for (let j = 0; j < 30; j++) { const a = j * 0.5; k.ball('gloss', [0xff2010, 0x1040ff, 0xffc010][i % 3], x + Math.cos(a) * 2, j * 0.8, z + Math.sin(a) * 2, 0.6); } }
    for (const sd of [-1, 1]) k.box('gloss', 0x05050a, sd * (L.hw + 14), 0, 0, 1, 60, L.l + 40);
    k.box('gloss', 0x05050a, 0, 0, -L.hl - 14, L.w + 30, 60, 1); k.box('gloss', 0x05050a, 0, 0, L.hl + 14, L.w + 30, 60, 1);
    for (let z = -L.hl; z < L.hl; z += 20) k.light(0, 10, z, 0x8090ff, 30, 0.8, { p: 120 });
    if (L.exit) { S.prop('chopper', L.exit.x + 4, 0, L.exit.z - 5, 1); S.prop('egg', L.exit.x + 4, 2.2, L.exit.z - 4); k.light(L.exit.x + 4, 3, L.exit.z - 4, 0x2060ff, 16, 2, { p: 80 }); }
  },
  arena(S, L, g) {
    S.setMood('meta', { fog: 0.002 }); const k = S.k, R = S.rand;
    k.cyl('mirror', 0x101018, 0, -1, 0, 16, 1, { n: 48 }); k.geo(4, 0x40a0ff, new THREE.RingGeometry(15.6, 16, 64), 0, 0.02, 0, { rx: -PI / 2 }); k.geo(2, 0xff4060, new THREE.RingGeometry(8.3, 8.45, 64), 0, 0.02, 0, { rx: -PI / 2 });
    for (let i = 0; i < 14; i++) { const r = 30 + i * 9; k.geo('matte', 0x14141c, new THREE.CylinderGeometry(r + 9, r, 5, 48, 1, true), 0, i * 5 - 2, 0, { sx: -1 }); k.geo(1.5, NEON[i % 7], new THREE.TorusGeometry(r, 0.15, 4, 64), 0, i * 5 - 4.5, 0, { rx: PI / 2 }); }
    // the audience as a field of lights
    const n = Math.round(5000 * S.dens), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
    for (let i = 0; i < n; i++) { const t = R(), r = 32 + t * 120, a = R() * 6.28; pos.set([Math.cos(a) * r, (r - 30) / 9 * 5 - 3 + R(), Math.sin(a) * r], i * 3); c.setHSL(R(), 0.6, 0.6); col.set([c.r, c.g, c.b], i * 3); }
    const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    S.add(new THREE.Points(pg, new THREE.PointsMaterial({ size: 0.9, vertexColors: true, fog: false })));
    sign(k, g.mode === 'puzzle' ? 'ad' : 'm7', 0, 30, -70, 60, 0, { gain: 2.5, anim: true });
    if (g.mode !== 'puzzle') S.prop('egg', 0, 9, -13, 0, 0x808080, 2.5);
    k.light(0, 8, 0, 0xc0d0ff, 24, 1.2, { p: 150 }); k.light(8, 5, -6, 0xff4060, 16, 1, { p: 60 }); k.light(-8, 5, 6, 0x4080ff, 16, 1, { p: 60 });
    S.tick((dt, t, cam, fx) => { if (g.mode !== 'puzzle') fx.sprite(0, 9, -13, 8, 0x2060ff, 0.8); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + t * 0.1; fx.beam(Math.cos(a) * 16, 0, Math.sin(a) * 16, Math.cos(a + Math.sin(t * 0.7 + i) * 0.5) * 60, 120, Math.sin(a + Math.sin(t * 0.7 + i) * 0.5) * 60, 2.5, NEON[i % 7], 0.3, 2); } });
    floating(S, 30, new THREE.IcosahedronGeometry(3, 0), NEON, 50, 110, 40, 100, 1.5);
    S.refl = 0;
  },
};

// ---------------------------------------------------------------- interiors
function pipes(k, w, l, h, n = 4) { for (let i = 0; i < n; i++) { const x = -w / 2 + 0.4 + (i * 0.37 % 1) * 0.8 + (i % 2) * (w - 1.6); k.rod(i % 2 ? 'rust' : 'steel', 0x999999, [x, h - 0.3 - (i >> 1) * 0.3, -l / 2], [x, h - 0.3 - (i >> 1) * 0.3, l / 2], 0.08 + (i % 3) * 0.04, 8); } }
function ribs(k, w, l, h, gap = 3, c = 0x777777) { for (let z = -l / 2 + gap / 2; z < l / 2; z += gap) { for (const s of [-1, 1]) k.box('steel', c, s * (w / 2 - 0.1), 0, z, 0.25, h, 0.3); k.box('steel', c, 0, h - 0.3, z, w, 0.3, 0.3, { skip: '' }); } }
function screens(k, R, x, y, z, ry, n = 3, m = 2, c = 0x40a0ff) { k.at(x, y, z, ry, () => { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const px = (i - (n - 1) / 2) * 1.3; k.box('satin', 0x111111, px, j * 0.85, 0, 1.25, 0.8, 0.1, { skip: '' }); k.panel(1.2, R() < 0.2 ? 0xff5030 : c, px, j * 0.85 + 0.05, 0.06, 1.12, 0.7); for (let b = 0; b < 4; b++) k.panel(3, 0xc0e0ff, px - 0.2 + R() * 0.2, j * 0.85 + 0.15 + b * 0.14, 0.065, R.range(0.2, 0.6), 0.04); } }); }
function bulb(S, x, y, z, c = 0xffc080, p = 20, top = y + 1) { S.k.rod('matte', 0x111111, [x, y, z], [x, top, z], 0.01, 3); S.k.ball(8, c, x, y, z, 0.07); S.k.cyl('metal', 0x333333, x, y + 0.03, z, 0.25, 0.18, { r2: 0.05, open: true }); S.k.light(x, y - 0.3, z, c, 9, 1.2, { p }); }
function key(S, c = 0xffe0c8, p = 18) { S.k.light(2.2, 2.8, 2.4, c, 8, 0.8, { p }); S.k.light(-2.5, 2.4, -2, 0x90b0ff, 7, 0.6, { p: p * 0.6 }); }

const IN = {
  ustorit(S, L, g) {
    const k = S.k, R = S.rand;
    if (g.mode === 'duel' || g.p.chopper) { // the lot outside
      S.setMood('night'); ground(S, 'asphalt', 0x999999);
      for (const [x, z, ry] of [[0, -12, 0], [-16, 4, PI / 2], [16, 4, -PI / 2]]) k.at(x, 0, z, ry, () => { k.box('corrugated', 0xb0b0b0, 0, 0, -5, 44, 4, 10); for (let i = -18; i <= 18; i += 4.5) { k.panel('shutter', 0xe87020, i, 0, 0.03, 3.4, 3); } k.box(5, 0xfff0d0, 0, 3.6, 0.2, 0.6, 0.2, 0.3); k.light(0, 4, 3, 0xffe0c0, 16, 1.2, { p: 60 }); k.light(-12, 4, 3, 0xffe0c0, 14, 1); k.light(12, 4, 3, 0xffe0c0, 14, 1); });
      sign(k, 'ustor', 0, 4.2, -12, 8, 0, { gain: 2 }); k.light(0, 6, 2, 0xffd8b0, 14, 1, { p: 50 }); skyline(S, 16); S.prop('van', 9, 0, -8, 0.4, 0x8a8a80);
      return;
    }
    S.setMood('dim', { exp: 1.7, fog: 0.01 }); const w = 9, l = 12, h = 3.6;
    room(k, w, l, h, { wall: 'corrugated', wc: 0x9a9a98, floor: 'floor', fc: 0x999999, ceil: 'corrugated', cc: 0x777777, open: 's' });
    k.box('shutter', 0xe87020, 0, 2.7, l / 2, w, 0.9, 0.15, { skip: '' });
    k.floor('asphalt', 0x888888, 0, -0.01, l / 2 + 30, 100, 60); k.panel(1.6, 0xff6a30, 0, -5, l / 2 + 60, 200, 40, PI); k.panel(0.8, 0x803060, 0, 12, l / 2 + 59, 200, 40, PI);
    for (let i = 0; i < 12; i++) k.box('matte', 0x080608, -50 + i * 9, 0, l / 2 + 55, 7, R.range(3, 12), 2);
    k.light(0, 2, l / 2 + 1, 0xff7040, 14, 1.6, { p: 60 });
    bulb(S, -1, 2.8, -1, 0xffd0a0, 14, h); k.light(-1.5, 1.2, -0.5, 0x4080ff, 4, 1, { p: 4 });
    if (L.stage) { for (const [kind, x, z, bw, d, bh] of [['table', -2.5, -3, 1.8, 1.1, 0.6], ['futon', 3.2, -3.5, 1.5, 2.1, 0.25], ['crate', -3.6, -4.8, 1, 1, 1], ['amp', 3.6, -0.5, 1, 0.5, 1]]) block(S, { kind, x, z, w: bw, d, h: bh, r: 0.3 }, { low: true }); S.prop('computer', -2.5, 0.6, -3, 0.3); }
    else { S.prop('computer', -1.2, 0.6, -1.1, 0.2); k.cyl('gloss', 0x603010, -2, 0.6, -0.8, 0.035, 0.24); }
    S.style = { low: true }; S.indoors = [w / 2, l / 2 + 2, h];
    for (let i = 0; i < 6; i++) k.box('matte', 0x777066, R.range(-4, 4), 0, R.range(-5.5, -5), 0.5, R.range(0.3, 0.8), 0.5, { ry: R() });
  },
  corridor(S, L) {
    S.setMood('dim'); const k = S.k, R = S.rand; room(k, L.w, L.l, 3.4, { wall: 'corrugated', wc: 0x999999, ceil: 'concrete', cc: 0x666666 });
    for (let z = -L.hl + 3; z < L.hl - 2; z += 4) for (const s of [-1, 1]) k.panel('shutter', R() < 0.8 ? 0xd86a20 : 0x888888, s * (L.hw - 0.02), 0, z, 3.2, 2.8, -s * PI / 2);
    for (let z = -L.hl + 5; z < L.hl; z += 10) lampPanel(k, 0, 3.4, z, 0xd0ffe8, { w: 0.3, d: 1.6, r: 10, p: 16 });
    for (let i = 0; i < 30; i++) k.box('matte', R.pick([0x888070, 0x553322, 0xaa2222]), R.range(-3.8, 3.8), 0, R.range(-L.hl, L.hl), 0.15, 0.03, 0.2, { ry: R() * 3 });
  },
  clink(S) {
    S.setMood('dim', { exp: 1.8 }); const k = S.k; room(k, 7, 7, 2.8, { wall: 'block', wc: 0x8a8a80, floor: 'floor', fc: 0x777777, ceil: 'concrete', cc: 0x555555 });
    pipes(k, 7, 7, 2.8, 6); k.cyl('steel', 0x8899aa, -1.2, 0, -3.3, 0.05, 2.8); k.cyl('rust', 0xffffff, 2.5, 0, -2.8, 0.4, 1.6);
    k.panel(2, 0x6080ff, 1, 2, -3.48, 1.4, 0.5); for (let i = 0; i < 6; i++) k.box('metal', 0x222222, 0.4 + i * 0.24, 2, -3.45, 0.03, 0.5, 0.03);
    k.light(1, 2, -2.5, 0x5070ff, 8, 1.5, { p: 14 }); bulb(S, -0.5, 2.4, 0.5, 0xffb070, 8, 2.8); k.light(1, 1.5, 1, 0x40ff80, 4, 0.5, { p: 2 });
    S.prop('plank', 2.2, 0.5, -1, 0.4, 0x808080, 1, { rx: -1.3 }); crateS(k, -2.6, 0, 1.5, 0.9); crateS(k, -2.7, 0, -2, 1);
    S.indoors = [3.5, 3.5, 2.8];
  },
  copcar(S) {
    S.setMood('night', { inside: 1 }); const k = S.k, R = S.rand;
    k.box('fabric', 0x2a2a2e, 0, -0.6, -0.2, 2.4, 0.1, 4.8); k.box('fabric', 0x3a3a40, 0, 1.25, -0.2, 2.4, 0.08, 4.4, { skip: '' });
    for (const s of [-1, 1]) { k.box('satin', 0x1c1c20, s * 1.2, -0.6, -0.2, 0.1, 1.1, 4.8); for (const z of [-2.3, -0.5, 1.2]) k.box('satin', 0x1c1c20, s * 1.18, 0.5, z, 0.08, 0.8, 0.14); k.box('satin', 0x26262a, s * 0.5, -0.5, -0.72, 0.7, 1.0, 0.14); }
    k.box('satin', 0x26262a, 0, -0.5, 1.3, 2.2, 1.2, 0.2); k.box('satin', 0x26262a, 0, -0.5, 0.95, 2.2, 0.42, 0.6); for (const s of [-1, 1]) k.box('satin', 0x26262a, s * 0.5, -0.5, -1.0, 0.7, 0.42, 0.5); k.box('satin', 0x151518, 0, -0.2, -2.2, 2.3, 0.6, 0.5, { skip: '' }); k.panel(2, 0x40c0ff, 0, 0.15, -1.94, 0.4, 0.2);
    for (let x = -1.1; x <= 1.1; x += 0.3) k.box('metal', 0x555555, x, 0.75, -0.55, 0.012, 0.5, 0.012);
    // passing city
    const g = new THREE.Group(), M = new THREE.InstancedMesh(new THREE.BoxGeometry(0.3, 0.3, 6), lit({}, { key: 'streak' }), 80), m4 = new THREE.Matrix4(), c = new THREE.Color();
    const st = Array.from({ length: 80 }, (_, i) => { M.setColorAt(i, c.set(R.pick([...NEON, 0xffc080, 0xffffff])).multiplyScalar(3)); return [(i % 2 ? 1 : -1) * R.range(6, 25), R.range(-0.5, 8), R.range(-80, 80)]; });
    M.frustumCulled = false; g.add(M); S.add(g);
    S.tick(dt => { st.forEach((p, i) => { p[2] += dt * 30; if (p[2] > 80) p[2] -= 160; M.setMatrixAt(i, m4.makeTranslation(p[0], p[1], p[2])); }); M.instanceMatrix.needsUpdate = true; });
    k.floor('asphalt', 0x666666, 0, -1, 0, 200, 300);
    k.light(0, 1, 0.3, 0xffb080, 4, 1, { p: 3 }); k.light(0.8, 0.8, -1.5, 0x4080ff, 4, 1, { p: 3 });
    S.car = true; S.refl = null;
  },
  office(S, L, g) {
    S.setMood('warm', { top: '#3a3028', hor: '#6a5840', exp: 1.25, amb: 1 }); const k = S.k, R = S.rand, w = 10, l = 9, h = 3.4;
    room(k, w, l, h, { wall: 'stucco', wc: 0xd8ccb0, floor: 'tatami', fc: 0xffffff, ceil: 'wood', cc: 0x8a6a50, open: 'n' });
    // shoji screens, the middle pair open onto a garden
    for (let i = 0; i < 8; i++) { const x = -w / 2 + (i + 0.5) * 1.25; if (i === 3 || i === 4) continue; k.panel(1.3, 0xffe8c8, x, 0, -l / 2, 1.25, 2.6); for (let a = 0; a <= 4; a++) k.box('walnut', 0x553322, x - 0.62 + a * 0.31, 0, -l / 2 + 0.02, 0.03, 2.6, 0.03); for (let y = 0; y <= 2.6; y += 0.43) k.box('walnut', 0x553322, x, y, -l / 2 + 0.02, 1.25, 0.03, 0.03); }
    k.box('walnut', 0x664433, 0, 2.6, -l / 2, w, 0.8, 0.2, { skip: '' });
    for (let x = -w / 2; x <= w / 2; x += 2.5) { k.box('walnut', 0x553322, x, 0, l / 2 - 0.05, 0.15, h, 0.15); k.box('walnut', 0x553322, x, h - 0.2, 0, 0.15, 0.2, l, { skip: '' }); }
    k.floor('grass', 0x90b080, 0, -0.3, -l / 2 - 15, 50, 30); k.box('wood', 0xa08060, 0, -0.3, -l / 2 - 0.8, w, 0.28, 1.6);
    k.box('gloss', 0x2a4a50, 0, -0.3, -l / 2 - 6, 50, 0.04, 2.5);
    k.night = false; for (let i = 0; i < 14; i++) { const x = R.range(-14, 14), z = -l / 2 - R.range(8, 22); if (i % 3) tree(k, R, x, z, R.range(0.8, 1.3), -0.3, i % 4 === 1 ? 0xffb0c0 : 0xffffff); else rock(k, R, x, -0.3, -l / 2 - R.range(3, 8), R.range(0.4, 1)); }
    for (let i = 0; i < 40; i++) k.cyl('satin', 0x5a7a30, R.range(-16, 16), -0.3, -l / 2 - R.range(20, 26), 0.08, 9, { n: 5 });
    k.panel(1.4, 0xcfe0e8, 0, -2, -l / 2 - 30, 90, 40); k.night = true;
    k.cyl('concrete', 0x999999, 3, -0.3, -l / 2 - 3.5, 0.2, 1); k.box(3, 0xffc070, 3, 0.7, -l / 2 - 3.5, 0.3, 0.3, 0.3); k.hip('concrete', 0x888888, 3, 1, -l / 2 - 3.5, 0.8, 0.3, 0.8);
    // low desk
    k.box('walnut', 0x8a4030, 0, 0.38, -1.2, 2.6, 0.08, 1.1, { skip: '' }); for (const s of [-1, 1]) k.box('walnut', 0x6a3020, s * 1.1, 0, -1.2, 0.1, 0.38, 0.9);
    S.desk = -1.2; for (let i = 0; i < 12; i++) k.box(1.5, 0x80c0ff, -0.9 + (i % 3) * 0.2, 0.46 + (i / 3 | 0) * 0.012, -1.3, 0.14, 0.008, 0.1);
    shelf(k, R, -w / 2 + 0.25, 0, PI / 2, 3, 2.2); k.panel('fabric', 0xe8e0d0, w / 2 - 0.02, 0.8, -0.5, 0.8, 1.8, -PI / 2); k.box('satin', 0x111111, w / 2 - 0.04, 1.3, -0.5, 0.02, 0.9, 0.12);
    for (const s of [-1, 1]) { k.box(2.5, 0xffc890, s * 3.8, 0, -3.4, 0.4, 1.1, 0.4); k.light(s * 3.5, 1.2, -3, 0xffb880, 8, 1.2, { p: 12 }); }
    k.light(0, 2.5, -3.5, 0xfff0e0, 10, 1, { p: 20 }); key(S, 0xffe8d0, 10);
    S.globe = g.p.kind === 'earth' ? [0, 1.6, -0.5] : [1.0, 1.05, -1.3]; S.indoors = [w / 2, l / 2, h]; S.refl = null;
  },
  sicilia(S, L, g) {
    S.setMood('warm'); const k = S.k, R = S.rand, w = 10, l = 10, h = 3.6;
    room(k, w, l, h, { wall: 'stucco', wc: 0xc89870, floor: 'marble', fc: 0xd8c8b0, ceil: 'stucco', cc: 0xd8c0a0 });
    for (const s of [-1, 1]) { k.box('panel', 0xffffff, s * (w / 2 - 0.03), 0, 0, 0.06, 1.2, l); k.box('panel', 0xffffff, 0, 0, s * (l / 2 - 0.03), w, 1.2, 0.06); }
    for (const x of [-2.5, 2.5]) { k.panel(1.8, 0xfff0d0, x, 1.3, -l / 2 + 0.02, 1.6, 1.9); for (let y = 1.3; y < 3.2; y += 0.12) k.box('walnut', 0x664422, x, y, -l / 2 + 0.05, 1.6, 0.03, 0.03); k.light(x, 2.2, -3.5, 0xffe0b0, 8, 1, { p: 15 }); }
    k.box('walnut', 0x7a4a30, 0, 0, -2.6, 2.4, 0.78, 1.1); if (g.mode === 'puzzle') S.prop('computer', 0, 0.79, -2.6, 0, 0x808080, 1.5); k.box('satin', 0x1a3a2a, 0, 0.78, -2.6, 1, 0.01, 0.6); k.cyl('chrome', 0xdddddd, 0.8, 0.78, -2.7, 0.15, 0.4); k.cyl('satin', 0xffffff, -0.5, 0.79, -2.4, 0.04, 0.07);
    S.prop('sofa', -4, 0, 0.5, PI / 2, 0x5a2a1a); S.prop('sofa', 4, 0, 0.5, -PI / 2, 0x5a2a1a); shelf(k, R, 4.75, -3, -PI / 2, 2.4, 2.4);
    sign(k, 'enzo', -4.95, 1.6, -2.8, 2.2, PI / 2, { gain: 0.8 }); k.floor('carpet', 0x8a2a20, 0, 0.01, 0.5, 4, 3);
    bulb(S, 0, 3, 0, 0xffc890, 25, h); key(S); S.indoors = [5, 5, h];
  },
  truck(S, L, g) {
    S.setMood('cold'); const k = S.k, R = S.rand, w = 3.6, l = 10, h = 3;
    room(k, w, l, h, { wall: 'steel', wc: 0x8a9098, floor: 'plate', fc: 0x888888, ceil: 'steel', cc: 0x666666 }); ribs(k, w, l, h, 1.5);
    if (g.p.kind === 'resist') { S.setMood('dim'); for (let i = 0; i < 6; i++) k.box('fabric', 0x55504a, (i % 2 ? 1 : -1) * 1.2, 0, -4 + i * 1.4, 0.8, 0.2, 1.2); bulb(S, 0, 2.6, 0, 0xff9060, 8, h); }
    else {
      for (const s of [-1, 1]) { k.box('steel', 0xaaaaaa, s * 1.45, 0, -1, 0.6, 0.9, 6); screens(k, R, s * 1.72, 1.2, -1.5, -s * PI / 2, 3, 1, g.ch === 32 ? 0xff6040 : 0x40c0ff); }
      k.cyl('chrome', 0xcccccc, 0, 0, -4, 0.7, 2.4, { n: 20 }); k.cyl(4, 0x60c0ff, 0, 1, -4, 0.72, 0.5, { n: 20, open: true }); S.steam = [[0, 0.2, -3.2]];
      for (let z = -3; z <= 3; z += 3) lampPanel(k, 0, h, z, 0xd8ecff, { w: 0.4, d: 1.5, r: 6, p: 8 });
      k.light(0, 1.5, -3, 0x60c0ff, 5, 1, { p: 8 });
    }
    S.indoors = [w / 2, l / 2, h]; S.axis = 'z';
  },
  hospital(S) {
    S.setMood('cold', { exp: 1.3 }); const k = S.k, R = S.rand; room(k, 7, 8, 3, { wall: 'stucco', wc: 0xb8c8c0, floor: 'tile', fc: 0xbbbbbb });
    S.prop('bed', 0.8, 0, -2.2, 0, 0x808080, 1.1); S.bed = [0.8, 0.82, -1.9];
    k.cyl('chrome', 0xcccccc, 2, 0, -3, 0.02, 2); k.box('satin', 0xdddddd, -0.4, 1.2, -3.4, 0.6, 0.45, 0.3, { skip: '' }); k.panel(2, 0x20ff80, -0.4, 1.25, -3.24, 0.5, 0.33); k.cyl('steel', 0x888888, -0.4, 0, -3.4, 0.03, 1.2);
    k.box('fabric', 0x80a8b0, 2.6, 0.3, -1.5, 0.05, 2.4, 3.5); k.panel(1, 0x6080c0, -1.8, 1, -3.98, 2, 1.4);
    lampPanel(k, 0, 3, -1.5, 0xe0f0ff, { r: 8, p: 14 }); k.light(-0.4, 1.4, -3, 0x20ff80, 3, 1, { p: 3 }); key(S, 0xe0f0ff, 8); S.indoors = [3.5, 4, 3];
  },
  villa(S, L) {
    S.setMood('warm', { exp: 1.3 }); const k = S.k, R = S.rand; room(k, L.w, L.l, 4, { wall: 'stucco', wc: 0xd8ccb8, floor: 'wood', fc: 0xd0b090, ceil: 'stucco', cc: 0xcccccc });
    for (let z = -L.hl + 4; z < L.hl; z += 6) { k.panel(1.5, 0x304878, -L.hw + 0.02, 0.6, z, 4, 2.8, PI / 2); for (let i = 0; i < 20; i++) k.box(4, R.pick([0xffc070, 0xffffff, 0xff8040]), -L.hw + 0.04, R.range(0.7, 1.6), z + R.range(-1.9, 1.9), 0.01, 0.03, 0.03); }
    lamps(S, L.w, L.l, 4, 0xffd0a0, 7.5, { r: 11, p: 22 });
    for (let i = 0; i < 5; i++) k.floor('carpet', R.pick([0x7a3a30, 0x3a4a6a, 0x8a7a60]), R.range(-6, 6), 0.01, -10 + i * 5, 4, 3);
    screens(k, R, 4, 1.2, -L.hl + 0.1, 0, 4, 2, 0xaaaaaa);
    for (let i = 0; i < 6; i++) { k.cyl('concrete', 0x8a5a40, L.hw - 0.8, 0, -12 + i * 5, 0.35, 0.6); bush(k, R, L.hw - 0.8, -12 + i * 5, 1, 0.5); }
  },
  church(S) {
    S.setMood('warm', { hor: '#4a4060' }); const k = S.k, R = S.rand, w = 12, l = 16, h = 5;
    room(k, w, l, h, { wall: 'stucco', wc: 0xc8b8d8, floor: 'carpet', fc: 0x6a3a6a, ceil: 'ceiling' });
    k.box('carpet', 0x8a2a3a, 0, 0, -6, 8, 0.4, 4); k.box('wood', 0xc09060, 0, 0.4, -5, 1.6, 1.1, 0.7);
    [[0xffd040, -2.4], [0xffffff, 0], [0x60a0ff, 2.4]].forEach(([c, x], i) => { const y = i === 1 ? 2 : 1.4; k.box('metal', 0xc8a040, x, y - 0.1, -7.95, 2, 2.8, 0.1); k.panel(2.2, c, x, y, -7.88, 1.8, 2.6); k.cyl('matte', 0x201810, x, y + 0.2, -7.85, 0.5, 1.3, { r2: 0.25, sz: 0.1 }); k.ball('matte', 0x201810, x, y + 1.85, -7.85, 0.3); k.light(x, y + 1, -6.5, c, 9, 1, { p: 15 }); });
    for (let r = 0; r < 4; r++) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) S.prop('chair', s * (3.6 + i * 0.8), 0, 1 + r * 1.6, PI);
    sign(k, 'pearly', -5.95, 2.5, -2, 4, PI / 2, { gain: 1.5 });
    lamps(S, w, l, h, 0xffe8f0, 6, { r: 10, p: 18 }); key(S);
    S.clearR = 3; crowd(S, 8, ['civ', 'civ2', 'civ3'], ['cheer', 'dazed', 'idle'], R => [(R() < 0.5 ? -1 : 1) * R.range(3.2, 5.5), R.range(-3.6, -2.2)], { face: [0, -8] });
    S.indoors = [6, 8, h];
  },
  home(S) {
    S.setMood('dim', { exp: 1.8 }); const k = S.k, R = S.rand; room(k, 8, 8, 3, { wall: 'stucco', wc: 0xa8a090, floor: 'carpet', fc: 0x8a8070 });
    S.prop('desk', 0, 0, -3.3, 0, 0x808080, 1.2); S.prop('chair', 0.9, 0, -2.3, 2.6); S.prop('sofa', -3.3, 0, 0, PI / 2, 0x5a6a5a); shelf(k, R, 3.75, -1, -PI / 2, 2.5, 2);
    for (let i = 0; i < 14; i++) k.box('glass', 0x88aacc, R.range(-0.8, 0.8), 0, R.range(-2.8, -1.8), 0.06, 0.01, 0.05, { ry: R() * 3 });
    k.cyl('metal', 0x886633, 3, 0, 2, 0.03, 1.5); k.cyl(3, 0xffc080, 3, 1.4, 2, 0.25, 0.35, { r2: 0.15 }); k.light(2.8, 1.8, 1.8, 0xffb070, 9, 1.4, { p: 18 });
    k.panel(0.8, 0x304080, -2.5, 1, -3.98, 1.6, 1.3); k.light(0, 1.3, -2.6, 0x80a0ff, 4, 1, { p: 5 }); key(S, 0xffd8b0, 8); S.indoors = [4, 4, 3];
  },
  fedoffice(S, L) {
    S.setMood('bright', { exp: 0.95, sat: 0.7, top: '#5a6058', hor: '#80867a' }); const k = S.k, R = S.rand, w = L.stage ? 16 : L.w, l = L.stage ? 20 : L.l;
    room(k, w, l, 3.4, { wall: 'stucco', wc: 0xb8b8a0, floor: 'carpet', fc: 0x70786a, ceil: 'ceiling', cc: 0xcccccc });
    lamps(S, w, l, 3.4, 0xf0fff0, L.stage ? 5 : 7.5, { w: 0.6, d: 1.8, r: 10, i: 0.6, p: 10 });
    if (L.stage) { for (let x = -6; x <= 6; x += 2.4) for (let z = -8; z <= 8; z += 4) if (Math.hypot(x, z) > 3.5) { S.prop('desk', x, 0, z); S.prop('chair', x, 0, z + 0.7, PI); } S.indoors = [8, 10, 3.4]; for (const [x, z] of [[-6, -8], [3.6, -8], [-3.6, -4], [6, -4], [-6, 4]].slice(0, Math.ceil(5 * S.R.q.crowd))) S.crowd.push({ body: R.pick(['fed', 'suit', 'civ2']), x, z: z + 0.45, clip: 'sit', a: PI }); }
    else { let i = 0; for (const b of L.blocks) if (b.r < 0.5 && i < 16 * S.R.q.crowd) { S.crowd.push({ body: ['fed', 'suit', 'civ2'][i++ % 3], x: b.x, z: b.z + 0.45, clip: 'sit', a: PI }); } }
    sign(k, 'fed', 0, 1.6, -l / 2 + 0.05, 4, 0, { gain: 0.8 });
  },
  polygraph(S) {
    S.setMood('cold', { hor: '#4a4438', top: '#2a2620', exp: 1.3 }); const k = S.k, R = S.rand; room(k, 6, 6, 3, { wall: 'stucco', wc: 0xb0a488, floor: 'tile', fc: 0x999080 });
    k.box('satin', 0x777066, 0, 0, -0.5, 0.8, 0.5, 0.8); k.box('satin', 0x777066, 0, 0.5, -0.9, 0.8, 1.1, 0.15); for (const s of [-1, 1]) { k.box('steel', 0x999999, s * 0.5, 0.6, -0.5, 0.15, 0.1, 0.8, { skip: '' }); k.cyl('chrome', 0xaaaaaa, s * 1.8, 0, -2, 0.4, 1.8); }
    k.geo(3, 0x60c0ff, new THREE.TorusGeometry(0.3, 0.03, 6, 24), 0, 1.75, -0.6, { rx: PI / 2 }); k.cyl('steel', 0x888888, 0, 1.78, -0.6, 0.04, 1.3);
    k.panel('glass', 0x111418, 0, 1, 2.98, 3.5, 1.3, PI); screens(k, R, -2.9, 1.1, 0, PI / 2, 2, 1, 0x40ff90);
    lampPanel(k, 0, 3, 0.5, 0xfff4e0, { r: 7, p: 14 }); S.steam = [[1.8, 1.8, -2]]; S.indoors = [3, 3, 3];
  },
  bar(S, L, g) {
    S.setMood('dim', { hor: '#2a1a14', exp: 1.7 }); const k = S.k, R = S.rand, duel = g.mode === 'duel', w = duel ? 18 : 12, l = duel ? 18 : 12, h = 3.8;
    room(k, w, l, h, { wall: 'panel', wc: 0xffffff, floor: 'planks', fc: 0x9a8070, ceil: 'planks', cc: 0x554433 });
    const bz = -l / 2 + 2.2; counter(k, 0, bz, w - 5); bottles(k, R, 0, 1.3, -l / 2 + 0.25, w - 6); k.panel(0.8, 0xff8030, 0, 1.2, -l / 2 + 0.03, w - 6, 1.5);
    for (let x = -w / 2 + 3; x <= w / 2 - 3; x += 1.3) S.prop('stool', x, 0, bz + 0.9);
    sign(k, 'tap', -w / 2 + 0.08, 2, 0, 3.5, PI / 2, { gain: 2.5 }); sign(k, 'motel', w / 2 - 0.08, 2.2, -2, 2.5, -PI / 2, { gain: 2 }); sign(k, 'brew', w / 2 - 0.08, 2, 3, 2.5, -PI / 2, { gain: 1.5 });
    k.light(-w / 2 + 1.5, 2.5, 0, 0xff3020, 9, 1.2, { p: 15 }); k.light(w / 2 - 1.5, 2.5, -2, 0x30a0ff, 9, 1.2, { p: 15 }); k.light(0, 2.5, bz, 0xff9040, 10, 1, { p: 15 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.4, r = duel ? 7.6 : 4.3, x = Math.cos(a) * r, z = Math.sin(a) * r; if (z < bz + 1.8) continue; tableS(k, x, z, 1, 1); S.prop('chair', x + 0.8, 0, z, -PI / 2); S.prop('chair', x - 0.8, 0, z + 0.2, PI / 2 + 0.3); }
    for (const [x, z] of [[-2.5, -1], [2.5, 1], [0, 3.5]]) bulb(S, x, 2.9, z, 0xffb060, duel ? 30 : 14, h);
    if (!duel) S.clearR = 2.5; crowd(S, 5, ['brawler', 'worker', 'drifter'], ['idle', 'talk', 'crossed'], R => [(R() < 0.5 ? -1 : 1) * R.range(2.5, 5), bz + 1.5], { face: [0, -10] });
    S.indoors = [w / 2, l / 2, h];
  },
  dome(S, L) {
    S.setMood('club', { fog: 0.012, amb: 0.9 }); const k = S.k;
    k.floor('carpet', 0x5a2a4a, 0, 0, 0, L.w + 10, L.l + 10);
    const g = new THREE.SphereGeometry(1, 32, 12, 0, PI * 2, 0, PI / 2); k.geo('fabric', 0x8a80a0, g, 0, 0, 0, { sx: -(L.hw + 12), sy: 20, sz: L.hl + 14, uvk: 30 });
    for (let i = -4; i <= 4; i++) { const z = i * L.hl / 4.5, f = Math.sqrt(1 - (z / (L.hl + 14)) ** 2); k.geo(2.5, NEON[(i + 7) % 7], new THREE.TorusGeometry(1, 0.006, 4, 40, PI), 0, 0, z, { sx: (L.hw + 11) * f, sy: 19.6 * f, sz: 20 }); k.light(0, 8, z, NEON[(i + 7) % 7], 22, 0.9, { p: 80 }); }
    sign(k, 'towne', 0, 6, -L.hl - 6, 16, 0, { gain: 2.5 }); sign(k, 'meltdown', -L.hw - 5, 4, 0, 12, PI / 2, { gain: 2 });
    crowd(S, 14, CIV, ['nervous', 'idle', 'cheer'], inL(L));
  },
  riverboat(S) {
    S.setMood('dim', { hor: '#2a1410', exp: 1.8 }); const k = S.k, R = S.rand, w = 12, l = 12, h = 3.4;
    room(k, w, l, h, { wall: 'planks', wc: 0xa08060, floor: 'planks', fc: 0x806850, ceil: 'rust', cc: 0x886655 });
    counter(k, -3.5, -3.5, 5, 0.3, { m: 'planks', top: 'wood' }); bottles(k, R, -3.8, 1.4, -5.6, 4);
    k.box('satin', 0x111111, 3, 1.6, -5.9, 3.4, 1.6, 0.1); k.light(3, 2.4, -5, 0xff4020, 8, 1.2, { p: 15, fl: 1 }); k.panel(2, 0xff5020, 3, 1.7, -5.84, 3.2, 1.4); k.panel('matte', 0x050505, 3, 1.9, -5.83, 1.2, 0.7);
    for (const [x, z] of [[0, 0], [3.5, 1.5], [-3.5, 2], [3.8, -2.5]]) { k.cyl('wood', 0xaa8866, x, 0.72, z, 0.7, 0.06, { n: 16 }); k.cyl('wood', 0x665544, x, 0, z, 0.1, 0.72); }
    k.cyl('satin', 0xdddddd, 0.2, 0.78, 0, 0.15, 0.02);
    stringLights(S, [-6, 3.1, -3], [6, 3.1, 2], 16, 0xff6030); stringLights(S, [-6, 3.1, 3], [6, 3.1, -2], 16, 0xffb040);
    bulb(S, 0, 2.6, 0, 0xffa060, 16, h); key(S, 0xffc090, 8);
    crowd(S, 6, ['drifter', 'worker', 'boarder'], ['idle', 'talk', 'crossed'], R => [R.range(-5, 5), R() < 0.5 ? 5 : -5]);
    S.seated = true; S.ringR = 1.15; S.indoors = [6, 6, h];
  },
  consulate(S) {
    S.setMood('bright', { exp: 0.9 }); const k = S.k, R = S.rand; room(k, 9, 9, 3.4, { wall: 'stucco', wc: 0xd8e0d8, floor: 'marble', fc: 0xcccccc });
    counter(k, 0, -1.2, 5, 0, { m: 'satin', c: 0x1a6a40 }); sign(k, 'hk', 0, 1.7, -4.45, 4, 0, { gain: 1 });
    for (const s of [-1, 1]) { S.prop('hutch', s * 3.5, 0, -3.5, -s * 0.5); k.cyl('satin', 0xeeeeee, s * 3.8, 0, 2, 0.3, 0.5); bush(k, R, s * 3.8, 2, 1, 0.4); k.box('fabric', 0x1a8a48, s * 3, 1.2, -4.45, 0.8, 1.6, 0.03); }
    lamps(S, 9, 9, 3.4, 0xf0fff4, 4.5, { p: 10 }); S.indoors = [4.5, 4.5, 3.4]; S.desk = -1.2;
  },
  dining(S) {
    S.setMood('warm', { exp: 1.3 }); const k = S.k, R = S.rand, w = 10, l = 12, h = 3;
    room(k, w, l, h, { wall: 'walnut', wc: 0xc09070, floor: 'carpet', fc: 0x2a4a3a, ceil: 'stucco', cc: 0xeeeeee });
    for (const s of [-1, 1]) for (let z = -4.5; z <= 4.5; z += 2.25) { k.panel(1.6, 0xa8c0d8, s * (w / 2 - 0.02), 1, z, 1.8, 1.3, -s * PI / 2); k.panel(0.8, 0x405868, s * (w / 2 - 0.03), 1, z, 1.8, 0.45, -s * PI / 2); }
    const tbl = (x, z, r) => { k.cyl('fabric', 0xffffff, x, 0, z, r, 0.76, { n: 24, r2: r * 0.95 }); for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; k.cyl('satin', 0xffffff, x + Math.cos(a) * r * 0.65, 0.76, z + Math.sin(a) * r * 0.65, 0.14, 0.015); k.cyl('satin', 0xffffff, x + Math.cos(a + 0.4) * r * 0.6, 0.76, z + Math.sin(a + 0.4) * r * 0.6, 0.04, 0.09); } };
    tbl(0, 0, 1); for (const [x, z] of [[-3.3, -4], [3.3, -4], [-3.3, 4], [3.3, 4]]) tbl(x, z, 0.8);
    for (const z of [-3, 0, 3]) { k.ball(4, 0xffd8a0, 0, 2.7, z, 0.25); k.light(0, 2.4, z, 0xffd0a0, 8, 1, { p: 14 }); }
    k.light(4, 2, 0, 0xa8c0ff, 8, 0.8, { p: 10 }); S.seated = true; S.ringR = 1.45; S.indoors = [5, 6, h];
  },
  galley(S) {
    S.setMood('cold', { hor: '#3a3a30', exp: 1.5 }); const k = S.k, R = S.rand, w = 10, l = 10, h = 3.2;
    room(k, w, l, h, { wall: 'steel', wc: 0x8a9080, floor: 'tile', fc: 0x777770, ceil: 'steel', cc: 0x666660 }); pipes(k, w, l, h, 6); ribs(k, w, l, h, 2.5);
    counter(k, 0, -0.9, 7, 0, { m: 'steel', c: 0x999999, top: 'steel', h: 1 });
    for (let i = -2; i <= 2; i++) { k.cyl('chrome', 0xaaaaaa, i * 1.6, 0, 3.8, 0.6, 1.1, { n: 18 }); k.cyl('satin', 0x8a7a50, i * 1.6, 1.1, 3.8, 0.55, 0.01, { n: 18 }); }
    S.steam = [[-1.6, 1.1, 3.8], [1.6, 1.1, 3.8], [0, 1.1, 3.8]]; S.clearR = 3;
    for (let i = 0; i < 12; i++) k.ball('satin', i % 3 ? 0xe88060 : 0x9aa0a8, R.range(-3, 3), 1.04, -0.9 + R.range(-0.2, 0.2), 0.12, { sx: 1.8, sy: 0.35, sz: 0.6, ry: R() * 3 });
    for (const x of [-2.5, 2.5]) lampPanel(k, x, h, 0, 0xfff0c0, { r: 8, p: 14 }); key(S, 0xfff0d0, 8);
    crowd(S, 6, ['drifter', 'wirehead', 'worker'], ['dazed', 'idle', 'nervous'], R => [R.range(-4, 4), R.range(-4.5, -3.2)], { face: [0, 0] });
    S.indoors = [5, 5, h]; S.desk = -0.9;
  },
  ngoffice(S) {
    S.setMood('meta', { inside: 1, amb: 0.9, sunK: 1.4, exp: 1.4, fog: 0.0008 }); const k = S.k, R = S.rand;
    k.floor('marble', 0x30343a, 0, 0, 0, 16, 14);
    k.ceil('satin', 0x1a1c20, 0, 4.5, 0, 16, 14); k.box('concrete', 0x555a60, 0, 0, 7.2, 16, 4.5, 0.4);
    for (let x = -8; x <= 8; x += 2.67) k.box('metal', 0x222222, x, 0, -7, 0.1, 4.5, 0.1);
    for (const s of [-1, 1]) for (let z = -7; z <= 7; z += 2.8) k.box('metal', 0x222222, s * 8, 0, z, 0.1, 4.5, 0.1);
    k.push(0, -150, 0); for (let i = 0; i < 46 * Math.max(0.5, S.dens); i++) { const a = R.range(-2.2, 2.2), r = R.range(80, 400); const x = Math.sin(a) * r, z = -Math.cos(a) * r; k.box('fac3', R.pick(NEON), x, 0, z, 30, R.range(120, 320), 30); k.box(4, R.pick(NEON), x, 100, z, 31, 2, 31); } k.pop();
    k.box('gloss', 0x15171a, 0, 0.72, -2.5, 4, 0.08, 1.6, { skip: '' }); k.box('metal', 0x444444, 0, 0, -2.5, 0.3, 0.72, 1);
    for (let i = 0; i < 5; i++) { const x = -1.5 + i * 0.7, z = -2.5 + R.range(-0.4, 0.4); k.ball('satin', R.pick([0x556644, 0x883322, 0x333333]), x, 0.9, z, 0.08, { sz: 1.6 }); k.box('satin', 0x222222, x, 1.0, z, 0.4, 0.005, 0.03, { ry: R() * 3 }); k.box('satin', 0x333333, x, 0.9, z - 0.2, 0.02, 0.02, 0.25); }
    sign(k, 'ng', 0, 2, 6.95, 4, PI, { gain: 1.5 });
    for (const x of [-4, 0, 4]) lampPanel(k, x, 4.5, 0, 0xe0e8ff, { w: 0.2, d: 8, r: 9, p: 16 });
    k.light(0, 1.5, -2.5, 0xff4030, 5, 0.8, { p: 5 }); key(S, 0xe8f0ff, 14); S.indoors = [8, 7, 4.5];
  },
  passage(S) {
    S.setMood('dim', { hor: '#2a1210', exp: 1.9, fog: 0.03 }); const k = S.k, w = 15, l = 30, h = 4.2;
    room(k, w, l, h, { wall: 'steel', wc: 0x7a8088, floor: 'plate', fc: 0x777777, ceil: 'steel', cc: 0x555555 }); ribs(k, w, l, h, 2.5, 0x888888); pipes(k, w, l, h, 8);
    for (let z = -12; z <= 12; z += 6) { lampPanel(k, 0, h, z, z % 12 ? 0xff3020 : 0xffd0a0, { w: 0.4, d: 1.2, r: 10, p: 25 }); for (const s of [-1, 1]) { k.box('steel', 0x5a6068, s * (w / 2 - 0.15), 0.2, z + 1.2, 0.2, 2.1, 1.1); k.box(5, 0xff2010, s * (w / 2 - 0.3), 2.6, z + 1.2, 0.1, 0.15, 0.3); } }
    for (const s of [-1, 1]) k.floor('matte', 0xc8a020, s * 5.6, 0.01, 0, 0.15, l);
    S.steam = [[5.5, 2.5, -5], [-5.5, 2.8, 4]]; S.indoors = [w / 2, l / 2, h];
  },
  hangar(S) {
    S.setMood('cold', { exp: 1.4, fog: 0.012 }); const k = S.k, R = S.rand, w = 50, l = 70, h = 12;
    room(k, w, l, h, { wall: 'steel', wc: 0x70767c, floor: 'hangar', fc: 0x777777, ceil: 'steel', cc: 0x444444, open: 'e' }); ribs(k, w, l, h, 7);
    k.panel(1.5, 0x8a9aa8, w / 2 + 30, -10, 0, 200, 60, -PI / 2); k.light(18, 6, 0, 0xa0b8d0, 30, 1, { p: 200 });
    for (let i = 0; i < 4; i++) S.prop(i % 2 ? 'jet' : 'heli', -14 + (i % 2) * 26, 0, -22 + (i >> 1) * 40 - (i % 2) * 4, i * 1.3, 0x707880);
    lamps(S, w, l, h, 0xfff0d8, 16, { w: 3, d: 1, r: 24, p: 150 });
    for (let x = -20; x <= 20; x += 10) k.floor('matte', 0xc8a020, x, 0.01, 0, 0.2, l);
    for (let i = 0; i < 10; i++) crateS(k, R.range(-22, -18), 0, R.range(-30, 30), R.range(1, 1.8));
    key(S, 0xffe8d0, 25);
    crowd(S, 12, ['wirehead'], ['dazed', 'crouch', 'idle'], around(6, 14), { face: [0, 0] });
  },
  gunship(S, L, g) {
    S.setMood('overcast', { inside: 1, amb: 1.2, exp: 1.3, sunK: 1.5 }); const k = S.k, w = 3.4, l = 8, h = 2.3;
    room(k, w, l, h, { wall: 'steel', wc: 0x5a6450, floor: 'plate', fc: 0x666666, ceil: 'steel', cc: 0x4a5440, open: 'e' }); ribs(k, w, l, h, 1.3, 0x667055);
    k.box('steel', 0x5a6450, w / 2 + 0.1, 0, -2.75, 0.2, h, 2.5); k.box('steel', 0x5a6450, w / 2 + 0.1, 0, 2.75, 0.2, h, 2.5);
    for (const z of [-3, 3]) k.cyl(1.5, 0xa8c0d0, -w / 2 + 0.01, 1.4, z, 0.25, 0.02, { rz: -PI / 2 });
    k.box('fabric', 0x6a3a2a, -w / 2 + 0.3, 0.4, 0, 0.5, 0.08, 7); k.box('fabric', 0x6a3a2a, w / 2 - 0.3, 0.4, 2.8, 0.5, 0.08, 2);
    k.panel(1.5, 0x9ab0c0, 0, 1, -l / 2 + 0.02, 2.4, 0.9); screens(k, S.rand, 0, 0.3, -l / 2 + 0.1, 0, 2, 1, 0x40ff80);
    S.water = { amp: 1, y: -120, deep: 0x0a2028, shallow: 0x1c4048 };
    if (g.mode === 'puzzle') { S.prop('crate', 1.0, 0, 0, 0, 0x808080, 0.7); S.prop('tablet', 1.0, 0.95, 0, -PI / 2, 0x808080, 1.2); }
    k.light(1.5, 1.5, 0, 0xc8d8e8, 7, 1.2, { p: 10 }); lampPanel(k, 0, h, -1.5, 0xff6040, { w: 0.3, d: 0.3, r: 5, p: 5 }); lampPanel(k, 0, h, 2, 0xffe0c0, { w: 0.3, d: 0.3, r: 5, p: 5 });
    S.indoors = [w / 2, l / 2, h]; S.cabin = true;
  },
};

export const SETS = { ...OUT, ...VIRT, ...IN };

// L: a walk layout, or nothing for a compact stage.
export function buildSet(S, g, L) {
  const name = SETS[g.set] ? g.set : 'lot';
  S.sim = g;
  S.L = L || { stage: true, w: 30, l: 30, hw: 15, hl: 15, blocks: [] };
  if (g.mode === 'duel') S.clearR = (g.rad || 7) + 2;
  S.shadowR = L ? 28 : 16;
  SETS[name](S, S.L, g);
  if (L) {
    for (const b of L.blocks) block(S, b, S.style);
    const pad = ['blacksun', 'rifeland', 'dome'].includes(name) ? 8 : 0;
    if (L.A.inside && !S.indoors) S.indoors = [L.hw + pad, L.hl + pad, L.A.inside];
  }
  if (g.p.glitch) S.glitch = 0.12;
  if (g.p.chopper) heli(S, g.ch === 4 ? 'chinook' : 'heli', g.ch === 67 ? 30 : 8, g.ch === 67 ? 30 : 16, g.ch === 67 ? -50 : -10, 0.8, g.ch !== 67);
  if (S.steam) S.tick((dt, t, cam, fx) => { for (const [x, y, z] of S.steam) if (Math.random() < dt * 6) fx.emit({ add: false, kind: 1, x, y, z, vx: 0.2, vy: 0.9, vz: 0, life: 2.5, size: 0.35, grow: 4, col: 0xbbbbbb, gain: S.night ? 0.35 : 0.9, a: 0.22, fadeIn: 0.2 }); });
}
