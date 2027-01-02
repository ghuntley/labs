// A visible character: rig, held props, animator, cloak and hit reactions.
import * as THREE from './three.js';
import { Rig, loadModel, shared } from './model.js';
import { BipedAnim, QuadAnim, SpiderAnim } from './anim.js';
import { HumanAnim } from './human.js';
import { BlobAnim, BallAnim, WormAnim, TentacleAnim, OctoAnim, FlyAnim, RaptorAnim, CrawlerAnim } from './creatures.js';
import { makeProp, PROPS } from './props.js';
import { LIGHTS, withLights, lightKey } from './light.js';
import { patch } from './atmos.js';
import { lookOf } from './looks.js';

export const models = {};
const pending = {};
export function need(name) {
  const L = lookOf(name), list = L.prop ? (L.crew || []).map(c => lookOf(c).model) : [L.model];
  return Promise.all(list.map(m => models[m] || (pending[m] ||= loadModel(m).then(x => (models[m] = x)).catch(e => { delete pending[m]; throw e; }))));
}
/** Frees GPU memory held by characters the next chapter does not use. They upload again if needed. */
export function release(keep) {
  const used = new Set(keep.flatMap(n => { const L = lookOf(n); return L.prop ? (L.crew || []).map(c => lookOf(c).model) : [L.model]; }));
  for (const k in models) if (!used.has(k)) { const m = models[k]; m.map.dispose(); m.normalMap.dispose(); m.orm.dispose(); for (const g of m.cache.values()) g.dispose(); }
}
export const ready = name => { const L = lookOf(name); return L.prop ? (L.crew || []).every(c => models[lookOf(c).model]) : !!models[L.model]; };

const ANIMS = { blob: BlobAnim, ball: BallAnim, worm: WormAnim, tentacle: TentacleAnim, octo: OctoAnim, fly: FlyAnim, raptor: RaptorAnim, crawler: CrawlerAnim };

