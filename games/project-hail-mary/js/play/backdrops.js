// Places built for the puzzles: benches, consoles, the tunnel wall and open space.
import * as THREE from 'three';
import { atmos } from '../gfx/atmos.js';
import { Decals } from '../gfx/dress.js';
import { screen, pipes, cable, glowPool, shaft, planet, halo, sun, blipA, stream, own, adrift } from '../gfx/scenery.js';
import { model } from '../gfx/models.js';
import { build, marker } from '../gfx/props.js';
import { rng, TAU } from '../util.js';

const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const put = (k, o, x, y, z, ry = 0, s = 1) => { o.position.set(x, y, z); o.rotation.order = 'YXZ'; o.rotation.y = ry; o.scale.multiplyScalar(s); k.root.add(o); return o; };

const BENCH = {
  bench: { top: '#2e3338:top', body: '#c8ccd0:plastic', wall: '#b4b8bc:plastic', mood: 'lab', light: '#e0ecff', props: ['sem', 'printer', 'chamber', 'locker'], on: ['chem', 'scope', 'instr', 'meter'], screens: ['cells', 'wave'] },
  board: { top: '#6e7276:top', body: '#c8ccd0:plastic', wall: '#d4d4d0:plastic', mood: 'cabin', light: '#fff0e0', props: ['locker', 'rack'], on: ['clip', 'laptop', 'mug'], board: 'math' },
  scope: { top: '#262a30:top', body: '#5a6068:hull', wall: '#6a7078:hull', mood: 'cockpit', light: '#90c0ff', props: ['sem', 'chamber'], on: ['scope', 'chem', 'meter'], screens: ['cells', 'scope'] },
  panel: { top: '#343a42:top', body: '#4a5058:hull', wall: '#5a6068:hull', mood: 'cockpit', light: '#80b0ff', props: ['console', 'console'], on: [], screens: ['status', 'nav', 'radar'], console: 1 },
  closet: { top: 'plywood', body: '#4a3a2c:wood', wall: 'brick', mood: 'dark', light: '#ff5030', props: ['shelf', 'rack'], on: ['meter', 'instr'], dim: 1 },
  drive: { top: 'metal:#a0a4a8', body: '#5a6470:hull', wall: 'corrugated', mood: 'hangar', light: '#ffd8a0', props: ['rack', 'chest', 'drum', 'gen'], on: ['toolbox', 'meter', 'drill'], hazard: 1 },
  tunnel: { top: '#6a5c4e:xeno', body: '#5e5650:xeno', wall: '#7a6650:xeno', mood: 'tunnel', light: '#ffa860', props: ['epylon', 'ebench', 'duffel'], on: ['egadget', 'eclock', 'texturepad'], xeno: 1 },
  works: { top: 'deck:#b0b4b8', body: '#5a6068:hull', wall: 'paintmetal:#8a9098', mood: 'cockpit', light: '#ffc890', props: ['locker', 'ubox', 'chamber'], on: ['toolbox', 'meter'], hazard: 1, console: 1 },
};

