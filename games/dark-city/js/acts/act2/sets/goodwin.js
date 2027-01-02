// The Goodwins' dining room, which grows from a cramped kitchen-parlour into a grand salon.
import * as THREE from '../../../vendor/three.js';
import { scene } from '../lib/scene.js';
import { T } from '../lib/tuning.js';
import { Timeline, ph, mix, front, FIELD, EASES } from '../lib/morph.js';
import { room as solidRoom, block } from '../lib/plan.js';
import { roomPalette, gallery, hang, gilt, rugMat, rug, outside, windowIn, windowLight, curtains, shutDoor, radiator, tableLamp, table, cloth, boiserie, pilaster, dentils, rose, vent, lightSwitch, shelves, bowlLight } from '../lib/room.js';
import { SEC, run, wallFace, casing, sash, blinds, drape, panel, framed, wainscot, q3, c3, bar, pipe, gear, jar, bottle, cup, plate, books, archway, arc2, circle, rect, ringPath, TAU, PI } from '../lib/parts.js';
import { loadFonts, fill, text, lin as grad, rad, disc, ring, clockFace, blotches, aged, scrawl, spiral, speckle } from '../lib/paint.js';
import { N, S as SOUTH, E, W } from '../../../sets/common.js';
import { syncThing } from '../../../core/kit.js';
import { clamp, damp, smooth, rng } from '../../../core/util.js';

// half width, north wall, south wall, ceiling
const A0 = { x: 3.1, n: -2.5, s: 3.3, h: 2.85 }, A1 = { x: 5.8, n: -4.4, s: 5.4, h: 5.0 };
const CZ = (A1.n + A1.s) / 2; // middle of the grand room
const WIN = -1.5;             // the window John watches through, in the south wall
const TOP = 0.77;

// The order of the change, as shares of the whole.
export const PHASE = {
  stir: [0, 0.07], spread: [0.05, 0.4], rise: [0.1, 0.42], strip: [0.24, 0.5], floor: [0.14, 0.44], sink: [0.2, 0.4],
  hearth: [0.36, 0.54], pillars: [0.36, 0.56], corners: [0.4, 0.54], dome: [0.45, 0.6], dress: [0.5, 0.7], lamps: [0.56, 0.7],
  table: [0.62, 0.86], swap: 0.66, serve: [0.72, 0.93], candles: [0.9, 0.99],
};
const spreadAt = u => ph(u, ...PHASE.spread, EASES.steps(3));
const riseAt = u => ph(u, ...PHASE.rise, 'grind');
const tableAt = u => ph(u, ...PHASE.table, EASES.steps(2));
const tableW = u => mix(1.5, 3.8, tableAt(u)), tableD = u => mix(0.95, 1.2, tableAt(u));
export const southAt = u => mix(A0.s, A1.s, spreadAt(u));
// who, chair, poor seat, rich seat, facing
const SEATS = [['jeremy', 'c1', [-1.0, 0], [-2.17, 0], E], ['sylvia', 'c2', [1.0, 0], [2.17, 0], W], ['jane', 'c3', [-0.3, -0.74], [-0.75, -0.88], SOUTH], ['matthew', 'c4', [0.3, 0.74], [0.75, 0.88], N]];
const seatAt = (s, u) => { const t = tableAt(u); return [mix(s[2][0], s[3][0], t), mix(s[2][1], s[3][1], t)]; };
export const spyAt = u => [WIN, 0, southAt(u) + 0.85];

export default base => ({
  ...base,
  lookOpts: { lampCast: 0.45, lampCol: [1, 0.8, 0.5], haze: 0.25, vol: 0.5, exposure: 1.05, olive: 0.7 },
  env: { probe: [0, 1.6, 1.5] },
  mats: ['wallpaper', 'plaster', 'marble', 'floorboards', 'brick', 'woodDark', 'brass', 'fabric', 'velvet'],
  props: ['armchair', 'tableRound', 'lampTable', 'radio', 'sideboard', 'cabinet', 'vase', 'plant', 'doctorBag'],
  build(k, o) {
    const rich = !!o.rich, V = rich ? 1 : 0;
    if (rich) k.vary({ look: 'warm', lookOpts: { lampCast: 0.4, lampCol: [1, 0.82, 0.55], haze: 0.15, vol: 0.4, ambient: 0.55, neglect: 0.1, exposure: 1.0, con: 1.16, fog: 0.002 } });
    solidRoom(k, [-A1.x, A1.n, A1.x, A1.s], A1.h, { s: [[WIN, 1.3, 3.2, 0.9]] });
    k.bounds = [-A1.x - 0.5, 0, A1.n - 0.5, A1.x + 0.5, A1.h + 1.6, A1.s + 2.5];
    k.world.ground = 0;
    block(k, 0, 0, 0, 1.4, 0.8, 0.9);

    // One value carries the whole change. `pull` is what the player's effort asks for; it never runs back.
    k.thing('grow', { at: [0, 0, 0], v: V, tick: drive });
    k.thing('pull', { at: [0, 0, 0], v: V });
    // the names the first staging used, kept in step
    for (const n of ['wN', 'wW', 'wE', 'wS', 'lid', 'grand', 'glow']) k.thing(n, { at: [0, 0, 0], v: V });
    k.thing('poor', { at: [0, 0, 0], show: !rich });
    k.thing('bag', { at: [-0.55, TOP, 0.3], yaw: 0.3, show: false });
    k.thing('clock', { at: [0, 2.05, A0.n], v: 0 });

    for (const s of SEATS) {
      const [x, z] = seatAt(s, V);
      k.thing(s[1], { at: [x, 0, z], yaw: s[4], v: V });
      k.mark(s[0], x, z, s[4]); k.mark(s[0] + '2', s[3][0], s[3][1], s[4]);
    }
    const sp = spyAt(V);
    k.mark('spy', sp[0], sp[2], N); k.mark('start', sp[0], sp[2], N);
    k.mark('doc', 1.9, -1.3, -1.9); k.mark('doc2', -1.75, -0.75, 2.2); k.mark('doc3', -1.5, 1.25, 2.6); k.mark('doc4', -0.2, -1.6, 0.3);
    k.mark('g1', 2.2, 1.6, -2.2); k.mark('g2', -2.2, 1.4, 2.2); k.mark('door', 2.6, 2.2, W); k.mark('doorIn', 2.0, 1.8, -2.3);

    k.shot('main', [0, 1.35, 3.1], [0, 1.15, -1], { fov: 46, ap: 0.2 });
    k.shot('over', [0, 4.7, 0.02], [0, 0, 0], { fov: 62, ap: 0 });
    k.shot('grand', [0, 1.75, 5.1], [0, 1.55, -2], { fov: 50, to: [0, 1.6, 4.5], dur: 6, ap: 0.15 });
    k.shot('peep', [WIN + 0.1, 1.28, A0.s - 1.1], [WIN, 1.25, A0.s + 0.6], { fov: 40, ap: 0.5 });
    scene(k, S => draw(S, o));
  },
});

// Keeps everything in step with `grow`.
function drive(th, dt, g) {
  const pull = g.things.pull, legacy = g.things.grand;
  let want = Math.max(th.v, pull.v);
  if (legacy.v > (th.seen ?? 1) + 1e-6 && legacy.v > want) want = legacy.v; // driven the old way
  if (th.goal !== undefined) want = Math.max(want, th.goal);
  if (want > th.v) th.v = th.snap || g.fast ? want : Math.min(want, th.v + dt / (T.transformSec * 0.6));
  const u = th.v;
  if (u === th.last) return;
  th.last = u;
  for (const n of ['wN', 'wW', 'wE', 'wS']) g.things[n].v = spreadAt(u);
  g.things.lid.v = riseAt(u); legacy.v = g.things.glow.v = th.seen = u;
  for (const s of SEATS) {
    const c = g.things[s[1]], [x, z] = seatAt(s, u); c.pos[0] = x; c.pos[2] = z; c.v = tableAt(u);
    const a = g.actors.get(s[0]); if (a && /sit|sleep/.test(a.pose || '')) { a.p[0] = x; a.p[2] = z; }
  }
  const bag = g.things.bag; bag.pos[0] = -tableW(u) / 2 + 0.25; bag.pos[2] = tableD(u) / 2 - 0.2;
  if (g.me && th.carry) { const p = spyAt(u); g.me.p[0] = p[0]; g.me.p[2] = p[2]; }
}
export const settle = g => { const th = g.things.grow; th.snap = true; drive(th, 0, g); th.snap = false; };

