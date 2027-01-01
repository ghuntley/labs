// The Pit of Karrog: colosseum, stands, crowd, gates and the canyon beyond.
import * as THREE from 'three';
import { Geo } from './geo.js';
import { patch } from './atmos.js';
import { loadTex, shared } from './model.js';
import { GATES } from './sim.js';
import { STALL } from './game.js';
import { rng, TAU, clamp, smooth } from './util.js';

export const WALL_R = 30;
const GATE_W = 7, GATE_H = 7.5;

export async function loadWorldTex() {
  const names = ['sand', 'wall', 'flag', 'rock', 'wood'], out = {};
  await Promise.all([...names.flatMap(n => [loadTex(`${n}_a.webp`, true, true).then(t => { out[n] = t; }), loadTex(`${n}_n.webp`, false, true).then(t => { out[n + 'N'] = t; })]),
    loadTex('noise.webp', false, true).then(t => { out.noise = t; })]);
  return out;
}

const NRM = `
vec3 unpackN(vec4 t, float s){ vec2 n = (t.xy * 2.0 - 1.0) * s; return normalize(vec3(n, sqrt(max(0.05, 1.0 - dot(n, n))))); }`;

/** Stone-like material reading albedo + packed normal/roughness. */
function surfMat(tex, name, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex[name], normalMap: tex[name + 'N'], vertexColors: true, roughness: 1, metalness: o.metal || 0, color: o.color ?? 0xffffff });
  return patch(m, 'surf' + (o.macro ? 'M' : '') + (o.bump ?? 1), sh => {
    sh.uniforms.tNoise = { value: tex.noise };
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tNoise;${NRM}\nvec4 gN;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
gN = texture2D(normalMap, vNormalMapUv);
${o.macro ? `#ifdef USE_FOG
{ float mc = texture2D(tNoise, vFogW.xz * 0.013 + vFogW.y * 0.02).r; diffuseColor.rgb *= 0.6 + 0.8 * mc; }
#endif` : ''}`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gN.b;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(tbn * unpackN(gN, ' + (o.bump ?? 1).toFixed(2) + '));');
  });
}

function floorMat(tex, q) {
  const m = new THREE.MeshStandardMaterial({ map: tex.sand, normalMap: tex.sandN, roughness: 1 });
  const u = { tFlag: { value: tex.flag }, tFlagN: { value: tex.flagN }, tNoise: { value: tex.noise }, tDecal: { value: null } };
  m.userData.u = u;
  return patch(m, 'floor' + (q.detail ? 1 : 0), sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vW; uniform sampler2D tFlag, tFlagN, tNoise, tDecal; ${NRM}
vec3 gNrm; float gRough;`)
      .replace('#include <map_fragment>', `
vec2 w = vW.xz; float r = length(w);
vec4 nz = texture2D(tNoise, w * 0.021); vec4 nz2 = texture2D(tNoise, w * 0.09 + 0.37);
vec2 uv1 = w * 0.16, uv2 = mat2(0.8, 0.6, -0.6, 0.8) * w * 0.071;
vec3 sand = texture2D(map, uv1).rgb; vec4 sn = texture2D(normalMap, uv1);
${q.detail ? 'sand = mix(sand, texture2D(map, uv2).rgb, 0.45 * smoothstep(0.3, 0.7, nz.g));' : ''}
sand = mix(vec3(dot(sand, vec3(0.33))), sand, 0.8) * (0.8 + 0.5 * nz.r);
// flagstones: a central seal, a ring road and spokes to the gates, half buried in sand
float ang = atan(w.x, w.y);
vec2 fuv = w * 0.14;
float ringD = abs(r - 18.0) - 1.1;
float spoke = max(min(abs(w.x), abs(w.y)) - 1.8, 6.0 - r);
float paved = min(min(r - 6.5, ringD), min(spoke, 27.5 - r));
float cover = smoothstep(0.4, -0.6, paved + (nz.g - 0.5) * 7.0 + (nz2.r - 0.5) * 4.0 + (nz2.b - 0.5) * 1.5);
vec3 fl = texture2D(tFlag, fuv).rgb; vec4 fn = texture2D(tFlagN, fuv);
// carved seal rings
float seal = 0.0;
seal += smoothstep(0.1, 0.04, abs(r - 5.6)) + smoothstep(0.07, 0.03, abs(r - 5.1)) + smoothstep(0.1, 0.04, abs(r - 2.4));
float tick = abs(fract(ang / 6.2831853 * 16.0) - 0.5);
seal += step(2.5, r) * step(r, 5.0) * smoothstep(0.05, 0.02, tick * r * 0.39);
fl *= 1.0 - 0.4 * clamp(seal, 0.0, 1.0);
fl = mix(fl, sand, 0.18) * mix(vec3(1.0), vec3(1.15, 0.9, 0.75), step(r, 2.4));
vec3 alb = mix(sand, fl, cover);
// old blood and soot
float stain = smoothstep(0.66, 0.8, texture2D(tNoise, w * 0.05 + 0.61).g * 0.75 + nz2.b * 0.3) * smoothstep(26.0, 10.0, r);
alb = mix(alb, alb * vec3(0.42, 0.2, 0.16), stain * 0.55);
vec4 dc = texture2D(tDecal, w / 64.0 + 0.5);
alb = mix(alb, dc.rgb, dc.a);
alb *= mix(1.0, 0.5, smoothstep(26.0, 30.5, r) * (1.0 - step(min(abs(w.x), abs(w.y)), 3.6)));
alb *= 1.0 - smoothstep(30.0, 36.0, r) * 0.7;
diffuseColor.rgb = alb * 0.82;
gNrm = normalize(mix(unpackN(sn, 0.6), unpackN(fn, 1.0), cover));
gRough = mix(sn.b, fn.b, cover) - dc.a * 0.3;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 0.0;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(normalize(vec3(gNrm.x, gNrm.z, -gNrm.y)), 0.0)).xyz);');
  });
}

function canvasTex(w, h, fn, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function bannerTex(bg, fg, kind) {
  return canvasTex(128, 320, (g, w, h) => {
    const R = rng(kind + 3);
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(0,0,0,${R() * 0.12})`; g.fillRect(R() * w, R() * h, 1 + R() * 3, 4 + R() * 20); }
    const gr = g.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, 'rgba(0,0,0,.45)'); gr.addColorStop(0.3, 'rgba(0,0,0,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,.06)'); gr.addColorStop(1, 'rgba(0,0,0,.45)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.strokeStyle = fg; g.fillStyle = fg; g.lineWidth = 5; g.strokeRect(10, -10, w - 20, h - 40);
    g.save(); g.translate(w / 2, 120);
    if (kind === 0) { // the Warden's sun
      for (let i = 0; i < 16; i++) { g.rotate(TAU / 16); g.beginPath(); g.moveTo(-6, 20); g.lineTo(0, i % 2 ? 36 : 48); g.lineTo(6, 20); g.fill(); }
      g.beginPath(); g.arc(0, 0, 22, 0, TAU); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(0, 0, 12, 0, TAU); g.fill();
    } else { // tower and key
      g.fillRect(-16, -20, 32, 60); for (let i = -1; i <= 1; i++) g.fillRect(i * 14 - 6, -36, 12, 18);
      g.fillStyle = bg; g.beginPath(); g.arc(0, 40, 9, Math.PI, 0); g.fill(); g.fillRect(-3, -8, 6, 16);
    }
    g.restore();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - 30); g.lineTo(w / 2, h); g.lineTo(w, h - 30); g.lineTo(w, h); g.fill();
    g.clearRect(0, h - 2, w, 2);
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(R() * w, h - R() * 60, 2 + R() * 5, 0, TAU); g.fill(); }
  });
}

