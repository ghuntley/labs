// Rigid-part creatures and machines, animated procedurally. Same surface as Actor.
import * as THREE from './three.js';
import * as A from './assets.js';
import { modelMat } from './materials.js';
import { clamp, damp, smooth, turn, wrap } from '../../core/util.js';

export let BEASTS = null;
export const loadBeasts = async () => (BEASTS ||= await A.models('beasts.bin'));

const PARENT = { quad: { 2: 1 }, titan: { 2: 1, 3: 1, 4: 1 } };
const KIND = { carnodon: 'quad', hound: 'quad', auroch: 'quad', saruthi: 'legs', spiderlegs: 'legs', horror: 'blob', spawn: 'blob', worm: 'worm', drone: 'hover', servoskull: 'hover', forcechair: 'hover', bottle: 'relic', star: 'star', titan: 'titan', chaostitan: 'titan' };

function split(m) {
  if (m.parts) return m.parts;
  if (!m.g) return (m.parts = { 0: A.geo(m) });
  const groups = {};
  for (let i = 0; i < m.index.length; i += 3) (groups[m.g[m.index[i]]] ||= []).push(m.index[i], m.index[i + 1], m.index[i + 2]);
  const full = A.geo(m); m.parts = {};
  for (const k in groups) {
    const g = new THREE.BufferGeometry(); for (const a in full.attributes) g.setAttribute(a, full.attributes[a]);
    g.setIndex(groups[k]); g.computeBoundingSphere(); m.parts[k] = g;
  }
  return m.parts;
}

export function craft(name, o = {}) {
  const m = BEASTS[name], mat = modelMat({ tint: o.tint ?? 0x8a8a90, glow: o.glow ?? 0xff4020, det: o.det ?? 0.4, actor: !!o.hit, hit: o.hit, hull: true });
  const mesh = new THREE.Mesh(A.geo(m), mat); mesh.castShadow = true; mesh.userData.shared = true; mesh.userData.own = true;
  return mesh;
}

export class Beast {
  constructor(look, model) {
    this.look = look; this.name = look.beast || look.prop; this.kind = KIND[this.name] || 'prop';
    const m = this.m = model || BEASTS[this.name];
    this.root = new THREE.Group(); this.inner = new THREE.Group(); this.root.add(this.inner);
    this.scale = look.scale || 1; this.inner.scale.setScalar(this.scale);
    this.hit = { value: new THREE.Vector4() };
    this.mat = modelMat({ tint: look.tint ?? 0xffffff, glow: look.glow ?? 0xff4020, actor: true, hit: this.hit, det: this.kind === 'titan' ? 0.12 : 0.8, emit: this.kind === 'star' ? 1.5 : 1 });
    this.parts = {}; this.piv = {};
    const geos = split(m), par = PARENT[this.kind] || {};
    const ids = Object.keys(geos).map(Number).sort((a, b) => a - b);
    for (const id of ids) {
      const pv = new THREE.Vector3(...(m.marks['p' + id] || [0, 0, 0])); this.piv[id] = pv;
      const node = new THREE.Group(); const mesh = new THREE.Mesh(geos[id], this.mat); mesh.position.copy(pv).negate(); mesh.castShadow = this.kind !== 'star';
      node.add(mesh); this.parts[id] = node;
    }
    for (const id of ids) {
      const p = par[id] && this.parts[par[id]] ? par[id] : null;
      this.parts[id].position.copy(this.piv[id]); if (p) { this.parts[id].position.sub(this.piv[p]); this.parts[p].add(this.parts[id]); } else this.inner.add(this.parts[id]);
    }
    this.ids = ids.filter(i => i);
    this.height = (m.lo[1] + m.ext[1]) * this.scale;
    this.hover = { drone: 1.8, servoskull: 2, forcechair: 0.3, star: 3.2, worm: 0.5 }[this.name] || 0;
    if (this.name === 'worm') this.height = 1.6;
    this.t = Math.random() * 10; this.ph = 0; this.yaw = 0; this.init = false; this.flashT = 0; this.flinch = 0; this.alpha = 1; this.wind = 0; this.lunge = 0; this.dead = 0; this.mv = 0;
    this.held = {};
  }
  setAlpha(a) { this.alpha = a; this.mat.u.uFx.value.x = a; this.root.visible = a > 0.01; }
  flash(c = 0xffffff, k = 1) { const col = new THREE.Color(c); this.hit.value.set(col.r, col.g, col.b, k); this.flashT = k; this.flinch = 1; }
  joint(_, out = new THREE.Vector3()) { return out.set(this.root.position.x, this.root.position.y + this.hover + this.height * 0.7, this.root.position.z); }
  tip(slot, out = new THREE.Vector3()) {
    if (this.kind === 'titan') return slot === 4 ? this.parts[4].localToWorld(out.set(-1.5, -6.5, 12)) : this.parts[3].localToWorld(out.set(1.5, -6.5, 14));
    this.joint('', out); const f = this.kind === 'quad' ? this.m.ext[2] * 0.4 * this.scale : 0.6;
    out.x += Math.sin(this.yaw) * f; out.z += Math.cos(this.yaw) * f; return out;
  }