// ---------------------------------------------------------------- drawing
async function draw(S, o) {
  const r = S.r, g = S.g, th = g.things.grow;
  settle(g);
  const fixed = o.rich ? 1 : o.poor ? 0 : undefined;
  const TL = new Timeline(S, { u: th.v, fixed });
  const live = fixed === undefined, hasPoor = fixed !== 1, hasRich = fixed !== 0;

  roomPalette(S, {
    paperN: ['wallpaper', 0x9a9070, { grime: 1.4 }], rust: ['plaster', 0x6e3a26, { grime: 1.5 }], boards: ['floorboards', 0x5a4030, { grime: 1.4 }], lid: ['plaster', 0x8a8070, { grime: 1.5 }],
    brick: ['brick', 0x6a4a3a], trim: ['woodDark', 0x3a2a20], lino: ['matte', 0x8aa8a0], vinyl: ['leather', 0x8a2a20, { rough: 0.4 }],
    floral: ['wallpaper', 0xc0b088, { side: 'double', scale: 0.6, trans: 0.4 }],
    ivory: ['plaster', 0xb4ae9c, { grime: 0.15, wear: 0.2 }], ivory2: ['plaster', 0xa39c88, { grime: 0.15, wear: 0.2 }], gilt: ['brass', 0xb08c48, { grime: 0.1, wear: 0.1, rough: 0.38 }],
    marble: ['marble', 0xc0b8a8, { seam: false, grime: 0, wear: 0, scale: 2.5 }], verde: ['marble', 0x2e4a3c, { grime: 0.1, rough: 0.18, seam: [1.2, 1.2] }], nero: ['marble', 0x16201c, { grime: 0.1, rough: 0.15, seam: false }],
    linen: ['fabric', 0xa8a69c, { side: 'double', grime: 0.1, sheen: 0.6 }], sheer: ['fabric', 0xc8c4b4, { side: 'double', trans: 0.6, grime: 0.1 }],
    red: ['velvet', 0x7a1420], silver: ['chrome', 0xc8c8c0, { rough: 0.25, bump: 0.2, grime: 0.2 }], bronze: ['brass', 0x4a3a28, { rough: 0.4 }], wax: ['matte', 0xb0a48c, { rough: 0.6 }],
    food: ['matte', 0xffffff, { rough: 0.5 }], mirrorG: ['chrome', 0x6a6a60, { rough: 0.25, grime: 1 }], mahog: ['woodDark', 0x3a1c14, { grime: 0.2 }],
  });
  const torch = S.def('torch', S.glowMat(0xffc890, 4));
  if (live) { const c0 = torch.color.clone(); TL.add(0.6, 0.7, t => torch.color.copy(c0).multiplyScalar(0.03 + t)); }
  await Promise.all([loadFonts(), outside(S, { k: 0.6 }), hasRich && rugMat(S)]);
  const A = await gallery(S, {
    dial: [256, 256, (x, w) => clockFace(x, w / 2, w / 2, w / 2 - 2, { hands: false })],
    land: [384, 256, 'painting#0'], land2: [384, 256, 'painting#2'], flowers: [256, 256, 'painting#4'],
    fam: [128, 160, ['portrait#1', { filter: 'sepia(.6)' }]], fam2: [128, 160, ['portrait#3', { filter: 'sepia(.6)' }]],
    cal: [160, 224, (x, w, h, r) => { aged(x, w, h, r, '#d8d0b8'); fill(x, '#7a2a20', 0, 0, w, 50); text(x, 'NOVEMBER', w / 2, 26, 24, { font: 'serif', color: '#eee' }); for (let i = 0; i < 30; i++) { const cx = 16 + (i % 7) * 21, cy = 75 + Math.floor(i / 7) * 28; text(x, String(i + 1), cx, cy, 14, { font: 'serif', color: '#333' }); if (i < 9) { x.strokeStyle = '#a22'; x.lineWidth = 2; x.beginPath(); x.moveTo(cx - 7, cy - 7); x.lineTo(cx + 7, cy + 7); x.stroke(); } } }],
    kid: [192, 144, (x, w, h, r) => { aged(x, w, h, r, '#e0dcc8'); x.lineWidth = 4; x.strokeStyle = '#b33'; x.strokeRect(50, 60, 80, 60); x.beginPath(); x.moveTo(40, 62); x.lineTo(90, 22); x.lineTo(140, 62); x.stroke(); x.strokeStyle = '#335'; spiral(x, 160, 30, 20, 3); }],
  });

  // ---------------- the four walls, each on its own carriage
  const sides = [
    { id: 'n', yaw: 0, p0: [0, A0.n], p1: [0, A1.n], L0: A0.x * 2, L1: A1.x * 2 },
    { id: 's', yaw: PI, p0: [0, A0.s], p1: [0, A1.s], L0: A0.x * 2, L1: A1.x * 2 },
    { id: 'w', yaw: PI / 2, p0: [-A0.x, (A0.n + A0.s) / 2], p1: [-A1.x, CZ], L0: A0.s - A0.n, L1: A1.s - A1.n },
    { id: 'e', yaw: -PI / 2, p0: [A0.x, (A0.n + A0.s) / 2], p1: [A1.x, CZ], L0: A0.s - A0.n, L1: A1.s - A1.n },
  ];
  const C = {};
  for (const s of sides) {
    const move = (q, u) => { const t = spreadAt(u), j = live ? Math.sin(u * 900 + s.yaw) * 0.006 * (t > 0 && t < 1 ? 1 : 0) : 0; q.position.set(mix(s.p0[0], s.p1[0], t) + j, 0, mix(s.p0[1], s.p1[1], t)); };
    C[s.id] = { ...s, move, g: TL.carrier({ move, yaw: s.yaw }) };
  }
  // Draws into a carriage. In a fixed room this lands in the static geometry.
  const on = (id, fn, opt = {}) => {
    const c = C[id];
    if (!live && !opt.live) {
      const q = new THREE.Object3D(); q.position.set(...(opt.at || [0, 0, 0])); q.rotation.y = opt.yaw || 0; opt.move?.(q, fixed);
      if ((opt.show && (fixed < opt.show[0] || fixed > opt.show[1])) || !q.visible) return null;
      q.updateMatrix(); c.g.updateMatrix();
      S.b.pushM(c.g.matrix); S.b.pushM(q.matrix); fn(S.b, null); S.b.pop(); S.b.pop(); return null;
    }
    return TL.piece(fn, { ...opt, parent: c.g });
  };
  const sub = (id, opt = {}) => TL.carrier({ ...opt, parent: C[id].g });
  const prop = (parent, id, x, y, z, yaw, opt = {}) => S.prop(id, x, y, z, yaw, { parent, dynamic: live, ...opt });
  const ctx = { S, TL, C, on, sub, prop, A, live, fixed, r };

  floor(ctx, hasPoor, hasRich);
  if (hasRich) salon(ctx);
  if (hasPoor) parlour(ctx);
  ceiling(ctx, hasPoor, hasRich);
  if (hasPoor || live) yard(ctx);
  board(ctx, hasPoor, hasRich);
  lights(ctx, hasPoor, hasRich);

  S.faceLight({ i: 2.2, range: 4.5, color: 0xffd8b0, side: 0.8 });
  if (live) {
    S.on(() => TL.set(th.v));
    const cue = (at, fn) => TL.cue(at, fn);
    cue(0.01, () => { S.burst('grit', [0, 2.7, 0], { scale: 1 }); });
    for (const [i, at] of [0.07, 0.18, 0.3].entries()) cue(at, () => {
      S.sfx(i ? 'grind' : 'groan', [0, 1, 0], 0.7);
      for (const s of sides) { const p = C[s.id].g.position; S.burst('dust', [p.x * 0.95, 0.2, p.z * 0.95], { scale: 0.7 }); }
      S.R.ripple?.({ pos: [0, 1.2, 0], radius: 5, strength: 0.5, kind: 'wave', dur: 1.6 });
    });
    cue(PHASE.strip[0] + 0.02, () => { S.sfx('creak', [0, 1.5, -3]); S.burst('grit', [0, 3, -3], { scale: 1.2 }); S.fx.debris({ pos: [0, 3.2, -2.5], count: 10, kind: 'stone', size: 0.05, spread: 2.5 }); });
    cue(PHASE.hearth[0], () => { S.sfx('rise', [0, 1, -4], 0.7); S.burst('dust', [0, 0.3, -3.6], { scale: 0.8 }); });
    cue(PHASE.pillars[0] + 0.03, () => S.sfx('grind', [-4, 1, 0], 0.6));
    cue(PHASE.dome[0], () => { S.sfx('transform', [0, 4, 0], 0.8); S.burst('spiral', [0, 4.6, CZ], { scale: 1.5, color: 0xffd090 }); });
    cue(PHASE.lamps[0] + 0.06, () => S.sfx('click', [0, 2, -4]));
    cue(PHASE.table[0], () => { S.sfx('fuse', [0, 1, 0], 0.7); S.R.ripple?.({ pos: [0, 1, 0], radius: 3, strength: 0.6, kind: 'spiral', dur: 2 }); });
    cue(PHASE.swap, () => { for (const s of SEATS) { const [x, z] = seatAt(s, PHASE.swap); S.burst('imprint', [x, 1.1, z], { scale: 0.7 }); } });
    cue(PHASE.serve[0] + 0.05, () => S.sfx('cup', [0, 1, 0]));
    cue(PHASE.candles[0], () => S.sfx('match', [0, 1, 0]));
    cue(0.995, () => S.sfx('settle', [0, 1, 0], 0.8));
  }
  S.timeline = TL;
}

// ---------------------------------------------------------------- floor
function floor({ S, TL, live }, hasPoor, hasRich) {
  const R = [-A1.x - 0.4, A1.n - 0.4, A1.x + 0.4, A1.s + 0.4];
  let F = null;
  if (live) { F = front(S, 'floor', FIELD.radial([0, 0, 0], 8, 0.25), { color: 0xffb860, width: 0.012, glow: 1.2, rough: 0.05 }); F.fade('boardsF', 'boards'); TL.add(...PHASE.floor, t => F.set(t), 'lin'); }
  if (hasRich) {
    const b = S.b;
    b.use('verde'); b.quad([R[0], 0, R[3]], [R[2], 0, R[3]], [R[2], 0, R[1]], [R[0], 0, R[1]], { uv: [R[0], -R[3], R[2], -R[1]] });
    // inlaid compass
    b.use('nero');
    b.lathe(0, 0.003, 0, [[3.3, 0], [2.5, 0]], { n: 72 });
    b.lathe(0, 0.003, 0, [[3.55, 0], [3.45, 0]], { n: 72 });
    for (const s of [-1, 1]) { b.flat(s * 4.9, 0.003, CZ, 0.5, 7.4); b.flat(0, 0.003, s < 0 ? A1.n + 0.7 : A1.s - 0.7, 10.3, 0.5); }
    b.use('gilt');
    for (let i = 0; i < 16; i++) b.at(0, 0.005, 0, i / 16 * TAU, () => { const L = i % 4 === 0 ? 4.6 : i % 2 ? 3.25 : 3.9; b.tri([-0.16, 0, 2.55], [0.16, 0, 2.55], [0, 0, L]); });
    b.lathe(0, 0.005, 0, [[2.52, 0], [2.48, 0]], { n: 72 });
    if (live) {
      const F2 = front(S, 'rug', FIELD.axis('x', -2.6, 2.6), { color: 0xffc080, glow: 1.2, rough: 0.03 }); F2.grow('rugG', 'rug');
      const m = S.part(q => rug(q, 0, 0, 5.2, 3.5, 0, { mat: 'rugG', fringe: false }), { shadow: false });
      TL.add(0.36, 0.56, t => { F2.set(t); m.visible = t > 0; }, 'lin');
    } else rug(b, 0, 0, 5.2, 3.5);
  }
  if (hasPoor) {
    const draw = q => { q.use(live ? 'boardsF' : 'boards'); q.quad([R[0], 0.012, R[3]], [R[2], 0.012, R[3]], [R[2], 0.012, R[1]], [R[0], 0.012, R[1]], { uv: [R[0], -R[3], R[2], -R[1]] }); };
    TL.piece(draw, { show: [0, PHASE.floor[1]], shadow: false });
    if (!live) for (let i = 0; i < 5; i++) S.decal(i % 2 ? 'stain' : 'scuff', S.r.range(-2.5, 2.5), 0.016, S.r.range(-2, 3), 1.2, { opacity: 0.6 });
  }
}

