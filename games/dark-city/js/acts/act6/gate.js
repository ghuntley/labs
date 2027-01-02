// An arched iron scaffold in amber light, and further along the same wall a pair of tall wrought doors.
import { smooth } from '../../core/util.js';
import { PI, TAU, H, arc, lerp } from '../act3/geo.js';
import { glow } from '../act3/kit.js';
import { PROF, holed, windowAt, cable, pipe } from '../act3/parts.js';
import { L, doorsOpen } from './reel.js';
import { T } from './tuning.js';
import { backdrop, furn } from './kit.js';
import { Vapour } from './air.js';
import { kit } from './models.js';
import { puppet } from './doctor.js';
import { smallWatch } from './watch.js';

const AMBER = 0xffc890;
export const look = ['alley', {
  sky: 'none', fog: 0.03, fogH: 0.05, fogCol: [0.008, 0.008, 0.004], fogMax: 0.85, sunI: 0,
  amb: [0.014, 0.015, 0.009], gnd: [0.01, 0.009, 0.005], envI: 0.05, haze: 0.4, vol: 0.8, wet: 0.35, exp: 1.0, bloom: 0.14,
  lampCast: 0.5, lampCol: [1, 0.88, 0.5], rim: [0.05, 0.048, 0.03], rimL: 0.3, fill: [0.012, 0.012, 0.008], tint: [1, 1.03, 0.9],
  mid: [1.0, 1.1, 0.8], shadow: [0.95, 1.08, 0.92], high: [1.02, 1.06, 0.88], olive: 1, vig: 1, con: 1.2, sat: 1.0,
}];
export const looks = {
  doors: ['underworld', {
    sky: 'none', fog: 0.04, fogH: 0.03, fogCol: [0.002, 0.008, 0.008], fogMax: 0.92, sunI: 0, amb: [0.01, 0.026, 0.026], gnd: [0.005, 0.012, 0.012], envI: 0.08,
    haze: 0.6, vol: 1, wet: 0.5, exp: 1.2, lampCast: 0.5, lampCol: [0.75, 0.95, 0.8], coolCast: 0.8, rim: [0.03, 0.07, 0.07], fill: [0.008, 0.014, 0.014], con: 1.2,
    tint: [1, 1.02, 0.98], shadow: [0.75, 1.1, 1.02], mid: [1.0, 1.06, 0.98],
  }],
};
export const shadowRange = 12;

const IRON = 'gilt6', TEAL = 'teal6', WALL = 'wall6';
const DX = L.doorX, DZ = L.doorZ, DW = L.doorW, DH = L.doorH;
const VENT = [-1.05, 0, -2.8], BACK = -9;

