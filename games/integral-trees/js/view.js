// Draws a simulation: bodies, shots, objectives, the held weapon and the camera.
import * as THREE from './gfx/three.js';
import { Renderer } from './gfx/renderer.js';
import { FX } from './gfx/fx.js';
import { Scenery, teamify } from './gfx/scenery.js';
import { BeatFx } from './beatfx.js';
import { loadBody, Figure } from './gfx/actors.js';
import { model, held, instance } from './gfx/kit.js';
import { craftDecals, Decals } from './gfx/decals.js';
import { U } from './gfx/materials.js';
import { T, W } from '../core/tuning.js';
import { TEAMS } from '../core/arenas.js';
import { clamp, damp, len, sub, add, madd, norm, mix3, qslerp, qrot, fwd, qlook, qmul, qaxis, dist } from '../core/math.js';

const LOOKS = { denisse: 'squad', triunesq: 'squad', raider: 'navy', navysnipe: 'navy2', navyheavy: 'navy2', overseer: 'dloris', red3: 'horse', karal: 'navy', ordon: 'navy2', mark: 'silver', ally: 'carther' };
const BEASTS = { swordbird: 1, musrum: 1, flasher: 1, salmon: 1, waterbird: 1, drillbit: 2.2, dumbo: 1, shell: 1, triune: 1, trikid: 1, moby: 1, mobyhand: 1, mite: 1.5, ecarm: 0 };
const CRAFT = { carm: 'carm', gunship: 'gunship', ecarm: 'carm', raft: 'raft', liftcar: 'liftcar', gen: 'gen', turret: 'turret' };
const ITEMS = { pack: 'i_pack', reader: 'i_reader', cassette: 'i_cassette', meat: 'i_meat', meal: 'i_meal', bird: 'i_bird', gourd: 'i_gourd', fungus: 'i_fungus', kindling: 'i_kindling', knot: 'i_knot', anchor: 'i_anchor', copter: 'i_copter', crop: 'i_crop', foliage: 'i_foliage', sword: 'sword', lore: 'i_lore', carve: 'i_carve', vote: 'i_vote', btnBlue: 'i_btnBlue', btnGreen: 'i_btnGreen', btnYellow: 'i_btnYellow', btnWhite: 'i_btnWhite', btnRed: 'i_btnRed', hair: 'hair', plug: 'plug', brazier: 'brazier', cable: 'cable' };
const ARMS = { pod: 'podgun', bolt: 'bolt', harpoon: 'harpoon', bow: 'bow', fire: 'fire', footbow: 'footbow', mortar: 'mortar', torch: 'torch', dart: 'dart', scatter: 'podgun', seeker: 'mortar', ebolt: 'bolt', earrow: 'bow', espear: 'harpoon', edart: 'dart', epod: 'podgun' };
const SHOT = { pod: [0xff8a30, 0.7], mortar: [0x90ff60, 1.1], bolt: [0xffe0a0, 0.12], spear: [0xfff0d0, 0.18], arrow: [0xfff0d0, 0.1], fire: [0xff7020, 0.3], thorn: [0xd0ff90, 0.1], dart: [0x60c0ff, 0.12], seeker: [0xffe060, 0.35], flame: [0xff6020, 1], jet: [0x80b0ff, 1.6], lance: [0x90c0ff, 1.6], maser: [0x60ffd0, 3], mend: [0x60ff90, 0.3], spine: [0xff5040, 0.35], spore: [0xa0c050, 0.7], rock: [0xa08060, 1.5] };
const TEAMSHOT = [0xa0ff70, 0x70c0ff];
const FLIP = [0, 1, 0, 0];
const V3 = new THREE.Vector3();

export const lookOf = b => {
  if (b.cls) { const set = b.team === 0 ? ['carther2', 'carther', 'anthon'] : ['navy', 'navy2', 'patry']; return set[['light', 'medium', 'heavy'].indexOf(b.cls)]; }
  const l = b.look || b.kind; return LOOKS[l] || l;
};

export class View {
  constructor(canvas, level, relief) {
    this.R = new Renderer(canvas, level, relief); this.fx = new FX(this.R); this.sc = new Scenery(this.R, this.fx);
    this.ents = new Map(); this.root = new THREE.Group(); this.R.scene.add(this.root);
    this.cam = { p: [0, 0, 0], q: [0, 0, 0, 1], fov: T.fov, shake: 0, kick: 0, fovK: 0, roll: 0 };
    this.opts = { shake: 1, flash: 1, fov: T.fov, third: false, dof: 1 }; this.focus = 60; this.aperture = 0;
    this.vm = new THREE.Group(); this.R.cam.add(this.vm); this.vmKind = ''; this.vmKick = 0; this.vmSwap = 0;
    this.hurt = 0; this.flashA = 0; this.fade = 0; this.time = 0; this.vel = [0, 0, 0]; this.dead = [];
    this.shotMeshes = {};
    this.flags = []; this.beat = new BeatFx(this);
  }

