// Draws a fight, a search or the co-op dig.
import { THREE, model, modelSize } from './world.js';
import { extraLook, lookFor, TYPES } from '../core/cast.js';
import { T, FEEL } from '../core/tuning.js';
import * as N from '../core/net.js';
import { damp, clamp } from '../core/util.js';
import { Batch } from './gfx/build.js';
import { plain, finish } from './gfx/materials.js';
import { Combat } from './gfx/light/combat.js';

const STRIKES = ['jab', 'cross', 'kick'];

// an army shipping crate with its number stencilled on every side
function stencilled(n, texs) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 384; const g = c.getContext('2d');
  let s = n * 7 + 3; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 6; i++) {
    const y = i * 64, v = 62 + r() * 16; g.fillStyle = `rgb(${v},${v + 8},${v - 22})`; g.fillRect(0, y, 512, 64);
    for (let k = 0; k < 40; k++) { g.fillStyle = r() < 0.5 ? '#00000018' : '#ffffff0c'; g.fillRect(r() * 512 - 60, y + r() * 64, 60 + r() * 200, 1 + r() * 3); }
    g.fillStyle = '#00000070'; g.fillRect(0, y, 512, 3);
  }
  g.fillStyle = '#e9e0bc'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = 'bold 30px Type, monospace'; g.fillText('U.S. ARMY  LOT', 256, 100);
  g.font = 'bold 150px Cond, Impact, sans-serif'; g.fillText(String(n), 256, 200, 380);
  g.font = 'bold 26px Type, monospace'; g.fillText('THIS SIDE UP', 256, 296);
  for (let k = 0; k < 500; k++) { g.fillStyle = '#4a503055'; g.fillRect(r() * 512, r() * 384, 2 + r() * 8, 1 + r() * 3); }
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; texs.push(tex);
  const grp = new THREE.Group(), W = 1.2, H = 0.9;
  const bump = new THREE.CanvasTexture(c); texs.push(bump);
  const face = finish(new THREE.MeshStandardMaterial({ map: tex, bumpMap: bump, bumpScale: 1.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22, roughness: 0.85 }));
  const o = new THREE.Mesh(new THREE.BoxGeometry(W, H, W), face); o.position.y = H / 2 + 0.08; o.castShadow = o.receiveShadow = true; o.userData.own = true; grp.add(o);
  const b = new Batch(), wood = plain(0x3c4228, 0.9), add = (w, h, d, x, y, z) => b.box(wood, w, h, d, x, y - h / 2, z, { cls: 2, age: 0.8 });
  add(W + 0.08, 0.1, W + 0.08, 0, H + 0.1, 0); add(W + 0.08, 0.1, W + 0.08, 0, 0.05, 0);
  for (const x of [-1, 1]) for (const z of [-1, 1]) add(0.12, H, 0.12, x * W / 2, H / 2 + 0.08, z * W / 2);
  grp.add(b.build());
  grp.rotation.y = (n % 7) * 0.1 - 0.3; return grp;
}