// ---------------------------------------------------------------- the poor parlour
function parlour({ S, TL, C, on, sub, prop, A, live, r }) {
  const H = A0.h;
  // Each wall is cut into bays that part as the room widens, then turn on edge and drop away.
  const bays = (id, cuts, dress) => {
    const c = C[id], L = c.L0, grow = c.L1 / L;
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1], m = (a + b) / 2, w = b - a, k = Math.abs(m) / (L / 2);
      const t0 = PHASE.strip[0] + 0.1 * (1 - k) + (i % 2) * 0.02, t1 = t0 + 0.13;
      const keep = id === 's' && Math.abs(m + WIN) < 0.1;
      on(id, q => {
        q.push(-m, 0, 0);
        dress(q, i, a, b, m, w);
        q.pop();
      }, { at: [m, 0, 0], show: [0, t1], move: (g, u) => {
        const sp = spreadAt(u), t = ph(u, t0, t1, 'lin');
        g.position.x = keep ? m : m * mix(1, grow * 0.85, sp * 0.8);
        g.rotation.y = keep ? 0 : (i % 2 ? 1 : -1) * smooth(t * 1.8) * 1.45;
        g.position.y = -smooth((t - 0.35) / 0.65) * (H + 0.3);
        g.position.z = Math.sin(t * PI) * 0.25;
      } });
    }
  };
  const skin = (q, a, b, mat, holes = []) => {
    const m = (a + b) / 2, w = b - a;
    q.at(m, 0, 0, 0, () => {
      const hs = holes.map(h => [h[0] - m, h[1], h[2], h[3]]);
      q.use(mat); wallFace(q, w, H, hs, { off: m });
      q.use('trim'); q.box(0, 0, -0.06, w, H, 0.1, { skip: 'f', bev: 0 });
      run(q, w, 0, SEC.skirt(0.14, 0.02), hs);
      run(q, w, H, SEC.cornice(0.08, 0.06));
    });
  };
  const skinH = (q, a, b, mat, holes) => {
    const m = (a + b) / 2, w = b - a;
    q.at(m, 0, 0, 0, () => {
      const hs = holes.map(h => [h[0] - m, h[1], h[2], h[3]]);
      q.use(mat); wallFace(q, w, H, hs, { off: m });
      q.at(0, 0, -0.1, PI, () => { q.use('trim'); wallFace(q, w, H, hs.map(h => [-h[0], h[1], h[2], h[3]])); });
      q.use('trim'); for (const s of [-1, 1]) q.box(s * (w / 2 - 0.01), 0, -0.05, 0.02, H, 0.1, { bev: 0 });
      run(q, w, 0, SEC.skirt(0.14, 0.02), hs); run(q, w, H, SEC.cornice(0.08, 0.06));
      for (const h of hs) casing(q, h[0], h[1], h[2], h[3], { depth: 0.12, t: 0.08 });
    });
  };

  // north: papered chimney breast between two rust-red returns
  const X = A0.x;
  bays('n', [-X, -2.1, -1.25, 1.25, 2.1, X], (q, i, a, b, m) => {
    if (i === 1) { skinH(q, a, b, 'paperN', [[m, 0.6, 1.25, 2.35]]); windowIn(q, m, 0.6, 1.25, 2.35, { frame: 'trim', depth: 0.1, back: 0.02, blinds: 0.7, nx: 1, k: 0.7 }); return; }
    skin(q, a, b, i === 0 || i === 4 ? 'rust' : 'paperN');
    if (i === 2) {
      // brick hearth
      q.use('brick');
      q.box(-0.6, 0, 0.2, 0.4, 1.1, 0.4); q.box(0.6, 0, 0.2, 0.4, 1.1, 0.4); q.box(0, 0.72, 0.2, 0.8, 0.38, 0.4); q.box(0, 0, 0.5, 1.8, 0.06, 0.5);
      q.use('void'); q.face(0, 0.36, 0.03, 0.8, 0.72);
      q.use('iron'); for (let j = 0; j < 6; j++) q.box(-0.3 + j * 0.12, 0.08, 0.3, 0.02, 0.2, 0.02, { bev: 0 }); q.box(0, 0.26, 0.3, 0.66, 0.03, 0.03);
      q.glow(0xff6020, 1.2); for (let j = 0; j < 7; j++) q.box(-0.25 + j * 0.08, 0.1, 0.18 + (j % 2) * 0.05, 0.07, 0.06, 0.07, { yaw: j }); q.grey(1);
      q.use('trim'); q.box(0, 1.1, 0.24, 1.9, 0.07, 0.5);
      // odds on the mantel
      q.use('porcelain'); cup(q, -0.7, 1.17, 0.25); jar(q, -0.55, 1.17, 0.2, 0.14); bottle(q, 0.62, 1.17, 0.22, 0.22, 0.035);
      hang(q, A, 'fam', 0.4, 1.28, 0.14, { z: 0.3, tilt: -0.15, t: 0.015 }); hang(q, A, 'fam2', -0.3, 1.27, 0.13, { z: 0.32, tilt: -0.15, t: 0.015 });
      q.use('food'); books(q, 0.05, 1.17, 0.15, 0.3, r, { h: 0.2, d: 0.13 });
      // the kitchen clock
      q.use('chrome'); q.push(0, 2.05, 0, 0, PI / 2); q.lathe(0, 0, 0, [[0.19, 0], [0.19, 0.05], [0.17, 0.06]], { n: 24 }); q.pop();
      q.use(A.mat); discUV(q, 0, 2.05, 0.052, 0.175, A.uv('dial'));
      // a pipe up the corner of the breast
      q.use('iron'); pipe(q, [[1.1, 0, 0.06], [1.1, H, 0.06]], 0.025);
    }
    if (i === 3) { hang(q, A, 'cal', m, 1.75, 0.32, { t: 0 }); hang(q, A, 'kid', m + 0.05, 1.3, 0.3, { t: 0, roll: 0.06 }); }
    if (i === 0) hang(q, A, 'land', m, 1.85, 0.6, { roll: -0.03, frame: 'trim' });
    if (i === 4) hang(q, A, 'flowers', m, 1.85, 0.42, { roll: 0.04, frame: 'trim' });
  });
  // clock hands
  {
    const hands = sub('n', { at: [0, 2.05, 0.06], show: [0, 0.3] });
    const mk = (L, w) => S.part(q => { q.use('void'); q.box(0, -0.02, 0, w, L, 0.005, { bev: 0 }); }, { parent: hands, shadow: false });
    const hh = mk(0.1, 0.016), mh = mk(0.15, 0.01), sh = mk(0.16, 0.004);
    let t = 0;
    S.on(dt => { if (!S.g.frozen && !S.g.actors.get('jeremy')?.asleep) t += dt; const s = Math.floor(t); sh.rotation.z = -(s + 40) / 60 * TAU; mh.rotation.z = S.g.actors.get('jeremy')?.asleep ? 0 : 0.1; hh.rotation.z = 0.01; });
  }

  // west and east
  const Z = (A0.s - A0.n) / 2;
  bays('w', [-Z, -1.5, 0, 1.5, Z], (q, i, a, b, m) => {
    skin(q, a, b, 'rust');
    if (i === 1) { radiator(q, m, 0.14, 1.0); hang(q, A, 'land2', m, 1.7, 0.8, { frame: 'trim', roll: 0.02 }); }
    if (i === 2) shelves(q, m, 1.0, 1.5, 0.28, 4, (x, y, z, w, gap, j) => { q.use('food'); if (j % 2) books(q, x, y, z, w, r, { h: gap * 0.8 }); else { q.use('porcelain'); for (let n = 0; n < 6; n++) jar(q, x - 0.38 + n * 0.15, y, z, 0.1 + r() * 0.12, 0.05); } }, { mat: 'wood' });
    if (i === 0) { q.use('iron'); pipe(q, [[m - 0.5, 0, 0.08], [m - 0.5, 2.6, 0.08], [m + 0.6, 2.6, 0.08]], 0.03); }
    if (i === 3) { q.use('trim'); q.box(m, 1.6, 0.02, 0.9, 0.1, 0.03); q.use('fabric'); q.tint(0x4a4038); drape(q, m - 0.2, 0.75, 0.1, 0.45, 0.9, { folds: 3, amp: 0.05 }); q.tint(0x5a2a2a); drape(q, m + 0.25, 0.95, 0.1, 0.35, 0.7, { folds: 3, amp: 0.05 }); q.grey(1); }
  });
  bays('e', [-Z, -1.5, 0, 1.3, Z], (q, i, a, b, m) => {
    skin(q, a, b, 'rust');
    if (i === 3) { shutDoor(q, m, 0.9, 2.1, { mat: 'wood', trim: 'trim' }); lightSwitch(q, m - 0.65); }
    if (i === 1) { // dresser of plates
      q.use('wood'); q.box(m, 0, 0.22, 1.2, 0.85, 0.44); for (const s of [-1, 1]) panel(q, m + s * 0.29, 0.12, 0.44, 0.5, 0.6);
      shelves(q, m, 1.2, 1.1, 0.22, 3, (x, y, z, w) => { q.use('porcelain'); for (let n = 0; n < 4; n++) q.at(x - 0.42 + n * 0.28, y + 0.13, 0.08, 0, () => plate(q, 0, 0, 0, 0.12), 1.35); }, { mat: 'wood', y: 0.85, base: 0 });
    }
    if (i === 2) { hang(q, A, 'fam', m - 0.2, 1.7, 0.25, { frame: 'trim' }); hang(q, A, 'fam2', m + 0.2, 1.6, 0.22, { frame: 'trim', roll: 0.05 }); vent(q, m, 2.45); }
    if (i === 0) radiator(q, m, 0.14, 0.8);
  });
  // south, with the window (local x runs westward)
  const wx = -WIN;
  bays('s', [-X, -1.6, -0.2, 0.7, 2.3, X], (q, i, a, b, m) => {
    if (i === 3) {
      skinH(q, a, b, 'paperN', [[wx, 1.1, 0.95, 2.25]]);
      q.use('trim'); sash(q, wx, 1.1, 1.5, 2.25, -0.08, { nx: 2, ny: 1 }); for (const s of [-1, 1]) q.box(wx + s * 0.525, 0.95, -0.08, 0.05, 0.6, 0.05);
      q.use('blind'); blinds(q, wx, 1.08, 2.25, 0.72, -0.02, 0.9);
      curtains(q, wx, 1.1, 0.95, 2.25, { drapes: 'floral', cw: 0.5, open: 0.45, tie: 0.1, bot: 0.7, top: 2.4, cz: 0.1 });
      return;
    }
    skin(q, a, b, i === 0 || i === 4 ? 'rust' : 'paperN');
    if (i === 1) hang(q, A, 'land', m, 1.7, 0.9, { frame: 'trim' });
    if (i === 2) { q.use('iron'); pipe(q, [[m, 0, 0.06], [m, H, 0.06]], 0.03); }
  });

  // furniture against the north wall sinks through the floor
  const sinker = (x, z, yaw, d, fn) => { const g = sub('n', { at: [x, 0, z], yaw, show: [0, PHASE.sink[1] + d], move: (g, u) => { const t = ph(u, PHASE.sink[0] + d, PHASE.sink[1] + d - 0.06, 'in'); g.position.y = -t * 1.9; g.rotation.y = yaw + t * 1.2; } }); fn(g); return g; };
  const c1 = sinker(-2.15, 0.75, 0.55, 0, g => { prop(g, 'armchair', 0, 0, 0, 0, { variant: 'poor', color: 0x5a6a70 }); prop(g, 'teddy', 0.1, 0.45, 0.05, 0.4, { min: 1 }); });
  sinker(2.15, 0.75, -0.55, 0.04, g => prop(g, 'armchair', 0, 0, 0, 0, { variant: 'poor', color: 0x5a6a70 }));
  void c1;
  const lampG = sinker(-1.3, 0.45, 0, 0.02, g => { prop(g, 'tableRound', 0, 0, 0, 0, { variant: 'poor', s: [0.6, 0.8, 0.6] }); });
  S.part(q => tableLamp(q, 0, 0.61, 0, { s: 1.1, glow: 0xffa860, k: 1.8 }), { parent: lampG, shadow: false });
  sinker(1.3, 0.4, -0.3, 0.06, g => { prop(g, 'tableRound', 0, 0, 0, 0, { variant: 'poor', s: [0.6, 0.75, 0.6] }); prop(g, 'radio', 0, 0.57, 0, 0, { variant: 'cathedral' }); });
  sinker(-2.6, 4.6, 1.2, 0.03, g => { prop(g, 'toys', 0, 0, 0, 0, { min: 1 }); prop(g, 'basket', 0.3, 0, 0.6, 0, { min: 1 }); });
  sinker(2.7, 3.6, -1.5, 0.05, g => { prop(g, 'newspaper', 0, 0, 0, 0, { min: 1 }); prop(g, 'shoes', -0.4, 0, 0.2, 1, { min: 1 }); });
  C.lampG = lampG;
}
function discUV(b, x, y, z, R, uv, n = 24) {
  const U = (u, v) => [uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v], c0 = b.v(x, y, z, 0, 0, 1, ...U(0.5, 0.5));
  for (let j = 0; j <= n; j++) { const a = j / n * TAU, cs = Math.cos(a), sn = Math.sin(a); b.v(x + cs * R, y + sn * R, z, 0, 0, 1, ...U(0.5 + cs / 2, 0.5 + sn / 2)); if (j) b.t(c0, c0 + j, c0 + j + 1); }
}