/** A workbench whose top is at y = 0, `w` wide. Returns stage options. */
export function bench(k, theme, w = 4, o = {}) {
  const L = BENCH[theme] || BENCH.bench, r = rng(theme.length * 7 + (o.seed || 0)), W = Math.max(w + 1.6, 4.4), D = o.d || 1.5, back = -D / 2 - 1.6;
  // the bench itself
  k.box(L.top, 0, -0.07, 0, W, 0.07, D, { ao: false });
  k.box(L.body, 0, -1, -0.05, W - 0.2, 0.93, D - 0.2);
  // drawers along the front
  if (!L.xeno) for (let x = -W / 2 + 0.55; x < W / 2 - 0.4; x += 0.9) for (let j = 0; j < 2; j++) { k.box(L.body, x, -0.5 - j * 0.4, D / 2 - 0.15, 0.82, 0.34, 0.03); k.box('#8c9298:steel', x, -0.36 - j * 0.4, D / 2 - 0.125, 0.3, 0.025, 0.03); }
  if (k.detail) { const Dc = new Decals(); for (let i = 0; i < 4; i++) Dc.ground(r.pick(L.hazard ? ['scuff', 'stain', 'scorch'] : ['scuff', 'stain']), r.r(-W / 2 + 0.5, W / 2 - 0.5), 0, r.r(-0.3, 0.3), r.r(0.6, 1.1), r() * 6, { a: L.hazard ? 0.4 : 0.18, lift: 0.003 }); Dc.build(k); }
  k.box('#8c9298:steel', 0, -0.1, D / 2 - 0.01, W + 0.02, 0.05, 0.04);
  if (L.console) { k.box(`glow:${L.light}:1.6`, 0, -0.12, D / 2 - 0.12, W - 0.4, 0.02, 0.02); for (let x = -W / 2 + 0.5; x < W / 2 - 0.3; x += 0.9) k.mat('switches', x, D / 2 - 0.14, 0.5, 0.18, 0.004); }
  if (L.hazard) k.mat('hazard', 0, D / 2 - 0.08, W - 0.1, 0.1, 0.004);
  // the room behind
  k.box(L.xeno ? '#5e5650:xeno' : theme === 'drive' ? 'concrete' : 'rubber', 0, -1.3, 0, 20, 0.3, 14, { ao: false });
  if (L.xeno) {
    for (let i = -8; i <= 8; i++) for (let j = 0; j < 6; j++) k.add(r.pick(['#7a6650:xeno', '#6a5c50:xeno', '#8a7a66:xeno', '#5e5650:xeno']), new THREE.CylinderGeometry(0.56, 0.6, 0.2 + r() * 0.15, 6).rotateX(PI / 2), { x: i * 1.05 + (j % 2) * 0.52, y: -0.8 + j * 0.91, z: back - 0.3, ao: false });
    k.box('#3a322c:xeno', 0, -1, back - 0.5, 20, 8, 0.2);
    k.lamp(-2.5, 1.5, back + 1, '#ff9040', 6, 7); k.lamp(2.5, 1.8, back + 1, '#ffb070', 5, 7);
    glowPool(k, 0, 1, back, 8, 4, '#ff8030', 0.25, { upright: true });
  } else {
    k.box(L.wall, 0, -1, back - 0.2, 20, 8, 0.3);
    if (!L.dim && !L.hazard) { k.box('#8c9298:hull', 0, -0.1, back - 0.03, 20, 0.08, 0.06); k.box('#8c9298:hull', 0, -1, back - 0.02, 20, 0.2, 0.08); }
    for (let x = -8.75; x <= 8.8; x += 1.75) k.box('#8c9298:hull', x, -1, back, 0.14, 8, 0.14);
    k.box('#8c9298:hull', 0, 2.3, back + 0.05, 20, 0.16, 0.2);
    if (!L.dim) k.box(`glow:${L.light}:2`, 0, 2.2, back + 0.08, 14, 0.06, 0.08);
    pipes(k, [-8, 2.6, back + 0.1], [8, 2.6, back + 0.1], 3);
    if (L.board) { k.box('#f0f0ec:gloss', 0, 0.1, back - 0.03, 4.4, 1.8, 0.04); k.pic(L.board, -1.05, 0.2, back, 2.1, 1.58); k.pic('notes', 1.1, 0.3, back, 1.8, 1.35); }
    (L.screens || []).forEach((s, i, a) => screen(k, s, (i - (a.length - 1) / 2) * 1.75 + (a.length % 2 ? 0.875 : 0), 1.35, back + 0.02, 1.4, 0, { k: 1.0 }));
    if (!L.board && !L.dim) for (const s of [-1, 1]) { k.pic(s < 0 ? 'panelwall' : 'vent', s * 4.375 + (L.screens?.length % 2 ? 0.875 : 0), 0.6, back - 0.04, 1.0, 0.8); }
    k.lamp(0, 2, back + 0.8, L.light, L.dim ? 3 : 5, 8);
  }
  // equipment flanking the work
  L.props.forEach((p, i) => { const s = i % 2 ? 1 : -1; k.put(p, s * (Math.max(W / 2 + 0.3, 2.6) + (i >> 1) * 1.4), -1, back + 0.55, -s * 0.3); });
  if (o.clutter !== false) L.on.forEach((p, i) => { const s = i % 2 ? 1 : -1; if (s > 0 && o.clutter === 'left') return; k.put(p, s * (W / 2 - 0.35 - (i >> 1) * 0.1), 0, (i >> 1) ? 0.3 : -0.42, -s * (p === 'chem' ? 1.4 : 0.5) + r.r(-0.2, 0.2), p === 'chem' ? 0.7 : 1); });
  if (!L.xeno) cable(k, [[-W / 2 + 0.2, 0.01, -0.5], [-W / 2 - 0.3, -0.5, -0.6], [-W / 2 - 0.2, -0.98, -1.2], [-W / 2, -0.98, back + 0.2]], 0.015);
  if (!L.dim && k.detail) { const s = shaft(1.4, 3.4, L.light, 0.035); s.position.set(0.3, 3.3, -0.2); k.root.add(s); }
  return { mood: o.mood || L.mood, r: Math.max(3, W / 2 + 0.5), theme: L.xeno ? 'tunnel' : theme === 'drive' ? 'works' : 'ship', clear: W / 2 + 0.6, fog: [9, 26], dofK: 1.6, weather: 'motes', keyI: L.dim ? 5 : 3, key: L.dim ? '#ff9070' : '#fff4e8', keyAt: [0.8, 2.4, 2.6], over: { ...(L.dim ? { sunI: 0.8, envI: 0.3 } : { sun: [30, 55] }), ...(theme === 'drive' ? { sunI: 1.7, envI: 0.7 } : {}), ...(o.over || {}) } };
}

