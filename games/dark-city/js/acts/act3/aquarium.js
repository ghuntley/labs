// Neptune's Kingdom: a winding passage of rough masonry pierced by glowing tanks.
import * as THREE from '../../vendor/three.js';
import { PI, TAU, H, circle, spline, fbm } from './geo.js';
import { N, S, E, W, glow, col, wipe, wipeThing, unsolid, block, dressWith, tremor, flicker, text, age } from './kit.js';
import { holed, pipe, pendant, railing, panels, crate, barrel, framed, cable } from './parts.js';
import { Water, fish, trophy, trophyFinish, sharkJaw, starfish, shell, conch, coral, wheel, lifebuoy, anchor, net, gull, rope, helmet } from './sea.js';
import { T } from './tuning.js';
import { live } from './shots.js';

const CEIL = 3.7;
// Wall runs: [x, z, yaw, length, [[u, w, y0, h, kind], ...]] with the passage toward local +Z.
// u runs along local +X.
const RUNS = [
  // west side, facing east: local +X is world -Z
  [-3.6, 8.6, E, 5.6, [[0.1, 2.6, 0.8, 1.5, 'reef'], [-2.0, 0.8, 1.3, 0.6, 'kelp'], [2.05, 0.7, 1.0, 0.9, 'reef']]],
  [-3.0, 2.0, E, 7.6, [[-2.2, 1.5, 1.0, 1.0, 'kelp'], [0.2, 1.0, 1.5, 0.6, 'reef'], [0.3, 0.7, 0.7, 0.5, 'reef'], [2.4, 1.8, 0.9, 1.3, 'wreck']]],
  [-3.6, -4.6, E, 5.6, [[-1.2, 1.6, 1.0, 1.1, 'deep'], [1.4, 1.2, 1.2, 0.8, 'reef']]],
  [-3.6, -10.6, E, 6.4, [[0.4, 2.4, 0.8, 1.5, 'kelp'], [-1.9, 0.8, 1.6, 0.6, 'reef'], [2.4, 0.7, 1.1, 0.7, 'deep']]],
  // east side, facing west: local +X is world +Z
  [3.6, -9.4, W, 5.2, [[-0.6, 2.0, 0.9, 1.3, 'wreck'], [1.6, 0.9, 1.2, 0.8, 'reef']]],
  [3.3, -4.2, W, 5.2, [[0.6, 1.6, 1.0, 1.1, 'reef'], [-1.5, 0.8, 1.5, 0.6, 'kelp']]],
  [3.6, 2.0, W, 7.2, [[0, 3.0, 0.7, 1.8, 'deep'], [-2.6, 0.8, 1.1, 0.8, 'reef'], [2.6, 0.8, 1.4, 0.7, 'kelp']]],
];
const LOOK = {
  reef: { tint: 0x80e0b8, k: 1.0, light: 0x70d0a8, fish: [{ kind: 'perch', n: 7, size: 0.15, colors: [0xf0a020, 0xf06020, 0xf0e060], stripe: 5 }, { kind: 'angel', n: 3, size: 0.2, colors: [0xe8e0c0, 0x4080e0], stripe: 4 }] },
  kelp: { tint: 0xa8d080, k: 0.9, light: 0xa8c860, fish: [{ kind: 'perch', n: 6, size: 0.17, colors: [0xd87030, 0xc0b080, 0x80a0c0] }, { kind: 'gold', n: 2, size: 0.16, colors: [0xff7020] }] },
  deep: { tint: 0x3a98c8, k: 1.0, light: 0x4090c0, fish: [{ kind: 'tuna', n: 14, size: 0.16, colors: [0xb0c8d8], school: true, speed: 1.6 }, { kind: 'shark', n: 1, size: 1.1, colors: [0x70808a], speed: 0.7 }] },
  wreck: { tint: 0x60c0b0, k: 0.9, light: 0x50b8a8, fish: [{ kind: 'eel', n: 2, size: 0.6, colors: [0x708040], speed: 0.5 }, { kind: 'puffer', n: 2, size: 0.18, colors: [0xd8c070], speed: 0.5 }, { kind: 'perch', n: 5, size: 0.12, colors: [0x60a0ff, 0xffd040] }] },
};
const NAMES = ['CORAL REEF', 'KELP FOREST', 'THE DEEP', 'SUNKEN GALLEON', 'TROPICAL SHOALS', 'MORAY EELS', 'ROCK POOL', 'SEA HORSES'];
const world = (run, u, v = 0) => { const [x, z, yaw] = run, c = Math.cos(yaw), s = Math.sin(yaw); return [x + u * c + v * s, z - u * s + v * c]; };

export const def = {
  look: 'aquarium',
  lookOpts: { amb: [0.06, 0.085, 0.07], gnd: [0.05, 0.05, 0.03], fog: 0.02, fogCol: [0.012, 0.02, 0.016], haze: 0.8, wet: 0.25, lampCast: 0.3, mid: [1.0, 1.08, 0.86], high: [1.03, 1.03, 0.92], shadow: [0.85, 1.06, 1.05], meter: 0.012, fill: [0.04, 0.05, 0.045] },
  env: { wear: 0.7, probe: [0, 1.6, 2] },
};

