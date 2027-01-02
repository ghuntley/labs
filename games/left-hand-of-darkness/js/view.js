// Draws the simulation: scenery, people, gear, effects and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX, Tracks } from './gfx/fx.js';
import { Stage, loadRelief, pit } from './gfx/stage.js';
import { Figure, loadBody, loadClips, trimBodies, POSES, LIB, look as actorLook } from './gfx/actors.js';
import { model, instance, trimModels } from './gfx/kit.js';
import { sweep } from './gfx/assets.js';
import { Shades } from './gfx/dressing.js';
import { U } from './gfx/materials.js';
import { dress, DYES, peerLook, roadBody } from './cast.js';
import { T } from './tuning.js';
import { ROAD } from './journey.js';
import { clamp, lerp, damp, turn, wrap, dist2, smooth, rng } from './util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const at = (a, h = 0) => V3(a.x, a.y + h, a.z);
const GEAR = { ski: ['ski', 'pole'], orbs: ['orb'], gossiwor: ['gossiwor'], gun: ['gun'], knife: ['knife'], burden: ['burden'], bundle: ['bundle'], planks: ['plankLoad'], bedroll: ['bedroll'], blanket: ['blanket'], banner: ['standardHand'], skiLever: ['ski'] };
const LOW = { ground: 0.5, lotus: 0.48, kneel: 0.68, seated: 0.72, table: 0.72, lie: 0.2, crawl: 0.4, wade: 0.85, hang: 0.92, row: 0.6, ski: 0.85 };
const CROWD = ['folk', 'folk2', 'folk3', 'youth'];
const tmp = V3(), tmp2 = V3();
export const ready = loadRelief;

export class View {
  constructor(canvas, level) {
    this.R = new Renderer(canvas, level);
    this.fx = new FX(this.R); this.st = new Stage(this.R, this.fx);
    this.opts = { shake: 1, flash: 1, motion: 1 };
    this.B = {}; this.K = {}; this.figs = new Map(); this.objs = new Map(); this.crowd = []; this.peerFigs = new Map(); this.peers = [];
    this.yaw = Math.PI; this.pitch = 0.18; this.zoom = 1; this.lookT = 9; this.time = 0; this.fade = 1; this.trauma = 0; this.hurtV = 0; this.flashV = 0; this.shiftV = 0; this.coldV = 0; this.dof = 0; this.dofAt = 5; this.fov = 55;
    this.camPos = V3(); this.camAt = V3(); this.focus = V3(); this.voice = null; this.n = 0;
    this.ropeMat = new THREE.MeshStandardMaterial({ color: 0x4a3828, roughness: 1 });
    this.ropeGeo = new THREE.CylinderGeometry(0.015, 0.015, 1, 5).translate(0, 0.5, 0).rotateX(Math.PI / 2);
  }
  resize(w, h, dpr) { this.w = w; this.h = h; this.R.resize(w, h, dpr); }
  setQuality(q) { this.R.setQuality(q); this.fx.k = this.R.q.fx; }
  get crowdMax() { return { min: 4, low: 8, medium: 14, high: 22, ultra: 32 }[this.R.level] || 10; }

  // ---------------------------------------------------------------- loading
  needs(g) {
    const bodies = new Set(), models = new Set();
    const body = (w, b) => bodies.add(dress(w, b, g.ch).body);
    for (const a of g.actors) body(a.who, a.body);
    const walk = steps => { for (const s of steps) {
      if (s.t === 'explore') s.spots.forEach(p => walk(p.steps));
      if (s.t === 'do' && s.c === 'prop') models.add('ansibleCase');
      if (s.t === 'do' && s.c === 'pose') models.add('burden');
      if (s.t !== 'play') continue;
      if (s.mate) body(s.mate, roadBody(s.mate, g.ch));
      if (s.k === 'trek') { ['sledge', 'sledgeBare', 'sledgeOld', 'burden', 'supplies', 'tent', 'snowWall'].forEach(m => models.add(m)); ['hearthman', 'hearthman2', 'warder', 'hode', 'raider', 'edondurath', 'mavriva', 'trekker', 'villager', 'villager2', 'refugee'].forEach(w => { if (s.chase || s.course === 'esagel') body(w); }); }
      if (s.k === 'ski') ['ski', 'pole', 'marker', 'sledge'].forEach(m => models.add(m));
      if (s.course === 'border') { models.add('gun'); body('guard'); }
      if (s.skin === 'ice') models.add('ski');
      if (s.k === 'drive') models.add(s.car ? 'car' : 'landboat');
      if (s.k === 'row') { models.add('rowboat'); models.add('oar'); }
      if (s.k === 'march') { ['orb', 'gossiwor', 'gun', 'litter', 'standardHand'].forEach(m => models.add(m)); CROWD.forEach(b => bodies.add(b)); ['estraven', 'tibe', 'guard', 'goss', 'villager', 'villager2'].forEach(w => body(w)); bodies.add('argaven'); }
      if (s.k === 'sneak') ['watcher', 'villager2', 'guard'].forEach(w => body(w));
      if (s.k === 'duel') { models.add('knife'); ['folk3', 'folk', 'guard'].forEach(b => bodies.add(b)); }
      if (s.coop) { bodies.add('trekker'); models.add('sledge'); }
    } };
    walk(g.scene.steps);
    if (g.actors.some(a => a.pose === 'lie') && g.L.indoor) models.add(g.L.id === 'tent' || g.L.id === 'hut' ? 'bedroll' : 'blanket');
    for (const a of g.actors) if (a.pose === 'carry') models.add(g.L.id === 'farm' ? 'plankLoad' : 'bundle');
    if (g.L.crowd.length) { CROWD.forEach(b => bodies.add(b)); for (const c of g.L.crowd) if (c.body) bodies.add(c.body); }
    bodies.add('trekker');
    return { bodies: [...bodies], models: [...models] };
  }
  async preload(g) {
    const { bodies, models } = this.needs(g);
    await Promise.all([loadClips(), loadRelief(), ...bodies.map(async b => { this.B[b] = await loadBody(b); }), ...models.map(async m => { this.K[m] = await model(m); }),
      ...[...new Set(g.L.items.filter(i => !i.prim).map(i => i.m))].map(m => model(m))]);
  }
  async load(g) {
    this.clear();
    if (this.lean) { sweep(3); trimModels(3, 12e6); for (const n of trimBodies(3, 10)) { delete this.B[n]; delete this.B['?' + n]; } }
    await this.preload(g);
    if (!await this.st.build(g.L, g.mood)) return false;
    this.g = g; this.L = g.L; this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.shades = this.R.q.tier && !g.L.void && !(g.L.course?.C.sea) && g.mood !== 'unshadow' ? new Shades(this.root, 64, g.L.indoor ? 1 : 0.85) : null;
    this.yaw = g.p.yaw; this.pitch = 0.2; this.snap = true; this.shot = null; this.n = 0; this.orbit = 0; this.landT = g.stage.land ? 99 : 0; this.comeH = null; this.keyT = g.stage.keystone ? 99 : 0; this.dark = 0;
    this.baseCold = this.R.post.grade.uCold.value.x;
    const r = rng(g.L.seed);
    const list = g.L.room?.seats ? g.L.crowd.slice(0, this.crowdMax) : g.L.crowd.slice().sort((a, b) => Math.hypot(a.x - g.p.x, a.z - g.p.z) - Math.hypot(b.x - g.p.x, b.z - g.p.z)).slice(0, this.crowdMax);
    for (const c of list) {
      const f = new Figure(this.B[c.body || r.pick(CROWD)], { dye: c.dye ?? r.pick(DYES), shadow: this.R.q.detail > 0 });
      f.root.position.set(c.x, c.y ?? g.L.floorAt(c.x, c.z), c.z); f.root.rotation.y = c.yaw; this.root.add(f.root);
      const o = { f, x: c.x, z: c.z, hx: c.x, hz: c.z, yaw: c.yaw, walk: c.walk, tx: c.x, tz: c.z, wait: r() * 4, clip: c.clip || (c.walk ? null : r.pick(['stand', 'listen', 'clap', 'think', 'stand'])) };
      if (c.body === 'guard') o.clip = 'stand';
      if (o.clip === 'seated' && f.def.female) o.clip = 'seatedF';
      o.still = !!c.keep;
      f.update(0.1, { clip: o.clip, far: true }); this.crowd.push(o);
    }
    return true;
  }
  clear() {
    for (const f of this.figs.values()) f.dispose();
    for (const c of this.crowd) c.f.dispose();
    for (const f of this.peerFigs.values()) f.dispose();
    for (const o of this.objs.values()) o.userData.tracks?.dispose();
    this.plume?.material.dispose(); this.plume = null;
    this.figs.clear(); this.objs.clear(); this.boatLight = null; this.pit = this.line = null; this.peerFigs.clear(); this.crowd = [];
    if (this.shades) { this.shades.g.dispose(); this.shades.mesh.material.dispose(); this.shades = null; }
    this.root?.removeFromParent(); this.root = null; this.g = null; this.st.clear();
  }