/** Open space behind a chart. kind: space | orbit | atmo | blip | dark | venus */
export function cosmos(k, kind = 'space', o = {}) {
  const far = o.far || 1;
  const star = (x, y, z, s = 60, c = '#ffc890') => put(k, halo(s * far, c, 1.5, { rays: 1, core: 1.5 }), x * far, y * far, z * far);
  let over = { sun: [-50, 30], seed: 0.3 };
  if (kind === 'atmo' || kind === 'adrian') {
    const p = put(k, planet(160 * far, 'adrian', V(-0.8, 0.6, 0.3), { hot: kind === 'atmo' ? 0.12 : 0 }), 20 * far, -182 * far, -120 * far);
    k.tick(dt => { p.userData.spin.rotation.y += dt * 0.01; });
    star(-150, 70, -300); over = { sun: [-50, 35], gnd: '#2a5a40', fill: 0.7, rim: [0.4, 0.8, 0.55], seed: 0.6 };
  } else if (kind === 'orbit') {
    put(k, sun(9 * far, '#ffb060', { k: 1.6, halo: 6 }), -48 * far, -22 * far, -70 * far);
    put(k, stream([[-48 * far, -14 * far, -70 * far], [-44 * far, 10 * far, -70 * far], [-14 * far, 18 * far, -70 * far], [30 * far, 12 * far, -70 * far]], 0.8 * far, 4 * far, '#ff2a18', { a: 0.28 }), 0, 0, 0);
  } else if (kind === 'blip') {
    const b = put(k, blipA(), 70 * far, 30 * far, -320 * far, 1.9, far); b.rotation.z = 0.35; star(-200, 90, -300, 90);
  } else if (kind === 'venus') {
    put(k, planet(60 * far, 'venus', V(-1, 0.3, 0.4)), 70 * far, -40 * far, -150 * far);
    put(k, stream([[-120 * far, 60 * far, -90 * far], [-40 * far, 20 * far, -80 * far], [10 * far, -5 * far, -100 * far], [40 * far, -20 * far, -120 * far]], 30 * far, 12 * far, '#ff3020', { a: 0.35 }), 0, 0, 0);
    star(-200, 90, -300, 120);
  } else if (kind !== 'dark') star(-180, 80, -300, 80);
  if (kind === 'dark') over = { sun: [-40, 30], sunI: o.lit ?? 1.8, sunC: '#90a8e0', envI: 0.25, fill: 0.7, sky: '#405080', key: 0.5 };
  return { mood: kind === 'dark' ? 'void' : 'space', open: true, over: { ...over, ...(o.over || {}) }, r: o.r || 12, reach: 2000 * far, key: false, fog: [2000, 4000] };
}

const NOISE2 = `
float h2(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm2(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * n2(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s / 0.94; }`;

/**
 * A flat field of drifting, glowing matter: what a microscope or an infrared scope sees.
 * o.view: [w, h] of the part in play, around which the light falls off.
 */