let capeTex = null;
/** The Nightgaunt cloak: a hanging cloth simulated as a few verlet columns. */
class Cape {
  constructor(actor) {
    if (!capeTex) {
      const W = 256, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
      let s = 11; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#d8d8e0'); gr.addColorStop(0.7, '#b8b8c4'); gr.addColorStop(1, '#807c88'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      for (let i = 0; i < 2600; i++) { g.fillStyle = r() < 0.5 ? `rgba(0,0,0,${r() * 0.12})` : `rgba(255,255,255,${r() * 0.1})`; g.fillRect(r() * W, r() * H, 1 + r() * 2, 4 + r() * 14); }
      // leathery wing struts fanning from the shoulders
      for (let i = -3; i <= 3; i++) {
        g.strokeStyle = 'rgba(20,16,30,0.55)'; g.lineWidth = 5 - Math.abs(i) * 0.6; g.beginPath(); g.moveTo(W / 2 + i * 22, 10); g.quadraticCurveTo(W / 2 + i * 34, H * 0.4, W / 2 + i * 42, H); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(W / 2 + i * 22 + 3, 10); g.quadraticCurveTo(W / 2 + i * 34 + 3, H * 0.4, W / 2 + i * 42 + 3, H); g.stroke();
      }
      // scalloped, ragged hem
      g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) { const u = ((x - W / 2) / 42 + 10) % 1; g.lineTo(x, H - 4 - Math.sin(u * Math.PI) * 34 - r() * 12); }
      g.lineTo(W, H); g.fill();
      capeTex = new THREE.CanvasTexture(c); capeTex.colorSpace = THREE.SRGBColorSpace;
    }
    this.nx = 11; this.ny = 12; this.actor = actor;
    const geo = new THREE.PlaneGeometry(1, 1, this.nx - 1, this.ny - 1);
    const mat = patch(new THREE.MeshStandardMaterial({ color: 0x4a4456, map: capeTex, alphaTest: 0.5, roughness: 0.7, side: THREE.DoubleSide }), 'cape' + lightKey(), sh => {
      Object.assign(sh.uniforms, LIGHTS, { uKey: shared.uKey });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = withLights(sh.fragmentShader, { scatter: true }).replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 uKey;`)
        .replace('#include <emissivemap_fragment>', 'gScatter = vec3(0.9, 0.5, 1.0); gThrough = 0.8;')
        .replace('#include <aomap_fragment>', `practical(vW, 1.0);
float fr = 1.0 - abs(dot(normal, normalize(vViewPosition)));
reflectedLight.indirectDiffuse += uKey * material.diffuseColor * 0.8 + uRim * fr * fr * fr * 0.25;`);
    });
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    const n = this.nx * this.ny; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.init = false; this.acc = 0;
    this.len = 1.2; this.v = new THREE.Vector3(); this.c = new THREE.Vector3();
  }
  update(dt, t) {
    const { nx, ny, p, o, v } = this, a = this.actor, chest = a.rig.b.upperChest, seg = this.len / (ny - 1), floor = a.root.position.y + 0.04;
    chest.getWorldPosition(this.c);
    for (let i = 0; i < nx; i++) {
      const u = i / (nx - 1) * 2 - 1;
      v.set(u * 0.23, 0.19 - u * u * 0.07, -0.13 + u * u * 0.1); chest.localToWorld(v);
      p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z;
    }
    // the back turns with the shoulders, which in a fighting stance is well off the way the feet point
    const e = (nx - 1) * 3; let fx = -(p[e + 2] - p[2]), fz = p[e] - p[0]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
    if (!this.init || Math.hypot(p[0] - o[0], p[2] - o[2]) > 4) {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < 3; k++) { const q = (j * nx + i) * 3 + k; p[q] = p[i * 3 + k] - (k === 1 ? j * seg : k === 0 ? fx * j * 0.01 : fz * j * 0.01); o[q] = p[q]; }
      this.init = true;
    }
    for (let i = 0; i < nx * 3; i++) o[i] = p[i];
    // fixed steps keep the cloth the same weight at any frame rate
    const h = 1 / 60; this.acc = Math.min(this.acc + dt, h * 4);
    const g = 9.8 * h * h, wind = a.wind || 0;
    while (this.acc >= h - 1e-6) {
      this.acc -= h;
      for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
        const q = (j * nx + i) * 3, w = Math.sin(t * 2.3 + i * 0.7 + j * 0.5) * 0.5 * h * h, down = j / (ny - 1), u = i / (nx - 1) * 2 - 1;
        for (let k = 0; k < 3; k++) { const d = Math.max(-seg * 0.6, Math.min(seg * 0.6, (p[q + k] - o[q + k]) * 0.94)); o[q + k] = p[q + k]; p[q + k] += d; }
        const back = g * (0.1 + wind * 3);
        p[q + 1] -= g * 1.8 - (wind ? Math.sin(t * 20 + j + i) * g : 0); p[q] += w - fx * back; p[q + 2] += w * 0.7 - fz * back;
        // heavy cloth remembers its hang, so it never bunches up on the shoulders
        if (!wind) {
          const sp = u * 0.2 * down, pull = 0.035 * (1 - down * 0.7);
          const rx = p[i * 3] + fz * sp - fx * 0.12 * down, ry = p[i * 3 + 1] - j * seg * 0.98, rz = p[i * 3 + 2] - fx * sp - fz * 0.12 * down;
          p[q] += (rx - p[q]) * pull; p[q + 1] += (ry - p[q + 1]) * pull; p[q + 2] += (rz - p[q + 2]) * pull;
        }
      }
      for (let it = 0; it < 3; it++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
        const q = (j * nx + i) * 3, up = q - nx * 3;
        let dx = p[q] - p[up], dy = p[q + 1] - p[up + 1], dz = p[q + 2] - p[up + 2], d = Math.hypot(dx, dy, dz) || 1e-4, k = (d - seg) / d * (d < seg ? 0.5 : 1);
        p[q] -= dx * k; p[q + 1] -= dy * k; p[q + 2] -= dz * k;
        if (i < nx - 1) {
          const r = q + 3, wseg = (0.46 + 0.4 * j / ny) / (nx - 1);
          dx = p[r] - p[q]; dy = p[r + 1] - p[q + 1]; dz = p[r + 2] - p[q + 2]; d = Math.hypot(dx, dy, dz) || 1e-4; k = (d - wseg) / d * (d < wseg ? 0.15 : 0.5);
          p[q] += dx * k; p[q + 1] += dy * k; p[q + 2] += dz * k; p[r] -= dx * k; p[r + 1] -= dy * k; p[r + 2] -= dz * k;
        }
        // stay behind the back and legs, wrapping a little around the sides
        const rx = p[q] - this.c.x, rz = p[q + 2] - this.c.z, f = rx * fx + rz * fz, side = rx * fz - rz * fx, lim = -(0.16 + 0.1 * j / ny) + Math.min(0.14, side * side * 1.2);
        if (f > lim) { p[q] -= fx * (f - lim); p[q + 2] -= fz * (f - lim); }
        if (p[q + 1] < floor) p[q + 1] = floor;
        const top = p[i * 3 + 1] - j * seg * (wind ? 0.05 : 0.6);
        if (p[q + 1] > top) p[q + 1] = top;
      }
    }
    const pos = this.mesh.geometry.attributes.position, P = pos.array; P.set(p);
    // folds that deepen toward the hem
    for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = (j * nx + i) * 3, f = Math.cos(i * Math.PI * 0.8 + 0.6) * 0.045 * (j / ny);
      P[q] -= fx * f; P[q + 2] -= fz * f;
    }
    pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

const _m4 = new THREE.Matrix4(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _eu = new THREE.Euler(0, 0, 0, 'YXZ');
function grip(rig, name, side, s = 1) {
  const m = makeProp(name, { s }), g = rig.model.head.grip[side];
  _m4.set(g[0], g[3], g[6], 0, g[1], g[4], g[7], 0, g[2], g[5], g[8], 0, 0, 0, 0, 1);
  m.quaternion.setFromRotationMatrix(_m4); m.userData.base = m.quaternion.clone();
  rig.b['grip' + side].add(m); return m;
}

export function partsFor(model, gear = []) {
  const opt = model.head.gear || [];
  return model.head.parts.map(p => p.name).filter(n => !opt.includes(n) || gear.includes(n));
}

const stub = { play() {}, stop() {}, hit() {}, update() {}, dead: 0, busy: false };

export class Actor {
  constructor(name, o = {}) {
    const look = this.look = { ...lookOf(name), ...o.look };
    this.name = name; this.scale = this.baseScale = (look.s || 1) * (o.s || 1);
    this.root = new THREE.Group(); this.body = new THREE.Group(); this.root.add(this.body); this.body.scale.setScalar(this.scale);
    this.yaw = 0; this.flash = 0; this.flashC = [1, 1, 1]; this.kick = new THREE.Vector3(); this.freeze = 0; this.fade = 0; this.t = Math.random() * 5; this.aura = null; this.held = {}; this.crew = [];
    if (look.prop) {
      this.prop = makeProp(look.prop); this.body.add(this.prop); this.anim = stub; this.height = (look.h || 1) * this.scale;
      (look.crew || []).forEach((c, i) => { const a = new Actor(c, { s: 1.1 }); a.root.position.set(...PROPS[look.prop].marks[i ? 'seat2' : 'seat']); a.root.position.x -= 0.3; this.body.add(a.root); this.crew.push(a); });
      return;
    }
    const model = models[look.model];
    let tint = look.tint, all = o.all || look.all;
    if (look.vary) { const k = 0.85 + Math.random() * 0.3; all = [k, 0.9 + Math.random() * 0.2, 0.85 + Math.random() * 0.25]; this.scale = this.baseScale = this.scale * (0.92 + Math.random() * 0.16); this.body.scale.setScalar(this.scale); }
    this.rig = new Rig(model, o.parts || partsFor(model, look.gear), { tint, tint2: o.tint2 || look.tint2, all, glow: look.glow, swap: look.swap });
    this.body.add(this.rig.root);
    this.height = model.head.hi[1] * this.scale;
    this.u = this.rig.mat.userData.u;
    if (look.anim === 'human') this.anim = new HumanAnim(this.rig, { style: look.style, idle: o.idle });
    else if (look.anim === 'quad') this.anim = new QuadAnim(this.rig, look);
    else if (look.anim === 'spider') this.anim = new SpiderAnim(this.rig);
    else if (look.anim === 'biped') this.anim = new BipedAnim(this.rig, o.calm && !look.R ? 'calm' : look.style, { wide: look.wide, deep: look.deep, jaw: look.jaw, stride: look.stride, lie: look.lie, hunch: look.hunch });
    else this.anim = new ANIMS[look.anim](this.rig, look);
    if (!o.unarmed) for (const s of 'RL') if (look[s]) this.held[s] = grip(this.rig, look[s], s, look.ws || 1);
    this.anim.held = this.held;
    if (o.chair) { this.chair = makeProp('wheelchair'); this.root.add(this.chair); }
    if (look.cart) { this.cart = makeProp('shopcart'); this.cart.position.set(0.1, 0, 0.95); this.root.add(this.cart); }
  }
  dress(parts) { const k = parts.join(); if (k !== this.dressed) { this.dressed = k; this.rig.dress(parts); } }
  setCape(on) {
    if (on && !this.cape && this.rig) { this.cape = new Cape(this); this.root.parent?.add(this.cape.mesh); }
    else if (!on && this.cape) { this.cape.dispose(); this.cape = null; }
  }
  attach(scene) { scene.add(this.root); if (this.cape) scene.add(this.cape.mesh); return this; }
  dispose() { this.rig?.dispose(); this.cape?.dispose(); for (const c of this.crew) c.dispose(); this.root.removeFromParent(); }
  play(a, o) { return this.anim.play(a, o); }
  /** World position of a named point. */
  point(name, out) {
    const b = this.rig?.b;
    const bone = b && (b[name] || (name === 'chest' && (b.body || b.s0 || b.hips)) || (name === 'handR' && (b.gripR || b.head)));
    if (bone) return bone.getWorldPosition(out);
    return out.copy(this.root.position).setY(this.root.position.y + this.height * 0.6);
  }
  hitFlash(r, g, b, a = 1) { this.flashC[0] = r; this.flashC[1] = g; this.flashC[2] = b; this.flash = a; }

  update(dt, st) {
    this.t += dt;
    let adt = dt;
    if (this.freeze > 0) { this.freeze -= dt; adt = dt * 0.05; }
    if (st.frozen) adt = 0;
    this.root.rotation.y = this.yaw;
    this.kick.multiplyScalar(Math.exp(-12 * dt));
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw), L = this.look;
    const hover = L.hover ? L.hover + Math.sin(this.t * 2.2) * 0.12 : 0;
    this.body.position.set(this.kick.x * c - this.kick.z * sn, (st.dead ? 0 : hover) + (L.lift || 0) * (st.ground ? 0 : 1), this.kick.x * sn + this.kick.z * c);
    st.speed = (st.wspeed || 0) / this.scale;
    if (L.hover) { st.air = !st.dead; st.speed = 0; }
    if (this.prop) {
      const d = this.prop.userData.parts.drum; if (d) d.rotation.x += dt * (4 + (st.wspeed || 0) * 1.5);
      if (this.crew.length) { this.prop.position.y = Math.abs(Math.sin(this.t * 30)) * 0.02; for (const k of this.crew) { if (!k.anim.busy && Math.random() < dt * 1.5) k.play('cheer'); k.update(dt, {}); } }
      return;
    }
    if (this.chair) { st.pose = st.talk ? 'sitTalk' : 'sit'; st.speed = 0; }
    if (this.cart) st.hold = true;
    if (!st.skip) this.anim.update(st.acc ?? adt, st);
    this.flash = Math.max(0, this.flash - dt * 9);
    const f = this.flash * this.flash, au = this.aura, u = this.u;
    if (f > 0.001) u.uFlash.value.set(this.flashC[0], this.flashC[1], this.flashC[2], f); else u.uFlash.value.w = 0;
    if (au) u.uAura.value.set(au[0], au[1], au[2], au[3] * (0.75 + 0.25 * Math.sin(this.t * 6))); else u.uAura.value.w = 0;
    u.uFade.value = this.fade;
    if (this.held.L && L.L === 'bow') {
      // keep the bow upright whatever the wrist is doing
      this.root.updateMatrixWorld(true);
      const bow = this.held.L; bow.parent.getWorldQuaternion(_qa).invert();
      bow.quaternion.copy(_qa).multiply(_qb.setFromEuler(_eu.set(0, this.yaw + 0.3, 0.15)));
    }
    if (this.cape) {
      const show = this.root.visible && !st.dead && !st.noCape && this.fade < 0.5;
      if (show) { this.root.updateMatrixWorld(true); this.cape.update(dt, this.t); } else this.cape.init = false;
      this.cape.mesh.visible = show;
    }
  }
}