// ---------------------------------------------------------------- the grand salon
const CH = 1.7; // chamfer of the corners
function salon({ S, TL, C, on, sub, prop, A, live, r }) {
  const H = A1.h, BACK = live ? -0.3 : 0;
  // While the room grows the new walls stand just behind the old; they step forward once those are gone.
  const fwd = (g, u) => { g.position.z = mix(BACK, 0, ph(u, 0.44, 0.52)); };
  const SEEN = [0.04, 2];
  const wallRun = (q, L, holes = []) => {
    const cut = holes.map(h => [...h, 0.14]);
    q.use('ivory'); wallFace(q, L, H, holes);
    q.use('nero'); run(q, L, 0, SEC.skirt(0.28, 0.05), cut);
    q.use('ivory2'); run(q, L, 0.95, SEC.rail(0.08, 0.05), cut);
    q.use('gilt'); run(q, L, 1.04, SEC.rail(0.025, 0.03), cut); run(q, L, 0.28, SEC.rail(0.03, 0.05), cut);
    q.use('ivory'); run(q, L, H, SEC.cornice(0.5, 0.4)); run(q, L, H - 0.75, SEC.rail(0.1, 0.08));
    q.use('gilt'); run(q, L, H - 0.62, SEC.rail(0.04, 0.04)); dentils(q, L, H - 0.56, 0.05);
    q.use('ivory2'); for (const h of holes) casing(q, h[0], h[1], h[2], h[3], { t: 0.14, d: 0.05, depth: 0.3 });
  };
  const bay = (q, x, w) => {
    q.use('gilt'); boiserie(q, x, 1.3, w - 0.5, H - 2.4, { cut: 0.18, t: 0.045 }); boiserie(q, x, 0.42, w - 0.5, 0.4, { t: 0.035 });
    q.use('ivory2'); boiserie(q, x, 1.42, w - 0.74, H - 2.64, { cut: 0.14, t: 0.05, d: 0.025 });
  };
  const Ln = (A1.x - CH) * 2, Ls = (A1.s - A1.n) - CH * 2;
  // backing that closes the corners until the chamfers arrive
  const backing = (q, L) => { if (live) { q.use('ivory2'); q.face(0, H / 2, -0.02, L + 1, H); } };

  // pillars telescope up out of the floor
  const pillars = (id, xs, d = 0) => xs.forEach((x, i) => {
    const t0 = PHASE.pillars[0] + d + (i % 4) * 0.025;
    on(id, q => { q.use('ivory'); pilaster(q, 0, 0.42, H - 0.75, { d: 0.1, base: 0.95 }); q.use('gilt'); q.box(0, H - 0.75 - 0.32, 0.1, 0.46, 0.04, 0.14); q.box(0, 0.95, 0.08, 0.52, 0.03, 0.16); for (let f = 0; f < 5; f++) q.box(-0.16 + f * 0.08, 1.2, 0.085, 0.025, 1.0, 0.02, { bev: 0 }); },
      { at: [x, 0, 0], show: [t0, 2], move: (g, u) => { const t = ph(u, t0, t0 + 0.13, 'out'); g.position.y = (t - 1) * (H - 0.7); fwd(g, u); } });
  });

  // ---- north: the chimney piece
  on('n', q => { backing(q, C.n.L1); wallRun(q, Ln); for (const s of [-1, 1]) bay(q, s * 2.9, 2.0); }, { move: fwd, show: SEEN });
  pillars('n', [-1.75, 1.75, -4.0, 4.0]);
  // the marble chimney piece rises in three stages
  const stage = (i, fn) => on('n', fn, { show: [PHASE.hearth[0] + i * 0.03, 2], move: (g, u) => { const t = ph(u, PHASE.hearth[0] + i * 0.03, PHASE.hearth[0] + 0.1 + i * 0.03, 'out'); g.position.y = (t - 1) * 4.6; fwd(g, u); } });
  stage(0, q => {
    q.use('ivory2'); q.box(0, 0, 0.12, 3.0, H - 0.75, 0.24, { skip: 'kb' });
    q.use('gilt'); boiserie(q, 0, 1.85, 2.3, 2.1, { z: 0.24, cut: 0.2, t: 0.06, d: 0.03 });
  });
  stage(1, q => {
    q.use('marble');
    for (const s of [-1, 1]) {
      q.box(s * 0.95, 0, 0.45, 0.5, 1.25, 0.45); q.box(s * 0.95, 0, 0.47, 0.58, 0.25, 0.5);
      q.lathe(s * 0.95, 0.25, 0.7, [[0.11, 0], [0.11, 0.06], [0.08, 0.1], [0.075, 0.75], [0.12, 0.85], [0.12, 0.9]], { n: 14 });
      q.box(s * 0.95, 1.15, 0.5, 0.6, 0.3, 0.6);
    }
    q.box(0, 1.05, 0.45, 1.5, 0.4, 0.42); q.box(0, 1.45, 0.5, 2.8, 0.1, 0.7, { bev: 0.03 }); q.box(0, 1.4, 0.48, 2.6, 0.06, 0.62);
    q.box(0, 0, 0.95, 2.8, 0.04, 0.7);
    q.use('void'); q.face(0, 0.53, 0.25, 1.45, 1.06);
    q.use('gilt'); q.at(0, 1.25, 0.66, 0, () => { q.push(0, 0, 0, 0, PI / 2); q.lathe(0, 0, 0, [[0.16, 0], [0.14, 0.04], [0.06, 0.07], [0, 0.08]], { n: 16, sx: 1.6 }); q.pop(); });
    for (const s of [-1, 1]) q.tube(q3([s * 0.25, 1.3, 0.67], [s * 0.45, 1.12, 0.69], [s * 0.68, 1.32, 0.67], 8), 0.02);
    // fire basket
    for (const s of [-1, 1]) { q.lathe(s * 0.45, 0.04, 0.6, [[0.05, 0], [0.03, 0.1], [0.04, 0.3], [0, 0.4]], { n: 8 }); }
    q.use('iron'); for (let j = 0; j < 8; j++) q.box(-0.42 + j * 0.12, 0.1, 0.55, 0.02, 0.25, 0.02, { bev: 0 });
    q.use('wood'); for (let j = 0; j < 3; j++) q.rod([-0.3, 0.16 + j * 0.05, 0.4 + j * 0.05], [0.3, 0.2 - (j % 2) * 0.04, 0.48 - j * 0.04], 0.05, { n: 7, bottom: true });
    q.glow(0xff5010, 1.5); q.box(0, 0.08, 0.45, 0.6, 0.05, 0.2, { bev: 0 });
  });
  stage(2, q => {
    // overmantel glass and a gilt clock
    q.at(0, 2.9, 0.24, 0, () => gilt(q, 'mirrorG', [0, 0, 1, 1], 1.6, 1.5, { frame: 'gilt', t: 0.12 }));
    q.use('gilt'); q.at(0, 3.8, 0.26, 0, () => { for (let i = -4; i <= 4; i++) q.at(0, 0, 0, 0, () => q.box(0, 0, 0.02, 0.04, 0.3 - Math.abs(i) * 0.03, 0.03, { bev: 0 }), 0, i * 0.3); });
    q.lathe(0, 1.55, 0.55, [[0.2, 0], [0.2, 0.05], [0.12, 0.1], [0.14, 0.3], [0.08, 0.42], [0.02, 0.5], [0, 0.56]], { n: 14, sz: 0.6 });
    q.use(A.mat); discUV(q, 0, 1.8, 0.64, 0.1, A.uv('dial'), 16);
    q.use('void'); q.box(0, 1.8, 0.645, 0.01, 0.08, 0.004, { bev: 0 });
    for (const s of [-1, 1]) { q.use('gilt'); candelabrum(q, s * 1.0, 1.55, 0.55, 0.7, 3); }
  });

  // torchères either side of the hearth
  C.torches = [];
  for (const s of [-1, 1]) {
    const t0 = PHASE.dress[0] + (s > 0 ? 0.04 : 0);
    on('n', q => torchere(q), { at: [s * 2.75, 0, 0.55], show: [t0, 2], move: (g, u) => { const t = ph(u, t0, t0 + 0.12, 'out'); g.position.y = (t - 1) * 2.8; g.rotation.y = (1 - t) * 3 * s; } });
    C.torches.push([s * 2.75 + 0.22, 2.62, A1.n + 0.6]);
  }

  // ---- east and west: tall windows between pilasters
  C.wins = [];
  for (const id of ['w', 'e']) {
    const holes = id === 'w' ? [[-1.6, 1.4, 0.6, 3.9], [1.6, 1.4, 0.6, 3.9]] : [[-1.6, 1.4, 0.6, 3.9]];
    on(id, q => {
      if (live) { q.use('ivory2'); for (const s of [-1, 1]) q.face(s * (Ls / 2 + 1.2), H / 2, -0.02, 2.4, H); }
      wallRun(q, Ls, holes);
      for (const h of holes) windowIn(q, h[0], h[1], h[2], h[3], { frame: 'ivory', depth: 0.25, nx: 2, ny: 5, back: 0.4, k: 0.8 });
      if (id === 'e') {
        q.use('ivory2'); casing(q, 1.6, 1.7, 0, 3.2, { depth: 0, t: 0.16, d: 0.06 });
        q.use('ivory'); q.box(1.6, 3.4, 0.1, 2.3, 0.14, 0.2); q.at(1.6, 3.54, 0.02, 0, () => q.extrude([[-1.15, 0], [1.15, 0], [0, 0.5]], 0.14));
        for (const s of [-1, 1]) { q.use('ivory'); q.box(1.6 + s * 0.425, 0, 0.03, 0.84, 3.2, 0.06); q.use('gilt'); for (const [y, h] of [[0.3, 0.9], [1.45, 1.5]]) boiserie(q, 1.6 + s * 0.425, y, 0.56, h, { z: 0.06, t: 0.03 }); q.ball(1.6 + s * 0.08, 1.3, 0.12, 0.04); }
      }
    }, { move: fwd, show: SEEN });
    pillars(id, [-3.1, 0, 3.1], 0.03);
    holes.forEach((h, i) => {
      const t0 = PHASE.dress[0] + 0.03 * i + (id === 'e' ? 0.05 : 0);
      on(id, q => curtains(q, 0, 1.4, -3.3, 0, { drapes: 'sheer', pole: 'gilt', top: 0.1, bot: -4.0, cw: 0.7, open: 0.8, tie: 0.4, valance: true, cz: 0.2, amp: 0.06 }),
        { at: [h[0], 4.0, 0], show: [t0, 2], move: (g, u) => { g.scale.y = Math.max(0.01, ph(u, t0, t0 + 0.1, 'out')); } });
      const c = C[id], cs = Math.cos(c.yaw), sn = Math.sin(c.yaw);
      C.wins.push({ at: [c.p1[0] + h[0] * cs, 2.25, c.p1[1] - h[0] * sn], n: [sn, 0, cs], w: 1.4, h: 3.3 });
    });
  }
  // ---- south
  const wx = -WIN;
  on('s', q => {
    const holes = [[wx, 1.3, 0.9, 3.9], [-wx, 1.3, 0.9, 3.9]];
    if (live) { q.use('ivory2'); for (const s of [-1, 1]) q.face(s * (Ln / 2 + 1.2), H / 2, -0.02, 2.4, H); }
    wallRun(q, Ln, holes);
    for (const h of holes) if (live && h[0] === wx) { q.use('ivory'); sash(q, h[0], h[1], 1.6, h[3], -0.25, { nx: 2, ny: 3 }); q.face(h[0], 0.92, -0.25, h[1], 0.06); } else windowIn(q, h[0], h[1], h[2], h[3], { frame: 'ivory', depth: 0.25, nx: 2, ny: 4, back: 0.4 });
    bay(q, 0, 1.5); bay(q, -3.2, 1.3); bay(q, 3.2, 1.3);
  }, { move: fwd, show: SEEN });
  pillars('s', [-4.0, 4.0, -0.72, 0.72].slice(0, 2), 0.05);
  for (const x of [wx, -wx]) on('s', q => curtains(q, 0, 1.3, -3, 0, { drapes: 'sheer', pole: 'gilt', top: 0.1, bot: -4.0, cw: 0.6, open: 0.8, tie: 0.3, valance: true, cz: 0.2 }), { at: [x, 4.0, 0], show: [0.48, 2], move: (g, u) => { g.scale.y = Math.max(0.01, ph(u, 0.48, 0.56, 'out')); } });

  // ---- chamfered corners slide in last
  const D = CH * Math.SQRT2;
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
    const x = sx * (A1.x - CH / 2), z = (sz < 0 ? A1.n : A1.s) - sz * CH / 2, yaw = Math.atan2(-sx, -sz), t0 = PHASE.corners[0] + i * 0.015;
    const move = (g, u) => { const t = ph(u, t0, t0 + 0.1, 'out'); g.position.set(x + sx * (1 - t) * 2.2, 0, z + sz * (1 - t) * 2.2); };
    TL.piece(q => {
      wallRun(q, D + 0.1); bay(q, 0, D);
      q.use('ivory'); for (const s of [-1, 1]) pilaster(q, s * (D / 2 - 0.2), 0.3, H - 0.75, { d: 0.08, base: 0.95, flutes: 3 });
      hang(q, A, i % 2 ? 'flowers' : 'land2', 0, 2.6, i % 2 ? 1.0 : 1.2, { gilt: true, frame: 'gilt', h: 1.3 });
    }, { at: [x, 0, z], yaw, show: [t0, 2], move });
    const g = TL.carrier({ at: [x, 0, z], yaw, show: [t0, 2], move });
    if (i < 2) { prop(g, 'sideboard', 0, 0, 0.3, 0, { variant: 'grand' }); prop(g, 'vase', -0.4, 0.95, 0.3, 0, { variant: 'grand', s: 1.3 }); prop(g, 'vase', 0.4, 0.95, 0.3, 0, { variant: 'grand', s: 1.3, min: 1 }); }
    else prop(g, 'plant', 0, 0, 0.6, 0, { variant: 'grand', s: 1.5 });
  });
}

