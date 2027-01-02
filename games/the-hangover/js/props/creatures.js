// Tiger, chicken and baby: loading, blending between clips, gaze and fur level of detail.
import * as THREE from '../../vendor/three.js';
import { CREATURES, VEHICLES } from '../core/catalog.js';
import { CREATURE_ALIAS } from './clips.js';
import { Rig, blend, clamp, damp, smooth, mix } from './rig.js';
import { hardMat, coatMat, furShells, tuftMat, eyeMat, shadowCaster, directOnly } from './skin.js';
import { PT } from './tuning.js';
import * as tiger from './tiger.js';
import * as baby from './baby.js';
import * as chicken from './chicken.js';

const KINDS = {
  tiger: { mod: tiger, coat: { fur: true, scatter: 0.35, trans: 0.1, scatterColor: '#ffb070', sheen: 0.4, under: 0.9, spec: 0.3, bump: 0.6 }, fur: { len: 0.05, density: 9, comb: 1.3, droop: 0.3 },
    eye: { iris: '#e0b040', iris2: '#a8701c', white: '#5a4430', lid: '#6a4424', lid2: '#140c08', size: 0.7, open: 0.5, glow: 0.5, glint: 1.4 },
    sockets: { head: ['head', [0, 0.16, 0.08]], face: ['head', [0, 0.02, 0.12]], R: ['jaw', [0, -0.03, 0.14]], L: ['jaw', [0, -0.03, 0.14]], mouth: ['jaw', [0, -0.03, 0.14]], back: ['chest', [0, 0.2, 0]], chest: ['chest2', [0, -0.2, 0.15]] } },
  chicken: { mod: chicken, coat: { fur: true, scatter: 0.4, trans: 0.15, scatterColor: '#fff0e0', sheen: 0.4, spec: 0.5, bump: 0.8, rim: 0.7 }, eye: {},
    mats: { feather: (M, cr, f) => coatMat(M, 'chicken-feather', f.map.tex, f.nrm.tex, { fur: true, double: true, scatter: 0.5, trans: 0.4, scatterColor: '#fff0e0', spec: 0.4, bump: 0.6, rim: 0.5 }) },
    sockets: { head: ['head', [0, 0.05, 0.02]], R: ['head', [0, 0, 0.08]], L: ['head', [0, 0, 0.08]], mouth: ['head', [0, 0, 0.08]], back: ['body', [0, 0.08, 0]], chest: ['body', [0, 0, 0.12]] } },
  baby: { mod: baby, coat: { skin: true, scatter: 0.8, trans: 0.15, scatterColor: '#ff7050', spec: 0.35, bump: 0.6, rim: 0.6 },
    eye: { iris: '#8a5c3c', iris2: '#3e2618', white: '#f0e6de', size: 0.6, open: 2, glow: 0.45, glint: 1.6 },
    sockets: { head: ['head', [0, 0.1, 0]], R: ['handR', [0, -0.02, 0.02]], L: ['handL', [0, -0.02, 0.02]], chest: ['chest', [0, 0, 0.08]], back: ['chest', [0, 0, -0.06]] } },
};

const _v = new THREE.Vector3(), _g = new THREE.Vector3();
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

export class Creatures {
  constructor(R, store, mats) { this.R = R; this.store = store; this.mats = mats; this.live = new Set(); }

  files(id) {
    const base = `assets/props/${id}`;
    return { glb: this.store.file(base + '.glb'), map: this.store.texture(base + '.webp'), nrm: this.mats.rich ? this.store.texture(base + '_n.webp', { srgb: false, max: 1024 }) : { p: Promise.resolve(null), tex: null } };
  }
  load(id) { if (!KINDS[id]) return Promise.resolve(); const f = this.files(id); return Promise.all([f.glb.p, f.map.p, f.nrm.p]); }