export function dress(k) {
  wipe(k);
  unsolid(k, s => Math.abs(s.x) < 5.9 && Math.abs(s.z) < 15.9 && !s.tag);
  for (const n in k.things) if (n !== 'chairK') wipeThing(k, n);
  k.bounds = [-6, 0, -20, 6, CEIL, 16];
  unsolid(k, s => s.z < -15.9 || s.y0 > 4); // north wall and ceiling
  block(k, -3.6, 0, -16, 4.8, CEIL, 0.2, { cam: true, see: false }); block(k, 3.6, 0, -16, 4.8, CEIL, 0.2, { cam: true, see: false });
  block(k, 0, 0, -15.6, 2.4, CEIL, 0.2); block(k, 0, CEIL, 0, 12, 0.2, 32, { cam: true, see: false, walk: false });
  for (const r of RUNS) { const [x, z] = world(r, 0, -1.5); block(k, x, 0, z, 3, CEIL, r[3], { cam: true, see: false }); }
  block(k, -4.8, 0, 13.7, 2.4, CEIL, 4.6, { cam: true, see: false }); // west of the lobby
  block(k, -4.8, 0, -14.9, 2.4, CEIL, 2.2, { cam: true, see: false });
  block(k, 4.8, 0, -14, 2.4, CEIL, 4, { cam: true, see: false });
  block(k, 4.8, 0, 7.2, 2.4, CEIL, 3.2, { cam: true, see: false });
  block(k, 4.6, 0, 11, 0.8, 1.1, 2.6); // counter
  block(k, 0, 0, 6, 0.6, 0.85, 1.6);
  block(k, -2.6, 0, 13.6, 0.8, 2.4, 0.8, { cam: true }); // the merman
  block(k, 2.9, 0, 14.6, 0.9, 2, 0.9);
  k.prop('bench', 0, 6, E, { solid: false, variant: 'poor' });
  k.prop('doorDouble', 0, 15.85, N, { color: 0x3a2a20 });
  const big = k.things.bigTank; big.turn = null;
  const sp = k.things.spill; sp.scale = null; sp.scale0 = undefined;
  k.shot('main', [2.2, 1.5, 14.2], [-0.8, 1.6, 0], { to: [1.2, 1.7, 10.5], at2: [-0.5, 1.5, -4], dur: 8, fov: 58 });
  dressWith(k, draw, { atlas: 1, mats: ['stone', 'terrazzo', 'woodDark', 'concrete'] });
}

// Rough coursed masonry over a wall face, leaving the holes clear.
function courses(g, x0, x1, y0, y1, holes, f = 'blocks') {
  g.use(f + '*0.45', () => holed(g, x0, x1, y0, y1, holes, -0.03));
  if (g.min) { g.use(f, () => holed(g, x0, x1, y0, y1, holes, 0)); return; }
  g.use(f, () => g.with({ jit: 0.22 }, () => {
    let y = y0;
    while (y < y1 - 0.05) {
      const h = Math.min(y1 - y, g.r.pick([0.28, 0.34, 0.4]));
      let x = x0 - g.r() * 0.5;
      while (x < x1) {
        const w = g.r.range(0.5, 1.1) * (g.lo ? 1.6 : 1);
        let cells = [[Math.max(x0, x), y, Math.min(x1, x + w), y + h]];
        for (const [cx, hw, a, b] of holes) {
          const l = cx - hw / 2, r = cx + hw / 2, next = [];
          for (const c of cells) {
            if (c[2] <= l || c[0] >= r || c[3] <= a || c[1] >= b) { next.push(c); continue; }
            if (c[0] < l) next.push([c[0], c[1], l, c[3]]); if (c[2] > r) next.push([r, c[1], c[2], c[3]]);
            const m0 = Math.max(c[0], l), m1 = Math.min(c[2], r);
            if (c[1] < a) next.push([m0, c[1], m1, a]); if (c[3] > b) next.push([m0, b, m1, c[3]]);
          }
          cells = next;
        }
        const out = g.r.range(-0.005, 0.04);
        for (const c of cells) if (c[2] - c[0] > 0.03 && c[3] - c[1] > 0.03) g.tile(c[0] + 0.006, c[1] + 0.006, c[2] - 0.006, c[3] - 0.006, -0.03, out, 0.018);
        x += w;
      }
      y += h;
    }
  }));
}