  async load(w, envName, over) {
    this.clearEnts(); this.fx.clear(); this.sc.clear();
    const env = await this.R.setEnv(envName, w.sky ? { ...w.sky, ...over } : over);
    this.env = env; this.w = w;
    await this.sc.build(w, env);
    for (const e of this.fx.emitters) e.scene = true;
    const inside = env.mode === 'in';
    this.fx.setMotes(env.motes, inside ? { box: 30, size: 0.025, i: 0.8 } : envName === 'storm' ? { box: 80, size: 0.08, wind: [-40, -5, 0], i: 0.5 } : { wind: env.wind > 2 ? [12, 0, 0] : [0.6, 0.2, 0.3], i: 0.3, size: 0.035 });
    this.R.shadowR = env.shadowR || (inside ? 30 : 80); this.R.shadowAt = w.shade ? new THREE.Vector3(...w.shade) : null;
    this.inside = w.inside.length > 0;
    U.uLeafNear.value.set(this.inside ? 0.6 : 2, this.inside ? 2.2 : 7);
    for (const k of ['arrow', 'spear', 'i_bomb', 'rock0']) if (!this.shotMeshes[k]) {
      const md = await model(k);
      this.shotMeshes[k] = md.parts.map(part => { const im = new THREE.InstancedMesh(part.geo, part.mat, 80); im.count = 0; im.frustumCulled = false; this.R.scene.add(im); return im; });
    }
  }
  clearEnts() { for (const o of this.burns || []) { o.removeFromParent(); o.geometry.dispose(); } this.burns = []; for (const e of this.ents.values()) this.dropEnt(e); this.ents.clear(); for (const d of this.dead) this.dropEnt(d.e); this.dead = []; for (const f of this.flags) f.removeFromParent(); this.flags = []; this.pads?.forEach(p => p.removeFromParent()); this.pads = null; this.beat.reset(); this.gen = (this.gen || 0) + 1; this.flagLoad = null; this.setWeapon(''); }

  /** Fetch every body a scene will need. */
  async preload(names) { await Promise.all([...new Set(names)].map(n => loadBody(LOOKS[n] || n).catch(() => null))); }

  dropEnt(e) { e.gone = true; e.fig?.dispose(); e.g.traverse(o => { if (o.userData.own) o.geometry.dispose(); }); e.g.removeFromParent(); }

  makeEnt(b) {
    const e = { g: new THREE.Group(), kind: b.kind, look: b.look, b, kick: 0, t: Math.random() * 10 };
    this.root.add(e.g);
    const k = b.kind;
    const fig = (name, o = {}, parent = e.g) => loadBody(name).then(def => { if (e.gone) return; const f = new Figure(def, o); parent.add(f.root); e.fig = f; }).catch(err => console.warn(err.message));
    const mdl = (name, s = 1, team, parent = e.g) => model(name).then(md => { if (e.gone) return; const o = instance(md); o.scale.setScalar(s); if (team !== undefined) teamify(o, team); parent.add(o); e.model = o; return o; });
    if (CRAFT[k]) { mdl(CRAFT[k], k === 'gen' ? 0.9 : 1, b.struct || k === 'gunship' ? b.team : undefined).then(o => { const d = o && craftDecals(CRAFT[k]); if (d) o.add(d); }); e.craft = true; }
    else if (BEASTS[k]) { fig(k, { scale: BEASTS[k] * (b.s || 1), rate: k === 'moby' ? 1.1 : k === 'flasher' ? 12 : undefined }); e.beast = true; }
    else if (k === 'debris') mdl('slab', 0.25);
    else if (b.def.human || b.cls || (b.human && b.look)) {
      const holder = new THREE.Group(); holder.quaternion.set(...FLIP); e.g.add(holder); e.holder = holder;
      const war = !!b.cls;
      fig(lookOf(b), { aura: war ? TEAMS[b.team].color : 0xff3020, scale: war ? 0.85 : 1 }, holder);
      if (b.mount || war || b.frame === 'rider') { model('pod').then(md => { if (e.gone) return; const o = instance(md); o.position.set(0, -0.9, 0.2); e.g.add(o); e.mount = o; }); holder.position.y = 0.1; }
      const arm = ARMS[b.kit[0]];
      if (arm) model(arm).then(md => { if (e.gone) return; const o = instance(md, { shadow: false }); o.position.set(0.25, 0.35, -0.6); e.g.add(o); e.arm = o; e.armKind = arm; });
    } else if (ITEMS[k]) {
      const s = k === 'brazier' ? (b.s || 1) : k === 'hair' ? b.r / 3.5 : k === 'plug' ? b.r / 5 : k === 'cable' ? 1.2 : k === 'anchor' ? 2 : this.inside ? (k.startsWith('btn') ? 1.3 : 0.8) : k === 'sword' ? 2 : k === 'copter' ? 1.6 : 1.5;
      mdl(ITEMS[k], s); e.item = true; e.spin = !['hair', 'plug', 'brazier', 'cable', 'carve', 'anchor'].includes(k) && !k.startsWith('btn');
      if (k === 'brazier') e.fire = this.fx.emitter('fire', add(b.p, [0, (b.s || 1) * 0.8, 0]), (b.s || 1) * 1.2);
    } else if (k === 'blaze') { e.fire = this.fx.emitter('fire', b.p, 3); e.item = true; }
    else e.marker = k;
    return e;
  }

  setWeapon(k) {
    if (k === this.vmKind) return;
    this.vmKind = k; this.vm.clear(); this.vmSwap = 1;
    const a = ARMS[k]; if (!a) return;
    Promise.all([held(a), held('grip')]).then(([m, h]) => {
      if (this.vmKind !== k) return;
      const o = instance(m, { shadow: false }), hand = instance(h, { shadow: false });
      const g = new THREE.Group(); g.add(o, hand);
      if (a === 'bow' || a === 'fire') { hand.scale.x = -1; g.rotation.set(0, 0.12, -0.75); g.scale.setScalar(0.5); g.position.set(0.04, -0.02, -0.2); }
      if (a === 'harpoon') { g.position.set(0.1, 0.02, 0.1); g.scale.setScalar(0.7); g.rotation.set(0.04, 0.1, 0); }
      if (a === 'bolt' || a === 'footbow' || a === 'podgun') { hand.position.set(0.004, -0.06, 0.07); g.rotation.set(0.02, 0.07, 0.06); }
      if (a === 'podgun') { g.scale.setScalar(0.85); g.position.set(0.03, 0.01, -0.08); }
      if (a === 'bolt' || a === 'footbow') { g.scale.setScalar(a === 'bolt' ? 0.68 : 0.55); g.position.set(0.05, -0.01, -0.1); g.rotation.z = 0.1; }
      if (a === 'mortar') hand.position.set(0.06, -0.06, 0);
      if (a === 'mortar') { g.scale.setScalar(0.7); g.position.set(0.06, -0.02, -0.15); }
      this.vm.add(g);
    });
  }