  create(actor) {
    const id = actor.creature, def = CREATURES[id], K = KINDS[id], root = new THREE.Group(); root.name = 'creature:' + id;
    const inner = new THREE.Group(); root.add(inner);
    const cr = { id, K, root, inner, ready: false, gone: false, time: ((actor.seed || 1) * 1.37) % 50, ph: 0, speed: 0, moving: 0, socks: {}, lookY: 0, lookP: 0, fade: 1, base: 'idle', bt: 0, actN: -1, actW: 0, car: false };
    const fig = {
      root, height: def.size[1], cr,
      socket: n => { if (!cr.socks[n]) { const o = cr.socks[n] = new THREE.Object3D(); o.name = 'socket_' + n; inner.add(o); if (cr.ready) this.pin(cr, n); } return cr.socks[n]; },
      update: (dt, a, ctx) => this.update(cr, dt, a || actor, ctx),
      reset: () => { cr.snap = true; },
      dispose: () => this.dispose(cr),
    };
    this.live.add(cr);
    const stub = () => {
      const [w, h, l] = def.size; cr.stub = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshStandardMaterial({ color: { tiger: 0xb06a30, chicken: 0xe8e4d8, baby: 0xa8c0d8 }[id], roughness: 0.9 }));
      cr.stub.scale.set(w * 0.8, h * 0.7, l * 0.8); cr.stub.position.y = h * 0.45; inner.add(cr.stub);
    };
    if (!K) { stub(); return fig; }
    const f = this.files(id), go = () => { if (!cr.gone && f.glb.gltf) this.build(cr, f); };
    if (f.glb.gltf && f.map.tex && (f.nrm.tex || !this.mats.rich)) go();
    else { stub(); this.store.track(Promise.all([f.glb.p, f.map.p, f.nrm.p]).then(go)); }
    return fig;
  }

  build(cr, f) {
    const { K, id } = cr, M = this.mats;
    if (cr.stub) { cr.stub.removeFromParent(); cr.stub.geometry.dispose(); cr.stub.material.dispose(); cr.stub = null; }
    const model = THREE.SkeletonUtils.clone(f.glb.gltf.scene); cr.model = model; cr.inner.add(model);
    cr.X = model.children[0]?.userData || {};
    cr.eye = eyeMat(M, K.eye); cr.meshes = [];
    model.traverse(o => { if (o.isSkinnedMesh) cr.meshes.push(o); });
    for (const o of cr.meshes) {
      const g = o.userData.group; o.frustumCulled = false; o.castShadow = true; o.receiveShadow = true;
      if (g === 'coat') { o.material = coatMat(M, id, f.map.tex, f.nrm.tex, { ...K.coat, under: this.shells() ? K.coat.under : 1 }); cr.coat = o; }
      else if (g === 'eye') { o.material = cr.eye; o.castShadow = false; }
      else if (g === 'tuft') { if (M.rich) { o.material = tuftMat(M, id, f.map.tex, K.tuft || K.coat); o.castShadow = false; o.renderOrder = 2; cr.tuft = directOnly(o, this.R.camera); } else o.visible = false; }
      else if (g === 'shell') cr.shell = o;
      else if (g === 'whisker') { o.material = hardMat(M, K.hard); o.castShadow = false; directOnly(o, this.R.camera); }
      else o.material = K.mats?.[g]?.(M, cr, f) || hardMat(M, K.hard);
    }
    if (K.fur && M.rich && cr.coat && this.shells()) cr.fur = furShells(M, cr.shell || cr.coat, f.map.tex, K.fur);
    if (cr.shell) { // the coarse twin casts the shadow for the whole body
      cr.dropShell = shadowCaster(cr.shell);
      for (const o of cr.meshes) if (o !== cr.shell) o.castShadow = false;
    }
    cr.rig = new Rig(model); cr.solver = new K.mod[Object.keys(K.mod).find(k => k.endsWith('Rig'))](cr.rig, cr);
    const C = K.mod.controls; cr.cur = C.make(); cr.from = C.make(); cr.A = C.view(C.make()); cr.B = C.view(C.make()); cr.out = C.view(cr.cur);
    for (const n in cr.socks) this.pin(cr, n);
    cr.ready = true; cr.snap = true;
  }
  shells() { return PT.furShells[clamp(this.R.q?.detail ?? 2, 0, 4)] || 0; }

  pin(cr, n) {
    const s = cr.K.sockets[n] || cr.K.sockets.R, b = cr.rig.get(s[0]), o = cr.socks[n];
    if (!b) return; b.o.add(o); o.position.set(...s[1]);
  }

  clip(cr, name) { if (!name) return null; const C = cr.K.mod.CLIPS; if (Object.hasOwn(C, name)) return name; const al = CREATURE_ALIAS[cr.id]?.[name]; return al && Object.hasOwn(C, al) ? al : null; }

  update(cr, dt, a, ctx) {
    if (!cr.ready) return;
    const mod = cr.K.mod, G = mod.GAITS || {};
    const snap = cr.snap; cr.snap = false;
    cr.time += dt; cr.bt += dt; cr.actor = a;
    const host = a.ride?.host; cr.car = !!host?.vehicle; cr.held = !!a.ride?.socket; cr.seated = !!host && !cr.held; cr.seat = a.seat || 0;
    const g = ctx?.g || a.g; cr.across = false; cr.shared = false;
    if (cr.car && mod.inCar) {
      // re-seat inside the cabin: undo the mount, then apply the fitted placement
      const r = a.ride, seats = host.def?.seats || VEHICLES[host.model]?.seats || [], rear = seats[seats.length - 1];
      let mate = null;
      if (g?.actors && rear) for (const o of g.actors.values()) if (o !== a && !o.creature && o.ride?.host === host && o.visible !== false && Math.abs(o.ride.off[2] - rear[2]) < 0.4) mate = o;
      const P = mod.inCar(r, seats, mate ? mate.ride.off[0] : null);
      cr.across = P.across; cr.shared = !!P.shared;
      const mx = -r.off[0], my = r.off[1], mz = r.off[2], t0 = r.turn || 0, dx = P.x - mx, dz = P.z - mz, cs = Math.cos(-t0), sn = Math.sin(-t0);
      cr.inner.position.set(dx * cs + dz * sn, P.y - my, -dx * sn + dz * cs); cr.inner.rotation.y = P.turn - t0;
      cr.inner.scale.set(P.mirror ? -P.scale : P.scale, P.scale, P.scale);
    } else { cr.inner.position.set(0, a.ride ? 0 : cr.seat, 0); cr.inner.rotation.y = 0; cr.inner.scale.set(1, 1, 1); }

    // ground speed, also when something drags the actor along without setting speed
    let sp = Math.abs(a.speed || 0);
    if (cr.last && dt > 0 && !snap && !a.ride) { const d = Math.hypot(a.pos[0] - cr.last[0], a.pos[2] - cr.last[2]) / dt; if (sp < 0.01 && d > 0.15 && d < 12 && !a.act) sp = d; }
    cr.last = a.pos ? [a.pos[0], a.pos[1], a.pos[2]] : null;
    cr.speed = snap ? sp : damp(cr.speed, sp, 10, dt);

    let want = this.clip(cr, a.pose) || 'idle';
    if (mod.choose) want = mod.choose(cr, a, want);
    else if (cr.speed > 0.15 && !a.ride) {
      const g = this.clip(cr, a.gait);
      want = g && G[g] ? g : want === 'stalk' ? 'stalk' : cr.speed > (mod.runAt || PT.tigerRunAtMps) ? 'run' : 'walk';
    }
    if (want !== cr.base || snap) {
      if (!snap) { cr.from.set(cr.cur); cr.fade = 0; cr.fadeSec = mod.fadeSec?.(cr.base, want) ?? (G[want] || G[cr.base] ? PT.blendSec : PT.settleSec); }
      cr.base = want; cr.bt = 0;
    }
    const gait = G[cr.base];
    cr.moving = damp(cr.moving, cr.speed > 0.15 ? 1 : 0, 8, dt); if (snap) cr.moving = cr.speed > 0.15 ? 1 : 0;
    if (gait) { const v = cr.speed > 0.15 ? cr.speed : cr.base === 'stalk' ? 0 : gait.cycle * 0.8; cr.ph = (cr.ph + v * dt / gait.cycle) % 1; if (cr.base !== 'stalk') cr.moving = 1; }

    // gaze
    const act = a.act, an = act && this.clip(cr, act.clip);
    let ty = 0, tp = 0, gp = a.gazePoint?.(), has = !!gp;
    if (mod.target) {
      const cam = ctx?.camera || this.R.camera, T = mod.target(cr, a, g, an, gp, cam);
      gp = T?.p || null; has = !!gp; cr.watch = T?.k || 0;
      // the body comes round to face what a fixed actor was told to face, or what it roars at
      let turn = 0;
      if (!a.ride && T?.turn !== undefined && T.turn !== null && cr.speed < 0.15) turn = wrap(T.turn - a.heading);
      else if (!a.ride && a.fixed && cr.turn && cr.speed < 0.15 && cr.base !== 'sleep') turn = cr.turn;
      if (snap && !(T?.turn != null)) turn = 0;
      const t0 = cr.turn || 0, rate = (an ? PT.tigerTurnFastRadPerSec : PT.tigerTurnRadPerSec) * dt;
      cr.turn = snap ? turn : t0 + clamp(wrap(turn - t0) * (1 - Math.exp(-8 * dt)), -rate, rate);
      cr.turning = dt > 0 ? Math.abs(cr.turn - t0) / dt : 0;
      if (!a.ride && cr.turn) { // pivot about the shoulders so the head stays near its mark
        const pz = 0.3; cr.inner.rotation.y = cr.turn; cr.inner.position.set(-Math.sin(cr.turn) * pz, cr.seat, pz - Math.cos(cr.turn) * pz);
      }
      if (gp) { cr.inner.updateWorldMatrix(true, false); _g.set(gp[0], gp[1], gp[2]); cr.inner.worldToLocal(_g); (cr.aim ||= new THREE.Vector3()).copy(_g); }
    }
    cr.hasAim = has;
    if (gp) {
      if (mod.target) _v.copy(_g); else { cr.root.updateWorldMatrix(true, false); _v.set(gp[0], gp[1], gp[2]); cr.root.worldToLocal(_v); _v.y -= cr.seat; }
      const e = cr.X.eye || [0, 0.8, 0.5]; _v.x -= e[0]; _v.y -= e[1]; _v.z -= e[2] * 0.7;
      ty = clamp(Math.atan2(_v.x, _v.z), -1.3, 1.3); tp = clamp(-Math.atan2(_v.y, Math.hypot(_v.x, _v.z)), -0.6, 0.6);
    }
    const lk = an ? PT.lookPerSec * 2.5 : PT.lookPerSec;
    cr.lookY = snap ? ty : damp(cr.lookY, ty, lk, dt); cr.lookP = snap ? tp : damp(cr.lookP, tp, lk, dt);
    cr.watchK = snap ? (cr.watch || 0) : damp(cr.watchK || 0, cr.watch || 0, 3, dt);

    // evaluate
    const st = cr.st ||= {};
    Object.assign(st, { ph: cr.ph, speed: cr.speed, moving: cr.moving, car: cr.car, across: cr.across, shared: cr.shared, watch: cr.watchK, aim: has ? cr.aim : null, snap, held: cr.held, seated: cr.seated, time: cr.time, lookY: cr.lookY, lookP: cr.lookP, bt: cr.time, base: 'idle', a, cr });
    const A = cr.A.clear(); mod.CLIPS[cr.base](A, cr.time, st);
    if (cr.fade < 1 && !snap) { cr.fade = Math.min(1, cr.fade + dt / cr.fadeSec); blend(cr.cur, cr.from, A.arr, smooth(0, 1, cr.fade)); }
    else { cr.fade = 1; cr.cur.set(A.arr); }

    if (an) {
      if (act.n !== cr.actN) { cr.actN = act.n; cr.actBase = mod.BASES?.[cr.base] ? cr.base : 'idle'; cr.actT0 = act.t; cr.actAge = 0; cr.actSnap = snap; }
      cr.actAge += dt;
      cr.actHold = act.hold || act.loop;
      st.base = cr.actBase; const B = cr.B.clear(); mod.CLIPS[an](B, act.t, st);
      // actions that replace the whole pose ease in and out; overlays carry their own envelope
      let w = 1;
      if (!mod.OVER?.[an]) {
        if (!cr.actSnap && !(an === 'wake' && cr.base === 'sleep')) w = smooth(0, 0.2, Math.max(act.t - cr.actT0, cr.actAge));
        if (!cr.actHold) w *= 1 - smooth(act.sec - 0.25, act.sec, act.t);
      } else if (cr.actT0 > 0.05 && !cr.actSnap) w = smooth(0, 0.08, Math.max(act.t - cr.actT0, cr.actAge));
      blend(cr.cur, cr.cur, B.arr, w); cr.lastAct = (cr.lastAct || mod.controls.make()); cr.lastAct.set(cr.cur); cr.wasAct = true;
    } else if (cr.wasAct) {
      cr.wasAct = false; cr.actN = -1;
      if (!snap) { cr.from.set(cr.lastAct); cr.fade = 0; cr.fadeSec = PT.blendSec * 1.4; cr.cur.set(cr.from); }
    }

    if (snap && cr.solver.fresh !== undefined) cr.solver.fresh = true;
    cr.solver.pose(cr.out, st, dt);

    const c = cr.out, u = cr.eye.userData.u.uEye.value;
    const eg = cr.solver.eye; if (eg) u.set(eg[0], eg[1], clamp(c.lids ?? 0), c.pupil ?? 0.4);
    else u.set(clamp(cr.lookY * 0.5 + Math.sin(cr.time * 0.7) * 0.08, -0.6, 0.6), clamp(-cr.lookP * 0.5, -0.4, 0.4), clamp(c.lids ?? 0), c.pupil ?? 0.4);

    if (cr.fur || cr.tuft) {
      const cam = ctx?.camera || this.R.camera; cr.root.getWorldPosition(_v);
      const d = cam ? cam.position.distanceTo(_v) * ((cam.fov || 45) / 45) : 5, far = (cr.K.fur?.fade || PT.furFadeM);
      if (cr.fur) { const n = this.shells(); cr.fur.set(Math.round(mix(n, Math.max(3, n * 0.4), smooth(3, far, d))), 1 - smooth(far * 0.7, far, d)); }
      if (cr.tuft) cr.tuft.visible = d < far * 1.6;
    }
  }

  dispose(cr) {
    cr.gone = true; this.live.delete(cr); cr.root.removeFromParent();
    if (cr.stub) { cr.stub.geometry.dispose(); cr.stub.material.dispose(); }
    cr.fur?.dispose(); cr.dropShell?.(); cr.eye?.dispose(); cr.meshes?.[0]?.skeleton.dispose();
  }
}