export class ArenaView {
  constructor(world, m, hero, sound, era = 40) {
    this.w = world; this.m = m; this.sound = sound; this.era = era; this.foes = new Map(); this.items = new Map(); this.discs = new Map(); this.misc = new Map(); this.blipT = 0; this.stopT = 0; this.slowT = 0;
    const S = m.S, p = m.p; this.swim = !!m.set.swim; this.lift = this.swim ? 2.2 : 0;
    const hold = m.gun || S.hold || null;
    if (S.rov) { this.rov = world.add(model('rov')); this.rov.scale.setScalar(1.5); }
    else {
      this.me = world.actor({ ...hero, hold, hat: m.gun && era === 40 && !hero.hat && hero.body === 'marine' ? 'helmet' : hero.hat }, p.x, p.z, p.yaw);
      this.me.armed = m.gun ? 'gun' : m.melee ? 'melee' : null; if (this.swim) { this.me.play('swim'); this.me.pitch = 1.2; }
    }
    this.allies = m.allies.map((a, i) => { const o = world.actor({ ...extraLook(a.look, i + 3, era), hold: m.armed ? 'rifle' : null }, a.x, a.z, a.yaw); if (m.armed) o.armed = 'gun'; return o; });
    for (const it of m.items) this.items.set(it.id, this.item(it));
    if (m.chaser) { this.chaser = world.add(model('lizard')); this.chaser.scale.setScalar(1.5); }
    if (S.sense === 'glow' && m.items.length) { const l = m.items[m.items.length - 1]; world.fx.emit('fire', l.x, world.h(l.x, l.z), l.z - 3, 3); world.fx.emit('column', l.x, 3, l.z - 3, 2); world.R.setLamps([...world.R.lamps, { x: l.x, y: 4, z: l.z - 3, color: 0xff7020, power: 200, range: 50, pri: 5000, flicker: 0.2 }]); }
    world.snapCam(p.x, p.z, p.yaw); if (m.armed && !m.melee) world.orbit.pitch = 0.16;
    world.R.lens.play = m.armed ? T.dofCombatK / T.dofPlayK : 0.6;
    if (!this.swim) this.war = world.combat = new Combat(world);
    if (m.w) this.initDig();
  }
  y(x, z) { return this.w.h(x, z) + this.lift; }
  // screen-space markers over people and things
  tag(cls) { const t = document.createElement('div'); t.className = 'tag ' + cls; t.append(document.createElement('i')); t.style.display = 'none'; document.getElementById('tags')?.append(t); (this.tags ||= []).push(t); return t; }
  place(t, x, y, z, on = true, edge = false) {
    if (!t) return; const P = this._p ||= {};
    if (on) this.w.project(x, y, z, P);
    let show = on && P.on, sx = P.x, sy = P.y;
    if (on && !P.on && edge) { // point toward threats off screen
      const a = Math.atan2(x - this.m.p.x, z - this.m.p.z) - this.w.orbit.yaw, W = this.w.W, H = this.w.H;
      sx = W / 2 - Math.sin(a) * W * 0.42; sy = H / 2 - Math.cos(a) * H * 0.36; show = true;
    }
    t.style.display = show ? '' : 'none'; if (show) t.style.transform = `translate(${sx | 0}px,${sy | 0}px) translate(-50%,-100%)`;
  }
  item(it) {
    const w = this.w, g = w.add(new THREE.Group()); g.position.set(it.x, this.w.h(it.x, it.z) + (this.swim ? 1 : 0), it.z);
    let name = it.prop; const flat = ['papers', 'goldbar', 'coconut', 'lantern', 'flag'].includes(name);
    if (name === 'truck') name = 'papers';
    const o = model(name), size = Math.max(...modelSize(name)); let s = clamp(0.7 / size, 1, 3); if (['flag', 'tripod', 'hatch', 'campfire', 'cache'].includes(name)) s = 1; if (name === 'buoy') s = 0.6;
    o.scale.setScalar(s); o.rotation.y = it.id * 1.7;
    if (flat && name !== 'flag' && name !== 'coconut' && !this.swim) { const c = model(this.era === 40 ? 'mcrate' : 'crate'); c.scale.setScalar(1.3); g.add(c); o.position.y = modelSize(this.era === 40 ? 'mcrate' : 'crate')[1] * 1.3; }
    if (name === 'hatch') { o.rotation.x = -Math.PI / 2; o.position.set(0, 0.1, 1.1); o.rotation.y = 0; }
    if (it.prop === 'truck') { const t = model('truck'); t.position.set(2.6, 0, 0); t.scale.setScalar(0.9); g.add(t); }
    if (this.m.S.decoys && name === 'coconut') {
      o.visible = false; const col = it.decoy ? 0xd02818 : 0x58c030, mt = finish(new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.35, roughness: 0.45 }));
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 10), mt); f.userData.own = true; f.position.set(Math.cos(i * 2.1) * 0.25, it.decoy ? 0.12 : 0.26, Math.sin(i * 2.1) * 0.25); if (it.decoy) f.scale.set(1.4, 0.55, 1.4); else f.scale.set(0.75, 1.4, 0.75); g.add(f); }
    }
    g.add(o);
    if (!this.swim && o.visible && name !== 'hatch') w.cast(o, flat && name !== 'flag' && name !== 'coconut' ? 'crate' : name, flat && name !== 'flag' && name !== 'coconut' ? 1.3 : s);
    const b = w.beacon(it.x, it.z, this.m.S.decoys ? 0x9ad0ff : 0xffc860, { r: 0.9, h: this.m.set.indoor ? 2.5 : this.m.S.decoys ? 2.5 : 5, k: this.m.S.decoys ? 0.4 : 0.6 }); b.position.y = g.position.y + 0.05; if (this.m.set.indoor) b.userData.gy = 1.8;
    if (this.m.S.decoys && name === 'mcrate') { o.visible = false; g.add(stencilled(it.tag, this.texs ||= [])); b.userData.gem.visible = false; }
    return { g, b, o };
  }
  foe(f) {
    let v = this.foes.get(f.id); if (v) return v;
    const look = { ...(TYPES[f.look] ? extraLook(f.look, f.id, this.era) : lookFor('Sergeant Frick')), hold: this.m.melee || f.kind === 'rusher' ? null : f.kind === 'heavy' ? 'tommy' : 'rifle' };
    if (f.boss) Object.assign(look, { w: 1.15, h: 1.06, hat: null }); if (f.kind === 'heavy') look.w = 1.15;
    const a = this.w.actor(look, f.x, f.z, f.yaw); a.armed = look.hold ? 'gun' : 'melee';
    v = { a, st: '', tag: this.tag('foe') }; if (f.kind === 'guard') v.cone = this.w.cone(T.sightM * (this.m.easy ? 0.8 : 1), T.sightDeg);
    this.foes.set(f.id, v); return v;
  }
  initDig() {
    const w = this.w; this.caches = []; this.crew = new Map();
    this.dropB = w.beacon(N.DROP.x, N.DROP.z, 0x60ff90, { r: 3.5, h: 8 });
    this.postB = N.POSTS.map(p => w.beacon(p.x, p.z, 0x60b0ff, { r: 2.5, h: 6 }));
  }
  pan(x, z) { const dx = x - this.m.p.x, dz = z - this.m.p.z, yaw = this.w.orbit.yaw, d = Math.hypot(dx, dz) || 1; return { pan: clamp1((-Math.cos(yaw) * dx + Math.sin(yaw) * dz) / d) * 0.8, vol: Math.max(0, Math.min(1, 1.2 - d / 45)) * 0.8 + 0.2 }; }

  // returns a time scale for hit stop and slow motion
  get scale() { return this.stopT > 0 ? 0.05 : this.slowT > 0 ? T.slowMoScale : 1; }

  event(e) {
    const w = this.w, m = this.m, s = (n, o) => this.sound?.play(n, o), p = m.p, Y = (x, z, k = 1.3) => this.y(x, z) + k;
    switch (e.type) {
      case 'shot': {
        const v = e.mine ? this.me : this.foes.get(e.id)?.a || this.allies[m.allies.findIndex(q => q.id === e.id)];
        if (v) { v.aim = 1; v.play('shoot'); }
        this.war?.shot(e, v, e.mine && !!m.S.heavy);
        if (e.mine) { w.kick(0.08); s('shot', { vol: 0.55 }); } else s('eshot', this.pan(e.x, e.z));
        break;
      }
      case 'hit': { const v = this.foes.get(e.id); v?.a.hit(); if (this.war) { const close = m.melee || !m.gun && !m.w; if (close || e.mine && !this.war.lastDir) { const d = Math.hypot(e.x - p.x, e.z - p.z) || 1; this.war.lastDir = [(e.x - p.x) / d, (e.z - p.z) / d]; } if ((e.n || 0) < T.grenadeDamage) this.war.struck(e.x, Y(e.x, e.z, 0), e.z, close, (e.n || 20) > 30 ? 1.5 : 1); } if (e.mine) { s(m.melee ? 'punch' : 'hit', { vol: 0.7 }); if (m.melee) { w.kick(0.25); if (FEEL.hitStop) this.stopT = T.hitStopS; } this.marker = 0.15; } break; }
      case 'kill': { const v = this.foes.get(e.id); v?.a.play('down'); this.war?.fell(e.x, e.z, v?.a); s('kill', this.pan(e.x, e.z)); w.kick(m.melee ? 0.45 : 0.2); if (m.melee && FEEL.hitStop) this.stopT = T.killStopS; if (e.last && FEEL.slowMo && w.motion > 0.3) this.slowT = T.slowMoS; break; }
      case 'strike': this.me.play('strike', STRIKES[e.n]); if (!e.hit) s('swing'); break;
      case 'throw': this.me.play('strike', 'heavy'); s('punch', { pitch: 0.7 }); w.kick(0.5); break;
      case 'swing': this.foes.get(e.id)?.a.play('strike', 'cross'); s('swing', { vol: 0.6 }); break;
      case 'wind': s('wind', { ...this.pan(e.x, e.z), gap: 0.2 }); break;
      case 'hurt': w.kick(T.traumaPerHit + 0.15); w.R.fx.hurt = Math.min(1, 0.5 + e.n / 30) * w.flashK; s('hurt'); if (this.me && !m.gun) this.me.play('hurt'); else this.me?.hit(); this.onHurt?.(); break;
      case 'roll': this.me?.play('roll'); s('roll'); if (this.war) { const a = p.ra ?? p.yaw, dx = Math.sin(a), dz = Math.cos(a); this.war.scuff(p.x, p.z, 1, -dx * 0.5, -dz * 0.5); this.war.after(0.15, () => this.war.scuff(p.x, p.z, 0.7, dx * 0.5, dz * 0.5)); this.war.after(0.3, () => this.war.scuff(p.x, p.z, 0.8, dx * 0.5, dz * 0.5)); } break;
      case 'dodge': s('whoosh'); break;
      case 'reload': s('reload'); break;
      case 'lob': s('swing'); this.me?.play('strike', 'throw'); break;
      case 'deny': s('deny', { gap: 0.3 }); break;
      case 'warn': if (this.war) { if (m.S.steam) this.war.steam(e.x, e.z, true); else this.war.incoming(e.x, e.z, e.t || T.blastWarnS); } s(m.S.steam ? 'steam' : 'warn', { ...this.pan(e.x, e.z), vol: m.S.steam ? 0.3 : 1.5 }); break;
      case 'blast': { const y = this.y(e.x, e.z); if (!this.war) w.fx.explode(e.x, y, e.z, 0.6); else if (e.steam) this.war.steam(e.x, e.z); else this.war.blast(e.x, e.z, T.blastFxK * (e.mine ? 1.1 : 1)); const d = Math.hypot(e.x - p.x, e.z - p.z); w.kick(T.traumaPerBlast * Math.max(0, Math.min(1, 1.3 - d / 20))); s(e.steam ? 'steam' : 'blast', this.pan(e.x, e.z)); break; }
      case 'roar': s('roar'); break;
      case 'wave': s('wave'); break;
      case 'suspect': s('suspect', { gap: 1 }); break;
      case 'spotted': s('alarm'); w.flash(0.3, 0xff2010); w.snapCam(p.x, p.z, p.yaw); break;
      case 'use': if (this.me && !this.swim && (m.S.hidden || !m.hunt)) { this.me.play('use'); } break;
      case 'collect': { w.glint(e.x, Y(e.x, e.z, 1), e.z); s(/gold/.test(m.items.find(i => i.id === e.id)?.prop) ? 'gold' : 'collect'); const v = this.items.get(e.id); if (v) { w.remove(v.b); if (!['flag', 'tripod', 'hatch', 'valve', 'truck'].includes(m.S.prop)) w.remove(v.g); } break; }
      case 'decoy': { s('bad'); const v = this.items.get(e.id); if (v) w.remove(v.b); break; }
      case 'reveal': w.glint(e.x, Y(e.x, e.z, 1), e.z, [1, 3, 2]); s('hint'); break;
      case 'mine': s('blip', { n: 1 }); break;
      case 'objective': s('hint'); break;
      // the dig
      case 'dig': w.dust(e.x, Y(e.x, e.z, 0.2), e.z, 5); s('dig'); break;
      case 'found': w.glint(e.x, Y(e.x, e.z, 1), e.z, [1, 2, 4]); s('ping'); break;
      case 'opened': w.glint(e.x, Y(e.x, e.z, 1), e.z); w.dust(e.x, Y(e.x, e.z, 0.2), e.z, 10); s('gold', this.pan(e.x, e.z)); break;
      case 'taken': if (e.mine) s('collect'); break;
      case 'banked': w.glint(N.DROP.x, Y(N.DROP.x, N.DROP.z, 1.5), N.DROP.z); s('gold'); break;
      case 'lost': s('bad'); break;
      case 'rivals': s('alarm'); break;
      case 'downed': s('lose'); w.snapCam(p.x, p.z, Math.PI); break;
      case 'good': s('good'); break; case 'bad': s('bad'); break;
      case 'round': for (const c of this.caches || []) { w.remove(c.g); w.remove(c.b); } this.caches = []; w.snapCam(p.x, p.z, Math.PI); break;
      case 'result': s(e.won ? 'win' : 'lose'); break;
    }
  }

  frame(dt, raw = dt) {
    const w = this.w, m = this.m, p = m.p; this.stopT -= raw; this.slowT -= raw; this.marker = (this.marker || 0) - raw;
    const y = this.y(p.x, p.z);
    if (this.rov) { this.rov.position.set(p.x, y + 0.8 + Math.sin(w.time * 2) * 0.1, p.z); this.rov.rotation.set(p.speed * 0.05, p.yaw, 0, 'YXZ'); }
    else {
      const a = this.me; a.x = p.x; a.z = p.z; a.y = y; a.yaw = p.yaw; a.speed = p.speed; a.aim = p.aim > 0 ? 1 : 0; a.crouch = p.sneak;
      const busy = (p.use > 0 && (m.S.hidden || !m.hunt) && p.speed < 1) || p.digging > 0;
      if (busy && a.state === 'move') a.play('use'); else if (!busy && a.state === 'use') a.play('move');
      if (m.status === 'lost' && p.hp <= 0 && a.state !== 'down') a.play('down');
      a.root.visible = w.cur > 0.9 || !w.cur;
    }
    // foes
    const seen = new Set();
    for (const f of m.foes) {
      seen.add(f.id); const v = this.foe(f), a = v.a; a.x = f.x; a.z = f.z; a.y = w.h(f.x, f.z); a.yaw = f.yaw; a.speed = f.speed;
      if (f.hp <= 0) { this.place(v.tag, 0, 0, 0, false); if (a.state !== 'down') a.play('down'); a.setRim(0); if (f.gone > 5) a.y -= (f.gone - 5) * 0.5; continue; }
      a.aim = f.st === 'wind' ? 1 : 0;
      if (f.st !== v.st) { if (f.st === 'stun') a.play('clip', 'stun'); else if (v.st === 'stun') a.play('move'); else if (f.st === 'wind' && !a.held) a.play('clip', 'lungeWind'); else if (a.state === 'clip') a.play('move'); v.st = f.st; }
      a.setRim(f.st === 'wind' ? 0xff3010 : 0xff6040, f.st === 'wind' ? 2.5 : 0.5);
      const guard = f.kind === 'guard', hot = guard ? f.aware > 0.1 : f.st === 'wind', cls = hot ? (guard && f.aware < 0.6 ? 'tag foe q' : 'tag foe') : 'tag foe dot';
      if (v.tag.className !== cls) v.tag.className = cls;
      this.place(v.tag, f.x, a.y + 2.3, f.z, hot || !guard, hot && !guard);
      if (v.cone) { v.cone.position.set(f.x, a.y + 0.15, f.z); v.cone.rotation.y = f.yaw; const k = p.sneak ? T.sneakSightMul : 1; v.cone.scale.setScalar(damp(v.cone.scale.x, k, 8, dt)); v.cone.material.color.setHSL(0.12 - f.aware * 0.12, 1, 0.55); v.cone.material.opacity = 0.3 + f.aware * 0.35; }
    }
    for (const [id, v] of this.foes) if (!seen.has(id)) { w.drop(v.a); w.remove(v.cone); v.tag.remove(); this.foes.delete(id); }
    m.allies.forEach((q, i) => { const a = this.allies[i]; a.root.visible = Math.hypot(q.x - w.cpos.x, q.z - w.cpos.z) > 1.5; a.x = q.x; a.z = q.z; a.y = w.h(q.x, q.z); a.yaw = q.yaw; a.speed = q.speed; a.aim = q.engaged && q.speed < 1 ? 1 : 0; });
    // items
    const act = new Set(m.active);
    for (const it of m.items) { const v = this.items.get(it.id); if (!v) continue; if (it.done) continue; const on = act.has(it); v.g.visible = on && !it.hidden; v.b.visible = on && !it.hidden; }
    if (m.exit?.open && !this.exitB) this.exitB = w.beacon(m.exit.x, m.exit.z, 0x60ff90, { r: 2.2, h: m.set.indoor ? 3 : 10 });
    for (const b of m.blasts) { let d = this.discs.get(b.id); if (!d) this.discs.set(b.id, d = w.disc(b.x, b.z, b.r)); const k = 1 - b.t / b.T; d.userData.fill.scale.setScalar(Math.max(0.05, k)); }
    for (const [id, d] of this.discs) if (!m.blasts.some(b => b.id === id)) { w.remove(d); this.discs.delete(id); }
    for (const q of m.mines) if (q.seen && !this.misc.has(q)) this.misc.set(q, w.disc(q.x, q.z, 0.9, 0xff4020));
    for (const [q, d] of this.misc) if (q.gone) { w.remove(d); this.misc.delete(q); }
    this.war?.lob(m.nades);
    if (this.chaser) { const c = m.chaser; this.chaser.position.set(c.x, w.h(c.x, c.z), c.z); this.chaser.rotation.set(c.st === 'wind' ? -0.15 : 0, c.yaw + Math.sin(w.time * 12) * 0.08 * Math.min(1, c.speed), 0, 'YXZ'); }
    // detector tone and hidden-target shimmer
    if (m.hunt && ['metal', 'sound'].includes(m.S.sense) && !m.over) {
      const sg = m.signal; this.blipT -= dt;
      if (sg > 0.05 && this.blipT <= 0) { this.blipT = 1.1 - sg * 0.95; this.sound?.play(m.S.sense === 'sound' ? 'card' : 'blip', { n: sg, vol: m.S.sense === 'sound' ? 1 + sg * 3 : 1, ...(m.target && !m.mines.length ? { pan: this.pan(m.target.x, m.target.z).pan } : {}) }); }
    }
    if (m.w) this.frameDig(dt);
    w.follow({ x: p.x, z: p.z, y, yaw: p.yaw, speed: p.speed }, raw, { dist: m.armed && !m.melee && !m.w ? T.camCombatDistM : m.melee ? 4.6 : m.S.sneak ? 6 : 4.8, shoulder: m.armed && !m.melee ? 0.7 : 0.3, auto: this.autoCam && !(m.armed && !m.melee) ? 1 : 0 });
  }
  frameDig() {
    const w = this.w, m = this.m, W = m.w;
    W.c.forEach((c, i) => {
      let v = this.caches[i]; const st = c[0];
      if (!v) { const at = m.pos(i); v = this.caches[i] = { at, st: -1 }; }
      if (v.st !== st) {
        w.remove(v.g); w.remove(v.b); v.g = v.b = null; v.st = st; const { x, z } = v.at;
        if (st === N.CS.FOUND) { v.g = w.prop('cache', x, z, i, 1.2); v.b = w.beacon(x, z, 0xffc860, { r: 2, h: 10 }); }
        if (st === N.CS.OPEN) { v.g = w.prop('goldstack', x, z, i, 1.6); v.b = w.beacon(x, z, 0xffe040, { r: 2, h: 12, k: 1.5 }); }
        if (st === N.CS.LOST) v.g = w.prop('rubblepile', x, z, i, 0.5);
      }
      if (v.b && st === N.CS.FOUND) { const hot = W.rv[0] === i; v.b.userData.ring.material.color.set(hot ? 0xff2010 : 0xffc860); v.b.userData.beam.material.color.set(hot ? 0xff2010 : 0xffc860); v.g.position.y = w.h(v.at.x, v.at.z) + c[1] / N.R.digNeed * 0.4; }
    });
    const hid = N.count(W, N.CS.HIDDEN) > 0; this.postB.forEach(b => b.visible = hid && W.ph === N.PH.PLAY);
    this.me.carry(m.p.carry);
    const want = m.p.digging > 0 ? 'shovel' : m.p.carry ? null : 'pistol';
    if (this.me.held !== want && this.me.ready) { this.me.hold(want); this.me.armed = want === 'pistol' ? 'gun' : null; }
    for (const [id, b] of m.bots) {
      let a = this.crew.get(id); if (!a) this.crew.set(id, a = w.actor(lookFor(['Doug Shaftoe', 'Amy Shaftoe', 'Jackie Woo'][-id - 1], 90), b.x, b.z));
      a.x = b.x; a.z = b.z; a.y = w.h(b.x, b.z); a.yaw = b.yaw; a.speed = b.speed;
      if (b.work && !b.dig) { a.digKit(false, false); if (a.state !== 'use') a.play('use'); } else a.digKit(b.work && b.dig, b.carry);
    }
    for (const [id, a] of this.crew) if (!m.bots.has(id)) { w.drop(a); this.crew.delete(id); }
  }
  destroy() { this.war?.dispose(); for (const t of this.tags || []) t.remove(); for (const t of this.texs || []) t.dispose(); this.w.clearDyn(); this.w.fx.emitters = []; if (this.w.set) { for (const f of this.w.set.fx) this.w.fx.emit(...f); } }
}
const clamp1 = v => Math.max(-1, Math.min(1, v));
