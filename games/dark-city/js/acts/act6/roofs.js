// Down through cloud between dark towers, past a water tank and under the elevated railway as a train goes over.
import * as THREE from '../../vendor/three.js';
import { smooth } from '../../core/util.js';
import { PI, H, arc } from '../act3/geo.js';
import { glow } from '../act3/kit.js';
import { PROF, girder, truss, railing, cable, holed, windowAt } from '../act3/parts.js';
import { waterTower, stack, vent, latticeCol, fireEscape } from '../act3/roofkit.js';
import { L, PLACES, trainX } from './reel.js';
import { shader, noise, U, Vapour, glows, lit, farCity, tower, backdrop } from './kit.js';

export const FOG = [0.05, 0.068, 0.066];
export const look = ['rooftop', {
  sky: 'none', fog: 0.016, fogH: 0.012, fogCol: FOG, fogMax: 0.97, sun: [50, 200], sunCol: [0.6, 0.8, 0.8], sunI: 0.35,
  amb: [0.07, 0.095, 0.095], gnd: [0.05, 0.05, 0.04], envI: 0.12, haze: 0.6, vol: 0.4, wet: 0.3, exp: 1.5, bloom: 0.2,
  shadow: [0.88, 1.06, 1.06], mid: [0.96, 1.08, 1.0], high: [1.02, 1.04, 0.95], olive: 0.4, lampCast: 0.4, vig: 0.9, sat: 0.9,
}];
const IRON = 'paint#1e2224', DARK = 'brickDark', STONE = 'slab#4a4c48';