function draw(D) {
  const { g, r } = D, frozen = D.game.frozen;
  D.def('blocks', 'concrete', { seam: false, grime: 1.5, bump: 1.6, scale: 0.7 }, 0x6e6a58);
  D.def('floorA', 'concrete', { color: 0x4e4a40, grime: 1.6, rough: 0.4, seam: [1.5, 1.5, 0.005], pool: 0.5 });
  D.def('ceilA', 'plasterWorn', { color: 0x3a3830, grime: 1.4 });
  trophyFinish(D);
  D.def('bead', 'enamel', { emit: 0x400404, emitK: 0.5, rough: 0.2 }, 0xa01014);
  D.P.sub({ cloth: 'matte', ...(D.lo ? { bone: 'paint', bronze: 'paint', brass: 'paint#a08040', iron: 'paint#2a2a2a' } : {}) });
  const sea = new Water(D, 24);

  // shell
  g.m('floorA'); g.floor(-6, -16, 6, 16, 0);
  g.m('ceilA'); g.ceil(-6, -16, 6, 16, CEIL);
  g.m('timber#2e2620');
  for (let z = -15; z <= 15; z += 2) g.cb(0, CEIL - 0.28, z, 12, 0.28, 0.2, { skip: 't' });
  g.m('paint#3a4a44'); pipe(g, [[-2.4, CEIL - 0.4, -15.8], [-2.4, CEIL - 0.4, 15.8]], 0.07); pipe(g, [[-2.15, CEIL - 0.36, -15.8], [-2.15, CEIL - 0.36, 15.8]], 0.035); pipe(g, [[2.5, CEIL - 0.42, -15.8], [2.5, CEIL - 0.42, 6], [4, CEIL - 0.42, 6]], 0.09);
  g.m('matte#151515'); for (let z = -12; z < 14; z += 4) cable(g, [-2.9, CEIL - 0.3, z], [3, CEIL - 0.3, z + 1.5], 0.25);

  // tank walls
  let n = 0;
  RUNS.forEach((run, ri) => {
    const [x, z, yaw, L, tanks] = run;
    g.at(x, 0, z, yaw, () => {
      const holes = tanks.map(([u, w, y, h]) => [u, w + 0.1, y - 0.05, y + h + 0.05]);
      courses(g, -L / 2, L / 2, 0, CEIL, holes);
      for (const s of [-1, 1]) g.at(s * L / 2, 0, -0.6, s * H, () => courses(g, -0.6, 0.6, 0, CEIL, []));
      g.m('blocks*0.7'); g.box(-L / 2, 0, 0, L / 2, 0.25, 0.08, { skip: 'bd' });
      g.shade(0, 0, 0, L, 0.1, 0.6, 0.5);
      tanks.forEach(([u, w, y, h, kind], ti) => {
        const d = Math.min(1.5, 0.6 + w * 0.4), K = LOOK[kind], [wx, wz] = world(run, u, -0.12);
        // brass-edged reveal
        g.m('lacquer'); g.frame(u - w / 2 - 0.07, y - 0.07, u + w / 2 + 0.07, y + h + 0.07, -0.12, 0.05, 0.07, { skip: 'b' });
        g.m('brass'); g.frame(u - w / 2 - 0.012, y - 0.012, u + w / 2 + 0.012, y + h + 0.012, 0.04, 0.058, 0.018, { skip: 'b', bev: 0 });
        const t = sea.tank(wx, y, wz, yaw, w, h, d, K.tint, K.k);
        g.in(g.M.clone().invert(), () => sea.inside(g, t, () => sea.furnish(g, t, kind)));
        const area = w * h;
        K.fish.forEach((f, i) => { if (f.kind === 'shark' && w < 2.5) return; if (i && area < 0.8) return; sea.stock(t, { ...f, n: Math.max(1, Math.round(f.n * Math.min(1.5, area / 2))), size: f.size * (area < 1 ? 0.75 : 1.15) }); });
        if (area > 1 || ti === 0) sea.air(t, w * 0.3, -d * 0.7, D.lo ? 8 : 16);
        // label
        const name = NAMES[kind === 'reef' ? (n % 2 ? 4 : 0) : kind === 'kelp' ? 1 : kind === 'deep' ? 2 : 3]; n++;
        if (y > 0.75) { const it = D.label(w > 1.2 ? name : NAMES[5 + n % 3], 0.36, 0.1, { fg: '#2a1e10', bg: '#a88a50', font: 'serif', border: '#5a4420', res: 64 }); g.art(it, u, y - 0.2, 0.045, 0.36, 0.1); }
        if (area > 1.2) {
          const [lx, lz] = world(run, u, 0.5), [tx, tz] = world(run, u, 4);
          D.light([lx, y + h * 0.6, lz], { color: K.light, intensity: 1.2 + area * 0.8, range: 4.5 + area * 0.6, cast: false, haze: 0.4 });
          if (area > 3 && D.hi) { const [sx, sz] = world(run, u, 0.05); D.shaft([sx, y + h / 2, sz], { target: [tx, 0.2, tz], size: [w, h], shape: 'box', color: K.light, intensity: 0.35, spread: 0.5 }); }
        }
        if (g.hi && area > 1.5) g.decal('leak', u + w * 0.3, y - 0.45, [0.8, 0.7], { z: 0.04 });
      });
      // dressing between tanks
      const free = [-L / 2 + 0.35, L / 2 - 0.35];
      if (ri % 2 === 0) trophy(g, free[0] + 0.1, 2.75, 0.7, 'tuna', 0x4a6070, { z: 0.04, tilt: 0.2 });
      else { lifebuoy(g, (tanks[0][0] + (tanks[1]?.[0] ?? 0)) / 2 + (ri === 5 ? -0.5 : 0), 2.95, 0.1, 0.26); }
      for (let i = 0; i < 3; i++) { const u = r.range(-L / 2 + 0.3, L / 2 - 0.3), y = r.range(2.75, 3.2); starfish(g, u, y, 0.05, r.range(0.08, 0.14), r.pick([0xa05a38, 0x8a6a48, 0x7a4a40])); }
      if (ri === 1) { g.m('brass'); g.rod([-L / 2 + 0.3, 0.85, 0.3], [-L / 2 + 2.6, 0.85, 0.3], 0.025); for (const u of [-L / 2 + 0.4, -L / 2 + 2.5]) g.rod([u, 0, 0.3], [u, 0.85, 0.3], 0.02); }
      if (ri === 6) { g.m('brass'); g.rod([-1.8, 0.6, 0.35], [1.8, 0.6, 0.35], 0.03); for (const u of [-1.7, 0, 1.7]) { g.rod([u, 0, 0.35], [u, 0.6, 0.35], 0.025); g.cyl(u, 0, 0.35, 0.07, 0.04); } }
    });
  });
  // blank stretches
  const blank = (x, z, yaw, L, fn) => g.at(x, 0, z, yaw, () => { courses(g, -L / 2, L / 2, 0, CEIL, []); g.shade(0, 0, 0, L, 0.1, 0.6, 0.5); fn?.(); });
  blank(-3.6, 13.7, E, 4.6, () => { net(g, [-2, 3.3, 0.08], [1.5, 3.2, 0.08], 1.6); anchor(g, 1.6, 1.3, 0.12, 1.3); });
  blank(-3.6, -14.9, E, 2.2, () => wheel(g, 0, 1.8, 0.1, 0.4));
  blank(3.6, -14, W, 4, () => { // shelf of prizes
    g.m('lacquer'); g.cb(0.6, 1.2, 0.15, 1.6, 0.04, 0.3); g.cb(0.6, 1.8, 0.15, 1.6, 0.04, 0.3);
    g.m('brass'); g.lathe([[0.06, 0], [0.06, 0.03], [0.02, 0.05], [0.015, 0.15], [0.07, 0.2], [0.08, 0.3], [0, 0.3]], 1.0, 1.24, 0.15, { seg: 10 });
    conch(g, 0.2, 1.24, 0.15, 0.1); shell(g, 0.6, 1.24, 0.15, 0.1); coral(g, 0.3, 1.84, 0.15, 0.35, 0xc06048); helmet(g, 1.0, 1.84, 0.2, 0.3);
    trophy(g, -1.1, 1.9, 1.3, 'marlin', 0x3a5a80, { z: 0.04, tilt: 0.25 });
  });
  blank(3.6, 7.2, W, 3.2, () => { sharkJaw(g, -0.5, 1.8, 1.3); trophy(g, 0.8, 2.3, 0.9, 'shark', 0x6a7078, { z: 0.04, tilt: -0.2, flip: true }); });
  lobby(D); back(D);

  // hanging gulls and a great fish overhead
  D.part(G => {
    for (let i = 0; i < (D.lo ? 6 : 12); i++) {
      const x = r.range(-2.2, 2.2), y = r.range(2.75, 3.2), z = -13 + i * (D.lo ? 4.4 : 2.2) + r();
      G.at(x, y, z, { ry: r() * 6, rz: r.range(-0.3, 0.3) }, () => gull(G, r.range(0.7, 1.1), r.range(0.1, 0.5)));
      G.m('matte#202020'); G.rod([x, y, z], [x, CEIL, z], 0.003);
    }
    G.at(0.3, 3.05, 1.5, { ry: 0.4, rz: 0.15 }, () => G.use('trophy#5a6a78', () => fish(G, 2.6, 'shark', { eye: 'trophy#0a0a0a', n: 14 })));
    G.m('matte#202020'); for (const s of [-0.6, 0.6]) G.rod([0.3 + Math.sin(0.4) * s, 3.1, 1.5 + Math.cos(0.4) * s], [0.3 + Math.sin(0.4) * s, CEIL, 1.5 + Math.cos(0.4) * s], 0.005);
  }, D.root, { shadow: false });

  // a few warm bulbs down the passage
  for (const [x, z, on] of [[0.5, 9.5, 1], [-0.4, -0.5, 1], [0.6, -8.5, 0]]) {
    const p = pendant(g, x, CEIL, z, 0.45, { r: 0.2, c: on ? 0xffb060 : 0x302820, k: on ? 4 : 0.2, halo: on ? 0.12 : 0 });
    if (on) D.light(p, { target: [x, 0, z], angle: 1.0, penumbra: 0.7, color: 0xffb060, intensity: 9, range: 7, shadow: z > 0 });
  }
  D.litter(['stain', 'grime', 'crack', 'scuff', 'puddle'], 22, -3, -15, 3, 15, 0, 0.7, 2);
  D.clutter('derelict', [-3.3, -15, 3.3, 15], { count: 10, edges: 0.9, items: ['scraps', 'paperball', 'bucket', 'newspaper', 'butts'] });
  if (D.hi) { D.emit('caustics', [0, 2.2, 2], { size: [7.4, 3.4, 8], color: 0x60c0b0, rate: 0.5 }); D.emit('caustics', [-1, 2.2, 9], { size: [6, 3.4, 5], color: 0x70d0b0, rate: 0.5 }); D.emit('motes', [0, 1.8, 0], { size: [6, 3, 26], rate: 0.5 }); }
  D.emit('drips', [2.6, CEIL - 0.4, -6], { size: 0.5 });

  sea.build();
  greatTank(D);
  if (frozen) { sea.U.uGain.value = 0.75; }
  D.faces({ k: 0.7, color: 0xc8e0c8, rimColor: 0x80c0b0 });
}

