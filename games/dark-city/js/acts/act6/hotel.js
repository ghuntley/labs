// The hotel: a narrow ochre tower shedding its plaster, with one round window lit.
import * as THREE from '../../vendor/three.js';
import { rng } from '../../core/util.js';
import { PI, TAU, H, arc, circle, lerp, noise as wob } from '../act3/geo.js';
import { glow, flicker, text } from '../act3/kit.js';
import { PROF, cable, pipe, truss } from '../act3/parts.js';
import { waterTower, stack, vent, latticeCol, goose } from '../act3/roofkit.js';
import { L, PLACES } from './reel.js';
import { T } from './tuning.js';
import { shader, noise, U, v3, Vapour, glows, lit, farCity, tower, backdrop } from './kit.js';

const FOG = [0.03, 0.036, 0.036];
export const look = ['rooftop', {
  sky: 'none', fog: 0.008, fogH: 0.01, fogCol: FOG, fogMax: 0.95, sun: [42, 35], sunCol: [1.0, 0.85, 0.6], sunI: 0.9,
  amb: [0.06, 0.07, 0.07], gnd: [0.05, 0.04, 0.025], envI: 0.15, haze: 0.4, vol: 0.3, wet: 0.15, exp: 1.35, bloom: 0.18,
  shadow: [0.9, 1.04, 1.04], mid: [1.04, 1.06, 0.84], high: [1.05, 1.02, 0.9], olive: 0.5, lampCast: 0.3, vig: 0.9, sat: 1.0,
}];

const WY = L.winY, WR = L.winR;
const HW = 5.2, SW = 0.95, CY = WY - 2.6, TOP = WY + 19; // half width, half width of the dark strip, cornice, roof
const OCHRE = 'ochre6', BRICK = 'brick6', IRON = 'paint#1c1e1e';

// A ragged outline about (cx, cy).
function ragged(r, cx, cy, rx, ry, rot = 0, n = 40) {
  const s = r() * 50, out = [], c = Math.cos(rot), q = Math.sin(rot);
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU, k = 1 + 0.35 * wob(Math.cos(a) * 1.5 + s, Math.sin(a) * 1.5, 1) + 0.18 * wob(Math.cos(a) * 5 + s, Math.sin(a) * 5, 2) + (r() - 0.5) * 0.12;
    const x = Math.cos(a) * rx * k, y = Math.sin(a) * ry * k;
    out.push([cx + x * c - y * q, cy + x * q + y * c]);
  }
  return out;
}

// A skin of plaster over brick, with patches fallen away.
function skin(g, r, x0, y0, x1, y1, patches, o = {}) {
  const th = 0.07;
  g.m(BRICK); g.wall(x0, y0, x1, y1, -th);
  const holes = patches.map(p => ragged(r, ...p, g.n(56, 20)).map(([x, y]) => [Math.min(x1 - 0.15, Math.max(x0 + 0.15, x)), Math.min(y1 - 0.15, Math.max(y0 + 0.15, y))]));
  g.m(o.m || OCHRE);
  g.ext([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], -th, 0, { holes, caps: 'f', crease: 0.5 });
  if (g.min) return;
  // flakes lifting at the broken edges, and blisters
  for (const h of holes) for (let i = 0; i < h.length; i += g.hi ? 5 : 11) {
    const [x, y] = h[i], s = r.range(0.06, 0.16);
    g.at(x, y, 0, { rz: r() * 6, rx: r.range(0.2, 0.6) }, () => g.ext([[-s, 0], [s, 0], [s * 0.4, s * 1.3], [-s * 0.6, s]], -0.02, 0.01));
  }
  if (o.flakes) for (let i = 0; i < (g.hi ? 16 : 6); i++) {
    const x = r.range(x0 + 0.3, x1 - 0.3), y = r.range(y0 + 0.3, Math.min(y1, y0 + 8)), s = r.range(0.05, 0.14);
    g.at(x, y, 0.005, { rz: r() * 6, rx: r.range(0.15, 0.5) }, () => g.ext([[-s, -s * 0.3], [s, -s * 0.2], [s * 0.5, s], [-s * 0.7, s * 0.7]], -0.03, 0.01));
  }
}