// A bronze bearer holding up a flame, on a black plinth.
function torchere(q) {
  q.use('mahog'); q.box(0, 0, 0, 0.6, 0.85, 0.5); q.use('gilt'); q.box(0, 0.85, 0, 0.66, 0.05, 0.56); q.box(0, 0, 0, 0.66, 0.06, 0.56);
  q.use('bronze');
  q.at(0, 0.9, 0, 0.3, () => {
    q.lathe(0, 0, 0, [[0.2, 0], [0.2, 0.05], [0.15, 0.08], [0, 0.08]], { n: 14 });
    // robed body with a twist
    q.grid(16, 12, (u, v) => {
      const a = u * TAU, prof = [0.15, 0.13, 0.1, 0.11, 0.13, 0.1, 0.09, 0.12, 0.13, 0.05][Math.min(9, Math.floor(v * 9.99))];
      const P = t => { const K = [[0, 0.16], [0.15, 0.12], [0.4, 0.1], [0.55, 0.13], [0.68, 0.085], [0.8, 0.12], [0.9, 0.13], [0.95, 0.06], [1, 0.04]]; let i = 0; while (i < K.length - 2 && K[i + 1][0] < t) i++; const f = (t - K[i][0]) / (K[i + 1][0] - K[i][0]); return mix(K[i][1], K[i + 1][1], f); };
      void prof;
      const rr = P(v) * (1 + Math.sin(a * 7 + v * 6) * 0.12 * (1 - v)), sway = Math.sin(v * 3.5) * 0.04;
      return [Math.sin(a) * rr + sway, 0.08 + v * 1.15, Math.cos(a) * rr * 0.75, 1, u, v];
    }, { wrap: true });
    q.ball(0.0, 1.32, 0.01, 0.085, { sy: 1.2, rows: 6 }); q.ball(0, 1.38, -0.05, 0.06, { rows: 4 });
    q.tube([[0.1, 1.1, 0], [0.24, 1.25, 0.03], [0.22, 1.52, 0.05]], 0.03, { smooth: 4 });
    q.tube([[-0.1, 1.1, 0], [-0.2, 0.92, 0.06], [-0.1, 0.85, 0.14]], 0.03, { smooth: 4 });
    q.lathe(0.22, 1.5, 0.05, [[0.02, 0], [0.03, 0.08], [0.08, 0.14], [0, 0.14]], { n: 10 });
  });
  q.use('torch'); q.ball(0.22 * Math.cos(0.3) + 0.015, 0.9 + 1.72, -0.22 * Math.sin(0.3) + 0.05, 0.07, { sy: 1.5, rows: 5 });
}