  /** Leave a burn where a blast struck something solid. */
  scorch(p, r) {
    if (!this.w || this.w.id === 'median' || this.R.q.density < 0.5) return;
    const n = [0, 1, 0], d = this.w.sd(p, n), s = this.w.hit;
    if (d > 3 || !s || s.kind === 'foliage' || s.wall) return;
    const at = this.sc.surface(madd(p, n, -d), n, s); if (!at) return;
    const D = new Decals(), size = clamp(r * 0.8, 3, 10);
    D.quad('scorch', at, n, Math.abs(n[1]) > 0.9 ? [Math.random() - 0.5, 0, 1] : [0, 1, 0], size);
    const m = D.build(); if (!m) return;
    this.root.add(m); (this.burns ||= []).push(m);
    if (this.burns.length > 16) { const o = this.burns.shift(); o.removeFromParent(); o.geometry.dispose(); }
  }

  // ------------------------------------------------------------ events
  onEvent(ev, sim) {
    const fx = this.fx, me = sim.me, mine = me && ev.id === me.id;
    switch (ev.k) {
      case 'fire': {
        const w = W[ev.w], c = SHOT[w.kind]; const e = this.ents.get(ev.id);
        if (e) e.kick = 1;
        if (mine) { this.vmKick = Math.min(1.5, this.vmKick + (w.auto ? 0.25 : 1)); this.cam.kick += w.auto ? 0.002 : 0.012; if (w.splash) this.cam.shake = Math.min(1, this.cam.shake + 0.15); }
        if (w.kind === 'maser') { const b = sim.get(ev.id); const t = b && sim.pick(b, ev.d, 0.99, 3000); fx.beam(madd(ev.p, [0, -30, 0], 1), t ? t.p : madd(ev.p, ev.d, 2000), c[0], 4, 0.35); }
        else if (!w.auto && (w.splash || w.kind === 'fire')) fx.flash(mine && !this.third ? add(this.cam.p, qrot(this.cam.q, [0.3, -0.25, -1.6])) : madd(ev.p, ev.d, 1.5), c[0], mine ? 0.18 : 1.2, 0.1, mine ? 2 : 4);
        break;
      }
      case 'hit': { const w = W[ev.w]; if (!w.splash) {
        // a bolt that lands close is gone in a few frames; leave its trace for a moment
        if (me && ev.by === me.id && w.kind !== 'flame' && !this.third && ARMS[this.vmKind] && dist(ev.p, this.cam.p) < 40) fx.beam(add(this.cam.p, qrot(this.cam.q, [this.vm.position.x + 0.03, this.vm.position.y + 0.02, -1.0])), ev.p, sim.mode === 'war' && w.kind !== 'fire' ? TEAMSHOT[me.team] : SHOT[w.kind][0], 0.05, 0.09, true);
        fx.burst(ev.p, { n: w.auto ? 3 : 10, color: SHOT[w.kind][0], speed: 12, size: 0.12 }); if (w.kind === 'spear' || w.kind === 'arrow') fx.puff(ev.p, { n: 2, color: 0x6a5040, size: 0.8, life: 0.5 }); } break; }
      case 'puff': fx.puff(ev.p, { n: 2, size: 1.2, life: 0.8, v: ev.n.map(v => v * 3) }); fx.burst(ev.p, { n: 4, speed: 10, dir: ev.n, color: 0xd0b080, i: 1.5, size: 0.1 }); break;
      case 'blast': { const w = W[ev.w], d = dist(ev.p, this.cam.p); if (w?.kind === 'spore') { fx.puff(ev.p, { n: 8, color: 0x90a060, size: 3, speed: 6, life: 1.2 }); fx.burst(ev.p, { n: 14, color: 0xc0e060, speed: 14, size: 0.2, i: 1.5 }); } else fx.explode(ev.p, ev.r / 9, SHOT[w?.kind]?.[0] || 0xff8030); this.scorch(ev.p, ev.r); this.cam.shake = Math.min(1, this.cam.shake + clamp(1 - d / 60, 0, 1) * 0.6); break; }
      case 'hurt': if (mine) { this.hurt = Math.min(1, this.hurt + 0.25 + ev.dmg / 40); this.cam.shake = Math.min(1, this.cam.shake + 0.2 + ev.dmg / 50); } break;
      case 'kill': {
        const e = this.ents.get(ev.id);
        if (e?.craft) fx.explode(ev.p, 1.6);
        else if (!e?.item) { fx.puff(ev.p, { n: 8, color: e?.beast ? 0x5a3a30 : 0xc8c0b0, size: Math.max(1.5, ev.r || 1), speed: 5 }); fx.burst(ev.p, { n: 16, color: sim.mode === 'war' ? TEAMSHOT[ev.team] || 0xffffff : 0xffd0a0, speed: 18, size: 0.15 }); }
        else if (ev.kind === 'hair') { fx.explode(ev.p, 0.4); }
        else if (ev.kind === 'blaze') fx.puff(ev.p, { n: 10, color: 0xdddddd, size: 5, life: 2 });
        else if (ev.kind === 'cable') { fx.burst(ev.p, { n: 30, speed: 30 }); fx.explode(ev.p, 0.6); }
        else fx.burst(ev.p, { n: 20, color: ev.kind === 'plug' ? 0x80c040 : 0x80ffd0, speed: ev.kind === 'plug' ? 15 : 80, size: ev.kind === 'plug' ? 0.4 : 3 });
        if (e && !e.item && !e.craft && !mine && (e.fig)) { this.ents.delete(ev.id); this.dead.push({ e, v: [...(ev.v || [0, 0, 0])], t: 0, spin: (Math.random() - 0.5) * 4 }); if (e.arm) e.arm.visible = false; }
        break;
      }
      case 'dash': if (mine) this.cam.fovK = 1; break;
      case 'bump': if (mine) this.cam.shake = Math.min(1, this.cam.shake + ev.s / 60); break;
      case 'melee': if (mine) this.vmKick = 1.5; break;
      case 'tele': { const b = sim.get(ev.id); if (b && ev.big) fx.wave(ev.p, 0xff4020, Math.min(b.r, 6) * 3, 0.5, 1.2); break; }
      case 'spawn': { const b = sim.get(ev.id); if (b && !mine) fx.wave(b.p, TEAMSHOT[b.team] || 0xffffff, 5, 0.5); break; }
    }
  }

