// Body effects: shader channels plus the small attachments for tears and dizziness.
import * as THREE from '../../vendor/three.module.min.js';
import { TUNE } from './tune.js';
import { follow, clamp } from '../../engine/math.js';

const SLOT = { mud: ['uFx1', 'x'], soot: ['uFx1', 'y'], wet: ['uFx1', 'z'], flash: ['uFx1', 'w'], sparkle: ['uFx2', 'x'], magic: ['uFx2', 'y'], blush: ['uFx2', 'z'], fade: ['uFx2', 'w'], shadow: ['uFx3', 'x'], tears: ['uFx3', 'y'], glow: ['uFx3', 'z'] };
let starGeo, starMat, tearGeo, tearMat;
function kit() {
  if (starGeo) return;
  const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.45 : 1, a = i / 10 * Math.PI * 2 + Math.PI / 2; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  starGeo = new THREE.ExtrudeGeometry(s, { depth: 0.3, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 1 }).center();
  starMat = new THREE.MeshStandardMaterial({ color: 0xffd23a, emissive: 0xffa010, emissiveIntensity: 0.9, roughness: 0.4 });
  tearGeo = new THREE.SphereGeometry(1, 8, 6).scale(0.8, 1.3, 0.6);
  tearMat = new THREE.MeshStandardMaterial({ color: 0xbfe4ff, emissive: 0x30506a, roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 });
}

export class BodyFx {
  constructor(fig, U, R) { this.fig = fig; this.U = U; this.R = R; this.goal = {}; this.val = {}; this.t = 0; this.stars = null; this.tears = null; }
  set(name, v) {
    v = clamp(+v || 0, 0, name === 'inflate' || name === 'nose' ? 3 : 1);
    this.goal[name] = v;
    if (name === 'flash' || this.fig.fresh) this.val[name] = v;
    else this.val[name] ??= 0;
  }
  get(n) { return this.val[n] || 0; }
  update(dt, ch) {
    this.t += dt;
    for (const k in this.goal) {
      const g = this.goal[k]; let v = this.val[k];
      v = k === 'flash' ? (g >= v ? g : follow(v, g, TUNE.flashDecayRate, dt)) : follow(v, g, k === 'fade' ? 20 : TUNE.fxRate * (k === 'ears' || k === 'droop' ? 1.5 : 1), dt);
      if (Math.abs(v - g) < 0.002) v = g; this.val[k] = v;
      if (!v && !g) { delete this.goal[k]; delete this.val[k]; if (SLOT[k]) this.U[SLOT[k][0]].value[SLOT[k][1]] = 0; continue; }
      const s = SLOT[k]; if (s) this.U[s[0]].value[s[1]] = k === 'flash' ? v * TUNE.flashMax * (this.R?.settings?.flash ?? 1) : v;
    }
    this.U.uFx2.value.z = clamp(Math.max(this.get('blush'), ch?.blush || 0));
    const tears = Math.max(this.get('tears'), ch?.tears || 0); this.U.uFx3.value.y = tears;
    this.U.uFx3.value.w = this.t;
    this.fig.inner.visible = this.get('fade') < 0.98;
    this.dizzy(this.get('dizzy')); this.cry(tears);
  }
  dizzy(v) {
    const F = this.fig;
    if (v < 0.02) { if (this.stars) this.stars.visible = false; return; }
    kit();
    if (!this.stars) { this.stars = new THREE.Group(); for (let i = 0; i < 4; i++) this.stars.add(new THREE.Mesh(starGeo, starMat)); F.inner.add(this.stars); }
    this.stars.visible = true;
    const r = F.headR || F.height * 0.1, top = F.socket('head');
    top.getWorldPosition(this.stars.position); F.inner.worldToLocal(this.stars.position);
    this.stars.children.forEach((m, i) => {
      const a = this.t * 4 + i * Math.PI / 2; m.position.set(Math.cos(a) * r * 1.1, r * 0.25 + Math.sin(a * 2) * r * 0.12, Math.sin(a) * r * 1.1);
      m.scale.setScalar(r * 0.24 * v); m.rotation.set(0, -a + this.t * 3, 0);
    });
  }
  cry(v) {
    const F = this.fig, E = F.eyeSpots;
    if (v < 0.05 || !E?.length) { if (this.tears) this.tears.visible = false; return; }
    kit();
    if (!this.tears) { this.tears = new THREE.Group(); for (let i = 0; i < 6; i++) this.tears.add(new THREE.Mesh(tearGeo, tearMat)); F.bones.head.add(this.tears); }
    this.tears.visible = true;
    this.tears.children.forEach((m, i) => {
      const e = E[i % E.length], u = (this.t * 1.3 + Math.floor(i / 2) / 3 + (i % 2) * 0.17) % 1, r = e.r, sx = Math.sign(e.p.x) || 1;
      m.position.set(e.p.x + sx * r * (0.3 + u * 0.5), e.p.y - r * 0.6 - u * u * r * 5, e.p.z + r * (1.05 + u * 0.5));
      m.scale.setScalar(r * 0.22 * v * (1 - u * 0.5));
    });
  }
  dispose() { this.stars?.removeFromParent(); this.tears?.removeFromParent(); }
}
