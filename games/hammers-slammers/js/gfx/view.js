// Draws a running simulation: battlefield, vehicles, effects and camera.
import * as THREE from './three.js';
import { models } from './assets.js';
import { Rig, hullMaterial } from './models.js';
import { buildTerrain, groundLook, groundColor, settle } from './terrain.js';
import { buildScenery } from './scenery.js';
import { FX, BOLT } from './fx.js';
import { T } from '../../core/tuning.js';
import { clamp, damp, wrap, fwdX, fwdZ, hashStr, rng } from '../../core/util.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const R = () => Math.random(), rr = (a, b) => a + (b - a) * R();
const GOLD = [1.6, 1.05, 0.3], RED = [1.8, 0.25, 0.12], CYAN = [0.3, 1.1, 1.6], GREEN = [0.4, 1.4, 0.6], VIOLET = [1.1, 0.5, 1.8], WARN = [1.3, 0.12, 0.04];

// Objective dressing: [model, scale, offset x, offset z, char]
const OBJ = {
  post: [['cache', 1.3, 0, 0]], site: [['cache', 1.2, 0, 0]], survivor: [['skimmer', 1.3, -3, 0], ['squad', 1.3, 3, 2]],
  jeep: [['jeep', 1.3, 0, 0, 0.5]], prize: [['hoverboat', 1.2, 0, 0]], hoodoo: [['m2', 1, 0, 0, 0.15], ['p:spire', 0.5, 14, -10], ['p:spire', 0.35, -13, -8]],
  tent: [['p:tent', 1, 0, 0], ['cache', 1, 8, 4]], cabin: [['p:house2', 1, 0, 0]], gas: [['bunker', 1, 0, 0], ['depot', 0.6, 11, 3]],
};
const MOONS = { thrush: 1, oltenia: 0.8, mice: 1, sulewesi: 0.7, anycost: 0.8, emporion: 0.6, fortress: 0.8, meridienne: 0.7, ambiorix: 0.6 };

export async function loadAssets() {
  const [veh, props, fx] = await Promise.all([models('models/vehicles.bin'), models('models/props.bin'), FX.load()]);
  return { veh, props, fx };
}

function blobTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.55, 'rgba(0,0,0,.7)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
}
let BLOB;