// ---------------------------------------------------------------- ceilings
function ceiling({ S, TL, C, live, prop }, hasPoor, hasRich) {
  const lift = u => mix(A0.h, A1.h, riseAt(u));
  if (hasPoor) {
    // four slabs part along the diagonals
    const w = A0.x, d = (A0.s - A0.n) / 2, cz = (A0.n + A0.s) / 2;
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => {
      TL.piece(q => { q.use('lid'); q.box(sx * w / 2, 0, sz * d / 2, w, 0.08, d, { bev: 0 }); q.use('trim'); q.box(sx * w / 2, -0.06, sz * d * 0.5, w, 0.06, 0.12); },
        { at: [0, A0.h, cz], show: [0, 0.4], move: (g, u) => { const t = ph(u, 0.12 + i * 0.02, 0.38); g.position.set(sx * t * 7, lift(u) - 0.1 * Math.min(1, t * 8) - (live ? 0.0 : 0), cz + sz * t * 6); } });
    });
    // the hanging lamp
    const piv = TL.carrier({ at: [0, A0.h, 0], show: [0, 0.2], move: (g, u) => { g.position.y = lift(u) + ph(u, 0.1, 0.2) * 1.5; } });
    const sw = S.group([0, 0, 0], piv);
    S.part(q => { q.use('rubber'); q.cyl(0, -0.6, 0, 0.008, 0.6, { n: 4 }); q.use('lino'); q.lathe(0, -0.78, 0, [[0.24, 0], [0.2, 0.08], [0.06, 0.2], [0, 0.22]], { n: 18 }); q.glow(0xffd8a0, 1.0); q.lathe(0, -0.78, 0, [[0.06, 0.18], [0.19, 0.07], [0.235, 0.005]], { n: 18 }); q.ball(0, -0.72, 0, 0.05); }, { parent: sw, shadow: false });
    S.on((dt, t) => { const k = live ? Math.sin(clamp(TL.u / 0.2, 0, 1) * PI) : 0; sw.rotation.z = Math.sin(t * 5) * 0.25 * k * S.motion; sw.rotation.x = Math.cos(t * 4.1) * 0.15 * k * S.motion; });
  }
  if (!hasRich) return;
  const DR = 2.7;
  const up = (g, u) => { g.position.y = lift(u) + (live ? 0.1 * (1 - ph(u, 0.3, 0.42)) : 0); };
  TL.piece(q => {
    q.use('ivory');
    // a slab with a round opening, seen from below
    q.push(0, 0, 0, 0, PI / 2);
    const x = A1.x + 0.5, z0 = A1.n - CZ - 0.5, z1 = A1.s - CZ + 0.5;
    q.extrude([[-x, z0], [x, z0], [x, z1], [-x, z1]], 0.01, -0.01, { holes: [circle(DR, 48)], back: false });
    q.pop();
    q.lathe(0, 0, 0, [[DR + 0.5, 0], [DR + 0.45, -0.06], [DR + 0.3, -0.08], [DR + 0.2, -0.16], [DR + 0.05, -0.16], [DR, -0.08], [DR, 0.25]], { n: 64 });
    q.use('gilt'); q.torus(0, -0.17, 0, DR + 0.12, 0.025, { n: 64, m: 5 }); q.torus(0, -0.02, 0, DR + 0.7, 0.03, { n: 64, m: 5 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { q.use('ivory2'); rose(q, sx * 3.9, 0, sz * 2.9, 0.5); q.use('gilt'); q.torus(sx * 3.9, -0.01, sz * 2.9, 0.55, 0.02, { n: 32, m: 4 }); }
  }, { at: [0, A1.h, CZ], move: up, show: [0.1, 2] });
  // the dome swells upward and turns into place
  const dome = q => {
    const n = S.tier(16, 24, 48), Dh = 1.5;
    const P = t => [DR * Math.cos(t * PI / 2), 0.25 + Dh * Math.sin(t * PI / 2)];
    q.use('ivory'); q.lathe(0, 0, 0, Array.from({ length: 11 }, (_, i) => P(i / 10)), { n, inside: true });
    q.use('ivory2');
    const ribs = S.tier(12, 16, 24);
    for (let i = 0; i < ribs; i++) { const a = i / ribs * TAU; bar(q, Array.from({ length: 9 }, (_, j) => { const [rr, y] = P(j / 8 * 0.85); return [Math.sin(a) * (rr - 0.02), y - 0.02, Math.cos(a) * (rr - 0.02)]; }), 0.06, 0.06, { up: [0, -1, 0] }); }
    for (const t of [0.2, 0.42, 0.64, 0.85]) { const [rr, y] = P(t); q.torus(0, y - 0.02, 0, rr - 0.03, 0.035, { n, m: 4 }); }
    // a gallery of little balusters around the springing
    if (S.lv > 0) for (let i = 0; i < 72; i += S.lv > 1 ? 1 : 2) q.ring(i / 72 * TAU, DR - 0.08, 0.02, () => q.lathe(0, 0, 0, [[0.03, 0], [0.04, 0.08], [0.018, 0.18], [0.03, 0.24]], { n: 6 }));
    q.torus(0, 0.28, 0, DR - 0.08, 0.05, { n, m: 5 });
    q.use('gilt'); rose(q, 0, 0.25 + Dh - 0.05, 0, 0.6);
  };
  TL.piece(dome, { at: [0, A1.h, CZ], show: [0.1, 2], move: (g, u) => { up(g, u); const t = ph(u, ...PHASE.dome); g.scale.set(1, Math.max(0.05, t), 1); g.rotation.y = (1 - t) * 1.5; } });
  // an iris of petals closes the opening until then
  if (live) for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    TL.piece(q => { q.use('ivory2'); q.prism([[0, -DR], [-1.15, 0.05], [1.15, 0.05]], -0.04, 0.04, { back: true }); q.use('gilt'); q.box(0, -0.06, -DR / 2, 0.04, 0.03, DR); },
      { show: [0.1, PHASE.dome[1]], move: (g, u) => { up(g, u); const t = ph(u, PHASE.dome[0] + 0.02, PHASE.dome[1]); g.rotation.order = 'YXZ'; g.rotation.y = a; g.rotation.x = t * 1.9; g.position.x = Math.sin(a) * (DR + t * 0.5); g.position.z = CZ + Math.cos(a) * (DR + t * 0.5); g.position.y += 0.05 + t * 0.6; g.scale.setScalar(1 - t * 0.6); } });
  }
  // a ring of lamps hidden in the cove washes the dome
  const cove = S.def('cove', S.glowMat(0xffd8a0, 1.6));
  TL.piece(q => { q.use('cove'); q.torus(0, 0.0, 0, DR - 0.02, 0.03, { n: 48, m: 4 }); }, { at: [0, A1.h, CZ], move: up, shadow: false });
  if (live) { const c0 = cove.color.clone(); TL.add(0.5, 0.66, t => cove.color.copy(c0).multiplyScalar(0.02 + t)); }
}

// ---------------------------------------------------------------- outside the window
function yard({ S, on, C }) {
  const wx = -WIN;
  on('s', q => {
    q.at(wx, 0, -0.1, PI, () => {
      // brick face around the opening, deep enough to hide the works
      q.use('brick'); wallFace(q, 9, 7, [[0, 1.1, 0.95, 2.25]], { z: 0.32 }); q.at(0, 0, 0.31, PI, () => { q.use('void'); wallFace(q, 9, 7, [[0, 1.1, 0.95, 2.25]]); });
      for (const [a, b] of [[-0.55, 0.55]]) { q.box(a - 0.01, 0.95, 0.16, 0.02, 1.3, 0.32, { bev: 0 }); q.box(b + 0.01, 0.95, 0.16, 0.02, 1.3, 0.32, { bev: 0 }); q.box(0, 2.25, 0.16, 1.1, 0.02, 0.32, { bev: 0 }); }
      q.use('trim'); q.box(0, 0.87, 0.25, 1.4, 0.08, 0.4);
      q.use('nero'); q.flat(0, 0.005, 1.6, 9, 3);
      q.use('brick'); q.at(0, 0, 2.6, PI, () => q.face(0, 3, 0, 9, 6));
      for (const s of [-1, 1]) q.at(s * 4.5, 0, 1.4, -s * PI / 2, () => q.face(0, 3, 0, 3, 6));
      q.use('iron'); pipe(q, [[1.3, 0, 0.42], [1.3, 6, 0.42]], 0.05);
      q.lathe(-1.6, 0, 0.8, [[0.25, 0], [0.3, 0.8], [0.32, 0.82], [0.1, 0.9], [0, 0.92]], { n: 14 });
    });
  });
  S.light(wx + 1, 3, -1.8, { color: 0x90b0a0, intensity: 5, range: 6, parent: C.s.g });
  S.light(wx + 0.3, 1.3, 0.5, { color: 0xffc080, intensity: 2.5, range: 2.5, parent: C.s.g, haze: 0 });
}

