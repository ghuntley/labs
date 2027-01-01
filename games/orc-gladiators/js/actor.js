// A visible fighter: rig, held props, animator, cape and hit reactions.
import * as THREE from 'three';
import { Rig, hold, propGeometry, skinMaterial, shared } from './model.js';
import { BipedAnim, QuadAnim, SpiderAnim } from './anim.js';
import { damp } from './util.js';

export const models = {};
let capeTex = null, strGeo = null, strMat = null;

function ghostMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: shared.uTime, uA: { value: 1 } },
    vertexShader: `#include <common>
#include <skinning_pars_vertex>
varying vec3 vN; varying vec3 vV; varying float vY;
void main(){
#include <beginnormal_vertex>
#include <skinbase_vertex>
#include <skinnormal_vertex>
#include <begin_vertex>
#include <skinning_vertex>
vec4 mv = modelViewMatrix * vec4(transformed, 1.0);
vN = normalize(normalMatrix * objectNormal); vV = normalize(-mv.xyz); vY = position.y;
gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uA; varying vec3 vN; varying vec3 vV; varying float vY;
void main(){ float f = 1.0 - abs(dot(normalize(vN), normalize(vV)));
float w = 0.75 + 0.25 * sin(vY * 18.0 - uTime * 6.0);
gl_FragColor = vec4(vec3(0.2, 0.55, 1.2) * (0.05 + f * f * f * 1.3) * w * uA, 1.0); }`,
  });
}

