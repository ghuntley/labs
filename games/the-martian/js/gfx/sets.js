// Interiors assembled from the prop kits and dressed with clutter, decals and fittings.
import * as THREE from './three.js';
import { model, prop, tex, KIT, instance } from './assets.js';
import { std, TIER } from './shade.js';
import { surf, block, curved, bedHeight, TRACE, painted, loadFinish } from './relief.js';
import { bevelBox, Batch } from './shapes.js';
import { Decals, loadDecals } from './decals.js';
import { Clutter, loadClutter, footprints, floorOcclusion } from './dress.js';
import { rng } from '../../core/util.js';
import { HAB_IN, blocked } from '../../core/world.js';
export { surf };

const PI = Math.PI;
const kits = {};
export async function need(names) { await Promise.all(names.map(async (n) => (kits[n] = await model(n)))); }
export const kit = (n) => kits[n];
export function P(name, x = 0, y = 0, z = 0, yaw = 0, parent) {
  const m = prop(kits[KIT[name]], name); m.position.set(x, y, z); m.rotation.y = yaw; parent?.add(m); return m;
}

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
// Boxes get softened edges; materials with deep relief get a carved block instead.
function box(g, w, h, d, x, y, z, mat, ry = 0) {
  const geo = mat.userData.relief?.shape === 'box' ? block(w, h, d, x * 0.37 + z * 0.11) : mat.userData.lamp ? new THREE.BoxGeometry(w, h, d) : bevelBox(w, h, d, Math.min(0.012, Math.min(w, h, d) * 0.25));
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; g.add(m); return m;
}
function plane(g, w, h, x, y, z, mat, rx = 0, ry = 0, world = true) {
  const geo = new THREE.PlaneGeometry(w, h);
  if (world) { const uv = geo.attributes.uv; for (let i = 0; i < 4; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * h); }
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, 0, 'YXZ'); m.receiveShadow = true; g.add(m); return m;
}
// Light fittings and displays: an emissive surface behind glass or a diffuser.
const emis = (c, k = 2, map) => { const m = std({ color: 0x050505, emissive: c, emissiveIntensity: k, emissiveMap: map || null, roughness: map ? 0.55 : 0.5, metalness: 0 }); m.userData.lamp = true; return m; };
// Painted distance beyond a window.
const backdrop = (c, k, map) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), map: map || null, fog: false });
// Painted or bare metal with smudges, scratches and worn edges.
const flats = new Map();
const flat = (c, r = 0.6, m = 0) => { const key = [c, r, m].join(); if (!flats.has(key)) flats.set(key, painted(c, r, m)); return flats.get(key); };
function light(g, c, i, x, y, z, d = 12) { const l = new THREE.PointLight(c, i, d, 1.6); l.position.set(x, y, z); g.add(l); return l; }