function lobby(D) {
  const { g } = D;
  // south wall with the doors
  g.at(0, 0, 15.9, N, () => {
    courses(g, -6, 3.6, 0, CEIL, [[0, 1.9, 0, 2.45]]);
    g.m('lacquer'); g.frame(-1.1, 0, 1.1, 2.6, 0, 0.1, 0.15, { skip: 'b' });
    const it = D.label("NEPTUNE'S KINGDOM", 3, 0.45, { fg: '#e0c080', bg: '#1e3a3a', font: 'deco', border: '#b89858' });
    framed(g, it, 0, 3.05, 3, 0.45, { z: 0.04, lit: 0.25 });
  });
  // ticket counter on the east
  g.at(5.9, 0, 12.4, W, () => {
    g.m('plaster#6a6450'); g.wall(-3.6, 0, 3.6, CEIL);
    g.m('board#3a4a44'); panels(g, -3.6, 3.6, 0, 1.2, { w: 0.8 });
    const poster = D.paint('adm', 512, 640, (x, w, h, r) => {
      const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1c4a5a'); gr.addColorStop(1, '#0c2028'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      x.strokeStyle = '#d8b060'; x.lineWidth = 10; x.strokeRect(16, 16, w - 32, h - 32);
      text(x, 'WONDERS', w / 2, 90, w - 90, 80, { font: 'deco', fg: '#f0d080' }); text(x, 'OF THE DEEP', w / 2, 160, w - 140, 50, { font: 'deco', fg: '#f0d080' });
      x.fillStyle = '#d88a40'; x.beginPath(); x.ellipse(w / 2 - 20, 320, 140, 80, 0, 0, 7); x.fill(); x.beginPath(); x.moveTo(w / 2 + 100, 320); x.lineTo(w / 2 + 190, 240); x.lineTo(w / 2 + 190, 400); x.fill();
      x.fillStyle = '#f0e0b0'; for (let i = 0; i < 3; i++) x.fillRect(w / 2 - 80 + i * 60, 250, 22, 140); x.fillStyle = '#111'; x.beginPath(); x.arc(w / 2 - 110, 305, 12, 0, 7); x.fill();
      x.strokeStyle = 'rgba(200,240,255,.6)'; x.lineWidth = 4; for (let i = 0; i < 9; i++) { x.beginPath(); x.arc(90 + r() * 60, 300 - i * 12 - r() * 60, 5 + r() * 10, 0, 7); x.stroke(); }
      text(x, 'ADMISSION 10¢', w / 2, 480, w - 90, 70, { font: 'serif', fg: '#f4e8c8' }); text(x, 'CHILDREN HALF PRICE · OPEN NIGHTLY', w / 2, 560, w - 100, 30, { font: 'sans', fg: '#d8b060' });
      age(x, w, h, 1);
    });
    framed(g, poster, -1.4, 2.1, 1.0, 1.25, { lit: 0.12 });
    // pigeonholes of tickets and souvenirs
    g.m('lacquer'); for (let i = 0; i < 3; i++) g.cb(1.2, 1.4 + i * 0.45, 0.15, 2.2, 0.03, 0.3);
    for (let i = 0; i < 12; i++) { const x = 0.3 + (i % 4) * 0.6, y = 1.43 + Math.floor(i / 4) * 0.45; if (i % 3 === 0) conch(g, x, y, 0.15, 0.09); else if (i % 3 === 1) { g.m(col('paint', [0xa03a2a, 0x2a5a7a, 0xc8a040][(i >> 2) % 3])); g.cb(x, y, 0.15, 0.3, 0.2, 0.2); } else coral(g, x, y, 0.15, 0.3, 0xd8c8b0, 'matte', 2); }
  });
  g.at(4.8, 0, 8.8, S, () => courses(g, -1.2, 1.2, 0, CEIL, []));
  g.at(4.6, 0, 11, W, () => {
    g.m('board#2e4a48'); g.cb(0, 0, 0, 2.6, 1.0, 0.7);
    g.at(0, 0, 0.35, () => panels(g, -1.3, 1.3, 0.1, 0.95, { w: 0.65 }));
    g.m('lacquer'); g.cb(0, 1.0, 0.03, 2.75, 0.06, 0.85, { bev: 0.015 });
    g.m('brass'); for (const s of [-1, 1]) g.rod([s * 1.25, 1.06, 0.3], [s * 1.25, 2.3, 0.3], 0.02);
    if (!g.min) for (let x = -1.2; x <= 1.2; x += 0.1) if (Math.abs(x) > 0.35) g.rod([x, 1.06, 0.3], [x, 2.0, 0.3], 0.006);
    g.rod([-1.25, 2.0, 0.3], [1.25, 2.0, 0.3], 0.015);
    const it = D.label('TICKETS', 1.6, 0.32, { fg: '#f0d890', bg: '#5a1a14', font: 'deco', border: '#d8b060' });
    g.m('lacquer'); g.cb(0, 2.0, 0.3, 2.6, 0.4, 0.06); g.art(it, 0, 2.2, 0.335, 1.6, 0.32, { lit: 0.5 });
    g.m('brass'); g.lathe([[0.05, 0], [0.045, 0.02], [0.02, 0.05], [0, 0.06]], 0.6, 1.06, 0.1, { seg: 10 });
    g.m('paint#b03a2a'); g.at(-0.8, 1.12, 0, { rz: H }, () => g.cyl(0, -0.04, 0, 0.06, 0.08, { seg: 12 }));
    g.shade(0, 0, 0, 2.6, 0.8, 0.6, 0.4);
  });
  D.prop('books', 4.55, 1.06, 11.1, W + 0.2, { variant: 'ledger' });
  D.prop('lampDesk', 4.75, 1.06, 10.2, W);
  D.light([4.3, 1.7, 10.6], { color: 0xffb060, intensity: 5, range: 6 });
  const p = pendant(g, 4.4, CEIL, 12.5, 0.7, { r: 0.22 }); D.light(p, { color: 0xffb060, intensity: 6, range: 7 });
  // the merman: a carved figure on a plinth
  g.at(-2.6, 0, 13.6, 2.4, () => {
    g.m('blocks*0.8'); g.cb(0, 0, 0, 0.8, 0.5, 0.8, { bev: 0.03 }); g.cb(0, 0.5, 0, 0.65, 0.1, 0.65);
    g.m('bronze#4e5a44');
    const tail = spline([[0.25, 0.68, 0.1], [-0.1, 0.7, 0.2], [-0.2, 0.75, -0.1], [0.05, 0.85, -0.15], [0.08, 1.1, 0], [0, 1.45, 0]], 5);
    g.tube(tail, t => 0.05 + 0.15 * t ** 1.5, { seg: 12, bump: (t, a) => 1 + 0.05 * Math.sin(t * 80 + a * 3) });
    g.at(0.25, 0.68, 0.1, 1, () => g.ext([[0, 0], [0.3, 0.12], [0.22, 0], [0.3, -0.06]], -0.01, 0.01));
    g.loft([[1.42, 0.17, 0.12], [1.55, 0.16, 0.11], [1.75, 0.22, 0.13], [1.9, 0.25, 0.12], [1.97, 0.1, 0.08]].map(([y, a, b]) => circle(1, 14).map(([u, v]) => [u * a, y, v * b])), { caps: 'b' });
    g.cyl(0, 1.95, 0, 0.06, 0.1); g.ball(0, 2.14, 0.01, 0.11, { sy: 1.2, seg: 12 });
    g.tube([[0, 2.08, 0.08], [0, 1.95, 0.13], [0, 1.82, 0.12]], [0.08, 0.07, 0.01], { seg: 8 });
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.5; g.rod([Math.sin(a) * 0.1, 2.22, Math.cos(a) * 0.1], [Math.sin(a) * 0.13, 2.36, Math.cos(a) * 0.13], 0.02, { r2: 0, seg: 4 }); }
    g.tube(spline([[-0.23, 1.88, 0], [-0.36, 1.65, 0.08], [-0.38, 1.75, 0.25]], 4), [0.06, 0.045, 0.035], { seg: 8 });
    g.tube(spline([[0.23, 1.88, 0], [0.38, 1.7, 0.05], [0.3, 1.55, 0.2]], 4), [0.06, 0.045, 0.035], { seg: 8 });
    g.m('brass'); g.rod([-0.38, 0.6, 0.25], [-0.38, 2.6, 0.25], 0.015); g.rod([-0.5, 2.55, 0.25], [-0.26, 2.55, 0.25], 0.012);
    for (const o of [-0.12, 0, 0.12]) g.rod([-0.38 + o, 2.55, 0.25], [-0.38 + o, 2.8, 0.25], 0.012, { r2: 0.001, seg: 5 });
    g.shade(0, 0, 0, 0.8, 0.8, 0.6, 0.4);
  });
  // souvenir stand and odds in the corner
  g.at(2.9, 0, 14.6, -2.6, () => { crate(g, 0, 0, 0, 0.8, 0.7, 0.7); helmet(g, 0, 0.7, 0, 0.4); rope(g, 0.75, 0, 0.2); });
  barrel(g, -3.1, 0, 15.3, 0.3, 0.9, 'paint#3a4a50');
  D.prop('bucket', -3.2, 0, 12, 0, { variant: 'mop' });
}

