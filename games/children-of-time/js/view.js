// Presents a beat: actors, camera, effects and markers.
import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { Gfx } from './gfx.js';
import { setBudget, applyLight, shed } from './shade.js';
import { Contacts, bevelBox, log, decalGeo, decalMap } from './dressing.js';
import { Fx, plume } from './fx.js';
import { buildStage, ropes, glowMat } from './env.js';
import { buildSpace, buildFlight, CRAFT_VIEW } from './flightview.js';
import { Creature, loadCreature, loadGear } from './creature.js';
import { Human, loadHuman } from './human.js';
import { U, T_, loadMaterials, material } from './materials.js';
import { settings, tex } from './assets.js';
import { CAST, FOES, SPEAKERS, SETS, list, foeList, povOf } from './world.js';
import { layoutFor } from './layout.js';
import { T } from './tuning.js';
import { clamp, damp, lerp, turn, wrap, smooth, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _v = V3(), _w = V3(), d0 = (a, b) => a.distanceTo(b);
const GOLD = [3, 2.1, 0.8], TEAL = [0.6, 2.6, 2.4], RED = [3.2, 0.5, 0.3];

export class View {
  constructor(canvas, q) {
    this.gfx = new Gfx(canvas, q); this.q = this.gfx.q; this.hdrK = this.q.post ? 1 : 0.4;
    settings.aniso = Math.min(this.q.aniso, this.gfx.r.capabilities.getMaxAnisotropy()); settings.lowTex = this.q.lowTex; setBudget(this.q);
    this.cam = new THREE.PerspectiveCamera(T.fovDeg, innerWidth / innerHeight, 0.1, 1000);
    this.opt = { shake: 1, flash: 1, motion: 1 };
    this.time = 0; this.trauma = 0; this.yaw = 0; this.pitch = T.camPitch; this.zoom = 1; this.camPos = V3(); this.camAt = V3(); this.peers = new Map(); this.gen = 0;
    this.ready = Promise.all([tex('puff', { repeat: false }), loadGear(this.q.lowTex)]).then(([p]) => { this.fx = new Fx(new THREE.Scene(), p, clamp(this.q.density, 0.5, 1)); });
  }
  resize() { this.gfx.resize(); const was = this.cam.aspect < 1; this.cam.aspect = innerWidth / innerHeight; this.lift = -1; this.cam.updateProjectionMatrix(); if (this.st && this.mode === 'talk' && was !== (this.cam.aspect < 1)) this.frame(true); }

  // ---------- actors
  model(c, hero) { if (c === 'portia') return hero && !this.q.lowTex ? c : 'portia_lo'; if (c === 'ant' && this.q.lowTex) return 'ant_lo'; return c; }
  async preload(ids, foes = [], extra = []) {
    const jobs = extra.map(loadCreature);
    for (const id of ids) { const C = CAST[id]; if (!C) continue; if (C.h) jobs.push(loadHuman(C.h)); if (C.c) jobs.push(loadCreature('portia'), loadCreature('portia_lo')); }
    for (const f of new Set(foes)) { const F = FOES[f]; if (!F) continue; if (F.h) jobs.push(loadHuman(F.h)); else jobs.push(loadCreature(this.model(F.c, !!F.boss || f === 'tarantula'))); }
    await Promise.all(jobs);
  }
  actor(id, { hero = false, scale, armed, wear } = {}) {
    const C = CAST[id]; if (!C || C.voice) return null;
    const s = scale ?? C.scale ?? 1; let a;
    if (C.h) { a = new Human(C.h, { tint: C.tint, scale: s, armed: armed ?? C.armed, old: C.old, holo: this.st.holo }); a.human = true; a.h = 1.6 * s; }
    else {
      let w = wear ?? C.wear ?? [];
      if (!wear && this.ch.id === '3.8' && this.b.mode === 'talk' && this.b.set === 'forest') w = ['shell'];
      if (!w.length && (this.st.L.env === 'web' || this.st.L.env === 'hull' || this.st.L.env === 'edge' || this.st.L.giant)) w = ['astro', 'mask'];
      a = new Creature(this.model(C.c, hero), { tint: C.tint, scale: s, wear: w, palp: C.palp, shells: hero && !w.length ? this.q.shells : 0, low: this.q.lowTex }); a.h = 0.45 * s;
    }
    a.ref = id; this.st.scene.add(a.root); this.actors.push(a); return a;
  }
  foeActor(e) {
    const F = e.F; let a;
    if (F.h) { a = new Human(F.h, { tint: F.tint, scale: e.scale, armed: F.armed }); a.human = true; a.h = 1.6 * e.scale; }
    else { const hero = !!F.boss || e.ref === 'tarantula' || e.kind === 'prey'; a = new Creature(this.model(F.c, hero), { tint: F.tint ?? 0xffffff, scale: e.scale, wear: F.wear ?? [], shells: hero ? Math.ceil(this.q.shells / 2) : 0, low: this.q.lowTex }); a.h = 0.45 * e.scale; }
    this.st.scene.add(a.root); this.actors.push(a); return a;
  }
  place(a, x, y, z, yaw) { a.root.position.set(x, y, z); a.root.rotation.y = yaw; }

  clear() {
    if (!this.st) return;
    for (const a of this.actors) a.dispose();
    this.fx.clear(); this.fx.root.removeFromParent();
    this.gfx.retain(this.st.scene); this.st.dispose(); this.st = null; this.gfx.look.stage = null; this.drawn = null; delete this.gfx.r.domElement.dataset.drawn; this.peers.clear(); this.sim = null;
  }

  // ---------- loading a beat
  async show(ch, bi, sim) {
    const gen = ++this.gen; await this.ready;
    const b = ch.beats[bi], L = sim?.L ?? layoutFor(ch, bi), pov = povOf(ch, b);
    const ids = [pov, ...list(b.p.cast), ...list(b.p.allies), ...list(b.p.guide), ...list(b.p.ally)];
    const foes = [...foeList(b.p.foes).filter(f => FOES[f]), ...(b.p.prey ? [b.p.prey] : [])];
    const props = list(b.p.props);
    const extra = ['portia_lo', 'ant_lo']; if (props.includes('beetles')) extra.push('beetle'); if (b.p.end === 'web' || b.p.craft === 'kite' || b.p.craft === 'astro') extra.push('portia');
    const pre = this.preload(ids, foes, extra);
    if (props.includes('crowd') && L.human) await Promise.all(['crew', 'crew2', 'scoles', 'medic'].map(loadHuman));
    const st = sim?.kind === 'fly' ? await buildFlight(this.gfx, L, b, ch, sim) : SETS[b.set].env === 'space' ? await buildSpace(this.gfx, L, b, ch) : await buildStage(this.gfx, L, b, ch);
    await pre; await loadMaterials(['web', 'bark2', 'plate'], this.q.lowTex);
    if (gen !== this.gen) { st.dispose(); return false; }
    this.clear();
    Object.assign(this, { st, ch, b, sim, L, pov, actors: [], cast: {}, ents: new Map(), marks: [], t: 0, trauma: 0, line: 0, speaker: null, focus: null, yaw: 0, pitch: T.camPitch, snap: true, shotObjs: [], zoneObjs: new Map(), cine: 0, manual: 0, hurtV: 0 });
    st.scene.add(this.fx.root);
    applyLight(st.lighting); Object.assign(this.gfx.look, st.look, { dof: 0, far: 0, hurt: 0, flash: 0, stage: st }); this.gfx.look.sun.copy(st.sunDir);
    this.cam.far = st.far; this.cam.near = st.far > 2000 && (sim?.kind === 'fly' || st.shot) ? 0.5 : 0.1; this.cam.fov = T.fovDeg; this.cam.updateProjectionMatrix();
    this.mode = sim?.kind === 'ground' ? 'ground' : sim?.kind === 'fly' ? 'fly' : st.shot ? 'cine' : 'talk';
    if (this.mode === 'ground') this.setupGround(); else if (this.mode === 'fly') this.setupFly(); else if (this.mode === 'talk') this.setupTalk();
    const penned = st.pen && sim?.ents?.find(e => e.ref === 'nessel'); if (penned) st.pen(penned.x, penned.z);
    this.setupCrowd();
    // Shaders are compiled for one count of lamps. Filling every scene up to the same count lets the next scene reuse them.
    if (this.q.shade.level) { let n = 0; st.scene.traverse(o => { if (o.isPointLight) n++; }); for (; n < this.q.lights + 2; n++) st.scene.add(new THREE.PointLight(0x000000, 0, 1)); }
    this.contacts = this.mode === 'ground' || this.mode === 'talk' ? (st.holo ? null : st.keep(new Contacts(st.scene, 120, this.q.shadow ? 0.55 : 0.7))) : null;
    this.census();
    return true;
  }
  // What the scene on screen is drawn with, published on the canvas for inspection.
  census() {
    const seen = new Set(), n = { relief: 0, silhouette: 0, lit: 0, decals: 0, clutter: 0 };
    this.st.scene.traverse(o => {
      if (o.name === 'decals') n.decals += o.userData.count;
      if (o.name === 'clutter') n.clutter += o.count;
      for (const m of [o.material ?? []].flat()) { const s = m.userData.shade; if (!s || seen.has(m)) continue; seen.add(m); n.lit++; if (s.pom) n.relief++; if (s.clip) n.silhouette++; }
    });
    n.hdri = this.st.scene.environment ? 1 : 0;
    this.drawn = n; this.gfx.r.domElement.dataset.drawn = Object.entries(n).map(([k, v]) => `${k}:${v}`).join(' ');
  }

  setupCrowd() {
    const st = this.st, R = rng(this.L.seed); this.crowd = [];
    for (const c of st.crowd) {
      const n = Math.round(c.n * clamp(this.q.density, 0.4, 1) * (c.h ? 0.8 : 1));
      for (let i = 0; i < n; i++) {
        const a0 = R() * Math.PI * 2, r = lerp(c.ring[0], c.ring[1], R()); let a;
        const cx = this.mode === 'talk' ? st.stage.x : 0, cz = this.mode === 'talk' ? st.stage.z : 0;
        let x = cx + Math.cos(a0) * r, z = cz + Math.sin(a0) * r;
        if (c.h) { const sd = i % 2 ? 1 : -1; x = cx + sd * (3.2 + R() * 5); z = cz - 1 - R() * 2.5 + (this.st.props.includes('uploader') ? 1 : -R() * 4); a = new Human(['crew', 'crew2', 'scoles', 'medic'][i % 4], { tint: [0x56606a, 0x6a5a50, 0x5a5566, 0x707860][i % 4] }); a.human = true; a.want.listen = 1; }
        else { if (this.mode === 'talk' && z > cz + 2 && Math.abs(x - cx) < 5) z = cz - (z - cz); a = new Creature(c.c, { scale: (c.c === 'ant_lo' ? 0.85 : 0.7 + R() * 0.4) * (this.L.human ? 0.7 : 1), tint: new THREE.Color().setHSL(0.08, 0.2, 0.6 + R() * 0.3), low: true }); a.mesh.castShadow = false; }
        st.scene.add(a.root); this.actors.push(a);
        this.place(a, x, st.ground(x, z), z, Math.atan2(cx - x, cz - z));
        this.crowd.push({ a, c, ang: a0, r, cx, cz, sp: (R() < 0.5 ? -1 : 1) * (0.6 + R()) / r, ph: R() * 9 });
      }
    }
  }
  updateCrowd(dt) {
    for (const k of this.crowd) {
      if (k.c.walk) { k.ang += k.sp * dt; const r = k.r + Math.sin(this.t * 0.3 + k.ph); const x = k.cx + Math.cos(k.ang) * r, z = k.cz + Math.sin(k.ang) * r; this.place(k.a, x, this.st.ground(x, z), z, Math.atan2(x - k.a.root.position.x, z - k.a.root.position.z) || k.a.root.rotation.y); }
      else if (!k.a.human) k.a.want.talk = Math.sin(this.t * 0.5 + k.ph) > 0.7 ? 0.6 : 0;
      if (k.a.root.position.distanceToSquared(this.cam.position) < 3600) k.a.update(dt, this.st.ground);
    }
  }

  // ---------- conversation staging
  setupTalk() {
    this.low = false;
    const st = this.st, S = st.stage, ids = [this.pov, ...list(this.b.p.cast)].filter((v, i, a) => CAST[v] && !CAST[v].voice && a.indexOf(v) === i);
    const human = this.L.human, n = ids.length;
    const mixed = ids.some(i => CAST[i].h) && ids.some(i => CAST[i].c);
    const r = mixed && !human ? S.r * 1.5 : S.r;
    ids.forEach((id, i) => {
      const C = CAST[id]; let s = C.scale ?? 1; if (mixed) s *= human && C.c ? 0.6 : !human && C.h ? 1.7 : 1;
      const a = this.actor(id, { hero: true, scale: s }); this.cast[id] = a;
      let x, z;
      if (st.caged) { x = S.x + (i ? 2.4 : 0); z = S.z + (i ? 0.8 : 0); }
      else if (S.line) { x = i === 0 ? 0 : (i % 2 ? 0.5 : -0.5); z = i === 0 ? S.z + 1.5 : S.z + 0.2 - (i - 1) * 0.75; }
      else if (n === 1) { x = S.x; z = S.z; }
      else { // an arc open toward the camera
        const tall = this.cam.aspect < 1, span = (n === 2 ? 2.3 : Math.min(4.2, 1.3 * n)) * (tall ? 0.7 : 1), u = i / (n - 1) - 0.5, ang = u * span + (n === 2 ? 0.25 : 0);
        x = S.x + Math.sin(ang) * r; z = S.z - Math.cos(ang) * r * 0.8 + (tall && n > 2 && i % 2 ? r * 0.35 : 0);
      }
      this.place(a, x, 0, z, n === 1 ? 0.3 : S.line ? (i ? (x > 0 ? -0.5 : 0.5) : Math.PI - 0.4) : Math.atan2(S.x - x, S.z + 0.6 - z));
      if (st.caged && i) a.root.rotation.y = -1.9;
      if (this.ch.id === '7.10' && this.b.mode === 'talk') { // Holsten kneels beside Lain, who lies in the grass
        if (id === 'laincrone') { a.want.lie = 1; a.root.position.set(S.x, 0, S.z + 0.6); a.root.rotation.y = Math.PI / 2 + 0.25; }
        else if (id === 'holsten') { a.want.crouch = 1; a.root.position.set(S.x - 0.6, 0, S.z - 0.9); a.root.rotation.y = 0.3; }
        else { a.root.position.set(S.x + 2.6, 0, S.z + 1.2); a.root.rotation.y = -1.8; }
        a.fixed = true; this.low = true;
      }
      a.home = a.root.rotation.y;
      for (let k = 0; k < 3; k++) a.update(0.05);
    });
    this.talkR = r; this.talkH = human ? 1.5 : mixed ? 1.3 : 0.5;
    // soft key on the cast
    const key = new THREE.PointLight(0xfff0e0, human ? (this.q.shade.level ? 4 : 6) : 16, 16, 1.5); key.position.set(S.x + 1.5, human ? 2.6 : 3.5, S.z + 4); st.scene.add(key);
    if (st.torch) { key.intensity = 30; key.color.set(0xffc890); }
    this.frame(true);
  }
  speakerActor(name) {
    if (!name) return null;
    const ids = SPEAKERS[name] ?? [name.toLowerCase()];
    for (const id of ids) if (this.cast[id]) return this.cast[id];
    return null;
  }
  say(line, mood = '') {
    this.line++; const name = Array.isArray(line) ? line[0] : '';
    const a = this.speakerActor(name); this.speaker = a; this.asking = !Array.isArray(line);
    for (const o of Object.values(this.cast)) {
      o.want.talk = o === a ? 1 : 0; o.want.mouth = null;
      if (o.human) { o.want.listen = o !== a && !!a; const txt = line?.[1] ?? ''; const hot = mood ? /^[AIDB]$/.test(mood) : /!|damn|shut up|how dare/i.test(txt);
        o.want.mood = hot ? 'angry' : o === a && /^[HUJFQ]$/.test(mood) ? 'excited' : (this.b.p.fx === 'alarm' || /^[FN]$/.test(mood)) && o !== a ? 'nervous' : ''; }
    }
    if (this.mode === 'talk') this.frame(false);
    else if (this.mode === 'ground') this.talkCam = true;
  }
  hush() { for (const o of Object.values(this.cast)) o.want.talk = 0; }
  mouth(v) { if (this.speaker?.human) this.speaker.want.mouth = v; }
  endSay() { if (this.sim && this.mode === 'talk' && this.cam.aspect < 1 && this.speaker) { this.speaker = null; this.asking = false; this.frame(false); } this.speaker = null; this.asking = false; this.talkCam = false; for (const o of Object.values(this.cast)) o.want.talk = 0; }

  frame(cut) {
    const S = this.st.stage, n = Object.keys(this.cast).length, H = this.talkH, r = this.talkR, tall = this.cam.aspect < 1;
    // Upright screens are too narrow for a group, so they hold on the one deciding, or on one of the company.
    const all = Object.values(this.cast), a = this.speaker ?? (tall && n && !this.low && (this.asking || this.sim || n === 1 || this.line % 2) ? (this.asking || this.sim ? all[0] : all[this.line % n]) : null);
    const c = V3(S.x, H * 0.85, S.z - r * 0.3), side = this.line % 2 ? 1 : -1;
    const portrait = this.cam.aspect < 1 ? 1.5 : 1;
    let pos, at, wide = false;
    const kind = !a ? 0 : !this.speaker ? 2 : n === 1 ? 1 + (this.line % 2) : this.line % 4 === 0 ? 0 : this.line % 3 === 0 ? 2 : 1;
    if (this.low) { const d = 5.2 * portrait, ang = 0.25 * side; at = V3(S.x, 0.1, S.z); pos = V3(S.x + Math.sin(ang) * d, 2.3 * portrait, S.z + Math.cos(ang) * d); }
    else if (S.line) {
      const back = a && a.ref === this.pov; const q = a ? a.root.position : V3(0, 0, S.z);
      at = V3(q.x * 0.6, a ? 1.45 : 1.2, q.z); pos = back ? V3(0.3, 1.75, -2.3) : V3(a ? -q.x * 0.8 : 0.6, a ? 1.65 : 2.1, a ? Math.min(4, q.z + 2.2) : 4);
      if (a && !back && kind === 0) { at.set(0, 1.2, 0); pos.set(0.6, 2.1, 4); }
      wide = !a || (!back && kind === 0);
    } else if (kind === 0 || (this.sim && !tall)) {
      wide = true;
      const d = (r * 1.9 + H * 1.6 + 1) * portrait, ang = (this.sim ? 0.5 : 0.35 * side) + (this.line % 3) * 0.1;
      at = c.clone(); pos = V3(c.x + Math.sin(ang) * d, H * 1.25 + 0.5, c.z + Math.cos(ang) * d);
      if (this.sim && this.cam.aspect > 1) { at.x -= r * 0.9; pos.x -= r * 0.9; }
    } else {
      const p = a.root.position, h = a.h, yaw = a.root.rotation.y;
      at = V3(p.x, h * (a.human ? 0.93 : 0.8), p.z);
      const d = (a.human ? (kind === 1 ? 1.25 : 2.3) * a.scale : (kind === 1 ? 2.3 : 3.4) * a.scale) * portrait;
      // stay on the audience side of the line
      let ang = yaw + side * (kind === 1 ? 0.45 : 0.8); if (Math.cos(ang) < -0.2 && !S.line) ang = Math.atan2(Math.sin(ang), 0.3);
      const place = g => V3(p.x + Math.sin(g) * d, at.y + (a.human ? 0.05 : 0.35 * a.scale + (kind === 2 ? 0.5 : 0)), p.z + Math.cos(g) * d);
      // pick the candidate least blocked by the others
      let best = -1; for (const o of [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2]) { const c2 = this.clampCam(place(ang + o)); let m = Math.min(3, c2.distanceTo(at) / d * 2);
        for (const b of Object.values(this.cast)) if (b !== a) { const q = b.root.position; for (const f of [0, 0.3, 0.6]) m = Math.min(m, Math.hypot(lerp(c2.x, p.x, f) - q.x, lerp(c2.z, p.z, f) - q.z) / (b.human ? 0.6 * b.scale : 0.9 * b.scale)); }
        if (m > best + 0.3) { best = m; pos = c2; } if (m > 1.5) break; }
      if (!this.sim) at.y -= d * (a.human ? 0.13 : 0.12); // keep faces above the dialogue box
      else at.y -= d * 0.08;
    }
    if (kind === 0 && !S.line && !this.low) at.y -= d0(pos, at) * 0.1;
    this.clampCam(pos);
    this.goalPos = pos; this.goalAt = at; this.drift = side;
    if (cut || this.camPos.distanceTo(pos) > 1.5) { this.camPos.copy(pos); this.camAt.copy(at); }
    this.gfx.look.dof = !kind || wide ? 0.25 : S.line ? 0.4 : 0.8;
  }
  clampCam(p) {
    const B = this.st.camBox; if (!B) return p;
    if (B.r) { const d = Math.hypot(p.x, p.z); if (d > B.r) { p.x *= B.r / d; p.z *= B.r / d; } } else { p.x = clamp(p.x, -B.x, B.x); p.z = clamp(p.z, -B.z, B.z); }
    p.y = clamp(p.y, 0.25, B.h); return p;
  }

  // ---------- ground play
  marker(c, r = 1, h = 6) {
    const g = new THREE.Group(); c = c.map(v => v * 0.4 * this.hdrK);
    const ring = new THREE.Mesh(this.fx.flat, new THREE.MeshBasicMaterial({ map: this.fx.ring, color: new THREE.Color(...c), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    ring.scale.setScalar(r); ring.position.y = 0.06; g.add(ring);
    const geo = new THREE.CylinderGeometry(r * 0.1, r * 0.3, h, 20, 1, true).translate(0, h / 2, 0);
    const col = []; const P = geo.attributes.position; for (let i = 0; i < P.count; i++) { const k = P.getY(i) > h / 2 ? 0 : 0.08 * this.hdrK; col.push(c[0] * k, c[1] * k, c[2] * k); } geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const beam = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); g.add(beam);
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22), glowMat(0xffffff)); gem.material.color.setRGB(...c.map(v => v * 1.8)); gem.scale.y = 1.5; gem.position.y = 1.6; g.add(gem);
    g.userData = { ring, beam, gem }; this.st.scene.add(g); this.st.keep({ dispose: () => { for (const o of [ring, beam, gem]) o.material.dispose(); geo.dispose(); gem.geometry.dispose(); } });
    return g;
  }
  setupGround() {
    const S = this.sim, st = this.st, L = this.L;
    const wear = this.b.p.armor ? ['shell'] : this.b.p.weapon === 'dart' ? ['astro', 'mask', 'launcher'] : this.b.set === 'battle' ? ['armor'] : undefined;
    this.me = this.actor(this.pov, { hero: true, armed: S.mode === 'fight' && S.human, wear });
    this.cast[this.pov] = this.me;
    this.place(this.me, S.p.x, 0, S.p.z, S.p.yaw);
    const indoor = !!L.room;
    this.camD = (S.human ? 5 : 4.6) * (S.mode === 'fight' ? 1.3 : 1) * (indoor && L.room !== 'set_hall' ? 0.7 : 1);
    this.pitch = S.mode === 'fight' ? 0.42 : S.mode === 'run' ? 0.3 : 0.26;
    if (S.mode === 'fight' && S.human) this.pitch = 0.55;
    for (const m of S.marks) this.addMark(m);
    // motes
    const mg = st.keep(new THREE.OctahedronGeometry(0.13)), mm = st.keep(glowMat(0x70e0ff, 3 * this.hdrK));
    this.motes = new THREE.InstancedMesh(mg, mm, Math.max(1, S.motes.length)); this.motes.frustumCulled = false; this.motes.count = S.motes.length; st.scene.add(this.motes);
    // barriers
    for (const w of S.barriers) {
      const x0 = Math.max(w.x0, -L.w - 0.3), x1 = Math.min(w.x1, L.w + 0.3), len = x1 - x0;
      if (indoor || L.env === 'web') { const m = material('plate'); m.vertexColors = false; m.color.set(L.env === 'web' ? 0xd0c8b0 : 0xc09040); st.mesh(bevelBox(len, w.h + 0.1, 0.5, 0.04, 0.6), m, (x0 + x1) / 2, (w.h + 0.1) / 2, w.z, { cast: true }); }
      else { const m = material('bark2'); m.vertexColors = false; st.mesh(log(len), m, (x0 + x1) / 2, 0.26, w.z, { cast: true }); }
    }
    if (S.lure) {
      const web = st.mesh(new THREE.PlaneGeometry(16, 16).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: T_.web, transparent: true, opacity: 0.55, depthWrite: false, emissive: 0x1a1a1a, color: 0xb4b0a6, roughness: 0.5 }), 0, 0.04, -2);
      web.renderOrder = 2; const segs = []; for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; segs.push([V3(Math.cos(a) * 7, 0.05, -2 + Math.sin(a) * 7), V3(Math.cos(a) * 24, 9, -2 + Math.sin(a) * 24)]); } ropes(st, segs, 0.008);
    }
    // fill light that travels with the player in dark places
    if (st.moodName === 'night' || st.torch || indoor || st.moodName === 'cave' || st.moodName === 'fire') {
      this.lamp = new THREE.PointLight(st.torch ? 0xfff0d8 : indoor ? 0xc8d8ff : 0xa8c0ff, st.torch ? 16 : indoor ? 6 : 10, indoor ? 12 : 22, 1.4); st.scene.add(this.lamp);
    } else this.lamp = null;
    this.shotGeo = st.keep(new THREE.SphereGeometry(1, 8, 6));
    this.coneGeo = st.keep(new THREE.CircleGeometry(T.sightU, 20, -Math.PI / 2 - T.sightDeg * Math.PI / 360, T.sightDeg * Math.PI / 180).rotateX(-Math.PI / 2));
    this.reticle = new THREE.Mesh(this.fx.flat, st.keep(new THREE.MeshBasicMaterial({ map: this.fx.ring, color: new THREE.Color(1.5, 0.6, 0.3), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.reticle.visible = false; st.scene.add(this.reticle);
  }
  addMark(m) {
    const S = this.sim, st = this.st, L = this.L, indoor = !!L.room;
    let o;
    if (m.gate) { o = new THREE.Group(); const w = L.w; const arch = new THREE.Mesh(new THREE.TorusGeometry(w, 0.06, 6, 40, Math.PI), glowMat(m.last ? 0x60ffd0 : 0xffc060, 2.5 * this.hdrK, { transparent: true, opacity: 0.8 })); if (indoor) arch.scale.y = Math.min(1, 3 / w); o.add(arch); st.scene.add(o); st.keep(arch.geometry); st.keep(arch.material); }
    else o = this.marker(m.strike ? RED : m.lure ? TEAL : GOLD, m.npc ? 0.9 * Math.max(1, m.npc.scale * 0.8) : 1.1, indoor ? 2.5 : 7);
    o.position.set(m.npc ? m.npc.x : m.x, 0, m.npc ? m.npc.z : m.z);
    if (!m.gate && !m.npc && S.mode === 'explore') this.clue(m, o);
    this.marks.push(o); return o;
    }
  clue(m, o) {
    // a small object that gives each discovery a body
    const env = this.L.env, st = this.st, i = m.i;
    const pick = { hull: ['sensor', 1.2], room: ['console', 0.8], corridor: ['console', 0.7], cave: ['vats', 0.4], voyager: ['console', 0.9], mind: [['barrel', 'drone', 'pod', 'gilgamesh'][i % 4], [0.12, 1, 0.08, 0.008][i % 4]], city: [['cocoon', 'vats', 'crystal', 'transmitter'][i % 4], [0.5, 0.35, 1.5, 0.4]], plantation: ['wartree', 0.4] }[env] ?? [['crystal', 'stump0', 'cocoon', 'rocks0'][i % 4], [1.4, 1, 0.45, 0.6][i % 4]];
    let [n, s] = pick; if (n === 'sensor') s = 0.8; if (!st.P[n]) { if (!st.P.stump0 && !st.P.rocks0) return; }
    const name = st.P[n] ? n : st.P.stump0 ? 'stump0' : 'rocks0', k = st.P[n] ? s : 0.8;
    const mesh = st.kit.mesh(name); mesh.scale.setScalar(k); mesh.rotation.y = i * 1.7;
    if (name === 'cocoon') mesh.position.y = 4 * k; if (name === 'crystal') mesh.position.y = 0.6 * k; if (env === 'mind') { mesh.position.y = 1.5; st.ticks.push(dt => mesh.rotation.y += dt); }
    if (name === 'console') mesh.rotation.y = m.x > 0 ? -Math.PI / 2 : Math.PI / 2;
    o.add(mesh); o.userData.clue = mesh;
  }

  syncEnts(dt) {
    const S = this.sim, seen = new Set();
    for (const e of S.ents) {
      seen.add(e.id); let a = this.ents.get(e.id);
      if (!a) {
        a = e.F ? this.foeActor(e) : this.actor(e.ref, { scale: e.scale, armed: S.mode === 'fight' && !!CAST[e.ref].h, hero: e.kind !== 'ally' || this.q.shells > 8 });
        if (!a) continue; this.ents.set(e.id, a); if (!e.F && !this.cast[e.ref]) this.cast[e.ref] = a;
        if (e.kind === 'patrol') { a.cone = new THREE.Mesh(this.coneGeo, this.st.keep(new THREE.MeshBasicMaterial({ color: 0xffc040, transparent: true, opacity: 0.1, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }))); a.cone.position.y = 0.08; this.st.scene.add(a.cone); }
        if (e.F && S.mode === 'fight') { a.tele = new THREE.Mesh(this.fx.flat, this.st.keep(new THREE.MeshBasicMaterial({ map: this.fx.ring, color: new THREE.Color(1.8, 0.3, 0.15), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))); a.tele.visible = false; this.st.scene.add(a.tele); }
      }
      this.place(a, e.x, e.y, e.z, e.yaw);
      const W = a.want, dead = e.st === 'dead', wind = e.st === 'wind';
      W.dead = dead ? 1 : 0;
      if (a.human) { W.aim = !dead && (e.kind === 'foe' || (e.kind === 'ally' && S.mode === 'fight')) ? 1 : 0; if (e.lunge > 0.15) a.recoil = 1; if (dead && S.goal === 'subdue') { W.dead = 0; W.crouch = 1; W.aim = 0; } }
      else { W.rear = wind ? 1 : e.st === 'alert' ? 0.6 : e.dance ? 0.5 + Math.sin(this.t * 12) * 0.4 : 0; W.lunge = e.lunge > 0 ? 1 : 0; W.air = e.y > 0.1 ? 1 : 0; W.crouch = e.snare > 0 ? 1 : e.kind === 'prey' && S.lure?.phase === 'lure' ? 0.4 : 0; if (e.dance) W.talk = 1; }
      if (e.flash > 0) { a.setFlash(e.flash / (T.flashMs / 1000) * this.opt.flash); a.lit = true; }
      else if (wind) { a.setFlash((0.1 + 0.28 * e.stT / e.wind) * Math.max(0.4, this.opt.flash), 0xff3010); a.lit = true; }
      else if (e.confuse > 0 || e.converted) { a.setFlash(0.25, e.converted ? 0x20ff90 : 0xc040ff); a.lit = true; }
      else if (e.snare > 0) { a.setFlash(0.3, 0xaabbcc); a.lit = true; }
      else if (a.lit) { a.setFlash(0); a.lit = false; }
      if (a.tele) {
        a.tele.visible = wind && (e.atk === 'pounce' || e.atk === 'melee' || e.atk === 'flame');
        if (a.tele.visible) { const f = e.stT / e.wind; if (e.atk === 'pounce') { a.tele.position.set(e.tx, 0.07, e.tz); a.tele.scale.setScalar(2.2); } else { const d = e.atk === 'flame' ? 2.2 : e.rad + 0.6; a.tele.position.set(e.x + Math.sin(e.yaw) * d, 0.07, e.z + Math.cos(e.yaw) * d); a.tele.scale.setScalar(e.atk === 'flame' ? 1.8 : 1); } a.tele.material.opacity = 0.3 + f * 0.7; }
      }
      if (a.cone) { a.cone.position.set(e.x, 0.08, e.z); a.cone.rotation.y = e.yaw; a.cone.material.color.set(e.st === 'alert' ? 0xff3020 : 0xffc040); a.cone.visible = S.bluff <= 0; }
      if (dead && e.stT > 5 && !e.F?.boss) a.root.position.y = -(e.stT - 5) * 0.6;
      a.update(dt);
    }
    for (const [id, a] of this.ents) if (!seen.has(id)) { a.root.removeFromParent(); a.tele?.removeFromParent(); a.cone?.removeFromParent(); a.dispose(); this.ents.delete(id); this.actors.splice(this.actors.indexOf(a), 1); }
  }

  syncShots() {
    const S = this.sim, list_ = S.shots;
    while (this.shotObjs.length < list_.length) { const m = new THREE.Mesh(this.shotGeo, this.st.keep(new THREE.MeshBasicMaterial())); this.st.scene.add(m); this.shotObjs.push(m); }
    this.shotObjs.forEach((m, i) => {
      const s = list_[i]; m.visible = !!s; if (!s) return;
      m.position.set(s.x, s.y, s.z);
      if (S.kind === 'fly') { m.scale.set(0.25, 0.25, 4); m.rotation.set(0, 0, 0); m.material.color.setRGB(1, 3, 5); return; }
      m.rotation.set(0, Math.atan2(s.vx, s.vz), 0);
      const [c, sc] = { bullet: [[5, 3.5, 1.5], [0.04, 0.04, 0.6]], tracer: [[5, 0.8, 0.4], [0.09, 0.09, 0.7]], spit: [[1.5, 3, 0.8], [0.2, 0.2, 0.3]], sling: [[2, 1.8, 1.4], [0.14, 0.14, 0.2]], web: [[2, 2.2, 2.6], [0.25, 0.25, 0.35]], dart: [[0.8, 3, 2.5], [0.07, 0.07, 0.5]] }[s.kind] ?? [[3, 3, 3], [0.1, 0.1, 0.3]];
      m.material.color.setRGB(...c); m.scale.set(...sc);
    });
  }
  syncZones() {
    const S = this.sim, live = new Set(S.zones ?? S.haz);
    for (const [z, o] of this.zoneObjs) if (!live.has(z)) { o.removeFromParent(); o.traverse(c => c.material?.dispose()); this.zoneObjs.delete(z); }
    for (const z of live) {
      let o = this.zoneObjs.get(z); const fly = S.kind === 'fly';
      if (!o) {
        o = new THREE.Group(); const c = z.mine ? (z.W?.convert ? [0.6, 2, 1.2] : [1.5, 0.8, 2.2]) : z.kind === 'spit' ? [1.5, 3, 0.6] : z.kind === 'gust' ? [2.5, 1.6, 0.6] : RED;
        const mk = (map, a) => { const m = new THREE.Mesh(this.fx.flat, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(...c), transparent: true, opacity: a, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); o.add(m); return m; };
        for (let i = 0; i < 3; i++) c[i] *= fly ? (z.wall ? 0.12 : 0.2) : 0.6;
        mk(this.fx.ring, fly ? 0.7 : 0.9); mk(this.fx.ring, fly ? 0.5 : 0.7);
        if (!fly && (z.kind === 'lob' || z.kind === 'bomb' || z.kind === 'debris')) { const ball = new THREE.Mesh(this.shotGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })); ball.scale.setScalar(0.22); o.add(ball); }
        if (fly) o.rotation.x = Math.PI / 2;
        this.st.scene.add(o); this.zoneObjs.set(z, o);
      }
      const f = Math.min(1, z.t / z.dur);
      if (fly) { o.position.set(z.wall ? 0 : z.x, z.y, S.p.z - 3); o.visible = !z.fired; } else o.position.set(z.x, 0.07, z.z);
      const [r1, r2, ball] = o.children; r1.scale.setScalar(z.r); r2.scale.setScalar(z.r * (z.fired ? 1 : 0.15 + f * 0.85));
      if (z.wall) { r1.scale.set(40, 1, 3); r2.scale.set(40, 1, 3 * f); }
      if (z.fired) r1.material.opacity = r2.material.opacity = 0.5;
      if (ball) { ball.visible = !z.fired; if (z.kind === 'debris') ball.position.set(0, (1 - f) * 12, 0); else ball.position.set((z.sx - z.x) * (1 - f), 0.5 + Math.sin(f * Math.PI) * 4, (z.sz - z.z) * (1 - f)); }
    }
  }

  updateGround(dt) {
    const S = this.sim, p = S.p, a = this.me, W = a.want;
    this.place(a, p.x, p.y, p.z, p.yaw);
    const air = !p.ground;
    if (a.human) { W.aim = S.mode === 'fight' && S.state === 'play' ? 1 : 0; W.dead = S.state === 'lost' ? 1 : 0; }
    else { W.air = air ? 1 : 0; W.lunge = p.lunge > 0 ? 1 : 0; W.crouch = p.sneak ? 1 : S.lock ? 0.5 : 0; W.dead = S.state === 'lost' ? 1 : 0; W.pitch = p.leap ? (p.leap.t - 0.5) * 0.8 : 0; if (S.lock) W.talk = 0.5; else if (!this.talkCam) W.talk = 0; }
    a.root.visible = !(p.inv > 0 && p.sinceHurt < T.mercyS && p.dashAge > 0.4 && Math.floor(this.t * 20) % 2 && this.opt.flash > 0);
    a.update(dt);
    this.syncEnts(dt); this.syncShots(); this.syncZones();
    S.marks.forEach((m, i) => {
      const o = this.marks[i] ?? this.addMark(m); const hide = m.done || (S.stealth && i !== S.mi);
      if (o.userData.clue) { o.userData.ring.visible = o.userData.beam.visible = o.userData.gem.visible = !hide; } else o.visible = !hide;
      if (o.userData.gem && !hide) { const g = o.userData.gem; g.rotation.y += dt * 2; g.position.y = (m.npc ? (this.ents.get(m.npc.id)?.h ?? 1) + 0.7 : 2.2) + Math.sin(this.t * 3 + i) * 0.12; o.userData.ring.material.opacity = S.near === m ? 1 : 0.5 + Math.sin(this.t * 4) * 0.2; }
    });
    const M = new THREE.Matrix4();
    S.motes.forEach((m, i) => { M.makeRotationY(this.t * 3 + i); if (m.got) M.makeScale(0, 0, 0); M.setPosition(m.x, 0.6 + Math.sin(this.t * 3 + i) * 0.1, m.z); this.motes.setMatrixAt(i, M); });
    this.motes.instanceMatrix.needsUpdate = true;
    const tg = S.mode === 'fight' && S.state === 'play' ? S.target : null;
    this.reticle.visible = !!tg; if (tg) { this.reticle.position.set(tg.x, 0.06, tg.z); this.reticle.scale.setScalar(tg.rad + 0.5); }
    if (this.lamp) this.lamp.position.set(p.x + 2, this.L.room ? Math.min(2.6, this.st.camBox.h) : 5, p.z + 2.5);
    this.st.follow(_v.set(p.x, 0, p.z));
  }

  groundCam(dt) {
    const S = this.sim, p = S.p, H = S.human ? 1.5 : 0.7;
    if (this.talkCam) {
      const a = this.speaker ?? this.me, q = a.root.position, d = (a.human ? 3.2 : 3.6) * Math.max(0.8, a.scale) * (this.cam.aspect < 1 ? 1.4 : 1);
      const ang = a.root.rotation.y + 0.6 + Math.sin(this.t * 0.2) * 0.2;
      const at = V3(q.x, a.h * 0.8, q.z), pos = this.clampCam(V3(q.x + Math.sin(ang) * d, a.h + 0.5, q.z + Math.cos(ang) * d));
      if (this.camPos.distanceTo(pos) > 12 || this.snap) { this.camPos.copy(pos); this.camAt.copy(at); }
      this.camPos.lerp(pos, 1 - Math.exp(-3 * dt)); this.camAt.lerp(at, 1 - Math.exp(-5 * dt));
      this.gfx.look.dof = 0.6; this.snap = false; return;
    }
    this.gfx.look.dof = 0;
    this.manual -= dt;
    const sp = Math.hypot(p.vx, p.vz);
    if (S.mode === 'run') { if (this.manual <= 0) this.yaw = turn(this.yaw, 0, 2, dt); }
    else if (this.manual <= 0 && this.autoCam !== false) {
      if (S.mode === 'fight' && S.target && S.state === 'play') { const want = Math.atan2(-(S.target.x - p.x), -(S.target.z - p.z)); if (Math.hypot(S.target.x - p.x, S.target.z - p.z) > 2) this.yaw = turn(this.yaw, want, this.assistCam ? 2.5 : 0.8, dt); }
      else if (sp > 2 && this.assistCam) this.yaw = turn(this.yaw, p.yaw + Math.PI, 0.9, dt);
    }
    if (S.state !== 'play') this.yaw += dt * 0.3;
    let d = this.camD * this.zoom * (this.cam.aspect < 1 ? 1.35 : 1);
    const at = _v.set(p.x + p.vx * 0.12 * T.camLookU, H + p.y * 0.5, p.z + p.vz * 0.12 * T.camLookU);
    if (S.mode === 'fight' && S.target) { at.x += clamp((S.target.x - p.x) * 0.2, -2.5, 2.5); at.z += clamp((S.target.z - p.z) * 0.2, -2.5, 2.5); }
    if (S.lock && S.prey) { at.lerp(_w.set(S.prey.x, 0.5, S.prey.z), 0.5); d *= 1.5; this.yaw = turn(this.yaw, Math.atan2(p.x - S.prey.x, p.z - S.prey.z) + 0.5, 3, dt); }
    const cp = Math.cos(this.pitch);
    const pos = this.clampCam(_w.set(at.x + Math.sin(this.yaw) * cp * d, at.y + Math.sin(this.pitch) * d, at.z + Math.cos(this.yaw) * cp * d));
    pos.y = Math.max(pos.y, this.st.ground(pos.x, pos.z) + 0.4);
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(at); this.snap = false; }
    const k = 1 - Math.exp(-T.camFollowPerS * dt);
    this.camAt.lerp(at, k); this.camPos.lerp(pos, k);
    this.fovKick = damp(this.fovKick ?? 0, p.dashT > 0 ? T.fovKickDeg : 0, 8, dt);
  }
  orbit(dx, dy) { this.yaw -= dx; this.pitch = clamp(this.pitch + dy, 0.08, 1.25); this.manual = 3; }

  // ---------- flight
  setupFly() {
    const S = this.sim, st = this.st, [name, s] = CRAFT_VIEW[S.craft];
    this.craft = new THREE.Group(); st.scene.add(this.craft);
    if (name) { const m = st.kit.mesh(name); m.scale.setScalar(s); m.rotation.y = Math.PI; const bb = m.geometry.boundingBox; m.position.y = -(bb.min.y + bb.max.y) / 2 * s; if (name === 'wreck') m.position.z = 2; this.craft.add(m); }
    // engine jets: [x, y, z, radius, length]
    this.jets = ({ drone: [[0, 0.36, 2.25, 0.5, 3.2]], voyager: [[0, -0.28, 8.7, 0.8, 9]], astro: [[-0.6, 0.3, 1.8, 0.16, 1.3], [0.6, 0.3, 1.8, 0.16, 1.3]] }[S.craft] ?? []).map(([x, y, z, r, l]) => {
      const j = plume(r, l); st.keep(j.geometry); st.keep(j.material); j.position.set(x, y, z); this.craft.add(j); return j; });
    this.thrust = 0;
    if (S.craft === 'kite' || S.craft === 'astro') {
      const c = new Creature('portia', { scale: S.craft === 'kite' ? 1.8 : s, wear: S.craft === 'astro' ? ['astro', 'mask'] : [], shells: S.craft === 'kite' ? this.q.shells : 0 }); c.want.air = 1; c.root.rotation.y = Math.PI; c.root.position.y = S.craft === 'kite' ? -2 : -0.8; this.craft.add(c.root); this.actors.push(c); this.rider = c;
    } else this.rider = null;
    if (this.b.p.end === 'web') { const c = new Creature('portia', { scale: 14, shells: this.q.shells }); c.root.position.set(0, 30, -S.len - 22); c.root.rotation.x = 1.3; c.want.air = 1; st.scene.add(c.root); this.actors.push(c); this.lurker = c; } else this.lurker = null;
    this.shotGeo = st.keep(new THREE.SphereGeometry(1, 8, 6));
    const tg = st.keep(new THREE.TorusGeometry(T.flyGateR, 0.18, 8, 48));
    this.gateMat = st.keep(glowMat(0xffc060, 2.2 * this.hdrK, { transparent: true, opacity: 0.75 })); this.taskMat = st.keep(glowMat(0x60ffe0, 2.5 * this.hdrK, { transparent: true, opacity: 0.9 }));
    this.gates = new Map(); this.gateGeo = tg;
    const key = this.craftKey = new THREE.PointLight(0xffffff, 12, 40, 1.2); st.scene.add(key);
    this.camD = { airship: 30, voyager: 30, balloon: 28, wreck: 18, elevator: 20 }[S.craft] ?? 14;
  }
  updateFly(dt) {
    const S = this.sim, p = S.p, c = this.craft;
    c.position.set(p.x, p.y, p.z);
    c.rotation.set(p.vy * 0.012 + (S.craft === 'wreck' ? -0.3 : 0), -p.vx * 0.012, -p.vx * 0.025 + p.roll + (S.craft === 'wreck' ? Math.sin(this.t * 3) * 0.3 : 0), 'YXZ');
    c.visible = S.state !== 'lost'; this.craftKey.position.set(p.x + 4, p.y + 6, p.z + 8); this.craftKey.intensity = c.visible ? 12 : 0;
    if (this.rider) { this.rider.placed = true; this.rider.update(dt); }
    if (this.lurker) { const k = smooth((S.progress - 0.85) / 0.15); this.lurker.root.position.y = 40 - k * 34 - (S.state === 'won' ? S.endT * 4 : 0); this.lurker.want.rear = k; this.lurker.update(dt); }
    for (const g of S.gates) {
      let o = this.gates.get(g);
      if (!o) { o = new THREE.Mesh(this.gateGeo, this.gateMat); o.position.set(g.x, g.y, g.z); this.st.scene.add(o); this.gates.set(g, o); }
      o.material = g.task >= 0 ? this.taskMat : this.gateMat; o.visible = !g.done && g.z > p.z - 700;
      o.scale.setScalar((g.task >= 0 ? 1.5 : 1) * (g === S.target ? 1 + Math.sin(this.t * 6) * 0.05 : 1));
    }
    if (this.st.boss) { const B = S.boss, o = this.st.boss; o.position.set(B.x, B.y, B.z); o.rotation.z += dt * 0.5; o.rotation.y = Math.sin(this.t * 0.4) * 0.6; o.visible = S.state !== 'won'; o.scale.setScalar(B.flash > 0 ? 0.95 : 0.9); }
    this.syncShots(); this.syncZones();
    // exhaust and speed streaks
    const fx = this.fx;
    if (S.state !== 'lost' && dt > 0) {
      this.thrust = damp(this.thrust, p.boosting ? 1 : 0, 8, dt);
      for (const j of this.jets) {
        const { r, len } = j.userData, w = r * (1 + 0.25 * this.thrust);
        j.scale.set(w, w, len * (1 + 0.8 * this.thrust) * (0.96 + 0.04 * Math.sin(this.t * 47)));
        j.material.uniforms.time.value = this.t; j.material.uniforms.k.value = (0.8 + 0.5 * this.thrust) * (this.q.post ? 1 : 0.6);
        if (Math.random() < 0.5 + this.thrust) fx.add.emit({ x: p.x + j.position.x + (Math.random() - 0.5) * r, y: p.y + j.position.y + (Math.random() - 0.5) * r, z: p.z + j.position.z + len * 0.4, vz: -p.speed * 0.6, life: 0.25, s0: r * 0.35, s1: 0, r: 0.5, g: 1, b: 2.4 });
      }
      if (S.craft === 'wreck') { fx.flame(p.x, p.y, p.z + 4, { n: 1, size: 1.6, sp: 2, life: 0.25, vz: -p.speed * 0.8 }); }
      if (Math.random() < (p.boosting ? 1 : 0.4)) fx.add.emit({ x: p.x + (Math.random() - 0.5) * 50, y: p.y + (Math.random() - 0.5) * 30, z: p.z - 80, life: 1.5, s0: 0.25, s1: 0.25, r: 1, g: 1, b: 1, a: 0.5 });
    }
    for (const r of S.rocks) if (r.hit && r.obj && !r.col) r.obj.visible = false;
    const d = this.camD * (this.cam.aspect < 1 ? 1.4 : 1);
    const big = this.camD > 20 ? 1 : 0, pos = _v.set(p.x * 0.85 + big * d * 0.35, p.y * 0.85 + d * (0.28 + big * 0.1), p.z + d), at = _w.set(p.x, p.y + 1, p.z - 30);
    if (this.snap) { this.camPos.copy(pos); this.camAt.copy(at); this.snap = false; }
    const k = 1 - Math.exp(-8 * dt); this.camPos.x = lerp(this.camPos.x, pos.x, k); this.camPos.y = lerp(this.camPos.y, pos.y, k); this.camPos.z = pos.z; this.camAt.lerp(at, k); this.camAt.z = at.z;
    this.fovKick = damp(this.fovKick ?? 0, p.boosting ? 10 : 4, 4, dt);
    this.st.follow(c.position);
  }

  // ---------- events from the simulation
  stain(name, x, z, r, life, a) {
    const geo = decalGeo(name);
    if (geo) this.fx.decal(x, 0.05, z, r, [0.5, 0.5, 0.5], { map: decalMap(), geo, add: false, life, a });
    else this.fx.decal(x, 0.05, z, r, [0, 0, 0], { map: this.fx.blob, add: false, life, a: a * 0.7 });
  }
  handle(e) {
    const fx = this.fx, S = this.sim; if (!S || !this.st) return;
    const fly = S.kind === 'fly', y = e.y ?? (S.human ? 1.2 : 0.5), add = v => this.trauma = Math.min(1, this.trauma + v);
    const organic = !this.L.room && this.L.env !== 'hull';
    switch (e.type) {
      case 'hit':
        if (fly) { fx.burst(e.x + (Math.random() - 0.5) * 8, e.y + (Math.random() - 0.5) * 8, e.z + 5, { n: 6, sp: 20, size: 1.2, grav: 0, c: [2, 3, 5] }); break; }
        fx.burst(e.x, e.e?.F?.h ? 1.2 * e.e.scale : 0.5, e.z, { n: e.heavy ? 18 : e.mine ? 10 : 4, dir: e.a, sp: e.heavy ? 8 : 5, c: e.kind === 'web' ? [2, 2, 2.5] : e.kind === 'assist' ? TEAL : [4, 2.6, 1.2], size: e.heavy ? 0.2 : 0.13 });
        if (e.mine) add(e.heavy ? T.traumaHit * 1.6 : S.weapon.gun ? 0.04 : T.traumaHit); break;
      case 'kill':
        if (e.big) { for (let i = 0; i < 5; i++) fx.explode(e.x + (Math.random() - 0.5) * 20, e.y + (Math.random() - 0.5) * 20, e.z, 8); add(1); this.flashV = 0.6; break; }
        if (e.subdue) { fx.burst(e.x, 0.8, e.z, { n: 20, c: [2, 2.2, 2.6], sp: 4 }); fx.decal(e.x, 0.08, e.z, 1.5, [1.5, 1.5, 1.8], { map: T_.web, life: 6, a: 0.8 }); }
        else { fx.burst(e.x, 0.6, e.z, { n: 26, sp: 8, life: 0.6, size: 0.18 }); fx.puff(e.x, 0.4, e.z, { n: 4, size: 1 }); this.stain(organic ? 'grime' : 'scuff', e.x, e.z, 1.3, 8, 0.8); }
        fx.decal(e.x, 0.1, e.z, 0.5, GOLD, { grow: 4, life: 0.3, a: 0.4 }); if (e.mine) add(T.traumaKill); break;
      case 'hurt': add(T.traumaHurt); this.hurtV = 1; fx.burst(e.x, fly ? e.y : y, e.z, { n: 16, c: [4, 0.6, 0.3], sp: fly ? 20 : 6, size: fly ? 1 : 0.16 }); break;
      case 'shoot':
        if (fly) break;
        if (['pistol', 'nailgun', 'rifle', 'ally'].includes(e.kind)) { const x = e.x + Math.sin(e.a) * 0.9, z = e.z + Math.cos(e.a) * 0.9; fx.add.emit({ x, y: 1.35, z, life: 0.05, s0: 0.7, s1: 0.3, r: 6, g: 4, b: 2 }); if (e.kind !== 'ally') { fx.flash(x, 1.4, z, 0xffb060, 12 * this.opt.flash); this.me.recoil = 1; add(0.05); } }
        break;
      case 'strike': if (e.atk === 'shot') fx.add.emit({ x: e.x + Math.sin(e.a), y: 1.3 * e.e.scale, z: e.z + Math.cos(e.a), life: 0.08, s0: 1.2, s1: 0.4, r: 6, g: 2, b: 1 }); break;
      case 'spark': fx.burst(e.x, e.y, e.z, { n: 5, sp: 3, size: 0.1 }); break;
      case 'slam': fx.decal(e.x, 0.1, e.z, e.r * 0.4, e.foe ? RED : GOLD, { grow: 2.8, life: 0.35, a: 0.6 }); fx.puff(e.x, 0.3, e.z, { n: 8, sp: 4, size: 0.9 }); add(0.25); break;
      case 'blast':
        if (fly) {
          if (e.kind === 'laser') { const src = this.st.boss?.position ?? this.st.laserSrc?.position ?? V3(e.x * 3, e.y + 60, e.z - 400); const beam = (x, w) => { const to = V3(x, e.y, e.z - 3); fx.beam(src, to, w * 0.3, [3.2, 1.3, 1], 0.35); fx.beam(src, to, w, [1.3, 0.12, 0.06], 0.4); }; if (e.wall) for (let i = -3; i <= 3; i++) beam(i * 8, 0.5); else { beam(e.x, 1.2); fx.burst(e.x, e.y, e.z - 3, { n: 24, sp: 18, size: 1.4, grav: 0, c: [4, 1, 0.5], life: 0.5 }); } add(0.2); }
          else if (e.kind === 'rock') fx.explode(e.x, e.y, e.z, 3);
          else fx.puff(e.x, e.y, e.z - 10, { n: 8, c: [0.8, 0.8, 0.85], size: 8, sp: 15, life: 0.8 });
          break;
        }
        if (e.kind === 'bomb') { const c = S.weapon.convert ? [0.45, 0.8, 0.6] : [0.65, 0.45, 0.8]; fx.puff(e.x, 0.6, e.z, { n: 14, c, sp: 5, size: 1.6, life: 1.6, a: 0.35 }); fx.decal(e.x, 0.1, e.z, e.r * 0.5, c.map(v => v * 1.5), { grow: 2, life: 0.5, a: 0.7 }); }
        else if (e.kind === 'flame') { for (let i = 0; i < 8; i++) { const f = i / 7; fx.flame(lerp(e.sx, e.x, 0.15 + f * 1.1), 0.45, lerp(e.sz, e.z, 0.15 + f * 1.1), { n: 2, size: 0.45 + f * 0.7, sp: 1, vy: 1, life: 0.45 + f * 0.3, c: [1.9, 0.65, 0.14] }); } fx.puff(e.x, 0.9, e.z, { n: 3, c: [0.1, 0.08, 0.07], size: 1.1, rise: 1.2, life: 1.6, a: 0.4 }); fx.flash(e.x, 2, e.z, 0xff7020, 18); }
        else if (e.kind === 'spit') { fx.burst(e.x, 0.3, e.z, { n: 20, c: [1.2, 2.5, 0.6], sp: 5 }); fx.decal(e.x, 0.06, e.z, e.r, [1, 1.3, 0.8], { map: T_.web, life: 4, a: 0.7 }); }
        else if (e.kind === 'gunfire') { for (let i = 0; i < 5; i++) { fx.beam(V3(e.x + (i % 2 ? 2 : -2), 1.4, e.z - 15), V3(e.x + (Math.random() - 0.5) * 2, 0.2 + Math.random(), e.z), 0.03, [6, 3, 1], 0.1 + i * 0.04); } fx.burst(e.x, 0.3, e.z, { n: 20, sp: 6 }); fx.flash(e.x, 1, e.z, 0xffa040, 20); add(0.15); }
        else if (e.kind === 'debris') { fx.puff(e.x, 0.5, e.z, { n: 8, sp: 3, size: 1.4 }); add(0.15); }
        else { fx.explode(e.x, 0.5, e.z, 1); this.stain('scorch', e.x, e.z, e.r * 1.3, 14, 0.9); add(0.3); }
        break;
      case 'jump': case 'land': case 'dash': case 'leap':
        if (fly) break; if (organic) fx.puff(e.x, 0.15, e.z, { n: 3, size: 0.5, life: 0.6, a: 0.35 }); else if (e.type === 'dash') fx.burst(e.x, 0.5, e.z, { n: 8, c: [1, 1.5, 2], sp: 2, grav: 0 }); break;
      case 'mote': fx.burst(e.x, 0.6, e.z, { n: 8, c: [0.8, 2.5, 3], sp: 3, grav: 0, size: 0.12 }); break;
      case 'gate': if (fly) fx.burst(e.x, e.y, e.z - 10, { n: 30, c: GOLD, sp: 25, grav: 0, size: 1, life: 0.6 }); else fx.burst(S.p.x, 1, e.z, { n: 24, c: GOLD, sp: 5 }); break;
      case 'task': if (!fly) { fx.burst(e.x, 1, e.z, { n: 30, c: GOLD, sp: 4, grav: -1, life: 1 }); fx.decal(e.x, 0.1, e.z, 1, GOLD, { grow: 4, life: 0.7 }); } break;
      case 'perfect': fx.decal(e.x, fly ? e.y : 0.1, e.z, fly ? 3 : 0.8, TEAL, { grow: 4, life: 0.5, face: fly }); break;
      case 'pluck': if (e.e) { fx.beam(V3(e.x, 0.3, e.z), V3(e.e.x, 0.3, e.e.z), 0.015, e.perfect ? [2, 1.8, 1] : [1, 1.4, 1.6], 0.4); fx.decal(e.x, 0.1, e.z, 0.5, TEAL, { grow: 6, life: 0.6, a: 0.5 }); } break;
      case 'bluff': fx.puff(e.x, 0.6, e.z, { n: 10, c: [0.5, 0.8, 0.9], sp: 3, size: 1.5, life: 1.5 }); break;
      case 'convert': fx.burst(e.x, 0.6, e.z, { n: 16, c: [0.5, 3, 1.5], sp: 3, grav: -2, life: 0.8 }); break;
      case 'spawn': fx.puff(e.x, 0.3, e.z, { n: 3, size: 0.8 }); break;
      case 'caught': this.snap = true; this.hurtV = 1; break;
      case 'lose': if (fly) fx.explode(S.p.x, S.p.y, S.p.z, 3); add(0.6); break;
    }
  }

  // ---------- other players
  setPeers(list_) {
    if (!this.st || (this.mode !== 'ground' && this.mode !== 'fly')) return;
    const seen = new Set();
    for (const p of list_) {
      seen.add(p.id); let o = this.peers.get(p.id);
      if (!o) {
        let a;
        if (this.mode === 'fly') { a = { root: new THREE.Group(), dispose() {}, update() {} }; const [n, s] = CRAFT_VIEW[this.sim.craft]; if (n) { const m = this.st.kit.mesh(n); m.scale.setScalar(s * 0.8); m.rotation.y = Math.PI; a.root.add(m); } else { const c = new Creature('portia_lo', { scale: 3, wear: ['astro'] }); c.want.air = 1; c.root.rotation.y = Math.PI; a.root.add(c.root); a.update = dt => c.update(dt); } this.st.scene.add(a.root); a.h = 4; }
        else { a = this.actor(this.pov, { armed: this.sim.mode === 'fight' && this.sim.human }); a.setFlash(0.35, 0x30c0ff); }
        const tag = this.marker(TEAL, this.mode === 'fly' ? 3 : 0.7, 0.01); tag.userData.beam.visible = false; tag.userData.gem.scale.set(0.6, 0.9, 0.6);
        o = { a, tag, x: p.x, y: p.y, z: p.z, yaw: p.yaw }; this.peers.set(p.id, o);
      }
      Object.assign(o, { tx: p.x, ty: p.y, tz: p.z, tyaw: p.yaw, name: p.name });
    }
    for (const [id, o] of this.peers) if (!seen.has(id)) { o.a.root.removeFromParent(); o.tag.removeFromParent(); o.a.dispose(); const i = this.actors.indexOf(o.a); if (i >= 0) this.actors.splice(i, 1); this.peers.delete(id); }
  }
  updatePeers(dt) {
    for (const o of this.peers.values()) {
      const k = 1 - Math.exp(-1000 / T.interpMs * dt);
      if (Math.hypot(o.tx - o.x, o.tz - o.z) > 200) { o.x = o.tx; o.y = o.ty; o.z = o.tz; }
      o.x = lerp(o.x, o.tx, k); o.y = lerp(o.y, o.ty, k); o.z = lerp(o.z, o.tz, k); o.yaw = turn(o.yaw, o.tyaw, 10, dt);
      this.place(o.a, o.x, o.y, o.z, this.mode === 'fly' ? 0 : o.yaw); o.a.update(dt);
      o.tag.position.set(o.x, this.mode === 'fly' ? o.y : 0, o.z); o.tag.userData.gem.position.y = o.a.h + 0.8 + (this.mode === 'fly' ? 0 : o.y);
    }
  }

  // ---------- frame
  ambience(dt) {
    const st = this.st, fx = this.fx, A = st.ambient, c = this.camAt;
    if (A && dt > 0) {
      this.acc = (this.acc ?? 0) + A.n * dt * 2 * this.q.density;
      const R = this.L.room ? 5 : 14;
      while (this.acc > 1) { this.acc--; fx.add.emit({ x: c.x + (Math.random() - 0.5) * R * 2, y: Math.random() * R * 0.5 + 0.2, z: c.z + (Math.random() - 0.5) * R * 2, vx: (Math.random() - 0.5) * 0.6, vy: (A.rise ?? 0.05) + (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.6, life: 5, s0: A.size, s1: A.size, r: A.c[0], g: A.c[1], b: A.c[2], fin: 0.3 }); }
    }
    for (const e of st.emitters) {
      if (dt <= 0 || Math.abs(e.z - this.cam.position.z) > (e.s > 5 ? 500 : 80)) continue;
      e.acc = (e.acc ?? Math.random()) + dt * (e.s > 5 ? 6 : 14);
      while (e.acc > 1) { e.acc--; fx.flame(e.x + (Math.random() - 0.5) * e.s * 0.6, e.y + e.s * 0.3, e.z + (Math.random() - 0.5) * e.s * 0.6, { n: 1, size: e.s * 1.2, grow: 0.8, sp: e.s * 0.4, vy: e.s * 2.6, life: 0.9, c: [2.3, 0.8, 0.18] }); if (Math.random() < 0.3) fx.puff(e.x, e.y + e.s * 2, e.z, { n: 1, c: [0.08, 0.07, 0.07], size: e.s * 1.5, rise: e.s * 2, life: 3.5, a: 0.5, sp: e.s * 0.4 }); }
    }
    if (st.lasers && Math.random() < dt * 1.5) { const n = st.lasers[Math.floor(Math.random() * st.lasers.length)]; fx.beam(V3(-250, 80, -600), n, 1.5, [6, 0.8, 0.4], 0.4); fx.explode(n.x, n.y, n.z, 6); }
  }

  render(dt, raw = dt) {
    if (!this.st) return;
    this.t += dt; this.time += raw; U.time.value = this.time;
    const st = this.st, look = this.gfx.look;
    if (this.mode === 'ground') { this.updateGround(dt); this.groundCam(raw); }
    else if (this.mode === 'fly') this.updateFly(dt);
    else if (this.mode === 'talk') {
      for (const a of Object.values(this.cast)) {
        const tgt = this.speaker && this.speaker !== a ? this.speaker : a === this.speaker ? Object.values(this.cast).find(o => o !== a) : null;
        let want = a.home; if (tgt) { const d = wrap(Math.atan2(tgt.root.position.x - a.root.position.x, tgt.root.position.z - a.root.position.z) - a.home); want = a.home + clamp(d, -0.7, 0.7); }
        if (!a.want.dead && !a.fixed) a.root.rotation.y = turn(a.root.rotation.y, want, 3, dt);
        a.update(dt);
      }
      this.fovKick = 0;
      const m = this.opt.motion; this.goalPos.x += Math.sin(this.t * 0.15) * 0.05 * dt * 4 * m * (this.talkH + 0.5); this.goalPos.lerp(this.goalAt, 0.006 * dt * m);
      this.clampCam(this.goalPos);
      const k = 1 - Math.exp(-2.5 * raw); this.camPos.lerp(this.goalPos, k); this.camAt.lerp(this.goalAt, k);
      st.follow(_v.set(st.stage.x, 0, st.stage.z));
    } else {
      const s = st.shot; this.cine += dt / 40; const u = smooth(Math.min(1, this.cine)) * 0.8 + this.cine * 0.2, a = lerp(s.a0, s.a1, u), r = s.r * (this.cam.aspect < 1 ? 1.5 : 1) * (1.1 - u * 0.15);
      this.camAt.copy(s.c); this.camPos.set(s.c.x + Math.sin(a) * r, s.c.y + r * s.h, s.c.z + Math.cos(a) * r); this.fovKick = -10;
      st.follow(s.c);
    }
    if (this.override) this.override(this, dt);
    this.updateCrowd(dt); this.updatePeers(dt);
    if (this.contacts) this.castContacts();
    this.cam.position.copy(this.camPos); this.cam.up.set(0, 1, 0); this.cam.lookAt(this.camAt);
    this.trauma = Math.max(0, this.trauma - T.traumaDecay * raw);
    const sh = this.trauma * this.trauma * this.opt.shake;
    if (sh > 0.001) { const t = this.time * 40, k = T.shakeU * sh * (this.mode === 'fly' ? 4 : 1); this.cam.position.x += Math.sin(t) * k; this.cam.position.y += Math.sin(t * 1.3 + 1) * k; this.cam.rotateZ(Math.sin(t * 0.7) * 0.03 * sh); }
    const fov = (this.cam.aspect < 1 ? T.fovDeg + 12 : T.fovDeg) + (this.fovKick ?? 0) * this.opt.motion - (this.mode === 'talk' ? 12 : 0);
    // On upright screens the puzzle board covers the lower half, so the scene is framed above it.
    const lift = this.sim?.kind === 'puzzle' && this.cam.aspect <= 1 && innerHeight > 500 ? 0.22 : 0;
    if (Math.abs(fov - this.cam.fov) > 0.01 || lift !== this.lift) {
      this.cam.fov = fov; this.lift = lift;
      if (lift) this.cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * lift, innerWidth, innerHeight); else this.cam.clearViewOffset();
      this.cam.updateProjectionMatrix();
    }
    this.cam.updateMatrixWorld();
    st.update(dt, this.t, this.cam, this.fx);
    this.ambience(dt);
    this.fx.setScale(this.gfx.H, this.cam.fov); this.fx.update(dt);
    this.hurtV = Math.max(0, this.hurtV - raw * 2); this.flashV = Math.max(0, (this.flashV ?? 0) - raw * 1.5);
    const low = this.sim?.p && this.sim.state === 'play' && this.sim.p.hp < 30 ? 0.25 + Math.sin(this.time * 5) * 0.1 : 0;
    look.hurt = Math.max(this.hurtV * 0.8, low) * (0.3 + 0.7 * this.opt.flash); look.flash = this.flashV * this.opt.flash;
    look.focus = this.camPos.distanceTo(this.camAt);
    look.far = this.q.dof > 1 && (this.mode === 'ground' || this.mode === 'cine') ? 0.4 : 0; // in play only the far distance softens
    shed(this.gfx.dyn); this.gfx.render(st.scene, this.cam, this.time);
  }

  // Soft contact shadows under everyone standing on the ground.
  castContacts() {
    const C = this.contacts, st = this.st; C.begin();
    for (const a of this.actors) {
      if (!a.root.visible || !a.root.parent) continue;
      const p = a.root.position, g = st.ground(p.x, p.z), up = Math.max(0, p.y - g); if (up > 4) continue;
      const k = 1 / (1 + up * 1.5), s = a.scale * (1 + up * 0.2), yaw = a.root.rotation.y;
      if (a.human) { const lie = a.want.lie || a.deadT > 0.5; C.add(p.x, g, p.z, (lie ? 0.6 : 0.5) * s, (lie ? 1.1 : 0.45) * s, yaw, k); }
      else C.add(p.x, g, p.z, 0.75 * s, 0.95 * s, yaw, k);
    }
    C.end();
  }

  // Heading from the player to the ground point under a screen position.
  aimFrom(sx, sy) {
    const p = this.sim.p; _v.set(sx / innerWidth * 2 - 1, -(sy / innerHeight) * 2 + 1, 0.5).unproject(this.cam).sub(this.cam.position).normalize();
    if (_v.y > -0.02) return undefined; const t = (1 - this.cam.position.y) / _v.y; _w.copy(this.cam.position).addScaledVector(_v, t);
    return Math.atan2(_w.x - p.x, _w.z - p.z);
  }
  project(x, y, z) { _v.set(x, y, z).project(this.cam); return { x: (_v.x * 0.5 + 0.5) * innerWidth, y: (-_v.y * 0.5 + 0.5) * innerHeight, vis: _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 }; }
}