  // ------------------------------------------------------------ frame
  /** Place the camera on a body. */
  follow(b, alpha, dt, o = {}) {
    const c = this.cam;
    let p = mix3(b.pp, b.p, alpha), q = o.q || qslerp(b.pq, b.q, alpha);
    const sp = len(b.v); this.vel = b.v;
    this.third = !!(o.third || b.def.carm && !o.first);
    if (this.third) {
      const back = b.def.carm ? 24 : 6.5, up = b.def.carm ? 7.5 : 1.8;
      let off = qrot(q, [b.def.carm ? 0 : 1.2, up, back]);
      const L = len(off), h = this.w.ray(p, off.map(v => v / L), L);
      if (h) off = off.map(v => v * Math.max(0.1, (h.t - 0.5) / L));
      p = add(p, off);
    } else if (!b.def.fixed || b.frame === 'bound') p = add(p, qrot(q, [0, this.inside ? 0.3 : 0.5, 0]));
    // lean a little into sideways flight
    const side = qrot([-q[0], -q[1], -q[2], q[3]], b.v)[0];
    c.roll = damp(c.roll, -clamp(side / 40, -1, 1) * T.bankDeg * Math.PI / 180 * 0.4 * (this.opts.motion ?? 1), 4, dt);
    if (Math.abs(c.roll) > 1e-4) q = qmul(q, qaxis(0, 0, 1, c.roll));
    c.p = p; c.q = q;
    const target = this.opts.fov + T.fovSpeed * clamp((sp - 25) / 60, 0, 1) * (this.opts.motion ?? 1) + c.fovK * T.fovKick + (o.zoom ? -35 : 0);
    c.fov = damp(c.fov, target, 6, dt); c.fovK = damp(c.fovK, 0, 5, dt);
    this.setWeapon(this.third || !b.alive || o.noArm ? '' : b.kit[b.wi] || '');
  }
  look(p, at, fov = 60, up = [0, 1, 0]) { this.cam.p = p; this.cam.q = qlook(sub(at, p), up); this.cam.fov = fov; this.setWeapon(''); this.third = true; }