function back(D) {
  const { g } = D;
  // north wall, open in the middle onto the stair to Karl's rooms
  g.at(0, 0, -15.9, S, () => {
    courses(g, -3.6, 3.6, 0, CEIL, [[0, 2.2, 0, 2.7]]);
    g.m('lacquer'); g.frame(-1.25, 0, 1.25, 2.85, -0.2, 0.1, 0.15, { skip: 'b' });
    const it = D.label('PRIVATE', 0.7, 0.2, { fg: '#e8dcc0', bg: '#5a1410', font: 'serif', border: '#c8a860' });
    g.art(it, 0, 3.1, 0.05, 0.7, 0.2, { lit: 0.4 });
    trophy(g, -2.4, 2.0, 1.5, 'marlin', 0x40607a, { z: 0.04, tilt: 0.3 });
    lifebuoy(g, 2.4, 1.9, 0.12, 0.32);
  });
  // the stair hall beyond
  g.m('planks#4a3626'); g.floor(-1.6, -20, 1.6, -15.9, 0);
  g.m('plaster#5a4a34');
  g.at(-1.6, 0, -18, E, () => { g.wall(-2.1, 0, 2.1, 6); g.m('lacquer'); panels(g, -2.1, 2.1, 0, 1.1); });
  g.m('plaster#5a4a34'); g.at(1.6, 0, -18, W, () => { g.wall(-2.1, 0, 2.1, 6); g.m('lacquer'); panels(g, -2.1, 2.1, 0, 1.1); });
  g.m('plaster#5a4a34'); g.wall(-1.6, 0, 1.6, 6, -20); g.ceil(-1.6, -20, 1.6, -15.9, 6);
  g.at(0, 0, -16.05, N, () => holed(g, -1.6, 1.6, 0, 6, [[0, 2.2, 0, 2.7]]));
  // stairs climbing west across the back, with a chair lift rail
  g.at(1.5, 0, -19.4, W, () => {
    for (let i = 0; i < 10; i++) { g.m('timber#5a3c26'); g.cb(0, i * 0.2, i * 0.28 + 0.14, 1.1, 0.2, 0.3, { bev: 0.005 }); g.m('rug#6a1e1a'); g.cb(0, i * 0.2 + 0.2, i * 0.28 + 0.14, 0.7, 0.01, 0.28, { bev: 0 }); }
    g.m('lacquer'); g.beam([0.55, 0, 0], [0.55, 2, 2.8], 0.06, 0.3);
    railing(g, [[0.55, 0.2, 0.1], [0.55, 2.1, 2.8]], { gap: 0.14, h: 0.9 });
    g.m('brass'); g.rod([-0.45, 0.5, 0], [-0.45, 2.5, 2.8], 0.025);
  });
  g.at(-1.58, 0, -17.2, E, () => trophy(g, 0, 2.0, 1.0, 'tuna', 0x6a5a40));
  const p = pendant(g, 0, 3.6, -17.6, 0.6, { r: 0.2, c: 0xffa850 });
  D.light(p, { color: 0xffa850, intensity: 7, range: 9, priority: 1 });
  D.light([0, 2.2, -16.6], { target: [0, 0, -11], angle: 0.6, color: 0xffa050, intensity: 10, range: 10, shadow: D.hi, penumbra: 0.6, vol: 0.5 });

  // bead curtain
  const strands = D.lo ? 14 : 22, per = D.lo ? 18 : 30;
  const beads = D.many(strands * per, G => { G.m('bead#b01418'); G.ball(0, 0, 0, 0.014, { seg: 6, sy: 1.6 }); }, D.root, { shadow: false });
  g.m('brass'); g.rod([-1.1, 2.68, -15.75], [1.1, 2.68, -15.75], 0.015);
  let last = -1;
  D.tick((dt, t) => {
    const k = D.th('chairK'), near = k.show ? Math.max(0, 1 - Math.abs(k.pos[2] + 15.75) / 1.3) : 0;
    if (D.game.frozen && last === near) return; last = near;
    const sway = D.game.frozen ? 0 : T.beadSwayRad * live.motion;
    for (let i = 0; i < strands; i++) {
      const x = -1.05 + 2.1 * i / (strands - 1), a = Math.sin(t * 1.3 + i * 0.4) * sway, push = near * Math.max(0, 1 - Math.abs(x) / 0.8);
      for (let j = 0; j < per; j++) { const v = (j + 0.5) / per, L = v * 2.5; beads.set(i * per + j, x + Math.sign(x || 1) * push * v * 0.5, 2.66 - L, -15.75 + Math.sin(a) * L + push * v * 0.6); }
    }
    beads.done();
  });
}