// ---------------------------------------------------------------- the table
function candelabrum(q, x, y, z, s = 1, arms = 5, flames) {
  const keep = q.mat;
  q.at(x, y, z, 0, () => {
    q.lathe(0, 0, 0, [[0.1, 0], [0.1, 0.02], [0.04, 0.06], [0.025, 0.12], [0.045, 0.18], [0.02, 0.26], [0.035, 0.34], [0.02, 0.42], [0.04, 0.46], [0, 0.46]], { n: 10 });
    const tips = [[0, 0.46, 0]];
    for (let i = 1; i < arms; i++) {
      const side = i % 2 ? 1 : -1, k = Math.ceil(i / 2), L = 0.13 * k, ty = 0.42 - k * 0.03;
      q.tube(c3([0, 0.26, 0], [side * L * 0.5, 0.16, 0], [side * L, 0.24, 0], [side * L, ty - 0.03, 0], 8), 0.011, { n: 5 });
      q.lathe(side * L, ty - 0.04, 0, [[0.01, 0], [0.04, 0.03], [0.03, 0.04], [0, 0.04]], { n: 8 });
      tips.push([side * L, ty, 0]);
    }
    q.use('wax'); for (const t of tips) q.cyl(t[0], t[1], t[2], 0.011, 0.2, { n: 8 });
    if (flames) for (const t of tips) flames.push(q.world(t[0], t[1] + 0.2, t[2]));
    else { q.glow(0xffb050, 5); for (const t of tips) q.ball(t[0], t[1] + 0.225, t[2], 0.012, { sy: 2.2, rows: 3, n: 6 }); }
  }, 0, 0, s);
  q.use(keep);
}
function dinette(q) { // tubular chrome and red vinyl
  q.use('chrome');
  for (const s of [-1, 1]) { q.tube([[s * 0.19, 0, 0.2], [s * 0.19, 0.42, 0.2], [s * 0.19, 0.42, -0.2], [s * 0.19, 0.9, -0.26]], 0.013, { bend: 0.06 }); q.tube([[s * 0.19, 0.42, -0.18], [s * 0.19, 0, -0.22]], 0.013); }
  q.rod([-0.19, 0.15, 0.2], [0.19, 0.15, 0.2], 0.01);
  q.use('vinyl'); q.box(0, 0.41, 0, 0.42, 0.06, 0.42, { bev: 0.025 }); q.box(0, 0.64, -0.24, 0.4, 0.26, 0.05, { bev: 0.02, rx: -0.12 });
}
function throne(q) { // carved mahogany and crimson velvet
  q.use('mahog');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) q.lathe(sx * 0.22, 0, sz * 0.21, [[0.02, 0], [0.03, 0.08], [0.022, 0.2], [0.04, 0.32], [0.035, 0.4]], { n: 8 });
  q.box(0, 0.36, 0, 0.52, 0.07, 0.5);
  for (const s of [-1, 1]) q.tube([[s * 0.22, 0.4, -0.22], [s * 0.24, 0.75, -0.27], [s * 0.2, 1.02, -0.3]], 0.025, { smooth: 3 });
  q.tube([[-0.22, 1.0, -0.3], [0, 1.1, -0.31], [0.22, 1.0, -0.3]], 0.035, { smooth: 4 });
  q.ball(0, 1.13, -0.31, 0.045, { rows: 4 });
  q.use('gilt'); for (const s of [-1, 1]) q.ball(s * 0.21, 1.05, -0.3, 0.03, { rows: 3, n: 6 });
  q.use('red'); q.box(0, 0.42, 0.01, 0.48, 0.08, 0.47, { bev: 0.035 });
  q.at(0, 0.55, -0.27, 0, () => q.extrude(archway(0.38, 0.48, 0.12, 8), 0.05, -0.02, { bev: 0.02 }), -0.1);
}
function setting(q, rich, i) {
  q.use('porcelain');
  if (!rich) {
    q.lathe(0, 0, 0, [[0.05, 0], [0.1, 0.03], [0.11, 0.06], [0.1, 0.06], [0.05, 0.015], [0, 0.015]], { n: 14 });
    q.use('food'); q.tint(0x8a6a30); q.disc(0, 0.045, 0, 0.095, 12); q.grey(1);
    q.use('porcelain'); cup(q, 0.17, 0, -0.05, 0.04);
    q.use('chrome'); q.box(-0.15, 0, 0, 0.015, 0.006, 0.17, { bev: 0 });
    return;
  }
  q.use('gilt'); plate(q, 0, 0, 0, 0.16);
  q.use('porcelain'); plate(q, 0, 0.008, 0, 0.13); plate(q, -0.24, 0, -0.14, 0.08);
  q.use('food'); q.tint([0xb0602a, 0x7a3a20, 0xc8a040, 0x6a7a30][i % 4]); q.ball(0, 0.02, 0, 0.05, { sy: 0.5, from: 0, rows: 3 }); q.tint(0x4a6a2a); q.ball(0.06, 0.02, 0.03, 0.025, { rows: 3 }); q.tint(0xd8b070); q.ball(-0.24, 0.015, -0.14, 0.035, { sy: 0.7, rows: 3 }); q.grey(1);
  q.use('silver'); for (const s of [-1, 1]) for (const k of [0, 1]) q.box(s * (0.19 + k * 0.03), 0, 0.02, 0.014, 0.006, 0.19 - k * 0.03, { bev: 0 });
  q.use(q.level > 1 ? 'glass' : 'silver');
  for (const [x, z, h] of [[0.17, -0.16, 0.18], [0.25, -0.1, 0.14]]) q.lathe(x, 0, z, [[0.035, 0], [0.005, 0.01], [0.005, h * 0.45], [0.035, h * 0.65], [0.03, h]], { n: 10 });
  q.use('food'); q.tint(0x5a0a10); q.cyl(0.17, 0.1, -0.16, 0.015, 0.03, { r2: 0.03, n: 8 }); q.grey(1);
}
const cloche = (q, s = 1) => { q.use('silver'); q.lathe(0, 0, 0, [[0.2, 0], [0.21, 0.015], [0.17, 0.02], [0.165, 0.08], [0.13, 0.15], [0.06, 0.19], [0.02, 0.2], [0.03, 0.23], [0, 0.25]].map(([a, b]) => [a * s, b * s]), { n: 20, sx: 1.25 }); };

