// Draws the simulation: builds each set, moves the camera and plays effects.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { bootAssets } from './gfx/boot.js';
import { E } from './gfx/env.js';
import { Interior, IU, onSurface, farMat } from './gfx/interior.js';
import { loadSpace, makeSky } from './gfx/space.js';
import { person, loadRig, NAMES, POSES, CAST, trimBodies } from './gfx/people.js';
import { Particles, Bolts, glow } from './gfx/fx.js';
import { clearMatCache, setMatQuality, flatten, stdMat } from './gfx/mat.js';
import { contact, dropDress } from './gfx/dress.js';
import { HDRI, turnTo } from './gfx/hdri.js';
import { models, loadModels, data, dropTex, dropModels } from './gfx/assets.js';
import { V, Batch, mesh, put, M, S, grid, gate, ring, shaft, aimShaft, waterMat, dispose, dropMats, curveY } from './gfx/kit.js';
import { LOOKS, SEAS } from './gfx/looks.js';
import { stage, buildInside, hubSet, stairRig, ladderRig } from './gfx/sets.js';
import * as O from './gfx/outside.js';
import * as A from './gfx/actors.js';
import { buildLevel } from './levels.js';
import { placeCast } from './modes/walk.js';
import { fwd, yawTo } from './modes/base.js';
import { HORN6, V3 } from './modes/fly.js';
import { centipedeAt } from './modes/scan.js';
import { W, TAU, frame, frameAt, toXYZ, domeZ, stairR, angleOf, floorR } from './world.js';
import { T, FEEL } from './tuning.js';
import { clamp, damp, dampA, lerp, smooth, wrap, rng, noise1 } from './util.js';

const ROOMS = new Set(['bridge', 'cabin', 'cabin2', 'lab', 'scope', 'council', 'lock']);
const STORM = { day: 0.6, col: [0.8, 0.85, 1.1], haze: [0.3, 0.33, 0.45], key: 2, cloud: 0 }; // not a cloud in the sky
const tmp = V(), tmp2 = V(), UPY = V(0, 1, 0), m4 = new THREE.Matrix4();
const aloft = st => !!(st.bike || st.float); // nothing underfoot
const POV = { 'Commander Norton': 'norton', 'Karl Mercer': 'mercer', 'Laura Ernst': 'ernst', 'Ruby Barnes': 'barnes', 'Jimmy Pak': 'jimmy', 'Pieter Rousseau': 'rousseau', 'Boris Rodrigo': 'rodrigo' };