export function build(P) {
  const { D, r } = P, g = P.geo(), { railY: Y, railZ: Z } = L;
  backdrop(P, FOG, [0.02, 0.03, 0.032], { glow: [0.012, 0.012, 0.008] });

  // ---- the city beyond
  farCity(D, 'farA', { at: PLACES.roofs, fogCol: FOG, fog: 0.017, fogH: 0.012, key: [0.12, 0.16, 0.16], dir: [-0.3, 0.7, -0.6], amb: [0.06, 0.08, 0.08], low: [0.25, 0.16, 0.07], win: [1.6, 1.0, 0.45] });
  const F = P.geo();
  F.m('farA#202020'); F.aux = [0, -1, 3, 3]; F.floor(-600, -700, 600, 300, 0); F.aux = null;
  // the tower that closes the view
  tower(F, 'farA', 4, -120, 20, 20, 78, { kind: 'step', lit: 0.12, color: '#5a5444' });
  F.m('farA#4a463c'); F.aux = [1, -1, 3, 3]; F.cb(4, 90, -120, 5, 16, 5, { bev: 0 }); F.cyl(4, 106, -120, 2.4, 12, { r2: 0.3, seg: 8, caps: '' }); F.aux = null;
  for (let i = 0; i < (D.lo ? 40 : 70); i++) {
    const x = r.range(-220, 220), z = r.range(-320, 40);
    if (Math.abs(x) < 34 && z > -135) continue;
    if (Math.abs(z - Z) < 14) continue;
    const w = r.range(14, 28); tower(F, 'farA', x, z, w, w * r.range(0.8, 1.3), r.range(25, 60) + (r() < 0.3 ? r.range(30, 80) : 0), { lit: r.range(0.03, 0.16) });
  }
  // nearer blocks lining the street beyond the railway
  for (const s of [-1, 1]) for (let z = -22; z > -110; z -= 20) tower(F, 'farA', s * (20 + r() * 4), z - 8, 18, 18, r.range(28, 55), { kind: r.pick(['flat', 'tank', 'mansard', 'step']), lit: r.range(0.05, 0.14) });
  P.out(F, { shadow: false });

  // ---- near buildings either side of the fall
  const panes = [0, 1, 2].map(i => D.paint('rw' + i, 64, 128, (x, w, h, q) => {
    const gr = x.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, ['#c88a40', '#e0b060', '#a86a30'][i]); gr.addColorStop(1, '#2a1406'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(20,10,4,.75)'; x.fillRect(0, 0, w, h * (0.2 + q() * 0.4)); x.fillRect(0, 0, w * 0.18, h); x.fillRect(w * 0.82, 0, w * 0.18, h);
  }));
  // A front on the plane x = s * X, running from z0 to z1.
  const front = (s, X, z0, z1, h, m, o = {}) => {
    const len = z1 - z0, cz = (z0 + z1) / 2;
    g.m(m); g.box(s * (X + 0.3), 0, z0, s * (X + 16), h, z1, { bev: 0, skip: 'd' });
    g.at(s * X, 0, cz, -s * H, () => {
      const n = Math.floor(len / 3.2), holes = [], wins = [];
      for (let y = o.from ?? 12; y < h - 4; y += 3.8) for (let j = 0; j < n; j++) { const u = (j - (n - 1) / 2) * 3.2; holes.push([u, 1.3, y, y + 2.2]); wins.push([u, y]); }
      g.m(m); holed(g, -len / 2, len / 2, 0, h, D.min ? [] : holes);
      g.with({ bev: 0 }, () => { for (const [u, y] of wins) {
        const on = r() < (o.lit ?? 0.12);
        if (D.min) { if (on) g.use(glow(0xc88a40, 0.8), () => g.rect(u, y + 1.1, 0.05, 1.3, 2.2)); continue; }
        windowAt(g, u, y, 1.3, 2.2, { wall: m, depth: 0.3, art: on ? r.pick(panes) : null, k: 0.7, stone: STONE, frame: IRON, panes: [2, 2] });
      } });
      g.m(STONE); g.run(-len / 2, len / 2, h - 1.2, 0, PROF.eave(1.2, 1.0));
      for (let y = 11; y < h - 3; y += 11.4) g.run(-len / 2, len / 2, y, 0, PROF.band(0.4, 0.2));
      g.m(m); g.box(-len / 2, h, -0.5, len / 2, h + 1, 0, { bev: 0 });
      for (const u of [-len / 2 + 0.4, len / 2 - 0.4]) g.box(u - 0.4, 0, -0.3, u + 0.4, h + 1.6, 0.35, { bev: 0 });
      if (o.escape && !D.min) g.at(o.escape, h - 3, 0, () => fireEscape(g, 5, 4.5, 3.8));
    });
  };
  // left: a tall slab with a rounded shoulder
  front(-1, 9, 14, 44, 52, DARK, { escape: 4 });
  g.m('slab#2e3232'); g.ext([[-25, 52], [-9, 52], ...arc(-25, 52, 16, 0, H, 12, 14).slice(1)], 16, 40);
  g.m(STONE); for (let i = 0; i < 5; i++) g.tube(arc(-25, 52, 16.1, 0, H, 12, 14.1).map(([a, b]) => [a, b, 16 + i * 6]), 0.25, { seg: 5 });
  front(-1, 11, -1, 14, 36, 'brick*0.6');
  // right: a stepped tower crowned with a little temple
  front(1, 10, 18, 46, 46, 'brick*0.55', { lit: 0.16 });
  g.m('slab#3a3c3a'); g.box(13, 46, 22, 24, 54, 40, { bev: 0 }); g.m(STONE); g.box(12.6, 53.6, 21.6, 24.4, 54.4, 40.4, { bev: 0 });
  g.m('slab#44464a');
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; g.cyl(18.5 + Math.cos(a) * 3, 54.4, 31 + Math.sin(a) * 3, 0.35, 5, { seg: 8 }); }
  g.lathe([[3.8, 0], [3.8, 0.8], [3.4, 1], ...arc(0, 1, 3.4, 0, H, 8).slice(1)], 18.5, 59.4, 31, { seg: 16 });
  g.cyl(18.5, 63.6, 31, 0.3, 4, { r2: 0.05, seg: 6 });
  front(1, 12, -1, 18, 30, DARK, { escape: -3 });
  // roofs' furniture
  waterTower(g, -17, 6, 1.5, 0.4, 36);
  stack(g, -22, 42, 2.4, 5, 1.2, 0, { y: 52, world: false });
  g.at(18, 30, 8, () => { vent(g, 0, 0, 2.5, 0.5); vent(g, 2, 3, 2, 0.4); stack(g, 3, -4, 2, 3.5, 1, 0, { world: false }); });
  latticeCol(g, 16, 2, 14, 1.2, 30);
  // a lower roof beyond the line with its own tank and an empty sign frame
  g.m(DARK); g.box(-22, 0, -40, -8, 22, -24, { bev: 0 });
  waterTower(g, -13, -31, 1.3, 1, 22);
  g.m(IRON); g.at(14, 24, -30, -0.5, () => { for (let i = 0; i <= 5; i++) { g.cb(i * 2 - 5, 0, 0, 0.15, 8, 0.15, { bev: 0 }); g.beam([i * 2 - 5, 0, -4], [i * 2 - 5, 7, 0], 0.12, 0.12, { bev: 0 }); } for (let j = 0; j <= 4; j++) g.cb(0, j * 2, 0, 10, 0.12, 0.12, { bev: 0 }); });
  g.m(DARK); g.box(8, 0, -38, 22, 24, -22, { bev: 0 });

  // cables slung across the street
  g.m(IRON);
  for (const [a, b, d, t] of [[[-9, 36, 15], [12, 28, 10], 1.5, 0.03], [[-11, 27, 6], [12, 30, 9], 2, 0.03], [[-11, 40, 13], [10, 36, 19], 2.5, 0.03], [[-10, 30, -20], [10, 27, -24], 2, 0.05]]) cable(g, a, b, d, t);
  // a heavy stay crossing close in front
  g.rod([-11, 30, 0], [12, 22, -1.5], 0.045, { seg: 6 });

  railway(g, Y, Z, D);

  // girders the eye passes between below the line
  g.m(IRON);
  for (const s of [-1, 1]) {
    girder(g, [s * 4.2, 0, 1], [s * 4.2, 13, 1], 0.5, 0.6);
    girder(g, [s * 4.2, 4, 6], [s * 4.2, 13.5, -2.5], 0.3, 0.4);
    girder(g, [s * 4.2, 13, 8], [s * 4.2, 13, -3], 0.4, 0.6);
    girder(g, [s * 4.2, 0, -11], [s * 4.2, 14, -11], 0.5, 0.6);
    girder(g, [s * 4.2, 6, -11], [s * 1.5, 14.5, -11], 0.3, 0.4);
    if (!D.min) truss(g, [s * 4.2, 2, -11], [s * 4.2, 13, -11], [s * 5.4, 2, -11], [s * 5.4, 13, -11], 8, 0.12, { x: true });
  }
  girder(g, [-6, 14.2, -11], [6, 14.2, -11], 0.5, 0.8);
  girder(g, [-6, 13.6, -16], [6, 13.6, -16], 0.5, 0.8);
  // steam pipes on the left
  g.m('paint#3a3e3c'); for (let i = 0; i < 3; i++) g.cyl(-3.4 - i * 0.1, 0, -3 - i * 0.5, 0.16, 7 + i, { seg: 10 });
  g.m('slab#222222'); g.floor(-40, -60, 40, 60, 0.02);
  P.out(g, { shadow: false });

  const train = makeTrain(P);
  train.position.set(0, Y, Z + 1.6);

  // ---- light
  P.light([0, 6, -30], { color: 0xffb060, intensity: 300, range: 40, haze: 0.15 });
  P.light([-6, 12, -18], { color: 0xffa850, intensity: 120, range: 25, haze: 0.1, lv: 1 });
  P.light([8, 30, -20], { color: 0x90b0b8, intensity: 400, range: 50, cast: false, haze: 0, lv: 1 });
  const lamps = [];
  for (let i = 0; i < 9; i++) lamps.push([(i % 2 ? 1 : -1) * 8, 5, -24 - i * 11, 1.3, lit(0xffb060, 0.5)]);
  for (let x = -120; x <= 120; x += 12) if (Math.abs(x) > 12) lamps.push([x, 5, Z - 8, 1.3, lit(0xffb060, 0.5)]);
  for (let i = 0; i < 60; i++) lamps.push([r.range(-150, 150), r.range(4, 40), r.range(-250, -60), r.range(1, 2.5), lit(r() < 0.8 ? 0xffb060 : 0xc0d0c0, 0.8)]);
  glows(P, lamps, { fog: 0.012 });

  // ---- cloud and steam
  const V = new Vapour(P, { near: 0.8 }), grey = FOG.map(v => v * 1.5);
  V.bank([0, 70, 10], [90, 16, 70], 16, { n: 40, color: grey, alpha: 0.5 });
  V.bank([0, 52, -20], [60, 14, 60], 12, { n: 18, color: grey, alpha: 0.3 });
  V.bank([0, 14, -50], [50, 16, 50], 10, { n: 14, color: grey, alpha: 0.25 });
  V.plume([-22, 58, 42], [8, 16, -4], { n: 14, r0: 1, r1: 6, life: 7, color: grey.map(v => v * 1.3), alpha: 0.4, spread: 2 });
  V.plume([18, 33, 8], [-4, 14, -2], { n: 14, r0: 0.8, r1: 5, life: 6, color: grey.map(v => v * 1.4), alpha: 0.4, spread: 2 });
  V.plume([21, 34, 4], [-3, 12, 0], { n: 10, r0: 0.8, r1: 4, life: 6, color: grey, alpha: 0.35, spread: 2 });
  V.plume([-3.5, 7, -3.5], [1.5, 7, 0], { n: 14, r0: 0.4, r1: 2.6, life: 4, color: [0.16, 0.17, 0.16], alpha: 0.35, spread: 1 });
  V.plume([6, 0, -24], [-1, 14, 0], { n: 14, r0: 1, r1: 5, life: 6, color: [0.12, 0.11, 0.09], alpha: 0.25, spread: 2 });
  V.plume([-6, 2, -34], [2, 16, 0], { n: 12, r0: 1, r1: 5, life: 7, color: [0.13, 0.12, 0.1], alpha: 0.3, spread: 2 });
  V.build();

  // the white-out that carries over from the view above
  const cu = { uClock: D.clock, tN: U(noise(D)), uK: U(1), uC: U(new THREE.Vector3(...FOG)) };
  const veil = P.mesh(new THREE.PlaneGeometry(2, 2), shader(D, {
    transparent: true, depthWrite: false, depthTest: false, uniforms: cu,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D tN; uniform float uClock, uK; uniform vec3 uC; varying vec2 vQ;
      void main(){ vec2 q = vQ * vec2(0.6, 0.4) * (0.8 - (1.0 - uK) * 0.3) + vec2(0.2, uClock * 0.05 - (1.0 - uK) * 0.3);
        float n = texture2D(tN, q).r * 0.65 + texture2D(tN, q * 2.1).g * 0.35;
        float a = smoothstep(1.25 - uK * 1.5, 1.6 - uK * 1.5, n + 0.15);
        gl_FragColor = vec4(uC * (0.6 + 0.8 * n), a); OUT; }`,
  }), { always: true, order: 10 });

  P.tick((t, u) => {
    train.position.x = trainX(t);
    train.position.y = Y + Math.sin(t * 31) * 0.01;
    cu.uK.value = 1 - smooth(u / 1.8);
    veil.visible = cu.uK.value > 0;
  });
}

// The elevated line: plate girders on braced bents.
function railway(g, Y, Z, D) {
  const X = 130;
  g.m(IRON);
  for (const s of [-3.2, -1.6, 0, 1.6, 3.2]) {
    if (Math.abs(s) > 3) { g.box(-X, Y - 1.6, Z + s - 0.05, X, Y, Z + s + 0.05, { bev: 0 }); g.box(-X, Y - 1.7, Z + s - 0.25, X, Y - 1.6, Z + s + 0.25, { bev: 0 }); g.box(-X, Y, Z + s - 0.25, X, Y + 0.08, Z + s + 0.25, { bev: 0 }); }
    else g.box(-X, Y - 1.1, Z + s - 0.15, X, Y - 0.2, Z + s + 0.15, { bev: 0 });
  }
  if (!D.min) for (let x = -40; x <= 40; x += D.lo ? 3 : 1.5) { g.box(x - 0.05, Y - 1.6, Z + 3.2, x + 0.05, Y, Z + 3.35, { bev: 0 }); g.box(x - 0.1, Y - 1.2, Z - 3.2, x + 0.1, Y - 0.9, Z + 3.2, { bev: 0 }); }
  g.m('timber#2a2420');
  if (D.min) g.box(-X, Y - 0.2, Z - 3, X, Y, Z + 3, { bev: 0 });
  else { for (let x = -45; x <= 45; x += D.lo ? 1.2 : 0.6) g.box(x - 0.13, Y - 0.2, Z - 3, x + 0.13, Y, Z + 3, { bev: 0 }); for (const s of [-1, 1]) g.box(s * 45, Y - 0.2, Z - 3, s * X, Y, Z + 3, { bev: 0 }); }
  g.m('metal#55585a'); for (const c of [-1.6, 1.6]) for (const s of [-0.72, 0.72]) g.box(-X, Y, Z + c + s - 0.04, X, Y + 0.15, Z + c + s + 0.04, { bev: 0 });
  g.m(IRON);
  for (let x = -119; x <= 126; x += 14) {
    g.box(x - 0.3, Y - 2.6, Z - 4, x + 0.3, Y - 1.7, Z + 4, { bev: 0 });
    for (const s of [-3.4, 3.4]) {
      g.cb(x, 0, Z + s, 0.7, Y - 2.6, 0.7, { bev: 0 });
      if (Math.abs(x) < 50) {
        g.cb(x, 0, Z + s, 1.2, 1, 1.2, { bev: 0 });
        for (const d of [-1, 1]) g.tube(arc(x + d * 3.5, Y - 5.2, 3.5, d > 0 ? PI : 0, H, 8).map(([a, b]) => [a, b, Z + s]), 0.16, { seg: 5 });
        g.beam([x, Y - 6, Z + s], [x, Y - 2.6, Z + s * 0.2], 0.25, 0.25, { bev: 0 });
      }
    }
  }
  if (!D.min) railing(g, [[-45, Y, Z + 3.4], [45, Y, Z + 3.4]], { h: 1.1, gap: 1.5, mid: true });
  // signal gantry
  g.m(IRON); g.cb(-20, Y, Z + 3.6, 0.2, 6, 0.2); g.m(glow(0xff3020, 4)); g.ball(-20, Y + 5.6, Z + 3.8, 0.18); g.halo(-20, Y + 5.6, Z + 4, 2, 0xff3020, 0.3);
}

// A dark train of clerestoried carriages, its nose at x = 0.
function makeTrain(P) {
  const { D } = P;
  return P.part(g => {
    const len = 15, cars = D.lo ? 4 : 5;
    for (let c = 0; c < cars; c++) g.at(-c * (len + 0.8) - len / 2, 0.15, 0, () => {
      const hl = len / 2, w = 1.4;
      g.m('paint#121414');
      g.box(-hl, 0.9, -w, hl, 2.0, w, { bev: 0 });
      g.box(-hl, 3.1, -w, hl, 3.5, w, { bev: 0 });
      g.box(-hl + 1, 0.4, -1, hl - 1, 0.9, 1, { bev: 0 });
      // roof and clerestory
      g.extX([[-w - 0.1, 3.5], [w + 0.1, 3.5], [w - 0.2, 3.75], [0.7, 3.85], [-0.7, 3.85], [-w + 0.2, 3.75]], -hl, hl);
      g.box(-hl + 1.5, 3.8, -0.65, hl - 1.5, 4.2, 0.65, { bev: 0 });
      g.extX([[-0.8, 4.2], [0.8, 4.2], [0.5, 4.35], [-0.5, 4.35]], -hl + 1.4, hl - 1.4);
      const n = 12, pitch = (len - 2) / n;
      for (let i = 0; i <= n; i++) { const x = -hl + 1 + i * pitch; g.box(x - 0.14, 2, -w, x + 0.14, 3.1, w, { bev: 0, skip: 'td' }); }
      for (const s of [-1, 1]) g.box(s * hl - (s > 0 ? 1 : 0), 2, -w, s * hl + (s < 0 ? 1 : 0), 3.1, w, { bev: 0 });
      for (const s of [-1, 1]) for (const d of [-1.1, 1.1]) g.at(s * (hl - 2.8) + d, 0.45, 0, { rx: H }, () => g.cyl(0, -0.8, 0, 0.45, 1.6, { seg: 10 }));
      for (let i = 0; i < n; i++) {
        const x = -hl + 1 + (i + 0.5) * pitch, on = (i * 7 + c * 3) % 5 === 0;
        g.m(on ? glow(0xd8a060, 0.22) : glow(0x5a7470, 0.16));
        g.rect(x, 2.55, w - 0.08, pitch - 0.28, 1.1, { k: [0.5, 0.5, 1.3, 1.3] });
        g.m('paint#1a1c1c'); g.box(x - pitch / 2, 2.8, w - 0.08, x + pitch / 2, 2.86, w - 0.02, { bev: 0 }); g.m(on ? glow(0xd8a060, 0.22) : glow(0x5a7470, 0.16));
        if (Math.abs(x) < hl - 2) g.rect(x, 4.0, 0.66, 0.5, 0.22);
      }
      if (c === 0) { g.m(glow(0xffe0b0, 5)); g.ball(hl + 0.05, 1.6, 0, 0.2); g.halo(hl + 0.3, 1.6, 0, 3, 0xffd8a0, 0.3); }
    });
  }, { shadow: false });
}
