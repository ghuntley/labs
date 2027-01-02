// Actors: people, drones and creatures behind one interface.
import * as THREE from 'three';
import { Person, loadPeople, loadSkin } from './people.js';
import { CAST } from './cast.js';
import { model, info, loadModels } from './models.js';
import { loadSurfaces } from './kit.js';
import { atmos } from './atmos.js';
import { T } from '../../core/tuning.js';
import { angDiff, damp, rnd } from '../util.js';

// Drones are drawn a little larger than life so they read on screen.
export const MACHINES = {
  chamlis: { model: 'chamlis', hover: 1.2, s: 0.8, aura: '#40d080', r: [0.56, 0.95, 0.56] },
  mawhrin: { model: 'mawhrin', hover: 1.6, s: 1.5, aura: '#4080ff', r: [0.58, 0.4, 0.64] },
  flere: { model: 'flere', hover: 1.55, s: 2.2, aura: '#b8e060', r: [0.6, 0.44, 0.6] },
  flerecase: { model: 'flere_case', hover: 1.45, s: 1.0 },
  worthil: { model: 'worthil', hover: 1.55, s: 1.4 },
  loash: { model: 'drone', hover: 1.55, s: 0.9, aura: '#ff9040', r: [0.58, 0.42, 0.5] },
  drone: { model: 'drone', hover: 1.6, s: 0.9, aura: '#60c0ff', r: [0.58, 0.42, 0.5] },
  remote: { model: 'remote', hover: 1.5, s: 1.15, aura: '#80c0ff', r: [0.54, 0.54, 0.54] },
};
export const CREATURES = { enumerator: 1.1, feyl: 0.7, troshae: 0.8, exo: 1.05 };
export const AURAS = { calm: '#40d080', formal: '#4080ff', angry: '#ff3020', amused: '#ff5030', sad: '#8060c0', uneasy: '#9098a0', pleased: '#ff70b0', think: '#e0e0ff', surprise: '#ffffff' };

const MOODS = { smile: 'smile', amused: 'smile', pleased: 'smile', frown: 'frown', angry: 'frown', sad: 'frown', uneasy: 'frown' };
// How each character habitually stands, and how a feeling shapes the way a line is spoken.
const STANCE = { gurgeh: 'idle', gurgehRobe: 'idle', gurgehPlay: 'fold', gurgehSuit: 'idle2', yay: 'akimbo', yaySuit: 'akimbo', yayLate: 'akimbo', boruelal: 'fold', boruelalRobe: 'fold',
  olz: 'clasp', fors: 'clasp', dreltram: 'clasp', pequil: 'clasp', trinev: 'clasp', servant: 'clasp', tounse: 'clasp', hamin: 'clasp', haminOld: 'low', adjudicator: 'clasp', minister: 'clasp',
  nicosar: 'behind', nicosarWar: 'attention', olos: 'behind', bermoiya: 'behind', admiral: 'behind', colonel: 'behind', officer: 'behind', krowo: 'behind', ram: 'behind',
  impguard: 'attention', guard: 'attention', soldier: 'attention', traff: 'fold', yomonul: 'fold', za: 'idle2', zaCasual: 'akimbo', poor: 'low', poor2: 'low', vossle: 'akimbo', monk: 'clasp' };
const MANNER = { hot: ['insist', 'explain'], big: ['explain', 'talk'], soft: ['quiet'], cool: ['chat', 'quiet'], '': ['chat', 'talk', 'explain', 'chat'] };
const AFTER = { hot: 'fold', cool: 'fold', soft: 'low' };
export const FALLS = ['die', 'topple'];

export const isMachine = k => !!MACHINES[k];
export async function loadActors(keys = []) {
  await Promise.all([loadPeople(), loadModels('craft'), loadSurfaces([]), ...keys.filter(k => CAST[k]).map(k => loadSkin(CAST[k].skin))]);
}