function board({ S, TL, live, prop }, hasPoor, hasRich) {
  // The top is two ends that draw apart and a leaf that lengthens between them.
  const END = 0.75, D0 = 0.95;
  const endAt = (s, u) => s * (tableW(u) / 2 - END / 2);
  for (const s of [-1, 1]) TL.piece(q => {
    q.use('linen'); cloth(q, END, D0, TOP, 0.32, { only: s });
    q.use('wood'); for (const z of [-1, 1]) q.lathe(s * (END / 2 - 0.1), 0, z * (D0 / 2 - 0.1), [[0.025, 0], [0.035, 0.1], [0.025, 0.2], [0.04, 0.45], [0.04, TOP - 0.02]], { n: 8 });
  }, { at: [endAt(s, 0), 0, 0], move: (g, u) => { g.position.x = endAt(s, u); g.scale.z = tableD(u) / D0; } });
  if (hasRich) TL.piece(q => { q.use('linen'); cloth(q, 1, D0, TOP, 0.32, { sides: 'z' }); q.use('mahog'); q.lathe(0, 0, 0, [[0.3, 0], [0.3, 0.05], [0.08, 0.15], [0.1, 0.4], [0.06, TOP - 0.02]], { n: 12 }); },
    { show: [PHASE.table[0] + 0.001, 2], move: (g, u) => { g.scale.set(Math.max(0.01, tableW(u) - END * 2 + 0.01), 1, tableD(u) / D0); } });

  // chairs and place settings travel with their diners
  SEATS.forEach((s, i) => {
    const at = (g, u, inset = 0) => { const [x, z] = seatAt(s, u); g.position.set(x + Math.sin(s[4]) * inset, 0, z + Math.cos(s[4]) * inset); };
    const sw = PHASE.swap + i * 0.012, inset = i < 2 ? 0.5 : 0.48;
    if (hasPoor) {
      TL.piece(dinette, { yaw: s[4], show: [0, sw + 0.03], move: (g, u) => { at(g, u); const t = ph(u, sw - 0.02, sw + 0.03); g.scale.set(1 - t * 0.5, Math.max(0.01, 1 - t), 1 - t * 0.5); } });
      TL.piece(q => setting(q, false, i), { yaw: s[4] + PI, show: [0, sw], move: (g, u) => { at(g, u, inset); g.position.y = TOP + 0.008; g.scale.setScalar(Math.max(0.01, 1 - ph(u, sw - 0.04, sw))); } });
    }
    if (hasRich) {
      TL.piece(throne, { yaw: s[4], show: [sw - 0.02, 2], move: (g, u) => { at(g, u); const t = ph(u, sw - 0.02, sw + 0.06, 'back'); g.scale.set(0.6 + 0.4 * t, Math.max(0.01, t), 0.6 + 0.4 * t); } });
      TL.piece(q => setting(q, true, i), { yaw: s[4] + PI, show: [sw, 2], move: (g, u) => { at(g, u, inset + 0.02); const t = ph(u, sw, sw + 0.08, 'back'); g.position.y = TOP + 0.008 + (1 - Math.min(1, t)) * 0.3; g.scale.setScalar(Math.max(0.01, t)); g.rotation.y = s[4] + PI + (1 - t) * 3; } });
    }
  });

  if (hasPoor) TL.piece(q => { // the remains of a plain supper
    q.use('food'); q.tint(0xb03a20); q.lathe(0.05, 0, 0.02, [[0.1, 0], [0.14, 0.08], [0.13, 0.08], [0.09, 0.01], [0, 0.01]], { n: 12 });
    q.tint(0xa87840); for (let i = 0; i < 4; i++) q.ball(0.05 + Math.cos(i * 1.7) * 0.05, 0.07, 0.02 + Math.sin(i * 1.7) * 0.05, 0.045, { sy: 0.7, rows: 3 });
    q.tint(0xe0c060); q.box(-0.2, 0.01, -0.12, 0.1, 0.04, 0.06);
    q.tint(0x2a1408); bottle(q, 0.12, 0, -0.2, 0.22, 0.032); bottle(q, -0.12, 0, 0.2, 0.22, 0.032);
    q.tint(0x8a1a10); bottle(q, 0.22, 0, 0.14, 0.2, 0.03); q.grey(1);
    q.use('porcelain'); plate(q, -0.2, 0, -0.12, 0.09); for (const x of [-0.05, 0]) q.cyl(x - 0.05, 0, 0.2, 0.015, 0.07, { r2: 0.012, n: 8 });
  }, { at: [0, TOP + 0.008, 0], show: [0, PHASE.table[0] + 0.03], move: (g, u) => { const t = ph(u, PHASE.table[0] - 0.03, PHASE.table[0] + 0.03); g.scale.setScalar(Math.max(0.01, 1 - t)); g.rotation.y = t * 4; } });

  if (!hasRich) return;
  // the feast arrives piece by piece, from the middle outward
  const flames = [];
  const serve = (x, z, i, fn, yaw = 0) => {
    const t0 = PHASE.serve[0] + Math.abs(x) / 1.4 * 0.1 + (i % 3) * 0.015;
    return TL.piece(fn, { at: [x, TOP + 0.008, z], yaw, show: [t0, 2], move: (g, u) => { const t = ph(u, t0, t0 + 0.07, 'back'); g.position.x = x * (0.3 + 0.7 * tableAt(u)); g.scale.set(Math.max(0.01, 0.3 + 0.7 * t), Math.max(0.01, t), Math.max(0.01, 0.3 + 0.7 * t)); g.rotation.y = yaw + (1 - Math.min(t, 1)) * 2.5; } });
  };
  const lit = [];
  [[-0.95, 0], [0.95, 0]].forEach(([x, z], i) => {
    const f = [];
    const g = serve(x, z, i, q => { q.use('gilt'); candelabrum(q, 0, 0, 0, 0.85, 5, f); }, i ? 0.15 : -0.15);
    if (g) lit.push({ g, f }); else flames.push(...f);
  });
  serve(-0.42, 0.02, 0, q => cloche(q, 0.9)); serve(0.42, -0.02, 1, q => cloche(q, 0.9));
  serve(0, 0, 2, q => { // epergne heaped with fruit
    q.use('silver'); q.lathe(0, 0, 0, [[0.1, 0], [0.03, 0.05], [0.025, 0.2], [0.16, 0.26], [0.17, 0.29], [0.02, 0.27], [0.02, 0.42], [0.09, 0.46], [0, 0.46]], { n: 16 });
    q.use('food'); const cols = [0xc86a18, 0x8a1a18, 0x6a8a2a, 0x4a1a4a, 0xd8b030];
    for (let i = 0; i < 12; i++) { q.tint(cols[i % 5]); const a = i * 2.4, rr = i < 8 ? 0.1 : 0.04; q.ball(Math.cos(a) * rr, i < 8 ? 0.31 : 0.5, Math.sin(a) * rr, 0.04, { rows: 4 }); }
  });
  serve(-1.35, 0.12, 0, q => { q.use('silver'); q.lathe(0, 0, 0, [[0.05, 0], [0.07, 0.08], [0.04, 0.2], [0.05, 0.24], [0, 0.3]], { n: 12 }); q.tube(q3([0.06, 0.08, 0], [0.14, 0.12, 0], [0.13, 0.22, 0], 5), 0.012); });
  serve(1.35, -0.12, 1, q => { q.use('porcelain'); q.lathe(0, 0, 0, [[0.06, 0], [0.1, 0.06], [0.11, 0.1], [0, 0.06]], { n: 12, sx: 1.4 }); });
  serve(0.1, 0.3, 2, q => { q.use('porcelain'); plate(q, 0, 0, 0, 0.13); q.use('food'); q.tint(0x9a5a2a); q.ball(0, 0.02, 0, 0.09, { sy: 0.6, from: 0, rows: 4 }); });
  serve(-0.1, -0.3, 1, q => { q.use('silver'); q.box(0, 0, 0, 0.16, 0.015, 0.08); for (const s of [-1, 1]) q.lathe(s * 0.04, 0.015, 0, [[0.025, 0], [0.02, 0.08], [0.01, 0.11], [0, 0.12]], { n: 8 }); });
  for (const [x, z, i] of [[-1.3, -0.2, 2], [1.3, 0.2, 0]]) serve(x, z, i, q => { q.use('food'); q.tint(0x10281a); bottle(q, 0, 0, 0, 0.32, 0.04); });

  // candle flames catch one after another
  const all = live ? lit.flatMap(l => l.f.map(p => ({ g: l.g, p: new THREE.Vector3(...p) }))) : flames.map(p => ({ p: new THREE.Vector3(...p) }));
  const geo = new THREE.SphereGeometry(0.009, 6, 5).scale(1, 2.2, 1).translate(0, 0.022, 0);
  const im = new THREE.InstancedMesh(geo, S.glowMat(0xffa040, 4), all.length); im.userData.own = true; im.frustumCulled = false; S.root.add(im);
  const M = new THREE.Matrix4(), P = new THREE.Vector3();
  S.on((dt, t) => {
    all.forEach((f, i) => {
      const k = live ? ph(TL.u, PHASE.candles[0] + i * 0.007, PHASE.candles[0] + i * 0.007 + 0.02, 'back') : 1;
      P.copy(f.p); if (f.g) { f.g.updateMatrix(); P.applyMatrix4(f.g.matrix); }
      const w = 1 + Math.sin(t * 11 + i * 3) * 0.08 * S.motion;
      M.makeScale(k, k * w, k).setPosition(P); im.setMatrixAt(i, M);
    });
    im.instanceMatrix.needsUpdate = true;
  });
  TL.flames = true;
}

// ---------------------------------------------------------------- light
function lights({ S, TL, C, live }, hasPoor, hasRich) {
  const bag = S.node('bag'); S.prop('doctorBag', 0, 0, 0, 0, { parent: bag, dynamic: true, state: { open: 1 }, contact: false });
  if (hasPoor) {
    const key = S.light(0, 2.0, 0, { target: [0, 0, 0], color: 0xffc890, intensity: 16, range: 7, angle: 1.15, penumbra: 0.7, shadow: true, priority: 3, vol: 0.2 });
    const fillL = S.light(0, 2.2, 0.3, { color: 0xffc090, intensity: 4, range: 7 });
    const lamp = S.light(0, 1.1, 0.1, { color: 0xffa050, intensity: 5, range: 5, parent: C.lampG });
    const ember = S.light(0, 0.4, 0.8, { color: 0xff6020, intensity: 2.5, range: 3.5, flicker: 'fire', parent: C.n.g, min: 1 });
    const back = S.light(0.5, 2.3, 2.6, { color: 0xc8b8a0, intensity: 2.5, range: 6, min: 1 });
    if (live) TL.add(0, 0.5, (t, u) => {
      const fl = u > 0 && u < 0.2 ? 1 - 0.35 * S.flashK * (Math.sin(u * 700) > 0.3 ? 1 : 0) : 1;
      const k = (1 - ph(u, 0.12, 0.3)) * fl; key.k(k); fillL.k(k); back.k(1 - ph(u, 0.2, 0.4)); lamp.k(1 - ph(u, 0.2, 0.34)); ember.k(1 - ph(u, 0.3, 0.4));
      key.obj.position.y = 2.0 + riseAt(u) * 2;
    }, 'lin');
  }
  if (live) {
    // the cold working light of the machines while the room is between lives
    const work = S.light(0, 3.5, 0.5, { color: 0x9ad8c8, intensity: 16, range: 14, cast: false, dynamic: true });
    const seam = S.light(0, 1.2, -1.8, { color: 0xffa850, intensity: 6, range: 8, cast: false, dynamic: true });
    TL.add(0, 1, (t, u) => { const k = ph(u, 0.08, 0.25) * (1 - ph(u, 0.55, 0.75)); work.k(k); seam.k(k * (1 - ph(u, 0.4, 0.5))); }, 'lin');
  }
  if (hasRich) {
    const L = [];
    const add = (h, a = PHASE.lamps[0], b = PHASE.lamps[1]) => { L.push([h, a, b]); return h; };
    add(S.light(0, 3.6, 0.3, { target: [0, 0, 0], color: 0xffd8a8, intensity: 70, range: 12, angle: 0.75, penumbra: 0.8, shadow: true, priority: 3, vol: 0.1 }), 0.58, 0.72);
    add(S.light(0, 3.0, CZ + 1.2, { color: 0xffd0a0, intensity: 10, range: 11 }), 0.58, 0.72);
    add(S.light(0, 5.0, CZ, { color: 0xffe0b8, intensity: 8, range: 5, min: 1 }), 0.5, 0.65);
    C.torches.forEach((p, i) => add(S.light(p[0], p[1] + 0.1, p[2] + 0.3, { color: 0xffc080, intensity: 12, range: 7 }), 0.6 + i * 0.03, 0.68 + i * 0.03));
    add(S.light(0, 0.5, A1.n + 1.3, { color: 0xff7028, intensity: 8, range: 5, flicker: 'fire', min: 1 }), 0.45, 0.55);
    for (const s of [-1, 1]) add(S.light(s * 0.95, 1.9, 0.3, { color: 0xffa850, intensity: 1.5, range: 4, flicker: 'candle', min: 1 }), ...PHASE.candles);
    add(S.light(0, 2.5, 4.2, { color: 0xffe0c0, intensity: 5, range: 9, min: 1 }));
    C.wins.slice(0, 2).forEach((w, i) => add(windowLight(S, w, { color: 0x8fb0b8, intensity: 90, beam: 0.08, vol: 0.3, drop: 0.6, side: 0.2, shadow: i === 0, len: 6 }), 0.45, 0.6));
    if (live) {
      TL.add(0, 1, (t, u) => { for (const [h, a, b] of L) h.k(ph(u, a, b)); }, 'lin');
    }
    const fire = S.emit('fire', 0, 0.2, A1.n + 0.45, { size: 0.5, light: false, smoke: false });
    if (live) { let lit = null; TL.add(0, 1, (t, u) => { const w = u > 0.5; if (w !== lit) { lit = w; fire.set({ on: w }); } }, 'lin'); }
    S.emit('motes', 0, 2.5, 0.5, { size: [8, 4, 7], rate: 0.5, min: 2 });
  }
}