  // ---------------------------------------------------------------- figures and props
  prop(m, parent = this.root) { const o = this.K[m] ? instance(this.K[m]) : new THREE.Group(); parent.add(o); return o; }
  figFor(a) {
    let f = this.figs.get(a.id);
    if (f) return f;
    const d = dress(a.who, a.body, this.g.ch); if (a.dye !== undefined) d.dye = a.dye;
    const def = this.B[d.body];
    if (!def) { if (!this.B['?' + d.body]) { this.B['?' + d.body] = 1; loadBody(d.body).then(b => { this.B[d.body] = b; }).catch(() => {}); } return null; }
    f = new Figure(def, d); f.glow0 = d.glow || 0; f.breathT = Math.random() * 3;
    this.root.add(f.root); this.figs.set(a.id, f);
    return f;
  }
  gear(f, kind) {
    if (f.gearKind === kind) return;
    for (const o of f.gear || []) o.removeFromParent();
    f.gearKind = kind; f.gear = [];
    const add = (m, parent) => { const o = this.prop(m, parent || f.root); f.gear.push(o); return o; };
    const h = f.height;
    if (kind === 'ski') { add('ski'); add('ski'); add('pole'); add('pole'); }
    else if (kind === 'orbs') { add('orb'); add('orb'); add('orb'); }
    else if (kind === 'gossiwor') { const o = add('gossiwor'); o.position.set(0, h * 0.9, 0.12); o.rotation.x = 0.1; }
    else if (kind === 'gun') { const o = add('gun'); o.position.set(-0.22, h * 0.62, 0.12); o.rotation.x = 0.12; }
    else if (kind === 'banner') { const o = add('standardHand'); o.position.set(-0.25, h * 0.6, 0.3); }
    else if (kind === 'skiLever') { const o = add('ski'); o.position.set(0, h * 0.62, 0.75); o.rotation.y = Math.PI / 2; }
    else if (kind === 'knife') { const o = add('knife', f.bone('handR')); o.position.set(-0.08, -0.02, 0.02); o.rotation.x = Math.PI / 2; o.scale.setScalar(1.3); }
    else if (kind === 'burden') { const o = add('burden'); o.position.set(-0.2, h * 0.93, 0); }
    else if (kind === 'bundle') { const o = add('bundle'); o.position.set(0, h * 0.62, 0.32); }
    else if (kind === 'bedroll' || kind === 'blanket') { const o = add(kind); o.scale.setScalar(h / 1.8); o.position.y = -0.02; }
    else if (kind === 'planks') { const o = add('plankLoad'); o.position.set(0, h * 0.6, 0.38); o.rotation.y = Math.PI / 2; }
  }
  moveGear(f, a) {
    const G = f.gear; if (!G?.length) return;
    if (f.gearKind === 'ski') {
      f.root.updateMatrixWorld(true);
      // skis lie along the slope, and poles sweep back far enough to clear the snow
      const H = this.L.height, fx = Math.sin(a.yaw) * 0.9, fz = Math.cos(a.yaw) * 0.9;
      const pitch = clamp(-Math.atan2(H(a.x + fx, a.z + fz) - H(a.x - fx, a.z - fz), 1.8), -0.5, 0.5);
      ['L', 'R'].forEach((s, i) => {
        f.root.worldToLocal(f.worldOf('ft' + s, tmp)); G[i].position.set(tmp.x, 0.01 - Math.tan(pitch) * (tmp.z + 0.1), tmp.z + 0.1); G[i].rotation.x = pitch;
        f.root.worldToLocal(f.worldOf('hand' + s, tmp2)); G[i + 2].position.copy(tmp2);
        G[i + 2].rotation.set(Math.max(0.55 + pitch, Math.acos(clamp(tmp2.y / 1.25, 0, 1)) + pitch), 0, (i ? -1 : 1) * 0.2);
      });
    } else if (f.gearKind === 'gun' && a.pose === 'aim') { G[0].position.set(-0.12, f.height * 0.8, 0.35); G[0].rotation.set(Math.PI / 2, 0, 0); }
    else if (f.gearKind === 'orbs') G.forEach((o, i) => { const t = (this.time * 1.6 + i / 3) % 1, u = t * 2 % 1, s = t < 0.5 ? 1 : -1; o.position.set(s * (0.25 - u * 0.5), f.height * 0.7 + Math.sin(u * Math.PI) * 0.9, 0.4); });
  }

