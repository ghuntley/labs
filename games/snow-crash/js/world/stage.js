// A built set: static geometry, props, lights and per-frame life.
import * as THREE from '../gfx/three.js';
import { Kit, disposeTree } from '../gfx/kit.js';
import { loadSurfs, glow } from '../gfx/mats.js';
import { model, Fleet, loadModels, MODELS } from '../gfx/models.js';
import { makeWater } from '../gfx/water.js';
import { rng } from '../../core/util.js';
import { dress } from './dress.js';
import { Contacts, CONTACT } from '../gfx/decals.js';

export const PAINTS = [0x8a1c1c, 0x1c3a6a, 0xc8c8c8, 0x202226, 0x6a7078, 0x2a4a3a, 0xb0a080, 0xe8e8e8, 0x5a2a4a, 0x30343c];

export class Stage {
  constructor(R, seed = 1) {
    this.R = R; this.k = new Kit(); this.rand = rng(seed); this.group = new THREE.Group();
    this.k.lo = !R.q.detail; this.k.glows = []; this.dens = R.q.dens;
    this.props = []; this.ticks = []; this.fires = []; this.spots = []; this.crowd = []; this.extra = []; this.fleets = [];
    this.mood = 'night'; this.over = {}; this.refl = 0; this.shadowR = 30; this.bounds = null; this.water = null;
    this.anchor = new THREE.Vector3(); this.solids = [];
  }
  setMood(m, over = {}) { this.mood = m; this.over = over; this.k.night = !['day', 'golden', 'overcast', 'bright'].includes(m); this.night = this.k.night; }
  // Queue a Blender model; identical static ones are instanced.
  prop(name, x, y, z, ry = 0, c = 0x808080, s = 1, o) { this.props.push({ name, x, y, z, ry, c, s, ...o }); return this; }
  live(name, x, y, z, ry = 0, c = 0x808080, s = 1) { const p = { name, x, y, z, ry, c, s, live: true }; this.props.push(p); return p; }
  tick(f) { this.ticks.push(f); }
  fire(x, y, z, s = 1) { this.fires.push({ x, y, z, s }); this.k.light(x, y + 1.5 * s, z, 0xff7a30, 12 * s + 4, 1.4, { fl: 1, p: 40 * s }); }
  add(o) { this.group.add(o); return o; }

  async finish(more = []) {
    await Promise.all([loadSurfs(this.k.need), loadModels([...this.props.map(p => p.name), ...more])]);
    this.R.setMood(this.mood, this.over);
    if (this.sim) dress(this, this.sim);
    CONTACT.uFog.value.set(this.R.scene.fog.near, this.R.scene.fog.far);
    CONTACT.uK.value = this.R.q.ao ? 0.8 : 1;
    this.contacts = new Contacts(160, true); this.group.add(this.contacts.mesh);
    // indoors the key light stands in for ceiling lamps, so walls and roofs don't block it
    this.R.haze = this.R.q.lamps ? this.k.haze() : [];
    this.k.build(this.group, { shadow: !this.R.mood.inside });
    const by = {};
    for (const p of this.props) {
      if (p.live) { const o = p.obj = model(p.name, p.c); o.position.set(p.x, p.y, p.z); o.rotation.y = p.ry; o.scale.setScalar(p.s); this.group.add(o); }
      else (by[p.name] ||= []).push(p);
    }
    for (const [n, list] of Object.entries(by)) {
      const f = new Fleet(n, list.length, { shadow: MODELS[n].size[1] < 60 });
      for (const p of list) f.add(p.x, p.y, p.z, p.ry, p.c, p.s, p.rx || 0, p.rz || 0);
      f.end(); f.mesh.computeBoundingSphere(); f.mesh.frustumCulled = true; this.group.add(f.mesh); this.fleets.push(f);
    }
    let b = this.bounds;
    if (!b) { b = [-60, -60, 60, 60]; for (const l of this.k.lights) { b[0] = Math.min(b[0], l.x - 20); b[1] = Math.min(b[1], l.z - 20); b[2] = Math.max(b[2], l.x + 20); b[3] = Math.max(b[3], l.z + 20); } }
    this.R.bakeField(this.k.lights, ...b);
    if (this.water) { this.sea = this.add(makeWater(this.R, this.water)); }
    this.R.water = !!this.water; this.R.reflY = this.water ? this.water.y || 0 : this.refl; this.R.shadowR = this.shadowR;
    if (this.k.glows.length) this.halos();
    this.after?.();
    this.R.scene.add(this.group);
    return this;
  }
  // Soft halos around lamps, one draw call.
  halos() {
    const n = this.k.glows.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), c = new THREE.Color();
    this.k.glows.forEach(([p, cc], i) => { pos.set([p.x, p.y, p.z], i * 3); c.set(cc); col.set([c.r, c.g, c.b], i * 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true, uniforms: { uS: { value: this.R.h * 2.2 } },
      vertexShader: 'uniform float uS; varying vec3 vC; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mv; gl_PointSize = min(uS * 3. / -mv.z, 200.); vC *= 1. - smoothstep(150., 600., -mv.z); }',
      fragmentShader: 'varying vec3 vC; void main(){ float r = max(0., 1. - length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vC * r * r * r * .5, 1.); }' });
    const pts = new THREE.Points(g, m); pts.frustumCulled = false; pts.renderOrder = 5; this.add(pts);
  }
  update(dt, t, cam, fx, focus) {
    if (this.sea) this.sea.userData.follow(cam);
    for (const f of this.ticks) f(dt, t, cam, fx);
    if (fx) for (const f of this.fires) if (Math.abs(f.x - focus.x) + Math.abs(f.z - focus.z) < 160) { fx.fire(f.x, f.y, f.z, f.s, dt); fx.sprite(f.x, f.y + 0.6 * f.s, f.z, 2.2 * f.s, 0xff6a20, 0.5); }
  }
  dispose() {
    this.contacts?.dispose();
    for (const f of this.fleets) { f.mesh.removeFromParent(); f.dispose(); }
    disposeTree(this.group);
  }
}
export { glow };