export async function build(P) {
  const { D, r } = P, g = P.geo();
  const [K, watch] = await Promise.all([kit(D, 'works'), smallWatch(P),
    ...(D.min ? [] : [furn(P, 'crates', [3.0, 0, -6.2], 0.4), furn(P, 'barrel', [-3.0, 0, -5.8], 1), furn(P, 'barrel', [-3.6, 0, -5.3], 2)])]);
  D.def(IRON, 'painted', { rough: 0.45, wear: 1.4, grime: 1.3, seam: false, metal: 0.3 }, 0x6e6440);
  D.def(TEAL, 'painted', { rough: 0.36, wear: 1.3, grime: 1.1, seam: false, metal: 0.5 }, 0x46605e);
  D.def(WALL, 'plasterWorn', { grime: 1.4, seam: false }, 0x6e6446);
  D.def('deck6', 'concrete', { grime: 1.2, seam: [1.5, 2, 0.01], pool: 0.6, rough: 0.6 }, 0x34322e);
  backdrop(P, [0.05, 0.06, 0.06], [0.02, 0.025, 0.028]);
  const W = K({ iron: IRON, gate: TEAL, brass: 'metal#b08a40', red: 'paint#5a2a1c', dial: 'paint#b8b0a0', shade: 'paint#2e3a2c', glow: glow(AMBER, 3), wood: 'paint#3a2e22', steel: 'paint#4a4a48', '*': IRON });

  // ---- floor
  g.m('deck6'); g.floor(-10, BACK, 10, 6, 0); g.floor(DX - 8, DZ - 0.5, DX + 8, DZ + 8, 0);

  // ---- the scaffold
  // the post that frames him on the left, and its fellow on the right
  W.put(g, 'column', -0.68, 0, 0.0, { s: [0.5, 1, 0.5] });
  W.put(g, 'column', 1.25, 0, -1.8, { s: [0.65, 1, 0.65] });
  W.put(g, 'arch', 0, 0, -3.6, { s: [0.85, 0.68, 1] });
  W.put(g, 'arch2', 0.3, 0, -5.2, { s: [0.85, 0.62, 1] });
  for (let i = 1; i < 8; i++) { const a = i / 8 * PI, c = Math.cos(a), s = Math.sin(a); W.span(g, 'brace', [c * 2.55, (0.7 + s * 3) * 0.68, -3.6], [0.3 + c * 3.06, (1.2 + s * 3.6) * 0.62, -5.2], 6, 0.5); }
  W.put(g, 'railing', -1.5, 0, -3.3, { s: [1, 1.2, 1] }); W.put(g, 'railing', 1.5, 0, -3.3, { s: [1, 1.2, 1] });
  for (const s of [-1, 1]) {
    for (const z of [1.5, -3.6, -5.2]) W.put(g, 'column', s * 3.5, 0, z);
    W.put(g, 'girder', s * 3.5, 4.0, -2, { ry: H, s: [1.2, 1, 1] });
    W.span(g, 'brace', [s * 3.5, 0.2, 1.5], [s * 3.5, 3.9, -3.6]);
    W.span(g, 'brace', [s * 3.5, 3.9, 1.5], [s * 3.5, 0.2, -3.6]);
  }
  W.put(g, 'column', -2.3, 0, -6.4, { s: [1.1, 1.4, 1.1] });
  W.put(g, 'lattice', 2.6, 0, -6.6, { s: [1.1, 1.4, 1.1] });
  W.put(g, 'girder', 0, 2.95, -3.6); W.put(g, 'girder', 0, 3.4, -5.2); W.put(g, 'girder', 0, 3.6, 0.0, { s: [1, 0.7, 0.7] });
  W.span(g, 'brace', [3.0, 0.3, -3.8], [0.8, 2.9, -3.8]);
  W.span(g, 'brace', [3.2, 3.3, -5.4], [1.0, 0.4, -5.4]);
  W.span(g, 'brace', [-3.1, 0.3, -3.8], [-1.2, 2.9, -3.8]);
  W.put(g, 'stair', 3.4, 0, -4.0, { ry: 1.2, s: 0.8 });
  W.put(g, 'vent', ...VENT, 0.25);
  g.m('paint#151515'); cable(g, [-3.5, 3.8, 1], [3.5, 3.9, -2], 1.2, 0.012); cable(g, [-0.68, 3.4, 0.0], [1.25, 3.2, -1.8], 1.0, 0.01);
  g.m('paint#4a4638'); pipe(g, [[-2.6, 0, BACK + 0.3], [-2.6, 8, BACK + 0.3]], 0.09); pipe(g, [[1.9, 0, BACK + 0.3], [1.9, 4.4, BACK + 0.3], [8, 4.4, BACK + 0.3]], 0.12);

  // ---- the wall behind, with a dark doorway
  g.at(0, 0, BACK, () => {
    const holes = [[-0.6, 1.6, 0, 2.3], [-4.5, 1.3, 1.0, 2.4], [4.5, 1.3, 1.0, 2.4]];
    g.m(WALL); holed(g, -12, 12, 0, 2.9, holes, 0);
    g.with({ bev: 0 }, () => { for (const [x, w, y0, y1] of holes.slice(1)) windowAt(g, x, y0, w, y1 - y0, { wall: WALL, depth: 0.3, lit: x < 0 ? 0xc09040 : null, k: 0.25, stone: 'slab#7a7054', frame: 'paint#2a2620', panes: [2, 4] }); });
    g.m('paint#0c0b09'); g.wall(-1.5, 0, 0.3, 2.4, -0.6); g.box(-1.5, 0, -0.6, -1.4, 2.4, 0, { bev: 0 }); g.box(0.2, 0, -0.6, 0.3, 2.4, 0, { bev: 0 }); g.box(-1.5, 2.3, -0.6, 0.3, 2.4, 0, { bev: 0 });
    g.m('slab#6e664e');
    g.run(-12, 12, 2.7, 0, PROF.eave(0.4, 0.3));
    for (const x of [-1.6, 0.4]) g.box(x - 0.2, 0, 0, x + 0.2, 2.7, 0.2);
    for (const [a, b] of [[-12, -1.8], [0.6, 12]]) g.run(a, b, 0, 0, [[0.1, 0], [0.1, 0.7], [0, 0.8]]);
  });
  // blocks rising behind, leaving a patch of sky
  g.m(WALL + '*0.6'); g.box(3.5, 0, BACK - 20, 14, 30, BACK - 4, { bev: 0 }); g.box(-20, 0, BACK - 24, -2.5, 24, BACK - 8, { bev: 0 });
  g.m(glow(0xc09050, 0.2)); g.rect(5.5, 4.2, BACK - 3.98, 1.1, 1.6);

  // ---- the great doors
  g.at(DX, 0, DZ, () => {
    const hw = DW / 2;
    W.put(g, 'portal', 0, 0, 0);
    g.m(WALL + '*0.6'); holed(g, -10, 10, 0, 14, [[0, DW + 1.6, 0, DH + 0.8]], -0.5);
    const deep = 13;
    for (let i = 0; i < 4; i++) W.put(g, 'passage', 0, 0, -2.8 - i * 3, 0, { glow: i === 1 ? glow(0xffb060, 0.8) : null });
    g.m('slab#2a3434');
    for (const s of [-1, 1]) g.box(s * 3.3, 0, -deep - 1, s * 3.5, 7.5, -0.6, { bev: 0 });
    g.box(-3.5, 7.3, -deep - 1, 3.5, 7.5, -0.6, { bev: 0 }); g.wall(-3.5, 0, 3.5, 7.5, -deep - 1);
    g.m('deck6'); g.floor(-3.5, -deep - 1, 3.5, 0, 0.005);
    g.m(glow(0xc89a50, 0.12)); for (const x of [-1.6, 0, 1.6]) g.poly([[x - 0.4, 1.2], [x + 0.4, 1.2], ...arc(x, 3.0, 0.4, 0, PI, 8)], -deep - 0.98);
    g.m(glow(0xd8a050, 0.45)); g.rect(0, 4.4, -deep - 0.98, 5, 0.14);
  });
  P.out(g);
  const leaves = [-1, 1].map(s => P.part(q => W.put(q, 'leaf', 0, 0, 0, { s: [-s, 1, 1] }), { at: [DX + s * DW / 2, 0, DZ - 0.1] }));

  // ---- light
  const lamp = P.part(q => { W.put(q, 'lamp', 0, 0, 0); q.halo(0, -1.2, 0, 0.7, AMBER, 0.12); }, { at: [-1.3, 3.45, 0.0], shadow: false });
  // the key falls from high on the left
  const key = P.light([-1.9, 2.5, 1.0], { target: [0, 1.45, -0.2], color: AMBER, intensity: 12, range: 9, angle: 0.4, penumbra: 0.7, shadow: true, priority: 3, haze: 0.1, cast: false });
  const rim = P.light([1.1, 2.6, -1.4], { color: 0xffd090, intensity: 4.5, range: 5, haze: 0, priority: 2, cast: false });
  const fill = P.light([1.4, 1.5, 2.0], { color: 0xc8c0a0, intensity: 0.35, range: 5, haze: 0, cast: false, lv: 1 });
  const back = P.light([-1.5, 5.5, -5.5], { target: [0.8, 1.2, BACK], color: 0xffc070, intensity: 34, range: 12, angle: 0.6, penumbra: 0.8, haze: 0.15, cast: false });
  const back2 = P.light([2.0, 3.2, -1.4], { target: [0.6, 1.8, -4], color: 0xffc070, intensity: 10, range: 9, angle: 0.7, penumbra: 0.8, haze: 0, cast: false });
  const cold = P.light([DX + 0.8, 6, DZ + 3], { target: [DX, 1.5, DZ - 0.5], color: 0x80c8c0, intensity: 0, range: 14, angle: 0.65, penumbra: 0.7, shadow: true, cast: false, priority: 4, haze: 0.25 });
  const cold2 = P.light([DX - 1.6, 2.4, DZ + 2], { color: 0x70b8b8, intensity: 0, range: 6, cast: false, haze: 0 });
  const warm2 = P.light([DX + 0.8, 3.0, DZ + 1.8], { target: [DX, 1, DZ - 0.8], color: 0xffb060, intensity: 0, range: 8, angle: 0.5, penumbra: 0.8, cast: false, haze: 0 });
  const hall = P.light([DX, 4, DZ - 5], { color: 0x70c0b8, intensity: 0, range: 12, cast: false, haze: 0.3 });
  const hall2 = P.light([DX, 3, DZ - 11], { color: 0xffb060, intensity: 0, range: 9, cast: false });

  // ---- steam
  const V = new Vapour(P, { amb: [0.012, 0.013, 0.012], sky: { dir: [-0.5, 0.8, 0.2], color: [0.06, 0.065, 0.065] }, floor: 0, near: 0.5 });
  V.lamp([-1.8, 2.8, -1.4], [0.22, 0.2, 0.15], 4);
  V.lamp([-0.5, 3.5, -5.5], [0.2, 0.16, 0.08], 5);
  V.lamp([DX, 4, DZ - 6], [0.06, 0.14, 0.14], 9);
  V.plume([VENT[0], 0.78, VENT[2]], [0.2, 2.4 * T.steamRiseMps, 0.1], { n: 44, r0: 0.08, r1: 0.45, life: 2.6, alpha: 0.3, spread: 0.3, curl: 0.1 });
  V.plume([1.9, 1.2, BACK + 0.4], [0.6, 1.6, 0.4], { n: 10, r0: 0.08, r1: 0.5, life: 2.5, alpha: 0.3 });
  V.bank([0, 0.6, -5.5], [8, 0.8, 3], 1.6, { n: 8, alpha: 0.15, drift: [0.3, 0.02, 0], kind: 'wisp', stretch: 1.6 });
  V.bank([DX, 2.5, DZ - 8], [4, 3, 8], 2.2, { n: 8, alpha: 0.35, drift: [0.1, 0.1, 0.2], kind: 'wisp' });
  V.build();
  for (let i = 0; i < 8; i++) P.decal(r.pick(['oil', 'stain', 'grime']), [DX + r.range(-3, 3), 0.012, DZ + r.range(1, 4)], [0, 1, 0], r.range(0.8, 1.8));
  for (const x of [-2.5, 2.8, -6, 6.5]) P.decal(r.pick(['leak', 'soot', 'grime']), [x, 1.8, BACK + 0.01], [0, 0, 1], 1.6);

  const man = puppet(D, watch);
  let was = null;
  P.tick((t, u, s) => {
    const o = doorsOpen(t), inside = s.id === 'doors', k = inside ? 1 : 0;
    leaves[0].rotation.y = o * T.doorsOpenRad; leaves[1].rotation.y = -o * T.doorsOpenRad * 0.94;
    lamp.rotation.z = Math.sin(t * T.lampSwayHz * TAU) * T.lampSwayRad; lamp.rotation.x = Math.cos(t * T.lampSwayHz * 4.1) * T.lampSwayRad * 0.6;
    if (s !== was) {
      was = s;
      for (const l of [key, rim, fill, back, back2]) l.k(1 - k);
      cold.set({ intensity: 45 * k }); cold2.set({ intensity: 5 * k }); warm2.set({ intensity: 14 * k }); hall.set({ intensity: 12 * k }); hall2.set({ intensity: 10 * k });
    }
    if (s.id === 'rise') key.k(lerp(0.7, 1, smooth((u - 1) / 2)));
    man.update();
  });
}