export function build(P) {
  const { D, r } = P, g = P.geo();
  backdrop(P, FOG, [0.012, 0.016, 0.02], { glow: [0.03, 0.024, 0.012] });

  // ochre render, cracked and streaked, sooted above each ledge
  D.extFinish(OCHRE, 'plaster', { grime: 1.2, bump: 1.6, scale: 1.4, pom: 0.01 }, 'act6ochre', {
    uniforms: { tCr: U(noise(D)), uO: U(v3(PLACES.hotel)) },
    fpars: `varying vec3 vOc;
      vec2 cH(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float cEdge(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 8.0, b = 8.0;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)); vec2 d = o + cH(i + o) - f; float e = dot(d, d); if (e < a) { b = a; a = e; } else if (e < b) b = e; }
        return sqrt(b) - sqrt(a); }`,
    vpars: 'varying vec3 vOc;', vmain: 'vOc = (modelMatrix * vec4(position, 1.0)).xyz - uO;',
    color: `{ vec2 p = vec2(vOc.x + vOc.z * 0.7, vOc.y);
      vec4 n = texture2D(tCr, p * 0.045), m = texture2D(tCr, p * 0.31);
      vec2 w = p + (n.rg - 0.5) * 1.6 + (m.rg - 0.5) * 0.25;
      float px = length(fwidth(p));
      float e = cEdge(w * vec2(0.55, 0.4));
      float gate = smoothstep(0.42, 0.6, texture2D(tCr, p * 0.07 + 0.3).g);
      float cr = (1.0 - smoothstep(0.004, 0.016 + px * 0.5, e)) * gate * (1.0 - smoothstep(0.05, 0.2, px));
      ${D.hi ? 'float e2 = cEdge(w * 2.3 + 7.0); cr = max(cr, (1.0 - smoothstep(0.0, 0.03 + px, e2)) * smoothstep(0.55, 0.7, n.g) * 0.5 * (1.0 - smoothstep(0.01, 0.05, px)));' : ''}
      float streak = texture2D(tCr, vec2(p.x * 0.35, p.y * 0.02)).g;
      diffuseColor.rgb *= (0.78 + 0.4 * n.r) * (0.85 + 0.3 * streak) * (0.93 + 0.14 * m.r);
      diffuseColor.rgb *= 1.0 - cr * 0.75;
      float soot = 1.0 - smoothstep(0.0, 1.6 + n.r, abs(vOc.y - ${CY.toFixed(2)} - 0.3));
      soot = max(soot * step(${CY.toFixed(2)}, vOc.y), (1.0 - smoothstep(0.0, 2.5, ${TOP.toFixed(1)} - vOc.y)) * 0.6);
      diffuseColor.rgb *= 1.0 - soot * 0.7 * step(abs(vOc.x), 8.0); }`,
  }, 0xa8842e, { shadow: false });
  D.def(BRICK, 'brick', { grime: 1.1, scale: 1.3 }, 0x7a5a3a);

  // ---- the tower
  const D0 = 12;
  g.m(OCHRE + '*0.8'); g.box(-HW, 0, -D0, HW, TOP, -0.5, { bev: 0, skip: 'df' });
  g.m(OCHRE); g.box(-HW, 0, -0.5, -HW + 0.01, TOP, 0, { bev: 0 }); g.box(HW - 0.01, 0, -0.5, HW, TOP, 0, { bev: 0 });
  // upper stage
  skin(g, r, -HW, CY, -SW, TOP, [[-3.6, WY + 1.6, 1.0, 2.6, -0.5], [-2.4, WY + 9, 1.1, 1.8, 0.4], [-3.8, WY + 15, 0.9, 1.6, -0.3]], { flakes: true });
  skin(g, r, SW, CY, HW, TOP, [[3.4, WY + 3.2, 1.3, 1.5, 0.6], [2.6, WY + 10.5, 1.0, 2.4, -0.5], [3.9, WY + 16, 0.8, 1.2, 0.2]], { flakes: true });
  // lower stage
  skin(g, r, -HW - 0.3, 0, -SW, CY - 1, [[-3.2, CY - 6, 1.1, 2.2, 0.5], [-2.8, CY - 16, 1.4, 2.5, -0.4]]);
  skin(g, r, SW, 0, HW + 0.3, CY - 1, [[3.0, CY - 9, 1.2, 2.4, -0.5], [3.4, CY - 19, 1.2, 2, 0.3]]);
  g.m(OCHRE + '*0.8'); g.box(-HW - 0.3, 0, -D0, -HW, CY - 1, -0.07, { bev: 0 }); g.box(HW, 0, -D0, HW + 0.3, CY - 1, -0.07, { bev: 0 });

  // the sunk strip up the middle
  const z = -0.35;
  g.m(OCHRE + '*0.55');
  g.quad([-SW, 0, 0], [-SW, 0, z], [-SW, TOP, z], [-SW, TOP, 0]); g.quad([SW, 0, z], [SW, 0, 0], [SW, TOP, 0], [SW, TOP, z]);
  g.m(OCHRE + '*0.6'); g.wall(-SW, 0, SW, WY - 1.6, z); g.wall(-SW, WY + 2.2, SW, TOP, z);
  g.m('paint#141412');
  g.poly([[-SW, WY - 1.6], [SW, WY - 1.6], [SW, WY + 2.2], [-SW, WY + 2.2]], z, { holes: [circle(WR, 40, 0, WY)] });
  // soot fading up the strip
  D.lampMat('soot6', { add: false });
  const sootM = D.P.finish('soot6').mat; Object.assign(sootM, { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor });
  g.use('soot6#ffffff*1', () => { g.wall(-SW, WY + 2.2, SW, WY + 6.5, z + 0.01, { k: [0.05, 0.05, 1, 1] }); g.wall(-SW, CY, SW, WY - 1.6, z + 0.01, { k: [0.5, 0.5, 0.05, 0.05] }); });
  // other openings in the strip, dark
  for (const y of [WY + 9, WY + 14.5, CY - 5, CY - 12, CY - 19]) {
    if (y === WY + 9 || y === CY - 12) { g.m('paint#2a2620'); g.frame(-0.6, y - 0.8, 0.6, y + 0.8, z, z + 0.08, 0.1, { bev: 0 }); g.m('paint#0a0a0a'); g.wall(-0.5, y - 0.7, 0.5, y + 0.7, z + 0.01); }
    else { g.m('paint#0a0a0a'); g.poly(circle(0.5, 24, 0, y), z + 0.01); g.m('paint#2a2620'); g.tube(circle(0.52, 24, 0, y).map(([a, b]) => [a, b, z + 0.03]), 0.05, { closed: true, seg: 6 }); }
  }
  // reveal and frame of the lit window
  g.at(0, WY, z, { rx: H }, () => {
    g.m('paint#1a1a18'); g.lathe([[WR, 0.02], [WR, -0.4]], 0, 0, 0, { seg: 48 });
    g.m('metal#4a4436'); g.lathe([[WR + 0.12, 0], [WR + 0.12, 0.03], [WR + 0.06, 0.07], [WR, 0.06], [WR - 0.03, 0.02], [WR - 0.03, -0.12], [WR - 0.06, -0.14]], 0, 0, 0, { seg: 48 });
    if (g.hi) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.ball(Math.cos(a) * (WR + 0.07), 0.065, Math.sin(a) * (WR + 0.07), 0.014, { seg: 6 }); }
  });

  // cornice with dentils
  g.m(OCHRE + '*1.1');
  const run = [[-HW - 0.3, -D0], [-HW - 0.3, 0], [HW + 0.3, 0], [HW + 0.3, -D0]];
  g.sweep(run, [[0, -1.1], [0.12, -1.05], [0.12, -0.85], [0.2, -0.8], [0.2, -0.5], [0.45, -0.35], [0.6, -0.3], [0.6, -0.12], [0.7, -0.08], [0.7, 0], [0, 0.08], [-0.8, 0.08]], { y: CY });
  if (!D.min) for (let x = -HW - 0.3; x < HW + 0.3; x += D.lo ? 0.5 : 0.25) g.box(x, CY - 0.8, 0.2, x + 0.13, CY - 0.52, 0.36, { bev: 0, skip: 'b' });
  // crown
  g.sweep([[-HW, -D0], [-HW, 0], [HW, 0], [HW, -D0]], PROF.eave(1.0, 0.7), { y: TOP - 1 });
  g.box(-HW, TOP, -D0, HW, TOP + 1.2, 0, { bev: 0 }); g.box(-HW - 0.15, TOP + 1.2, -D0, HW + 0.15, TOP + 1.45, 0.15, { bev: 0 });
  g.box(-2, TOP + 1.4, -0.6, 2, TOP + 3, 0, { bev: 0 });
  g.m('slab#2a2a28'); for (const x of [-1, 0.6]) g.cyl(x, TOP + 1, -6, 0.3, 5, { seg: 8 });
  // a buttress sloping off the right flank
  g.m(OCHRE + '*0.85'); g.ext([[HW, CY], [HW + 1.8, CY], [HW + 1.8, CY + 2.5], [HW, CY + 6]], -6, -0.6);
  g.box(HW, 0, -7, HW + 2.2, CY, -0.8, { bev: 0 });
  // downpipe and a vent grille
  g.m(IRON); pipe(g, [[HW - 0.25, TOP - 1, 0.2], [HW - 0.25, CY + 0.6, 0.2], [HW - 0.25, CY + 0.2, 0.9], [HW - 0.25, CY - 1.3, 0.9], [HW - 0.25, CY - 1.8, 0.2], [HW - 0.25, 0, 0.2]], 0.11, { every: 3 });
  g.box(-4.3, CY + 0.1, 0, -3.3, CY + 0.8, 0.12, { bev: 0 });
  cable(g, [-HW, CY - 6, 0.3], [HW + 2, CY - 8, 0.6], 0.8, 0.025); cable(g, [HW + 2, CY - 7, 0.5], [22, CY - 2, 6], 2.5, 0.03); cable(g, [-HW, CY + 8, -1], [-20, CY + 4, 8], 2, 0.03);

  // ---- the sign
  const SX = HW + 1.5, SY = CY - 1.2, SH = 11, SWd = 1.9;
  const signIt = D.paint('hotelsign', 192, 1100, (x, w, h) => {
    x.fillStyle = '#10161a'; x.fillRect(0, 0, w, h);
    x.strokeStyle = '#5a6a70'; x.lineWidth = w * 0.03; x.strokeRect(w * 0.06, w * 0.06, w * 0.88, h - w * 0.12);
    [...'HOTEL'].forEach((ch, i) => text(x, ch, w / 2, h * (0.1 + i * 0.2), w * 0.7, h * 0.17, { font: 'bold', fg: '#e8f4ff', blur: 0.25, glowCol: '#90c8ff', weight: 700 }));
  });
  g.at(SX, SY - SH / 2, 0.6, -0.25, () => {
    g.m('paint#24303a'); g.cc(0, 0, 0, SWd + 0.2, SH + 0.2, 0.5, { bev: 0.03 });
    g.art(signIt, 0, 0, 0.26, SWd, SH, { lit: 2.6 });
    g.m(IRON); for (const y of [-4, 0, 4]) { g.beam([-SWd / 2, y, 0], [-SWd / 2 - 1.6, y, -0.6], 0.1, 0.1, { bev: 0 }); g.beam([-SWd / 2, y, 0], [-SWd / 2 - 1.4, y + 1.2, -0.6], 0.06, 0.06, { bev: 0 }); }
    for (let i = 0; i < 5; i++) g.halo(0, (i - 2) * SH / 5, 0.6, 2.2, 0xa8d0ff, 0.08);
  });

  neighbours(g, r, D);
  P.out(g, { casters: [OCHRE, 'paint'] });

  // ---- what is seen through the round window
  const wu = { uK: U(1), tN: U(noise(D)), uC: U(v3(P.w([0, WY, z - 0.14]))), uClock: D.clock };
  P.mesh(new THREE.CircleGeometry(WR, 48), shader(D, {
    uniforms: wu,
    vertexShader: 'varying vec3 vW; varying vec2 vQ; void main(){ vQ = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uK, uClock; uniform vec3 uC; uniform sampler2D tN; varying vec3 vW; varying vec2 vQ;
      void main(){ vec3 d = normalize(vW - cameraPosition); vec3 o = vW - uC;
        // a small tiled room behind the glass
        vec3 lo = vec3(-1.6, -1.5, -3.2), hi = vec3(1.6, 1.4, 0.0);
        vec3 tt = (mix(lo, hi, step(0.0, d)) - o) / (d + 1e-5); float t = min(min(tt.x, tt.y), tt.z); vec3 p = o + d * t;
        vec2 f = t == tt.x ? p.zy : t == tt.y ? p.xz : p.xy;
        vec2 c = abs(fract(f / 0.16) - 0.5); float grout = smoothstep(0.44, 0.5, max(c.x, c.y)) * step(p.y, 0.3);
        vec3 lampP = vec3(0.5 + sin(uClock * 1.3) * 0.08, 0.75, -1.8);
        float l = 1.0 / (1.0 + dot(p - lampP, p - lampP) * 1.6);
        vec3 wall = mix(vec3(0.55, 0.6, 0.45), vec3(0.75, 0.78, 0.62), step(p.y, 0.3)) * (1.0 - grout * 0.4);
        vec3 col = wall * vec3(1.0, 0.85, 0.55) * l * 1.6;
        vec3 tl = lampP - o; float along = dot(tl, d); float miss = length(tl - d * along);
        col += vec3(1.0, 0.85, 0.6) * (smoothstep(0.09, 0.05, miss) * 6.0 + exp(-miss * 5.0) * 0.6) * step(along, t);
        // frosted, grimy glass
        vec2 q = vQ / ${WR.toFixed(2)}; float rr = length(q);
        float grime = texture2D(tN, q * 0.6).r;
        col = mix(col, vec3(0.5, 0.5, 0.36) * 0.9, 0.35 + grime * 0.3);
        col *= 1.0 - smoothstep(0.6, 1.0, rr) * 0.6;
        col += vec3(0.5, 0.6, 0.6) * 0.12 * smoothstep(0.3, 0.0, length(q - vec2(-0.35, 0.4)));
        gl_FragColor = vec4(col * uK, 1.0); OUT; }`,
  }), { at: [0, WY, z - 0.14] });
  const halo = glows(P, [[0, WY, 0.1, 1.8, lit(0xe8e0b0, 0.12)]], { fog: 0.004 });

  // ---- the city round about
  farCity(D, 'farB', { at: PLACES.hotel, fogCol: FOG, fog: 0.0075, fogH: 0.01, key: [0.5, 0.42, 0.3], dir: [0.43, 0.67, 0.6], amb: [0.07, 0.08, 0.08], low: [0.3, 0.2, 0.08], win: [1.8, 1.1, 0.5] });
  const F = P.geo();
  F.m('farB#1a1a1a'); F.aux = [0, -1, 3, 3]; F.floor(-700, -800, 700, 300, 0); F.aux = null;
  const cols = ['#6a5a38', '#4a4438', '#3a3c3c', '#5a4a30', '#44403a'];
  for (let i = 0; i < (D.lo ? 60 : 110); i++) {
    const x = r.range(-260, 260), zz = r.range(-420, 60);
    if (Math.abs(x) < 45 && zz > -30) continue;
    if (Math.abs(x) < 16 && zz > -200) continue;
    const w = r.range(12, 26);
    tower(F, 'farB', x, zz, w, w, r.range(18, 50) + (r() < 0.35 ? r.range(20, 90) * Math.min(1, -Math.min(zz, 0) / 150 + 0.3) : 0), { lit: r.range(0.04, 0.2), color: r.pick(cols) });
  }
  tower(F, 'farB', -30, -260, 30, 30, 150, { kind: 'spire', lit: 0.15 }); tower(F, 'farB', 45, -300, 34, 30, 120, { kind: 'step', lit: 0.12 });
  P.out(F, { shadow: false });
  const lamps = [];
  for (let i = 0; i < 120; i++) lamps.push([r.range(-200, 200), r.range(3, 30), r.range(-300, -20), r.range(1, 2.4), lit(r() < 0.85 ? 0xffb060 : 0xd0e0ff, 0.7)]);
  for (let i = 0; i < 16; i++) lamps.push([(i % 2 ? 1 : -1) * 9, 5, -20 - i * 12, 1.6, lit(0xffb060, 0.8)]);
  glows(P, lamps, { fog: 0.006 });

  P.light([10, WY + 8, 16], { target: [0, WY, 0], color: 0xffd090, intensity: 500, range: 60, angle: 0.6, penumbra: 0.8, haze: 0, cast: false });
  const neon = P.light([SX + 0.5, SY - SH / 2, 3], { color: 0xa8d0ff, intensity: 60, range: 16, cast: false, haze: 0.2 });
  P.light([0, WY, 1.2], { color: 0xe0d8a0, intensity: 1.5, range: 5, haze: 0, cast: false });

  const V = new Vapour(P, { near: 0.8 });
  V.plume([-1, TOP + 6, -6], [6, 14, -2], { n: 12, r0: 0.8, r1: 5, life: 7, color: [0.08, 0.08, 0.08], alpha: 0.35, spread: 2 });
  V.plume([16, 24, 10], [3, 12, 0], { n: 12, r0: 0.8, r1: 4, life: 6, color: [0.09, 0.09, 0.085], alpha: 0.3, spread: 2 });
  V.plume([-12, 5, -10], [2, 20, 0], { n: 12, r0: 1.5, r1: 6, life: 8, color: [0.1, 0.09, 0.07], alpha: 0.3, spread: 2 });
  V.bank([0, 8, -60], [80, 10, 80], 14, { n: 14, color: [0.07, 0.065, 0.055], alpha: 0.25 });
  V.build();
  for (const [x, y, s] of [[-3, WY + 6, 3], [2.5, WY - 0.5, 2.5], [-2.5, CY - 3, 3], [3, TOP - 3, 4], [-3.5, TOP - 4, 4]]) P.decal(r.pick(['leak', 'stain', 'crack']), [x, y, 0.01], [0, 0, 1], s);

  P.tick((t, u) => {
    neon.k(flicker(t * T.signFlickerHz / 2.5, 3, T.signFlickerDepth));
    const k = u / T.hotelSec;
    halo.uGain.value = 1 - Math.min(1, Math.max(0, (k - 0.7) / 0.2));
    wu.uK.value = lerp(1.3, 1, k);
  });
}

// The roofs the camera sinks between.
function neighbours(g, r, D) {
  const q = rng(77);
  const block = (x0, x1, z0, z1, h, m, side) => {
    g.m(m); g.box(x0, 0, z0, x1, h, z1, { bev: 0, skip: 'd' });
    g.m('slab#4a4844'); g.box(x0 - 0.3, h - 0.6, z0 - 0.3, x1 + 0.3, h, z1 + 0.3, { bev: 0 });
    g.m(m); g.box(x0, h, z0, x1, h + 0.8, z0 + 0.4, { bev: 0 }); g.box(x0, h, z1 - 0.4, x1, h + 0.8, z1, { bev: 0 }); g.box(side < 0 ? x1 - 0.4 : x0, h, z0, side < 0 ? x1 : x0 + 0.4, h + 0.8, z1, { bev: 0 });
    // windows on the face toward the street
    const fx = side < 0 ? x1 : x0;
    g.at(fx, 0, (z0 + z1) / 2, -side * H, () => {
      const len = z1 - z0;
      for (let y = h - 4; y > 6; y -= 3.6) for (let u = -len / 2 + 2; u < len / 2 - 1; u += 3) {
        if (q() < 0.14) { g.m(glow(q.pick([0xd89040, 0xe0b060, 0xc07030]), 0.6)); g.rect(u, y, 0.03, 1.2, 1.9, { k: [1, 1, 0.5, 0.5] }); }
        else if (!g.min) { g.m('paint#0c0e0e'); g.rect(u, y, 0.03, 1.2, 1.9); }
        if (g.hi) { g.m('slab#55524a'); g.box(u - 0.75, y - 1.1, 0, u + 0.75, y - 0.95, 0.15, { bev: 0, skip: 'b' }); }
      }
    });
  };
  // left: a dark block with a mansard and a lattice mast
  block(-34, -13, 22, 50, 34, 'brickDark', -1);
  g.m('slab#2c3234'); g.ext([[-34, 34], [-13.5, 34], [-16, 40], [-34, 40]], 23, 49);
  g.m('slab#3a4042'); for (let z = 26; z < 48; z += 6) { g.box(-16.5, 35, z, -14, 38, z + 2.4, { bev: 0 }); g.extX(arc(z + 1.2, 38, 1.3, 0, PI, 8), -16.5, -13.9); g.m(glow(0x6080a0, 0.25)); g.box(-14.02, 35.5, z + 0.5, -13.98, 37.6, z + 1.9, { bev: 0 }); g.m('slab#3a4042'); }
  g.m('brickDark'); g.cb(-15, 34, 24, 1.6, 10, 1.6, { bev: 0 }); g.m('slab#4a4844'); g.cb(-15, 44, 24, 2, 0.5, 2, { bev: 0 });
  latticeCol(g, -22, 36, 22, 3, 40);
  block(-30, -12, -4, 16, 26, 'slab#5a4c34', -1);
  waterTower(g, -20, 6, 1.3, 0.5, 26);
  block(-36, -16, -40, -14, 58, 'slab#6a5a3a', -1);
  // right
  block(14, 34, 26, 52, 38, 'slab#34383a', 1);
  g.m('slab#2a2e30'); for (let i = 0; i < 4; i++) { g.cb(16 + i * 4, 38, 30 + (i % 2) * 8, 2.4, 5, 2.4, { bev: 0 }); g.ball(16 + i * 4, 43, 30 + (i % 2) * 8, 1.2, { seg: 10 }); }
  block(13, 30, 2, 20, 22, OCHRE + '*0.7', 1);
  g.at(16, 22, 10, () => { vent(g, 0, 0, 1.6, 0.5); goose(g, 4, -3, 2, 0.3, 1); stack(g, 8, 4, 2, 3, 1, 0, { world: false }); });
  block(15, 34, -36, -10, 44, 'brick*0.6', 1);
  g.m(IRON); if (!D.min) truss(g, [15, 44, -20], [30, 44, -20], [15, 50, -20], [30, 50, -20], 6, 0.2);
  // low roofs straight below
  g.m('slab#26282a'); g.box(-13, 0, 30, 14, 14, 90, { bev: 0, skip: 'd' });
}