/** A hanging cloth simulated as a few verlet columns. */
class Cape {
  constructor(actor, color) {
    if (!capeTex) {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
      g.fillStyle = '#bbb'; g.fillRect(0, 0, 128, 256);
      for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`; g.fillRect(Math.random() * 128, Math.random() * 256, 2, 6); }
      const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(40,20,0,0.55)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
      g.fillStyle = '#fff'; g.fillRect(6, 0, 5, 256); g.fillRect(117, 0, 5, 256); g.fillRect(0, 236, 128, 6);
      capeTex = new THREE.CanvasTexture(c); capeTex.colorSpace = THREE.SRGBColorSpace;
    }
    this.nx = 6; this.ny = 9; this.actor = actor;
    const geo = new THREE.PlaneGeometry(1, 1, this.nx - 1, this.ny - 1);
    this.mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color, map: capeTex, roughness: 0.9, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    const n = this.nx * this.ny; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.init = false;
    this.len = 1.25; this.v = new THREE.Vector3(); this.c = new THREE.Vector3();
  }
  update(dt, t) {
    const { nx, ny, p, o, v } = this, a = this.actor, s = a.scale, chest = a.rig.b.chest, seg = this.len * s / (ny - 1);
    chest.getWorldPosition(this.c);
    for (let i = 0; i < nx; i++) {
      const u = i / (nx - 1) * 2 - 1;
      v.set(u * 0.2, 0.2 - Math.abs(u) * 0.03, -0.13 + Math.abs(u) * 0.05); chest.localToWorld(v);
      p[i * 3] = v.x; p[i * 3 + 1] = v.y; p[i * 3 + 2] = v.z;
    }
    if (!this.init || Math.hypot(p[0] - o[0], p[2] - o[2]) > 5 * s) {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < 3; k++) { const q = (j * nx + i) * 3 + k; p[q] = p[i * 3 + k] - (k === 1 ? j * seg : 0); o[q] = p[q]; }
      this.init = true;
    }
    for (let i = 0; i < nx * 3; i++) o[i] = p[i];
    if (dt <= 0) return;
    const h = Math.min(dt, 1 / 30), g = 9.8 * s * h * h;
    const fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = (j * nx + i) * 3, w = Math.sin(t * 3 + i * 0.9 + j * 0.7) * 0.6 * s * h * h * 3;
      for (let k = 0; k < 3; k++) { const d = Math.max(-seg * 0.5, Math.min(seg * 0.5, (p[q + k] - o[q + k]) * 0.94)); o[q + k] = p[q + k]; p[q + k] += d; }
      p[q + 1] -= g * 1.5; p[q] += w - fx * g * 0.25; p[q + 2] += w * 0.7 - fz * g * 0.25;
    }
    for (let it = 0; it < 3; it++) for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = (j * nx + i) * 3, up = q - nx * 3;
      let dx = p[q] - p[up], dy = p[q + 1] - p[up + 1], dz = p[q + 2] - p[up + 2], d = Math.hypot(dx, dy, dz) || 1e-4, k = (d - seg) / d;
      p[q] -= dx * k; p[q + 1] -= dy * k; p[q + 2] -= dz * k;
      if (i < nx - 1) {
        const r = q + 3, wseg = (0.4 + 0.45 * j / ny) * s / (nx - 1);
        dx = p[r] - p[q]; dy = p[r + 1] - p[q + 1]; dz = p[r + 2] - p[q + 2]; d = Math.hypot(dx, dy, dz) || 1e-4; k = (d - wseg) / d * 0.5;
        p[q] += dx * k; p[q + 1] += dy * k; p[q + 2] += dz * k; p[r] -= dx * k; p[r + 1] -= dy * k; p[r + 2] -= dz * k;
      }
      // stay behind the back
      const rx = p[q] - this.c.x, rz = p[q + 2] - this.c.z, f = rx * fx + rz * fz, lim = -(0.16 + 0.1 * j / ny) * s;
      if (f > lim && !a.anim.dead) { p[q] -= fx * (f - lim); p[q + 2] -= fz * (f - lim); }
      if (p[q + 1] < 0.05) p[q + 1] = 0.05;
      const top = p[i * 3 + 1] - j * seg * 0.45;
      if (p[q + 1] > top && !a.anim.dead) p[q + 1] = top;
    }
    const pos = this.mesh.geometry.attributes.position; pos.array.set(p); pos.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.removeFromParent(); }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _e = new THREE.Euler();

export class Actor {
  constructor(look, scale = 1, o = {}) {
    this.look = look; this.scale = scale; this.baseScale = scale;
    const model = models[look.model];
    this.rig = new Rig(model, look.parts || null, { tint: o.tint || look.tint, tint2: look.tint2, all: look.all, glow: look.glow });
    this.root = new THREE.Group(); this.body = this.rig.root; this.root.add(this.body);
    this.root.scale.setScalar(scale);
    this.height = look.height * scale;
    if (look.ghost) { this.rig.mat.dispose(); this.rig.mat = this.rig.mesh.material = ghostMaterial(); this.rig.mesh.castShadow = false; }
    this.u = this.rig.mat.userData.u;
    if (look.anim === 'quad') this.anim = new QuadAnim(this.rig);
    else if (look.anim === 'spider') this.anim = new SpiderAnim(this.rig);
    else this.anim = new BipedAnim(this.rig, look.style, { hold2: look.hold2, jaw: look.jaw, stride: look.stride, wide: look.wide, deep: look.deep, lie: look.lie });
    this.props = [];
    this.arm(look);
    if (look.cape && o.cape !== false) this.cape = new Cape(this, look.cape);
    this.yaw = 0; this.flash = 0; this.flashC = [1, 1, 1]; this.kick = new THREE.Vector3(); this.freeze = 0; this.fade = 0; this.grow = 1; this.t = 0;
    this.aura = null;
  }
  arm(look) {
    for (const p of this.props) p.removeFromParent();
    this.props = []; this.held = {}; this.anim.held = this.held;
    const arms = models.arms, ws = look.ws || 1;
    for (const s of 'RL') if (look[s]) { const m = hold(this.rig, arms, look[s], s, { scale: ws }); this.props.push(m); this.held[s] = m; }
    if (look.shield) {
      const m = new THREE.Mesh(propGeometry(arms, look.shield), this.rig.propMat ||= skinMaterial(arms));
      m.castShadow = true; m.scale.setScalar(look.shield === 'gshield' ? 0.85 : 1);
      this.shield = m; this.body.add(m); this.props.push(m);
    }
    if (look.style === 'bow' && this.held.L) {
      strGeo ||= new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      strMat ||= new THREE.LineBasicMaterial({ color: 0xd8ccb0 });
      this.string = new THREE.Line(strGeo.clone(), strMat); this.string.frustumCulled = false; this.body.add(this.string); this.props.push(this.string);
      this.nocked = new THREE.Mesh(propGeometry(arms, 'arrow'), this.rig.propMat); this.nocked.scale.setScalar(1.25); this.body.add(this.nocked); this.props.push(this.nocked);
    }
  }
  redress(look) {
    this.look = look; this.rig.dress(look.parts);
    if (this.string) { this.string.geometry.dispose(); this.string = null; }
    this.arm(look);
  }
  attach(scene) { scene.add(this.root); if (this.cape) scene.add(this.cape.mesh); return this; }
  dispose() {
    this.rig.dispose(); this.rig.propMat?.dispose(); this.cape?.dispose(); this.string?.geometry.dispose(); this.root.removeFromParent();
  }
  /** World position of a named point. */
  point(name, out) {
    const b = this.rig.b;
    if (name === 'tip') {
      const w = this.held.R || this.held.L;
      if (w) { const tip = w.userData.meta.tip; const bb = w.geometry.boundingBox; if (tip) out.set(tip[0], tip[1], tip[2]); else out.set(0, bb.max.y * 0.85, 0); return w.localToWorld(out); }
      name = 'handR';
    }
    if (name === 'chest' || !b[name]) { const c = b.chest || b.body; if (c) { c.getWorldPosition(out); if (b.chest) out.y += 0.1 * this.scale; return out; } return out.copy(this.root.position).setY(this.height * 0.6); }
    return b[name].getWorldPosition(out);
  }
  hitFlash(r, g, b, a = 1) { this.flashC[0] = r; this.flashC[1] = g; this.flashC[2] = b; this.flash = a; }

  update(dt, st) {
    this.t += dt;
    let adt = dt;
    if (this.freeze > 0) { this.freeze -= dt; adt = dt * 0.05; }
    this.grow = damp(this.grow, st.grow || 1, 6, dt);
    const s = this.baseScale * this.grow; this.scale = s; this.root.scale.setScalar(s); this.height = this.look.height * s;
    this.root.rotation.y = this.yaw;
    this.kick.multiplyScalar(Math.exp(-12 * dt));
    // kick is in world space
    const c = Math.cos(this.yaw), sn = Math.sin(this.yaw);
    this.body.position.set((this.kick.x * c - this.kick.z * sn) / s, 0, (this.kick.x * sn + this.kick.z * c) / s);
    st.speed = (st.wspeed || 0) / s;
    if (!st.skip || adt === 0) this.anim.update(st.acc ?? adt, st);
    if (this.u) {
      this.flash = Math.max(0, this.flash - dt * 9);
      const f = this.flash * this.flash, au = this.aura;
      for (const u of [this.u, this.rig.propMat?.userData.u]) {
        if (!u) continue;
        if (f > 0.001) u.uFlash.value.set(this.flashC[0], this.flashC[1], this.flashC[2], f); else u.uFlash.value.w = 0;
        if (au) u.uAura.value.set(au[0], au[1], au[2], au[3] * (0.75 + 0.25 * Math.sin(this.t * 6))); else u.uAura.value.w = 0;
        u.uFade.value = this.fade;
      }
    } else this.rig.mat.uniforms.uA.value = 1 - this.fade;
    if (this.shield || this.string || this.cape) this.root.updateMatrixWorld(true);
    if (this.shield) {
      this.rig.b.foreL.getWorldPosition(_v); this.rig.b.handL.getWorldPosition(_w);
      this.body.worldToLocal(_v); this.body.worldToLocal(_w);
      this.shield.position.lerpVectors(_v, _w, 0.55);
      const dead = this.anim.dead;
      _e.set(0.05 - dead * 1.5, 0.25 + this.anim.cur[4] * 0.3, 0, 'YXZ'); this.shield.quaternion.setFromEuler(_e);
      this.shield.position.add(_u.set(0.02, -0.02, 0.07).applyQuaternion(this.shield.quaternion));
    }
    if (this.string) {
      const bow = this.held.L, tip = bow.userData.meta.tip, a = this.string.geometry.attributes.position;
      bow.localToWorld(_v.set(tip[0], tip[1], tip[2])); this.body.worldToLocal(_v);
      bow.localToWorld(_w.set(tip[0], -tip[1], tip[2])); this.body.worldToLocal(_w);
      const drawing = this.anim.draw > 0;
      if (drawing) { this.rig.b.gripR.getWorldPosition(_u); this.body.worldToLocal(_u); } else _u.lerpVectors(_v, _w, 0.5);
      a.setXYZ(0, _v.x, _v.y, _v.z); a.setXYZ(1, _u.x, _u.y, _u.z); a.setXYZ(2, _w.x, _w.y, _w.z); a.needsUpdate = true;
      this.nocked.visible = drawing;
      if (drawing) {
        bow.localToWorld(_v.set(0, 0.08, 0)); this.body.worldToLocal(_v);
        _w.subVectors(_v, _u).normalize();
        this.nocked.position.copy(_u).addScaledVector(_w, 0.6); this.nocked.quaternion.setFromUnitVectors(_z, _w);
      }
    }
    if (this.cape) { this.cape.update(dt, this.t); this.cape.mesh.visible = this.fade < 0.5 && this.root.visible; }
  }
}
const _z = new THREE.Vector3(0, 0, 1);
