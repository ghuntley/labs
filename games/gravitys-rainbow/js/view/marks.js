// Plain stand-ins for the gameplay effects, used for any name the effects module does not provide.
import * as THREE from '../gfx/three.js';

let glowTex;
function glow() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.55)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; return glowTex;
}
const mat = (color, o = {}) => new THREE.MeshBasicNodeMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o });
const flat = geo => geo.rotateX(-Math.PI / 2);
const BURST = { dust: 0x9a8f80, debris: 0x6a5a50, sparks: 0xffc060, custard: 0xfff0c0, splash: 0xbfe4ff, spray: 0xdff0ff, pickup: 0xffd890, notes: 0xffd890, pulse: 0x80c0ff, explosion: 0xffa050, smoke: 0x555555, strike: 0xffb070, embers: 0xff8030, leaves: 0x8a9a50, steam: 0xcccccc };

export class Marks {
  constructor(scene) { this.root = new THREE.Group(); scene.add(this.root); this.live = new Set(); this.t = 0; }
  add(obj, tick, o) {
    if (o.pos) obj.position.copy(o.pos); this.root.add(obj);
    const h = { obj, done: false, s: {}, age: 0, tick, set(k, v) { if (k === 'pos') obj.position.copy(v); else h.s[k] = v; }, stop() { if (h.dead) return; h.dead = h.done = true; obj.removeFromParent(); obj.traverse(m => { m.geometry?.dispose(); m.material?.dispose(); }); this_.live.delete(h); } };
    const this_ = this; this.live.add(h); return h;
  }
  sprite(color, size, o = {}) { const s = new THREE.Sprite(new THREE.SpriteNodeMaterial({ map: glow(), color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, ...o })); s.scale.setScalar(size); return s; }
  spawn(name, o = {}) {
    const k = o.scale || 1;
    if (name === 'marker' || name === 'clue' || name === 'glow') {
      const g = new THREE.Group(), c = o.color ?? (name === 'clue' ? 0xff3020 : 0xffd9a0), s = this.sprite(c, 0.5 * k, { depthTest: name === 'glow' });
      g.add(s); let r;
      if (name !== 'glow') { r = new THREE.Mesh(new THREE.RingGeometry(0.1, 0.125, name === 'clue' ? 4 : 24), mat(c, { depthTest: false })); r.scale.setScalar(k); g.add(r); }
      return this.add(g, (h, dt, cam) => { const f = h.s.focus || 0, p = 1 + Math.sin(h.age * 4) * 0.12; s.scale.setScalar((0.35 + f * 0.3) * k * p); if (r) { r.quaternion.copy(cam.quaternion); r.scale.setScalar(k * (1 + f * 0.5) * p); r.material.opacity = 0.5 + f * 0.5; } }, o);
    }
    if (name === 'danger' || name === 'searchlight' || name === 'peer') {
      const R = o.radius || (name === 'peer' ? 0.45 : 2), c = o.color ?? (name === 'searchlight' ? 0xcfe0ff : 0xff4a30), g = new THREE.Group();
      const ring = new THREE.Mesh(flat(new THREE.RingGeometry(R * 0.93, R, 48)), mat(c)), fill = new THREE.Mesh(flat(new THREE.CircleGeometry(R, 48)), mat(c, { opacity: 0.3 }));
      g.add(ring); if (name !== 'peer') g.add(fill); else fill.geometry.dispose();
      const h = this.add(g, h => { const v = h.s.k ?? 1; fill.scale.setScalar(Math.max(0.02, v)); ring.material.opacity = 0.6 + 0.4 * Math.sin(h.age * 14); }, o);
      return h;
    }
    if (name === 'cone') {
      const a = o.angle || 0.5, geo = flat(new THREE.CircleGeometry(o.range || 8, 24, -Math.PI / 2 - a, a * 2)), m = new THREE.Mesh(geo, mat(0xffe0a0, { opacity: 0.16 }));
      return this.add(m, h => { if (h.s.dir) m.rotation.y = Math.atan2(h.s.dir.x, h.s.dir.z); const v = h.s.alert || 0; m.material.color.setRGB(1, 0.88 - v * 0.7, 0.6 - v * 0.5); m.material.opacity = 0.14 + v * 0.2; }, o);
    }
    if (name === 'arc') {
      const g = new THREE.BufferGeometry().setFromPoints([o.pos, o.target]), l = new THREE.Line(g, new THREE.LineBasicNodeMaterial({ color: o.color ?? 0x80c0ff, transparent: true, opacity: 0.7 }));
      return this.add(l, h => { if (o.duration && h.age > o.duration) h.stop(); }, {});
    }
    if (name === 'ghost') { const s = this.sprite(0x90ffd0, 1.5); return this.add(s, h => { s.material.opacity = 0.2 + (h.s.k || 0) * 0.8; s.scale.setScalar(1 + (h.s.k || 0) * 1.5); }, o); }
    if (name === 'trail') { const m = new THREE.Mesh(new THREE.CylinderGeometry(2, 5, 300, 8), mat(0xffffff, { opacity: 0.7 })); m.geometry.translate(0, -150, 0); return this.add(m, () => {}, o); }
    if (name === 'rainbow') {
      const g = new THREE.Group(); [0xff3020, 0xff9020, 0xffe040, 0x40d060, 0x4080ff, 0x8040d0].forEach((c, i) => g.add(new THREE.Mesh(new THREE.RingGeometry(400 - i * 12, 412 - i * 12, 64, 1, 0, Math.PI), mat(c, { opacity: 0.35 }))));
      const h = this.add(g, () => {}, o); g.position.y = -60; return h;
    }
    if (name === 'fire' || name === 'burner' || name === 'film') return this.add(this.sprite(name === 'film' ? 0x8090a0 : 0xffa040, k), () => {}, o);
    // one-shot burst
    const n = 14, g = new THREE.Group(), c = o.color ?? BURST[name] ?? 0xffffff, big = name === 'strike' ? 60 : 1, parts = [];
    for (let i = 0; i < n; i++) { const s = this.sprite(c, 0.25 * k * big); const a = i * 2.4, u = (i % 5) / 5; parts.push([s, Math.cos(a) * (1 + u * 2), 1 + u * 3, Math.sin(a) * (1 + u * 2)]); g.add(s); }
    return this.add(g, (h, dt) => { for (const p of parts) { p[2] -= 6 * dt; p[0].position.x += p[1] * dt * big * k; p[0].position.y += p[2] * dt * big * k; p[0].position.z += p[3] * dt * big * k; p[0].material.opacity = Math.max(0, 1 - h.age / 0.8); } if (h.age > 0.8) h.stop(); }, o);
  }
  update(dt, cam) { for (const h of [...this.live]) { h.age += dt; h.tick(h, dt, cam); } }
  clear() { for (const h of [...this.live]) h.stop(); }
}