  draw(sim, alpha, dt, o = {}) {
    this.time += dt; const fx = this.fx, c = this.cam, cam = this.R.cam;
    // camera
    c.shake = Math.max(0, c.shake - T.shakeDecay * dt); c.kick = damp(c.kick, 0, T.kickRecover, dt);
    const sh = c.shake * c.shake * T.shakeMaxDeg * Math.PI / 180 * this.opts.shake, t = this.time * 30;
    let q = c.q;
    if (sh > 0 || c.kick > 1e-4) q = qmul(qmul(q, qaxis(1, 0, 0, c.kick * this.opts.shake + Math.sin(t) * sh)), qaxis(0, 1, 0, Math.sin(t * 1.3 + 2) * sh));
    cam.position.set(...c.p); cam.quaternion.set(...q);
    // keep a usable horizontal field on tall screens
    const asp = cam.aspect, vf = asp < 1 ? Math.min(100, c.fov * (1 + (1 - asp) * 0.5)) : c.fov * 0.8;
    if (Math.abs(cam.fov - vf) > 0.01) { cam.fov = vf; cam.updateProjectionMatrix(); }

    // weapon sway
    this.vmKick = damp(this.vmKick, 0, 10, dt); this.vmSwap = damp(this.vmSwap, 0, 9, dt);
    const bob = Math.sin(this.time * 1.7) * 0.006;
    const tall = clamp((1.2 - asp) / 0.7, 0, 1);
    this.vm.position.set(0.26 - 0.13 * tall + (o.swayX || 0), -0.26 - 0.06 * tall + bob - this.vmSwap * 0.3 + (o.swayY || 0), -0.5 - 0.12 * tall + this.vmKick * 0.08);
    this.vm.rotation.set(this.vmKick * 0.08, 0.04, 0);

    if (sim) this.drawSim(sim, alpha, dt, o);
    if (o.chapter) this.beat.draw(o.chapter, dt, o);
    for (const d of this.dead) {
      d.t += dt; d.e.g.position.x += d.v[0] * dt; d.e.g.position.y += d.v[1] * dt; d.e.g.position.z += d.v[2] * dt;
      d.e.g.rotateZ(d.spin * dt); d.e.g.rotateX(d.spin * 0.5 * dt); d.e.fig.flash = 0; d.e.fig.aura = 0; d.e.fig.update(dt, { pose: 'limp', speed: 0 });
      if (d.t > 2.5) d.e.g.scale.setScalar(Math.max(0.01, 1 - (d.t - 2.5) * 2));
      if (d.t > 3) this.dropEnt(d.e);
    }
    this.dead = this.dead.filter(d => d.t <= 3);
    for (const f of this.sc.anim) f(dt);
    fx.update(dt, this.vel);

    const g = this.R.post.grade;
    this.hurt = damp(this.hurt, 0, 3, dt); this.flashA = damp(this.flashA, 0, 4, dt);
    const low = sim?.me && sim.me.alive && sim.me.hp < sim.me.max * 0.3 ? 0.25 + 0.1 * Math.sin(this.time * 5) : 0;
    g.uFx.value.set(clamp((len(this.vel) - 40) / 80, 0, 0.5) * 0.06 * (this.opts.motion ?? 1), Math.max(this.hurt * 0.7, low) * Math.max(0.3, this.opts.flash), this.flashA * this.opts.flash, this.fade);
    const zone = this.w?.zones.length ? this.w.zoneAt(c.p) : null, wet = zone?.kind === 'water';
    this.wet = damp(this.wet || 0, wet ? 1 : 0, 8, dt);
    if (wet) g.uWet.value.set(zone.c[0], zone.c[1], zone.c[2], zone.r); else g.uWet.value.w = 0;
    const F = o.fx || {};
    g.uShift.value.set(Math.max(this.wet * 0.4, F.cold ? 0.35 : 0), Math.max(this.wet * 0.5, F.drowsy || 0), F.memory ? 0.6 : 0, F.reentry ? 0.4 + 0.12 * Math.sin(this.time * 20) : F.view === 'burn' ? 0.4 : 0);
    if (F.drowsy) g.uFx.value.w = Math.max(this.fade, F.drowsy * 0.9);
    // depth of field: gentle in flight, deeper while someone nearby is speaking
    let focus = o.focus || (this.inside ? 14 : 120), ap = this.inside ? 0.4 : 0.25, near = o.focus ? 1 : 0;
    const sp = o.speaker && sim?.bodies.find(b => b.who === o.speaker);
    const calm = !o.chapter || !o.chapter.active.some(t => t.t === 'fight' || t.t === 'hold' || t.t === 'shoot');
    if (!o.focus && sp && calm && dist(sp.p, c.p) < 30 && len(this.vel) < 4) { focus = Math.max(2, dist(sp.p, c.p)); ap = 0.8; near = 0.6; }
    if (o.aperture !== undefined) ap = o.aperture;
    this.focus = o.focus ? focus : damp(this.focus, focus, 4, dt); this.aperture = o.focus ? ap : damp(this.aperture, ap, 3, dt);
    this.nearBlur = o.focus ? near : damp(this.nearBlur || 0, near, 3, dt);
    g.uDof.value.set(this.focus, this.aperture * this.opts.dof, this.third ? 0 : 1.8, this.nearBlur);
    this.R.render(dt);
  }