function clothMat(map, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map, side: THREE.DoubleSide, roughness: 0.95, alphaTest: 0.5, vertexColors: !!o.vc });
  return patch(m, 'cloth' + (o.amp || 1), sh => {
    sh.uniforms.uTime = shared.uTime;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; attribute float sway;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
float ph = position.x * 0.21 + position.z * 0.17;
float wv = sin(uTime * 2.3 + ph + sway * 3.0) * 0.6 + sin(uTime * 3.7 + ph * 1.7 + position.y * 1.3) * 0.4;
transformed += normal * wv * sway * ${(o.amp || 0.25).toFixed(2)};`);
  });
}

export class World {
  constructor(scene, tex, q) {
    this.scene = scene; this.tex = tex; this.q = q; this.group = new THREE.Group(); scene.add(this.group);
    this.R = rng(1234); this.fires = []; this.gates = []; this.excite = 0.2;
    this.buildFloor(); this.buildArena(); this.buildCrowd(); this.buildBanners(); this.buildCanyon();
  }

  mesh(geo, mat, cast = true, recv = true) {
    const m = new THREE.Mesh(geo.build ? geo.build() : geo, mat); m.castShadow = cast; m.receiveShadow = recv; m.matrixAutoUpdate = false; this.group.add(m); return m;
  }

  buildFloor() {
    const g = new THREE.CircleGeometry(44, 64); g.rotateX(-Math.PI / 2);
    this.decalC = document.createElement('canvas'); this.decalC.width = this.decalC.height = 512;
    this.decalT = new THREE.CanvasTexture(this.decalC); this.decalT.flipY = false; this.decalT.colorSpace = THREE.SRGBColorSpace;
    const m = floorMat(this.tex, this.q); m.userData.u.tDecal.value = this.decalT;
    this.floor = this.mesh(g, m, false, true);
  }
  /** Stamp a lasting mark on the sand. */
  stain(x, z, r, kind = 'blood') {
    const g = this.decalC.getContext('2d'), s = 512 / 64, px = (x / 64 + 0.5) * 512, py = (z / 64 + 0.5) * 512, R = r * s;
    const col = { blood: '60,8,4', scorch: '18,12,10', acid: '50,70,10', frost: '150,190,220' }[kind] || '40,20,10';
    const n = kind === 'blood' ? 5 : 1;
    for (let i = 0; i < n; i++) {
      const ox = n > 1 ? (Math.random() - 0.5) * R * 1.4 : 0, oy = n > 1 ? (Math.random() - 0.5) * R * 1.4 : 0, rr = n > 1 ? R * (0.3 + Math.random() * 0.5) : R;
      const gr = g.createRadialGradient(px + ox, py + oy, 0, px + ox, py + oy, rr);
      gr.addColorStop(0, `rgba(${col},${kind === 'blood' ? 0.6 : 0.55})`); gr.addColorStop(0.6, `rgba(${col},0.35)`); gr.addColorStop(1, `rgba(${col},0)`);
      g.fillStyle = gr; g.fillRect(px + ox - rr, py + oy - rr, rr * 2, rr * 2);
    }
    this.decalDirty = true;
  }
  clearStains(a = 1) { const g = this.decalC.getContext('2d'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = `rgba(0,0,0,${a})`; g.fillRect(0, 0, 512, 512); g.globalCompositeOperation = 'source-over'; this.decalDirty = true; }

  buildArena() {
    const R = this.R, stone = new Geo(0.22), trim = new Geo(0.3), wood = new Geo(0.5), iron = new Geo(0.5), dark = new Geo(0.2), gold = new Geo(0.5);
    const openings = [...GATES, 0]; // three gates and the gladiators' door in the south
    const half = (GATE_W + 5) / 2 / WALL_R;
    const WH = 8;
    const sorted = openings.map(a => (a + TAU) % TAU).sort((a, b) => a - b);
    const arcs = sorted.map((a, i) => [a + half, (sorted[i + 1] ?? sorted[0] + TAU) - half]);
    const segs = (a0, a1, d = 1.5) => Math.max(2, Math.ceil((a1 - a0) * WALL_R / d));

    for (const [a0, a1] of arcs) {
      const n = segs(a0, a1);
      stone.color(1, 0.97, 0.93).lathe([[WALL_R, 0, 0.55], [WALL_R, 1.5, 0.85], [WALL_R, WH, 1]], n, a0, a1, { flip: true });
      trim.color(0.8, 0.76, 0.72).lathe([[WALL_R - 0.5, 0, 0.5], [WALL_R - 0.5, 0.9, 0.8], [WALL_R, 1.3, 1]], n, a0, a1, { flip: true });
      trim.color(1.05, 1, 0.95).lathe([[WALL_R, WH - 0.9, 0.6], [WALL_R - 0.45, WH - 0.6, 0.8], [WALL_R - 0.45, WH, 1], [WALL_R + 1.5, WH, 1]], n, a0, a1, { flip: true });
      // parapet
      trim.color(0.95, 0.9, 0.85).lathe([[WALL_R - 0.2, WH, 0.8], [WALL_R - 0.2, WH + 1.1, 1], [WALL_R + 0.4, WH + 1.1, 1], [WALL_R + 0.4, WH, 0.7]], n, a0, a1, { flip: true });
      // buttresses and spikes
      const nb = Math.max(1, Math.round((a1 - a0) * WALL_R / 9) - 1);
      for (let i = 0; i < nb; i++) (this.bays ||= []).push(a0 + (a1 - a0) * (i + 1) / (nb + 1));
      for (let i = 0; i <= nb; i++) {
        const a = a0 + (a1 - a0) * (i + 0.5) / (nb + 1), x = Math.sin(a) * WALL_R, z = Math.cos(a) * WALL_R;
        trim.push(x, 0, z, a + Math.PI).color(0.92, 0.88, 0.84);
        trim.block(0, 0, 0.3, 1.7, 1.6, 1.5, 0.12, { lo: 0.55 }); trim.block(0, 1.6, 0.15, 1.25, WH - 2.4, 1.0, 0.1, { lo: 0.8 }); trim.block(0, WH - 1.2, 0.3, 1.6, 1.3, 1.4, 0.1);
        trim.block(0, WH, 0, 1.5, 1.7, 1.3, 0.1);
        trim.pop();
        if (i % 2 === 0) { // brazier on the parapet
          iron.push(x, WH + 1.7, z, a).color(0.25, 0.23, 0.22);
          iron.lathe([[0.25, 0], [0.15, 0.5], [0.7, 0.8], [0.85, 1.3], [0.7, 1.3], [0.01, 0.9]], 10);
          iron.pop(); this.fires.push({ x, y: WH + 2.9, z, s: 1.1 });
        } else {
          iron.push(x, WH + 1.7, z, a).color(0.3, 0.28, 0.27); iron.cyl(0, 0, 0, 0.12, 0.0, 2.2, 6); iron.pop();
        }
        // wall spikes angled at the pit
        if (i < nb) for (let k = 0; k < 5; k++) {
          if (k > 0 && k < 4) continue;
          const b = a + (a1 - a0) / (nb + 1) * (k + 1) / 6;
          iron.push(Math.sin(b) * (WALL_R - 0.3), WH - 1.3, Math.cos(b) * (WALL_R - 0.3), b + Math.PI, 1.9).color(0.28, 0.26, 0.25);
          iron.cyl(0, 0, 0, 0.07, 0, 1.1, 5); iron.pop();
        }
      }
    }

    // ---- gatehouses
    openings.forEach((a, gi) => {
      const x = Math.sin(a) * WALL_R, z = Math.cos(a) * WALL_R, main = gi === 0, home = gi === 3;
      const ry = a + Math.PI; // local +z faces the pit
      for (const g of [stone, trim, iron, wood, dark, gold]) g.push(x, 0, z, ry);
      const W = GATE_W + 5.6;
      stone.color(0.95, 0.92, 0.88); stone.push(0, 0, -1.2); stone.archWall(W, WH + 1.2, 4, GATE_W, GATE_H, 12); stone.pop();
      // voussoirs
      trim.color(1.08, 1.02, 0.95);
      const spring = GATE_H - GATE_W / 2;
      for (let i = 0; i < 13; i++) {
        const t = Math.PI * (i + 0.5) / 13, rr = GATE_W / 2 + 0.45, big = i === 6;
        trim.push(Math.cos(t) * rr, spring + Math.sin(t) * rr, 0.9, 0, 0, t - Math.PI / 2);
        trim.box(0, -0.5, 0, big ? 1.2 : 0.92, big ? 1.5 : 1.0, big ? 0.7 : 0.45, { bottom: true }); trim.pop();
      }
      for (const s of [-1, 1]) {
        for (let j = 0; j < 5; j++) trim.block(s * (GATE_W / 2 + 0.5), j * 0.8, 0.9, j % 2 ? 1.0 : 1.3, 0.78, 0.6, 0.06);
        // flanking towers
        const tx = s * (GATE_W / 2 + 2.6), th = main ? 21 : home ? 13 : 16;
        stone.color(0.9, 0.86, 0.82); stone.cyl(tx, 0, -1.5, 2.5, 2.2, th, 14, { lo: 0.55, open: true });
        trim.color(1.05, 1, 0.94);
        trim.lathe([[2.9, 0, 0.5], [2.8, 1.8, 0.9], [2.45, 2.4, 1]], 14, 0, TAU, { x: tx, z: -1.5 });
        trim.lathe([[2.2, th - 0.5, 0.6], [2.9, th + 0.4, 0.9], [2.9, th + 1.4, 1], [2.4, th + 1.4, 1], [2.4, th + 0.6, 0.6], [0, th + 0.6, 0.6]], 14, 0, TAU, { x: tx, z: -1.5 });
        trim.lathe([[2.36, 9], [2.6, 9.2], [2.6, 9.7], [2.3, 9.9]], 14, 0, TAU, { x: tx, z: -1.5 });
        for (let k = 0; k < 8; k++) { const b = k / 8 * TAU; trim.push(tx + Math.sin(b) * 2.65, th + 1.4, -1.5 + Math.cos(b) * 2.65, b); trim.block(0, 0, 0, 1.1, 1.0, 0.5, 0.06); trim.pop(); }
        iron.color(0.25, 0.23, 0.22).lathe([[0.4, 0], [0.3, 1.2], [1.2, 1.7], [1.4, 2.4], [1.2, 2.4], [0.01, 1.9]], 10, 0, TAU, { x: tx, y: th + 0.6, z: -1.5 });
        const fw = new THREE.Vector3(tx, th + 3.0, -1.5).applyMatrix4(iron.M); this.fires.push({ x: fw.x, y: fw.y, z: fw.z, s: 1.9 });
        // torches beside the door
        iron.color(0.25).box(s * (GATE_W / 2 + 1.5), 3.6, 1.3, 0.12, 0.12, 1.0, { bottom: true });
        iron.lathe([[0.05, 0], [0.3, 0.4], [0.25, 0.42], [0.01, 0.2]], 8, 0, TAU, { x: s * (GATE_W / 2 + 1.5), y: 3.6, z: 1.8 });
        const tw = new THREE.Vector3(s * (GATE_W / 2 + 1.5), 4.05, 1.8).applyMatrix4(iron.M); this.fires.push({ x: tw.x, y: tw.y, z: tw.z, s: 0.6, light: true, gate: gi });
      }
      // tunnel
      dark.color(0.5, 0.45, 0.42);
      for (let k = 0; k < 3; k++) { dark.push(0, 0, -5.2 - k * 4); dark.color(0.5 - k * 0.15); dark.archWall(W, WH + 1, 4, GATE_W, GATE_H, 10); dark.pop(); }
      dark.color(0.08).box(0, 0, -15.5, GATE_W + 1, GATE_H + 1, 0.5);
      // portcullis
      const pg = new Geo(0.5); pg.color(0.3, 0.28, 0.27);
      for (let i = -5; i <= 5; i++) { pg.box(i * 0.62, 0.4, 0, 0.16, GATE_H, 0.16); pg.push(i * 0.62, 0.45, 0, 0, Math.PI); pg.cyl(0, 0, 0, 0.1, 0, 0.5, 4); pg.pop(); }
      for (let j = 0; j < 8; j++) pg.box(0, 0.9 + j * 0.9, 0, GATE_W, 0.14, 0.24, { bottom: true });
      const gate = new THREE.Group(); gate.position.set(x, 0, z); gate.rotation.y = ry;
      this.ironMat ||= patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.7 }));
      const port = new THREE.Mesh(pg.build(), this.ironMat); port.position.z = -0.6; port.castShadow = true; gate.add(port); this.group.add(gate);
      this.gates.push({ port, open: 0, want: 0 });

      if (main) { // the Warden's box
        trim.color(1.1, 1.05, 1.0);
        trim.block(0, WH + 1.2, -1.5, 13, 0.8, 7, 0.1);
        for (let i = -3; i <= 3; i++) trim.block(i * 1.8, WH + 0.2 - 0.0, 1.2, 0.6, 1.0, 1.6, 0.08);
        trim.block(0, WH + 2, 1.7, 12.4, 1.1, 0.4, 0.06);
        gold.color(1.0, 0.72, 0.3).box(0, WH + 3.1, 1.7, 12.6, 0.14, 0.55, { bottom: true });
        for (const s of [-5.6, -2, 2, 5.6]) {
          trim.lathe([[0.55, 0], [0.55, 0.4], [0.38, 0.6], [0.32, 5.2], [0.55, 5.6], [0.55, 6]], 12, 0, TAU, { x: s, y: WH + 2, z: s * s > 9 ? 1.2 : -3.5 });
        }
        stone.color(0.8, 0.75, 0.72).box(0, WH + 2, -4.6, 12, 6, 0.8);
        trim.block(0, WH + 8, -1.5, 13.4, 1.0, 7.4, 0.1);
        // pediment
        for (let i = 0; i < 6; i++) trim.block(0, WH + 9 + i * 0.5, -1.5, 12 - i * 2.1, 0.5, 6.5 - i * 0.3, 0.05);
        gold.push(0, WH + 10.6, 2.0, 0, Math.PI / 2); gold.cyl(0, 0, 0, 1.3, 1.3, 0.3, 20);
        for (let i = 0; i < 16; i++) { gold.push(0, 0.15, 0, i / 16 * TAU, Math.PI / 2); gold.cyl(0, 1.2, 0, 0.22, 0, i % 2 ? 0.9 : 1.5, 4); gold.pop(); }
        gold.pop();
        // throne
        gold.color(0.9, 0.65, 0.3).block(0, WH + 2, -2.2, 1.8, 1.0, 1.4, 0.08); gold.block(0, WH + 2, -2.9, 1.8, 3.6, 0.4, 0.08);
        for (const s of [-1, 1]) gold.cyl(s * 0.8, WH + 5.6, -2.9, 0.15, 0, 0.9, 6);
      } else {
        trim.color(1, 0.96, 0.9).block(0, WH + 1.2, -1.2, W - 3, 0.7, 4.6, 0.1);
        for (let i = -3; i <= 3; i++) trim.block(i * 1.3, WH + 1.9, 0.7, 0.8, 0.9, 0.6, 0.06);
        if (!home) { // iron skull crest over the beast gates
          iron.color(0.35, 0.32, 0.3);
          for (const s of [-1, 1]) iron.tube([[s * 0.6, WH + 2, 0.6], [s * 2.2, WH + 2.6, 1.0], [s * 3.0, WH + 4.2, 1.2], [s * 2.6, WH + 5.8, 1.4]], t => 0.45 * (1 - t) + 0.03, 8);
          iron.push(0, WH + 2.6, 0.8); iron.add(new THREE.IcosahedronGeometry(1.1, 1)); iron.pop();
        }
      }
      for (const g of [stone, trim, iron, wood, dark, gold]) g.pop();
    });

    // ---- stands
    const tiers = 9, r0 = WALL_R + 2.2, y0 = WH + 0.6;
    this.tiers = [];
    const prof = [[WALL_R + 1.5, WH, 0.7], [r0, WH, 0.7], [r0, y0, 0.8]];
    for (let i = 0; i < tiers; i++) {
      const r = r0 + i * 1.7, y = y0 + i * 1.05;
      prof.push([r + 1.7, y, 0.95], [r + 1.7, y + 1.05, 0.6]);
      this.tiers.push({ r: r + 0.85, y });
    }
    const rTop = r0 + tiers * 1.7, yTop = y0 + tiers * 1.05;
    // stands skip the gate towers' footprint only visually; run them all round
    stone.color(0.85, 0.8, 0.76).lathe(prof, 96, 0, TAU, { flip: true });
    // stairways
    for (let i = 0; i < 16; i++) {
      const a = (i + 0.5) / 16 * TAU;
      trim.push(0, 0, 0, a).color(1, 0.95, 0.9);
      for (let k = 0; k < tiers * 2; k++) trim.box(0, y0 - 1 + k * 0.525, -(r0 + k * 0.85) , 1.6, 1.02, 0.86, { skip: 'f' });
      trim.pop();
    }
    // ---- outer colonnade
    const yC = yTop;
    stone.color(0.9, 0.85, 0.8).lathe([[rTop, yTop - 1.05, 0.7], [rTop + 3, yTop - 1.05, 0.9]], 96, 0, TAU, { flip: true });
    const nC = 48;
    for (let i = 0; i < nC; i++) {
      const a = i / nC * TAU, w = TAU * (rTop + 2) / nC;
      stone.push(Math.sin(a) * (rTop + 2), yC - 1.05, Math.cos(a) * (rTop + 2), a + Math.PI).color(0.95, 0.9, 0.85);
      stone.archWall(w + 0.05, 8, 1.6, w * 0.62, 6.4, 8); stone.pop();
      trim.push(Math.sin(a) * (rTop + 1.1), yC - 1.05, Math.cos(a) * (rTop + 1.1), a + Math.PI).color(1.05, 1, 0.95);
      trim.cyl(w / 2, 0, 0, 0.45, 0.38, 7.6, 8, { open: true, lo: 0.7 }); trim.pop();
      if (i % 4 === 2) { // masts
        wood.push(Math.sin(a) * (rTop + 2), yC + 7, Math.cos(a) * (rTop + 2), a).color(0.8, 0.7, 0.6); wood.cyl(0, 0, 0, 0.3, 0.18, 11, 6); wood.pop();
      }
    }
    trim.color(1.05, 1, 0.95).lathe([[rTop + 1.2, yC + 6.9, 0.7], [rTop + 0.8, yC + 7.2, 0.9], [rTop + 0.8, yC + 8.2, 1], [rTop + 3.2, yC + 8.2, 1], [rTop + 3.2, yC + 6.9, 0.8]], 96, 0, TAU, { flip: true });
    stone.color(0.7, 0.65, 0.6).lathe([[rTop + 3, -5, 0.6], [rTop + 3, yC - 1, 0.9]], 64);
    this.rTop = rTop; this.yTop = yTop;

    // ---- plinths for four sentinels between the gates
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, r = WALL_R + 1.2;
      (this.statues ||= []).push({ x: Math.sin(a) * r, y: WH + 2.2, z: Math.cos(a) * r, ry: a + Math.PI });
      trim.push(Math.sin(a) * r, WH, Math.cos(a) * r, a).color(1, 0.95, 0.9); trim.block(0, -0.5, 0, 4.2, 2.7, 4.2, 0.15); trim.pop();
    }

    // ---- the quartermaster's corner by the south door
    this.buildCamp(wood, iron, trim);

    // ---- bones and debris round the rim
    const bone = trim; 
    for (let i = 0; i < 70; i++) {
      const a = R() * TAU, r = WALL_R - 0.8 - R() * R() * 2.2;
      if (openings.some(o => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 0.2)) continue;
      const x = Math.sin(a) * r, z = Math.cos(a) * r, s = 0.15 + R() * 0.45;
      bone.push(x, -s * 0.3, z, R() * 6, R() * 0.5, R() * 0.5).color(0.7 + R() * 0.3, 0.65 + R() * 0.2, 0.6);
      bone.block(0, 0, 0, s * 1.4, s, s, s * 0.25, { lo: 0.6 }); bone.pop();
    }
    for (let i = 0; i < 16; i++) { // discarded spears and stakes
      const a = R() * TAU; if (openings.some(o => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) < 0.25)) continue;
      const r = WALL_R - 1.2 - R();
      wood.push(Math.sin(a) * r, -0.2, Math.cos(a) * r, R() * 6, 0.2 + R() * 0.4).color(0.9, 0.8, 0.7); wood.cyl(0, 0, 0, 0.05, 0.04, 2.6, 5); wood.pop();
    }

    this.stoneMat = surfMat(this.tex, 'wall', { macro: true });
    this.trimMat = surfMat(this.tex, 'flag', { macro: true, bump: 0.6, color: 0xd8c8b0 });
    this.woodMat = surfMat(this.tex, 'wood');
    this.mesh(stone, this.stoneMat); this.mesh(trim, this.trimMat); this.mesh(wood, this.woodMat); this.mesh(iron, this.ironMat);
    this.mesh(dark, this.stoneMat, false, false);
    this.mesh(gold, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 1 })));
  }

  buildCamp(wood, iron, trim) {
    // weapon racks, crates, barrels, an anvil: just outside the fighting circle near the south door
    const at = (a, r, fn, g = [wood, iron, trim]) => { for (const q of g) q.push(Math.sin(a) * r, 0, Math.cos(a) * r, a + Math.PI); fn(); for (const q of g) q.pop(); };
    const crate = (x, y, z, s, ry) => { wood.push(x, y, z, ry).color(1, 0.9, 0.8); wood.box(0, 0, 0, s, s, s, { lo: 0.7 }); wood.color(0.6, 0.5, 0.45); for (const k of [0.08, 0.84]) wood.box(0, s * k, 0, s * 1.04, s * 0.09, s * 1.04); wood.pop(); };
    const barrel = (x, z) => { wood.color(0.9, 0.8, 0.7).lathe([[0.38, 0, 0.6], [0.48, 0.55], [0.38, 1.1], [0, 1.08]], 12, 0, TAU, { x, z }); iron.color(0.3); for (const y of [0.2, 0.85]) iron.cyl(x, y, z, 0.455, 0.455, 0.07, 12, { open: true }); };
    at(0.36, WALL_R - 1.6, () => {
      crate(0, 0, 0, 1.2, 0.2); crate(1.4, 0, -0.2, 1.0, -0.3); crate(0.3, 1.2, 0, 0.8, 0.6); barrel(-1.4, 0); barrel(-2.3, -0.5); barrel(-1.6, 1.0);
    });
    at(-0.36, WALL_R - 1.5, () => {
      wood.color(0.8, 0.7, 0.6);
      for (const s of [-1.5, 1.5]) { wood.box(s, 0, 0, 0.15, 2.2, 0.15); wood.box(s, 0, 0, 0.15, 0.15, 1.2); }
      wood.box(0, 1.8, 0, 3.3, 0.14, 0.14, { bottom: true }); wood.box(0, 0.5, 0.2, 3.3, 0.12, 0.3, { bottom: true });
      iron.color(0.6, 0.6, 0.62);
      for (let i = 0; i < 6; i++) { iron.push(-1.2 + i * 0.48, 0.1, 0.35, 0, -0.18); iron.box(0, 0.5, 0, 0.1, 1.5 + (i % 2) * 0.5, 0.03); iron.box(0, 0.45, 0, 0.4, 0.07, 0.08, { bottom: true }); iron.pop(); }
      // anvil
      wood.push(3.2, 0, 0.6).color(0.7, 0.6, 0.5); wood.cyl(0, 0, 0, 0.5, 0.45, 0.7, 10); wood.pop();
      iron.push(3.2, 0.7, 0.6, 0.4).color(0.3); iron.box(0, 0, 0, 0.5, 0.15, 0.35); iron.box(0, 0.15, 0, 0.3, 0.25, 0.22); iron.box(0, 0.4, 0, 0.9, 0.25, 0.36, { bottom: true });
      iron.push(0.45, 0.55, 0, 0, 0, -Math.PI / 2); iron.cyl(0, 0, 0, 0.14, 0, 0.45, 6); iron.pop(); iron.pop();
      crate(-3, 0, 0, 1, 0.3);
    });
    this.merchant = { ...STALL };

  }

  buildCrowd() {
    // one spectator: torso, head, two arms; `limb` drives the cheer in the vertex shader
    const g = new Geo(1), limb = [];
    const part = (id, fn) => { const n0 = g.count; fn(); for (let i = n0; i < g.count; i++) limb.push(id); };
    const seg = this.q.detail ? 5 : 4;
    part(0, () => { g.color(1); g.lathe([[0.24, 0, 0.5], [0.27, 0.55, 0.9], [0.2, 0.72, 1], [0.01, 0.76, 1]], seg); });
    part(1, () => { g.color(1); g.lathe(this.q.detail ? [[0.01, 0.74, 0.7], [0.13, 0.82], [0.14, 0.95], [0.01, 1.06]] : [[0.08, 0.74, 0.7], [0.15, 0.9], [0.01, 1.06]], seg); });
    for (const s of [-1, 1]) part(s < 0 ? 2 : 3, () => { g.color(0.9); g.box(s * 0.31, 0.22, 0, 0.11, 0.48, 0.12); });
    const geo = g.build(); geo.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 1));
    const R = this.R, spots = [];
    const dens = this.q.crowd ?? 1;
    const gateA = [...GATES, 0];
    for (const [ti, t] of this.tiers.entries()) {
      const n = Math.floor(TAU * t.r / 0.85);
      for (let i = 0; i < n; i++) {
        const a = (i + R() * 0.5) / n * TAU;
        if (R() > dens * 0.92) continue;
        const sec = ((a / TAU * 16 + 0.5) % 1); if (Math.abs(sec - 0.0) < 0.07 || sec > 0.93) continue;
        if (gateA.some((o, k) => Math.abs(Math.atan2(Math.sin(a - o), Math.cos(a - o))) * t.r < (k === 0 ? 9.5 : 8.5) && ti < 5)) continue;
        if ([0, 1, 2, 3].some(k => Math.abs(Math.atan2(Math.sin(a - Math.PI / 4 - k * Math.PI / 2), Math.cos(a - Math.PI / 4 - k * Math.PI / 2))) * t.r < 3 && ti < 2)) continue;
        spots.push([Math.sin(a) * t.r, t.y, Math.cos(a) * t.r, a + Math.PI]);
      }
    }
    this.crowdU = { uExcite: { value: 0.2 }, uTime: shared.uTime };
    const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true }), 'crowd', sh => {
      Object.assign(sh.uniforms, this.crowdU);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float limb; uniform float uTime, uExcite;')
        .replace('#include <color_vertex>', `#include <color_vertex>
vec3 ip = instanceMatrix[3].xyz; float sd = fract(sin(dot(ip.xz, vec2(12.9898, 78.233))) * 43758.5453);
if (limb > 0.5 && limb < 1.5) vColor.rgb = mix(vec3(0.55, 0.36, 0.26), vec3(0.3, 0.19, 0.13), fract(sd * 7.0)) * color.r;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
float ex = clamp(uExcite * (0.5 + sd) + 0.25 * sin(uTime * 0.7 + ip.x * 0.15 + ip.z * 0.1), 0.0, 1.2);
float hop = max(0.0, sin(uTime * (5.0 + sd * 3.0) + sd * 40.0));
if (limb > 1.5) { float s = limb < 2.5 ? -1.0 : 1.0; float up = smoothstep(0.25, 0.6, ex + (fract(sd * 13.0) - 0.5) * 0.5);
  float an = s * up * (2.5 + 0.4 * sin(uTime * 9.0 + sd * 20.0 + s)); vec2 piv = vec2(s * 0.28, 0.68); vec2 d = transformed.xy - piv;
  transformed.xy = piv + vec2(d.x * cos(an) - d.y * sin(an), d.x * sin(an) + d.y * cos(an)); }
transformed.y += hop * 0.28 * smoothstep(0.3, 0.9, ex);
transformed.x += sin(uTime * 1.3 + sd * 30.0) * 0.03 * transformed.y;`);
    });
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    const pal = ['#7a2a20', '#8a6a40', '#3a4a6a', '#6a6458', '#a89878', '#4a5a3a', '#5a3a50', '#9a5a2a', '#c0b8a8', '#40383a'];
    // sectors, so stands behind the camera cost nothing
    const SECT = 8; this.crowd = new THREE.Group(); this.group.add(this.crowd);
    for (let k = 0; k < SECT; k++) {
      const mine = spots.filter(s => Math.min(SECT - 1, Math.floor((s[3] - Math.PI) / TAU * SECT)) === k);
      if (!mine.length) continue;
      const im = new THREE.InstancedMesh(geo, mat, mine.length);
      mine.forEach((s, i) => {
        const sc = 1.15 + R() * 0.3;
        m.compose(new THREE.Vector3(s[0], s[1], s[2]), q.setFromAxisAngle(up, s[3] + (R() - 0.5) * 0.5), new THREE.Vector3(sc, sc, sc));
        im.setMatrixAt(i, m); im.setColorAt(i, c.set(pal[R.int(pal.length)]).multiplyScalar(0.9 + R() * 0.7));
      });
      im.computeBoundingSphere(); im.boundingSphere.radius += 2; im.receiveShadow = false;
      this.crowd.add(im);
    }
  }

  buildBanners() {
    const mk = (tex, list, w, h) => {
      const pos = [], nor = [], uv = [], sway = [], idx = [];
      for (const [x, y, z, ry, s = 1] of list) {
        const base = pos.length / 3, nx = 4, ny = 10, c = Math.cos(ry), sn = Math.sin(ry);
        for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
          const u = i / nx, v = j / ny, lx = (u - 0.5) * w * s, lz = Math.sin(u * 9) * 0.06;
          pos.push(x + lx * c + lz * sn, y - v * h * s, z - lx * sn + lz * c); nor.push(sn, 0, c); uv.push(u, 1 - v); sway.push(v * v * s + v * 0.2);
        }
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const q = base + j * (nx + 1) + i; idx.push(q, q + nx + 1, q + 1, q + 1, q + nx + 1, q + nx + 2); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1)); g.setIndex(idx);
      const m = new THREE.Mesh(g, clothMat(tex, { amp: 0.35 })); m.receiveShadow = true; this.group.add(m); return m;
    };
    const A = [], B = [];
    this.bays.forEach((a, i) => { const r = WALL_R - 0.6; (i % 2 ? A : B).push([Math.sin(a) * r, 7.3, Math.cos(a) * r, a + Math.PI, 1]); });
    for (let i = 0; i < 24; i++) { const a = (i * 2 + 0.5) / 48 * TAU, r = this.rTop + 0.6; (i % 2 ? A : B).push([Math.sin(a) * r, this.yTop + 7.6, Math.cos(a) * r, a + Math.PI, 1.5]); }
    for (const s of [-1, 1]) A.push([s * 3.8, 16, -(WALL_R - 2.3), 0, 0.9]);
    mk(bannerTex('#1e2c5a', '#d8a848', 0), A, 2.2, 5.5);
    mk(bannerTex('#6a1414', '#d8b060', 1), B, 2.2, 5.5);

    // awnings stretched over parts of the stands
    const pos = [], nor = [], uv = [], sway = [], idx = [], col = [];
    for (let k = 0; k < 12; k++) {
      if (k % 3 === 1) continue;
      const a0 = (k * 4 + 2) / 48 * TAU, a1 = a0 + 4 / 48 * TAU, base = pos.length / 3, n = 8;
      const tint = k % 2 ? [0.75, 0.62, 0.45] : [0.6, 0.16, 0.12];
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const u = i / n, v = j / n, a = a0 + (a1 - a0) * (0.04 + 0.92 * u), r = this.rTop + 1.5 - v * 15;
        const aa = a0 + (a1 - a0) / 2 + (a - (a0 + a1) / 2) * (1 - v * 0.55);
        const sag = Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.9 + 0.2) * 1.6;
        pos.push(Math.sin(aa) * r, this.yTop + 17 - v * 6 - sag, Math.cos(aa) * r); nor.push(0, 1, 0); uv.push(u, v); sway.push(Math.sin(u * Math.PI) * Math.sin(v * Math.PI));
        const st = (i >> 1) % 2 ? 0.8 : 1; col.push(tint[0] * st, tint[1] * st, tint[2] * st);
      }
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = base + j * (n + 1) + i; idx.push(q, q + 1, q + n + 1, q + 1, q + n + 2, q + n + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const weave = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.1)'; c.fillRect(i * 8, 0, 8, h); } });
    const aw = new THREE.Mesh(g, clothMat(weave, { amp: 0.5, vc: true })); this.group.add(aw);
  }

  buildCanyon() {
    const R = this.R;
    // value noise for terrain
    const perm = new Float32Array(512).map(() => R());
    const h2 = (x, y) => perm[((x * 73 + y * 151) & 511) ^ ((x * 31) & 255)];
    const vn = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); const a = h2(xi & 255, yi & 255), b = h2((xi + 1) & 255, yi & 255), c = h2(xi & 255, (yi + 1) & 255), d = h2((xi + 1) & 255, (yi + 1) & 255); return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v; };
    const fbm = (x, y, o = 5) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * vn(x, y); x = x * 2.03 + 17; y = y * 2.03 + 31; a *= 0.5; } return s; };
    const NA = this.q.detail ? 220 : 128, NR = this.q.detail ? 48 : 28;
    const pos = [], col = [], idx = [], uv = [];
    this.keep = { x: -150, z: -260 };
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) {
      const a = i / NA * TAU, t = j / NR, r = 50 + (t * t) * 620;
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const n = fbm(x * 0.008 + 50, z * 0.008 + 50), ridge = 1 - Math.abs(fbm(x * 0.012 + 9, z * 0.012 + 3, 4) * 2 - 1);
      let h = -4 + smooth((r - 70) / 160) * (20 + 80 * n) + smooth((r - 220) / 300) * 110 * ridge * ridge * (0.4 + n);
      // a valley opens to the south-west so the low sun gets in
      const open = Math.exp(-(((Math.atan2(Math.sin(a - 4.1), Math.cos(a - 4.1))) / 0.45) ** 2));
      h = h * (1 - open * 0.75) - 2;
      const kd = Math.hypot(x - this.keep.x, z - this.keep.z); h = h + (70 - h) * smooth(1 - (kd - 30) / 50) ;
      // terraces
      const ter = 14, f = h / ter, fl = Math.floor(f); h = (fl + smooth((f - fl - 0.35) / 0.5)) * ter * 0.6 + h * 0.4;
      h += (fbm(x * 0.05, z * 0.05, 3) - 0.5) * 8 * smooth(r / 120);
      if (r < 75) h = -3;
      pos.push(x, h, z); uv.push(x * 0.02, z * 0.02);
      const c = 0.75 + 0.35 * vn(x * 0.05, h * 0.2); col.push(c, c * 0.95, c * 0.9);
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const q = j * (NA + 1) + i; idx.push(q, q + NA + 1, q + 1, q + 1, q + NA + 1, q + NA + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const mat = patch(new THREE.MeshStandardMaterial({ map: this.tex.rock, vertexColors: true, roughness: 0.95 }), 'terrain', sh => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvTW = position; vTN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;').replace('#include <map_fragment>', `
vec3 bw = pow(abs(normalize(vTN)), vec3(4.0)); bw /= bw.x + bw.y + bw.z;
vec3 tc = texture2D(map, vTW.zy * 0.03).rgb * bw.x + texture2D(map, vTW.xz * 0.03).rgb * bw.y + texture2D(map, vTW.xy * 0.03).rgb * bw.z;
diffuseColor.rgb *= tc * 1.1;`);
    });
    this.mesh(g, mat, false, false);

    // the Warden's citadel on the mesa, and spires
    const k = new Geo(0.08); k.color(0.75, 0.7, 0.68);
    const tower = (x, y, z, r, h) => { k.cyl(x, y, z, r, r * 0.85, h, 10, { lo: 0.6 }); k.cyl(x, y + h, z, r * 1.15, r * 1.15, r * 0.5, 10); k.color(0.35, 0.3, 0.38); k.cyl(x, y + h + r * 0.5, z, r * 1.2, 0, r * 3.2, 10); k.color(0.75, 0.7, 0.68); };
    const { x: kx, z: kz } = this.keep;
    k.push(kx, 66, kz, 0.5);
    k.box(0, 0, 0, 60, 26, 40, { lo: 0.6 }); k.box(0, 26, 0, 30, 30, 26, { lo: 0.8 });
    for (const [x, z] of [[-30, -20], [30, -20], [-30, 20], [30, 20]]) tower(x, -10, z, 7, 50);
    tower(0, 50, 0, 9, 40); tower(-14, 40, 8, 5, 34); tower(15, 40, -6, 5, 44);
    k.pop();
    for (let i = 0; i < 9; i++) { const a = 0.6 + i * 0.33 + R() * 0.2, r = 150 + R() * 120; if (Math.sin(a) < -0.3 && Math.cos(a) < 0) continue; tower(Math.sin(a) * r, 0, Math.cos(a) * r, 5 + R() * 4, 60 + R() * 50); }
    this.mesh(k, this.stoneMat, false, false);

  }

  setGate(i, open) { if (this.gates[i]) this.gates[i].want = open ? 1 : 0; }
  update(dt, excite) {
    for (const g of this.gates) { g.open = clamp(g.open + (g.want > g.open ? 1.2 : -0.8) * dt * (Math.abs(g.want - g.open) > 0.001 ? 1 : 0), 0, 1); g.port.position.y = smooth(g.open) * 6.2; }
    this.excite += (excite - this.excite) * (1 - Math.exp(-2.5 * dt));
    this.crowdU.uExcite.value = this.excite;
    this.dT = (this.dT || 0) + dt;
    if (this.decalDirty && this.dT > 0.25) { this.decalT.needsUpdate = true; this.decalDirty = false; this.dT = 0; }
  }
}