  animate(f, a, dt, g) {
    const line = g.talk?.l || g.bark, talking = !!line && !line.n && !line.fx && line.w === a.who && (g.talk ? g.speaker === a : true);
    const s = f.s ||= {};
    s.speed = a.speed; s.clip = null; s.pose = null; s.k = a.k || 0; s.ph = a.ph; s.act = a.act; s.actT = a.actT; s.slow = a.slow; s.key = a.key; s.move = a.move; s.wind = a.wind; s.combat = a.combat; s.crouch = a.crouch;
    s.talk = talking && !(g.talk && g.talk.t > g.talk.dur); s.emo = talking ? line.e : a.emo || (g.parley && g.parley.s.with === a.who ? 'calm' : null);
    s.voice = s.talk && this.voice ? this.voice() : undefined; s.look = 0; s.pitch = 0; s.shut = false; s.walk = null;
    if (a.pose) {
      if (POSES[a.pose]) s.pose = a.pose;
      else if (a.pose === 'table' && s.talk) s.clip = 'tableSay';
      else if (a.pose === 'seated' && f.def.female) s.clip = 'seatedF';
      else if (LIB.clips[a.pose]) s.clip = a.pose;
      if (a.pose === 'lie') {
        s.shut = !talking && !a.me;
        const o = g.actors.find(b => b !== a && !b.hidden && dist2(a, b) < 4);
        if (o && !s.shut) s.k = clamp(wrap(Math.atan2(o.x - a.x, o.z - a.z) - a.yaw) * 2, -2.4, 2.4);
      }
      if (s.pose === 'ground' || s.pose === 'kneel') s.k = s.talk ? 0.5 : a.k || 0;
    }
    if (a.me && g.mode?.tired) s.walk = 'trudge';
    else if (a.pose === 'haul' || a.pose === 'shove') { s.walk = 'walk'; s.speed = a.speed * T.haulGait; }
    s.air = a.pose === 'ski' && a.me ? clamp((g.mode?.hop || 0) / 0.7, 0, 1) : 0;
    // eyes on whoever is speaking
    const other = g.talk ? (a === g.speaker ? this.shot?.other : g.speaker) : g.choice && a !== g.p ? g.p : null;
    if (other && other !== a && !a.act && a.pose !== 'lie' && a.speed < 0.5) {
      const rel = wrap(Math.atan2(other.x - a.x, other.z - a.z) - a.yaw);
      s.look = clamp(rel, -1.1, 1.1);
    }
    const d = Math.hypot(a.x - this.camPos.x, a.z - this.camPos.z);
    s.far = d > 14;
    f.acc = (f.acc || 0) + dt;
    if (d > 45 && f.init && (f.skip = ((f.skip || 0) + 1) % 3)) return;
    f.update(f.acc, s); f.acc = 0;
    f.u.uFx.value.w = damp(f.u.uFx.value.w, f.glow0 + (a.glow || 0) * 1.2, 3, dt);
    if (g.L.snowy && d < 12 && this.R.q.fx > 0.4 && (f.breathT -= dt * (1 + a.speed * 0.3)) < 0) {
      f.breathT = 2.5 + Math.random() * 1.5; f.worldOf('head', tmp); tmp2.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)); tmp.addScaledVector(tmp2, 0.15); this.fx.breath(tmp, tmp2);
    }
  }

  objFor(pr) {
    let o = this.objs.get(pr);
    if (!o) {
      o = this.prop(pr.m); this.objs.set(pr, o); o.rotation.order = 'YXZ';
      if (pr.tracks && this.L.snowy) o.userData.tracks = new Tracks(this.root, 0.35, 0.06);
      if (pr.oars) o.userData.oars = [1, -1].map(s => { const piv = new THREE.Group(); piv.position.set(s * 0.72, 0.62, 0); o.add(piv); const oar = this.prop('oar', piv); if (s < 0) oar.rotation.y = Math.PI; piv.userData.s = s; return piv; });
    }
    return o;
  }
  // A sledge whose traces have come away.
  loose(o, on) {
    o.userData.loose = on;
    o.userData.model?.parts.forEach((pt, i) => {
      const c = o.children[i]; if (pt.name !== 'leather') return;
      if (!on) { c.geometry = pt.geo; return; }
      if (!pt.cut) {
        const P = pt.geo.attributes.position, I = pt.geo.index.array, keep = [];
        for (let k = 0; k < I.length; k += 3) if (Math.max(P.getZ(I[k]), P.getZ(I[k + 1]), P.getZ(I[k + 2])) < 1.5) keep.push(I[k], I[k + 1], I[k + 2]);
        pt.cut = new THREE.BufferGeometry(); for (const n in pt.geo.attributes) pt.cut.setAttribute(n, pt.geo.attributes[n]); pt.cut.setIndex(keep);
      }
      c.geometry = pt.cut;
    });
  }
  // Traces from the nose of a sledge to either hip of whoever hauls it; with no one, they fall slack.
  traces(o, f, nose = 1.4) {
    const R = o.userData.traces ||= [0, 1].map(() => { const r = new THREE.Mesh(this.ropeGeo, this.ropeMat); this.root.add(r); return r; });
    for (const r of R) r.visible = !!f && o.visible;
    if (!f || !o.visible) return;
    o.updateMatrixWorld(); f.root.updateMatrixWorld(true); f.worldOf('hips', tmp);
    const yaw = f.root.rotation.y, sx = Math.cos(yaw) * 0.17, sz = -Math.sin(yaw) * 0.17;
    R.forEach((r, i) => {
      const k = i ? -1 : 1;
      o.localToWorld(r.position.set(k * 0.3, 0.3, nose)); tmp2.set(tmp.x + sx * k, tmp.y + 0.04, tmp.z + sz * k);
      r.lookAt(tmp2); r.scale.set(0.75, 0.75, Math.max(0.01, r.position.distanceTo(tmp2)));
    });
  }
  tilt(o, x, z, yaw, len = 1.2) {
    const L = this.L, fx = Math.sin(yaw) * len, fz = Math.cos(yaw) * len;
    o.rotation.y = yaw; o.rotation.x = L.water && L.course ? 0 : -Math.atan2(L.height(x + fx, z + fz) - L.height(x - fx, z - fz), len * 2);
  }

  place(dt) {
    const g = this.g, L = this.L, m = g.mode || g.after, live = new Set();
    const thin = this.crowdMax < 10;
    g.actors.forEach((a, i) => {
      if (a.hidden) { const f = this.figs.get(a.id); if (f) { f.root.visible = false; live.add(a.id); } return; }
      if (thin && (a.role === 'crowd' || (a.role === 'parade' && i % 2 && a.gear))) return;
      const f = this.figFor(a); if (!f) return; live.add(a.id);
      f.root.visible = !(a.me && this.hideHero);
      f.root.position.set(a.x, a.y - (m?.fall > 0 && a.me ? Math.min(2.5, (T.fallS - m.fall) * 6) : 0), a.z);
      f.root.rotation.set(0, a.yaw, a.pose === 'ski' ? (a.k || 0) * 0.25 : 0, 'YXZ');
      this.gear(f, a.gear || (a.pose === 'wade' ? 'skiLever' : null) || (a.pose === 'carry' ? (L.id === 'farm' ? 'planks' : 'bundle') : a.pose === 'lie' && L.indoor ? (L.id === 'tent' || L.id === 'hut' ? 'bedroll' : 'blanket') : null));
      this.animate(f, a, dt, g); this.moveGear(f, a);
    });
    for (const [id, f] of this.figs) if (!live.has(id)) { f.dispose(); this.figs.delete(id); }

    const props = [...g.props, ...(m?.props || [])];
    if (g.mode && g.after && g.mode !== g.after) props.push(...g.after.props);
    for (const pr of props) {
      const o = this.objFor(pr); o.visible = !pr.hide; if (pr.hide) { if (o.userData.traces) this.traces(o, null); continue; } o.position.set(pr.x, pr.y, pr.z); this.tilt(o, pr.x, pr.z, pr.yaw, pr.m === 'landboat' ? 4 : 1.3);
      if (pr.loose) { const S = L.surface || L.height; o.rotation.x = (pr.tilt || 0) - Math.atan2(S(pr.x, pr.z - 1.3) - S(pr.x, pr.z + 1.3), 2.6); }
      else if (pr.tilt) o.rotation.x += pr.tilt;
      const hitched = pr.tow || (m?.sl === pr && !pr.loose && (pr.rope || pr.m === 'sledge'));
      const cut = !!pr.loose || (!!hitched && pr.m === 'sledge');
      if (cut !== !!o.userData.loose) this.loose(o, cut);
      o.userData.tracks?.add(pr.x, pr.z, pr.yaw, L.height);
      if (hitched || o.userData.traces) {
        const who = pr.tow || g.p, f = hitched && !who.hidden && (who.pose === 'haul' || who.pose === 'brace') ? this.figs.get(who.id) : null;
        this.traces(o, f, pr.m === 'sledgeOld' ? 1.2 : 1.4);
      }
      if (m?.sl === pr && m.mate?.pose === 'shove' && !m.mate.hidden && !m.lost) {
        const f = this.figs.get(m.mate.id);
        if (f && Math.hypot(pr.x - this.camPos.x, pr.z - this.camPos.z) < 40) { o.updateMatrixWorld(); f.reach('L', o.localToWorld(V3(0.22, 0.97, -1.64))); f.reach('R', o.localToWorld(V3(-0.22, 0.97, -1.64))); }
      }
      if (o.userData.oars) {
        if (!this.boatLight || this.R.lights !== this.boatLight) this.R.setLights(this.boatLight = [{ pos: V3(), color: 0xa8c0ff, i: 10, range: 14 }, ...this.R.lights]);
        this.boatLight[0].pos.set(pr.x + 2, 4, pr.z + 1);
        const ph = (g.p.ph || 0) * 6.283; o.position.y += Math.sin(this.time * 1.7) * 0.05; o.rotation.z = Math.sin(this.time * 1.3) * 0.04; o.rotation.x = Math.sin(this.time * 1.1) * 0.03;
        for (const piv of o.userData.oars) { const s = piv.userData.s; piv.rotation.set(0, s * Math.sin(ph) * 0.6, -s * (0.22 + Math.cos(ph) * 0.12)); }
      }
      if (pr.m === 'litter') o.position.y += Math.abs(Math.sin(this.time * 5)) * 0.04;
    }
    for (const [pr, o] of this.objs) if (!props.includes(pr) && !pr.keep) { o.visible = false; if (o.userData.traces) this.traces(o, null); }

    // things to find along the way
    if (m && ROAD.has(m.k)) {
      for (const it of m.items) {
        if (!it.prop) { it.prop = { m: it.kind === 'shelter' ? 'snowWall' : 'supplies', keep: true }; const o = this.objFor(it.prop); o.position.set(it.x, it.y, it.z); o.scale.setScalar(it.kind === 'shelter' ? 1.6 : 1.5); }
        const o = this.objs.get(it.prop); o.visible = !it.got; o.position.x = it.x; o.position.z = it.z;
        if (!it.got && Math.abs(it.d - m.d) < 90 && g.mode === m) {
          this.fx.decal('i' + it.i, it.x, it.y, it.z, it.kind === 'shelter' ? T.shelterM * 0.8 : 1.8, 0, it.kind === 'shelter' ? 0xffa040 : 0x60c0ff, 2);
          if (Math.random() < dt * 8) this.fx.emit(it.x + (Math.random() - 0.5) * 2, it.y + 0.3, it.z + (Math.random() - 0.5) * 2, { color: it.kind === 'shelter' ? 0xffa040 : 0x80c8ff, i: 3, vy: 1.5, life: 1.5, s0: 0.08, s1: 0 });
        }
      }
      for (const gt of m.gates) {
        if (gt.check) continue;
        if (!gt.prop) { gt.prop = { m: 'marker', keep: true }; const o = this.objFor(gt.prop); o.position.set(gt.x - T.gateM, L.height(gt.x - T.gateM, gt.z), gt.z); o.scale.setScalar(1.6); const b = this.prop('marker'); b.position.set(gt.x + T.gateM, L.height(gt.x + T.gateM, gt.z), gt.z); b.scale.setScalar(1.6); }
      }
      for (const hz of m.hazards) if (!hz.hit) {
        this.fx.decal('h' + hz.id, hz.x, hz.y + 0.1, hz.z, hz.r, hz.t / hz.warn, 0xff4020, 0);
        const u = 1 - hz.t / hz.warn; this.fx.emit(hz.x + u * (hz.rock ? 14 : 6), hz.y + u * 22, hz.z, { color: hz.rock ? 0x403830 : 0xff7020, soft: !!hz.rock, k: hz.rock ? 1 : 0, i: 5, life: 0.12, s0: 0.9, s1: 0.5 });
      }
      if (m.k === 'march' && g.mode === m && m !== g.idle) this.fx.decal('slot', m.slotOff, 0, -m.slot, T.marchZoneM * 0.6, 0, m.keep ? 0x80e0a0 : 0xffc060, 2);
      if (m.k === 'ski' && m.v > 6 && Math.random() < dt * 30 * this.fx.k) this.fx.emit(g.p.x, g.p.y + 0.1, g.p.z, { soft: true, k: 1, color: 0xe8eef8, a: 0.35, vx: -m.steer * 3 + (Math.random() - 0.5), vy: 1, vz: 2, life: 0.7, s0: 0.2, s1: 0.9, drag: 2 });
      if (m.k === 'trek' && m.gust.st === 'blow') for (let i = 0; i < 3 * this.fx.k; i++) this.fx.emit(g.p.x - m.gust.dir * 8, g.p.y + Math.random() * 3, g.p.z + (Math.random() - 0.7) * 14, { soft: true, k: 1, color: 0xdde4ee, a: 0.25, vx: m.gust.dir * 16, life: 1, s0: 0.8, s1: 2.2 });
      if (m.k === 'trek' && g.mode === m && m.v > 2 && L.snowy && Math.random() < dt * 6) this.fx.puff(at(g.p, 0.1), { n: 1, color: 0xe0e8f0, size: 0.25, a: 0.25, life: 0.6 });
      if (m.k === 'row' && m.v > 1 && Math.random() < dt * 10) this.fx.emit(g.p.x + (Math.random() - 0.5), 0.05, g.p.z + 2, { soft: true, k: 1, color: 0x8090a8, a: 0.2, life: 1.5, s0: 0.3, s1: 1.2 });
      if (m.lost && m.mate && (m.callT > 0 || Math.random() < 0.02)) this.fx.glowAt(at(m.mate, 1.4), 0x80c0ff, m.callT > 0 ? 1.6 : 0.6, 0.1, 2);
    }
    if (g.mode?.k === 'sneak') {
      for (const t of g.mode.open) this.fx.decal('t' + t.i, t.x, t.y, t.z, 1.2, t.k, 0xffc060, t.k > 0 ? 0 : 2);
      for (const a of g.mode.crew) if (a.role === 'guard') { const len = T.sightM * 0.8; this.fx.decal('g' + a.id, a.x + Math.sin(a.yaw) * len / 2, a.y + 0.05, a.z + Math.cos(a.yaw) * len / 2, 2.2, a.see ? 1 : 0, a.see ? 0xff3020 : 0xc08030, 1, a.yaw, len); }
    }
    if (g.mode?.k === 'duel') for (const a of g.mode.alive) if (a.st === 'wind') this.fx.decal('w' + a.id, a.x + Math.sin(a.yaw) * 1.5, a.y, a.z + Math.cos(a.yaw) * 1.5, 0.9, a.stT / a.wind, 0xff3020, 1, a.yaw, 3);
    if (g.mode?.k === 'rite') this.riteFx(g.mode, dt);
    if (g.explore && !g.talk && !g.mode && !this.noMarks) for (const s of g.openSpots) this.fx.decal('s' + s.i, s.x, s.y, s.z, s.npc ? 0.8 : 1.1, 0, s.opt ? 0x70b0ff : 0xffc060, 2);

    // staged moments
    if (g.chasm && !this.pit) {
      const c = g.chasm; this.pit = pit(c.x, c.y, c.z, 12, c.half, 22, L.surface || L.height); this.st.root.add(this.pit);
      this.line = [0, 1].map(() => { const r = new THREE.Mesh(this.ropeGeo, this.ropeMat); this.root.add(r); return r; });
    }
    if (this.line) {
      for (const r of this.line) r.visible = !!g.hanging;
      if (g.hanging) {
        const h = g.hanging, c = g.chasm, f = this.figs.get(h.id), sl = g.after?.sl && this.objs.get(g.after.sl);
        const grip = f ? f.worldOf('handL', V3()) : at(h, 1.9), end = sl ? sl.localToWorld(V3(0, 0.3, 1.4)) : V3(c.x, h.base + 0.3, c.lip + 1);
        const me = this.figs.get(g.p.id);
        if (me && sl) { me.reach('L', sl.localToWorld(V3(0.22, 0.95, -1.6))); me.reach('R', sl.localToWorld(V3(-0.22, 0.95, -1.6))); }
        // over the lip once the sledge is clear of it
        const bend = V3(c.x, h.base + 0.04, c.lip - 0.02); if (end.z < bend.z + 0.1 || grip.y > bend.y) bend.lerpVectors(grip, end, 0.5);
        [[grip, bend], [bend, end]].forEach(([a, b], i) => { const r = this.line[i]; r.position.copy(a); r.lookAt(b); r.scale.set(1.8, 1.8, Math.max(0.01, a.distanceTo(b))); });
        if (Math.random() < dt * 5) this.fx.emit(c.x + (Math.random() - 0.5) * 1.6, h.base, c.lip - 0.15, { soft: true, k: 1, color: 0xe8eef8, a: 0.4, vy: -1.5, grav: 4, life: 1.2, s0: 0.08, s1: 0.35 });
      }
    }
    const key = this.st.tagged.keystone;
    if (key && g.stage.keystone !== undefined) {
      if (this.keyT < 1.4 && this.keyT + dt >= 1.4) this.shake(0.35);
      this.keyT += dt;
      const lift = g.stage.keystone ? 1.5 * (1 - smooth(this.keyT / 1.4)) : g.mode?.skin === 'keystone' ? lerp(7, 1.5, g.mode.progress) : 7;
      key.position.y = lift; key.rotation.z = g.stage.keystone ? 0 : Math.sin(this.time * 1.5) * 0.02;
    }
    const ship = this.st.tagged.ship;
    if (ship && g.stage.land !== undefined) {
      if (g.stage.land) this.landT += dt;
      const u = clamp(this.landT / 7, 0, 1), coming = !g.stage.land && g.mode?.k === 'rite';
      if (coming) this.comeH = damp(this.comeH ?? 200, lerp(200, 110, g.mode.progress), 1.5, dt);
      const h = g.stage.land ? (this.comeH ?? 110) * (1 - u) ** 2 : coming ? this.comeH : 1400;
      this.shipH = h;
      ship.visible = !!g.stage.land || coming; ship.position.y = h;
      for (const c of ship.children) if (c.material.name === 'thrust') c.visible = u < 1;
      const burn = coming ? 1 : g.stage.land ? 1 - smooth((u - 0.72) / 0.26) : 0;
      if (burn > 0 && !this.plume) { this.plume = this.fx.plume(); this.ground0 = L.height(ship.position.x, ship.position.z); }
      if (this.plume) {
        const J = this.plume, top = h + 7; J.visible = burn > 0.01;
        J.position.set(ship.position.x, top, ship.position.z); J.scale.set(18 + 14 * (1 - clamp(h / 40, 0, 1)), Math.max(10, Math.min(80, (top - this.ground0) * 1.5)), 1);
        J.material.uniforms.uK.value = burn * (0.92 + 0.08 * Math.sin(this.time * 31)); J.material.uniforms.uGround.value = this.ground0;
      }
      if (g.stage.land && u < 1) {
        if (h < 120) { for (let i = 0; i < 3; i++) { const a = Math.random() * 6.28; this.fx.emit(Math.cos(a) * 10, 2, ship.position.z + Math.sin(a) * 10, { soft: true, k: 1, color: 0xc8ccd4, a: 0.4, vx: Math.cos(a) * 25, vy: 3, vz: Math.sin(a) * 25, life: 4, s0: 6, s1: 22, drag: 0.8 }); } this.shake(dt * 0.8); }
      }
    }
    for (const a of g.actors) if (a.glow && Math.random() < dt * 20) this.fx.emit(a.x + (Math.random() - 0.5), a.y + Math.random() * 1.5, a.z + (Math.random() - 0.5), { color: 0xc0d8ff, i: 4, vy: 0.8, life: 1.2, s0: 0.05, s1: 0 });

    // passers-by
    for (const c of this.crowd) {
      let sp = 0;
      if (c.walk) {
        const d = Math.hypot(c.tx - c.x, c.tz - c.z);
        if (d < 0.3) { c.wait -= dt; if (c.wait <= 0) { const o = L.open(c.hx + (Math.random() - 0.5) * 10, c.hz + (Math.random() - 0.5) * 16); if (!L.blocked(c.x, c.z, o.x, o.z)) { c.tx = o.x; c.tz = o.z; } c.wait = 2 + Math.random() * 5; } }
        else { sp = 1.2; c.yaw = turn(c.yaw, Math.atan2(c.tx - c.x, c.tz - c.z), 5, dt); c.x += (c.tx - c.x) / d * sp * dt; c.z += (c.tz - c.z) / d * sp * dt; c.f.root.position.set(c.x, L.floorAt(c.x, c.z), c.z); c.f.root.rotation.y = c.yaw; }
      }
      const dc = Math.hypot(c.x - this.camPos.x, c.z - this.camPos.z);
      c.f.root.visible = dc > 1.2 && dc < 90 && g.mode?.k !== 'sneak';
      c.acc = (c.acc || 0) + dt;
      if (c.f.root.visible && c.acc > (c.still ? 0.2 : dc > 25 ? 0.1 : 0.03)) { c.f.update(c.acc, { speed: sp, clip: c.clip, far: true }); c.acc = 0; }
    }
    this.placePeers(dt);
    if (this.shades) this.shade();
    this.focus.set(g.p.x, g.p.y, g.p.z); U.uPlayer.value.copy(this.focus);
  }

  // Contact shade under everyone and everything that moves.
  shade() {
    const S = this.shades, L = this.L, cam = this.camPos; S.begin();
    const ground = (x, z) => (L.course ? (L.surface || L.height)(x, z) : L.floorAt(x, z));
    const one = (x, y, z, w, d, yaw, a, box = 0) => {
      if (Math.abs(x - cam.x) > 50 || Math.abs(z - cam.z) > 50) return;
      const gy = ground(x, z), lift = y - gy; if (lift > 1.5 || lift < -0.6) return;
      const k = 1 - clamp(lift / 1.5, 0, 1);
      let gx = 0, gz = 0; if (!L.indoor) { gx = (ground(x + 0.5, z) - ground(x - 0.5, z)); gz = (ground(x, z + 0.5) - ground(x, z - 0.5)); }
      S.add(x, gy, z, w, d, yaw, a * k, box, 0.15, gx, gz);
    };
    const fig = (f, pose) => {
      if (!f.root.visible || pose === 'row' || pose === 'drive' || pose === 'wade' || pose === 'hang') return;
      const p = f.root.position, yaw = f.root.rotation.y, lie = pose === 'lie' || f.state === 'down' || f.state === 'p:crawl';
      const low = pose === 'ground' || pose === 'lotus' || pose === 'kneel';
      if (lie) one(p.x, p.y, p.z, 1.1, 2.3, yaw, 0.6); else one(p.x, p.y, p.z, low ? 1.5 : 1.15, low ? 1.5 : pose === 'ski' ? 2.2 : 1.15, yaw, 0.6);
    };
    for (const a of this.g.actors) { const f = this.figs.get(a.id); if (f && !a.hidden) fig(f, a.pose); }
    for (const c of this.crowd) if (!c.still) fig(c.f);
    for (const f of this.peerFigs.values()) fig(f);
    for (const o of this.objs.values()) {
      const md = o.userData.model; if (!o.visible || !md || o.userData.oars) continue;
      const b = md.box, s = o.scale.x, w = (b.max.x - b.min.x) * s, d = Math.min((b.max.z - b.min.z) * s, md.name === 'sledge' ? 3 : 20);
      one(o.position.x, o.position.y, o.position.z, w * 1.3 + 0.3, d * 1.2 + 0.3, o.rotation.y, 0.55, 0.6);
    }
    S.end();
  }

  riteFx(m, dt) {
    const g = this.g, p = g.p;
    if (m.kind === 'weave') {
      const ring = g.actors.filter(a => a.pose === 'lotus' && !a.hidden), c = ring.find(a => a.at === 'center');
      if (c && ring.length > 2) {
        for (const a of ring) if (a !== c && Math.random() < dt * (3 + m.progress * 10)) this.fx.beam(at(a, 0.8), at(c, 0.9), 0x90b0ff, 0.01, 0.3, 0.8);
        c.glow = m.progress * 0.7;
      } else for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + this.time * 0.2, q = V3(p.x + Math.sin(a) * 3, p.y + 1.5 + (i % 2) * 0.6, p.z + Math.cos(a) * 3);
        this.fx.glowAt(q, m.lit === i ? 0xffe0a0 : 0x6080c0, m.lit === i ? 0.9 : 0.3, 0.05, 3);
        if (m.lit === i && Math.random() < 0.3) this.fx.beam(q, at(p, 1.5), 0xffd890, 0.015, 0.15, 2);
      }
    } else if (m.skin === 'mind') {
      const o = g.actors.find(a => a !== p && !a.hidden && dist2(a, p) < 8);
      if (o && Math.random() < dt * 25) { const u = Math.random() * (m.fill + 0.2); tmp.lerpVectors(at(p, this.eye(p)), at(o, this.eye(o)), u); this.fx.emit(tmp.x, tmp.y, tmp.z, { color: 0x90c0ff, i: 4, life: 0.6, s0: 0.04, s1: 0, vy: 0.2 }); }
    } else if (m.skin === 'climb' || m.skin === 'crevasse') {
      this.shake(dt * (m.skin === 'climb' ? 1.5 : 0.3));
      if (m.skin === 'climb' && Math.random() < dt * 10) this.fx.puff(V3(p.x + (Math.random() - 0.5) * 30, p.y + 10, p.z - 25), { n: 1, color: 0x8a8080, size: 4, life: 2, up: -3 });
    } else if ((m.skin === 'ansible' || m.skin === 'radio') && m.inside && Math.random() < dt * 12) {
      const pr = g.props[0] || p; this.fx.emit(pr.x, pr.y + 1.1, pr.z, { color: 0x80ffc0, i: 4, vy: 1.2, life: 0.8, s0: 0.04, s1: 0 });
    } else if (m.skin === 'dothe' && m.inside && Math.random() < dt * 15) this.fx.emit(p.x + (Math.random() - 0.5) * 0.8, p.y, p.z + (Math.random() - 0.5) * 0.8, { color: 0xffa060, i: 3, vy: 1, life: 1.2, s0: 0.04, s1: 0 });
  }

  placePeers(dt) {
    const seen = new Set();
    for (const pr of this.peers) {
      seen.add(pr.id);
      let f = this.peerFigs.get(pr.id);
      if (!f) {
        if (!this.B.trekker) continue;
        f = new Figure(this.B.trekker, { dye: peerLook(pr.id).dye }); this.root.add(f.root); this.peerFigs.set(pr.id, f);
        if (this.g.mode?.s.coop && this.K.sledge) { f.sl = this.prop('sledge'); f.sl.rotation.order = 'YXZ'; f.sl.position.set(pr.x, pr.y, pr.z + 3.3); }
      }
      // keep a stranger out of the player's own body and off the lens
      let x = pr.x, z = pr.z;
      if (!this.g.mode?.s.coop) {
        const p = this.g.p, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
        if (d < 1.1) { const a = d > 0.05 ? Math.atan2(dx, dz) : p.yaw + 1.6; x = p.x + Math.sin(a) * 1.1; z = p.z + Math.cos(a) * 1.1; }
        f.root.visible = Math.hypot(x - this.camPos.x, z - this.camPos.z) > 1.5;
      }
      const y = this.L.course ? this.L.height(x, z) : this.L.floorAt(x, z);
      f.root.position.set(x, y, z); f.root.rotation.y = pr.yaw; pr.ry = y; pr.rx = x; pr.rz = z;
      const ski = pr.a === 3; if (ski && this.K.ski) this.gear(f, 'ski');
      f.update(dt, { speed: f.sl && !ski ? pr.speed * T.haulGait : pr.speed, walk: f.sl && !ski ? 'walk' : null, pose: ski ? 'ski' : f.sl ? 'haul' : pr.a === 4 ? 'kneel' : null, k: ski ? 0 : 0.5, far: true });
      if (ski) this.moveGear(f, pr);
      if (f.sl) { const s = f.sl.position, dx = pr.x - s.x, dz = pr.z - s.z, d = Math.hypot(dx, dz) || 1; if (d > 12) s.set(pr.x, y, pr.z + 3.3); else if (d > 3.3) { s.x = pr.x - dx / d * 3.3; s.z = pr.z - dz / d * 3.3; } s.y = this.L.height(s.x, s.z); this.tilt(f.sl, s.x, s.z, Math.atan2(dx, dz));
        if (!f.sl.userData.loose) this.loose(f.sl, true); this.traces(f.sl, f); }
    }
    for (const [id, f] of this.peerFigs) if (!seen.has(id)) { f.sl?.removeFromParent(); f.sl?.userData.traces?.forEach(r => r.removeFromParent()); f.dispose(); this.peerFigs.delete(id); }
  }

  // ---------------------------------------------------------------- events
  shake(k) { this.trauma = Math.min(1, this.trauma + k); }
  flash(k, c = 0xffffff) { this.flashV = Math.max(this.flashV, k); this.R.post.grade.uFlashCol.value.set(c); }
  handle(g, e) {
    if (this.g !== g) return;
    const p = g.p, fx = this.fx, snow = this.L.snowy ? 0xe8eef8 : 0x8a7a68;
    switch (e.type) {
      case 'mood': this.st.setLook(e.m).then(() => { this.baseCold = this.R.post.grade.uCold.value.x; }).catch(() => {}); break;
      case 'line': this.n++; break;
      case 'cut': this.snap = true; this.shot = null; break;
      case 'cam': this.shot = null; break;
      case 'keystone': this.keyT = 0; break;
      case 'landing': this.landT = 0; this.shot = null; break;
      case 'sfx':
        if (e.n === 'thunder') { this.flash(0.8, 0xc0d0ff); this.shake(0.3); }
        if (e.n === 'boom' || e.n === 'crash' || e.n === 'rumble') { this.shake(0.7); if (e.n === 'boom') this.flash(0.6, 0xff8030); }
        if (e.n === 'shot') {
          this.flash(0.3, 0xffd0a0); this.shake(0.3);
          for (const a of g.actors) if (a.role === 'sentry') { const q = V3(a.x + Math.sin(a.yaw) * 1.2, a.y + 1.4, a.z + Math.cos(a.yaw) * 1.2); fx.glowAt(q, 0xffc080, 1.2, 0.15, 8); fx.puff(q, { n: 4, color: 0x9098a8, size: 0.6, life: 2 }); }
        }
        if (e.n === 'sparks' && g.props[0]) fx.burst(at(g.props[0], 1.1), { n: 30, color: 0x80ffc0, speed: 3, life: 0.8 });
        if (e.n === 'crack') { this.shake(0.4); fx.puff(at(p, 0.2), { n: 10, color: snow, size: 1 }); }
        if (e.n === 'chime') fx.burst(at(p, 1.2), { n: 30, color: 0xffd060, speed: 3, life: 1.2, grav: 1 });
        break;
      case 'play': case 'explore': case 'retry': this.snap = true; this.shot = null; if (!ROAD.has(g.mode?.k)) this.yaw = p.yaw; if (e.type === 'retry') this.fade = 0.8; break;
      case 'cleared': this.shot = null; for (const a of g.actors) if (a.glow < 1) a.glow = 0; break;
      case 'hurt': this.hurtV = Math.min(1, 0.4 + e.n / 25); this.shake(0.45); this.figs.get(p.id)?.hit(0.6); if (e.kind === 'bump' || e.kind === 'crash') fx.puff(at(p, 0.5), { n: 8, color: snow, size: 0.8, speed: 3 }); break;
      case 'fall': this.shake(0.6); fx.puff(at(p, 0.2), { n: 14, color: snow, size: 1.2, speed: 3 }); break;
      case 'rescued': this.snap = true; this.fade = 0.7; break;
      case 'heave': if (!e.step) fx.puff(at(p, 0.1), { n: e.perfect ? 5 : 2, color: snow, size: 0.4 }); break;
      case 'stroke': for (const s of [-1, 1]) fx.puff(V3(p.x + s * 2.4, 0.1, p.z), { n: 3, color: 0xa0b0c8, size: 0.4, up: 1.5 }); break;
      case 'pick': fx.burst(V3(e.x, e.y + 0.6, e.z), { n: 16, color: 0x80c8ff, speed: 4, grav: 2, life: 0.7 }); break;
      case 'gate': fx.burst(at(p, 1), { n: 14, color: 0xffd080, speed: 5, grav: 1 }); break;
      case 'land': fx.puff(at(p, 0.1), { n: 6, color: snow, size: 0.6 }); break;
      case 'cinder': { const q = V3(e.x, e.y + 0.5, e.z); fx.glowAt(q, 0xff7020, 4, 0.4, 5); fx.burst(q, { n: 24, speed: 9, life: 0.8, size: 0.12 }); fx.puff(q, { n: 6, color: 0x201c1a, size: 2, life: 1.6 }); this.R.flashLight(q, 0xff7020, 40, 20, 0.4); this.shake(0.25); break; }
      case 'rockfall': fx.puff(V3(e.x, e.y + 1, e.z), { n: 12, color: 0xb0b4bc, size: 3, speed: 5, life: 1.6, a: 0.5 }); this.shake(0.3); break;
      case 'sonic': fx.wave(at(p, 1), 0x80a0ff, 10, 0.6); break;
      case 'call': fx.wave(at(p, 1.6), 0x80c0ff, 12, 0.9); this.shiftV = 0.8; break;
      case 'eat': case 'aid': case 'shelter': case 'camped': case 'found': fx.burst(at(p, 1), { n: 16, color: 0xffb060, speed: 2, grav: -1, life: 1 }); break;
      case 'hit': case 'kill': this.figs.get(e.a.id)?.hit(); fx.burst(V3(e.x, e.y + 1.2, e.z), { n: e.type === 'kill' ? 20 : 10, color: 0xffe0c0, speed: 5 }); this.shake(e.type === 'kill' ? 0.5 : 0.25); break;
      case 'rite':
        if (['chop', 'work', 'dig', 'lash'].includes(e.skin)) fx.puff(V3(p.x + Math.sin(p.yaw) * 0.7, p.y + 0.6, p.z + Math.cos(p.yaw) * 0.7), { n: 5, color: e.skin === 'dig' ? 0x807870 : 0xc0a080, size: 0.3 });
        else fx.burst(at(p, 1.2), { n: 14, color: 0xffe0b0, speed: 1.5, grav: -0.5, life: 1, i: 2 });
        break;
      case 'collapse': this.flash(0.3, 0x6080ff); break;
      case 'task': fx.burst(V3(e.x, e.y + 1, e.z), { n: 12, color: 0xffc060, speed: 3 }); break;
      case 'gust': this.shake(0.2); break;
    }
  }

  // ---------------------------------------------------------------- camera
  look(dx, dy) { if (!dx && !dy) return; this.yaw -= dx; this.pitch = clamp(this.pitch + dy, -0.25, 1.1); this.lookT = 0; this.orbit = clamp(this.orbit - dx, -2.5, 2.5); }
  eye(a) { const f = this.figs.get(a.id); return (f?.height || 1.7) * (LOW[a.pose] || 0.92); }
  inside(q) {
    const L = this.L; if (!L.indoor) return true;
    const [hw, hd, h] = L.room.room;
    if (L.room?.tent) return q.y < 1.9 && Math.hypot(q.x, q.z) < 2.7 * Math.sqrt(Math.max(0, 1 - (q.y / 2.35) ** 2)) ** 0.8 - 0.4;
    return Math.abs(q.x) < hw - 0.35 && Math.abs(q.z) < hd - 0.35 && q.y < h - 0.4;
  }
  clampCam(from, to) {
    const L = this.L, d = from.distanceTo(to), n = Math.ceil(d / 0.25), q = V3();
    for (let i = 1; i <= n; i++) {
      q.lerpVectors(from, to, i / n);
      let hit = !this.inside(q);
      if (!hit && !L.indoor && !L.course && q.y - from.y < 4) for (const s of L.solids) {
        if (s.r !== undefined ? s.r < 1.2 : Math.max(s.hw, s.hd) < 2.5) continue;
        if (s.r !== undefined && s.r < 2.5 && (q.y - L.height(q.x, q.z) > s.r * 1.3 || Math.hypot(from.x - s.x, from.z - s.z) < s.r)) continue;
        const dx = q.x - s.x, dz = q.z - s.z;
        if (s.r !== undefined ? dx * dx + dz * dz < (s.r + 0.3) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw + 0.2 && Math.abs(dx * s.s + dz * s.c) < s.hd + 0.2) { hit = true; break; }
      }
      if (hit) { to.lerpVectors(from, to, Math.max(0.15, (i - 1) / n)); break; }
    }
    if (!L.indoor) { const gy = L.floorAt(to.x, to.z) + 0.4; if (to.y < gy) to.y = gy; }
    return to;
  }

  // Pick the clearest of several angles around a subject.
  frame(subj, face, dist, h, side, cast, offs = [0.45, 0.7, 0.25, -0.45, -0.7, 1.0]) {
    const eye = at(subj, this.eye(subj)); let best = -1e9, pos;
    for (const off of offs) for (const k of [1, 0.7]) {
      const a = face + off * side, want = V3(subj.x + Math.sin(a) * dist * k, subj.y + h, subj.z + Math.cos(a) * dist * k), q = this.clampCam(eye, want.clone());
      let sc = -Math.abs(off) * 1.5 - (off < 0 ? 0.8 : 0) - (k < 1 ? 0.7 : 0) - want.distanceTo(q) * 4;
      const vx = q.x - subj.x, vz = q.z - subj.z, l2 = vx * vx + vz * vz || 1;
      for (const o of cast) {
        if (o === subj) continue;
        const u = ((o.x - subj.x) * vx + (o.z - subj.z) * vz) / l2; if (u < 0.05 || u > 1.3) continue;
        const gap = Math.hypot(subj.x + vx * u - o.x, subj.z + vz * u - o.z); if (gap < 0.75) sc -= (0.75 - gap) * 8;
      }
      // nor furniture between lens and face, nor a lamp glaring behind the head
      if (this.L.indoor && !this.L.room?.tent) for (const s of this.L.solids) {
        const u = ((s.x - subj.x) * vx + (s.z - subj.z) * vz) / l2; if (u < 0.1 || u > 1.1) continue;
        const dx = subj.x + vx * u - s.x, dz = subj.z + vz * u - s.z;
        if (Math.abs(dx * s.c - dz * s.s) < s.hw && Math.abs(dx * s.s + dz * s.c) < s.hd && Math.hypot(subj.x - s.x, subj.z - s.z) > 0.5) sc -= subj.pose === 'table' ? 0.3 : 1.2;
      }
      if (this.L.indoor) for (const l of this.L.lights) {
        const lx = l.x - subj.x, lz = l.z - subj.z, ll = Math.hypot(lx, lz); if (ll < 0.5 || l.y - subj.y > 3 || l.flicker) continue;
        const c = -(lx * vx + lz * vz) / (ll * Math.sqrt(l2)); if (c > 0.93) sc -= (c - 0.93) * 25;
      }
      if (sc > best) { best = sc; pos = q; }
    }
    return pos;
  }

  talkShot(g) {
    const L = this.L, p = g.p, key = g.cam ? 'cam' + g.cam.k : g.choice ? 'c' + g.parley?.i + g.choice.k : g.talk ? g.talk.l.id + this.n : this.shot?.key || 'idle';
    if (this.shot?.key === key) return this.shot;
    const portrait = this.w < this.h, cast = g.actors.filter(a => !a.hidden && a.role !== 'crowd' && a.role !== 'parade');
    let pos, look, fov = 40, subj = null, other = null, anchor = at(p, 1.4);
    const fixed = g.cam && L.cams?.[g.cam.k];
    const near = cast.filter(a => a !== p && a.role !== 'sentry' && dist2(a, p) < 9 && Math.abs(a.y - p.y) < 2).sort((a, b) => dist2(a, p) - dist2(b, p));
    const ck = g.cam?.k, mate = g.after?.mate;
    if (fixed) { pos = V3(...fixed[0]); look = V3(...fixed[1]); fov = 55; }
    else if (ck === 'land' && this.st.tagged.ship) { pos = V3(60, 6, 140); look = V3(0, 45, -90); fov = 50; }
    else if (ck === 'brink' && g.chasm) { const c = g.chasm; pos = V3(c.x + 5, c.y + 2.6, c.z - 3.2); look = V3(c.x, c.y - 0.7, c.lip + 0.6); fov = 50; }
    else if (ck === 'fallen' && mate) { pos = V3(mate.x - 5, mate.y + 1.6, mate.z + 6); pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1.2); look = V3(mate.x + 0.5, mate.y + 0.8, mate.z - 3); fov = 45; }
    else if (ck === 'flee' && mate) { pos = V3(p.x - 3, p.y + 2.4, p.z + 5); look = V3(p.x + 4, p.y + 0.5, p.z - 22); fov = 45; }
    else if (ck === 'mourn' && mate) { const a = mate.yaw - 1.0; pos = V3(mate.x + Math.sin(a) * 2.8, mate.y + 1.3, mate.z + Math.cos(a) * 2.8); pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1); look = V3(mate.x - Math.sin(mate.yaw) * 0.3, mate.y + 0.5, mate.z - Math.cos(mate.yaw) * 0.3); fov = 42; }
    else if (g.idle?.k === 'march') {
      // open on the procession itself
      const k = this.n % 3;
      if (k === 1) { pos = V3(p.x + 3.5, p.y + 3.6, p.z + 7); look = V3(p.x, p.y + 1.8, p.z - 22); }
      else if (k === 2) { pos = V3(p.x - 2.5, p.y + 1.7, p.z - 4.2); look = V3(p.x + 0.8, p.y + 1.4, p.z + 1); }
      else { pos = V3(p.x - 4.8, p.y + 2.6, p.z - 24); look = V3(p.x + 0.5, p.y + 1.8, p.z - 8); }
      fov = 52;
    }
    else if (g.cam?.k === 'wide' || (g.idle && ROAD.has(g.idle.k))) {
      const a = 0.6 + (this.n % 3) * 0.9 - 0.9, d = g.idle?.k === 'drive' ? 16 : g.idle?.k === 'march' ? 9 : 7;
      pos = V3(p.x + Math.sin(a) * d, p.y + (g.cam ? 6 : 2.2), p.z + Math.cos(a) * d * (this.n % 2 ? 1 : -1)); look = at(p, 1.5); fov = 50;
      if (this.n % 2 === 0) { pos = V3(p.x + 2.5, p.y + 2.4, p.z + d); look = V3(p.x, p.y + 3, p.z - 20); }
      pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1);
    } else {
      subj = g.cam ? g.who(g.cam.k) : g.choice ? (g.choice.q.w && g.who(g.choice.q.w)) || g.who(g.parley?.s.with) : g.speaker;
      if (subj?.hidden) subj = null;
      const me = (g.parley && g.who(g.parley.me)) || p;
      if (subj) {
        other = subj === me || subj === p ? (g.parley && g.who(g.parley.s.with)) || g.focus?.npc || this.lastSpk && this.lastSpk !== subj && !this.lastSpk.hidden && near.includes(this.lastSpk) && this.lastSpk || near[0] : me;
        if (other && (dist2(other, subj) > 12 || other.hidden)) other = null;
        if (subj !== p) this.lastSpk = subj;
      }
      if (subj && (this.n % 5 !== 4 || g.choice || g.cam)) {
        const e = this.eye(subj);
        let face = other ? Math.atan2(other.x - subj.x, other.z - subj.z) : subj.yaw;
        if (LOW[subj.pose]) face = subj.yaw + clamp(wrap(face - subj.yaw), -1, 1);
        // keep to one side of the line between two speakers
        const side = subj === p ? 1 : -1;
        const tight = L.room?.tent || L.id === 'truck';
        const dist = tight ? 1.5 : (portrait ? 2.9 : 2.1) + (this.n % 3) * 0.35 + (g.choice ? 0.4 : 0);
        const lie = subj.pose === 'lie';
        if (lie) {
          const head = { x: subj.x - Math.sin(subj.yaw) * 0.55, y: subj.y, z: subj.z - Math.cos(subj.yaw) * 0.55, pose: 'lie', id: subj.id };
          const toward = other && other.pose !== 'lie' ? Math.atan2(other.x - head.x, other.z - head.z) : Math.atan2(-subj.x, -subj.z);
          const rel = wrap(toward - subj.yaw), sd = rel < 0 ? -1 : 1;
          pos = this.frame(head, subj.yaw + sd * 0.9, tight ? 1.5 : 1.9, tight ? 1.0 : 1.1, 1, cast.filter(a => a !== subj), [0, 0.4, -0.4, 0.8, -0.8, 1.3]);
          look = at(head, 0.15); look.x += Math.sin(subj.yaw) * 0.2; look.z += Math.cos(subj.yaw) * 0.2;
        } else {
          const table = subj.pose === 'table';
          pos = this.frame(subj, face, dist, e + (table ? 0.2 : 0.05), side, cast, tight ? [0.75, 0.95, 0.55, -0.75, -0.95, 1.2] : undefined);
          look = at(subj, e - (portrait ? 0.45 : g.choice ? 0.4 : tight ? 0.15 : 0.22));
          if (g.choice && this.w / this.h >= 1.2) look.y += tight ? 0.2 : 0.3;
        }
        fov = tight ? 46 : 38; anchor = at(subj, e);
      } else {
        subj = null;
        const group = [p, ...near.filter((a, i) => i < 2 || dist2(a, p) < 4).slice(0, 5)], c = V3();
        for (const a of group) c.add(at(a)); c.multiplyScalar(1 / group.length);
        const r = Math.max(1.2, ...group.map(a => Math.hypot(a.x - c.x, a.z - c.z)));
        const e = this.eye(p), dist = r * 1.6 + (L.indoor ? 2.6 : 4) * (portrait ? 1.4 : 1);
        const prev = this.shot;
        if (prev && !prev.subj && prev.group && this.n % 2 === 0 && !g.cam) return Object.assign(prev, { key });
        if (!L.indoor && !g.after && this.n % 3 === 1 && !g.focus) {
          // establish the place
          const f = at(L.focus), dir = f.clone().sub(c).setY(0); if (dir.length() < 1) dir.set(0, 0, -1); dir.normalize();
          pos = c.clone().addScaledVector(dir, -6).add(V3(dir.z * 2, 2.3, -dir.x * 2)); look = c.clone().addScaledVector(dir, 25); look.y = lerp(c.y + 2, f.y, clamp(25 / Math.max(25, dist2(c, f)), 0.1, 0.6)) + 1;
          this.clampCam(c.clone().setY(c.y + 1.6), pos);
        } else {
          const base = group.length > 1 ? Math.atan2(group[1].x - p.x, group[1].z - p.z) + Math.PI / 2 : p.yaw + 0.6;
          const a0 = L.indoor && !L.room?.tent ? (Math.abs(wrap(base)) < Math.PI / 2 ? base : base + Math.PI) : base;
          const ctr = { x: c.x, y: c.y, z: c.z, pose: p.pose, id: p.id };
          const beds = L.bedCams;
          if (beds && group.some(a => a.pose === 'lie')) { const b = beds[(this.n >> 1) % beds.length]; pos = V3(...b[0]); look = V3(...b[1]); }
          else if (L.room?.tent) {
            // from the near end of the tent, the stove between them
            const k = (this.n >> 1) % 3; pos = V3([-0.5, 0.5, 0][k], p.pose === 'lie' ? 1.35 : 1.15, 1.85); look = V3(0, p.pose === 'lie' ? 0.2 : 0.6, -0.3);
          } else {
            pos = p.pose === 'lie' ? this.frame(ctr, Math.atan2(-c.x, -c.z), dist, 1.5, 1, [], [0, 0.4, -0.4, 0.8, -0.8, 3.1]) : this.frame(ctr, a0 + ((this.n >> 1) % 2 ? 0.5 : -0.3), dist, e + (L.indoor ? 0.4 : 0.6), 1, cast.filter(a => !group.includes(a)), [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 3.1]);
            look = c.clone(); look.y += e * 0.75;
          }
        }
        fov = L.room?.tent ? 58 : 48; anchor = c.clone().setY(c.y + e);
        this.shot = { key, pos, look, fov, subj, other, t: 0, group: true, anchor }; this.snap = true; return this.shot;
      }
    }
    this.shot = { key, pos, look, fov, subj, other, t: 0, anchor }; this.snap = true;
    return this.shot;
  }

  camera(dt) {
    const g = this.g, p = g.p, cam = this.R.cam, L = this.L, m = g.mode && g.mode !== g.idle ? g.mode : null;
    const portrait = this.w < this.h, wide = portrait ? 1.3 : 1;
    let pos, look, fov = T.fovDeg * (portrait ? 1.25 : 1), k = 1000, dof = 0, roll = 0, see = 0;
    this.lookT += dt;
    if (this.cine) { const c = this.cine(this, g, dt); pos = c.pos; look = c.look; fov = c.fov || 50; k = c.k || 1000; dof = c.dof || 0; roll = c.roll || 0; this.dofAt = c.focus || pos.distanceTo(look); }
    else if (m && ROAD.has(m.k)) {
      const [d, h, ahead] = { trek: m.sledge ? [T.haulCamM + (m.mate && !m.s.storm ? 2.6 : 0), T.haulCamH + (m.mate ? 0.4 : 0), 10] : [5, 2.1, 8], ski: [6.5, 2.6, 12], drive: m.s.car ? [8, 3.2, 12] : [17, 7.5, 16], row: [7.5, 3, 8], march: [9.5, 5, 10] }[m.k];
      if (this.lookT > 1.5) this.orbit = damp(this.orbit, 0, 2, dt);
      const yaw = Math.PI - m.bend(m.d + 6) - m.steer * 0.12;
      this.ryaw = this.snap || this.ryaw === undefined ? yaw : turn(this.ryaw, yaw, 3, dt);
      const a = this.ryaw + this.orbit, D = d * wide * this.zoom;
      const tgt = at(p, 0); tgt.y -= p.y - L.height(p.x, p.z);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 10, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 6, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 14, dt);
      const fx = Math.sin(a), fz = Math.cos(a);
      const sh = m.k === 'trek' && m.sledge && !portrait ? T.haulCamSideM : 0;
      pos = V3(this.pivot.x - fx * D - fz * sh, this.pivot.y + h * wide + (this.pitch - 0.2) * 4, this.pivot.z - fz * D + fx * sh);
      pos.y = Math.max(pos.y, L.height(pos.x, pos.z) + 1.2);
      look = V3(this.pivot.x + fx * ahead, 0, this.pivot.z + fz * ahead); look.y = lerp(this.pivot.y, L.height(look.x, look.z), 0.6) + (m.k === 'drive' && !m.s.car ? 3 : 1.3);
      if (m.k === 'trek' || m.k === 'ski') see = 1;
      if (m.camp) { pos = V3(p.x + 4, p.y + 2, p.z + 5); look = at(p, 1); k = 2; }
      this.yaw = this.ryaw;
      fov += T.speedFovDeg * clamp((m.v - m.pace) / (m.pace * 0.6) + (m.surge || 0) * 0.3, 0, 1) * this.opts.motion;
      if (m.k === 'ski') roll = -m.steer * 0.04 * this.opts.motion;
      this.shot = null;
    } else if (m?.k === 'rite') {
      const fixed = m.skin === 'keystone' ? L.cams?.arch : L.id === 'fen' ? L.cams?.land : L.cams?.rite;
      this.riteT = (this.riteT || 0) + dt;
      if (L.id === 'fen') { pos = V3(60, 6, 140); look = V3(0, 45 + (this.shipH || 0) * 0.85, -90); }
      else if (fixed) { pos = V3(...fixed[0]); look = V3(...fixed[1]); }
      else if (L.id === 'circle') { const a = this.riteT * 0.08; pos = V3(Math.sin(a) * 5.5, 3.6, 1 + Math.cos(a) * 5.5); look = V3(0, 0.6, 1); }
      else {
        if (!this.rshot || this.rshot.m !== m) {
          const o = g.hanging || g.actors.find(a => a !== p && !a.hidden && dist2(a, p) < 4);
          const c = o ? { x: (p.x + o.x) / 2, y: p.y, z: (p.z + o.z) / 2, pose: p.pose, id: p.id } : p;
          const face = o ? Math.atan2(o.x - p.x, o.z - p.z) + Math.PI / 2 : p.yaw;
          const e = this.eye(p), q = this.frame(c, face, (L.indoor ? 3 : 4.5) * wide + (g.hanging ? 3 : 0), e + 0.3, 1, g.actors.filter(a => !a.hidden && a !== p && a !== o), [0.5, -0.5, 0, 1.2, -1.2, 2, 3.1]);
          this.rshot = { m, pos: q, look: at(c, e * 0.7) };
          if (g.chasm && g.hanging) { const q2 = g.chasm; this.rshot = { m, pos: V3(q2.x + 5, q2.y + 2.8, q2.z - 3.2), look: V3(q2.x, q2.y - 0.7, q2.lip + 1) }; }
          if (L.room?.tent) this.rshot = { m, pos: V3(0, 1.35, 1.75), look: V3(0, 0.55, -0.3), fov: 62 };
        }
        pos = this.rshot.pos; look = this.rshot.look;
      }
      fov = ((!fixed && this.rshot?.fov) || 50) * (portrait ? 1.25 : 1); k = 3; this.shot = null;
    } else if (!m && (g.talk || g.choice || g.cam || (!g.explore && (this.shot || !g.done)) ) && !(g.explore && !g.talk)) {
      const s = this.talkShot(g); s.t += dt;
      pos = s.pos.clone().lerp(s.look, Math.min(s.subj ? 0.1 : 0.06, s.t * 0.01) * this.opts.motion); look = s.look;
      if (g.cam?.k === 'land' && this.st.tagged.ship) look = V3(0, 45 + (this.shipH || 0) * 0.85, -90); fov = s.fov * (portrait ? 1.35 : 1);
      if (s.subj) { dof = T.dofClose; this.dofAt = pos.distanceTo(look); }
      else if (s.group && s.anchor && !g.cam && pos.distanceTo(look) < 12) { dof = T.dofGroup; this.dofAt = Math.max(2, pos.distanceTo(s.anchor)); }
      if (s.anchor) this.focus.copy(s.anchor);
    } else {
      if (this.shot) { this.shot = null; this.snap = true; this.yaw = p.yaw; }
      if (this.autoYaw != null) this.yaw = turn(this.yaw, this.autoYaw, 4, dt);
      else if (m?.k === 'duel' && this.lookT > 0.8) { const f = m.alive.sort((a, b) => dist2(a, p) - dist2(b, p))[0]; if (f && dist2(f, p) > 1.5) this.yaw = turn(this.yaw, Math.atan2(f.x - p.x, f.z - p.z), 1.5, dt); }
      else if (this.lookT > T.camAutoDelayS && p.speed > 2 && Math.abs(wrap(p.yaw - this.yaw)) < 1.8) this.yaw = turn(this.yaw, p.yaw, T.camAutoPerS * 0.6, dt);
      const dist = (m?.k === 'duel' ? 6 : m?.k === 'sneak' ? 6.5 : L.indoor ? T.camIndoorM : T.camDistM) * wide * this.zoom;
      const h = (this.figs.get(p.id)?.height || 1.7) * 0.9, fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), pitch = this.pitch + (m ? 0.15 : 0), cp = Math.cos(pitch), sp = Math.sin(pitch);
      const sh = m ? 0 : T.camShoulderM * (portrait ? 0.4 : 1);
      const tgt = V3(p.x - fz * sh, p.y + h, p.z + fx * sh);
      if (this.snap || !this.pivot) this.pivot = tgt.clone();
      this.pivot.x = damp(this.pivot.x, tgt.x, 18, dt); this.pivot.z = damp(this.pivot.z, tgt.z, 18, dt); this.pivot.y = damp(this.pivot.y, tgt.y, 8, dt);
      pos = this.clampCam(this.pivot, V3(this.pivot.x - fx * cp * dist, this.pivot.y + sp * dist + 0.2, this.pivot.z - fz * cp * dist));
      look = V3(this.pivot.x + fx * 4, this.pivot.y - sp * 4 + 0.3, this.pivot.z + fz * 4);
      see = L.indoor ? 0 : 1;
      const hero = this.figs.get(p.id); if (hero) hero.root.visible = !this.hideHero && pos.distanceTo(this.pivot) > 0.8;
    }
    U.uSee.value.set(p.x, p.y + 1.1, p.z, see);
    if (this.snap) { this.cut = true; this.camPos.copy(pos); this.camAt.copy(look); this.fov = fov; this.snap = false; }
    else { const a = 1 - Math.exp(-k * dt); this.camPos.lerp(pos, a); this.camAt.lerp(look, a); this.fov = damp(this.fov, fov, 5, dt); }
    cam.position.copy(this.camPos); cam.lookAt(this.camAt);
    if (roll) cam.rotateZ(roll);
    const s = this.trauma * this.trauma * this.opts.shake;
    if (s > 0.001) { const t = this.time * 30, q = T.shakeM * s; cam.position.x += Math.sin(t * 1.1) * q; cam.position.y += Math.sin(t * 1.3 + 1) * q; cam.rotateZ(Math.sin(t * 0.9) * s * T.shakeDeg / 57); }
    this.trauma = Math.max(0, this.trauma - T.traumaPerS * dt);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
    // slide the picture aside to leave room for a panel
    const ui = this.cine || this.noUi ? 0 : m?.k === 'rite' ? 1 : g.choice && !m ? 2 : 0, wideUi = this.w / this.h >= 1.2 && this.w >= 560;
    const ox = wideUi && ui === 1 ? 0.13 : 0, oy = ui === 2 ? (wideUi ? 0.08 : 0.02) : !wideUi && ui ? 0.14 : portrait && m && !this.cine && !this.noUi && m.k !== 'rite' ? 0.04 : 0;
    this.ox = this.cut ? ox : damp(this.ox || 0, ox, 6, dt); this.oy = this.cut ? oy : damp(this.oy || 0, oy, 6, dt); this.cut = false;
    if (Math.abs(this.ox) + Math.abs(this.oy) > 0.002) cam.setViewOffset(this.w, this.h, this.ox * this.w, this.oy * this.h, this.w, this.h); else if (cam.view?.enabled) cam.clearViewOffset();
    this.dof = damp(this.dof, dof, 8, dt);
    if (this.R.keyCol) {
      this.keyK = damp(this.keyK ?? 0.5, this.shot?.subj || dof ? 1 : this.shot ? 0.8 : 0.45, 6, dt);
      actorLook.key.value.copy(this.R.keyCol).multiplyScalar(this.R.keyBase * this.keyK);
    }
  }

  render(g, dt) {
    if (this.g !== g || !this.root) return;
    this.time += dt;
    this.place(dt); this.camera(dt);
    const R = this.R, G = R.post.grade, m = g.mode, fl = this.opts.flash;
    this.st.update(); this.fx.update(g.stopT > 0 ? dt * 0.1 : dt);
    this.hurtV = Math.max(0, this.hurtV - dt * 1.8); this.flashV = Math.max(0, this.flashV - dt * 2.5);
    const line = g.talk?.l || g.bark, mind = line?.fx === 'mind' || (m?.skin === 'mind') || (m?.skin === 'foretell');
    this.shiftV = damp(this.shiftV, mind ? 0.6 : g.slowT > 0 ? 0.4 : 0, 4, dt);
    G.uShift.value = this.shiftV < 0.01 ? 0 : this.shiftV;
    const cold = m?.k === 'trek' && m.cold ? clamp((60 - m.hp) / 60, 0, 1) : 0;
    this.coldV = damp(this.coldV, cold, 2, dt); G.uCold.value.y = this.coldV * 0.8;
    const low = m && m.hp !== undefined && !m.cold && m.hp < 30 ? 0.25 : 0;
    const fast = m && (m.k === 'ski' || m.k === 'drive') && m.v > m.pace * 1.2 ? 0.03 * this.opts.motion : 0;
    G.uFx.value.set(fast, Math.max(this.hurtV * 0.7, low) * Math.max(0.3, fl), this.flashV * fl * 0.6, Math.max(this.fade, g.dark));
    G.uDof.value.set(this.dofAt, this.dof);
    R.render(dt, this.focus);
  }

  project(x, y, z) {
    const v = (this._p ||= V3()).set(x, y, z).project(this.R.cam);
    return { x: (v.x * 0.5 + 0.5) * this.w, y: (-v.y * 0.5 + 0.5) * this.h, behind: v.z > 1 };
  }
}