  drawSim(sim, alpha, dt, o) {
    const fx = this.fx, seen = new Set(), war = sim.mode === 'war';
    for (const b of sim.bodies) {
      if (!b.alive || b.hidden) continue;
      if (b === sim.me && !this.third) { if (b.line) fx.line(add(this.cam.p, qrot(this.cam.q, [-0.4, -0.5, -0.5])), b.line.on ? b.line.at : mix3(b.p, b.line.at, b.line.t / b.line.fly), 0x9a8a70, 0.012); continue; }
      if (b === sim.me && (b.frame === 'eye' || b.frame === 'raft' || b.frame === 'bound')) continue;
      let e = this.ents.get(b.id);
      const kind = b.frame === 'carm' || b.frame === 'gunner' ? 'carm' : b.kind;
      if (e && (e.kind !== b.kind || e.look !== b.look)) { this.dropEnt(e); e = null; }
      if (!e) { e = this.makeEnt(kind !== b.kind ? Object.assign(Object.create(b), { kind }) : b); e.kind = b.kind; this.ents.set(b.id, e); }
      seen.add(b.id);
      const p = mix3(b.pp, b.p, alpha), q = qslerp(b.pq, b.q, alpha), sp = len(b.v), d = dist(p, this.cam.p);
      e.t += dt; e.kick = damp(e.kick, 0, e.armKind === 'harpoon' ? 2.5 : 8, dt);
      e.g.position.set(p[0], p[1], p[2]);
      if (e.marker) { this.marker(b, p, d); continue; }
      if (e.item) {
        if (e.spin) { e.g.rotation.y = e.t * 1.2; e.g.position.y += Math.sin(e.t * 2) * 0.1; }
        else if (b.kind.startsWith('btn')) e.g.rotation.x = -0.6;
        else if (b.kind === 'carve' || b.kind === 'anchor' || b.kind === 'hair') { const n = [0, 1, 0]; this.w.sd(p, n); e.g.quaternion.set(...qlook([-n[0], -n[1], -n[2]])); }
        if (b.kind === 'brazier' && e.fire) e.fire.on = !!b.spent;
        if (!b.spent) { const s = this.inside ? 0.5 : Math.max(1.2, d * 0.02); fx.glow(p, b.lore ? 0xffd890 : b.shootable ? 0xff7040 : 0xffe0a0, b.kind.startsWith('btn') ? 0.3 : s * (b.shootable ? 2 : 1.4), 1.2, (0.4 + 0.2 * Math.sin(e.t * 4)) * clamp(d / (s * 6), 0.15, 1)); }
        continue;
      }
      if (e.craft || e.beast || b.kind === 'debris') {
        const qq = e.beast ? qmul(q, FLIP) : q;
        e.g.quaternion.set(qq[0], qq[1], qq[2], qq[3]);
        if (b.kind === 'debris') e.g.rotateX(e.t * 3);
        if (b.kind === 'drillbit') { e.g.rotateZ(e.t * 20); if (b.team === 1) { fx.streak(madd(p, b.v, -0.3), p, 0xff5030, Math.max(0.3, d * 0.008), 2, 0.8); fx.glow(p, 0xff4020, Math.max(1.2, d * 0.025), 1.5, 0.6); } }
        if (b.kind === 'moby') { const side = b.side ?? (b.team === 1 || !b.route ? 1 : 0.45); e.side = damp(e.side ?? side, side, 1, dt); e.g.rotateY(e.side * (1.1 + Math.sin(e.t * 0.3) * 0.25)); e.g.rotateZ(Math.sin(e.t * 0.4) * 0.3); }
        if (e.fig) { e.fig.flash = b.flash > 0 ? (b.r > 4 ? 0.08 : 0.22) * this.opts.flash : 0; e.fig.aura = (b.tele || 0) * (b.r > 4 ? 0.25 : 0.7); if (d < 1500) e.fig.update(dt, { speed: sp, attack: b.tele || (b.brain.state === 'charge' || b.brain.state === 'lunge' ? 1 : 0) }); }
        if (e.craft && !b.struct && (sp > 3 || b.jetting) && kind !== 'raft' && kind !== 'liftcar') {
          const back = add(p, qrot(q, [0, 0, kind === 'gunship' ? 6 : 9.5]));
          const own = b === sim.me;
          fx.glow(back, 0xffb060, (b.jetting ? 3 : 1.6) * (own ? 0.6 : 1), own ? 1.2 : 2.5);
          if (!own && Math.random() < 0.6) fx.emit(back, { soft: true, k: 1, color: 0xd8d8e0, life: 1.2, s0: 1, s1: 4, a: 0.25 });
        }
        if (b.struct === 'gen') fx.glow(p, TEAMSHOT[b.team], 9, 0.8, 0.5);
        if (b.struct === 'turret' && b.off) e.g.rotateX(0.6);
      } else {
        // people stay mostly upright unless flying fast
        const f = fwd(q), flying = sp > 9 || !!e.mount || !!b.mount || b.frame === 'rider' || war;
        let qq = q;
        if (!flying || e.mount) { const fl = Math.hypot(f[0], f[2]) > 0.05 ? [f[0], e.mount ? f[1] * 0.7 : 0, f[2]] : [0, 0, -1]; qq = qlook(fl); }
        e.g.quaternion.set(qq[0], qq[1], qq[2], qq[3]);
        const own = b === sim.me && !war;
        const talk = o.speaker && o.speaker === (own ? b.look : b.who);
        if (own && b.firing > 0) e.armed = 1.5; else if (e.armed > 0) e.armed -= dt;
        const armed = b.kit.length && (b.team !== 0 || b.brain.target || b.firing > 0 || e.armed > 0);
        let pose = b.pose || (e.mount ? (armed ? 'rideAim' : 'ride') : armed && (b.brain.target || b.firing > 0 || e.armed > 0) ? (ARMS[b.kit[0]] === 'harpoon' ? 'throw' : 'aim') : flying ? 'fly' : 'float');
        // a friend who drifts into the eye steps out of the picture
        const crowd = !o.wide && b !== sim.me && sim.me && b.team === sim.me.team && !b.hook && d < (war || e.mount ? 4.5 : this.inside ? 0.9 : 2);
        e.g.visible = d < 700 && !crowd;
        if (crowd) continue;
        if (e.fig && d < 400) {
          e.fig.flash = b.flash > 0 ? 0.3 * this.opts.flash : 0;
          e.fig.aura = war ? (b.shield > 0 ? 1 : 0.35) : o.heat ? 1.2 : (b.tele || 0) * 0.6;
          e.acc = (e.acc || 0) + dt;
          if (d < 120 || e.acc > 0.1) { e.fig.update(e.acc, { pose, talk, face: talk ? o.face : undefined, mouth: o.mouth, kick: e.kick, speed: sp }); e.acc = 0; }
        }
        if (e.arm) {
          e.arm.visible = pose === 'aim' || pose === 'rideAim' || (pose === 'throw' && e.kick < 0.3);
          if (e.arm.visible && e.fig && d < 120) {
            // held in the hand: bows and crossbows in the leading hand, harpoons and torches in the other
            const k = e.armKind, lead = k !== 'harpoon' && k !== 'torch', hand = e.fig.bone(lead ? 'handL' : 'handR');
            if (hand) {
              hand.getWorldPosition(V3); e.g.worldToLocal(V3);
              const bow = k === 'bow' || k === 'fire';
              e.arm.position.set(V3.x + (lead && !bow ? 0.04 : 0), V3.y + (lead && !bow ? 0.06 : 0), V3.z - (lead && !bow ? 0.05 : 0) + e.kick * 0.08);
            }
          }
        }
        if ((b.jetting || (e.mount && sp > 12)) && d < 400) {
          const back = add(p, qrot(qq, [0, e.mount ? -0.9 : 0, e.mount ? 2 : 1.2])), col = war ? TEAMSHOT[b.team] : 0xffc070;
          const near = b === sim.me && !o.wide ? 0.5 : 1;
          const k = Math.min(1, d / 15) * near, fl = 0.85 + 0.15 * Math.sin(e.t * 40);
          fx.glow(back, col, (b.jetting ? 1.0 : 0.55) * k, 2.5);
          // one unbroken plume, however fast the frame rate
          const dir = sp > 6 ? b.v.map(v => -v / sp) : qrot(qq, [0, 0, 1]), L = (b.jetting ? 3 + Math.min(sp, 80) * 0.12 : 1.5 + sp * 0.06) * fl;
          fx.streak(madd(back, dir, L), back, col, (b.jetting ? 0.32 : 0.2) * k, 2.2 * near, 0.8);
          if (b.jetting) { fx.streak(madd(back, dir, L * 0.45), back, 0xfff4e0, 0.14 * k, 2.5 * near, 0.8); if (Math.random() < dt * 20) fx.emit(back, { k: 4, color: col, i: 2 * near, life: 0.3, s0: 0.06, s1: 0.02, v: b.v.map(v => v * 0.6 + (Math.random() - 0.5) * 6) }); }
        }
        if (war && d > 60) fx.glow(p, TEAMSHOT[b.team], d * 0.012, 1.5, 0.6);
        if (o.heat && b.team !== 0) fx.glow(p, 0xff2010, Math.max(2, d * 0.015), 2, 0.8);
      }
      if (b.line) fx.line(p, b.line.at, 0xd8c8a0, 0.04);
      if (b.burn > 0 && Math.random() < 0.5) fx.emit(p, { k: 2, j: b.r * 0.6, color: 0xff6020, i: 3, life: 0.4, s0: b.r * 0.6, s1: 0.1 });
      if (b.tele > 0 && b.team !== 0) {
        if (b.r > 4) fx.glow(p, 0xff3010, Math.min(b.r, 12) * (1.3 + b.tele * 0.5), 1.5, 0.5, 3); else fx.glow(p, 0xff3010, b.r * (1.2 + b.tele), 1.5, 0.5);
        if (b.ai === 'snipe' && sim.me) fx.line(p, sim.me.p, 0xff2010, 0.03 + b.tele * 0.05, 0.3 + b.tele * 0.5, 3);
      }
    }
    for (const [id, e] of this.ents) if (!seen.has(id)) { if (e.fire) e.fire.on = false; this.dropEnt(e); this.ents.delete(id); }

    // shots
    const counts = {}; const M = this._m ||= new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
    // Seen from the eye, one's own shots leave the muzzle and join their true path further out.
    const me = sim.me, held = me && !this.third && this.vmKind && ARMS[this.vmKind];
    const muzzle = held ? sub(add(this.cam.p, qrot(this.cam.q, [this.vm.position.x + 0.03, this.vm.position.y + 0.02, -1.0])), me.p) : null;
    for (const s of sim.shots) {
      const w = W[s.w], [col0, size] = SHOT[w.kind] || [0xffffff, 0.2];
      const col = war && (w.kind === 'bolt' || w.kind === 'spear' || w.kind === 'arrow') ? TEAMSHOT[s.team] : !war && s.team === 1 && !w.splash ? 0xff6040 : col0;
      let p = madd(s.p, s.v, alpha / 60), tail = madd(p, s.v, w.splash ? -0.08 : -0.035), near = 1, dir = s.v;
      if (s.mine && muzzle) {
        const flown = (s.age + alpha / 60) * w.speed, back = Math.min(flown, w.speed * (w.splash ? 0.07 : 0.06));
        const at = (q, d) => madd(q, muzzle, Math.max(0, 1 - d / 30));
        tail = at(madd(p, s.v, -back / w.speed), flown - back); const ahead = at(madd(p, s.v, 2 / w.speed), flown + 2); p = at(p, flown); dir = sub(ahead, p);
        near = clamp(flown / 24, 0.45, 1);
      } else if (s.mine && s.age < 0.03) continue;
      const mesh = w.kind === 'arrow' || w.kind === 'fire' ? 'arrow' : w.kind === 'spear' ? 'spear' : w.kind === 'pod' ? 'i_bomb' : w.kind === 'rock' ? 'rock0' : null;
      if (mesh) { const n = counts[mesh] || 0; if (n < 80) { Q.set(...qlook(dir)); const k = (mesh === 'rock0' ? 0.15 : mesh === 'i_bomb' ? 1.5 : 2.2) * (0.3 + 0.7 * near); M.compose(V3.set(...p), Q, S.set(k, k, k)); for (const im of this.shotMeshes[mesh]) im.setMatrixAt(n, M); counts[mesh] = n + 1; } }
      if (w.kind === 'flame' || w.kind === 'jet') { if (Math.random() < 0.7) fx.emit(p, { k: 2, v: s.v.map(v => v * 0.6), color: col, i: 2.5, life: 0.3, s0: size * 0.5 * near, s1: size * (s.mine && muzzle ? 1.5 : 2.2) }); continue; }
      if (w.kind === 'maser') continue;
      const hot = w.kind === 'spore' ? 0.4 : 1;
      fx.streak(tail, p, col, (w.splash ? size * 0.5 : size) * near, 4 * hot);
      if (w.splash || w.kind === 'fire' || w.kind === 'spine') fx.glow(p, col, size * 2 * near, 3 * hot);
      if (w.splash && near > 0.4 && Math.random() < 0.5) fx.emit(p, { soft: true, k: 1, color: 0xcfc8c0, life: 0.6, s0: size * 0.4, s1: size * 1.5, a: 0.25 });
    }
    for (const k in this.shotMeshes) for (const im of this.shotMeshes[k]) { im.count = counts[k] || 0; if (im.count) im.instanceMatrix.needsUpdate = true; }
  }