export function field(w, h, o = {}) {
  const [vw, vh] = o.view || [w / 3, h / 3];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
    uniforms: { uA: { value: new THREE.Color(o.a || '#1c4a48') }, uB: { value: new THREE.Color(o.b || '#06141a') }, uC: { value: new THREE.Color(o.c || '#40a080') }, uTime: atmos.uTime,
      uP: { value: new THREE.Vector4(o.grid || 0, o.flow ?? 0.01, o.scan || 0, o.vig ?? 1) }, uS: { value: new THREE.Vector2(w, h) }, uV: { value: new THREE.Vector2(vw / 2, vh / 2) },
      uQ: { value: new THREE.Vector4(o.k ?? 1, o.scale ?? 0.25, o.grain ?? 0.3, o.bokeh || 0) } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uA, uB, uC; uniform vec4 uP, uQ; uniform vec2 uS, uV; uniform float uTime; varying vec2 vU; ${NOISE2}
void main(){ vec2 p = (vU - 0.5) * uS; float t = uTime * uP.y * 4.0; vec2 q = p * uQ.y;
  vec2 w = vec2(fbm2(q + vec2(t, 0.0)), fbm2(q + vec2(5.2, 1.3) - t * 0.7));
  float n = fbm2(q * 1.3 + w * 1.6 + vec2(0.0, t * 0.5));
  vec3 c = mix(uB, uA, smoothstep(0.2, 0.85, n)) + uC * smoothstep(0.5, 0.95, n) * uQ.z;
  if (uQ.w > 0.0) for (int i = 0; i < 2; i++) { // out-of-focus motes
    vec2 g = p * (0.7 + float(i) * 0.6) + vec2(t * (1.0 + float(i)), float(i) * 7.0), id = floor(g), f = fract(g) - 0.5;
    float r = h2(id + float(i) * 13.0); vec2 o = (vec2(h2(id + 3.1), h2(id + 7.7)) - 0.5) * 0.5;
    float d = length(f - o), rad = 0.08 + r * 0.14;
    c += uC * uQ.w * step(0.55, r) * (smoothstep(rad, rad * 0.6, d) * 0.5 + smoothstep(0.03, 0.0, abs(d - rad)) * 0.5) * (0.4 + 0.6 * h2(id + 1.7));
  }
  if (uP.x > 0.0) { vec2 g = abs(fract(p / uP.x) - 0.5), g2 = abs(fract(p / (uP.x * 5.0)) - 0.5); c += uC * (smoothstep(0.488, 0.5, max(g.x, g.y)) * 0.12 + smoothstep(0.496, 0.5, max(g2.x, g2.y)) * 0.2); }
  c *= 1.0 - uP.z * (0.5 + 0.5 * sin(p.y * 40.0));
  c += uC * uP.z * 0.25 * smoothstep(0.08, 0.0, abs(fract(p.y * 0.08 - uTime * 0.08) - 0.5));
  vec2 v = p / uV; float e = length(v * vec2(0.85, 0.95));
  c *= mix(1.0, 0.12 + 0.88 * smoothstep(1.7, 0.45, e), uP.w);
  gl_FragColor = vec4(c * uQ.x, 1.0); }` }));
  return own(null, m);
}

/** A soft translucent chart grid. */
export function chart(w, h, step, col = '#3a6aa8', a = 0.35) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(a) }, uS: { value: new THREE.Vector3(w, h, step) } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 uC, uS; varying vec2 vU; void main(){ vec2 p = vU * uS.xy, g = abs(fract(p / uS.z + 0.5) - 0.5) * uS.z, fw = fwidth(p);
  vec2 l = 1.0 - smoothstep(fw * 0.3, fw * 1.4, g); vec2 e = min(p, uS.xy - p); float edge = 1.0 - smoothstep(0.0, 0.08, min(e.x, e.y));
  gl_FragColor = vec4(uC * (max(l.x, l.y) * 0.6 + edge * 1.5 + 0.06), 1.0); }` }));
  m.renderOrder = 2; return own(null, m);
}

/** A straight line between two points that can be moved. */
export function rod(col, r = 0.02) {
  const g = build(b => { const m = b.cyl(col, 0, 0, 0, r, 1, r, 6); m.castShadow = false; });
  const up = V(0, 1, 0), d = V(0, 0, 0);
  g.userData.set = (a, b) => { d.subVectors(b, a); const L = d.length(); g.visible = L > 1e-3; if (!g.visible) return; g.position.addVectors(a, b).multiplyScalar(0.5); g.scale.set(1, L, 1); g.quaternion.setFromUnitVectors(up, d.divideScalar(L)); };
  return g;
}

/** A burst ring that expands once and goes. */
export function ping(v, at, col, r = 0.6, up = false, dur = 0.6) {
  if (v.g.quick) return;
  const m = v.add(marker(r, col, { up, kind: 0, a: 1.5, w: 0.1 })); m.position.copy(at); if (up) m.rotation.y = v.cam.yaw || 0;
  v.tween(dur, t => { m.scale.setScalar(r * (0.3 + t)); m.userData.U.uA.value = 1.6 * (1 - t); }, () => { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); });
}

export function drift(k, names, n, box, seed = 1) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) adrift(k, model(names[i % names.length]), r.r(box[0], box[1]), r.r(box[2], box[3]), r.r(box[4], box[5]), { a: 0.15, sp: r.r(0.1, 0.4), ph: i * 1.7 });
}
export { TAU };