  update(dt, s) {
    this.t += dt; const t = this.t, st = s.st || 'move', T = s.stT || 0, P = this.parts, I = this.inner;
    this.yaw = this.init && !s.snap ? turn(this.yaw, s.yaw, this.kind === 'titan' ? 2 : 10, dt) : s.yaw;
    const sp = s.speed || 0;
    this.mv = damp(this.mv, clamp(sp / 4, 0, 1.5), 8, dt);
    this.wind = damp(this.wind, st === 'wind' ? clamp(T / (s.wind || 0.6), 0, 1) : st === 'channel' ? 0.6 : 0, st === 'wind' ? 14 : 10, dt);
    const acting = st === 'act' || st === 'strike' || st === 'shoot' || st === 'cast';
    this.lunge = acting ? Math.max(0, 1 - T / 0.4) : damp(this.lunge, 0, 12, dt);
    this.dead = st === 'dead' ? smooth(T / (this.kind === 'titan' ? 2.5 : 0.7)) : 0;
    if (this.flinch > 0.01) this.flinch = damp(this.flinch, 0, 10, dt);
    if (this.flashT > 0) { this.flashT = Math.max(0, this.flashT - dt * 7); this.hit.value.w = this.flashT; }
    if (this.aura && this.flashT <= 0) this.hit.value.set(this.aura[0], this.aura[1], this.aura[2], -this.aura[3]);
    const W = this.wind, Lg = this.lunge, D = this.dead, mv = this.mv, stun = st === 'stun' ? 1 : 0;
    I.position.set(0, 0, Lg * 0.6 - W * 0.3 - this.flinch * 0.15); I.rotation.set(0, 0, 0); I.scale.setScalar(this.scale);

    switch (this.kind) {
      case 'quad': {
        this.ph += dt * (sp / this.scale) * (this.name === 'hound' ? 3.2 : 1.9);
        const a = Math.min(0.7, mv * 0.55);
        [3, 4, 5, 6].forEach((id, i) => { P[id].rotation.x = Math.sin(this.ph + [0, Math.PI, Math.PI * 0.8, -0.6][i]) * a - (i < 2 ? W * 0.3 : -W * 0.2); });
        I.position.y = Math.abs(Math.sin(this.ph)) * 0.08 * mv - W * 0.25 + Math.sin(t * 2) * 0.015;
        I.rotation.x = W * 0.08 - Lg * 0.12 + stun * 0.08;
        P[1].rotation.x = 0.15 * W - 0.3 * Lg + Math.sin(t * 1.3) * 0.05 + stun * 0.3 - this.flinch * 0.3;
        P[1].rotation.y = Math.sin(t * 0.7) * 0.15 * (1 - W) + stun * Math.sin(t * 6) * 0.2;
        P[2].rotation.x = 0.08 + W * 0.5 + Lg * 0.3 + (s.talk ? Math.abs(Math.sin(t * 8)) * 0.3 : 0);
        if (P[7]) P[7].rotation.y = Math.sin(t * 3) * 0.35;
        I.rotation.z = D * 1.45; I.position.y += D * 0.4 * (this.m.ext[0] / 2);
        break;
      }
      case 'legs': {
        this.ph += dt * (2 + sp * 2.5);
        this.ids.forEach((id, i) => {
          const pv = this.piv[id], ang = Math.atan2(pv.x, pv.z), k = Math.sin(this.ph + i * 2.4);
          P[id].rotation.set(0, k * 0.25 * mv + Math.sin(t + i) * 0.04, 0, 'YXZ');
          const lift = Math.max(0, Math.cos(this.ph + i * 2.4)) * 0.25 * mv + W * 0.35 + Math.sin(t * 1.5 + i) * 0.03;
          P[id].rotation.z = Math.sin(ang) * lift; P[id].rotation.x = -Math.cos(ang) * lift;
        });
        I.position.y = Math.sin(t * 1.7) * 0.05 + W * 0.3 - D * 1.0 - stun * 0.2;
        I.rotation.z = Math.sin(t * 0.9) * 0.05 + D * 0.5; I.rotation.x = Lg * 0.3 - W * 0.15;
        break;
      }
      case 'blob': {
        this.ids.forEach((id, i) => {
          const pv = this.piv[id], ang = Math.atan2(pv.x, pv.z), w = Math.sin(t * (3 + mv * 3) + i * 1.7);
          const lift = w * 0.25 + W * 0.6 - Lg * 0.3;
          P[id].rotation.set(-Math.cos(ang) * lift, Math.cos(t * 2.3 + i) * 0.3, Math.sin(ang) * lift);
        });
        const b = 1 + Math.sin(t * 3) * 0.04 + W * 0.15 + this.flinch * -0.08, k = 1 - D * 0.95;
        I.scale.set(this.scale * b * (1 + D * 0.5), this.scale * (2 - b) * k, this.scale * b * (1 + D * 0.5));
        I.position.y = Math.abs(Math.sin(t * 5)) * 0.15 * mv;
        break;
      }
      case 'worm': {
        this.ph += dt * (5 + sp * 1.5);
        this.ids.forEach((id, i) => {
          const u = i / 11, rear = Math.max(0, 1 - u * 2.2);
          P[id].position.set(Math.sin(this.ph - i * 0.7) * 0.18 * (0.3 + u), -0.12 + rear * rear * (0.45 + W * 0.4 - Lg * 0.3) * (1 - D), this.piv[id].z + rear * 0.2);
        });
        I.position.y = -D * 0.1;
        break;
      }
      case 'hover':
        I.position.y = Math.sin(t * 2) * 0.12 - D * (this.hover + 0.2);
        I.rotation.x = mv * 0.2 - Lg * 0.2 + D * 0.6; I.rotation.z = Math.sin(t * 1.3) * 0.06 + D * 0.8;
        if (P[1]) P[1].rotation.y = t * (1 + W * 4);
        break;
      case 'relic':
        if (P[1]) { P[1].rotation.y = t * (0.6 + W * 5); P[1].scale.setScalar(1 + W * 0.3 + Lg * 0.4); }
        I.rotation.z = Math.sin(t * 30) * 0.03 * (W + this.flinch); I.position.y = 0.2 + Math.sin(t) * 0.1;
        I.scale.setScalar(this.scale * (1 + W * 0.08) * (1 - D));
        break;
      case 'star':
        this.ids.forEach((id, i) => P[id].rotation.set(t * (0.7 + i * 0.3), t * (1.1 - i * 0.2) * (1 + W), i));
        I.scale.setScalar(this.scale * (1 + Math.sin(t * 6) * 0.06 + W * 0.3 + Lg * 0.3) * (1 - D * 0.9));
        I.position.y = Math.sin(t * 1.5) * 0.3;
        break;
      case 'titan': {
        // Heavy machinery. The legs step whenever the hull moves or turns, the torso coils
        // back on the wind-up and each gun kicks in turn, and a dead Titan reels and topples.
        const turned = this.init ? Math.abs(wrap(this.yaw - (this.lastYaw ?? this.yaw))) / Math.max(dt, 1e-3) : 0; this.lastYaw = this.yaw;
        this.stepK = damp(this.stepK || 0, st === 'dead' ? 0 : clamp(Math.max(sp / 3, (turned - 0.08) * 2), 0, 1), 5, dt);
        const G = this.stepK; this.ph += dt * (2.2 + sp * 0.35) * (G > 0.02 ? 1 : 0);
        const sw = Math.sin(this.ph), bob = Math.abs(Math.cos(this.ph));
        this.stomped = G > 0.5 && Math.sign(sw) !== Math.sign(this.sw ?? sw); this.sw = sw;
        if (st === 'wind' || acting) this.hold = 1.1; else this.hold = Math.max(0, (this.hold || 0) - dt);
        this.aimK = damp(this.aimK || 0, this.hold > 0 ? 1 : 0, this.hold > 0 ? 6 : 2.5, dt);
        if (acting && this.was !== 'act') { this.kick = 1; this.volley = 0; }
        this.was = acting ? 'act' : st;
        this.volley = (this.volley ?? 9) + dt; this.kick = damp(this.kick || 0, 0, 5, dt);
        const pulse = o => { const u = this.volley - o; return u < 0 || u > 1.2 ? 0 : Math.exp(-((u % 0.4) * 9)); };
        const k3 = this.volley < 1.2 ? pulse(0) : 0, k4 = this.volley < 1.4 ? pulse(0.2) : 0;
        this.fired = (k3 > 0.9 && !(this.k3 > 0.9)) ? 3 : (k4 > 0.9 && !(this.k4 > 0.9)) ? 4 : 0; this.k3 = k3; this.k4 = k4;
        this.reel = damp(this.reel || 0, st === 'stun' || st === 'hurt' ? 1 : 0, 7, dt);
        this.coil = damp(this.coil || 0, st === 'wind' ? 1 : 0, st === 'wind' ? 6 : 9, dt);
        const A = this.aimK, C = this.coil, Rl = this.reel, br = Math.sin(t * 1.3), scan = Math.sin(t * 0.6);
        // death: thrown back, shudder, then the legs give way and the hull slumps down
        const back = st === 'dead' ? smooth(T / 0.35) * (1 - smooth((T - 0.7) / 0.6)) : 0;
        const fall = st === 'dead' ? Math.pow(clamp((T - 0.9) / 1.1, 0, 1), 2) : 0;
        const land = st === 'dead' && T > 2 ? Math.exp(-(T - 2) * 6) * Math.sin((T - 2) * 22) * 0.04 : 0;
        const q = st === 'dead' && T < 2 ? Math.sin(t * 37) * 0.02 + Math.sin(t * 23) * 0.015 : 0;
        this.landed = st === 'dead' && T >= 2 && !this.down; this.down = st === 'dead' && T >= 2;
        P[5].rotation.set(-sw * 0.38 * G - fall * 0.4, 0, fall * 0.18); P[6].rotation.set(sw * 0.38 * G + fall * 0.3, 0, -fall * 0.15);
        P[5].position.y = this.piv[5].y + Math.max(0, Math.cos(this.ph)) * 1.2 * G; P[6].position.y = this.piv[6].y + Math.max(0, -Math.cos(this.ph)) * 1.2 * G;
        P[1].rotation.set(br * 0.03 - C * 0.14 + A * 0.1 + (k3 + k4) * -0.05 - this.flinch * 0.06 - Rl * 0.22 - back * 0.25 + fall * 0.42 + land + q,
          scan * 0.22 * (1 - A) + C * 0.28 + (k3 - k4) * 0.1 + sw * 0.1 * G + Rl * 0.2 + back * 0.25 - fall * 0.2,
          Math.sin(t * 0.8) * 0.02 + sw * 0.05 * G + Rl * 0.08 + fall * 0.14 + q, 'YXZ');
        P[2].rotation.set(0.2 + br * 0.05 - C * 0.25 + A * 0.1 - Rl * 0.3 - back * 0.4 + fall * 0.3, Math.sin(t * 0.9) * 0.4 * (1 - A) - C * 0.28 + q * 3, 0);
        P[3].rotation.set(0.55 + br * 0.05 - A * 0.4 - C * 0.3 - k3 * 0.3 + sw * 0.12 * G - Rl * 0.2 - back * 0.35 + fall * 0.3, -A * 0.12, 0.05 + Rl * 0.12 + back * 0.2, 'YXZ');
        P[4].rotation.set(0.5 - br * 0.05 - A * 0.35 - C * 0.2 - k4 * 0.3 - sw * 0.12 * G - Rl * 0.15 - back * 0.3 + fall * 0.35, A * 0.12, -0.05 - Rl * 0.12 - back * 0.2, 'YXZ');
        P[3].position.z = this.piv[3].z - this.piv[1].z - k3 * 1.8; P[4].position.z = this.piv[4].z - this.piv[1].z - k4 * 1.8;
        const u = this.scale / 0.6;
        I.position.set(sw * 0.35 * G * u, ((bob - 1) * 0.5 * G + (br - 1) * 0.2 - C * 0.7 - Rl * 0.4 - back * 0.6 - fall * 4.5) * u, -back * 1.2 * u);
        I.rotation.set(fall * 0.16 + land - back * 0.05, 0, fall * 0.08 + sw * 0.02 * G);
        break;
      }
      default:
        I.position.set(0, 0, 0); if (s.talk) I.position.y = Math.abs(Math.sin(t * 9)) * 0.01;
    }
    this.root.position.set(s.x, (s.y || 0) + this.hover * (this.kind === 'hover' ? 1 : 1 - D), s.z);
    this.root.rotation.y = this.yaw;
    this.root.updateMatrixWorld(true);
    this.init = true;
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); }
}