  marker(b, p, d) {
    const fx = this.fx, t = this.time, k = b.kind;
    if (k === 'gate') {
      // a slender ring that never fills the view, fading as it is reached
      const r = Math.min(b.r * (this.inside ? 0.6 : 0.8), d * 0.16), near = clamp((d - b.r) / (b.r * 2.5), 0.1, 1);
      fx.glow(p, 0xffd890, r, 1.1, 0.5 * near, 6); fx.glow(p, 0xffd890, r * (0.7 + 0.1 * Math.sin(t * 3)), 0.5, 0.25 * near);
      for (let i = 0; i < 6; i++) { const a = t + i * 1.047, rt = qrot(this.cam.q, [Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85, 0]); fx.glow(add(p, rt), 0xffe8b0, r * 0.09, 2.5, near); }
    } else if (k === 'zone') fx.glow(p, 0x80c0ff, b.r, 0.8, 0.4, 6);
    else if (k === 'target') { fx.glow(p, 0xff7040, Math.max(b.r, d * 0.03), 1.5, 0.7, 6); fx.glow(p, 0xff7040, b.r * 0.3, 1.5, 0.5); }
    else if (k === 'star') { fx.glow(p, 0xffe0a0, d * 0.12, 2, 0.8); fx.glow(p, 0xffffff, d * 0.04, 6); fx.glow(p, 0x80e0ff, Math.max(b.r, d * 0.07), 1.2, 0.5, 6); }
    else if (k === 'scan') fx.glow(p, 0x80e0ff, Math.max(b.r, d * 0.05), 1.5, 0.6, 6);
    else if (k === 'signal' || k === 'lock' || k === 'flame') { fx.glow(p, k === 'lock' ? 0xff6040 : k === 'flame' ? 0xffa040 : 0x80ffd0, Math.max(b.r, d * 0.03) * (1 + 0.2 * Math.sin(t * 6)), 3); fx.glow(p, 0xffffff, d * 0.05, 1.5, 0.7, 6); }
    else if (k === 'mote') { fx.glow(p, 0xa0e0ff, b.r * 0.8, 1.5, 0.8, 3); fx.glow(p, 0xa0e0ff, b.r * 0.5, 1, 0.5); }
    else if (k === 'drop') { fx.glow(p, 0x80c8ff, b.r * 0.6, 2); for (let i = 0; i < 5; i++) fx.glow(add(p, [Math.sin(i * 2 + t) * 5, Math.cos(i * 3 + t) * 5, Math.sin(i * 5) * 5]), 0xc0e8ff, 1.5, 2); }
    else if (k === 'seam') fx.glow(p, 0xa0d0ff, 0.35, 1.5, 0.6 + 0.3 * Math.sin(t * 5));
    else fx.glow(p, 0xffe0a0, this.inside ? 0.5 : 2, 1.5, 0.7);
  }