export class View {
  constructor(canvas, level, drops = 0) {
    this.R = new Renderer(canvas, level, drops);
    this.opts = { shake: 1, flash: 1, motion: 1, dof: 1 };
    this.time = 0; this.fade = 1; this.fadeT = 0; this.trauma = 0; this.fl = 0; this.flc = [1, 1, 1];
    this.peers = []; this.peerFigs = new Map(); this.cine = null; this.camPos = V(); this.camLook = V(); this.fov = 60; this.snap = true;
    this.marks = [];
  }
  async init() {
    await Promise.all([bootAssets(this.R.q, this.R.mobile), loadSpace(), loadRig()]);
    this.I = new Interior(this.R.q); await this.I.load();
    this.sky = makeSky();
    this.R.far.add(this.sky, this.I.root);
    this.sparks = new Particles(1500, true); this.smoke = new Particles(600, false);
    this.bolts = new Bolts(3000); this.farBolts = new Bolts(3000);
    this.R.near.add(this.sparks.mesh, this.smoke.mesh, this.bolts.mesh); this.R.far.add(this.farBolts.mesh);
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  setQuality(l) {
    this.R.setQuality(l); setMatQuality(this.R.q); clearMatCache(); dropMats(); dropDress();
    this.applyGrade();
  }
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flash(k, c = [1, 1, 1]) { this.fl = Math.max(this.fl, k); this.flc = c; }
  burst(p, col = [1, 0.7, 0.3], n = 30, speed = 3) { this.sparks.burst(p, n, { speed, life: 1.2, size: 0.05 * Math.max(1, speed / 2), col: col.map(c => c * 3), drag: 1.5, g: this.st?.space ? 0 : 3 }); }
  spinSky(a, pole = false) { m4.makeRotationAxis(pole ? V(0, 1, 0) : V(0, 0, 1), a); this.sky.userData.u.uRot.value.setFromMatrix4(m4); }

  // ------------------------------------------------------------ building
  clear() {
    if (this.st) { dispose(this.st.root); dispose(this.st.far); for (const m of this.st.mats || []) m.dispose(); }
    for (const f of this.peerFigs.values()) if (f.root) dispose(f.root);
    this.peerFigs.clear(); this.st = null; this.figs = []; this.gates = []; this.upd = null; this.marks = [];
    this.sparks.clear(); this.smoke.clear();
    this.steady = 0; this.glance = null; this.talkOn = 0; this.focusD = 0; this.crownT = 0; this.spin = 0; this.calmK = 0; this.spotOn = null; this.glint = 0; this.beamOn = 0; this.storm = 0; this.crown = 0; this.boltT = 0; this.dawn = 0; this.mist = 0; this.mistOn = false; this.wavePass = 0; this.dejavu = 0; this.hurt = 0; this.beads = 0; this.fog = 0; this.black = 0; this.waveA = null; this.trauma = 0; this.fl = 0; this.warp = 0; this.under = 0;
    E.uFlare.value.w = 0; E.uSpot.value.w = 0; E.uPool.value.w = 0; E.uFlashL.value.w = 0; E.uBeads.value.x = E.uBeads.value.z = 0; IU.uCutK.value = 0; IU.uSink.value.w = 0; IU.uGlowK.value = 1; IU.uWave.value.set(0, 0, 400, 0); IU.uCloud.value.x = 0;
    this.sky.userData.u.uRot.value.identity();
  }

  // Fetch what a coming beat will need.
  preload(b) {
    if (b.set === 'cabin2' || b.o.props?.includes('biots')) loadModels('beasts.bin').catch(() => {});
    if (ROOMS.has(b.set)) { loadModels(`room_${b.set}.bin`).catch(() => {}); data(`lm_${b.set}.webp`, { repeat: false }).catch(() => {}); }
  }

  async load(g) {
    this.clear();
    const b = g.beat, o = g.o, m = g.m, q = this.R.q, ch = b.ch.n;
    if (this.R.mobile) {
      trimBodies(8);
      const seen = this.rooms ||= [];
      if (ROOMS.has(b.set)) { if (seen.includes(b.set)) seen.splice(seen.indexOf(b.set), 1); seen.push(b.set); }
      while (seen.length > 3) { const r = seen.shift(); dropModels(`room_${r}.bin`); dropTex(`lm_${r}.webp`); }
    }
    let st;
    this.g = g;
    if (ROOMS.has(b.set)) st = await O.room(b.set, o, ch);
    else if (b.set === 'earth') st = O.earthSet(g);
    else if (b.set === 'orrery') st = O.orrerySet(g);
    else if (b.set === 'deep') st = O.deepSet(g);
    else if (b.set === 'pole') st = O.poleSet(g);
    else if (b.set === 'bomb') st = await O.bombSet(g);
    else if (b.set === 'eclipse') st = O.eclipseSet(g);
    else if (b.set === 'sun') st = O.sunSet(g);
    else if (b.set === 'hub') { st = stage(); hubSet(st, o); }
    else if (b.set === 'stairs') st = await this.stairsSet(g);
    else if (b.set === 'air') st = await this.airSet(g);
    else if (b.set === 'sea') st = await this.seaSet(g);
    else if (b.set === 'cliff') st = await this.cliffSet(g);
    else st = buildInside(m.L || buildLevel(b.set, o), o, q);
    this.st = st;
    this.R.near.add(st.root); this.R.far.add(st.far);
    await this.populate(g, st);
    await this.direct(g, st);

    // environment
    const inside = !!st.F;
    this.I.root.visible = inside; this.sky.visible = !inside && !!st.sky;
    this.R.useFar = inside || !!st.sky;
    E.uInRama.value = inside ? 1 : 0;
    this.R.cam.near = st.near; this.R.cam.far = st.farClip; this.R.farCam.near = 5;
    this.R.setShadow(st.shadow);
    this.look = null;
    if (inside) {
      this.look = { ...(LOOKS[o.light] || LOOKS.day) };
      if (o.night && this.look.day) Object.assign(this.look, { day: 0.7, exp: 0.95 });
      if (b.mode === 'fly' && (o.kind === 'storm' || o.kind === 'crash')) Object.assign(this.look, STORM);
      if (b.set === 'sea' && b.mode === 'talk') this.look.cloud = 0.15;
      const sea = SEAS[o.sea || (ch >= 21 ? 'green' : ch >= 18 ? 'blue' : 'ice')];
      IU.uSea.value.set(...sea);
      IU.uCloud.value.set(this.look.cloud || 0, 3000, 0, 0);
      if (o.falls) IU.uCloud.value.x = 0.6;
      if (o.light === 'night2') { IU.uWave.value.w = 1; this.beads = 1; }
      if (st.cut?.circle) { IU.uCut.value.set(...st.cut.circle, 0); IU.uCutK.value = 1; }
      if (st.cut?.box) { IU.uCut.value.set(...st.cut.box); IU.uCutK.value = 2; }
      if (st.L && !st.hideNY) IU.uSink.value.set(0, st.L.spawn[2], 700, this.I.sagitta + 0.3);
      this.I.setFrame(st.F);
      this.applyLook();
      this.I.show({ falls: o.falls, hideTown: st.hideTown });
      this.I.ny.visible = !st.hideNY;
    } else this.applyOutside(st);
    this.applyGrade();
    this.R.points.forEach(p => { p.intensity = 0; });
    this.snap = true; this.t = 0; this.orb = { yaw: 0, pitch: 0, t: 9 };
    this.update(g, 0);
    this.capture();
    for (const e of g.events) if (e.type === 'fx') { this.cue(e.fx); e.shown = true; }
    if (g.opts.resume) { // settle what had already happened
      for (let i = 0; i < 40; i++) this.update(g, 0.1);
      this.trauma = this.fl = this.black = this.dejavu = this.boltT = 0; this.sparks.clear(); this.smoke.clear();
      this.glance = null;
      if (this.dawn) { this.dawn = 1; E.uBeads.value.z = 0; this.applyLook(); this.capture(); }
    }
    return true;
  }

  applyLook(k = 1) {
    const L = this.look, st = this.st, R = this.R, day = L.day * k;
    E.uDay.value = day; E.uDayCol.value.set(...L.col);
    const hk = L.day ? 0.15 + 0.85 * k : 1;
    E.uHaze.value.set(L.haze[0] * hk, L.haze[1] * hk, L.haze[2] * hk, L.dens + this.fog * 0.004);
    E.uHazeP.value.set(3000, 0.96, 0.000006 + this.mist * 0.00002 + this.fog * 0.01, 0);
    const a = L.amb || 0; E.uAmb.value.set(a, a, a * 1.15);
    // key light from the far side of the cylinder
    const d = st.keyDir ? st.keyDir.clone() : L.beam ? V(0.35, 0.8, 0.5).normalize() : V(0.45, 0.8, -0.4).normalize();
    E.uSunDir.value.copy(d);
    const c = L.keyCol || L.col, I = L.key * (L.day ? k : 1);
    E.uNearSpot.value = L.beam ? 0.12 : 1; // the key light already stands in for the searchlight
    R.sun.color.setRGB(c[0], c[1], c[2]); R.sun.intensity = I;
    E.uSunCol.value.set(c[0] * I * 0.5, c[1] * I * 0.5, c[2] * I * 0.5);
    R.hemi.color.setRGB(L.day ? 0.8 : 0.6, L.day ? 0.88 : 0.65, 1); R.hemi.groundColor.setRGB(0.35, 0.33, 0.3); R.hemi.intensity = L.hemi * (L.day ? k : 1);
    R.torch.intensity = (L.torch || 0) * (st.noTorch ? 0 : 60) * (st.torchK ?? 1);
    this.I.haze.visible = day > 0.01;
    // light returned by the ground, a rim to lift figures off the background, and low-lying haze
    const K = I / Math.PI, gy = st.groundY ?? (st.L ? st.L.ground(st.L.spawn[0], st.L.spawn[2]) : 0), gc = st.groundCol || (st.water || st.raft ? [0.12, 0.2, 0.16] : [0.3, 0.29, 0.27]);
    const air = aloft(st);
    E.uKey.value.set(c[0] * K, c[1] * K, c[2] * K);
    E.uBounce.value.set(c[0] * K * gc[0] * 0.9, c[1] * K * gc[1] * 0.9, c[2] * K * gc[2] * 0.9, air ? 0 : 6); E.uBounceY.value = gy;
    const rk = L.day ? 0.15 + 0.2 * K : 0.3;
    E.uRim.value.set(lerp(0.8, c[0], 0.5) * rk, lerp(0.9, c[1], 0.5) * rk, lerp(1.1, c[2], 0.5) * rk, 3.5);
    E.uDust.value.set(0.32, 0.3, 0.27, air ? 0 : 0.7);
    const fogK = L.day ? 0.0012 : 0.004;
    if (air) E.uFog.value.set(0, 0, 0, 0);
    else { const fk = L.day ? 0.8 : 2.5; E.uFog.value.set(L.haze[0] * hk * fk, L.haze[1] * hk * fk, L.haze[2] * hk * fk, fogK); E.uFogP.value.set(L.day ? 15 : 5, L.day ? 25 : 12, gy, 0.6); }
    const Ln = R.lens;
    Ln.vol = air ? 0 : L.day ? 0.0014 : L.beam ? 0.003 : 0; Ln.volDist = st.shadow * 2.2; Ln.volH = L.day ? 30 : 20; Ln.volY = gy; Ln.volG = 0.55;
    Ln.volCol.set(1, 1, 1); Ln.lampK = 0.5; Ln.lampR = 8; Ln.gi = 0.7; Ln.contact = 0.55; Ln.ao = 1;
  }
  applyOutside(st) {
    const R = this.R, I = st.indoor;
    E.uDay.value = 0; E.uHaze.value.set(0, 0, 0, 0); E.uAmb.value.set(0.02, 0.02, 0.025);
    if (st.sky) {
      const u = this.sky.userData.u; u.uSun.value.copy(st.sky.sun);
      u.uSunP.value.set(st.sky.r || 0.01, st.sky.off ? 0 : st.sky.k ?? 1, st.sky.cor ?? 1, 1); u.uGain.value = st.sky.gain ?? 1; u.uProm.value = st.sky.prom || 0; u.uWarm.value = st.sky.warm || 0;
    }
    E.uSunDir.value.copy(st.keyDir || V(0.3, 1, 0.4).normalize());
    if (I) {
      if (I.fog) { E.uHaze.value.set(...I.fog); E.uHazeP.value.set(1, 1, 0, 0); }
      R.sun.intensity = I.key; R.sun.color.setRGB(1, 0.95, 0.9); R.hemi.intensity = I.hemi; R.hemi.color.setRGB(0.9, 0.92, 1); R.hemi.groundColor.setRGB(0.4, 0.36, 0.32);
      R.torch.intensity = (I.torch || 0) * 30; E.uSunCol.value.set(0.5, 0.5, 0.5);
    } else {
      const k = st.keyK ?? 1; R.sun.intensity = 3.4 * k; R.sun.color.setRGB(1, 0.96, 0.9);
      R.hemi.intensity = st.fill ?? 0.6; R.hemi.color.setRGB(0.6, 0.7, 0.9); R.hemi.groundColor.setRGB(0.3, 0.29, 0.28); R.torch.intensity = 0;
      E.uSunCol.value.set(1.5, 1.45, 1.4);
    }
    const Ln = R.lens, K = R.sun.intensity / Math.PI, sc = R.sun.color;
    E.uKey.value.set(sc.r * K, sc.g * K, sc.b * K); E.uBounceY.value = 0; E.uFog.value.set(0, 0, 0, 0);
    Ln.volCol.set(1, 1, 1); Ln.volY = 0; Ln.volG = 0.5; Ln.ao = 1; Ln.gi = 0.8; Ln.contact = 0.5;
    if (I) {
      const warm = st.room === 'cabin' || st.room === 'council' || st.room === 'cabin2';
      E.uBounce.value.set(0.1 * K + 0.03, 0.085 * K + 0.025, 0.07 * K + 0.02, st.room === 'lock' ? 0 : 2.5);
      if (st.room) E.uRim.value.set(warm ? 0.4 : 0.3, warm ? 0.33 : 0.36, warm ? 0.27 : 0.46, 3.5); else E.uRim.value.set(0.25, 0.4, 0.7, 3);
      E.uDust.value.set(0.3, 0.3, 0.3, 0);
      // a breath of air in the larger rooms
      const big = st.room === 'council';
      if (big) { E.uFog.value.set(0.05, 0.05, 0.06, 0.003); E.uFogP.value.set(6, 8, 0, 0.3); }
      Ln.vol = st.room && st.room !== 'lock' ? (big ? 0.0015 : 0.003) : 0; Ln.volDist = big ? 30 : 12; Ln.volH = 20;
      Ln.lampK = big ? 0.5 : st.room ? 0.8 : 1; Ln.lampR = big ? 10 : 5; Ln.contact = 0.35;
    } else {
      E.uBounce.value.set(0.12 * K, 0.12 * K, 0.13 * K, st.grounded ? 30 : 0);
      E.uRim.value.set(0.35, 0.42, 0.55, 4); E.uDust.value.set(0.2, 0.2, 0.2, st.grounded ? 0.3 : 0);
      Ln.vol = 0; Ln.lampK = 0; Ln.lampR = 8; Ln.gi = 0.5; // nothing in vacuum to scatter light
    }
  }
  applyGrade() {
    const G = this.R.grade, st = this.st; if (!st) return;
    const L = this.look;
    G.uExp.value = L ? L.exp : st.indoor?.exp ?? 1.05;
    G.uBloom.value = L ? L.bloom : st.bloom ?? (st.indoor ? 0.06 : 0.08);
    G.uLook.value.set(L ? L.sat : 1.05, L ? L.con : 1.06, L ? L.vig : 0.35, 0.018);
    G.uShadowTint.value.set(0.96, 1.0, 1.06); G.uHighTint.value.set(1.03, 1.0, 0.97);
    G.uGain.value.set(1, 1, 1); G.uFx.value.set(0, 0, 0, 0); G.uFx2.value.set(0.00025, 0, st.space ? 0.5 : 0.15, 1); G.uScope.value = 0; G.uSun.value.set(0, 0, 0, 0);
    G.uSunCol.value.setRGB(1, 0.9, 0.8);
  }
  // Image-based light: a stored HDRI for the kind of place, blended with a probe of the scene itself.
  capture() {
    const st = this.st, R = this.R, d = E.uSunDir.value;
    if (st.room) {
      const own = HDRI[st.room], moon = st.room === 'council' || st.room === 'scope';
      const h = own && !moon ? { map: own, gain: 0.35 * (st.dimmed ? 0.6 : 1), turn: -Math.PI / 2, mix: 0.6 } : { map: HDRI[moon ? 'moonlab' : 'hangar'], gain: 0.3, turn: 0.6, mix: 0.45 };
      R.captureEnv(R.near, V(0, st.room === 'lock' ? 0 : 1.6, st.room === 'lock' ? -5 : 0), 0.8, 0.1, 200, h);
    } else if (st.F) {
      const p = this.camPos.clone(), L = this.look, o = this.g.o.light; p.y += 20;
      const name = o === 'dusk' ? 'dusk' : o === 'cloud' ? 'cloud' : 'day';
      const h = L.day > 0.3 ? { map: HDRI[name], gain: 0.32 * L.day, turn: turnTo(d), mix: 0.35, tint: L.col, ground: [0.1 * L.day, 0.095 * L.day, 0.09 * L.day], floor: 0.8 }
        : { map: HDRI.hangar, gain: L.key ? 0.25 : 0.15, turn: turnTo(d), mix: 0.5, tint: [0.8, 0.88, 1] };
      R.captureEnv(R.far, p, L.env, 10, 200000, h);
    } else if (st.sky) R.captureEnv(R.far, this.camPos, 1.2, 10, 300000, { map: HDRI.space, gain: 0.08 * Math.min(1.5, (st.fill ?? 0.6) / 0.6), turn: turnTo(d) + 2.2, mix: 0.5 });
    else R.captureEnv([], this.camPos, 1, 1, 100, { map: HDRI.hangar, gain: 0.08, mix: 1, tint: [0.5, 0.7, 1.2] });
  }

  // ------------------------------------------------------------ people
  async populate(g, st) {
    const m = g.m, o = g.o, L = st.L || (st.room ? buildLevel(st.room, o) : null);
    let list = [];
    const outfit = st.outfit || L?.outfit || m.L?.outfit || 'civil';
    if (g.mode === 'walk' || g.mode === 'eva') list = m.cast.map(c => ({ id: c.id, c }));
    else if (st.castAt) list = (st.castIds || o.cast || []).map((id, i) => { const p = st.castAt[i % st.castAt.length]; return { id, c: { x: p[0], y: p[1], z: p[2], yaw: Math.atan2(st.eye.x - p[0], st.eye.z - p[2]), speed: 0 } }; });
    else if (L && (o.cast || st.castIds)) list = placeCast(L, o.cast || st.castIds).map(c => ({ id: c.id, c }));
    if (g.mode === 'talk' && L && !L.room) {
      // gather the company in front of the camera
      if (L.id === 'valley') { st.eye.set(-2, -38.3, -40); st.look.set(-2, -38.6, -48); }
      else if (L.id === 'camp' && !(o.props || []).includes('camp')) { st.eye.set(0, 1.7, 18); st.look.set(0, 1.5, 26); }
      const d = st.look.clone().sub(st.eye).setY(0).normalize(), r = V(-d.z, 0, d.x);
      list.forEach((f, i) => { const s = (i - (list.length - 1) / 2) * 1.5, p = st.eye.clone().addScaledVector(d, 6 + (i % 2) * 1.1).addScaledVector(r, s); f.c = { ...f.c, x: p.x, z: p.z, y: L.ground(p.x, p.z) }; });
    }
    if (g.mode === 'talk' && st.room === 'council' && list.length) {
      // stand at the table's edge
      st.eye.set(0, 1.9, 7.2); st.look.set(0, 1.6, 0);
    }
    if (g.mode === 'talk' && st.room && st.room !== 'council' && list.length === 1) {
      const c = list[0].c; st.look.set(c.x, 1.4, c.z);
      const d = st.eye.clone().sub(st.look); const l = d.length(); if (l > 2.9) st.eye.copy(st.look).addScaledVector(d.normalize(), 2.9).setY(1.6);
      if (st.room === 'bridge') st.eye.set(0.9, 1.6, 1.2);
    }
    if (g.mode === 'talk' && st.raft) { // the crew are already seated
      st.raft.root.updateMatrixWorld(true);
      st.seated = st.raft.ids.map((id, i) => { const p = st.raft.crew[i].bones[0].getWorldPosition(V()); return { id, c: { x: p.x, y: p.y - 0.85, z: p.z } }; });
      list = [];
    }
    for (const f of list) {
      if (!Object.hasOwn(CAST, f.id)) continue;
      f.p = await person(f.id, outfit); st.root.add(f.p.root);
      if (!st.float && g.mode !== 'eva' && f.id !== 'sands') contact(f.p.root, 1.3, 1.1);
      if (st.float || g.mode === 'eva') f.p.play('float');
      else if (L?.face) f.c.yaw = Math.atan2(L.face[0] - f.c.x, L.face[1] - f.c.z);
      else if (g.mode !== 'walk') f.c.yaw = Math.atan2(st.eye.x - f.c.x, st.eye.z - f.c.z);
      f.yaw = f.c.yaw; f.p.root.position.set(f.c.x, f.c.y, f.c.z);
      this.figs.push(f);
    }
  }
  get speaker() { const l = this.g?.line || this.g?.choice?.l; return l?.w ? NAMES[l.w] : null; }
  updateFigs(g, dt) {
    const sp = this.speaker, fl = this.st.float || g.mode === 'eva';
    for (const f of this.figs) {
      const c = f.c, talking = f.id === sp;
      let want = c.yaw;
      if (talking && c.speed < 0.3 && g.mode !== 'walk') want = Math.atan2(this.camPos.x - c.x, this.camPos.z - c.z);
      f.yaw = dt ? dampA(f.yaw, want, 4, dt) : want;
      f.p.root.position.set(c.x, c.y - (fl ? 1 : 0), c.z); f.p.root.rotation.y = f.yaw;
      if (!fl) f.p.move(c.speed || 0, talking ? 'talk' : undefined);
      f.p.pose(dt);
    }
  }

  // ------------------------------------------------------------ moving sets
  async stairsSet(g) {
    const st = stage(), m = g.m, o = g.o, a = o.beta ? W.stairs[1] : 0;
    const s0 = g.mode === 'stairs' ? m.s : o.at, r0 = stairR(s0);
    st.F = m.S?.F || frame(a, r0, domeZ(r0) + 6);
    st.a = a; st.shadow = 20; st.farClip = 2000;
    const ladder = s0 < 1 && !(g.mode === 'stairs' && m.to > 1.5);
    if (g.mode === 'stairs') {
      st.ladder = ladderRig(st); st.flight = m.dir < 0 ? stairRig(st, 0.75, -45, 15) : stairRig(st, 0.75);
      st.hero = await person(POV[g.beat.ch.pov] || 'norton', o.light === 'dark' || o.light === 'cloud' ? 'eva' : 'field'); st.root.add(st.hero.root);
      st.torchK = 0.3; // the lamp on the camera would burn out the figure just ahead of it
      st.mates = [];
      for (const c of m.cast) { const p = await person(c.id, o.light === 'cloud' ? 'eva' : 'field'); st.root.add(p.root); st.mates.push({ p, c }); }
      if (o.light === 'dark' || o.light === 'night2') st.lamps.push({ p: V(1.5, 5, m.dir < 0 ? -2 : 2), c: [1, 0.93, 0.82], i: m.kind === 'slide' ? 14 : 30, d: 40 });
      if (o.light === 'dark') st.lamps.push({ p: V(-1, m.dir < 0 ? 16 : -10, m.dir < 0 ? 14 : -16), c: [0.9, 0.95, 1], i: 60, d: 50 });
      if (o.light === 'beam') { st.pool = 70; st.keyDir = V(0.4, 0.9, 0.25).normalize(); }
    } else {
      st.rig = ladder ? ladderRig(st) : stairRig(st, 0.75); st.rig.set(0);
      // the rig descends toward -z; turn it to match the fixed frame
      if (ladder) { st.rig.g.rotation.x = -Math.PI / 2 + 0.06; st.rig.g.position.set(0, 0, 1.2); }
      else { st.rig.g.rotation.x = Math.atan(0.75) - Math.atan(1 / 1.4); st.rig.g.position.set(0, -1.7, 0); }
      st.eye.set(0, 0, -2); st.look.set(0, 3000, -5000); st.noTorch = true;
    }
    return st;
  }

  async airSet(g) {
    const st = stage(), m = g.m;
    const crash = m.kind === 'crash';
    st.bike = await A.skybike('jimmy', { broken: crash }); st.root.add(st.bike.root);
    const p = g.mode === 'fly' ? m.pos : HORN6;
    st.F = frame(angleOf(p[0], p[1]), Math.hypot(p[0], p[1]), p[2]);
    st.shadow = 14; st.farClip = 30000; st.near = 0.2;
    if (g.mode === 'fly') {
      for (const t of g.tasks) {
        if (crash) break;
        for (const v of t.via) this.gates.push({ q: v.q, o: gate(Math.min(v.r || t.r * 0.6, 300), [0.4, 0.8, 1]), via: v, t });
        this.gates.push({ q: t.q, o: gate(Math.min(t.r * 0.6, 350), [1, 0.7, 0.3]), t });
      }
      for (const gt of this.gates) st.root.add(gt.o);
      // motes give a sense of speed
      const N = 300, P = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) P[i] = (Math.random() - 0.5) * 200;
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
      st.motes = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffffff, size: 0.25, transparent: true, opacity: 0.35, depthWrite: false })); st.motes.frustumCulled = false; st.motes.userData.own = true; st.root.add(st.motes);
    } else { st.eye.set(7, 5, -16); st.look.set(-2, -1, 10); st.bike.root.rotation.y = 0.3; }
    if (m.kind === 'crash') this.storm = this.crown = 1;
    return st;
  }

  async seaSet(g) {
    const st = stage(), m = g.m;
    st.F = g.mode === 'sail' ? m.F : frame(0.9, W.seaR, 22500);
    const crew = m.kind === 'trial' ? ['barnes', 'rodrigo'] : m.kind === 'cross' ? ['barnes', 'norton', 'rodrigo', 'jimmy', 'rousseau'] : ['barnes', 'norton', 'rodrigo', 'rousseau', 'jimmy'];
    st.raft = await A.raft(crew); st.root.add(st.raft.root);
    st.water = mesh(m.kind === 'wave' ? grid(-900, 900, -900, 900, 480, 40, x => curveY(W.seaR, x), 1.2) : grid(-900, 900, -900, 900, 120, 60, x => curveY(W.seaR, x), 2.2), waterMat({ fade: 850 }), 0, 0.05, 0, st.root);
    st.shadow = 12; st.farClip = 3000;
    if (g.mode === 'sail') {
      for (const v of m.via) { const o = gate(9, [0.4, 0.8, 1]); st.root.add(o); this.gates.push({ via: v, o, x: v.x, z: v.z }); }
      for (const t of g.tasks) if (!['ride', 'star', 'sharks'].includes(t.id)) { const o = gate(12); st.root.add(o); this.gates.push({ t, o, x: t.x, z: t.z }); }
      if (m.kind === 'flee') {
        st.star = A.starfish(); st.root.add(st.star.root); st.star.root.scale.setScalar(1.1); st.keyDir = V(0.4, 0.7, 0.6).normalize();
        st.sharks = [0, 1, 2, 3, 4].map(() => { const s = A.craft('shark'); s.root.scale.setScalar(1.5); st.root.add(s.root); return s; });
      }
    } else { st.eye.set(4.5, 2.6, 5); st.look.set(0, 1.6, -1); st.fov = 55; }
    return st;
  }

  async cliffSet(g) {
    const L = buildLevel('south', { at: 'edge' }), st = buildInside(L, g.o, this.R.q);
    st.hero = await person('jimmy', 'civil'); st.root.add(st.hero.root);
    st.shirt = A.shirt(); st.root.add(st.shirt); st.shirt.visible = false;
    const r = st.root.children.find(c => c.name === 'raft'); r.visible = false;
    st.raft = await A.raft(['barnes', 'norton', 'rodrigo', 'rousseau']); st.raft.root.position.set(-30, -500, 42); st.raft.root.rotation.y = 2.2; st.root.add(st.raft.root);
    const gl = st.root.children.find(c => c.isSprite); if (gl) gl.position.set(-30, -496, 42);
    st.shadow = 10; st.near = 0.1; st.keyDir = V(0.35, 0.8, 0.5).normalize();
    return st;
  }

  // ------------------------------------------------------------ per-mode direction
  async direct(g, st) {
    const m = g.m, o = g.o, b = g.beat;
    const cam = this.R.cam;
    const setCam = (pos, look, fov, k = 0, dt = 0) => {
      if (this.snap || !k || !dt) { this.camPos.copy(pos); this.camLook.copy(look); this.fov = fov; }
      else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camLook.lerp(look, a); this.fov = lerp(this.fov, fov, a); }
      this.roll = 0;
    };
    const eyeCam = (x, y, z, yaw, pitch, fov) => { const f = fwd(yaw, pitch); this.camPos.set(x, y, z); this.camLook.set(x + f[0] * 10, y + f[1] * 10, z + f[2] * 10); this.fov = fov; this.roll = 0; };
    this.roll = 0; this.up = V(0, 1, 0);
    const orbit = (dt, inp) => { const O2 = this.orb; if (this.lookIn && (this.lookIn[0] || this.lookIn[1])) { O2.yaw = clamp(O2.yaw - this.lookIn[0], -2.8, 2.8); O2.pitch = clamp(O2.pitch + this.lookIn[1], -0.6, 0.8); O2.t = 0; } else { O2.t += dt; if (O2.t > 2.5) { O2.yaw = damp(O2.yaw, 0, 1.5, dt); O2.pitch = damp(O2.pitch, 0, 1.5, dt); } } this.lookIn = null; return O2; };
    const anchor = V();
    const chase = (c, yaw, pitch, dist, h, fov, dt, k = 6, ahead = 0, carry = false) => {
      // carry the camera along with its subject so that speed does not stretch the tether
      if (!this.snap && carry) { tmp.subVectors(c, anchor); this.camPos.add(tmp); this.camLook.add(tmp); }
      anchor.copy(c);
      const O2 = orbit(dt), f = fwd(yaw + O2.yaw, pitch + O2.pitch);
      const pos = V(c.x - f[0] * dist, c.y - f[1] * dist + h, c.z - f[2] * dist), look = V(c.x + f[0] * ahead, c.y + f[1] * ahead + h * 0.4, c.z + f[2] * ahead);
      setCam(pos, look, fov, k, dt);
    };

    switch (g.mode) {
      case 'walk': {
        let bob = 0, kick = 0;
        this.upd = dt => {
          const p = m.p; bob += p.speed * dt * 1.6;
          const amp = FEEL.headBob && p.ground ? T.bobM * clamp(p.speed / 6, 0, 1.3) * this.opts.motion : 0;
          kick = damp(kick, FEEL.fovKick ? clamp((p.speed - 5) / 5, 0, 1) * T.fovRunDeg * this.opts.motion : 0, 5, dt);
          eyeCam(p.x, p.y + m.eyeH + Math.sin(bob * 2) * amp - m.land * 0.12 * this.opts.motion, p.z, p.yaw, p.pitch, (st.room ? 62 : 68) + kick);
          if (st.crab && m.crab) { const c = m.crab; st.crab.root.position.set(c.x, 0, c.z); st.crab.root.rotation.y = c.yaw; st.crab.update(dt, c.moving ? 3 : 0, (o.props || []).includes('crab') && !c.moving ? 1 : 0); }
          if (m.low > 0.01) this.roll = m.low * 0.12;
          this.R.focus.set(p.x, p.y, p.z);
        };
        break;
      }
      case 'eva': {
        let line = null;
        if (b.set === 'hub') { line = mesh(new THREE.CylinderGeometry(0.015, 0.015, 1, 6, 1, true), M(0xb08a2a, 0.8), 0, 0, 0, st.root); line.frustumCulled = false; line.castShadow = false; }
        this.upd = dt => {
          const p = m.p; eyeCam(p.x, p.y, p.z, p.yaw, p.pitch, 68);
          this.roll = Math.sin(this.t * 0.5) * 0.01 * this.opts.motion;
          if (st.gates) m.gates.forEach((q, i) => st.gates[i].set(q.open));
          if (line) { tmp.set(0, -55, -4); tmp2.set(p.x, p.y - 1.2, p.z).sub(tmp); const l = tmp2.length() || 1; line.position.copy(tmp).addScaledVector(tmp2, 0.5); line.scale.y = l; line.quaternion.setFromUnitVectors(UPY, tmp2.divideScalar(l)); }
          this.R.focus.set(p.x, p.y, p.z);
        };
        break;
      }
      case 'scan': {
        const S2 = m.S;
        let sp = null, last = V(m.mover.x, 0, m.mover.z), flare = null;
        if (S2.spider) { sp = A.spider(); st.root.add(sp.root); }
        if (m.kind === 'flare') { flare = glow([1, 0.85, 0.7], 2500, 0); st.far.add(flare); }
        if ((o.props || []).includes('biots')) { await loadModels('beasts.bin'); this.farBiots(g, st); }
        if (b.set === 'stairs' && o.beta) this.farBiots(g, st);
        let slab = null, slabT = -1, bergs = null, party = null;
        if (m.kind === 'light') {
          const t = g.task('slab'), w = S2.F.toWorld([t.x, t.y, t.z]);
          slab = new THREE.Mesh(models.floe.parts[0].geos.solid, farMat({ tint: [1.6, 1.7, 1.8] })); slab.matrixAutoUpdate = false; slab.frustumCulled = false;
          const holder = new THREE.Group(); holder.matrixAutoUpdate = false;
          this.I.setFrame(S2.F); holder.matrix.copy(this.I.root.matrix); holder.add(slab); st.far.add(holder);
          st.cues.slab = () => { slabT = 0; }; slab.userData.w = w;
          bergs = new THREE.InstancedMesh(models.floe.parts[0].geos.solid, slab.material, 60); bergs.frustumCulled = false; holder.add(bergs);
          const R = rng(8); bergs.userData.l = Array.from({ length: 60 }, () => [R.range(0.9, 2.1), R.range(20000, 28000), R.range(6, 16), R() * 6, R() * 6]);
          const q = g.task('party'); party = glow([1, 0.75, 0.4], 500, 1.2); party.position.set(q.x, q.y + 60, q.z); st.far.add(party);
          st.dim = 0.35;
        }
        this.upd = dt => {
          const p = m.p; eyeCam(p.x, p.y, p.z, p.yaw, p.pitch, m.fov); this.roll = m.roll;
          if (S2.auto) { // image enhancement sees through the haze
            const k = clamp((S2.fov - m.fov) / (S2.fov - 16), 0, 1);
            E.uHaze.value.w = this.look.dens * (1 - 0.85 * k); E.uHazeP.value.z = 0.000006 * (1 - 0.9 * k);
            IU.uCloud.value.x = (this.look.cloud || 0) * (1 - k); IU.uGlowK.value = 1 - 0.8 * k;
            if (this.look.day < 1) { E.uDay.value = lerp(this.look.day, 1.1, k); this.steady = k; }
          }
          this.R.focus.set(p.x, p.y, p.z);
          if (sp) { const v = dt ? Math.hypot(m.mover.x - last.x, m.mover.z - last.z) / dt : 0; last.set(m.mover.x, 0, m.mover.z); sp.root.position.set(m.mover.x, st.footH(m.mover.x, m.mover.z), m.mover.z); sp.update(dt, Math.max(0.6, Math.min(v, 12))); }
          if (flare) {
            const k = m.flareK * (0.92 + 0.08 * Math.sin(this.t * 23)), z = m.flareZ + m.flare * 60;
            E.uFlare.value.set(0, 0, z, k * 2.2); flare.position.set(0, 0, -z); flare.material.uniforms.uK.value = k * 1.5; flare.visible = k > 0;
          }
          if (m.kind === 'light') {
            // where the line of sight meets the shell
            const f = fwd(p.yaw, p.pitch), o3 = S2.F.toWorld([p.x, p.y, p.z]), e3 = S2.F.toWorld([p.x + f[0], p.y + f[1], p.z + f[2]]), d3 = [e3[0] - o3[0], e3[1] - o3[1], e3[2] - o3[2]];
            const A2 = d3[0] ** 2 + d3[1] ** 2 || 1e-6, B2 = o3[0] * d3[0] + o3[1] * d3[1], C2 = o3[0] ** 2 + o3[1] ** 2 - 8000 ** 2, tt = Math.min(40000, (-B2 + Math.sqrt(Math.max(0, B2 * B2 - A2 * C2))) / A2);
            E.uSpot.value.set(o3[0] + d3[0] * tt, o3[1] + d3[1] * tt, o3[2] + d3[2] * tt, 9); E.uSpotP.value.set(0, 0, 0, m.zoomed ? 2600 : 4500);
            E.uAmb.value.set(0.12, 0.13, 0.16);
            IU.uSea.value.x = 0.3 + g.progress * 0.35; IU.uSea.value.w = 1;
            const q = slab.userData.w; if (slabT >= 0) slabT += dt;
            const u = slabT < 0 ? 0.2 + Math.sin(this.t) * 0.06 : Math.sin(clamp(slabT / 7, 0, 1) * Math.PI);
            slab.matrix.copy(onSurface(angleOf(q[0], q[1]), W.seaR + 40 - u * 150, q[2], 30)).multiply(m4.makeRotationX(u * 1.3)); slab.matrixWorldNeedsUpdate = true;
            if (slabT >= 0 && slabT < 12) IU.uWave.value.set(angleOf(q[0], q[1]) + slabT * 0.03, 1.2 * (1 - slabT / 12), 300, 0);
            bergs.userData.l.forEach(([a, z, s, r, ph], i) => { bergs.setMatrixAt(i, onSurface(a + Math.sin(this.t * 0.2 + ph) * 0.004, W.seaR + 10, z, s, r).multiply(m4.makeRotationX(Math.sin(this.t * 0.7 + ph) * 0.35))); });
            bergs.instanceMatrix.needsUpdate = true;
            party.visible = g.task('slab').done; party.material.uniforms.uK.value = 0.8 + 0.6 * Math.sin(this.t * 5);
            this.R.sun.intensity = this.look.key * st.dim;
          }
        };
        break;
      }
      case 'stairs': {
        const up = m.dir < 0, slide = m.kind === 'slide';
        let dist = 0, turn = m.kind === 'ladder' && m.u < 0.6 ? 0 : 1, terrAt = null, terrN = null;
        // The book has the gradient ease from five in one to two in five.
        const gradAt = r => lerp(1.0, 0.42, smooth((r - 800) / 6500));
        const lean = { v: 0 }, railPose = POSES.rail(lean);
        this.upd = dt => {
          const r = m.r, lad = m.ladder;
          st.ladder.g.visible = lad; st.flight.g.visible = !lad;
          const rig = lad ? st.ladder : st.flight;
          dist += m.v * dt * m.dir; rig.set(dist, gradAt(r));
          const slope = rig.grad;
          if (!lad) {
            // each terrace comes up out of the distance and passes beneath
            const s = m.s, n = up ? Math.floor(s) : Math.ceil(s), perS = m.len / m.span, secs = Math.abs(n - s) * perS;
            const speed = Math.max(m.v, slide ? 12 : 4);
            if (terrN !== n && secs < 5 && n > 1 && n < 7 && Math.abs(n - m.from) > 0.01) { terrN = n; terrAt = dist + m.dir * secs * speed; }
            const ahead = terrAt === null ? null : terrAt - dist;
            rig.terrace(ahead !== null && Math.abs(ahead) < 150 ? ahead : null);
          }
          // far world: tilt so the true dome slope lies along the rig
          const trueA = Math.atan2(domeZ(r + 20) - domeZ(r - 20), 40);
          // On the ladder the mind first takes the face for a floor, then for a cliff.
          const wantTurn = !lad || up || m.u > 0.6 ? 1 : 0;
          turn = dt ? damp(turn, wantTurn, 1.2, dt) : wantTurn;
          const ladTilt = lad ? turn * 1.45 : 0;
          st.ladder.g.rotation.x = -ladTilt;
          // climbing, the view opens a little so that the dome does not wall off the way ahead
          this.tiltedFrame(st.a, r, domeZ(r) + 3, up && !lad ? Math.min(0, Math.atan(slope) - trueA) - 0.1 : Math.atan(slope) + ladTilt - trueA);
          const h = st.hero, face = up ? 0 : Math.PI;
          const place = (f, x, d, y) => { // d: distance down the rig
            if (lad) f.root.position.set(x, -d * Math.sin(ladTilt) + y * Math.cos(ladTilt), -d * Math.cos(ladTilt) - y * Math.sin(ladTilt));
            else f.root.position.set(x, -d * slope + y, -d);
          };
          const pose = (f, x, d, i) => {
            if (lad) {
              // head first along the floor, or upright against the cliff
              const feet = turn > 0.5;
              if (feet) { place(f, x, d + 0.9, 0.35); f.root.rotation.set(0, 0, 0); f.play('idle'); f.over = POSES.climb(dist * 2 + i); }
              else { place(f, x, d - 0.9, 0.45); f.root.rotation.set(1.45, Math.PI, 0, 'YXZ'); f.play('idle'); f.over = POSES.climb(dist * 2 + i); }
            } else if (slide) { lean.v = Math.atan(slope) * 0.8; lean.sp = clamp(m.v / 20, 0.15, 1.2); place(f, 3.1 + x * 0.08, d, 1.05 + 0.14); f.root.rotation.set(0, face, -x * 0.3, 'YXZ'); f.play('idle'); f.over = railPose; }
            else { place(f, x * 1.5, d, 0); f.root.rotation.set(0, face, 0); f.over = null; if (m.grip && !i) f.play('crouch'); else f.move(m.v * 1.1); }
            f.pose(dt);
          };
          pose(h, lad ? m.x * 0.6 : m.x, 0, 0);
          st.mates.forEach(({ p, c }, i) => pose(p, lad ? c.x * 0.5 : slide ? 0 : c.x, (up ? -1 : 1) * (c.off + (slide ? 6 : 2)), i + 1));
          const O2 = orbit(dt);
          let pos, look;
          if (lad) {
            const a = O2.yaw, back = 5.5;
            const flat = V(m.x * 0.5 + Math.sin(a) * back, 3.2 + O2.pitch * 3, Math.cos(a) * back), flatL = V(m.x * 0.5 - Math.sin(a) * 8, 0.3, -Math.cos(a) * 8);
            const cliff = V(3 + Math.sin(a) * 5, (up ? -2.5 : 3.2) + O2.pitch * 3, -5.5), cliffL = V(0, up ? 1.2 : -1.2, -0.6);
            pos = flat.lerp(cliff, turn); look = flatL.lerp(cliffL, turn);
          } else {
            // frame the traveller in the lower third whatever the gradient
            const back = slide ? 3.8 : 5.6, ang = (up ? Math.PI : slide ? -0.5 : 0) + O2.yaw, c = V(slide ? 3.1 + m.x * 0.3 : m.x * 1.3, slide ? 1.5 : 1.1, 0);
            const tiltA = Math.atan(slope) * (up ? -1 : 1), el = clamp(tiltA * Math.cos(O2.yaw) + (up ? 0.45 : slide ? 0.08 : 0.12) + O2.pitch, -0.6, 1.3);
            pos = V(c.x + Math.sin(ang) * Math.cos(el) * back, c.y + Math.sin(el) * back, Math.cos(ang) * Math.cos(el) * back);
            pos.y = Math.max(pos.y, pos.z * slope + 0.8);
            const ahead = V(c.x - Math.sin(ang) * 10, 0, -Math.cos(ang) * 10); ahead.y = ahead.z * slope + c.y + (slide ? 2.2 : 1.5);
            look = c.clone().lerp(ahead, slide ? 0.45 : 0.55);
          }
          let fov = 65 + (slide ? clamp(m.v / 25, 0, 1) * 10 * this.opts.motion : 0);
          const gk = this.glanceK(dt, O2, g);
          if (gk > 0) { // turn from the ladder to behold the dawn
            const h = V(...this.glance.at).applyMatrix4(this.I.root.matrix).normalize(), eye = V(1.6, -3.2, -5.5);
            h.y = Math.max(h.y, 0.6); h.z = Math.min(h.z, -0.3); h.normalize();
            const d0 = look.clone().sub(pos).normalize(), d1 = d0.lerp(h, gk).normalize();
            pos.lerp(eye, gk); look = pos.clone().addScaledVector(d1, 10); fov = lerp(fov, 72, gk);
          }
          setCam(pos, look, fov, 8, dt);
          if (slide) this.roll = -m.x * 0.05 * this.opts.motion;
          this.R.focus.set(0, 0, 0);
          if (this.look.beam) { const w = toXYZ(st.a, r, domeZ(r)); E.uSpot.value.set(w[0], w[1], w[2], 0.3); E.uSpotP.value.set(0, 0, 0, 90); }
          if (slide && m.braking && m.v > 5 && Math.random() < 0.5) this.sparks.emit(3.1, 1.05, 0.3, (Math.random() - 0.5) * 2, 1, 4, 0.4, 0.04, [3, 1.8, 0.6]);
          if (o.light === 'cloud') { this.fog = damp(this.fog, g.fx.has('fog') && r > 4200 && r < 6300 ? 1 : 0, 1.5, dt); this.applyLook(); }
          if (m.gust > 0 && Math.random() < 0.8) this.smoke.emit(8, Math.random() * 4, (Math.random() - 0.5) * 16, -25, 0, 0, 0.8, 0.6, [0.6, 0.6, 0.65], { a: 0.25 });
          this.R.grade.uFx.value.x = slide ? clamp((m.v - 12) / 20, 0, 0.6) * 0.1 * this.opts.motion : 0;
        };
        break;
      }
      case 'fly': {
        let ang = st.F.a, gaze = 0;
        const dirL = V(), camOff = V();
        this.upd = dt => {
          const p = m.pos;
          // keep the frame's up aligned with the bike's up
          const want = angleOf(-m.up[0], -m.up[1]);
          if (Math.hypot(m.up[0], m.up[1]) > 0.1) ang = dt && !this.snap ? dampA(ang, want, 3, dt) : want;
          const F = st.F = frameAt(ang, p); this.I.setFrame(F);
          const L = q => { const l = F.toLocal(q); return V(l[0], l[1], l[2]); };
          dirL.copy(L(V3.add(p, m.dir)));
          const bk = st.bike; bk.root.position.set(0, 0, 0);
          bk.root.lookAt(tmp.copy(dirL).negate()); bk.root.rotateZ(m.bank);
          if (m.kind === 'crash') bk.root.rotateZ(Math.sin(this.t * 1.3) * 0.3);
          bk.update(dt, m.cad, m.bank, m.gust);
          const tgt = m.target;
          for (const gt of this.gates) {
            const show = !gt.t.done && !(gt.via && gt.via.got) && (m.survey || gt.t === g.next) && !this.noMarks;
            gt.o.visible = show; if (!show) continue;
            gt.o.position.copy(L(gt.q)); gt.o.lookAt(0, 0, 0);
            const d = gt.o.position.length(); gt.o.scale.setScalar(clamp(d / 2500, 0.5, 3));
            gt.o.material.opacity = tgt && tgt.t === gt.t ? 0.9 : 0.35;
          }
          // motes
          const P = st.motes.geometry.attributes.position, mv = dirL.clone().multiplyScalar(-m.v * 1.6 * dt);
          for (let i = 0; i < P.count; i++) { let x = P.getX(i) + mv.x, y = P.getY(i) + mv.y, z = P.getZ(i) + mv.z; if (x > 100) x -= 200; if (x < -100) x += 200; if (y > 100) y -= 200; if (y < -100) y += 200; if (z > 200 / 2) z -= 200; if (z < -100) z += 200; P.setXYZ(i, x, y, z); }
          P.needsUpdate = true; st.motes.visible = m.v > 4;
          const yaw = yawTo(dirL.x, dirL.z), pitch = Math.asin(clamp(dirL.y, -1, 1));
          const O2 = orbit(dt);
          let cy = yaw + O2.yaw, cp = clamp(pitch * 0.8 - 0.12 + O2.pitch, -1.4, 1.4), side = 0;
          if (m.kind === 'crash' && this.crown) { // lift the eyes to the crown of fire as the spiral swings past it
            const h = L([0, 0, 45000]).normalize(), off = wrap(yawTo(h.x, h.z) - cy);
            gaze = damp(gaze, (1 - smooth((Math.abs(off) - 0.3) / 0.7)) * (O2.t > 2 ? 1 : 0), 2, dt || 10);
            cy += off * gaze * 0.5; cp = lerp(cp, Math.asin(clamp(h.y, -1, 1)) - 0.16, gaze);
          } else if (gaze) { gaze = damp(gaze, 0, 1.5, dt); const h = L([0, 0, 45000]).normalize(); cp = lerp(cp, Math.asin(clamp(h.y, -1, 1)) - 0.16, gaze); }
          // when the Horns discharge, swing round to watch them past the bike
          const gk = this.glanceK(dt, O2, g);
          if (gk > 0) {
            const G = this.glance, h = L(G.at).normalize(); let off = wrap(yawTo(h.x, h.z) - cy);
            if (G.way === undefined) G.way = off < 0 ? -1 : 1; else if (Math.abs(off) > 2 && off * G.way < 0) off += G.way * TAU;
            cy += off * gk; cp = lerp(cp, Math.asin(clamp(h.y, -1, 1)) - 0.08, gk); side = gk * G.way;
          }
          const f = fwd(cy, cp), rx = Math.cos(cy) * side * 6, rz = -Math.sin(cy) * side * 6;
          camOff.set(-f[0] * 15 + rx, -f[1] * 15 + 2.5 + gk * 1.5, -f[2] * 15 + rz);
          setCam(camOff, V(f[0] * 20 + rx, f[1] * 20 + 1 + gk * 1.5, f[2] * 20 + rz), 62 + clamp((m.v - 28) / 20, 0, 1) * 8 * this.opts.motion, 5, dt);
          this.roll = m.bank * 0.25 * this.opts.motion * (1 - gk);
          this.R.focus.set(0, 0, 0);
          if (g.task('stick')?.done && !g.task('scan')?.done) this.bolts.seg(V(0, 0, 0), L([0, 0, W.horn.tip]), 0.15, [1, 0.8, 0.5], 0.6);
          if (m.field > 0.2) this.warp = m.field * 0.5;
        };
        break;
      }
      case 'sail': {
        this.upd = dt => {
          const p = m.p, C = m.C; st.F = m.F; this.I.setFrame(m.F);
          const u = st.water.material.uniforms; u.uOff.value.set(p.x, p.z);
          if (m.kind === 'wave') {
            let dx = m.wave - p.x;
            if (g.task('ride').done) { this.wavePass = (this.wavePass || 0) + dt * 60; dx = -this.wavePass; } else this.wavePass = 0;
            // it rears up over the baffle and collapses in deep water just short of the raft
            const safe = smooth((m.depth - T.waveHitDepthM) / 8), brk = 1 - safe * (1 - smooth((dx - 10) / 60));
            u.uSwell.value.set(dx, lerp(1.8, 27, brk), lerp(14, 34, brk), brk);
            const bow = ((m.F.z - W.sea0) / (W.sea1 - W.sea0) - 0.5) * 2;
            IU.uWave.value.set(m.F.a - dx * C.k / W.seaR - bow * bow * 0.12, 1, 260, 0.5);
          }
          // ride up and over the swell (same shape as the water shader)
          const sw = u.uSwell.value, T0 = this.time, off = z => Math.sin(z * 0.021 + T0 * 0.3) * 7 + Math.sin(z * 0.067 - T0 * 0.5) * 2.5 + z * z * 4e-5, amp = z => 0.78 + 0.16 * Math.sin(z * 0.034 + 1 + T0 * 0.4) + 0.08 * Math.sin(z * 0.11 - T0 * 0.7);
          const lift = x => { if (!sw.y) return 0; const d = (x - sw.x - off(0)) / sw.z; return sw.y * amp(0) * Math.exp(-((d * (d < 0 ? 2.4 : 0.7)) ** 2)); }, y0 = lift(0), tilt = Math.atan((lift(2) - lift(-2)) / 4);
          if (sw.w > 0.2 && dt && sw.x < 450 && sw.x > -100) for (let i = Math.ceil(dt * 100); i > 0; i--) { // spray off the crest
            const z = (Math.random() - 0.5) * 240, sp = g.next?.id === 'ride' || this.wavePass ? 52 : 5, x = sw.x + off(z);
            const h = sw.y * amp(z);
            this.smoke.emit(x - h * 0.3 * sw.w, h * 0.97 + curveY(W.seaR, x), z, -sp - Math.random() * 5, Math.random() * 3, (Math.random() - 0.5) * 3, 0.7, 3, [0.7, 0.75, 0.73], { a: 0.16 * sw.w, s1: 7, g: 9 });
          }
          const rf = st.raft.root; rf.position.set(0, p.heave + y0, 0); rf.rotation.set(clamp(p.v / 30, 0, 1) * 0.05 + m.hit * Math.sin(this.t * 4) * 0.12, p.yaw, p.roll, 'YXZ');
          if (tilt) rf.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), tilt));
          st.raft.update(dt);
          for (const gt of this.gates) { gt.o.visible = !(gt.via ? gt.via.got : gt.t.done || gt.t !== g.next) && !this.noMarks; gt.o.position.set(gt.x - p.x, 3, gt.z - p.z); gt.o.lookAt(0, 3, 0); }
          if (st.star) {
            const s = st.star.root; s.position.set(m.star.x - p.x, m.star.y + 2.6, m.star.z - p.z); s.rotation.set(1.25, this.t * 0.45, 0, 'XYZ'); st.star.update(dt);
            if (dt && Math.random() < 0.5 && s.position.length() < 200) this.smoke.emit(s.position.x + (Math.random() - 0.5) * 10, 0.3, s.position.z, (Math.random() - 0.5) * 2, 2 + Math.random() * 2, 0, 1.2, 0.5, [0.8, 0.85, 0.8], { a: 0.35, s1: 1.8, g: 5 });
            st.sharks.forEach((k, i) => {
              const a = this.t * 0.8 + i * 1.26, r = 8 + Math.sin(this.t * 1.3 + i) * 1.5; k.root.visible = g.task('star').done;
              k.root.position.set(s.position.x + Math.cos(a) * r, Math.max(-0.6, Math.sin(a * 2 + i) * 1.6), s.position.z + Math.sin(a) * r * 0.8 + 2);
              k.root.rotation.set(Math.cos(a * 2 + i) * 0.4, Math.PI - a, 0, 'YXZ');
              if (k.root.visible && dt && Math.random() < 0.15) this.smoke.emit(k.root.position.x, 0.2, k.root.position.z, 0, 2.5, 0, 1, 0.4, [0.8, 0.85, 0.8], { a: 0.35, s1: 1.4, g: 5 });
            });
          }
          { const f = fwd(p.yaw); u.uWake.value.set(f[0], f[2], damp(u.uWake.value.z, clamp(p.v / 20, 0, 1.2), 2, dt || 10), 0); }
          if (m.lookBack) chase(V(3.5, 1.5, 0), p.yaw + Math.PI + 0.12, 0.02, 7, 1.2, 55, dt, 2.5, 10);
          else chase(V(0, 1 + y0, 0), p.yaw, -0.1 + (sw.w > 0 ? 0.1 * sw.w * (1 - smooth((sw.x - 80) / 250)) : 0), 10, 2.0, 62, dt, 4, 10);
          if (sw.y > 0) this.camPos.y = Math.max(this.camPos.y, lift(this.camPos.x) + 1.5);
          this.R.focus.set(0, 0, 0);
        };
        break;
      }
      case 'ship': {
        const c = st.craft;
        if (m.C) {
          for (const v of m.via) { const gt = gate(40 * m.s, [0.4, 0.8, 1]); gt.position.set(v.x, v.y, v.z); st.root.add(gt); this.gates.push({ via: v, o: gt }); }
          for (const t of g.tasks) if (t.id !== 'pods') { const gt = gate(t.r * 0.6); gt.position.set(t.x, t.y, t.z); st.root.add(gt); this.gates.push({ t, o: gt }); }
        }
        let dust = null;
        if (st.dust) {
          const N = 400, P = new Float32Array(N * 3); for (let i = 0; i < N * 3; i++) P[i] = (Math.random() - 0.5) * st.dust;
          const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(P, 3));
          dust = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x8899aa, size: st.dust / 500, transparent: true, opacity: 0.5, depthWrite: false })); dust.frustumCulled = false; dust.userData.own = true; st.root.add(dust);
        }
        let flip = 0, pushed = 0;
        this.upd = dt => {
          const p = m.p; c.update(dt); c.thrust(m.thr * (m.craft === 'endeavour' && m.C ? 0.6 : 1));
          for (const gt of this.gates) gt.o.visible = !(gt.via ? gt.via.got : gt.t.done || gt.t !== g.next) && !this.noMarks;
          if (m.C) {
            flip = damp(flip, m.flipped ? Math.PI : 0, 2.5, dt);
            c.root.position.set(p.x, p.y, p.z); c.root.rotation.set(p.pitch, p.yaw + flip, p.roll, 'YXZ');
            const d = m.craft === 'endeavour' ? 165 : m.craft === 'sita' ? 16 : 8;
            chase(c.root.position, p.yaw + (m.C.rail ? 0.22 : m.craft === 'endeavour' ? 0.3 : 0), p.pitch - 0.1, d, d * 0.18, 60, dt, m.C.rail ? 0 : 6, d, true);
            if (dust) { const P = dust.geometry.attributes.position, R2 = st.dust / 2; for (let i = 0; i < P.count; i++) { let x = P.getX(i), y = P.getY(i), z = P.getZ(i); x = p.x + ((((x - p.x + R2) % (2 * R2)) + 2 * R2) % (2 * R2) - R2); y = p.y + ((((y - p.y + R2) % (2 * R2)) + 2 * R2) % (2 * R2) - R2); z = p.z + ((((z - p.z + R2) % (2 * R2)) + 2 * R2) % (2 * R2) - R2); P.setXYZ(i, x, y, z); } P.needsUpdate = true; }
          } else if (m.kind === 'dock') {
            c.root.position.set(p.x, p.y, p.z);
            chase(c.root.position, 0, -0.32, 190, 20, 55, dt, 4);
          } else if (m.kind === 'push') {
            pushed += m.thr * dt * 0.8;
            st.missile.root.position.set(m.ox * 0.8, m.oy * 0.8, -pushed); c.root.position.set(0, 0, 12.2 - pushed);
            setCam(V(17, 7, 22 - pushed), V(0, 0, 4 - pushed), 55, 3, dt);
          } else if (m.kind === 'umbra') {
            c.root.position.set(m.ox * 60, m.oy * 60, 0); c.root.rotation.set(0, 0, -m.vx * 0.3);
            st.hull.position.set(-m.ox * 9000, -m.oy * 9000, -58000);
            setCam(V(m.ox * 40, m.oy * 40 + 40, 260), V(0, 0, -200), 55, 4, dt);
            this.R.sun.intensity = 1.2 + Math.hypot(m.ox, m.oy) * 3;
          } else {
            c.root.position.set(0, 0, 0); c.root.rotation.set(0.2 + m.oy * 0.3, 1.25 - m.ox * 0.4, 0, 'YXZ');
            const a = Math.min(1, this.t * 0.04); setCam(V(-30 + a * 50, 40, 175 - a * 20), V(15, 5, 0), 55, 3, dt);
            if (dust) { const P = dust.geometry.attributes.position, f = V(0, 0, 1).applyQuaternion(c.root.quaternion).multiplyScalar(m.thr * 500 * dt); for (let i = 0; i < P.count; i++) { const w = x => ((x + 450) % 900 + 900) % 900 - 450; P.setXYZ(i, w(P.getX(i) + f.x), w(P.getY(i) + f.y), w(P.getZ(i) + f.z)); } P.needsUpdate = true; }
            if (m.thr > 0.5) this.shake(dt * 0.8);
          }
          this.R.focus.copy(c.root.position);
        };
        break;
      }
      case 'fall': {
        const h = st.hero; let loose = -1;
        this.upd = dt => {
          const p = m.p;
          h.root.position.set(p.x, p.y - (m.stage === 'swim' ? m.depth + 1.3 : 0), p.z);
          h.root.rotation.set(0, 0, -m.tilt * 0.8);
          if (m.stage === 'edge') { h.over = null; h.move(p.z > -3 ? 5 : 0); setCam(V(p.x - 2.5, 2.4, p.z - 5), V(p.x, -0.5, p.z + 8), 65, 4, dt); }
          else if (m.stage === 'air') {
            if (m.chute || m.locked) { h.play('idle'); h.over = m.locked ? POSES.spear : POSES.hold; } else { h.play('fall'); h.over = POSES.flail; }
            const O2 = orbit(dt), a = 1.15 + Math.sin(this.t * 0.2) * 0.2 + clamp(O2.yaw, -1, 1);
            setCam(V(p.x + Math.sin(a) * 7, p.y + 3.4 + O2.pitch * 4, Math.max(1.5, p.z - Math.cos(a) * 7)), V(p.x - 1, p.y - 0.2, p.z + 0.5), 68, 12, dt);
            this.camPos.y = Math.max(this.camPos.y, -498.5);
            if (dt) for (let i = 0; i < 2; i++) this.sparks.emit(p.x + (Math.random() - 0.5) * 16, p.y - 18, p.z + Math.random() * 12 - 4, 0, 0, 0, 1, 0.07, [0.5, 0.5, 0.5]);
            // streaks of rushing air
            const rush = clamp((-p.vy - 8) / 18, 0, 1);
            if (rush > 0) for (let i = 0; i < 14; i++) {
              const ph = i * 2.399, y = ((i * 7.3 + p.y * 0.9) % 24 + 24) % 24 - 12, x = p.x + Math.cos(ph) * (3 + (i % 5) * 1.6), z = Math.max(1, p.z + Math.sin(ph) * (3 + (i % 4) * 1.8));
              this.bolts.seg(tmp.set(x, p.y + y, z), tmp2.set(x, p.y + y + 1.5 + rush * 2, z), 0.04, [0.8, 0.9, 1], 0.3 * rush * (1 - Math.abs(y) / 12) * this.opts.motion);
            }
            this.R.grade.uFx.value.x = clamp(-p.vy / 30, 0, 1) * 0.06 * this.opts.motion;
          } else {
            h.over = null; h.play('float'); this.R.grade.uFx.value.x = 0;
            setCam(V(p.x - 2, Math.min(-500.6, h.root.position.y + 0.2), p.z - 4), V(p.x, h.root.position.y + 2.5, p.z), 70, 0, dt);
            if (m.depth <= 0.3) setCam(V(p.x + 5, -497.8, p.z - 4), V(p.x - 8, -499, p.z + 8), 65, 0, dt);
            if (dt && Math.random() < 0.7) this.sparks.emit(p.x + Math.random() - 0.5, h.root.position.y + 1.5, p.z, (Math.random() - 0.5), 3, 0, 1.2, 0.06, [0.6, 0.9, 0.7]);
          }
          this.under = m.stage === 'swim' && m.depth > 0.3 ? 1 : 0;
          const sh = st.shirt;
          if (m.chute) { sh.visible = true; sh.position.set(p.x + Math.sin(m.tilt * 0.8) * 1.95, p.y + Math.cos(m.tilt * 0.8) * 1.95, p.z + 0.03); sh.rotation.set(0, 0, -m.tilt * 0.8); }
          else if (m.locked && loose < 0) loose = 0;
          if (loose >= 0) { loose += dt; sh.position.y += dt * 4; sh.position.x += dt * 2; sh.rotation.x += dt * 3; sh.visible = loose < 4; }
          h.pose(dt); st.raft.update(dt); this.R.focus.copy(h.root.position);
        };
        break;
      }
      default: { // talk and rig
        if (g.mode === 'rig') await this.rigSet(g, st);
        let subj = null, hold = 0;
        const base = st.eye.clone(), look0 = st.look.clone();
        this.upd = dt => {
          hold -= dt;
          if (g.mode === 'talk') {
            const f = (st.seated || this.figs).find(f => f.id === this.speaker) || null;
            if (f !== subj && hold <= 0) { subj = f; hold = 2.5; }
          }
          let pos = base.clone(), look = look0.clone(), fov = st.fov;
          if (subj) {
            const head = V(subj.c.x, subj.c.y + (st.float ? 0.6 : 1.55), subj.c.z), d = base.clone().sub(head);
            if (st.room === 'council') { // across the table, clear of the hologram at its centre
              const a = Math.atan2(head.x, head.z) + 0.75; pos = V(Math.sin(a) * 2.5, 1.75, Math.cos(a) * 2.5); look = head.clone().setY(1.45); fov = 30;
            } else if (st.seated) { const s = head.x < 0 ? -1 : 1; pos = head.z < -0.5 ? V(head.x + s * 1.3, head.y + 0.2, head.z - 2.2) : V(s * 3.0, head.y + 0.3, head.z - 0.9); look = head.clone().setY(head.y - 0.12); fov = 40; }
            else { const l = Math.min(d.length(), st.room ? 2.1 : 2.6); pos = head.clone().addScaledVector(d.normalize(), l); pos.y = head.y + 0.05; look = head.clone().setY(head.y - 0.15); fov = 42; }
          } else if (st.orbit) { const a = this.t * st.orbit; pos.set(Math.sin(a) * base.z, base.y, Math.cos(a) * base.z); }
          const O2 = orbit(dt), gk = st.F ? this.glanceK(dt, O2, g) : 0;
          if (gk > 0) {
            const h = V(...st.F.toLocal(this.glance.at)).normalize(), eye = V(h.x, 0, h.z).normalize().multiplyScalar(-10).setY(3);
            h.y -= this.glance.drop || 0;
            pos.lerp(eye, gk); look.lerp(eye.clone().addScaledVector(h, 40), gk); fov = lerp(fov, 65, gk);
          }
          if (O2.yaw || O2.pitch) { const d = look.clone().sub(pos).applyAxisAngle(V(0, 1, 0), O2.yaw); d.y += O2.pitch * d.length(); look = pos.clone().add(d); }
          const dr = this.opts.motion * 0.04; pos.x += Math.sin(this.t * 0.3) * dr; pos.y += Math.sin(this.t * 0.23) * dr;
          setCam(pos, look, fov, 2.2, dt);
          this.R.focus.copy(st.focus || look);
          this.talkOn = subj && gk < 0.3 ? pos.distanceTo(look) : 0;
          st.raft?.update(dt); if (st.raft) { st.raft.root.position.y = Math.sin(this.t) * 0.05; st.raft.root.rotation.z = Math.sin(this.t * 0.8) * 0.015; }
          st.bike?.update(dt, 2, 0, 0);
          st.rigCam?.(dt);
        };
      }
    }
    void cam;
  }

  // A brief look at something happening far off in Rama. It lasts while play is held, and yields to the player's own look.
  glanceAt(at, dur, o = {}) { this.glance = { at, t: 0, dur, ...o }; }
  glanceK(dt, O2, g) {
    const G = this.glance; if (!G) return 0;
    const held = g.blocked || (G.stay && g.phase === 'end');
    if (O2.t < 0.1) { G.gone = true; G.t = Math.max(G.t, G.dur - 1); }
    G.t += dt; if (held && !G.gone) G.t = Math.min(G.t, G.dur - 1.2);
    if (G.t >= G.dur) { this.glance = null; return 0; }
    return smooth(G.t / 1) * smooth((G.dur - G.t) / 1);
  }

  // Place the far world so that the dome's slope under the stair matches the rig.
  tiltedFrame(a, r, z, tilt) {
    const F = frame(a, r, z); this.I.setFrame(F);
    this.I.root.matrix.premultiply(m4.makeRotationX(tilt));
    this.I.root.matrixWorldNeedsUpdate = true; this.I.root.updateMatrixWorld(true);
    E.uToRama.value.copy(this.I.root.matrix).invert();
  }

  // Biots seen through the telescope, drawn larger than life so that they read from kilometres away.
  farBiots(g, st) {
    const holder = new THREE.Group(); holder.matrixAutoUpdate = false; this.I.setFrame(st.F); holder.matrix.copy(this.I.root.matrix); st.far.add(holder);
    const mat = farMat({ tint: [2.6, 2.1, 1.6] }); st.mats = [mat];
    const shade = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false, side: THREE.DoubleSide }); st.mats.push(shade);
    const disc = new THREE.CircleGeometry(1, 16).rotateX(-Math.PI / 2);
    const crowd = (geo, m, n) => { const im = new THREE.InstancedMesh(geo, m, n); im.frustumCulled = false; holder.add(im); return im; };
    const add = (name, [a, r, z], s, n, spread, move) => {
      const geo = flatten(name), im = crowd(geo, mat, n), sh = crowd(disc, shade, n), rad = geo.boundingSphere.radius * s * 0.7;
      const R = rng(n * 7 + Math.round(z)), off = Array.from({ length: n }, () => [R.range(-1, 1) * spread, R.range(-1, 1) * spread, R() * 6]);
      st.tick.push((dt, t) => {
        off.forEach((q, i) => { const [da, dz, ry, up = 0] = move(t, q, i); im.setMatrixAt(i, onSurface(a + da / r, r - up, z + dz, s, ry)); sh.setMatrixAt(i, onSurface(a + da / r, r - 8, z + dz, rad)); });
        im.instanceMatrix.needsUpdate = sh.instanceMatrix.needsUpdate = true;
      });
    };
    const at = id => { const t = g.task(id); if (!t) return null; const w = st.F.toWorld([t.x, t.y, t.z]); return [angleOf(w[0], w[1]), floorR(w[2]), w[2]]; };
    // one animal pacing across the line of sight, seen in profile
    const pace = (k, L = 160) => (t, q, i) => { const a = t * k + i * 2.4; return [Math.sin(a) * L + i * 1100, i * 900 + Math.sin(a * 2) * 20, -Math.PI / 2 - 0.5 + Math.sin(a) * 0.3]; };
    const K = {
      cleaners: ['cleaner', 16, 3, 900, (t, q, i) => [0, (i - 1) * 800 + Math.sin(t * 0.2 + i) * 150, 0]],
      scavengers: ['crab', 90, 6, 250, (t, q, i) => [(i % 2 ? 180 : -180) + Math.sin(i) * 60, ((t * 80 + i * 230) % 1380) - 690, Math.PI]],
      dozer: ['dozer', 70, 2, 0, pace(0.25)], crane: ['crane', 34, 2, 0, pace(0.18, 120)],
      south: ['crane', 30, 6, 900, (t, q) => [q[0], 900 - ((t * 120 + q[2] * 300) % 1800), 0]],
      plain: ['dozer', 30, 1, 0, (t) => [Math.cos(t * 0.8) * 150, Math.sin(t * 0.8) * 150, Math.PI - t * 0.8]],
    };
    for (const id in K) { const p = at(id); if (p) add(K[id][0], p, ...K[id].slice(1)); }
    const pl = at('plain'); if (pl) add('crab', pl, 90, 2, 0, (t, q, i) => [Math.cos(t * 0.8 - 0.9 - i * 0.5) * (150 + i * 120), Math.sin(t * 0.8 - 0.9 - i * 0.5) * (150 + i * 120), Math.PI - t * 0.8]);
    const so = at('south'); if (so) add('dozer', so, 45, 6, 900, (t, q) => [q[0], 900 - ((t * 100 + q[2] * 300) % 1800), 0]);
    if (g.task('centipede')) {
      const cm = farMat({ tint: [4.2, 3.0, 2.0] }); st.mats.push(cm);
      const N = 22, im = crowd(flatten('segment'), cm, N), up = V(), fw = V(), sd = V(), pos = V(), nx = V();
      st.tick.push((dt, t) => {
        for (let i = 0; i < N; i++) {
          const k = i / (N - 1);
          pos.fromArray(centipedeAt(k, t)); fw.subVectors(nx.fromArray(centipedeAt(k + 0.02, t)), pos).normalize();
          up.set(pos.x, pos.y, 0).normalize(); sd.crossVectors(up, fw).normalize(); up.crossVectors(fw, sd);
          im.setMatrixAt(i, m4.makeBasis(sd, up, fw).scale(tmp.setScalar(58 * (0.45 + 0.55 * Math.sin(Math.min(1, 0.12 + k * 1.1) * Math.PI * 0.8)))).setPosition(pos));
        }
        im.instanceMatrix.needsUpdate = true;
      });
    }
  }

  async rigSet(g, st) {
    const m = g.m, o = g.o;
    if (m.kind === 'crank') st.rigCam = () => { st.wheel.ang = m.ang; };
    if (o.look === 'build') {
      const bk = await A.skybike('jimmy', { pilot: false }); bk.root.position.set(0, -55, -22); bk.root.rotation.y = 0.5; st.root.add(bk.root);
      st.eye.set(8, -51, -8); st.look.set(0, -56, -22);
      st.rigCam = dt => { const d = i => g.tasks[i].done; bk.parts.wl.visible = bk.parts.wr.visible = d(0); bk.parts.wl.scale.x = bk.parts.wr.scale.x = d(1) ? 1 : 0.3; bk.parts.tl.visible = d(2); bk.parts.pr.visible = d(2); bk.update(dt, d(3) ? 4 : 0); bk.root.rotation.y += dt * 0.1; };
    }
    if (m.kind === 'throw') {
      st.eye.set(0, -150, -60); st.look.set(0, -3000, -1500); st.fov = 70; st.noTorch = true;
      const can = glow([1, 0.7, 0.3], 30, 1.5); st.far.add(can); can.visible = false;
      const camp = glow([0.4, 1, 0.6], 500, 1); camp.position.fromArray(st.F.toLocal(toXYZ(0, W.R, W.footZ + 60))); st.far.add(camp);
      st.rigCam = () => {
        const aim = m.val / -0.55 * 0.5; // radians off the camp
        const path = u => { const r = lerp(200, W.R, u), a = aim * (1 - u) * (1 - u) + (aim - 0.5) * u * 0.3; return V(...st.F.toLocal(toXYZ(a, r, domeZ(r) + 30))); };
        if (!g.task('aim').done || m.flight < 0) { let prev = path(0); for (let i = 1; i <= 20; i++) { const q = path(i / 20); this.farBolts.seg(prev, q, 12 + i * 3, [1, 0.8, 0.4], 0.5); prev = q; } }
        if (m.flight >= 0) { const u = clamp(m.flight / 3, 0, 1); can.visible = true; can.position.copy(path(u)); can.scale.setScalar(20 + u * 300); }
      };
    }
    if (o.look === 'cut') {
      st.eye.set(2.2, 3.4, -1.5); st.look.set(0.5, 2.1, -11); st.fov = 40; st.focus = V(0, 1, -8);
      const pts = g.tasks[0].path.map(([x, y]) => st.wallAt(x * 1.4, (y + 0.8) * 1.44, 0.14));
      // the kerf, darkening behind the glowing cut
      const K = [], KI = [];
      pts.forEach((q, i) => { const d = (pts[Math.min(i + 1, pts.length - 1)].clone().sub(pts[Math.max(i - 1, 0)])).normalize(), s = V(-d.y, d.x, 0).normalize().multiplyScalar(0.05); K.push(q.x - s.x, q.y - s.y, q.z - 0.02, q.x + s.x, q.y + s.y, q.z - 0.02); if (i) KI.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); });
      const kg = new THREE.BufferGeometry(); kg.setAttribute('position', new THREE.Float32BufferAttribute(K, 3)); kg.setIndex(KI); kg.computeVertexNormals();
      const kerf = mesh(kg, stdMat({ color: 0x1a100c, roughness: 0.85, metalness: 0.4, emissive: 0x401004, side: THREE.DoubleSide }), 0, 0, 0, st.root); kerf.castShadow = false;
      const spot = glow([1, 0.5, 0.2], 1.6, 1.5); st.root.add(spot);
      st.rigCam = () => {
        const t = g.tasks[0], n = Math.floor(t.k * (pts.length - 1));
        kg.setDrawRange(0, g.tasks[1].done ? 0 : n * 6);
        spot.visible = !t.done && m.on; spot.position.copy(pts[n]);
        if (g.tasks[1].done) return;
        for (let i = 0; i < n; i++) this.bolts.seg(pts[i], pts[i + 1], 0.06, [1, 0.3, 0.05], t.done ? 0.8 : 0.5 + 2 * Math.exp((i - n) / 8));
        if (!t.done && m.on) { this.bolts.seg(V(0, 1.2, -2.05), pts[n], 0.06, [1, 0.05, 0.03], 3); if (Math.random() < 0.7) this.sparks.burst(pts[n], 3, { speed: 2, life: 0.6, size: 0.03, col: [4, 2, 0.6], g: 5 }); }
      };
    }
    if (o.look === 'crawl') { st.eye.set(20, 1.0, -6.5); st.look.set(20, 1.3, -11); st.fov = 60; }
    if (o.look === 'breath' && st.L) { st.eye.set(-3, 1.2, 6); st.look.set(0, 30, -100); }
    if (o.look === 'breath' && g.beat.set === 'stairs') st.rigCam = () => { this.warp = (1 - g.progress) * 0.6; };
    if (o.look === 'voice') st.rigCam = () => { this.warp = 0.5 * (1 - g.progress * 0.6); };
    if (st.L?.id === 'camp' && o.look !== 'breath') { st.eye.set(3, 1.7, -4); st.look.set(0, 1.4, -10); }
  }

  // ------------------------------------------------------------ events
  cue(fx) {
    const st = this.st; if (!st) return;
    st.cues[fx]?.(this);
    switch (fx) {
      case 'touchdown': this.shake(0.25); this.smoke.burst(V(this.st.craft.root.position.x, 1, this.st.craft.root.position.z), 40, { speed: 15, life: 3, size: 3, s1: 10, col: [0.5, 0.5, 0.5], a: 0.3, drag: 1 }); break;
      case 'dejavu': this.dejavu = 4; break;
      case 'crack': this.shake(0.8); this.flash(0.1); break;
      case 'dawn': this.dawn = 0.001; this.look = { ...LOOKS.dawn }; this.flash(0.5, [0.7, 0.85, 1]); this.applyGrade(); E.uSpot.value.w = E.uPool.value.w = 0; st.lamps = []; IU.uSea.value.set(...SEAS.blue); this.glanceAt(toXYZ(st.a || 0, 7000, 14000), 6, { stay: true }); break;
      case 'mist': this.mistOn = true; break;
      case 'falls': this.I.falls.visible = true; break;
      case 'brush': this.storm = 1; this.glanceAt([0, 0, 45500], 3.5); this.flash(0.3, [0.6, 0.7, 1]); break;
      case 'gust': this.shake(0.6); break;
      case 'bolt': this.boltT = 3; this.glanceAt([0, 0, 45000], 4, { stay: true }); this.crown = 1; this.flash(1, [0.7, 0.8, 1]); this.shake(1); break;
      case 'crown': this.crown = 1; this.storm = 1; break;
      case 'crown2': this.crown = 2; this.crownT = 0; this.storm = 1; this.glanceAt([0, 0, 45000], 7, { drop: 0.12 }); break;
      case 'calm': this.crown = 0; this.storm = 0; break;
      case 'wave0': this.crown = 0; this.storm = 0; this.waveA = st.F.a + 2.1; this.glanceAt(toXYZ(this.waveA - 0.35, W.seaR, (W.sea0 + W.sea1) / 2), 6, { stay: true, drop: 0.1 }); this.shake(0.4); break;
      case 'crash': this.shake(1); this.flash(0.6); this.smoke.burst(V(0, -2, 0), 40, { speed: 12, life: 2.5, size: 2, s1: 7, col: [0.5, 0.45, 0.4], a: 0.5, drag: 1.5 }); break;
      case 'splash': this.flash(0.5, [0.6, 0.9, 0.8]); this.shake(0.6); break;
      case 'ride': this.shake(0.8); this.smoke.burst(V(0, 1, 0), 60, { speed: 10, life: 1.5, size: 0.6, s1: 2.5, col: [0.9, 0.95, 0.9], a: 0.5, g: 6 }); break;
      case 'quake': case 'drive': this.shake(0.6); break;
      case 'beads': this.beads = 1; break;
      case 'quiet': this.beads = 0; break;
      case 'fade': this.black = 3; break;
      case 'tap': this.shake(0.1); break;
      case 'alert': this.flash(0.1, [1, 0.3, 0.2]); break;
    }
  }
  handle(g, e) {
    switch (e.type) {
      case 'fx': if (!e.shown) this.cue(e.fx); break;
      case 'stumble': this.shake(0.6); this.hurt = 0.6; break;
      case 'gust': this.shake(0.4); break;
      case 'land': if (e.k > 0.5) this.shake(e.k * 0.3); break;
      case 'fail': this.shake(0.8); this.hurt = 1; break;
      case 'gate': this.flash(0.05, [0.5, 0.8, 1]); break;
      case 'aid': this.flash(0.15, [1, 0.7, 0.4]); break;
      case 'wrong': case 'deny': this.hurt = 0.25; break;
    }
  }

  // ------------------------------------------------------------ frame
  effects(g, dt) {
    const st = this.st, t = this.t;
    if (!st.F) return;
    const toL = p => V(...p).applyMatrix4(this.I.root.matrix);
    if (this.dawn) {
      const was = this.dawn; this.dawn = Math.min(1, this.dawn + dt * 0.7);
      // the suns catch first; then the light floods the world
      E.uBeads.value.z = this.dawn < 1 ? 1 - smooth(this.dawn / 0.6) : 0;
      this.applyLook(smooth((this.dawn - 0.1) / 0.8));
      E.uDay.value = this.look.day * Math.max(0.02, smooth(this.dawn / 0.5));
      if (was < 1 && this.dawn >= 1) this.capture();
    }
    if (this.mistOn) { this.mist = Math.min(1, this.mist + dt * 0.2); IU.uCloud.value.x = this.mist * 0.7; this.I.clouds.forEach(c => { c.visible = true; }); this.applyLook(); }
    E.uBeads.value.x = damp(E.uBeads.value.x, this.beads * (1 - 0.7 * (this.steady || 0)), 2, dt);
    if (g.o.light === 'night2') this.applyLook(0.8 + 0.2 * noise1(t * 6, 3) + (1 - g.progress) * 1.5);
    // searchlight from the hub
    if (g.m.kind !== 'light' && g.mode !== 'stairs') {
      if (this.spotOn) { E.uSpot.value.set(...this.spotOn.p, 3); E.uSpotP.value.set(0, 0, 0, this.spotOn.r); if (this.glint > 0) { this.glint -= dt; if (Math.sin(t * 9) > 0.6) this.farBolts.seg(toL([0, -7900, 24000]), toL([0, -7700, 24000]), 60, [1, 1, 1], 2); } }
      else if (this.look.beam || this.beamOn) { const w = tmp.copy(this.camPos).applyMatrix4(E.uToRama.value); E.uSpot.value.set(w.x, w.y, w.z, 2.2); E.uSpotP.value.set(0, 0, 0, 160); }
    }
    // an oasis of light around the party
    if (this.look.beam && g.m.kind !== 'light' && !st.lamps.length) {
      const f = this.R.focus, r = st.pool || 55;
      if (this.snap || !dt || !E.uPool.value.w) E.uPool.value.set(f.x, f.y, f.z - (g.mode === 'walk' ? 10 : 0), r);
      else { const P = E.uPool.value; P.x = damp(P.x, f.x, 1.5, dt); P.y = damp(P.y, f.y, 1.5, dt); P.z = damp(P.z, f.z - (g.mode === 'walk' ? 10 : 0), 1.5, dt); }
    }
    if (this.waveA !== null) { this.waveA = Math.max(st.F.a + 0.6, this.waveA - dt * 0.06); IU.uWave.value.set(this.waveA, -2.4, 600, 0.6); }
    // lightning on the Horns
    this.boltT = Math.max(0, this.boltT - dt);
    if (g.m.kind === 'crash' && g.fx.has('calm') && this.calmK < 1) { // the tension drains from the sky
      this.calmK = Math.min(1, this.calmK + dt * 0.4); const A0 = STORM, B0 = LOOKS.day, k = smooth(this.calmK), mix3 = (a, b) => a.map((x, i) => lerp(x, b[i], k));
      Object.assign(this.look, { day: lerp(A0.day, B0.day, k), key: lerp(A0.key, B0.key, k), col: mix3(A0.col, B0.col), haze: mix3(A0.haze, B0.haze) }); this.applyLook();
    }
    let fl = 0;
    if (this.storm || this.crown) {
      const tips = this.I.hornTips, R = rng(Math.floor(t * 12) + 1), col = [0.55, 0.65, 1];
      if (this.storm) for (let i = 1; i < 7; i++) { // brush discharges fanning from each Little Horn
        const a = tips[i], A1 = toL(a.toArray()), out = V(a.x, a.y, 0).normalize();
        for (let j = 0; j < 4; j++) if (R() < 0.7) {
          const b = a.clone().add(V((R() - 0.5) * 1600, (R() - 0.5) * 1600, -500 - R() * 900)).addScaledVector(out, 200);
          this.farBolts.bolt(A1, toL(b.toArray()), 90, col, 1.6, { R, depth: 4, jag: 0.2, branch: 0.6 });
        }
      }
      if (this.crown || this.boltT > 0) {
        this.crownT = (this.crownT || 0) + dt;
        const blur = this.crown === 2 ? smooth(this.crownT / 7) : 0; // seen from the Sea it spins up into a cone
        this.spin = (this.spin || 0) + dt * (1.8 + blur * 14);
        for (let i = 0; i < 6; i++) {
          // each arc strikes and restrikes on its own beat
          const Q = rng(Math.floor(t * 9 + i * 0.37) * 7 + i + 1), flick = 0.35 + 0.9 * Q() * (0.4 + 0.6 * this.opts.flash);
          const k = this.boltT > 0 ? 2.2 * flick : lerp(0.4 + 1.6 * Math.max(0, Math.cos(this.spin - i * TAU / 6)), 1.2 + R() * 0.6, blur) * (0.6 + 0.5 * flick);
          const a = tips[0], b = tips[i + 1], bow = V(b.x * 0.5, b.y * 0.5, -1500);
          const A1 = toL(a.toArray()), B1 = toL(b.toArray()), M1 = toL(a.clone().lerp(b, 0.5).add(bow).toArray()).sub(A1.clone().lerp(B1, 0.5));
          this.farBolts.bolt(A1, B1, 170, [0.7, 0.6, 1], k, { R: Q, depth: 5, bow: M1, jag: 0.16, branch: 0.5 });
        }
        fl = (1 + this.boltT) * (0.6 + 0.8 * R());
      }
      fl += 0.4 + R() * 0.5;
    }
    E.uFlashL.value.set(0, 0, 44000, fl * (0.3 + 0.7 * this.opts.flash));
  }

  updatePeers(g, dt) {
    const seen = new Set();
    const kind = { walk: 'p', eva: 'p', fly: 'b', sail: 'r', stairs: 'p', ship: this.st.craft?.name }[g.mode];
    if (kind) for (const pr of this.peers) {
      seen.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (!f) {
        f = {}; this.peerFigs.set(pr.id, f); const st = this.st;
        const ids = ['norton', 'mercer', 'ernst', 'calvert', 'rodrigo', 'barnes', 'myron'], id = ids[pr.id % ids.length];
        const make = kind === 'p' ? person(id, g.mode === 'eva' ? 'eva' : this.st.L?.outfit || 'field').then(p => ({ p, root: p.root })) : kind === 'b' ? A.skybike(id) : kind === 'r' ? A.raft([id]) : kind === 'scooter' ? A.scooter(id) : Promise.resolve(A.craft(kind));
        make.then(o => { if (this.st !== st || this.peerFigs.get(pr.id) !== f) return; Object.assign(f, o); if (g.mode === 'walk') contact(o.root, 1.3, 1.1); this.R.near.add(o.root); const tag = f.tag = glow([0.4, 0.9, 1], kind === 'p' ? 0.5 : 3, 1); tag.position.y = kind === 'p' ? 2.2 : 2; o.root.add(tag); });
      }
      if (!f.root) continue;
      let pos = V(pr.x, pr.y, pr.z);
      if (kind === 'b') { pos = V(...this.st.F.toLocal([pr.x, pr.y, pr.z])); f.tag.scale.setScalar(clamp(pos.length() * 0.06, 4, 400)); const d = V(...this.st.F.toLocal([pr.x - Math.sin(pr.yaw), pr.y, pr.z - Math.cos(pr.yaw)])).sub(pos); f.root.position.copy(pos); f.root.lookAt(pos.clone().sub(d)); f.update(dt, 7); continue; }
      if (kind === 'r') { pos.set(pr.x - g.m.p.x, 0, pr.z - g.m.p.z); f.root.position.copy(pos); f.root.rotation.y = pr.yaw; f.update(dt); continue; }
      if (g.mode === 'stairs') { const z = clamp((pr.g - g.progress) * 600, -60, 100) * (g.m.dir > 0 ? -1 : 1), tl = this.st.ladder.g.rotation.x; if (g.m.ladder) pos.set(0.8, -z * Math.sin(tl), z * Math.cos(tl)); else pos.set(-1.8, z * this.st.flight.grad, z); f.root.position.copy(pos); f.root.rotation.y = g.m.dir > 0 ? Math.PI : 0; f.p.move(pr.a === 1 ? 3 : 0); f.p.pose(dt); continue; }
      if (kind === 'p') { f.root.position.set(pos.x, pos.y - (g.mode === 'eva' ? 1 : 0), pos.z); f.root.rotation.y = pr.yaw + Math.PI; if (g.mode === 'eva') f.p.play('float'); else f.p.move(pr.speed); f.p.pose(dt); f.root.visible = pos.distanceTo(this.camPos) > 1 || g.mode === 'eva'; continue; }
      f.root.position.copy(pos); f.root.rotation.y = pr.yaw; f.update(dt); f.thrust?.(pr.a === 1 ? 0.6 : 0);
    }
    for (const [id, f] of this.peerFigs) if (!seen.has(id)) { if (f.root) dispose(f.root); this.peerFigs.delete(id); }
  }

  update(g, dt) {
    const st = this.st; if (!st) return;
    this.t += dt; this.time += dt; E.uTime.value = this.time;
    this.bolts.begin(this.camPos); this.farBolts.begin(this.camPos);
    this.warp = damp(this.warp, 0, 2, dt);
    for (const f of st.tick) f(dt, this.t, this);
    this.upd?.(dt);
    this.updateFigs(g, dt);
    this.effects(g, dt);
    this.updatePeers(g, dt);
    this.bolts.end(); this.farBolts.end();
    this.sparks.update(dt); this.smoke.update(dt);
    // nearest lamps
    const lamps = st.lamps.map(l => ({ l, d: l.follow ? 0 : l.p.distanceTo(this.camPos) })).sort((a, b) => a.d - b.d);
    const night = !this.look || this.look.day < 0.7 || g.o.night;
    this.R.points.forEach((p, i) => {
      const e = lamps[i]; if (!e || !night) { p.intensity = 0; return; }
      p.position.copy(e.l.p); if (e.l.follow) p.position.set(this.camPos.x + e.l.p.x, this.camPos.y + e.l.p.y, this.camPos.z + e.l.p.z);
      p.color.setRGB(...e.l.c); p.intensity = e.l.i; p.distance = e.l.d;
    });
  }

  render(g, dt) {
    if (!this.st) return;
    this.update(g, dt);
    const R = this.R, cam = R.cam, G = R.grade;
    let pos = this.camPos, look = this.camLook, fov = this.fov, roll = this.roll;
    let shotDof = null;
    if (this.cine) { const c = this.cine(this, g, dt); if (c) { pos = c.pos; look = c.look; fov = c.fov || fov; roll = c.roll || 0; shotDof = c; } }
    cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(look);
    // keep a usable horizontal view on tall screens
    const asp = this.w / this.h; if (asp < 1) fov = Math.min(100, fov * (1 + (1 - asp) * 0.6));
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); }
    // swing the subject clear of docked panels
    const sh = this.cine || !this.shift ? [0, 0] : this.shift, S2 = this.shifted ||= [0, 0];
    for (let i = 0; i < 2; i++) S2[i] = this.snap ? sh[i] : damp(S2[i], sh[i], 4, dt);
    if (Math.abs(S2[0]) + Math.abs(S2[1]) > 1e-3) { const t = Math.tan(fov * Math.PI / 360); cam.rotateY(Math.atan(S2[0] * t * asp)); cam.rotateX(-Math.atan(S2[1] * t)); }
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * dt);
    const s = this.trauma * this.trauma * this.opts.shake, n = this.time * 25;
    cam.rotateZ(roll + noise1(n, 1) * T.shakeRad * 2 * s); cam.rotateX(noise1(n, 2) * T.shakeRad * s); cam.rotateY(noise1(n, 3) * T.shakeRad * s);
    cam.updateMatrixWorld();
    if (R.torch.intensity > 0) {
      const d = cam.getWorldDirection(tmp);
      R.torch.position.copy(cam.position).add(tmp2.set(0.2, -0.2, 0).applyQuaternion(cam.quaternion));
      R.torch.target.position.copy(cam.position).addScaledVector(d, 20); R.torch.target.updateMatrixWorld();
    }
    this.fl = Math.max(0, this.fl - dt * 1.5); this.hurt = Math.max(0, (this.hurt || 0) - dt * 1.5);
    this.black = Math.max(0, this.black - dt); this.dejavu = Math.max(0, (this.dejavu || 0) - dt);
    G.uTime.value = this.time; G.uFx.value.z = this.fl * this.opts.flash; G.uFlashCol.value.setRGB(...this.flc);
    G.uFx.value.y = Math.max(this.hurt, g.m.heat || 0) * 0.8; G.uFx.value.w = Math.max(this.fade, this.black > 0 ? Math.min(1, Math.min(3 - this.black, this.black) * 1.5) : 0);
    G.uFx2.value.y = (this.warp + (this.dejavu ? 0.5 : 0)) * 0.08 * this.opts.motion;
    G.uFx2.value.x = 0.00025 + (this.warp + (this.dejavu ? 1 : 0)) * 0.004 * this.opts.motion;
    if (this.under) E.uHaze.value.set(0.06, 0.2, 0.1, 0.07); else if (this.wasUnder && this.look) this.applyLook();
    this.wasUnder = this.under;
    if (this.under) G.uGain.value.set(0.45, 0.85, 0.6); else if (this.dejavu) G.uGain.value.set(1.1, 0.95, 0.8); else G.uGain.value.set(1, 1, 1);
    G.uScope.value = damp(G.uScope.value, g.mode === 'scan' && g.m.zoomed ? 1 : 0, 8, dt);
    if (this.st.space && !this.st.sky.off && this.st.sky.r < 0.05) {
      const p = tmp.copy(this.st.sky.sun).multiplyScalar(1000).add(cam.position).project(cam);
      const vis = p.z < 1 && Math.abs(p.x) < 1.1 && Math.abs(p.y) < 1.1;
      G.uSun.value.set(p.x * 0.5 + 0.5, p.y * 0.5 + 0.5, vis ? 0.6 : 0, 1);
    } else G.uSun.value.z = 0;
    this.aimLens(g, dt, shotDof, pos, look);
    this.snap = false;
    R.render();
  }

  // Feeds the post chain: key light, lamps, and where the lens is focused.
  aimLens(g, dt, cine, pos, look) {
    const R = this.R, Ln = R.lens, st = this.st, K = R.sun.intensity / Math.PI;
    Ln.key.copy(E.uSunDir.value); Ln.keyCol.set(R.sun.color.r * K, R.sun.color.g * K, R.sun.color.b * K);
    Ln.lamps.length = 0;
    if (!st.sky?.off && Ln.lampK > 0) for (const p of R.points) if (p.visible && p.intensity > 0 && !(st.lamps.length === 1 && st.lamps[0].follow && st.room !== 'lock')) Ln.lamps.push(p);
    Ln.torch = R.torch.intensity > 0 ? R.torch.intensity * 0.00008 : 0;
    if (Ln.torch) { Ln.torchPos.copy(R.torch.position); Ln.torchDir.subVectors(R.torch.target.position, R.torch.position).normalize(); }
    // rim light comes from behind the subject, on the side of the key light
    tmp.copy(E.uSunDir.value).transformDirection(R.cam.matrixWorldInverse);
    E.uRimDir.value.set(tmp.x * 0.8 + 0.3, 0.5 + tmp.y * 0.3, -0.8).normalize();

    // [focus distance, aperture]. Conversations get a shallow focus; play keeps nearly everything sharp.
    let f = 30, a = 0;
    const subj = st.hero?.root.position || st.craft?.root.position || st.raft?.root.position || st.bike?.root.position;
    if (cine) { f = cine.focus ?? pos.distanceTo(look); a = cine.dof ?? 0; }
    else if (g.mode === 'talk') {
      if (this.talkOn) { f = this.talkOn; a = st.room ? 0.007 : 0.006; }
      else if (this.figs.length || st.seated) { f = pos.distanceTo(look); a = 0.0025; }
    } else if (g.mode === 'rig') { if (st.L || st.room || st.box) { f = pos.distanceTo(st.focus || look); a = 0.003; } }
    else if (subj && g.mode !== 'walk' && g.mode !== 'eva' && g.mode !== 'scan') { f = pos.distanceTo(subj); a = g.mode === 'fly' || g.mode === 'ship' ? 0.0012 : 0.002; if (this.glance) a = 0; }
    else if (g.mode === 'walk') {
      // settle on whoever stands before the eye
      const dir = R.cam.getWorldDirection(tmp2); let best = 0;
      for (const q of this.figs) { tmp.set(q.c.x - pos.x, q.c.y + 1.5 - pos.y, q.c.z - pos.z); const l = tmp.length(); if (l < 8 && tmp.dot(dir) / l > 0.93 && (!best || l < best)) best = l; }
      if (best) { f = best; a = g.blocked ? 0.005 : 0.0015; } else { f = this.focusD || 12; a = 0; }
    }
    a *= this.opts.dof;
    const cut = this.snap || !this.focusD || Math.abs(f - this.focusD) > this.focusD * 1.5 && g.mode !== 'walk';
    this.focusD = cut ? f : damp(this.focusD, f, 6, dt); this.aper = this.snap || this.aper === undefined ? a : damp(this.aper, a, 4, dt);
    Ln.focus = this.focusD; Ln.aperture = this.aper;
  }

  // Screen position of a scene point: [x, y, visible].
  project(x, y, z) {
    const p = tmp.set(x, y, z).applyMatrix4(this.R.cam.matrixWorldInverse), behind = p.z > 0;
    const v = tmp2.set(x, y, z).project(this.R.cam);
    let sx = v.x, sy = v.y; if (behind) { sx = -sx; sy = -sy; }
    return [(sx * 0.5 + 0.5) * this.w, (0.5 - sy * 0.5) * this.h, !behind && Math.abs(sx) < 1 && Math.abs(sy) < 1];
  }
  behind(x, y, z) { return tmp.set(x, y, z).applyMatrix4(this.R.cam.matrixWorldInverse).z > 0; }
  // Where to hang a crewmate's name.
  peerAt(g, pr) {
    const f = this.peerFigs.get(pr.id); if (!f?.root || !f.root.visible) return null;
    const p = f.root.position, k = g.mode === 'ship' ? (this.st.craft?.name === 'endeavour' ? 30 : 4) : g.mode === 'sail' ? 3.5 : 2.5;
    return [p.x, p.y + k, p.z];
  }
  // Where a task sits in the scene.
  locate(g, t) {
    const m = g.m;
    if (g.mode === 'fly') { const q = t.q; return this.st.F.toLocal(q); }
    if (g.mode === 'sail') return [t.x - m.p.x, t.y + 2, t.z - m.p.z];
    if (t.x === undefined) return null;
    return [t.x, t.y, t.z];
  }
}