// ---------------------------------------------------------------- screens
const screens = {};
async function screenTex(kind) {
  if (screens[kind]) return screens[kind];
  const img = kind === 'map' ? (await tex('map.webp')).image : kind === 'mars' ? (await tex('mars.webp')).image : kind === 'earth' ? (await tex('earth.webp')).image : null;
  const R = rng(kind);
  return (screens[kind] = canvasTex(1024, 640, (g, w, h) => {
    g.fillStyle = '#050b14'; g.fillRect(0, 0, w, h);
    if (img) { g.globalAlpha = 0.9; g.drawImage(img, 0, 40, w, h - 40); g.globalAlpha = 1; }
    g.strokeStyle = 'rgba(120,200,255,0.18)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 40); g.lineTo(x, h); g.stroke(); }
    for (let y = 40; y < h; y += 60) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    g.fillStyle = '#0d2238'; g.fillRect(0, 0, w, 40); g.fillStyle = '#9fd8ff'; g.font = '600 22px monospace';
    g.fillText({ map: 'ARES 3  //  SURFACE TRACK', mars: 'MARS ORBITAL SURVEY', earth: 'HERMES  //  GROUND TRACK', tele: 'TELEMETRY', orbit: 'TRAJECTORY', news: 'THE WATNEY REPORT', chat: '[11:18] JPL: MARK, THIS IS VENKAT KAPOOR' }[kind] || kind, 16, 28);
    g.strokeStyle = '#ffb347'; g.lineWidth = 4;
    if (kind === 'earth' || kind === 'mars') { g.beginPath(); for (let x = 0; x <= w; x += 8) g.lineTo(x, 340 + Math.sin(x / 160) * 160); g.stroke(); g.fillStyle = '#fff'; g.beginPath(); g.arc(600, 340 + Math.sin(600 / 160) * 160, 9, 0, 7); g.fill(); }
    if (kind === 'map') { g.beginPath(); g.arc(0.18 * w, 40 + 0.142 * 600, 16, 0, 7); g.stroke(); }
    if (kind === 'orbit') { g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(512, 340, 18, 0, 7); g.fill(); [[150, '#5ab0ff'], [230, '#ff7a4a']].forEach(([r, c]) => { g.strokeStyle = c; g.lineWidth = 2; g.beginPath(); g.arc(512, 340, r, 0, 7); g.stroke(); g.fillStyle = c; g.beginPath(); g.arc(512 + r * 0.8, 340 - r * 0.6, 10, 0, 7); g.fill(); }); g.strokeStyle = '#fff'; g.setLineDash([10, 8]); g.beginPath(); g.ellipse(480, 320, 200, 160, 0.5, 0, 4); g.stroke(); g.setLineDash([]); }
    if (kind === 'tele') for (let i = 0; i < 6; i++) { const x = 30 + (i % 3) * 330, y = 70 + ((i / 3) | 0) * 280; g.strokeStyle = '#2a5a80'; g.lineWidth = 2; g.strokeRect(x, y, 300, 250); g.strokeStyle = ['#5f5', '#5cf', '#fb4'][i % 3]; g.beginPath(); let v = 0; for (let k = 0; k < 280; k += 6) { v = v * 0.9 + (R() - 0.5) * 30; g.lineTo(x + 10 + k, y + 130 + v); } g.stroke(); g.fillStyle = '#9fd8ff'; g.font = '18px monospace'; g.fillText(['O2', 'CABIN P', 'PWR', 'TEMP', 'ΔV', 'COMM'][i] + '  ' + (R() * 100).toFixed(1), x + 10, y + 26); }
    if (kind === 'news') { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a0d08'); gr.addColorStop(1, '#0a1838'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const rg = g.createRadialGradient(700, 260, 20, 740, 300, 220); rg.addColorStop(0, '#e08a50'); rg.addColorStop(1, '#5a1c0c'); g.fillStyle = rg; g.beginPath(); g.arc(740, 300, 210, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = '700 64px sans-serif'; g.fillText('THE WATNEY', 50, 290); g.fillText('REPORT', 50, 360); g.fillStyle = '#c22'; g.fillRect(0, 540, w, 60); g.fillStyle = '#fff'; g.font = '600 30px sans-serif'; g.fillText('LIVE  •  SPECIAL COVERAGE', 40, 580); }
    if (kind === 'chat') { g.fillStyle = '#7f7'; g.font = '26px monospace'; for (let i = 0; i < 14; i++) g.fillText(`[${11 + (i >> 2)}:${String((i * 13) % 60).padStart(2, '0')}] ${i % 2 ? 'WATNEY' : 'JPL'}: ` + '='.repeat(8 + ((R() * 30) | 0)), 20, 90 + i * 38); }
  }));
}
async function screen(g, kind, w, h, x, y, z, ry = 0, k = 1.3) { return plane(g, w, h, x, y, z, emis(0xffffff, k, await screenTex(kind)), 0, ry, false); }

// A rectangular room. win: the back wall (-z) has windows.
async function room(g, o, { w, d, h, floor = 'carpet', wall = 'plaster', wallC = 0xbfb8ac, floorC = 0x8a8a90, ceil = 'ceiling', win, view = 'day', panels = true, panelK = 2.5, grime = 0.15, bays = 0, door = true }) {
  const [fm, wm, cm] = await Promise.all([surf(floor, { color: floorC, grime: grime * 0.5 }), surf(wall, { color: wallC, grime }), surf(ceil, { color: 0xd0d0d0 })]);
  o.room = [w / 2, h, d / 2]; o.size = { w, d, h };
  plane(g, w, d, 0, 0, 0, fm, -PI / 2); plane(g, w, d, 0, h, 0, cm, PI / 2);
  plane(g, w, h, 0, h / 2, d / 2, wm, 0, PI); plane(g, d, h, -w / 2, h / 2, 0, wm, 0, PI / 2); plane(g, d, h, w / 2, h / 2, 0, wm, 0, -PI / 2);
  const trim = flat(0x2a2c30, 0.4, 0.6), B = o.batch;
  if (win) {
    box(g, w, 0.8, 0.2, 0, 0.4, -d / 2, wm); box(g, w, 0.5, 0.2, 0, h - 0.25, -d / 2, wm);
    B.box(flat(0x8a8680, 0.35), w, 0.04, 0.34, 0, 0.82, -d / 2 + 0.05);
    const vt = await tex(`e/view_${view}.webp`);
    plane(g, w * 2.4, w * 1.2, 0, h / 2 + 0.6, -d / 2 - 5, backdrop(0xffffff, view === 'night' ? 1.3 : view === 'dusk' ? 1.5 : 2.2, vt), 0, 0, false);
    // side returns hide the gap between the wall and the view
    for (const s of [-1, 1]) plane(g, 5, w, s * w * 1.19, h / 2, -d / 2 - 2.5, backdrop(0x202428, 1), 0, -s * PI / 2, false);
    plane(g, w * 2.4, 5, 0, h / 2 + 0.6 - w * 0.6, -d / 2 - 2.5, backdrop(0x202428, 1), -PI / 2, 0, false);
    for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.round(w / 1.6)) B.box(trim, 0.08, h, 0.12, x, h / 2, -d / 2);
    B.box(trim, w, 0.06, 0.1, 0, 2.3, -d / 2);
    // the wall around the window blocks the sun, so light enters only through the glass
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(w + 30, 30), SHADOW_ONLY); sh.position.set(0, h + 15, -d / 2); sh.castShadow = true; g.add(sh);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 30), SHADOW_ONLY); m.position.set(s * (w / 2 + 7.5), 0, -d / 2); m.castShadow = true; g.add(m); }
    const roof = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(PI / 2), SHADOW_ONLY); roof.position.y = h + 0.05; roof.castShadow = true; g.add(roof);
    if (view === 'day') { const slat = flat(0xcfcfcf, 0.5); for (let y = h - 0.55; y > h - 1.3; y -= 0.07) B.add(new THREE.BoxGeometry(w, 0.012, 0.06), slat, 0, y, -d / 2 + 0.12, 0, 0.5); }
    o.shafts = view === 'day' ? 0.02 : view === 'dusk' ? 0.025 : 0.004;
    if (view !== 'night') o.window = [-w / 2 + 0.2, w / 2 - 0.2, 0.85, h - 0.5, -d / 2];
  } else plane(g, w, h, 0, h / 2, -d / 2, wm);
  B.box(trim, w, 0.12, 0.04, 0, 0.06, d / 2 - 0.02); B.box(trim, 0.04, 0.12, d, -w / 2 + 0.02, 0.06, 0); B.box(trim, 0.04, 0.12, d, w / 2 - 0.02, 0.06, 0);
  if (!win) B.box(trim, w, 0.12, 0.04, 0, 0.06, -d / 2 + 0.02);
  // cornice
  const cor = flat(0x9a9a98, 0.6);
  for (const s of [-1, 1]) { B.box(cor, w, 0.08, 0.06, 0, h - 0.04, s * (d / 2 - 0.03)); B.box(cor, 0.06, 0.08, d, s * (w / 2 - 0.03), h - 0.04, 0); }
  // pilasters break up long walls
  if (bays) {
    const pm = flat(new THREE.Color(wallC).multiplyScalar(0.55).getHex(), 0.5, 0.2), n = Math.round(d / bays);
    for (let i = 1; i < n; i++) for (const s of [-1, 1]) { const z = -d / 2 + (i * d) / n; B.box(pm, 0.16, h, 0.3, s * (w / 2 - 0.08), h / 2, z); o.keep.push({ x: s * (w / 2), z, r: 0.3 }); }
    for (let i = 1; i < n; i++) B.box(pm, w, 0.18, 0.24, 0, h - 0.09, -d / 2 + (i * d) / n);
  }
  if (door) { // on the front wall, behind the usual camera
    const x = w / 2 - 1.4, z = d / 2;
    B.box(flat(0x5a4636, 0.5), 1.0, 2.1, 0.05, x, 1.05, z - 0.03); B.box(trim, 1.14, 0.07, 0.09, x, 2.13, z - 0.04);
    for (const s of [-1, 1]) B.box(trim, 0.07, 2.13, 0.09, x + s * 0.535, 1.065, z - 0.04);
    B.box(flat(0xaaaaaa, 0.3, 1), 0.14, 0.025, 0.05, x - 0.36, 1.02, z - 0.09);
    o.decals.add('exit', x, 2.4, z - 0.01, 0.5, 0.5, { yaw: PI }); o.keep.push({ x, z: z - 0.5, r: 0.9 });
  }
  if (panels) {
    const pm = emis(0xfff4e6, panelK), fr = flat(0xb0b0b0, 0.4, 0.5);
    for (let x = -w / 2 + 1.5; x < w / 2 - 0.5; x += 2.5) for (let z = -d / 2 + 1.5; z < d / 2 - 0.5; z += 2.5) { B.add(new THREE.PlaneGeometry(1.2, 0.6), pm, x, h - 0.03, z, 0, PI / 2); B.box(fr, 1.28, 0.03, 0.68, x, h - 0.012, z); }
  }
}
// A sunlit planet below the ship and stars above it, seen through a window that faces -X.
function outside(planet, stars, clouds) {
  return new THREE.ShaderMaterial({
    uniforms: { tP: { value: planet }, tS: { value: stars }, tC: { value: clouds || planet }, uE: { value: clouds ? 1 : 0 } },
    vertexShader: 'varying vec3 vW; void main(){ vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); }',
    fragmentShader: `uniform sampler2D tP, tS, tC; uniform float uE; varying vec3 vW;
      vec2 sph(vec3 n){ return vec2(atan(n.z, -n.x) / 6.2832 + 0.5, asin(clamp(n.y, -1.0, 1.0)) / 3.1416 + 0.5); }
      void main(){
        vec3 d = normalize(vW - cameraPosition);
        vec3 c = max(textureLod(tS, sph(d), 0.0).rgb - 0.02, 0.0) * 0.8;
        // low orbit: the horizon runs level through every window from anywhere in the room
        float R = 100.0, A = 1.1; vec3 o = normalize(vec3(0.24, 1.0, 0.0)) * 102.6;
        float b = dot(o, d), h = b * b - (dot(o, o) - R * R), miss = length(o - d * b);
        vec3 L = normalize(vec3(0.35, 0.8, 0.5)), atmo = uE > 0.5 ? vec3(0.25, 0.5, 1.0) : vec3(0.9, 0.5, 0.3);
        if (h > 0.0 && b < 0.0) {
          vec3 n = normalize(o + d * (-b - sqrt(h)));
          vec2 q = vec2(n.z * 2.2, n.x * 2.6);
          vec2 uv = uE > 0.5 ? vec2(0.55, 0.62) + q * vec2(0.3, 0.6) : q;
          vec3 alb = textureLod(tP, uv, 1.0).rgb;
          if (uE > 0.5) alb = mix(alb * 1.3, vec3(0.85), smoothstep(0.2, 0.95, textureLod(tC, uv, 0.0).r) * 0.8);
          float l = 0.35 + 0.65 * smoothstep(-0.1, 0.7, dot(n, L));
          float rim = 1.0 - max(dot(n, -d), 0.0); rim *= rim * rim;
          c = mix(alb * l * (uE > 0.5 ? 1.3 : 1.6), atmo * l * 1.3, clamp(rim * rim * 0.9 + 0.05, 0.0, 1.0));
        } else if (b < 0.0 && miss < R + A) { float k = clamp(1.0 - (miss - R) / A, 0.0, 1.0); c += atmo * k * k * k * 1.3; }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
}
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide });

// A point on a room wall: side n (-z), s, e (+x), w; u runs along the wall. Returns [x, z, yaw facing in].
function onWall(o, side, u, off = 0.006) {
  const { w, d } = o.size;
  return { n: [u, -d / 2 + off, 0], s: [u, d / 2 - off, PI], w: [-w / 2 + off, u, PI / 2], e: [w / 2 - off, u, -PI / 2] }[side];
}
const wallDecal = (o, name, side, u, y, s, opt = {}) => { const [x, z, yaw] = onWall(o, side, u, opt.off); o.decals.add(name, x, y, z, s, opt.h ?? s, { yaw, ...opt }); };
const wallItem = (o, name, side, u, y, off = 0) => { const [x, z, yaw] = onWall(o, side, u, off); o.clutter.put(name, x, y, z, yaw); };
// A framed picture.
function picture(o, name, side, u, y, off = 0) { wallItem(o, 'frame', side, u, y, off); wallDecal(o, name, side, u, y, 0.74, { h: 0.5, off: off + 0.048 }); }
function scuffFloor(o, n, kinds = ['stain', 'scuffs'], a = 0.5, area) {
  const R = o.clutter.R, [hw, hd] = area || [o.size.w / 2 - 0.5, o.size.d / 2 - 0.5];
  for (let i = 0; i < n; i++) o.decals.floor(kinds[i % kinds.length], (R() * 2 - 1) * hw, (R() * 2 - 1) * hd, 0.8 + R() * 1.4, undefined, { yaw: R() * 6.28, a: a * (0.5 + R() * 0.5) });
}

const spot = (x, z, yaw, anim = 'idle', y = 0) => ({ x, z, yaw, anim, y });
const ring = (n, cx, cz, r, a0 = 0, arc = PI * 2) => Array.from({ length: n }, (_, i) => { const a = a0 + (arc * (i + 0.5)) / n; return spot(cx + Math.sin(a) * r, cz + Math.cos(a) * r, a + PI); });

// ---------------------------------------------------------------- builders
const BUILD = {
  async hab(S, g, o, q) {
    await need(['habkit', 'farmkit', 'tools']);
    const look = S.look, { r, h } = HAB_IN, C = o.clutter, D = o.decals, B = o.batch;
    const L = { day: [0xfff0e0, 1, 0.9], dawn: [0xffd8b0, 0.8, 0.6], dusk: [0xffb080, 0.6, 0.5], night: [0x8098ff, 0.35, 0.05], humid: [0xffe8c8, 1, 0.9], alarm: [0xff3020, 0.7, 0.3], cold: [0x90b8ff, 0.6, 0.5] }[look] || [0xffffff, 1, 1];
    const prof = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * PI * 0.5; prof.push(new THREE.Vector2(Math.max(0.01, (r + 0.3) * Math.cos(a) ** 0.6), h * Math.sin(a) ** 1.1 - 0.02)); }
    const domeR = (y) => { for (let i = 1; i < prof.length; i++) if (prof[i].y >= y) { const t = (y - prof[i - 1].y) / (prof[i].y - prof[i - 1].y); return prof[i - 1].x + (prof[i].x - prof[i - 1].x) * t; } return 0; };
    const dome = new THREE.LatheGeometry(prof, 64); const pos = dome.attributes.position, uv = dome.attributes.uv;
    const arc = [0]; for (let i = 1; i < prof.length; i++) arc.push(arc[i - 1] + prof[i].distanceTo(prof[i - 1]));
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), a = Math.atan2(x, z);
      let k = 1 + 0.012 * Math.sin(a * 16); if (S.st.has('lopsided') || S.st.has('depress')) k -= 0.12 * Math.max(0, Math.cos(a - 1.29)) * Math.min(1, y / 2);
      pos.setXYZ(i, x * k, y, z * k); uv.setXY(i, uv.getX(i) * 36, arc[i % prof.length]);
    }
    dome.computeVertexNormals(); curved(dome, 0);
    // sunlight filters through the pressure fabric
    const dmat = await surf('canvas', { color: 0xd8d2c8, side: THREE.BackSide, emit: 0xffb080, emitI: 0.25, shape: 'curve', sss: 0.5, trans: 0.4, scatter: [1, 0.75, 0.55], grime: 0.2, grimeCol: 0x6a3a20 });
    dmat.emissiveIntensity = 0.22 * L[2];
    const dmesh = new THREE.Mesh(dome, dmat); dmesh.receiveShadow = true; g.add(dmesh);
    const rib = flat(0x8c8c88, 0.4, 0.7);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * PI * 2 + 0.26; const pts = prof.slice(0, 15).map((p) => new THREE.Vector3(Math.sin(a) * p.x * 0.985, p.y, Math.cos(a) * p.x * 0.985)); B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.035, 6), rib); }
    for (const y of [2.75, 3.7]) B.add(new THREE.TorusGeometry(domeR(y) * 0.985, 0.025, 5, 64).rotateX(PI / 2), rib, 0, y, 0);
    // kick plate around the foot of the wall
    const kick = new THREE.CylinderGeometry(r + 0.22, r + 0.26, 0.5, 64, 1, true); const ku = kick.attributes.uv; for (let i = 0; i < ku.count; i++) ku.setXY(i, ku.getX(i) * 40, ku.getY(i) * 0.5);
    const km = new THREE.Mesh(curved(kick, 0), await surf('wall', { color: 0x9a9894, side: THREE.BackSide, shape: 'curve', grime: 0.5, grimeCol: 0x5a3020 })); km.position.y = 0.25; km.receiveShadow = true; g.add(km);
    const fl = new THREE.CircleGeometry(r + 0.4, 48); const fu = fl.attributes.uv; for (let i = 0; i < fu.count; i++) fu.setXY(i, fu.getX(i) * (r + 0.4) * 2, fu.getY(i) * (r + 0.4) * 2);
    const floor = new THREE.Mesh(fl, await surf('deck', { color: 0xffffff, grime: 0.15, grimeCol: 0x4a2a18, rough: look === 'humid' ? 0.6 : 1 })); floor.rotation.x = -PI / 2; floor.receiveShadow = true; g.add(floor);
    for (const p of S.props) {
      if (p.m === 'patchwall') { const m = plane(g, 2.2, 2.6, p.x, 1.3, p.z, await surf('canvas', { color: 0xb0a898, side: THREE.DoubleSide, sss: 0.5, trans: 0.4 }), 0, p.yaw); for (let i = 0; i < 5; i++) box(m, 2.2, 0.06, 0.02, 0, -1 + i * 0.5, 0.01, flat(0x777777)); continue; }
      if (!KIT[p.m]) continue;
      const m = P(p.m, p.x, p.y || 0, p.z, p.yaw, g); if (p.s) m.scale.setScalar(p.s); if (p.id) o.ids[p.id] = m;
      const at = (lx, lz) => [p.x + lx * Math.cos(p.yaw) + lz * Math.sin(p.yaw), p.z - lx * Math.sin(p.yaw) + lz * Math.cos(p.yaw)];
      if (p.m === 'hatch') {
        const [x, z] = at(0, 0.75); D.strip('hazard', x, 0.004, z, 1.6, 0.22, { yaw: p.yaw, a: 0.8 });
        const [x2, z2] = at(0, 1.6); D.floor('dust', x2, z2, 2.6, 2.6, { yaw: p.yaw, a: 0.55 }); D.floor('scuffs', x2, z2, 1.8, 1.8, { yaw: p.x, a: 0.6 });
        const [x3, z3] = at(0, 0.3); D.add('n03', x3, 0.75, z3, 0.4, 0.4, { yaw: p.yaw, a: 0.8 });
        const [x4, z4] = at(-1.15, 0.2); C.put(p.z > 0 ? 'extinguisher' : 'jerrycan', x4, 0, z4, p.yaw);
      }
      if (p.m === 'tanks') { const [x, z] = at(0, 0.75); D.floor('o2', x, z, 0.7, 0.7, { yaw: p.yaw, a: 0.85 }); }
      if (p.m === 'oxygenator' || p.m === 'regulator') { const [x, z] = at(0, 0.8); D.floor('keepclear', x, z, 1.2, 1.2, { yaw: p.yaw + PI, a: 0.7 }); }
      if (p.m === 'reclaimer') { const [x, z] = at(0.3, 0.8); D.floor('stain', x, z, 1.6, 1.6, { a: 0.6 }); D.floor('grate', x, z, 0.5, 0.5, { yaw: p.yaw }); }
      if (p.m === 'galley') C.on(m, 'hab', 3, { lo: 0.9, hi: 1.0 });
      if (p.m === 'console') C.on(m, 'control', 2, { lo: 0.78, hi: 0.84 });
      if (p.m === 'med') { const [x, z] = at(-0.9, 0.1); C.put('duffel', x, 0, z, p.yaw + 0.3, 0.8); }
    }
    // cables along the wall
    const cab = flat(0x151515, 0.5), cab2 = flat(0x8a3a14, 0.5);
    for (let k = 0; k < 4; k++) { const pts = []; for (let i = 0; i <= 40; i++) { const a = 4.9 + (i / 40) * 3.4; const rr = domeR(2.3 + k * 0.07) - 0.12 - k * 0.02; pts.push(new THREE.Vector3(Math.sin(a) * rr, 2.3 + k * 0.07 - Math.abs(Math.sin(i * 0.8)) * 0.08, Math.cos(a) * rr)); } B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 80, 0.02, 5), k === 3 ? cab2 : cab); }
    // fittings on the wall between the racks
    const onDome = (deg, y, inset = 0.05) => { const a = (deg * PI) / 180, rr = domeR(y) - inset; return [Math.sin(a) * rr, Math.cos(a) * rr, a + PI]; };
    const hang = (name, deg, y) => { const [x, z, yaw] = onDome(deg, y, 0.1); C.put(name, x, y, z, yaw); };
    const stick = (name, deg, y, w, h = w) => { const [x, z, yaw] = onDome(deg, y, 0.12); B.box(flat(0x6a6c70, 0.5, 0.4), w + 0.06, h + 0.06, 0.12, x, y, z, yaw); const [x2, z2] = onDome(deg, y, 0.185); D.add(name, x2, y, z2, w, h, { yaw }); };
    for (const d of [45, 160, 230, 310]) hang('walllamp', d, 2.62);
    for (const d of [15, 105, 255]) hang('vent', d, 2.6);
    for (const d of [133, 187, 284]) hang('pouch', d, 2.5);
    stick('poster', 105, 1.6, 0.6, 0.8); stick('chart', 134, 1.6, 0.6); stick('notes', 186.5, 1.75, 0.45); stick('patch', 46, 1.9, 0.5);
    // farm
    const F = S.farm;
    let inBed = () => false;
    if (F.lvl) {
      const R = rng(5), beds = [[-2.6, -1.6, 1.5], [-0.9, -2.9, 1.3], [-3.2, 0.9, 1.4], [-0.6, 0.2, 2.2], [0.2, 2.6, 1.6], [-2.2, 2.6, 1.3], [1.0, -1.6, 1.2]].slice(0, [0, 1, 4, 7][F.lvl]);
      inBed = (x, z) => beds.some(([bx, bz, br]) => Math.hypot(x - bx, z - bz) < br) && Math.hypot(x, z) < 4.7;
      o.under = (x, z) => Math.max(0, bedHeight(beds, 4.8, x, z) + 0.02);
      const wet = F.grow === 'dead' ? 0x8a7a70 : 0xd8c8c0;
      const soil = await surf('soil', { color: wet, shape: 'bed', beds, lim: 4.8, rough: look === 'humid' ? 0.7 : 1 });
      // a loose cover over the heaps; the traced surface lies inside it
      const cover = TRACE[TIER.n] ? 0.05 : 0, N = 50;
      const geo = new THREE.PlaneGeometry(10.4, 10.4, N, N).rotateX(-PI / 2), ps = geo.attributes.position;
      for (let i = 0; i < ps.count; i++) {
        const x = ps.getX(i), z = ps.getZ(i); let y = bedHeight(beds, 4.8, x, z);
        if (cover) { for (const [a, b] of [[0.2, 0], [-0.2, 0], [0, 0.2], [0, -0.2]]) y = Math.max(y, bedHeight(beds, 4.8, x + a, z + b)); y = y > -0.06 ? Math.max(y, 0) + cover : -0.05; }
        ps.setY(i, Math.max(y, -0.05));
      }
      geo.computeVertexNormals(); const sm = new THREE.Mesh(geo, soil); sm.receiveShadow = true; g.add(sm);
      for (const [bx, bz, br] of beds) for (let i = 0; i < 3; i++) { const a = R() * 6.28; D.floor('dust', bx + Math.cos(a) * (br + 0.25), bz + Math.sin(a) * (br + 0.25), 1.1, 1.1, { yaw: a, a: 0.6, col: 0x806050 }); }
      if (F.grow !== 'none') {
        const kinds = F.grow === 'dead' ? ['dead'] : F.grow === 'sprout' ? ['sprout'] : ['plantA', 'plantB'];
        const use = F.grow === 'field' || F.grow === 'dead' ? beds : beds.slice(0, 2);
        const lists = kinds.map(() => []); const step = 0.62 / Math.sqrt(q.plants);
        for (let x = -4.6; x < 4.6; x += step) for (let z = -4.6; z < 4.6; z += step) {
          const px = x + (R() - 0.5) * 0.3, pz = z + (R() - 0.5) * 0.3;
          if (!inBed(px, pz) || !use.some(([bx, bz, br]) => Math.hypot(px - bx, pz - bz) < br) || blocked(px, pz, 0.25, S.shapes)) continue;
          if (Math.abs(px) < 0.45 && pz > 1.5) continue; // path from the airlock
          lists[(R() * kinds.length) | 0].push([px, pz, R() * 6.28, 0.8 + R() * 0.5]);
        }
        const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
        kinds.forEach((k, i) => {
          if (!lists[i].length) return;
          const im = new THREE.InstancedMesh(kits.farmkit.parts[k].geo, kits.farmkit.mat, lists[i].length);
          lists[i].forEach(([x, z, a, s], j) => im.setMatrixAt(j, M.compose(new THREE.Vector3(x, 0.08, z), Q.setFromAxisAngle(up, a), new THREE.Vector3(s, s, s))));
          im.castShadow = q.detail > 0; im.receiveShadow = true; g.add(im);
        });
        if (F.grow === 'field') { const t = o.ids.table2; if (t) { box(g, 1.7, 0.12, 0.8, t.position.x, 0.98, t.position.z, await surf('soil', { color: wet, shape: 'box', depth: 0.7 }), t.rotation.y); for (let i = 0; i < 4; i++) { const m = P('plantB', -0.6 + i * 0.4, 1.0, 0, i); m.position.applyAxisAngle(up, t.rotation.y).add(t.position); m.scale.setScalar(0.7); g.add(m); } } }
      }
    }
    // lived-in disorder, kept off the paths
    const gone = S.st.has('gone') || o.beat.id === '21.farewell';
    if (!S.props.some((p) => p.m === 'sojourner') && o.beat.fx !== 'purge') C.on(o.ids.lab, 'lab', gone ? 1 : 8, { lo: 0.9, hi: 0.95 });
    if (F.grow !== 'field') C.on(o.ids.table2, F.lvl ? 'bench' : 'hab', gone ? 1 : 6, { lo: 0.9, hi: 0.95 });
    const keep = [{ test: (x, z, rr) => blocked(x, z, rr + 0.05, S.shapes) || inBed(x, z) }, ...Object.values(S.anchors).map((a) => ({ x: a.x, z: a.z, r: 0.5 })), { test: (x, z) => [0, 120, 240].some((d) => { const a = (d * PI) / 180; return Math.hypot(x - Math.sin(a) * 5.2, z - Math.cos(a) * 5.2) < 1.5; }) }];
    if (!gone) C.around(5.5, 'habFloor', 9, keep);
    scuffFloor(o, 8, ['scuffs', 'stain', 'dust'], 0.4, [3.5, 3.5]);
    if (S.st.has('blast') || o.beat.fx === 'purge') D.floor('scorch', 1.5, 0.5, 4, 4, { a: 0.8 });
    o.circle = r + 0.2; o.room = [6, 4.2, 6]; o.floorCol = F.lvl ? 0x6a4a38 : 0x55504c;
    const k = L[1];
    o.key = { col: L[0], i: 1.6 * k, dir: [0.3, 1, 0.25], size: 8 };
    o.amb = [L[0], 0x403830, 0.9 * k];
    o.lights = [light(g, L[0], 9 * k, 0, 2.9, 0, 14), light(g, 0x60a0ff, 3, 4.2, 1.5, 0.2, 5), light(g, 0xffc890, 4 * k, -3.5, 2, -2.5, 7)];
    if (look === 'alarm') o.tick = (t, v) => { const p = 0.7 + (Math.max(0, Math.sin(t * 5)) * 0.6 - 0.3) * (v?.opts.flash ?? 1); o.lights[0].intensity = 14 * p; };
    if (look === 'humid') { o.fog = [0.25, 0.22, 0.2, 0.05]; o.shafts = 0.012; o.glow = 0.005; }
    if (look === 'cold') o.fog = [0.1, 0.14, 0.2, 0.03];
    o.env = look === 'alarm' ? 'red' : 'warm'; o.envI = 0.5 * k + 0.1;
    o.spots = S.spots.map((s, i) => spot(s.x, s.z, Math.atan2(-0.2 - s.x, 0.3 - s.z) + (i === 5 ? 2.5 : 0)));
    o.wide = { pos: [3.6, 2.3, 3.2], at: [-0.3, 1.1, 0] };
    o.camR = 5.3;
  },

  async cabin(S, g, o) {
    await need(['shipkit', 'habkit']);
    const C = o.clutter, D = o.decals, B = o.batch;
    const [shell, pad] = await Promise.all([surf('wall', { color: 0xa8a8a8, scale: 0.7, grime: 0.3, grimeCol: 0x5a3020 }), surf('quilt', { color: 0xa09a90, scale: 0.5, bump: 0.4, depth: 0.6 })]);
    // eight-sided pressure shell, one flat panel per side
    const sec = [[-0.75, 0.1], [-1.2, 0.6], [-1.2, 1.55], [-0.7, 2.15], [0.7, 2.15], [1.2, 1.55], [1.2, 0.6], [0.75, 0.1]];
    const fr = flat(0x3a3c40, 0.5, 0.5);
    for (let i = 0; i < sec.length - 1; i++) {
      const [x0, y0] = sec[i], [x1, y1] = sec[i + 1], L = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
      const geo = new THREE.PlaneGeometry(4.6, L), uv = geo.attributes.uv; for (let k = 0; k < 4; k++) uv.setXY(k, uv.getX(k) * 4.6 + i * 0.7, uv.getY(k) * L);
      geo.rotateY(PI / 2).rotateZ(ang - PI / 2);
      const m = new THREE.Mesh(geo, i === 1 || i === 5 ? pad : shell); m.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0.4); m.receiveShadow = true; g.add(m);
      for (const z of [-0.9, 0.5, 1.9]) B.add(bevelBox(0.06, L, 0.08, 0.01), fr, (x0 + x1) / 2 * 0.985, 1.1 + ((y0 + y1) / 2 - 1.1) * 0.985, z, 0, 0, ang - PI / 2);
    }
    plane(g, 2.3, 4.6, 0, 0.12, 0.4, await surf('deck', { color: 0x999999, scale: 0.7, grime: 0.5, grimeCol: 0x5a3020 }), -PI / 2);
    box(g, 2.4, 0.7, 0.2, 0, 0.45, -1.75, fr); box(g, 2.4, 0.4, 0.3, 0, 2.05, -1.6, fr); box(g, 0.08, 1.2, 0.1, 0, 1.4, -1.75, fr);
    for (const s of [-1, 1]) box(g, 0.3, 1.4, 0.3, s * 1.15, 1.4, -1.7, fr);
    plane(g, 2.4, 2.2, 0, 1.1, 2.6, shell, 0, PI);
    const haze = S.look === 'haze';
    const view = canvasTex(1024, 400, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8a5a3c'); gr.addColorStop(0.55, '#d8a878'); gr.addColorStop(0.56, '#9a5a38'); gr.addColorStop(1, '#5a2e1a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); const R = rng(3); c.fillStyle = '#a8704c'; c.beginPath(); c.moveTo(0, 230); for (let x = 0; x <= w; x += 32) c.lineTo(x, 215 - R() * 25 - Math.sin(x / 150) * 15); c.lineTo(w, 240); c.lineTo(0, 240); c.fill(); for (let i = 0; i < 200; i++) { c.fillStyle = 'rgba(40,20,10,0.4)'; const y = 230 + R() * 170; c.fillRect(R() * w, y, (y - 220) / 12, (y - 220) / 25); } if (haze) { c.fillStyle = 'rgba(170,100,60,0.75)'; c.fillRect(0, 0, w, h); } });
    plane(g, 8, 3.2, 0, 1.4, -4.5, backdrop(0xffffff, 1.6, view), 0, 0, false);
    P('dash', 0, 0.05, -1.35, 0, g); P('seat', -0.5, 0.1, -0.35, PI, g); P('seat', 0.5, 0.1, -0.35, PI, g);
    if (S.look === 'chat') { const s = await screen(g, 'chat', 0.62, 0.39, -0.75, 1.45, -1.2, 0.5, 1.4); box(s, 0.66, 0.43, 0.03, 0, 0, -0.02, fr); }
    const c1 = P('crate', 0.45, 0.12, 1.6, 0.3, g); P('crate', -0.45, 0.12, 1.8, -0.2, g);
    C.on(c1, 'hab', 2, { lo: 0.5, hi: 0.6 });
    C.put('duffel', -0.5, 0.12, 0.9, 1.4).put('jerrycan', 0.6, 0.12, 2.3, 0.2).put('case', 0.55, 0.12, 0.75, 1.5, 0.8).put('extinguisher', -0.7, 0.12, 2.4);
    for (const [x, z, n] of [[1, 1.2, 'pouch'], [-1, 1.2, 'firstaid'], [1, -0.2, 'pouch'], [-1, 2.25, 'pouch']]) C.put(n, x * 1.19, 1.15, z, -x * PI / 2);
    C.put('handrail', -1.19, 1.45, -0.2, PI / 2).put('fuse', 0.6, 1.2, 2.59, PI);
    D.add('caution', -0.4, 1.35, 2.59, 0.4, 0.4, { yaw: PI }).add('patch', 1.19, 1.2, 2.25, 0.35, 0.35, { yaw: -PI / 2 }).add('notes', -1.19, 1.05, -0.2, 0.4, 0.4, { yaw: PI / 2 });
    D.floor('dust', 0, 1.0, 1.6, 1.6, { y: 0.124, a: 0.6 });
    o.room = [1.2, 2.1, 2.6]; o.shafts = 0.012; o.noFloor = true;
    box(g, 0.05, 0.03, 2.5, 0, 2.05, 0.5, emis(0xffe0c0, 3));
    o.key = { col: 0xffc8a0, i: 2.2, dir: [0.3, 0.5, -1], size: 4 }; o.amb = [0xffe0c8, 0x302018, 0.8];
    o.lights = [light(g, 0x80b8ff, 1.6, 0, 1.3, -1, 3), light(g, 0xffe0c0, 3.5, 0, 1.9, 0.8, 5)];
    o.env = 'warm'; o.envI = 0.5;
    o.spots = [spot(-0.5, -0.35, PI, 'sit', 0.12)];
    o.wide = { pos: [0.95, 1.75, -1.2], at: [-0.4, 1.2, -0.4] }; o.close = { pos: [0.5, 1.5, -1.25], at: [-0.5, 1.32, -0.35] }; o.fov = 55;
  },

  async lock(S, g, o) {
    await need(['habkit']);
    const m = await surf('wall', { color: 0xc0c0c0, scale: 0.8, grime: 0.5, grimeCol: 0x5a3020 }), C = o.clutter, D = o.decals;
    const w = 1.8, h = 2.3, d = 2.3;
    plane(g, w, d, 0, 0, 0, await surf('deck', { color: 0xa0a0a0, scale: 0.8, grime: 0.6, grimeCol: 0x5a3020 }), -PI / 2);
    C.put('handrail', -w / 2, 1.2, 0.3, PI / 2).put('handrail', w / 2, 1.2, 0.5, -PI / 2).put('vent', -w / 2, 1.9, -0.4, PI / 2).put('extinguisher', -0.72, 0, 0.85, 1).put('gasbottle', 0.74, 0, 0.75, -PI / 2, 0.9);
    D.add('warn', -w / 2 + 0.006, 1.6, 0.5, 0.3, 0.3, { yaw: PI / 2 }).add('airlock', w / 2 - 0.006, 1.7, -0.2, 0.5, 0.5, { yaw: -PI / 2 }).add('drips', -w / 2 + 0.006, 1.3, -0.4, 0.8, 0.9, { yaw: PI / 2, a: 0.6 });
    D.floor('dust', 0, 0.3, 1.8, 1.8, { a: 0.7 }).strip('hazard', 0, 0.004, 0.85, 1.4, 0.18, { a: 0.8 });
    for (const s of [-1, 1]) o.batch.add(new THREE.CylinderGeometry(0.03, 0.03, d, 8).rotateX(PI / 2), flat(0x8a6a50, 0.4, 0.8), s * (w / 2 - 0.06), 2.15, 0);
    o.room = [w / 2, h, d / 2]; o.glow = 0.003;
    plane(g, w, d, 0, h, 0, m, PI / 2); plane(g, d, h, -w / 2, h / 2, 0, m, 0, PI / 2); plane(g, d, h, w / 2, h / 2, 0, m, 0, -PI / 2);
    P('hatch', 0, 0, -d / 2, 0, g).scale.set(1.05, 0.96, 0.5); P('hatch', 0, 0, d / 2, PI, g).scale.set(1.05, 0.96, 0.5);
    box(g, 0.1, 0.04, 1.2, 0.5, h - 0.03, 0, emis(0xff4020, 4));
    o.key = { col: 0xffd0b0, i: 1.2, dir: [0.4, 1, 0.3], size: 3 }; o.amb = [0xffc0a0, 0x201010, 0.7];
    o.lights = [light(g, 0xff5030, 3, 0.4, 2.1, 0.3, 5), light(g, 0xffe8d0, 2, -0.5, 1.8, -0.8, 4)];
    o.env = 'warm'; o.envI = 0.4;
    o.spots = [spot(0, 0.2, PI * 0.85, 'idle')]; o.suit = true;
    o.wide = o.close = { pos: [0.6, 1.7, -0.95], at: [0, 1.35, 0.2] }; o.fov = 60;
  },

  async office(S, g, o) {
    await need(['officekit']);
    const look = S.look, night = look === 'night', china = S.set === 'china';
    const wood = await surf('walnut'), C = o.clutter;
    if (look === 'meet') {
      await room(g, o, { w: 9, d: 7, h: 3.2, win: true, view: 'day' });
      C.on(P('conf', 0, 0, 0, 0, g), 'meet', 9, { lo: 0.75, hi: 0.8 });
      const seats = [[-2.5, 0, PI / 2], [-1.3, -1.15, 0], [0, -1.15, 0], [1.3, -1.15, 0], [-1.3, 1.15, PI], [0, 1.15, PI], [1.3, 1.15, PI], [2.5, 0, -PI / 2]];
      o.spots = seats.map(([x, z, a]) => { P('ochair', x, 0, z, a, g); return spot(x, z, a, 'sit', 0.02); });
      box(g, 0.1, 1.7, 2.8, -4.45, 1.7, 0, flat(0x111111)); await screen(g, 'map', 2.6, 1.55, -4.39, 1.7, 0, PI / 2);
      box(g, 0.06, 3.2, 7, 4.47, 1.6, 0, wood); P('wboard', 4.2, 0, -1.5, -PI / 2, g); P('flagus', -4, 0, -3, 0, g);
      C.put('plantpot', -4.0, 0, 2.9).put('plantpot', 4.0, 0, -3.0, 2).put('cooler', -4.2, 0, 2.1, PI / 2).put('wastebin', 4.1, 0, 0.2);
      picture(o, 'poster', 'w', -2.4, 1.7); picture(o, 'chart', 'e', 1.2, 1.7, 0.06); wallItem(o, 'clock', 'w', 2.3, 2.3);
      o.wide = { pos: [3.8, 2.1, 2.9], at: [-0.5, 0.9, -0.2] };
    } else if (night && o.beat.pov === 'rich') {
      await room(g, o, { w: 8, d: 7, h: 3, wallC: 0x808890, panelK: 0.3, grime: 0.3 });
      for (let i = 0; i < 6; i++) { const x = ((i % 3) - 1) * 2.2, z = i < 3 ? -1 : 1.5; const t = P('clutter', x, 0, z, i < 3 ? 0 : PI, g); C.on(t, 'desk', 2, { lo: 0.74, hi: 0.8 }); C.put(i % 2 ? 'wastebin' : 'carton', x + 1.1, 0, z, i); P('gchair', x, 0, z + (i < 3 ? 0.7 : -0.7), i < 3 ? PI : 0, g); }
      P('wboard', -3.6, 0, -2.8, 0.8, g); await screen(g, 'orbit', 0.6, 0.35, 0, 1.06, -1.17, 0, 1.6);
      o.spots = [spot(0, -0.3, PI, 'sit', 0.02), spot(1.1, 0.2, -2.2)];
      wallDecal(o, 'board', 'n', -1, 1.7, 1.3, { h: 1 }); wallDecal(o, 'chart', 'n', 1.2, 1.7, 1.1); wallDecal(o, 'notes', 'n', 0.1, 1.9, 0.7); wallDecal(o, 'poster', 'n', 2.8, 1.7, 0.8, { h: 1.1 });
      wallDecal(o, 'notes', 'e', -1.5, 1.6, 0.8); wallItem(o, 'clock', 'n', 0.1, 2.55); P('files', 3.6, 0, -2.9, -PI / 2, g); P('files', 3.6, 0, -2.3, -PI / 2, g);
      o.dress = ['officeFloor', 6]; scuffFloor(o, 5);
      o.wide = { pos: [2.2, 1.9, 0.6], at: [0, 1.0, -0.6] }; o.extra = [light(g, 0x70a8ff, 4, 0, 1.3, -0.9, 5)];
    } else {
      await room(g, o, { w: 8, d: 7, h: 3.2, win: true, view: night ? 'night' : look === 'dusk' ? 'dusk' : 'day', wallC: china ? 0xa89880 : 0xc4bdb0, panelK: night ? 0.4 : 2 });
      const desk = P('desk', 0, 0, -1.6, 0, g); P('ochair', 0, 0, -2.4, 0, g);
      C.on(desk, 'desk', 5, { lo: 0.76, hi: 0.79 }); if (night) C.put('desklamp', 0.75, 0.775, -1.85, 2.6);
      box(g, 0.06, 3.2, 7, -3.97, 1.6, 0, wood); P('shelf', -3.75, 0, -1.5, PI / 2, g); P('shelf', -3.75, 0, 0.3, PI / 2, g);
      P('sofa', 3.4, 0, 0.5, -PI / 2, g); C.on(P('files', 3.5, 0, -2.6, -PI / 2, g), 'desk', 2, { lo: 1.28, hi: 1.32 });
      C.put('plantpot', 3.5, 0, -1.4).put('plantpot', -3.4, 0, 2.6, 1).put('wastebin', 1.25, 0, -1.8).put('binders', -3.75, 2.0, 0.5, PI / 2);
      picture(o, china ? 'chart' : 'poster', 'w', 2.2, 1.7, 0.06); picture(o, 'chart', 's', -1.5, 1.7); wallItem(o, 'clock', 'e', -1.5, 2.4);
      if (china) picture(o, 'poster', 'e', 0.5, 1.7);
      if (china) { box(g, 0.03, 1.2, 1.8, -3.92, 2.5, -0.6, flat(0xb01010, 0.8)); } else { P('flagus', -2.8, 0, -3, 0.3, g); box(g, 0.08, 1.2, 2, 3.96, 1.8, 0.5, flat(0x111111)); await screen(g, 'mars', 1.9, 1.1, 3.91, 1.8, 0.5, -PI / 2, 0.9); }
      o.spots = [spot(-0.7, 0.3, 1.9), spot(0.8, 0.0, -1.3), spot(0.3, 1.5, -2.6), spot(-1.2, 1.6, 2.4), spot(1.8, 1.2, -1.8)];
      o.wide = { pos: [2.6, 1.8, 3.2], at: [0, 1.2, 0.2] };
      if (night) o.extra = [light(g, 0xffc080, 6, 0.8, 1.6, -1.6, 7)];
    }
    const dim = night ? 0.4 : look === 'dusk' ? 0.7 : 1;
    o.key = { col: look === 'dusk' ? 0xffa060 : night ? 0x8090c0 : 0xfff2e0, i: (o.window ? 3.4 : 2.4) * dim, dir: o.window ? [0.45, 0.5, -0.75] : [0.4, 0.8, -0.7], size: 6 };
    o.floorCol = 0x4a4440;
    o.amb = [0xdfe8ff, 0x504840, 0.9 * dim]; o.env = 'office'; o.envI = 0.6 * dim;
    o.lights = [light(g, 0xfff0e0, 8 * dim, 0, 2.8, 0.5, 10), ...(o.extra || [])];
    if (o.window) { o.lights.push(light(g, o.key.col, 7 * dim, -1, 2.2, -2.6, 9), light(g, 0xffe8d0, 4 * dim, 1.5, 2.4, 2.5, 8)); o.amb[2] *= 1.25; o.envI *= 1.3; }
  },

  async satcon(S, g, o) {
    await need(['officekit']);
    const night = S.look === 'night';
    await room(g, o, { w: 10, d: 8, h: 3.2, wall: 'acoustic', wallC: 0x70788a, floorC: 0x606068, panelK: night ? 0.15 : 1.5, bays: 2.7 });
    const C = o.clutter;
    P('wall', 0, 0.2, -3.85, 0, g).scale.setScalar(0.75); await screen(g, 'mars', 3.0, 1.95, 0, 0.2 + 1.9 * 0.75, -3.85 + 0.11, 0, 1.2);
    for (let i = -1; i <= 1; i++) for (let j = 0; j < 2; j++) { C.on(P('station', i * 2.6, 0, -1.2 + j * 2.6, 0, g), 'control', 3, { lo: 0.75, hi: 0.78 }); P('gchair', i * 2.6, 0, -0.45 + j * 2.6, PI + (i ? 0.4 * i : 0), g); }
    await screen(g, 'map', 0.62, 0.36, 0, 1.06, -1.22, 0, 1.5);
    o.spots = [spot(0, -0.45, PI, 'sit', 0.02), spot(1.0, 0.1, -2.0), spot(-1.1, 0.2, 2.0)];
    P('files', -4.6, 0, 2.6, PI / 2, g); P('files', -4.6, 0, 3.2, PI / 2, g); C.put('cooler', 4.7, 0, -2.8, -PI / 2).put('wastebin', 1.35, 0, -1.3).put('cartons', -4.5, 0, -3.3, 0.4);
    wallDecal(o, 'board', 'w', 0, 1.6, 1.4, { h: 1 }); wallDecal(o, 'chart', 'e', 0, 1.6, 1.2); wallItem(o, 'clock', 'e', -2.0, 2.4); wallItem(o, 'clock', 'e', -2.6, 2.4);
    for (const x of [-4.2, 4.2]) C.put('cabletray', x, 3.2, 0, PI / 2);
    o.dress = ['officeFloor', 4]; o.glow = 0.002;
    const k = night ? 0.3 : 0.8;
    o.key = { col: 0x90b0ff, i: 1.2 * k + 0.9, dir: [0.2, 1, -0.6], size: 6 }; o.amb = [0x8098c8, 0x202028, 0.8 * k + 0.6]; o.env = 'cool'; o.envI = 0.5 * k + 0.15;
    o.lights = [light(g, 0x6aa8ff, 6, 0, 1.6, -0.9, 6), light(g, 0xff9a60, 8, 0, 2, -3, 8), light(g, 0xc0d0ff, 5 * k, 2, 2.8, 2, 9)];
    o.wide = { pos: [2.8, 1.9, 1.0], at: [-0.2, 1.1, -1.2] };
  },

  async control(S, g, o, q) {
    await need(['officekit']);
    const china = S.set === 'china';
    await room(g, o, { w: 16, d: 12, h: 5.5, wall: 'acoustic', wallC: 0x606a80, floorC: 0x505058, panelK: 1.2, bays: 3, door: false });
    const C = o.clutter, nose = flat(0x8a8c90, 0.35, 0.8), strip = emis(china ? 0xff5030 : 0x60a0ff, 1.5);
    P('wall', 0, 1.2, -5.8, 0, g).scale.setScalar(1.15); await screen(g, china ? 'earth' : 'orbit', 4.6, 2.99, 0, 1.2 + 1.9 * 1.15, -5.8 + 0.17, 0, 1.4);
    for (const s of [-1, 1]) await screen(g, s < 0 ? 'tele' : 'mars', 2.6, 1.7, s * 6.4, 3.2, -5.9, -s * 0.2, 1.2);
    const tier = await surf('carpet', { color: 0x505058 });
    o.extras = [];
    for (let j = 0; j < 3; j++) {
      const y = j * 0.35, z = -2.5 + j * 2.8; if (j) { const len = 6 - (z - 1.2); box(g, 16, y, len, 0, y / 2, z - 1.2 + len / 2, tier); o.batch.box(nose, 16, 0.03, 0.06, 0, y, z - 1.2); o.batch.add(new THREE.BoxGeometry(16, 0.02, 0.01), strip, 0, y - 0.06, z - 1.205); }
      for (let i = -2; i <= 2; i++) { C.on(P('station', i * 2.5, y, z, 0, g), 'control', 2, { lo: 0.75, hi: 0.78 }); P('gchair', i * 2.5, y, z + 0.75, PI, g); if ((i + j) % 2 === 0 && j < 2 && o.extras.length < (q.detail ? 5 : 2)) o.extras.push(spot(i * 2.5, z + 0.75, PI, 'sit', y + 0.02)); }
    }
    if (china) box(g, 16, 0.3, 0.1, 0, 0.9, -5.9, emis(0xff2010, 1.5));
    else wallDecal(o, 'patch', 'w', -1.5, 3, 1.6);
    for (let i = 0; i < 4; i++) wallItem(o, 'clock', 'e', -2.2 + i * 0.5, 3.4);
    for (const x of [-5, 5]) for (const z of [-3.5, -0.5, 2.5]) C.put('cabletray', x, 5.5, z, PI / 2);
    wallDecal(o, 'chart', 'w', 1.5, 3, 1.6); o.noFloor = true; o.glow = 0.001; o.haze = 0.01;
    o.spots = [spot(0, 4.9, PI + 0.5, 'idle', 0.7), spot(1.3, 4.7, PI - 0.9, 'idle', 0.7), spot(-1.3, 4.8, PI + 1.0, 'idle', 0.7), spot(2.4, 5.2, PI - 1.2, 'idle', 0.7), spot(-2.4, 5.3, PI + 1.2, 'idle', 0.7)];
    o.key = { col: 0xa8c0ff, i: 1.8, dir: [0.3, 1, -0.5], size: 9 }; o.amb = [0x90a8d8, 0x303040, 1.3]; o.env = 'cool'; o.envI = 0.5;
    o.lights = [light(g, 0x70a8ff, 25, 0, 3.5, -4, 14), light(g, 0xffe8d0, 16, 0.5, 3.6, 3.6, 10), light(g, china ? 0xff6040 : 0xffa060, 10, -5, 3, 0, 10)];
    o.lights[0].userData.glow = 0.2; o.wide = { pos: [4.5, 3.4, 5.8], at: [-0.5, 1.8, 0] }; o.bounds = [7.5, 5.8];
  },

  async jpl(S, g, o) {
    await need(['officekit', 'habkit']);
    const night = S.look === 'night';
    await room(g, o, { w: 11, d: 9, h: 4, floor: 'concrete', floorC: 0xb0b0b0, wallC: 0xa8a8a0, panelK: night ? 1 : 2.2, grime: 0.45, bays: 3 });
    const C = o.clutter, D = o.decals;
    for (let i = -1; i <= 1; i++) { C.on(P('crt', i * 2.2, 0, -2.5, 0, g), 'bench', 2, { lo: 0.75, hi: 0.77 }); P('gchair', i * 2.2, 0, -1.8, PI + i * 0.3, g); }
    C.on(P('crt', -4.6, 0, 0.5, PI / 2, g), 'lab', 2, { lo: 0.75, hi: 0.77 }); P('wboard', 4.8, 0, -1, -PI / 2, g); P('wboard', 4.8, 0, 1.5, -PI / 2, g);
    box(g, 3.4, 2.1, 0.1, 0, 2.7, -4.45, flat(0x111111)); await screen(g, 'tele', 3.2, 2.0, 0, 2.7, -4.39, 0, 1.2);
    await need(['pathfinder']); const pf = instance(kits.pathfinder); pf.position.set(3.2, 0, 2.8); pf.rotation.y = 0.6; g.add(pf);
    P('crate', -4.5, 0, 3, 0.2, g); P('crate', -4.4, 0.55, 3, 0.5, g); P('stores', -4.9, 0, -2.5, PI / 2, g);
    o.spots = [spot(-0.8, 0.2, 1.8), spot(0.8, 0, -1.4), spot(0.1, -1.0, 0.2), spot(0.2, 1.4, 3)];
    // a working high bay: services overhead, kit along the walls, markings on the slab
    for (let x = -4.5; x <= 4.5; x += 3) { C.put('duct', x, 4, -3.6); C.put('cabletray', x, 4, 2.2); }
    wallItem(o, 'pipes', 'w', -0.0, 3.0); wallItem(o, 'pipes', 'e', 3.0, 3.1); wallItem(o, 'pipes', 'n', -3.6, 3.2); wallItem(o, 'fuse', 'e', -3.2, 1.4); wallItem(o, 'vent', 'w', 3, 2.6);
    wallDecal(o, 'caution', 'e', -2.5, 1.7, 0.6); wallDecal(o, 'board', 'w', -1.0, 1.7, 1.2, { h: 0.9 }); wallDecal(o, 'poster', 'n', 3.6, 1.8, 1.0, { h: 1.3 }); wallDecal(o, 'n03', 'n', -3.6, 2.0, 1.6, { a: 0.7 });
    wallDecal(o, 'drips', 'w', 3, 1.8, 1.4, { h: 1.6, a: 0.5 }); wallDecal(o, 'drips', 'e', -3.6, 1.2, 1.2, { h: 1.6, a: 0.4 });
    D.floor('ring', 3.2, 2.8, 3.4, 3.4, { a: 0.6, col: 0xffc040 }); D.strip('hazard', 0, 0.004, -3.4, 7, 0.2, { a: 0.7 }); D.floor('arrow', -2.5, 1.5, 0.9, 1.2, { a: 0.5 });
    D.floor('oil', 2.2, 1.2, 1.3, 1.3, { a: 0.6 }); scuffFloor(o, 10, ['stain', 'cracks', 'scuffs', 'oil'], 0.45);
    C.put('trolley', 1.9, 0, 3.6, 0.3).put('gasbottle', 5.2, 0, -4.0, -0.6).put('pallet', -3.6, 0, -3.8, 0.1, 0.9);
    o.keep.push({ x: 3.2, z: 2.8, r: 1.8 }, { x: -2.8, z: 3.8, r: 0.8 }); o.dress = ['labFloor', 10]; o.floorCol = 0x555555;
    const k = night ? 0.6 : 1;
    o.key = { col: 0xf0f4ff, i: 2 * k, dir: [0.3, 1, 0.4], size: 7 }; o.amb = [0xe0e8ff, 0x404040, 0.9 * k]; o.env = 'lab'; o.envI = 0.6 * k;
    o.lights = [light(g, 0x80ffb0, 4, 0, 1.4, -2, 6), light(g, 0xffffff, 8 * k, 1, 3.5, 1, 10)];
    o.wide = { pos: [-2.8, 2.0, 3.8], at: [0.3, 1.2, -0.5] };
  },

  async press(S, g, o, q) {
    await need(['officekit']);
    if (S.look === 'studio') {
      await room(g, o, { w: 14, d: 12, h: 6, floor: 'concrete', floorC: 0x303038, wall: 'acoustic', wallC: 0x283048, panels: false, bays: 3, door: false });
      // lighting truss over the set
      const truss = flat(0x55585e, 0.4, 0.9), can = flat(0x18181a, 0.5, 0.3), lens = emis(0xfff0e0, 4);
      for (const z of [-3.5, 0.5]) {
        for (const [dy, dz] of [[0, -0.15], [0, 0.15], [0.3, -0.15], [0.3, 0.15]]) o.batch.add(new THREE.CylinderGeometry(0.025, 0.025, 12, 6).rotateZ(PI / 2), truss, 0, 4.6 + dy, z + dz);
        for (let x = -6; x <= 6; x += 0.6) o.batch.add(new THREE.BoxGeometry(0.02, 0.42, 0.02), truss, x, 4.75, z + 0.15, 0, 0, (Math.round(x / 0.6) % 2 ? 1 : -1) * 0.78);
        for (let x = -4.5; x <= 4.5; x += 1.8) { o.batch.add(new THREE.CylinderGeometry(0.14, 0.17, 0.4, 12), can, x, 4.35, z, 0, z < 0 ? -0.6 : 0.6); o.batch.add(new THREE.CircleGeometry(0.14, 12).rotateX(PI / 2), lens, x, 4.35 - 0.17, z + (z < 0 ? 0.115 : -0.115), 0, z < 0 ? -0.6 : 0.6); }
      }
      o.clutter.put('coil', -3.6, 0, 2.6).put('case', 4.2, 0, 2.4, 0.5).put('case', 4.3, 0.36, 2.4, 0.3).put('coil', 3.8, 0, 4);
      await screen(g, 'news', 9, 5.6, 0, 2.9, -5.9, 0, 1.3);
      P('newsdesk', 0, 0, -2.6, 0, g).scale.set(1.1, 1.05, 1.1);
      for (const i of [-3, -2, -1, 1, 2, 3]) box(g, 0.08, 5, 0.08, Math.sign(i) * 4.4 + i * 0.6, 2.5, -5.7 + Math.abs(i) * 0.5, emis(i % 2 ? 0xff6030 : 0x3080ff, 3));
      P('tvcam', -2.5, 0, 3.5, PI + 0.5, g); P('tvcam', 2.8, 0, 3.2, PI - 0.6, g);
      o.spots = [spot(-0.55, -2.2, 0.45), spot(0.55, -2.2, -0.45)];
      o.key = { col: 0xfff0e0, i: 2.5, dir: [0.3, 0.7, 1], size: 6 }; o.amb = [0x8090c0, 0x201010, 0.7]; o.env = 'studio'; o.envI = 0.6; o.shafts = 0.01; o.glow = 0.002;
      o.lights = [light(g, 0xff7040, 15, -3, 3, -4, 10), light(g, 0x4080ff, 15, 3, 3, -4, 10)];
      o.wide = { pos: [0.8, 1.7, 2.6], at: [0, 1.5, -2] };
    } else {
      await room(g, o, { w: 12, d: 12, h: 4.5, wall: 'acoustic', wallC: 0x8090a8, bays: 3 });
      const cur = new THREE.PlaneGeometry(12, 4.5, 160, 4); const ps = cur.attributes.position, cu = cur.attributes.uv;
      for (let i = 0; i < ps.count; i++) { const x = ps.getX(i), y = ps.getY(i); ps.setZ(i, (Math.sin(x * 14) * 0.06 + Math.sin(x * 5.3 + 1) * 0.03) * (1 - y * 0.08)); cu.setXY(i, x * 1.3, y); }
      cur.computeVertexNormals();
      const c = new THREE.Mesh(curved(cur, 0), await surf('carpet', { color: 0x34509a, shape: 'curve', depth: 0.5, sss: 0.4, trans: 0.3, scatter: [0.6, 0.7, 1] })); c.position.set(0, 2.25, -5.8); c.receiveShadow = true; g.add(c);
      box(g, 8, 0.4, 3, 0, 0.2, -4.4, await surf('walnut'));
      o.batch.box(flat(0x8a7040, 0.35, 0.9), 8.04, 0.03, 0.05, 0, 0.4, -2.9);
      o.batch.box(flat(0x1a2440, 0.8), 12, 0.5, 0.3, 0, 4.25, -5.7);
      for (const s of [-1, 1]) { o.clutter.put('plantpot', s * 4.8, 0, -5.2, s); wallItem(o, 'walllamp', s < 0 ? 'w' : 'e', -1.5, 2.6); wallItem(o, 'walllamp', s < 0 ? 'w' : 'e', 1.5, 2.6); }
      o.clutter.put('case', -3.6, 0, 3.6, 0.4).put('coil', 3.7, 0, 3.8);
      P('podium', 0, 0.4, -3.6, 0, g); P('flagus', -2.2, 0.4, -5, 0, g); P('flagus', 2.2, 0.4, -5, PI, g);
      const seal = canvasTex(256, 256, (x) => { x.fillStyle = '#0b3d91'; x.beginPath(); x.arc(128, 128, 120, 0, 7); x.fill(); x.strokeStyle = '#fc3d21'; x.lineWidth = 14; x.beginPath(); x.ellipse(128, 128, 110, 40, -0.5, 0, 7); x.stroke(); x.fillStyle = '#fff'; x.font = '700 54px sans-serif'; x.textAlign = 'center'; x.fillText('ARES', 128, 146); });
      const sm = new THREE.Mesh(new THREE.CircleGeometry(0.8, 40), std({ map: seal, roughness: 0.5 })); sm.position.set(0, 3.1, -5.65); g.add(sm);
      o.extras = [];
      for (let j = 0; j < 3; j++) for (let i = -3; i <= 3; i++) { if (!i) continue; P('gchair', i * 0.9, 0, j * 1.4, PI, g); if ((i * 7 + j * 3) % 3 === 0 && o.extras.length < (q.detail ? 5 : 2)) o.extras.push(spot(i * 0.9, j * 1.4, PI, 'sit', 0.02)); }
      P('tvcam', -4.5, 0, 3, PI + 0.5, g); P('tvcam', 4.5, 0, 3.5, PI - 0.5, g);
      o.spots = [spot(1.3, -4.3, -0.3, 'idle', 0.4), spot(0, -4.05, 0, 'idle', 0.4), spot(-1.3, -4.3, 0.3, 'idle', 0.4)];
      o.key = { col: 0xfff4e8, i: 2.6, dir: [0.3, 0.8, 1], size: 7 }; o.amb = [0xd0d8f0, 0x303040, 0.8]; o.env = 'office'; o.envI = 0.5;
      const fl = light(g, 0xffffff, 0, 0, 2, 1, 12); o.lights = [light(g, 0xfff0e0, 10, 0, 4, -2, 10), fl];
      o.tick = (t, v) => { fl.intensity = (Math.sin(t * 7.3) > 0.97 || Math.sin(t * 3.1 + 1) > 0.985) ? 30 * (v?.opts.flash ?? 1) : 0; fl.position.x = Math.sin(t * 13) * 3; };
      o.wide = { pos: [2.2, 1.9, 2.5], at: [0, 1.7, -4] };
    }
  },

  async hermes(S, g, o) {
    await need(['shipkit', 'habkit']);
    const look = S.look, fl = look === 'float', alarm = look === 'alarm', night = look === 'night';
    const W = 4.8, len = 6 * 2.4, H = 2.7;
    const deck = await surf('deck', { color: 0xb4b8c0, grime: 0.15 }), ceil = await surf('wall', { color: 0xd0d4d8 }), C = o.clutter, D = o.decals;
    plane(g, W + 1, len, 0, 0, 0, deck, -PI / 2); plane(g, W + 1, len, 0, H, 0, ceil, PI / 2);
    const mars = (o.beat.ci ?? 0) >= 24 || (o.beat.ci ?? 0) < 13;
    const outsideT = await tex(mars ? 'mars_hi.webp' : 'earth.webp', { repeat: mars });
    if (mars && outsideT.wrapS !== THREE.MirroredRepeatWrapping) { outsideT.wrapS = outsideT.wrapT = THREE.MirroredRepeatWrapping; outsideT.needsUpdate = true; }
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
      const z = -len / 2 + 1.2 + i * 2.4, win = (i === 2 || i === 3) && s < 0;
      P(win ? 'window' : 'bay', (s * W) / 2, 0, z, (-s * PI) / 2, g);
      if (win) { // close the corners around the porthole ring
        o.batch.add(new THREE.RingGeometry(0.6, 1.1, 32), flat(0x9a9ea4, 0.5, 0.3), -W / 2 - 0.12, 1.4, z, PI / 2);
        o.batch.add(new THREE.CylinderGeometry(0.6, 0.6, 0.3, 32, 1, true).scale(-1, 1, 1), flat(0x5a5e64, 0.5, 0.4), -W / 2 - 0.25, 1.4, z, 0, 0, PI / 2);
      }
    }
    const [stars, clouds] = await Promise.all([tex('stars.webp'), mars ? null : tex('clouds.webp', { srgb: false })]);
    const view = new THREE.Mesh(new THREE.PlaneGeometry(60, 40), outside(outsideT, stars, clouds)); view.position.set(-6, 1.4, 0); view.rotation.y = PI / 2; g.add(view);
    P('bulkhead', 0, 0, -len / 2, 0, g); P('bulkhead', 0, 0, len / 2, PI, g);
    for (const s of [-1, 1]) { // short passage beyond each bulkhead
      plane(g, 3, 3, 0, 1.5, s * (len / 2 + 1.5), ceil, 0, s > 0 ? PI : 0); plane(g, 3, 1.6, 0, 0, s * (len / 2 + 0.75), deck, -PI / 2); plane(g, 3, 1.6, 0, H, s * (len / 2 + 0.75), ceil, PI / 2);
      for (const t of [-1, 1]) plane(g, 1.6, 3, t * 1.2, 1.5, s * (len / 2 + 0.75), ceil, 0, -t * PI / 2);
      D.add(s > 0 ? 'airlock' : 'n03', 0, 1.6, s * (len / 2 + 1.49), 0.9, 0.9, { yaw: s > 0 ? PI : 0 });
      D.strip('hazard', 0, 0.004, s * (len / 2 - 0.35), 1.6, 0.2, { a: 0.8 });
    }
    // conduits and stowage overhead break up the long ceiling
    const pipe = flat(0x9a9ea4, 0.35, 0.9), pipe2 = flat(0x3a5a8a, 0.5, 0.2);
    for (const s of [-1, 1]) {
      o.batch.add(new THREE.CylinderGeometry(0.05, 0.05, len, 10).rotateX(PI / 2), pipe, s * 1.3, H - 0.08, 0); o.batch.add(new THREE.CylinderGeometry(0.03, 0.03, len, 8).rotateX(PI / 2), pipe2, s * 1.45, H - 0.06, 0);
    }
    for (let i = 1; i < 6; i++) o.batch.box(flat(0xc8ccd0, 0.5, 0.2), W, 0.1, 0.14, 0, H - 0.05, -len / 2 + i * 2.4);
    for (let i = 0; i < 6; i++) {
      const z = -len / 2 + 1.2 + i * 2.4;
      if (i % 2) D.add(['o2', 'caution', 'patch'][i >> 1], W / 2 - 0.36, 2.45, z + 0.6, 0.32, 0.32, { yaw: -PI / 2 });
      if (i === 1 || i === 4) C.put(i === 1 ? 'case' : 'duffel', 1.75, 0, z + 0.4, PI / 2 + 0.2, 0.85);
      if (i === 5) C.put('extinguisher', -1.85, 0, z + 0.6);
    }
    D.floor('ares', 0, 3.6, 1.4, 1.4, { a: 0.5, yaw: PI }); D.floor('arrow', 0, -3.2, 0.6, 0.8, { a: 0.5 });
    scuffFloor(o, 8, ['scuffs', 'stain'], 0.35, [1.6, 6.5]);
    o.room = [W / 2, H, len / 2]; o.size = { w: W, d: len, h: H }; o.floorCol = 0x50545c;
    for (let i = 0; i < 6; i++) box(g, 0.5, 0.03, 1.6, 0, H - 0.02, -len / 2 + 1.2 + i * 2.4, emis(alarm ? 0xff2010 : 0xd8e8ff, night ? 0.6 : 2.5));
    P('helm', -0.9, 0, -5.6, 0, g); P('helm', 0.9, 0, -5.6, 0, g); P('seat', -0.9, 0, -4.7, PI, g); P('seat', 0.9, 0, -4.7, PI, g);
    await screen(g, 'orbit', 1.6, 1.0, 0, 1.95, -6.9, 0, 1.2);
    if (look === 'rec') {
      C.on(P('rectable', 0, 0, 0.5, 0, g), 'meet', 4, { lo: 0.79, hi: 0.81 });
      o.spots = [0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * PI * 2; return spot(Math.sin(a) * 1.15, 0.5 + Math.cos(a) * 1.15, a + PI, 'sit', 0.0); });
      o.spots.push(spot(1.6, 2.4, -2.4));
      o.wide = { pos: [1.7, 2.2, 4.2], at: [0, 1.0, 0.3] };
    } else {
      o.spots = ring(6, 0, 0.3, 1.25, 0.4).map((s, i) => (fl ? { ...s, y: 0.15 + (i % 3) * 0.12, float: true } : s));
      if (night) o.spots = [spot(-0.9, -4.7, PI, 'sit', 0.02), spot(0.3, -4.0, -2.2)];
      o.wide = night ? { pos: [1.6, 1.8, -2.2], at: [-0.5, 1.1, -4.8] } : { pos: [1.5, 1.9, 4.6], at: [0, 1.3, 0] };
    }
    if (alarm) P('spool', 1.55, 0, -2.6, -PI / 2, g);
    const k = night ? 0.35 : alarm ? 0.6 : 1, col = alarm ? 0xff4030 : 0xd8e6ff;
    o.key = { col, i: 1.8 * k, dir: [0.3, 1, 0.3], size: 8 }; o.amb = [col, 0x30343a, 0.9 * k]; o.env = alarm ? 'red' : 'ship'; o.envI = 0.7 * k + 0.1;
    o.lights = [light(g, col, 8 * k, 0, 2.5, 0.5, 10), light(g, mars ? 0xff9050 : 0x60a0ff, 6, -2, 1.4, 0, 6), light(g, 0x60b0ff, 5, 0, 1.6, -5, 6)];
    if (alarm) o.tick = (t, v) => { o.lights[0].intensity = 7 + (8 * Math.max(0, Math.sin(t * 5)) - 3) * (v?.opts.flash ?? 1); };
    o.bounds = [1.9, 6.8]; o.float = fl;
  },
};
BUILD.china = (S, g, o, q) => (S.look === 'control' ? BUILD.control(S, g, o, q) : BUILD.office(S, g, o, q));

export async function buildSet(S, beat, q) {
  const g = new THREE.Group(), o = { group: g, ids: {}, beat, spots: [], lights: [], extras: [], keep: [], batch: new Batch(), decals: new Decals(), clutter: new Clutter(S.set + (S.look || ''), q.clutter ?? 1) };
  await Promise.all([loadFinish(), loadDecals(), loadClutter()]);
  await BUILD[S.set](S, g, o, q);
  o.lights.slice(q.lights).forEach((l) => l.removeFromParent());
  const feet = footprints(g);
  if (o.dress && o.size) {
    const keep = [...feet, ...o.keep, ...o.spots.map((s) => ({ x: s.x, z: s.z, r: 0.8 })), ...(o.wide ? [{ x: o.wide.pos[0], z: o.wide.pos[2], r: 0.8 }] : [])];
    o.clutter.alongWalls(o.size.w, o.size.d, o.dress[0], o.dress[1], keep);
  }
  o.batch.build(g); o.clutter.build(g, { cast: q.detail > 0 }); o.decals.build(g);
  if (!o.noFloor && (o.size || o.circle)) {
    const half = o.circle ? o.circle + 0.5 : Math.max(o.size.w, o.size.d) / 2 + 0.5;
    o.bakeFloor = () => floorOcclusion(feet, o.clutter, { half, room: o.size && [o.size.w / 2, o.size.d / 2], circle: o.circle });
  }
  return o;
}