  // ------------------------------------------------------------ skirmish dressing
  drawMatch(m) {
    if (!this.flags.length && !this.flagLoad) {
      const gen = this.gen;
      this.flagLoad = Promise.all([model('standard'), model('gunship')]).then(([s, g]) => {
        if (gen !== this.gen) return;
        this.flags = [0, 1].map(t => { const o = teamify(instance(s), t); o.scale.setScalar(1.6); this.root.add(o); return o; });
        this.pads = [0, 1].map(t => { const o = teamify(instance(g), t); this.root.add(o); return o; }); this.flagLoad = null;
      });
    }
    m.flags.forEach((f, i) => {
      const o = this.flags[i]; if (!o) return;
      const c = f.by && m.sim.get(f.by);
      if (c === m.sim.me && c && !this.third) { o.visible = false; return; }
      o.visible = true;
      const p = c ? add(c.p, qrot(c.q, [0, 1.0, 1.2])) : f.p;
      o.position.set(p[0], p[1] + (c ? 0 : Math.sin(this.time * 2) * 0.5), p[2]); o.scale.setScalar(c ? 0.8 : 1.6);
      if (c) { const d = len(c.v) > 3 ? c.v : fwd(c.q); o.rotation.y = Math.atan2(d[2], -d[0]) + 0.5 + Math.sin(this.time * 7) * 0.15; } else o.rotation.y = this.time;
      this.fx.glow(p, TEAMSHOT[i], c ? 3.5 : 8, 1.5, c ? 0.5 : 0.7);
      if (!c) this.fx.line(add(f.home, [0, -4, 0]), add(f.home, [0, 120, 0]), TEAMSHOT[i], 0.8, 0.25, 2);
    });
    m.ships.forEach((s, i) => { const o = this.pads?.[i]; if (!o) return; o.visible = s.ready; const B = m.w.bases[i]; o.position.set(B.pad[0], B.pad[1] + Math.sin(this.time) * 0.4, B.pad[2]); o.quaternion.set(...qlook(B.f)); });
  }

  /** Project to screen pixels; z > 0 when in front. */
  project(p, out = {}) {
    V3.set(p[0], p[1], p[2]).applyMatrix4(this.R.cam.matrixWorldInverse);
    out.front = V3.z < 0; out.vx = V3.x; out.vy = V3.y;
    V3.applyMatrix4(this.R.cam.projectionMatrix);
    out.x = (V3.x * 0.5 + 0.5) * this.R.cssW; out.y = (0.5 - V3.y * 0.5) * this.R.cssH;
    return out;
  }
}