let auraGeo = null, blobGeo = null, blobMat = null;
const AURA_K = 0.36;
/** A drone's aura: a soft glow of colour that breathes. */
function auraMat(col) {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uC: { value: new THREE.Color(col).multiplyScalar(AURA_K) }, uTime: atmos.uTime, uA: { value: 1 } },
    vertexShader: 'varying vec3 vN, vV, vP; void main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform vec3 uC; uniform float uTime, uA; varying vec3 vN, vV, vP;
      void main(){ float f = max(dot(normalize(vN), normalize(vV)), 0.0); float r2 = 1.0 - f * f; float glow = exp(-r2 * 2.8) * smoothstep(1.0, 0.45, r2);
        float w = 0.88 + 0.12 * sin(vP.y * 6.0 - uTime * 2.2 + sin(vP.x * 4.0 + uTime)); gl_FragColor = vec4(uC * glow * w * 1.25 * uA, 1.0); }` });
}
/** Soft contact shadow under a figure or piece. */
export function blob(w = 1, d = w) {
  if (!blobMat) {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(0,0,0,0.75)'); gr.addColorStop(0.5, 'rgba(0,0,0,0.4)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    blobMat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    blobGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  }
  const m = new THREE.Mesh(blobGeo, blobMat); m.position.y = 0.04; m.scale.set(w, 1, d); m.renderOrder = 1; return m;
}

export class Actor {
  /** key: a CAST name, a MACHINES name or a craft model name. */
  constructor(key, o = {}) {
    this.key = key; this.root = new THREE.Group(); this.yaw = 0; this.goalYaw = 0; this.path = []; this.speed = T.walkMps; this.t = rnd(0, 10);
    this.idle = o.clip || 'idle'; this.stance = STANCE[key] || 'idle'; this.manner = ''; this.lines = key.length; this.ground = o.ground || null; this.moving = 0; this.talking = false;
    const M = MACHINES[key];
    if (CAST[key] || o.look) {
      this.kind = 'person';
      this.p = new Person(o.look || CAST[key], { clip: this.idle === 'idle' ? this.stance : this.idle, lo: o.lo, shadow: o.shadow });
      this.root.add(this.p.root); this.height = this.p.height; this.body = this.p.root;
      if (o.hold) this.hold(o.hold);
    } else {
      const name = M ? M.model : key, e = info(name);
      this.kind = M ? 'drone' : 'beast';
      this.hover = o.hover ?? M?.hover ?? 0;
      const col = o.tint || M?.aura || '#ffffff';
      this.body = model(name, { tint: col, own: true, rim: 0.9, age: 0.6 });
      this.body.scale.setScalar(o.s ?? M?.s ?? 1); this.body.position.y = this.hover; this.root.add(this.body);
      this.U = this.body.userData.U; this.parts = this.body.userData.parts; this.legs = e?.legs || 0; this.name = name;
      this.height = M ? this.hover + 0.5 : (e ? e.hi[1] * (o.s || 1) : 1) + this.hover;
      if (M?.aura && M.r) {
        auraGeo ||= new THREE.SphereGeometry(1, 32, 20);
        this.aura = new THREE.Mesh(auraGeo, auraMat(col)); this.aura.scale.set(...M.r); this.aura.position.y = this.hover; this.aura.renderOrder = 5; this.root.add(this.aura);
        this.auraBase = new THREE.Vector3(...M.r);
      }
      this.gait = 0;
      this.long = !M && e && (e.hi[2] - e.lo[2]) * (o.s || 1) > 1.2;
    }
    if (o.blob || o.lo) { const b = blob(), w = this.kind === 'person' ? 1.1 : this.kind === 'drone' ? 0.7 : 1; b.scale.set(w, 1, this.long ? w * 3 : w); this.root.add(b); }
  }
  get pos() { return this.root.position; }
  place(x, z, yaw = this.yaw, y) { this.root.position.set(x, y ?? (this.ground ? this.ground(x, z) : 0), z); this.yaw = this.goalYaw = yaw; this.root.rotation.y = yaw; this.y0 = this.root.position.y; return this; }
  face(x, z, snap) { if (Math.hypot(x - this.pos.x, z - this.pos.z) < 0.01) return; this.goalYaw = Math.atan2(x - this.pos.x, z - this.pos.z); if (snap) { this.yaw = this.goalYaw; this.root.rotation.y = this.yaw; } }
  head(out = new THREE.Vector3()) { return out.copy(this.pos).setY(this.pos.y + (this.kind === 'drone' ? this.hover : this.height * 0.93)); }

  hold(name) {
    if (!this.p) return;
    this.held?.removeFromParent(); this.held = null;
    if (!name || name === 'none') return;
    const m = model(name), j = this.p.joint('handR');
    // rest pose is a T: the right hand points along -x
    m.position.set(j.x - 0.08, j.y - 0.03, j.z + 0.02);
    if (name === 'gun') m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, -1, 0), new THREE.Vector3(0, 0, 1), new THREE.Vector3(-1, 0, 0)));
    else m.rotation.set(0, 0, 0);
    this.p.attach(m, 'handR'); this.held = m;
  }
  setAura(c) { const col = AURAS[c] || c; if (this.aura) this.aura.material.uniforms.uC.value.set(col).multiplyScalar(AURA_K); if (this.U && this.kind === 'drone') this.U.uTintC.value.set(col); }

  get resting() { return this.idle === 'idle' ? this.rest || this.stance : this.idle; }
  get speaking() { if (this.idle !== 'idle') return this.idle; const l = MANNER[this.manner] || MANNER['']; return l[this.lines % l.length]; }
  play(clip, fade = 0.25) {
    const down = this.once === 'hold' && this.fallen === 'die';
    this.idle = clip; this.once = null; this.fallen = null;
    if (down && clip === 'idle' && this.p) { this.p.play('rise', 0.4, true); this.once = 'rise'; return; }
    this.p?.play(this.resting, fade);
  }
  /** One-shot clip, then back to idle. */
  act(clip, hold = false, fade = 0.12) { if (!this.p) { this.kick = 1; return; } this.p.play(clip, fade, true); this.once = hold ? 'hold' : clip; this.fallen = hold ? clip : null; }
  talk(on) {
    if (on && !this.talking) this.lines++;
    this.talking = on;
    if (this.p) { this.p.talking = on; if (!this.path.length && !this.once && this.idle === 'idle') this.p.play(on ? this.speaking : this.resting, on ? 0.35 : 0.6); }
  }
  /** m: a face, optionally followed by a manner, as in 'frown hot'. */
  mood(m) {
    if (this.p) {
      const [face, manner = ''] = String(m || '').split(' ');
      this.p.mood = MOODS[face] || ''; this.manner = manner;
      this.rest = AFTER[manner] && this.stance !== 'attention' && (manner === 'soft' || (this.key.length + this.lines) % 2) ? AFTER[manner] : null;
      if (!this.path.length && !this.once && this.idle === 'idle') this.p.play(this.talking ? this.speaking : this.resting, 0.4);
    } else if (AURAS[m]) this.setAura(m); else if (!m && this.aura && MACHINES[this.key]?.aura) this.setAura(MACHINES[this.key].aura); }
  /** Loudness of the recorded line being spoken, or null to mime. */
  lip(v) { this.level = v; if (this.p) this.p.level = v; }
  lookAt(v) { if (this.p) this.p.lookAt = v; }

  /** Walk through points [{x,y,z}]. Resolves on arrival. */
  go(points, speed = T.walkMps) {
    this.arrive?.(); this.path = [].concat(points).map(p => ({ x: p.x, y: p.y, z: p.z })); this.speed = speed;
    if (this.p && this.path.length) { this.once = null; this.p.play(speed > 3 ? 'run' : 'walk', 0.2); this.p.speed = speed > 3 ? speed / 4 : speed / 1.5; }
    return new Promise(res => { this.arrive = () => { this.arrive = null; res(); }; if (!this.path.length) this.arrive(); });
  }
  stop() { this.path = []; if (this.p) { this.p.speed = 1; this.p.play(this.talking ? this.speaking : this.resting, 0.3); } this.arrive?.(); }

  update(dt) {
    this.t += dt;
    if (this.path.length) {
      let step = this.speed * dt;
      while (step > 0 && this.path.length) {
        const g = this.path[0], dx = g.x - this.pos.x, dz = g.z - this.pos.z, d = Math.hypot(dx, dz);
        if (d > 1e-4) this.goalYaw = Math.atan2(dx, dz);
        const gy = g.y ?? (this.ground ? this.ground(g.x, g.z) : this.pos.y);
        if (d <= step) { this.pos.set(g.x, gy, g.z); step -= d; this.path.shift(); }
        else { this.pos.x += dx / d * step; this.pos.z += dz / d * step; this.pos.y += (gy - this.pos.y) * (step / d); step = 0; }
      }
      if (!this.path.length) this.stop();
    }
    this.moving = damp(this.moving, this.path.length ? 1 : 0, 10, dt);
    this.yaw += angDiff(this.yaw, this.goalYaw) * (1 - Math.exp(-T.turnPerS * dt)); this.root.rotation.y = this.yaw;
    if (this.p) {
      if (this.once && this.once !== 'hold' && this.p.done) { this.once = null; this.p.play(this.talking ? this.speaking : this.resting, 0.35); }
      this.p.update(dt); return;
    }
    const b = this.body, t = this.t;
    this.kick = Math.max(0, (this.kick || 0) - dt * 3);
    if (this.hover) {
      const bob = Math.sin(t * 1.8) * 0.06 + (this.talking ? Math.sin(t * 9) * 0.015 : 0);
      b.position.y = this.hover + bob; b.rotation.x = this.moving * 0.2 - this.kick * 0.3 + (this.name === 'flere' ? 0.5 : 0);
      if (this.name === 'flere_case') { b.position.x = Math.sin(t * 50) * 0.006; if (this.talking) b.rotation.z = Math.sin(t * 7) * 0.05 * (this.level ?? 0.6); }
      if (this.aura) { this.aura.position.y = b.position.y; const k = 1 + Math.sin(t * 2.3) * 0.04 + (this.talking ? (this.level != null ? 0.04 + this.level * 0.16 : 0.08 + Math.sin(t * 11) * 0.05) : 0); this.aura.scale.copy(this.auraBase).multiplyScalar(k); }
      if (this.name === 'flere') { [1, 2, 3].forEach(i => { const p = this.parts[i]; if (p) { p.rotation.y = t * (i % 2 ? 2 : -3) * (this.talking ? 2 : 1); p.rotation.x = Math.sin(t + i) * 0.25 * i * 0.5; } }); }
      else if (this.name === 'remote' && this.parts[1]) { this.parts[1].rotation.y = t * 1.5; this.parts[1].rotation.x = t; }
      else if (this.name === 'plane' && this.parts[1]) this.parts[1].rotation.z = t * 40;
      else if (this.name === 'bird') { if (this.parts[1]) this.parts[1].rotation.z = Math.sin(t * 14) * 0.7; if (this.parts[2]) this.parts[2].rotation.z = -Math.sin(t * 14) * 0.7; }
    } else if (this.legs) {
      this.gait += dt * this.speed * 3.2 * this.moving;
      for (let i = 1; i <= this.legs; i++) { const p = this.parts[i]; if (p) p.rotation.x = Math.sin(this.gait + ((i + ((i - 1) >> 1)) % 2) * Math.PI) * 0.5 * this.moving; }
      if (this.parts[7]) this.parts[7].rotation.y = Math.sin(t * 2) * 0.3;
      b.position.y = Math.abs(Math.sin(this.gait)) * 0.06 * this.moving; b.scale.y = (this.s0 ||= b.scale.x) * (1 + Math.sin(t * 2) * 0.012);
      b.position.z = Math.sin(this.kick * Math.PI) * 0.4;
    }
  }
  flash(k, c = [1.5, 0.4, 0.3]) { if (this.U) this.U.uFx.value.set(c[0], c[1], c[2], k); }
  dispose() { this.arrive?.(); this.p?.dispose(); this.body?.userData.mat?.dispose(); this.aura?.material.dispose(); this.root.removeFromParent(); }
}