// The free-standing tank in the middle of the hall, which can be brought down.
function greatTank(D) {
  const th = D.th('bigTank'), sp = D.th('spill');
  const w = 2.3, d = 1.3, y0 = 0.85, h = 1.5;
  const pivot = D.group(D.root, [0, 0, -4 + d / 2]), body = D.group(pivot, [0, 0, -d / 2]);
  D.part(g => {
    g.m('board#3c3a30'); g.cb(0, 0, 0, w + 0.1, y0, d + 0.1, { bev: 0.02 });
    for (const [yaw, L, o] of [[0, w, d / 2 + 0.05], [PI, w, d / 2 + 0.05], [H, d, w / 2 + 0.05], [-H, d, w / 2 + 0.05]]) g.at(0, 0, 0, yaw, () => g.at(0, 0, o, () => {
      panels(g, -L / 2, L / 2, 0.08, y0 - 0.08, { w: 0.75 });
      if (g.hi) { g.m('paint#6a7a50'); for (let i = 0; i < 5; i++) { const x = (i - 2) * L / 5.5; g.tube(spline([[x, 0.15, 0.03], [x + 0.06, 0.35, 0.03], [x - 0.05, 0.55, 0.03], [x + 0.03, 0.7, 0.03]], 4), t => 0.015 * (1 - t * 0.8), { seg: 4 }); } }
    }));
    g.m('brass'); g.cb(0, y0 - 0.04, 0, w + 0.16, 0.06, d + 0.16);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) g.cb(sx * w / 2, y0, sz * d / 2, 0.06, h, 0.06, { bev: 0 });
    g.m('iron'); g.cb(0, y0 + h, 0, w + 0.14, 0.3, d + 0.14, { bev: 0.02 });
    g.m('brass'); g.cb(0, y0 + h + 0.3, 0, w * 0.6, 0.08, d * 0.6); g.lathe([[0.1, 0], [0.05, 0.1], [0.08, 0.16], [0, 0.3]], 0, y0 + h + 0.38, 0, { seg: 10 });
    for (const s of [0, PI]) g.at(0, y0 + h + 0.15, 0, s, () => { g.m('brass'); g.at(0, 0, d / 2 + 0.07, { rx: H }, () => g.cyl(0, 0, 0, 0.11, 0.02, { seg: 16 })); g.m(glow(0xfff0d0, 1.5)); g.poly(circle(0.085, 16), d / 2 + 0.095); });
  }, body);
  const sea = new Water(D, 1);
  // contents live in the body's frame; the tank frame is given in that same space
  const t = sea.tank(0, y0, d / 2, 0, w, h, d, 0x80d8c8, 1.1);
  const inner = D.part(g => sea.inside(g, t, () => sea.furnish(g, t, 'reef'), { open: true, murk: 0.35 }), body);
  sea.stock(t, { kind: 'angel', n: 5, size: 0.24, colors: [0xf0d060, 0xe8e8e0], stripe: 4 }); sea.stock(t, { kind: 'perch', n: 8, size: 0.16, colors: [0xff8030, 0x50a0ff], school: true });
  sea.air(t, -0.7, -0.8, 16);
  const life = D.group(body); sea.build(life);
  // the shader measures depth in world space, so keep its frame with the body
  const glassG = D.part(g => { g.m('glass'); g.box(-w / 2, y0, -d / 2, w / 2, y0 + h, d / 2, { skip: 'td' }); }, body);
  const L1 = D.light([0, 1.8, -2.6], { color: 0x70d0c0, intensity: 5, range: 7, cast: false }), L2 = D.light([0, 1.8, -5.4], { color: 0x70d0c0, intensity: 4, range: 6, cast: false });

  // what is left on the floor
  const spill = D.group(D.root, [0, 0, -2.2]);
  const pm = D.ext(new THREE.MeshStandardMaterial({ color: 0x0c1a1a, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.75, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), 'act3spill', {
    fpars: 'varying float vE;', vpars: 'attribute float edgeK; varying float vE;', vmain: 'vE = edgeK;',
    color: 'diffuseColor.a *= smoothstep(1.0, 0.8, vE);',
    normal: 'normal = normalize(normal + vec3(sin(vE * 30.0 - uTime * 3.0) * 0.04, 0.0, cos(vE * 24.0 - uTime * 2.0) * 0.04));',
    emit: 'totalEmissiveRadiance += vec3(0.01, 0.03, 0.03) * (1.0 - vE);',
  }, { shadow: false });
  D.end(() => pm.dispose());
  const pos = [0, 0, 0], ek = [0], idx = [], R = 48, rings = 6;
  for (let j = 1; j <= rings; j++) for (let i = 0; i < R; i++) { const a = i / R * TAU, e = j / rings, rr = (2.6 + 0.7 * fbm(Math.cos(a) * 1.5 + 3, Math.sin(a) * 1.5, 4)) * e; pos.push(Math.cos(a) * rr, 0, Math.sin(a) * rr * 1.15 + 0.6 * e); ek.push(e); }
  for (let i = 0; i < R; i++) { idx.push(0, 1 + (i + 1) % R, 1 + i); for (let j = 0; j < rings - 1; j++) { const a = 1 + j * R + i, b = 1 + j * R + (i + 1) % R; idx.push(a, b, b + R, a, b + R, a + R); } }
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); pg.setAttribute('edgeK', new THREE.Float32BufferAttribute(ek, 1)); pg.setIndex(idx); pg.computeVertexNormals();
  D.mesh(pg, pm, spill, { at: [0, 0.012, 0], order: 1 });
  const debris = D.part(g => {
    g.m('glass'); for (let i = 0; i < 40; i++) { const a = g.r() * TAU, q = g.r() * 2.2; g.at(Math.cos(a) * q, 0.02, Math.sin(a) * q, { ry: g.r() * 6, rx: -H + g.r() * 0.3 }, () => g.poly([[0, 0], [g.r.range(0.05, 0.25), 0], [0.05, g.r.range(0.05, 0.2)]])); }
    g.m('boulder#5a5048'); for (let i = 0; i < 6; i++) g.blob(g.r.range(-1.5, 1.5), 0.08, g.r.range(-0.5, 1.5), 0.3, 0.2, 0.25, { seg: 8 });
    for (let i = 0; i < 4; i++) coral(g, g.r.range(-1.5, 1.5), 0, g.r.range(0, 1.5), 0.25, 0xc06040, 'matte', 2);
  }, spill, { shadow: false });
  const flops = [];
  for (let i = 0; i < (D.lo ? 4 : 8); i++) { const f = i ? flops[0].clone() : D.part(g => g.use('trophy#e88a30', () => fish(g, 0.2, 'perch', { eye: 'trophy#0a0a0a' })), spill, { shadow: false }); if (i) { f.traverse(m => { m.userData = {}; }); spill.add(f); } f.position.set(D.r.range(-1.8, 1.8), 0.04, D.r.range(-0.3, 2.2)); f.rotation.order = 'YXZ'; f.rotation.y = D.r() * 6; flops.push(f); }

  let broke = th.v > 0.95;
  D.tick((dt, time) => {
    const strain = D.v('tip'), v = th.v;
    const a = v * 1.5 + strain * 0.16 + (strain > 0 && v < 0.1 ? tremor(time, 1, strain * 0.6 * live.shake) : 0);
    pivot.rotation.x = a;
    const gone = v > 0.9;
    if (gone && !broke) { broke = true; D.burst('splash', [0, 0.4, -1.6], { scale: 3 }); D.burst('droplets', [0, 0.8, -2], { scale: 3 }); D.burst('glassShatter', [0, 0.6, -2], { scale: 2 }); }
    if (!gone) broke = false;
    inner.visible = life.visible = glassG.visible = !gone;
    sea.U.uBox.value[0].set(0, y0 * Math.cos(a), -4 + d / 2 + y0 * Math.sin(a), h);
    L1.k(gone ? 0.15 : strain > 0 ? flicker(time, 3, 0.6) : 1); L2.k(gone ? 0.1 : 1);
    spill.visible = sp.show; const s = Math.max(0.05, sp.v); spill.children[0].scale.set(s, 1, s);
    debris.visible = sp.v > 0.2;
    flops.forEach((f, i) => { f.visible = sp.v > 0.3; const k = Math.max(0, Math.sin(time * 9 + i * 2)) * (Math.sin(time * 1.3 + i) > 0 ? 1 : 0.1); f.rotation.z = H + k * 0.6; f.position.y = 0.04 + k * 0.06; });
  });
}
