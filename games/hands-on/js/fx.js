// Particles, shock rings and the shared golden star.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import * as TX from './textures.js';
import { slab } from './geo.js';
import { TABLE_Y } from './layout.js';

const N = 400;

export class Fx {
  constructor(scene) {
    this.scene = scene; this.scale = 1;
    this.pos = new Float32Array(N * 3); this.col = new Float32Array(N * 3);
    this.p = Array.from({ length: N }, () => ({ life: 0, max: 1, v: new THREE.Vector3(), c: new THREE.Color(), g: 0, drag: 2 }));
    this.next = 0;
    const g = (this.geo = new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.pos.fill(-10);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ map: TX.glowDot(), size: 0.035, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.points.frustumCulled = false; scene.add(this.points);

    const rg = new THREE.RingGeometry(0.9, 1, 48);
    this.rings = Array.from({ length: 6 }, () => {
      const m = new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
      m.visible = false; m.userData = { t: 1, r: 0.2, face: true }; scene.add(m); return m;
    });
    this.ri = 0;
    this.rand = Math.random;
  }
  burst(at, color, { n = 16, speed = 0.5, life = 0.6, g = 0.3, up = 0, spread = 0 } = {}) {
    n = Math.round(n * this.scale);
    const r = this.rand;
    for (let k = 0; k < n; k++) {
      const i = (this.next = (this.next + 1) % N), p = this.p[i];
      p.v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize().multiplyScalar(speed * (0.4 + r() * 0.8)); p.v.y += up;
      p.max = p.life = life * (0.6 + r() * 0.6); p.g = g; p.c.set(color).multiplyScalar(1.6);
      this.pos[i * 3] = at.x + (r() - 0.5) * spread; this.pos[i * 3 + 1] = at.y + (r() - 0.5) * spread; this.pos[i * 3 + 2] = at.z + (r() - 0.5) * spread;
    }
  }
  shock(at, color, r = 0.2, flat = false) {
    if (this.scale <= 0) return;
    const m = this.rings[(this.ri = (this.ri + 1) % this.rings.length)];
    m.position.copy(at); m.material.color.set(color).multiplyScalar(1.5);
    Object.assign(m.userData, { t: 0, r, face: !flat });
    if (flat) m.rotation.set(-Math.PI / 2, 0, 0);
    m.visible = true; m.scale.setScalar(0.01);
  }
  update(dt, camera) {
    for (let i = 0; i < N; i++) {
      const p = this.p[i]; if (p.life <= 0) continue;
      p.life -= dt;
      const o = i * 3;
      if (p.life <= 0) { this.pos[o + 1] = -10; this.col[o] = this.col[o + 1] = this.col[o + 2] = 0; continue; }
      p.v.multiplyScalar(Math.exp(-p.drag * 1.5 * dt)); p.v.y -= p.g * dt;
      this.pos[o] += p.v.x * dt; this.pos[o + 1] += p.v.y * dt; this.pos[o + 2] += p.v.z * dt;
      const k = p.life / p.max;
      this.col[o] = p.c.r * k; this.col[o + 1] = p.c.g * k; this.col[o + 2] = p.c.b * k;
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
    for (const m of this.rings) {
      if (!m.visible) continue;
      const u = m.userData; u.t += dt / 0.5;
      if (u.t >= 1) { m.visible = false; continue; }
      m.scale.setScalar(u.r * (0.3 + 0.7 * (1 - (1 - u.t) ** 3)));
      m.material.opacity = (1 - u.t) * 0.8;
      if (u.face) m.quaternion.copy(camera.quaternion);
    }
  }
  clear() { for (const p of this.p) p.life = 0; this.pos.fill(-10); for (const m of this.rings) m.visible = false; }
}

export class GoldenStar {
  constructor(scene) {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5 + Math.PI / 2, r = i % 2 ? 0.02 : 0.045; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    this.group = new THREE.Group();
    this.mesh = new THREE.Mesh(slab(s, 0.012, 0.005, 2), new THREE.MeshStandardMaterial({ color: 0xffc850, metalness: 1, roughness: 0.25, emissive: 0xffa020, emissiveIntensity: 1.2 }));
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: TX.glowDot(), color: 0xffb840, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.6 }));
    glow.scale.setScalar(0.28);
    this.halo = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.002, 6, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.4, 0.5), toneMapped: false }));
    this.group.add(this.mesh, glow, this.halo);
    // a marker on the table helps judge depth
    this.mark = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.036, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb840, transparent: true, opacity: 0.6, depthWrite: false }));
    this.group.visible = this.mark.visible = false;
    scene.add(this.group, this.mark);
    this.vis = 0; this.t = 0; this.at = new THREE.Vector3();
  }
  update(dt, live, at) {
    this.t += dt;
    if (live) this.at.copy(at);
    this.vis += ((live ? 1 : 0) - this.vis) * (1 - Math.exp(-(live ? 5 : 12) * dt));
    const on = this.vis > 0.02; this.group.visible = this.mark.visible = on;
    if (!on) return;
    this.group.position.copy(this.at); this.group.position.y += Math.sin(this.t * 2.4) * 0.01;
    this.group.scale.setScalar(this.vis * 0.8 * (1 + 0.06 * Math.sin(this.t * 6)));
    this.mesh.rotation.y = Math.sin(this.t * 1.8) * 0.7;
    this.halo.rotation.set(this.t * 1.3, this.t * 0.7, 0);
    this.mark.position.set(this.at.x, TABLE_Y + 0.002, this.at.z);
  }
}