export class View {
  constructor(R3, assets) {
    this.R = R3; this.A = assets;
    this.cam = { yaw: 0, pitch: -0.08, dist: T.camDistM, zoom: 1, shake: 0, kick: 0, pos: new THREE.Vector3(), look: new THREE.Vector3(), fov: T.camFovDeg, mode: 'chase', orbit: 0, side: 0 };
    this.shakeK = 1; this.flashK = 1; this.hurt = 0; this.time = 0;
    BLOB ||= blobTex();
    this.blobG = new THREE.PlaneGeometry(1, 1); this.blobG.rotateX(-Math.PI / 2);
    this.blobM = new THREE.MeshBasicMaterial({ map: BLOB, transparent: true, depthWrite: false, opacity: 0.6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    const bg = new THREE.CylinderGeometry(1, 1, 1, 16, 1, true); bg.translate(0, 0.5, 0); this.beaconG = bg;
    this.beaconM = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uC: { value: new THREE.Color(...GOLD) }, uT: { value: 0 } },
      vertexShader: 'varying vec2 vU; varying float vF; void main(){ vU=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform vec3 uC; uniform float uT; varying vec2 vU; varying float vF; void main(){ float a=(1.-vU.y)*(1.-vU.y)*vF*vF*(.7+.3*sin(vU.y*30.-uT*3.)); gl_FragColor=vec4(uC*a*.28,1.); }' });
  }

  async load(sim) {
    this.clear();
    const m = sim.m, W = sim.world, r = rng(m.seed || 1);
    this.sim = sim; this.W = W; this.m = m;
    const p0 = W.at(20), az = Math.atan2(p0.dz, p0.dx) + (r() < 0.5 ? 1 : -1) * r.range(1.3, 2.3);
    const gl = groundLook(W.biome); this.dust = gl.dust;
    const look = await this.R.setLook(m.sky, { az, moon: MOONS[m.id] ?? (m.moon || 0), fogY: W.road[0].y, ground: gl.dust, crystal: m.id === 'oltenia', fogK: W.biome === 'jungle' ? 1.5 : 1, albedo: groundColor(W.biome, W.B.layers), settle: settle(W.biome) });
    this.look = look;
    this.terrain = await buildTerrain(W, this.R.q);
    this.scenery = await buildScenery(W, this.A.props, this.R.q, look, this.A.veh);
    this.R.scene.add(this.terrain.group, this.scenery.group);
    this.fx = new FX(this.R, W, this.A.fx, gl.dust); this.fx.flashK = this.flashK;
    for (const f of this.scenery.fires) this.fx.burn(f.x, f.y, f.z, f.big ? 1 : 1.1, 1e9, { big: f.big, far: f.far });
    if (m.fire) for (let i = 0; i < 26; i++) { const q = W.at(r() * W.length), o = (r() < 0.5 ? -1 : 1) * r.range(45, 160), x = q.x - q.dz * o, z = q.z + q.dx * o; this.fx.burn(x, W.hRaw(x, z) + 2, z, r.range(2.5, 4.5), 1e9); }
    if (m.watchers) this.addWatchers(r);
    this.group = new THREE.Group(); this.R.scene.add(this.group);
    this.ents = new Map(); this.wrecks = []; this.flying = []; this.zones = [];
    this.foeCamo = ['foeA', 'foeB', 'foeC', 'foeD'][hashStr(m.foe || 'x') % 4];
    this.beacon = new THREE.Mesh(this.beaconG, this.beaconM); this.beacon.renderOrder = 6; this.beacon.visible = false; this.group.add(this.beacon);
    if (look.night || look.glow) { // searchlight on the player's turret
      this.lamp = new THREE.SpotLight(0xfff0dc, look.night ? 1400 : 300, 260, 0.38, 0.7, 1.3); this.lampI = this.lamp.intensity; this.group.add(this.lamp, this.lamp.target);
      if (look.night) { // the beam made visible in the night air
        const g = new THREE.CylinderGeometry(0.3, 16, 70, 24, 1, true); g.translate(0, -35, 0); g.rotateX(Math.PI / 2);
        this.cone = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
          vertexShader: 'varying float vL; varying float vF; void main(){ vL=clamp(-position.z/70.,0.,1.); vec4 mv=modelViewMatrix*vec4(position,1.); vF=abs(dot(normalize(normalMatrix*normal),normalize(-mv.xyz))); gl_Position=projectionMatrix*mv; }',
          fragmentShader: 'varying float vL; varying float vF; void main(){ float a=pow(1.-vL,2.)*smoothstep(0.,.08,vL)*vF*vF; gl_FragColor=vec4(vec3(1.,.93,.82)*a*.05,1.); }' }));
        this.cone.renderOrder = 6; this.cone.frustumCulled = false; this.group.add(this.cone);
      }
    }
    this.snap();
  }
  addWatchers(r) {
    // silent onlookers in the treeline on Squire's World
    const g = this.A.veh.geo['squad.hull'], mat = hullMaterial('jungle', { seed: 0.4 }); this.watchMat = mat;
    const im = this.watchers = new THREE.InstancedMesh(g, mat, 14), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    for (let i = 0; i < 14; i++) { const p = this.W.at((i + 0.5) / 14 * this.W.length), o = (i % 2 ? 1 : -1) * r.range(55, 80), x = p.x - p.dz * o, z = p.z + p.dx * o; q.setFromAxisAngle(_v.set(0, 1, 0), Math.atan2(-(p.x - x), -(p.z - z))); im.setMatrixAt(i, m4.compose(_v.set(x, this.W.hRaw(x, z), z), q, _w.set(1.4, 1.4, 1.4))); }
    im.computeBoundingSphere(); this.R.scene.add(im);
  }
  clear() {
    if (!this.sim) return;
    for (const e of this.ents.values()) this.drop(e);
    for (const e of this.wrecks) this.drop(e);
    this.terrain.dispose(); this.scenery.dispose(); this.fx.dispose(); this.group.removeFromParent();
    if (this.watchers) { this.watchers.removeFromParent(); this.watchers.dispose(); this.watchMat.dispose(); this.watchers = null; }
    this.lamp?.dispose(); this.lamp = null; if (this.cone) { this.cone.geometry.dispose(); this.cone.material.dispose(); this.cone = null; } this.sim = null; this.R.flashes.length = 0;
    const P = this.R.post.u; P.uHurt.value = 0; P.uDesat.value = 0; P.uFlash.value.set(0, 0, 0);
  }
  drop(e) { e.popped?.removeFromParent(); for (const r of e.rigs) r.dispose(); e.blob?.removeFromParent(); }

  snap() { const P = this.sim.player; this.cam.yaw = P.yaw; this.cam.pitch = -0.06; this.cam.pos.set(P.x, P.y, P.z); this.cam.snap = true; this.cam.shake = 0; this.hurt = 0; }

  make(u) {
    const d = u.def, lib = this.A.veh, e = { u, rigs: [], pitch: 0, roll: 0, lean: 0, bank: 0, flash: 0, acc: 0, lastV: 0, lastYaw: u.yaw, ph: R() * 6, kick: 0, gp: 0 };
    let scheme = u.team === 0 ? (u.type === 'bear' ? 'militia' : this.m.camo) : u.team === 3 ? 'foeD' : this.foeCamo;
    if (u.camo) scheme = u.camo;
    const add = (name, s = 1, ox = 0, oz = 0, ch = 0) => {
      let rig;
      if (name.startsWith('p:')) { const k = name.slice(2); rig = new Rig({ geo: this.A.props.geo, rigs: { [k]: { hull: k } } }, k, 'standard', { scale: s, dust: this.dust, prop: true }); }
      else rig = new Rig(lib, name, scheme, { scale: s, dust: this.dust, seed: (u.id * 0.37) % 1 });
      rig.state.y = ch; rig.off = [ox, oz]; this.group.add(rig.root); e.rigs.push(rig); return rig;
    };
    if (d.marker) for (const [n, s, x, z, c] of OBJ[u.obj] || OBJ.site) add(n, s, x, z, c);
    else if (u.type === 'outpost' && u.name === 'Stricken tank') add('m2', 1.1, 0, 0, 0.3);
    else add(u.type === 'tank' && this.m.a4 ? 'm2a4' : d.model, d.drive === 'foot' ? 1.35 : u.type === 'skimmer' ? 1.3 : u.type === 'drone' ? 1.5 : 1);
    e.rig = e.rigs[0];
    e.pd = e.rig.tmesh?.geometry.userData.marks?.pd;
    if (d.drive !== 'air' && d.drive !== 'boat') {
      e.blob = new THREE.Mesh(this.blobG, this.blobM); e.blob.renderOrder = 2; e.blob.rotation.order = 'YXZ';
      const bb = e.rig.hull.geometry.boundingBox; e.blob.scale.set((bb.max.x - bb.min.x) * 1.5 * e.rig.scale, 1, (bb.max.z - bb.min.z) * 1.35 * e.rig.scale); this.group.add(e.blob);
    }
    this.ents.set(u.id, e);
    this.place(e, 0, true);
    return e;
  }

  place(e, dt, first) {
    const u = e.u, d = u.def, W = this.W, rig = e.rig, root = rig.root;
    const vis = !u.hidden; for (const r of e.rigs) r.root.visible = vis; if (e.blob) e.blob.visible = vis;
    if (!vis) return;
    const turn = dt > 0 ? wrap(u.yaw - e.lastYaw) / dt : 0; e.lastYaw = u.yaw;
    let y = u.y;
    if (d.drive === 'air') {
      e.bank = damp(e.bank, clamp(turn * 0.6, -1, 1), 3, dt); root.rotation.set(d.model === 'drone' ? -0.2 : 0.05, u.yaw, e.bank, 'YXZ');
      root.position.set(u.x, y, u.z); return;
    }
    const fx = fwdX(u.yaw), fz = fwdZ(u.yaw), L = u.r * 0.8, Wd = u.r * 0.55;
    const H = d.drive === 'hover' ? (x, z) => W.surf(x, z) : (x, z) => W.h(x, z);
    let tp = 0, tr = 0;
    if (d.drive !== 'foot' && d.drive !== 'boat' && d.drive !== 'fixed') {
      tp = Math.atan2(H(u.x + fx * L, u.z + fz * L) - H(u.x - fx * L, u.z - fz * L), 2 * L);
      tr = Math.atan2(H(u.x - fz * Wd, u.z + fx * Wd) - H(u.x + fz * Wd, u.z - fx * Wd), 2 * Wd);
      tp = clamp(tp, -0.5, 0.5); tr = clamp(tr, -0.5, 0.5);
    }
    const k = first ? 1e3 : d.drive === 'hover' ? 5 : 12;
    e.pitch = damp(e.pitch, tp, k, dt); e.roll = damp(e.roll, tr, k, dt);
    if (d.drive === 'hover') {
      const acc = dt > 0 ? (u.speed - e.lastV) / dt : 0; e.lastV = u.speed;
      e.lean = damp(e.lean, clamp(acc * 0.003, -0.07, 0.07), 4, dt);
      const lat = u.vx * -fz + u.vz * fx; // sideways slip
      e.bank = damp(e.bank, clamp(turn * 0.05 * Math.min(1, Math.abs(u.speed) / 15) - lat * 0.004, -0.16, 0.16), 5, dt);
      e.ph += dt * 1.7; y += 0.25 + Math.sin(e.ph) * 0.07;
    } else if (d.drive === 'boat') { e.ph += dt; e.bank = Math.sin(e.ph) * 0.04; y -= 0.6; }
    else if (d.drive === 'foot') { if (Math.abs(u.speed) > 0.5) { e.ph += dt * 11; y += Math.abs(Math.sin(e.ph)) * 0.18; e.bank = Math.sin(e.ph) * 0.04; } }
    else if (d.speed) { const acc = dt > 0 ? (u.speed - e.lastV) / dt : 0; e.lastV = u.speed; e.lean = damp(e.lean, clamp(acc * 0.003, -0.04, 0.04), 6, dt); }
    e.kick = damp(e.kick, 0, 6, dt);
    for (const r of e.rigs) {
      r.root.position.set(u.x + r.off[0], r === rig ? y : W.surf(u.x + r.off[0], u.z + r.off[1]), u.z + r.off[1]);
      r.root.rotation.set(e.pitch + e.lean, d.drive === 'foot' && u.team === 1 ? u.tyaw : u.yaw, e.roll + e.bank, 'YXZ');
    }
    if (e.kick > 0.01) { rig.body.position.set(-fwdX(u.tyaw - u.yaw) * e.kick * 0.5, 0, -fwdZ(u.tyaw - u.yaw) * e.kick * 0.5); rig.body.rotation.x = e.kick * 0.04 * Math.cos(u.tyaw - u.yaw); rig.body.rotation.z = -e.kick * 0.05 * Math.sin(u.tyaw - u.yaw); }
    let gp = u.pitch;
    if (!u.isPlayer) { const t = u.ai.tgt; gp = t?.alive ? clamp(Math.atan2(t.y - u.y, Math.hypot(t.x - u.x, t.z - u.z)), -0.15, 0.8) : 0; e.gp = damp(e.gp, gp, 5, dt); gp = e.gp; }
    rig.pose(wrap(u.tyaw - u.yaw), gp, u.recoil);
    if (e.blob) { e.blob.position.set(u.x, W.surf(u.x, u.z) + 0.25, u.z); e.blob.rotation.set(e.pitch, u.yaw, e.roll); }
  }

  muzzle(u, light) {
    const e = this.ents.get(u?.id); if (!e) return null;
    if (light && e.pd) { e.rig.root.updateMatrixWorld(); return _v.fromArray(e.pd).applyMatrix4(e.rig.turret.matrixWorld); }
    return e.rig.muzzle(_v);
  }

  shake(a) { this.cam.shake = Math.min(1.2, this.cam.shake + a); }
  near(x, z, r = 200) { const c = this.R.cam.position; return clamp(1 - Math.hypot(x - c.x, z - c.z) / r, 0, 1); }

  // ---------- events
  event(ev) {
    const fx = this.fx, S = this.sim, P = S.player;
    switch (ev.t) {
      case 'beam': {
        const w = ev.w, light = w.kind === 'auto', heavy = !!w.heavy;
        const m = this.muzzle(ev.u, light), a = m ? { x: m.x, y: m.y, z: m.z } : ev.a;
        let kind = w.fx; if (ev.u.team === 1 && kind === 'power') kind = 'epower';
        if (ev.pd) { for (let i = 0; i < 3; i++) fx.later(i * 0.06, () => fx.beam(a, { x: ev.b.x + rr(-2, 2), y: ev.b.y + rr(-2, 2), z: ev.b.z + rr(-2, 2) }, kind, false)); break; }
        fx.beam(a, ev.b, kind, heavy);
        if (ev.hit) { if (light) fx.later(Math.hypot(ev.b.x - a.x, ev.b.z - a.z) / 900, () => fx.impact(ev.b, kind, false, ev.hit)); else fx.impact(ev.b, kind, heavy, ev.hit); }
        if (!light) {
          const e = this.ents.get(ev.u.id); if (e) e.kick = heavy ? 1 : 0.5;
          if (heavy && ev.hit) this.fell(ev.b.x, ev.b.z, 7);
          if (ev.u.isPlayer) { this.shake(T.shakeFire); this.cam.kick = 1; this.glare = 0.5; }
          else this.shake(this.near(ev.b.x, ev.b.z, 60) * 0.3);
        }
        break;
      }
      case 'shot': { const m = this.muzzle(ev.u) || ev.a; fx.muzzleSmoke(m); break; }
      case 'launch': { const m = this.muzzle(ev.u) || ev.u; for (let i = fx.cnt(6); i > 0; i--) fx.smokePuff(m.x, m.y + 0.5, m.z, 2, 0.5, { vx: rr(-5, 5), vy: rr(0, 4), vz: rr(-5, 5), life: 2, a: 0.4 }); break; }
      case 'boom': {
        fx.explode(ev.x, ev.y, ev.z, ev.size, { dirt: ev.dirt });
        this.shake(this.near(ev.x, ev.z, 90 + ev.size * 60) * 0.35 * Math.min(2, ev.size));
        if (ev.size >= 1) this.fell(ev.x, ev.z, 8 * ev.size);
        if (ev.big) for (let i = 1; i < 5; i++) fx.later(i * 0.18 + R() * 0.1, () => fx.explode(ev.x + rr(-8, 8), ev.y + i * 5, ev.z + rr(-8, 8), ev.size * 0.6));
        break;
      }
      case 'intercept': fx.explode(ev.x, ev.y, ev.z, 0.9); fx.flare(ev.x, ev.y, ev.z, [1.5, 1, 0.6], 18, 0.3); break;
      case 'ads': {
        fx.explode(ev.x, ev.y, ev.z, 0.6); fx.sparks(ev.x, ev.y, ev.z, 20, [1.5, 1.2, 0.8], 40, 0.5, 0);
        const u = ev.u; fx.beams.push({ a: { x: u.x, y: u.y + 2, z: u.z }, b: { x: ev.x, y: ev.y, z: ev.z }, c: [1.5, 1.1, 0.6], w: 0.6, t: 0, life: 0.15 });
        break;
      }
      case 'hit': {
        const e = this.ents.get(ev.u.id); if (e) e.flash = Math.min(1, e.flash + (ev.amt > 20 ? 0.8 : 0.15));
        if (ev.u.isPlayer) { const k = clamp(ev.amt / 60, 0.05, 1); this.hurt = Math.min(1, this.hurt + k * 0.8); if (ev.amt > 15) { this.shake(T.shakeHurt * (0.5 + k)); if (e) e.kick = 0.8; } }
        break;
      }
      case 'kill': this.kill(ev); break;
      case 'abandoned': { const e = this.ents.get(ev.u.id); if (e) { this.ents.delete(ev.u.id); e.rig.state.y = 0.35; e.rig.state.x = 0; fx.burn(ev.u.x, ev.u.y + 2, ev.u.z, 0.8, 15, { noFire: true }); this.wreck(e); } break; }
      case 'smash': {
        const o = ev.o; this.scenery.removeSolid(o); fx.debris(o.x, o.y + 2, o.z, 18, 18, 1.8);
        for (let i = fx.cnt(16); i > 0; i--) fx.dustPuff(o.x + rr(-o.hw, o.hw), o.y + rr(1, o.h), o.z + rr(-o.hd, o.hd), 6, { vx: rr(-6, 6), vy: rr(1, 5), vz: rr(-6, 6), life: 3.5, a: 0.55 });
        const rub = new Rig({ geo: this.A.props.geo, rigs: { d: { hull: 'debris' } } }, 'd', 'standard', { scale: Math.max(1.5, o.hw / 2.5), prop: true }); rub.root.position.set(o.x, o.y, o.z); this.group.add(rub.root); this.wreck({ rigs: [rub], rig: rub });
        this.shake(this.near(o.x, o.z, 50) * 0.3);
        break;
      }
      case 'bump': this.shake(0.25); break;
      case 'jink': {
        for (let i = fx.cnt(18); i > 0; i--) { const s = rr(10, 30); if (P.wet) { fx.spray(P.x - ev.x * 3, P.y + 0.5, P.z - ev.z * 3, 3, -ev.x * s + rr(-6, 6), rr(2, 7), -ev.z * s + rr(-6, 6)); continue; } fx.dustPuff(P.x - ev.x * 3, P.y + 0.8, P.z - ev.z * 3, 3.5, { vx: -ev.x * s + rr(-6, 6), vz: -ev.z * s + rr(-6, 6), vy: rr(0, 3), life: 1.6, a: 0.45 }); }
        this.cam.kick = 0.6; break;
      }
      case 'sweep': fx.wave(ev.x, ev.z, T.sweepRadiusM, CYAN, T.sweepRadiusM / T.sweepSpeedMps * 1.3, 1.2); fx.wave(ev.x, ev.z, T.sweepFindM, CYAN, 1.1, 0.5); break;
      case 'reveal': fx.wave(ev.u.x, ev.u.z, 16, ev.u.def.marker ? GOLD : RED, 0.8); break;
      case 'secured': fx.wave(ev.u.x, ev.u.z, 30, GREEN, 1); break;
      case 'arty': this.zones.push({ x: ev.x, z: ev.z, r: ev.r, t: 0, life: ev.delay + 1.6, c: CYAN }); break;
      case 'warp': this.zones.push({ x: ev.x, z: ev.z, r: 6, t: 0, life: 1.3, c: VIOLET }); break;
      case 'blink': for (const p of [ev.from, ev.u]) { fx.flare(p.x, p.y + 1.5, p.z, VIOLET, 8, 0.4); fx.sparks(p.x, p.y + 1, p.z, 16, VIOLET, 12, 0.6); } break;
    }
  }
  fell(x, z, r) { const t = this.scenery.fell(x, z, r); for (const q of t.slice(0, 4)) { this.fx.debris(q.x, q.y + 4, q.z, 5, 14, 1.4); this.fx.dustPuff(q.x, q.y + 3, q.z, 5, { life: 2.5 }); } }
  wreck(e) { this.wrecks.push(e); if (this.wrecks.length > 28) this.drop(this.wrecks.shift()); }

  kill(ev) {
    const u = ev.u, e = this.ents.get(u.id), fx = this.fx, d = u.def;
    if (e) this.ents.delete(u.id);
    const s = clamp(u.r / 3.6, 0.7, 2.6);
    if (ev.src?.isPlayer) this.shake(T.shakeKill * (0.4 + this.near(u.x, u.z, 300)));
    if (d.soft || d.drive === 'foot') { // restrained: a burst of dust and the squad is gone
      if (e) this.drop(e);
      for (let i = fx.cnt(8); i > 0; i--) fx.dustPuff(u.x + rr(-2, 2), u.y + 1, u.z + rr(-2, 2), 3, { vx: rr(-4, 4), vy: rr(1, 4), vz: rr(-4, 4), life: 1.8, a: 0.6 });
      fx.sparks(u.x, u.y + 1, u.z, 8, [1.4, 0.8, 0.4], 14, 0.5); return;
    }
    if (!d.boom) fx.explode(u.x, u.y + u.h * 0.5, u.z, s * 1.6);
    if (d.boss) for (let i = 1; i < 7; i++) fx.later(i * 0.25, () => fx.explode(u.x + rr(-u.r, u.r), u.y + rr(2, u.h + 4), u.z + rr(-u.r, u.r), 1.4));
    if (!e) return;
    const rig = e.rig; rig.state.x = 0; rig.state.y = 0.85; rig.state.z = 1;
    if (d.drive === 'air') { this.flying.push({ o: rig.root, e, v: new THREE.Vector3(u.vx * 0.7, 0, u.vz * 0.7), spin: new THREE.Vector3(0.5, 0, 5), t: 0, crash: true }); return; }
    if (u.type === 'depot') { this.drop(e); fx.burn(u.x, u.y, u.z, 2.5, 30); return; }
    rig.root.position.y = u.y - (d.drive === 'hover' ? 0.3 : 0); rig.body.position.set(0, 0, 0); rig.body.rotation.set(0, 0, rr(-0.06, 0.06));
    if (d.drive === 'boat') rig.root.rotation.z = 0.3;
    if (rig.tmesh && (d.mass || 0) > 30 && R() < 0.6 && !u.isPlayer) {
      this.group.attach(rig.turret);
      this.flying.push({ o: rig.turret, e, v: new THREE.Vector3(rr(-8, 8), rr(18, 28), rr(-8, 8)), spin: new THREE.Vector3(rr(-4, 4), rr(-3, 3), rr(-4, 4)), t: 0 });
      e.popped = rig.turret;
    } else if (rig.tmesh) { rig.turret.rotation.z = rr(-0.2, 0.2); rig.gun.rotation.x = -0.15; }
    e.fire = fx.burn(u.x, u.y + u.h * 0.6, u.z, s * 1.1, u.isPlayer ? 60 : 28);
    this.wreck(e);
  }

  // ---------- frame
  frame(dt, rdt = dt) {
    const S = this.sim; if (!S) return;
    this.time += dt;
    const fx = this.fx, P = S.player, cam = this.R.cam;
    for (const u of S.units) {
      if (!u.alive) continue;
      const e = this.ents.get(u.id) || this.make(u); e.live = true;
      this.place(e, dt);
      if (!u.isPlayer && !u.hidden && u.def.speed && this.cam.mode === 'chase' && !this.cam.custom) { // keep bystanders out of the lens
        const cx = cam.position.x - P.x, cz = cam.position.z - P.z, l = Math.hypot(cx, cz) || 1, t = clamp(((u.x - P.x) * cx + (u.z - P.z) * cz) / (l * l), 0, 1.2);
        e.rig.root.visible = !(t > 0.35 && Math.hypot(u.x - P.x - cx * t, u.z - P.z - cz * t) < u.r + 2.5); if (e.blob) e.blob.visible = e.rig.root.visible;
      }
      e.flash = damp(e.flash, 0, 12, dt);
      const st = e.rig.state; st.x = e.flash * 0.35 * this.flashK;
      if (!u.def.marker && !u.def.soft) st.y = clamp((0.6 - u.hp / u.maxHp) * 0.8, 0, 0.4);
      if (u.hidden || dt <= 0) continue;
      const d = u.def, dist = Math.hypot(u.x - cam.position.x, u.z - cam.position.z);
      if (dist < 260 && d.speed && d.drive !== 'foot' && d.drive !== 'air') {
        const sp = Math.hypot(u.vx, u.vz), hov = d.drive === 'hover';
        e.acc += dt * (hov ? 4 + sp * 0.9 : sp * 0.6) * fx.k * (u.r / 4) * (this.W.B.urban ? 0.4 : 1) * (this.look.wet ? 0.3 : 1);
        while (e.acc > 1) {
          e.acc--; const a = R() * 6.28, ox = Math.cos(a) * u.r, oz = Math.sin(a) * u.r, wet = this.W.depth(u.x, u.z) > 0.2;
          const bx = hov ? ox : -fwdX(u.yaw) * u.r + ox * 0.5, bz = hov ? oz : -fwdZ(u.yaw) * u.r + oz * 0.5;
          if (wet) { fx.spray(u.x + bx, u.y + 0.3, u.z + bz, u.r * 0.6, ox * (hov ? 2 : 0.5) + u.vx * 0.3, rr(1.5, 5), oz * (hov ? 2 : 0.5) + u.vz * 0.3); continue; }
          fx.dustPuff(u.x + bx, u.y + 0.6, u.z + bz, u.r * 0.75, { vx: ox * (hov ? 1.6 : 0.3) + u.vx * 0.3, vz: oz * (hov ? 1.6 : 0.3) + u.vz * 0.3, vy: rr(0.5, 2), life: rr(1.4, 2.6), a: 0.12 + Math.min(0.2, sp / 120) });
        }
      }
      if (u.hp < u.maxHp * 0.5 && !d.soft && !d.marker && dist < 400) {
        e.acc2 = (e.acc2 || 0) + dt * 8 * fx.k;
        while (e.acc2 > 1) { e.acc2--; fx.smokePuff(u.x, u.y + u.h * 0.8, u.z, 1.6, 0.1, { life: 2.5, a: 0.5, vy: 4 }); if (u.hp < u.maxHp * 0.25 && !u.isPlayer) fx.fire(u.x, u.y + u.h * 0.7, u.z, 1.3); }
      }
      if (d.drive === 'air' && u.type === 'flyer') { fx.spark(u.x - fwdX(u.yaw) * 5, u.y, u.z - fwdZ(u.yaw) * 5, { s0: 3, s1: 1, life: 0.05, r: 5, g: 2.5, b: 1 }); }
      if (u.isPlayer && Math.abs(u.speed) > 3 && (d.mass || 0) > 20 && ((this.fellT = (this.fellT || 0) - dt) <= 0)) { this.fellT = 0.1; this.fell(u.x, u.z, u.r + 1); }
      // telegraphs
      for (const g of u.guns) if (g.tele > 0 && g.tgt) {
        const k = 1 - g.tele / g.tele0, m = this.muzzle(u); if (!m) continue;
        const mine = g.tgt === P, c = BOLT[g.w.fx] || RED;
        const pulse = g.tele < 0.4 ? 0.6 + 0.4 * Math.sin(this.time * 50) : 1;
        fx.spark(m.x, m.y, m.z, { s0: 1.5 + k * (g.w.heavy ? 6 : 3.5), life: 0.03, r: c[0] * 4, g: c[1] * 4, b: c[2] * 4, heat: 4, fin: 0.01 });
        if (g.w.kind !== 'missile') fx.rib.add(m.x, m.y, m.z, g.ax, g.ay, g.az, (mine ? 0.25 : 0.12) + k * 0.3, 2.2, 0.25 + k * 0.2, 0.1, (mine ? 0.35 + k * 0.65 : 0.15) * pulse, 3);
      }
      if (u.protected || u.ward) fx.rings.add(u.x, u.z, u.r + 2, u.r + 3.2, [0.5, 0.8, 1.2], 0.5, true);
      if (u.def.marker && u.site && !u.taken) fx.rings.add(u.x, u.z, 26, 30, GOLD, 0.7);
    }
    for (const [id, e] of this.ents) if (!e.u.alive || !e.live) { this.ents.delete(id); this.drop(e); } else e.live = false;

    // projectiles
    for (const s of S.shots) {
      if (!s.alive) continue;
      const px = s.px ?? s.x, py = s.py ?? s.y, pz = s.pz ?? s.z;
      let dx = s.x - px, dy = s.y - py, dz = s.z - pz; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      if (s.kind === 'shell') { fx.rib.add(s.x - dx * 14, s.y - dy * 14, s.z - dz * 14, s.x, s.y, s.z, 0.45, 5, 2.6, 1, 1, 2); }
      else {
        const big = s.kind !== 'missile';
        fx.spark(s.x, s.y, s.z, { s0: big ? 4 : 2.2, life: 0.03, r: 6, g: s.team ? 2.4 : 3, b: 1, heat: 4, fin: 0.01 });
        fx.rib.add(s.x - dx * (big ? 30 : 8), s.y - dy * (big ? 30 : 8), s.z - dz * (big ? 30 : 8), s.x, s.y, s.z, big ? 0.9 : 0.4, 5, 2.2, 0.8, 1, 2);
        if (dt > 0 && l < 100) { const n = Math.min(4, Math.ceil(l / 4)); for (let i = 0; i < n; i++) if (R() < fx.k) fx.smokePuff(px + (s.x - px) * i / n, py + (s.y - py) * i / n, pz + (s.z - pz) * i / n, big ? 2.2 : 1.1, 0.55, { vx: 0, vy: 0.4, vz: 0, life: big ? 2.5 : 1.3, a: 0.4, grow: 2.5 }); }
        if (s.kind === 'lob' && s.team === 1) { const k = s.t / s.fl, R0 = s.w.splash; fx.rings.add(s.tx, s.tz, R0 * 0.55, R0, WARN, 0.3 + k * 0.35); fx.rings.add(s.tx, s.tz, Math.max(0, R0 * k - 1), R0 * k + 0.3, WARN, 0.6, true); }
      }
      if (dt > 0) { s.px = s.x; s.py = s.y; s.pz = s.z; }
    }
    for (const m of S.mines) if (m.alive && m.seen) fx.spark(m.x, m.y + 0.6, m.z, { s0: 1.6, life: 0.03, r: 6, g: 0.6, b: 0.3, a: 0.5 + 0.5 * Math.sin(this.time * 12) });
    this.zones = this.zones.filter(z => (z.t += dt) < z.life);
    for (const z of this.zones) { const q = z.r * (1 - z.t / z.life); fx.rings.add(z.x, z.z, z.r * 0.6, z.r, z.c, 0.35 + 0.12 * Math.sin(this.time * 10)); fx.rings.add(z.x, z.z, Math.max(0, q - 1), q + 0.5, z.c, 0.6, true); }

    // objective
    const ob = this.hideMarks ? null : S.objective();
    this.beacon.visible = false; this.beaconM.uniforms.uT.value = this.time;
    if (ob && !ob.none) {
      const st = S.st;
      if (ob.zone) { const r = Math.min(ob.zone, 110); fx.rings.add(st.A.x, st.A.z, r - 6, r, GOLD, 0.55); if (ob.k === 'take' && ob.prog > 0) fx.rings.add(st.A.x, st.A.z, r - 3, r + 1, GREEN, 1.5, true, ob.prog); }
      if (ob.area) fx.rings.add(st.A.x, st.A.z, ob.area - 5, ob.area, CYAN, 0.35);
      if ((ob.zone && ob.zone < 100) || (st.waiting)) { this.beacon.visible = true; this.beacon.position.set(st.A.x, this.W.surf(st.A.x, st.A.z), st.A.z); this.beacon.scale.set(3, 160, 3); }
    }

    // thrown turrets and falling aircraft
    this.flying = this.flying.filter(f => {
      f.t += dt; f.v.y -= 20 * dt; f.o.position.addScaledVector(f.v, dt);
      f.o.rotation.x += f.spin.x * dt; f.o.rotation.y += f.spin.y * dt; f.o.rotation.z += f.spin.z * dt;
      const p = f.o.position; if (dt > 0 && R() < 0.7) fx.smokePuff(p.x, p.y, p.z, 1.5, 0.08, { life: 1.6, vy: 1, heat: 1.5 });
      const g = this.W.surf(p.x, p.z);
      if (p.y < g + 0.3 || f.t > 8) {
        p.y = g + 0.2;
        if (f.crash) { fx.explode(p.x, g, p.z, 1.2); fx.burn(p.x, g, p.z, 1, 12); this.drop(f.e); }
        else { f.o.rotation.x = 0.2; f.o.rotation.z = 0.3; fx.dustPuff(p.x, g + 1, p.z, 5); fx.debris(p.x, g + 1, p.z, 5, 10); }
        return false;
      }
      return true;
    });
    for (const e of this.wrecks) { const s = e.rig.state; if (s.z > 0) s.z = Math.max(0, s.z - dt * 0.05); }

    this.camera(rdt);
    if (this.lamp) { const e = this.ents.get(P.id); this.lamp.intensity = e ? this.lampI : 0; if (e) { this.lamp.position.set(P.x, P.y + P.h + 1.5, P.z); this.lamp.target.position.set(P.x + fwdX(P.tyaw) * 80, P.y + Math.sin(P.pitch) * 80, P.z + fwdZ(P.tyaw) * 80); }
      if (this.cone) { this.cone.visible = !!e; if (e) { this.cone.position.copy(this.lamp.position); this.cone.lookAt(this.lamp.target.position); this.cone.rotateY(Math.PI); } } }
    // lens: barely there in play so distant targets stay sharp, deeper for cinematics
    const C = this.cam, lens = this.R.lens, cine = C.custom || C.mode === 'orbit';
    lens.focus = C.focus || (C.custom ? cam.position.distanceTo(_v.set(P.x, P.y, P.z)) : Math.max(8, cam.position.distanceTo(_v.set(P.x, P.y, P.z))));
    lens.aperture = damp(lens.aperture, C.aperture ?? (cine ? 1.6 : C.aimZoom > 0.5 ? 0 : 0.35), 4, rdt || 0.016); lens.near = cine ? 0.8 : 0;
    if (C.aperture !== undefined && C.aperture !== null) lens.aperture = C.aperture;
    this.scenery.update(cam.position);
    fx.update(dt);

    const U = this.R.post.u;
    this.hurt = damp(this.hurt, 0, 2.5, rdt); this.glare = damp(this.glare || 0, 0, 10, rdt);
    const low = P.alive && P.hp < P.maxHp * 0.25 ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0;
    U.uHurt.value = Math.max(this.hurt * this.flashK, low * 0.8);
    U.uFlash.value.set(0.02, 0.05, 0.08).multiplyScalar(this.glare * this.flashK);
    U.uDesat.value = damp(U.uDesat.value, S.state === 'lost' ? 0.7 : 0, 2, rdt);
    this.R.render(dt, this.cam.pos);
  }

  camera(dt) {
    const C = this.cam, cam = this.R.cam, P = this.sim.player, W = this.W;
    const small = P.def.mass < 100;
    if (C.custom) { C.custom(cam, dt, this); C.pos.set(P.x, P.y, P.z); }
    else {
      if (C.snap) { C.pos.set(P.x, P.y, P.z); C.snap = false; }
      C.pos.x = damp(C.pos.x, P.x + P.vx * 0.08, T.camFollowPerSec * 1.5, dt); C.pos.z = damp(C.pos.z, P.z + P.vz * 0.08, T.camFollowPerSec * 1.5, dt); C.pos.y = damp(C.pos.y, P.y, 6, dt);
      // Upright screens: stand further back and lower, so the hull rides above the touch controls.
      const tall = cam.aspect < 1, portrait = tall ? 1.55 : 1;
      let dist = T.camDistM * (small ? 0.72 : 1) * C.zoom * portrait, h = T.camHeightM * (small ? 0.75 : 1) * (tall && C.mode === 'chase' ? 0.8 : 1);
      let yaw = C.yaw, pitch = C.pitch;
      if (C.mode === 'orbit' || !P.alive) { C.orbit += dt * (C.mode === 'orbit' ? 0.07 : 0.15); yaw = C.yaw + C.orbit; pitch = C.mode === 'orbit' ? -0.1 : -0.3; dist *= C.mode === 'orbit' ? 1.05 : 1.6; }
      const cp = Math.cos(pitch), dx = fwdX(yaw) * cp, dy = Math.sin(pitch), dz = fwdZ(yaw) * cp;
      // pivot above and slightly right of the hull
      const side = C.mode === 'orbit' ? 0 : (small ? 1.6 : 2.4) * (cam.aspect < 1 ? 0 : 1);
      const rx = Math.cos(yaw), rz = -Math.sin(yaw);
      const px = C.pos.x + rx * side, py = C.pos.y + h * 0.75, pz = C.pos.z + rz * side;
      // keep out of buildings
      let back = dist;
      if (W.near(px, pz).length || W.B.urban) { const t = W.ray(px, py, pz, -dx, -dy, -dz, dist); if (t < dist) back = Math.max(6, t - 1.5); }
      C.back = C.back === undefined || back < C.back ? back : damp(C.back, back, 3, dt);
      let x = px - dx * C.back, y = py - dy * C.back + 1.5, z = pz - dz * C.back;
      y = Math.max(y, W.surf(x, z) + 1.8);
      cam.position.set(x, y, z);
      cam.lookAt(x + dx * 50, y + dy * 50, z + dz * 50);
      if (C.mode === 'orbit' && C.side) cam.rotateY(C.side);
      const sp = clamp(Math.abs(P.speed) / P.def.speed, 0, 1);
      const fovT = (tall ? 66 : T.camFovDeg) + sp * T.camFovBoostDeg * (C.mode === 'chase' ? 1 : 0) - (C.aimZoom || 0) * 22 + (P.jinkT > 0 ? 5 : 0);
      C.fov = damp(C.fov, fovT, 4, dt);
      if (Math.abs(cam.fov - C.fov) > 0.01) { cam.fov = C.fov; cam.updateProjectionMatrix(); }
    }
    C.shake = Math.max(0, C.shake - T.shakeDecayPerSec * dt); C.kick = damp(C.kick, 0, 8, dt);
    const s = C.shake * C.shake * this.shakeK;
    this.st = (this.st || 0) + dt * 38;
    if (s > 0.0005 || C.kick > 0.01) {
      const q = this.st;
      cam.rotateX((Math.sin(q * 1.1) + Math.sin(q * 2.3)) * 0.012 * s + C.kick * 0.012 * this.shakeK);
      cam.rotateY((Math.sin(q * 1.3 + 2) + Math.sin(q * 2.9)) * 0.012 * s);
      cam.rotateZ(Math.sin(q * 0.9 + 4) * 0.015 * s);
      cam.position.y += Math.sin(q * 1.7) * T.shakeMaxM * 0.4 * s;
    }
    cam.updateMatrixWorld();
  }

  // World point under a screen position (NDC), and any enemy there.
  pick(nx, ny, out) {
    const cam = this.R.cam, S = this.sim, o = cam.position;
    _w.set(nx, ny, 0.5).unproject(cam).sub(o).normalize();
    const P = S.player, skip = Math.hypot(P.x - o.x, P.y - o.y, P.z - o.z) + 4;
    const ox = o.x + _w.x * skip, oy = o.y + _w.y * skip, oz = o.z + _w.z * skip;
    let t = this.W.ray(ox, oy, oz, _w.x, _w.y, _w.z, 800);
    const hit = S.rayUnits(ox, oy, oz, _w.x, _w.y, _w.z, t, 0, 1.3);
    out.target = null;
    if (hit && !hit.u.hidden) { t = hit.t; out.target = hit.u; }
    for (const s of S.shots) if (s.alive && s.team === 1 && s.kind !== 'shell') { const st = S.raySphere(ox, oy, oz, _w.x, _w.y, _w.z, s.x, s.y, s.z, 10); if (st >= 0 && st < t) { t = st; out.target = s; } }
    if (out.target) { const g = out.target; out.x = g.x; out.y = g.isShot ? g.y : S.center(g); out.z = g.z; }
    else { out.x = ox + _w.x * t; out.y = oy + _w.y * t; out.z = oz + _w.z * t; }
    return out;
  }
  project(x, y, z, out) {
    _w.set(x, y, z).project(this.R.cam);
    out.x = (_w.x * 0.5 + 0.5) * this.R.cw; out.y = (-_w.y * 0.5 + 0.5) * this.R.ch; out.vis = _w.z < 1 && _w.z > -1;
    return out;
  }
}
