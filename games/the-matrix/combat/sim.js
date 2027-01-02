// Combat simulation: the object behind g.combat and g.fight. API in combat/README.md.
// Must stay free of DOM and three.js imports.
import { WEAPONS, KITS } from '../core/vocab.js';
import { clamp, damp, dist, dist2, norm, sub, madd, yawTo, wrap, len } from '../core/util.js';
import { TUNE, ARCH, GUNS, MOVES } from './tuning.js';
import { makeFighter, live, isGun, gunOf, dirTo, setState, play, stopOwn, ownAct, separate, clearSpot, surfaceOf } from './body.js';
import * as ML from './melee.js';
import * as AI from './ai.js';
import * as P from './player.js';
import { updateBullets, updatePickups, fireAt, fireHero, idleClip, nearestPickup } from './guns.js';
import { time, powers, bulletTime } from './powers.js';
import { CombatCam } from './camera.js';
import { Barks } from './barks.js';
import { bot } from './bot.js';
import { net } from './net.js';
import { updateRing } from './ring.js';
import { touchPads, touchFor, touchHint, syncRoam, asked } from './touch.js';
import { leaveCover, coverAllowed, findCover, eyeFrom, ducked } from './cover.js';

export { TUNE, ARCH, MOVES };
export function create(g) { return new Combat(g); }

const COUNTED = ['light', 'heavy', 'counter', 'parry', 'dodge', 'perfectDodge', 'block', 'throw', 'disarm', 'finisher', 'kill', 'focus', 'dive', 'nearMiss', 'headshot', 'breakFree', 'guardBreak', 'special', 'stopped', 'absorb', 'bulletTime', 'cover', 'clash'];

class Combat {
  constructor(g) {
    this.g = g; this.tune = TUNE;
    // settings that outlive a beat
    this.boost = { dmg: 1, taken: 1 }; this.noSlow = false; this.net = null; this.fails = {}; this.taught = new Set();
    this.records = {};
    this.dir = new AI.Director(this); this.camera = new CombatCam(this); this.barks = new Barks(this);
    this.speedMul = 1; this.walkOnly = false; this.kitHud = false;
    this.reset();
  }
  get diff() { return TUNE.difficulty[clamp(Math.round(this.difficulty ?? this.g.difficulty ?? 1), 0, 2)]; }

  reset() {
    if (this.g.cam) this.camera?.reset();
    this.barks?.reset(); this.dir?.reset();
    Object.assign(this, { fighters: [], bullets: [], pickups: [], enc: null, focus: TUNE.focus.startFrac, focusing: false, combo: 0, cool: 0, coyote: 0, buffer: 0, hud: null, waves: 0,
      slowmo: null, ownScale: null, ramp: null, focusRest: 0, hitMark: null, callouts: [], counts: {}, alarmAt: null, thr: {}, pathBudget: 2, pressure: 1, staged: null, corpses: [], propHp: new Map(), outbox: [], roster: [], botS: {}, seq: 0, swapPad: false, specialPad: false, extraPad: null, roam: null, roamT: 0, hintLog: null, respawning: null, hbT: 0, lockT: 0, prT: 0, prCache: null, nBlocked: 0, nHurt: 0, _soft: null, _softN: -1, lastHurt: null, intensityT: 0, beatT: 0, ring: null });
    for (const k of COUNTED) this.counts[k] = 0;
  }

  // ------------------------------------------------------------ possession and arms
  possess(a, o = {}) {
    const again = a.f?.hero && a.f.main;
    if (again) {
      // g.abilities() re-possesses: keep health, ammunition and momentum
      if (o.hp && o.hp !== a.maxHp) { const fr = a.hp / a.maxHp; a.maxHp = o.hp; a.hp = o.hp * (this.enc ? fr : 1); }
      if (!a.alive) { a.alive = true; a.hp = a.maxHp; a.stopAnim(); }
      if (o.speed) a.f.speedMul = o.speed;
      if (o.walkOnly !== undefined) a.f.walkOnly = !!o.walkOnly; else if (this.enc) a.f.walkOnly = false;
    } else {
      if (a.f) { this.interrupt(a); this.dir.free(a); }
      a.hp = a.maxHp = o.hp || 100; a.alive = true; a.hpFloor = 0;
      a.f = P.initHero(makeFighter({ main: true, speedMul: o.speed || 1, walkOnly: !!o.walkOnly, def: o }));
      if (isGun(a.weapon)) this.arm(a, a.weapon, o.ammo);
    }
    const f = a.f;
    if (o.floor) a.hpFloor = o.floor * a.maxHp;
    for (const k of ['style', 'leapMode', 'flyCeil', 'flyLevel', 'noFallKill', 'perks']) if (o[k] !== undefined) f[k] = o[k];
    if (o.weapons) for (const w of o.weapons) this.give(a, w, undefined, { equip: false });
    if (o.fly) { a.mode = 'fly'; a.grounded = false; f.flyT = 1; }
    this.speedMul = f.speedMul; this.walkOnly = f.walkOnly;
    a.ctrl = (act, dt) => this.controlPlayer(act, dt);
    this.camera.attach();
  }
  release(a) {
    if (!a) return;
    if (a.f) { this.interrupt(a); if (a.f.ownBase && a.base === a.f.ownBase) a.base = a.f.scriptBase || 'idle'; if (a.f.scaled) a.timeScale = 1; }
    if (a === this.g.player && this.focusing) this.setFocus(false);
    a.ctrl = null; a.f = null; a.aim = null; this.fighters = this.fighters.filter(x => x !== a);
  }
  can(a, k) { if (!a) return false; if (a.f?.kit) return a.f.kit.has(k); return a === this.g.player ? this.g.can(k) : false; }

  arm(a, w, ammo) {
    if (!a) return;
    w = w || 'fists'; const W = WEAPONS[w] || WEAPONS.fists; if (!WEAPONS[w]) { this.g.warn(`unknown weapon ${w}`); w = 'fists'; }
    a.f ||= makeFighter();
    const f = a.f;
    const prev = f.held || a.weapon;   // g.arm writes a.weapon before calling here
    if (f.hero && isGun(prev) && prev !== w) this.stash(a, prev);
    f.held = w;
    a.weapon = w; f.reload = 0; f.autoReload = 0; f.bloom = 0; f.spin = 0; f.holstered = false; f.mag = undefined;
    f.ammo = W.mag || 0; f.reserve = ammo ?? (W.mag || 0) * TUNE.gun.reserveMags;
    if (f.hero && W.kind === 'gun') { f.slots ||= []; if (!f.slots.find(s => s.weapon === w)) { f.slots.push({ weapon: w, ammo: f.ammo, reserve: f.reserve }); if (f.slots.length > TUNE.gun.maxSlots) f.slots.shift(); } }
    for (const s of ['handR', 'handL']) if (WEAPONS[a.held[s]]) a.hold(null, s);
    if (W.kind === 'gun') { const m = w.replace('dual_', ''); a.hold(m, 'handR'); if (w.startsWith('dual_')) a.hold(m, 'handL'); }
    else if (f.arch && !f.hero) f.stance = f.def.stance || f.arch.stance || 'fight_idle';
    if (f.arch && !f.hero && W.kind === 'gun') f.stance = idleClip(w, a);
    this.g.event('arm', { actor: a, weapon: w });
  }
  stash(a, w = a.weapon) { const s = a.f?.slots?.find(s => s.weapon === w); if (s) { s.ammo = a.f.ammo; s.reserve = a.f.reserve; } }
  slotFor(a, w) { const base = w.replace('dual_', ''); return a.f.slots?.find(s => s.weapon === w) || a.f.slots?.find(s => s.weapon.replace('dual_', '') === base) || null; }
  // Add a weapon to a hero's inventory.
  give(a, w, ammo, o = {}) {
    a = this.g.actor(a); if (!a?.f || !isGun(w)) return;
    const W = WEAPONS[w], total = ammo ?? W.mag * (1 + TUNE.gun.dropAmmoMags), s = a.f.slots.find(s => s.weapon === w);
    if (s) { if (a.weapon === w) a.f.reserve += total; else s.reserve += total; if (o.equip) this.equip(a, w); return; }
    const mag = Math.min(W.mag, total);
    if (o.equip !== false) { const prev = a.weapon; this.arm(a, w, total - mag); a.f.ammo = mag; if (o.replace && isGun(prev)) a.f.slots = a.f.slots.filter(s => s.weapon !== prev); play(a, 'draw', { upper: true }); }
    else { a.f.slots.push({ weapon: w, ammo: mag, reserve: total - mag }); if (a.f.slots.length > TUNE.gun.maxSlots) a.f.slots.splice(a.f.slots[0].weapon === a.weapon ? 1 : 0, 1); if (a === this.g.player && this.enc) this.hintOnce('swap', 'Press {swap} to change weapons.'); }
  }
  equip(a, w) {
    this.stash(a); const s = a.f.slots.find(s => s.weapon === w);
    if (!s) { this.arm(a, 'fists'); play(a, 'holster', { upper: true }); }
    else { this.arm(a, w, s.reserve); a.f.ammo = s.ammo; play(a, 'draw', { upper: true }); this.sfx('cock', a, { vol: 0.6 }); }
    a.f.cool = TUNE.gun.swapSec; a.f.dryT = 0;
  }
  swap(a) {
    const L = [...a.f.slots.map(s => s.weapon)]; if (this.can(a, 'melee')) L.push('fists'); if (L.length < 2) return;
    this.equip(a, L[(L.indexOf(a.weapon) + 1) % L.length]);
  }
  outOfAmmo(a, dt) {
    const f = a.f, spec = this.enc?.spec || {}; f.dryT = (f.dryT || 0) + dt;
    if (f.dryT < 0.4) return;
    const other = f.slots.find(s => s.weapon !== a.weapon && s.ammo + s.reserve > 0);
    if (other) { const w = a.weapon; this.equip(a, other.weapon); f.slots = f.slots.filter(s => s.weapon !== w); return; }
    // Story fights never strand the player: resupply unless the encounter opts into scarcity.
    if (spec.scarce) { if (this.can(a, 'melee')) { const w = a.weapon; this.equip(a, 'fists'); f.slots = f.slots.filter(s => s.weapon !== w); } return; }
    if (f.dryT > 0.5 && !f.dryNoted) { f.dryNoted = true; if (a === this.g.player) this.callout('Out of ammo', 'warn'); }
    if (f.dryT >= TUNE.gun.resupplySec || !this.can(a, 'melee') && f.dryT > 1) { f.reserve += Math.min(WEAPONS[a.weapon].mag * 2, 300); f.dryT = 0; f.dryNoted = false; }
  }
  drop(w, pos, dir = [0, 0, 0], o = {}) {
    if (!isGun(w)) return null; const g = this.g;
    const p = { id: ++this.seq, weapon: w, pos: [...pos], vel: o.rest ? [0, 0, 0] : [dir[0] * 2.5, 3, dir[2] * 2.5], t: 0, spin: g.rand() * 6, rest: !!o.rest, ammo: o.ammo ?? WEAPONS[w].mag * TUNE.gun.dropAmmoMags, auto: !!o.auto };
    if (o.rest) { const gr = g.world.ground(pos[0], pos[1] + 0.5, pos[2]); if (gr) p.pos[1] = gr.y + 0.03; }
    this.pickups.push(p); if (this.pickups.length > 12) this.pickups.shift();
    return p;
  }
  addPickup(w, at, o = {}) { return this.drop(w, this.g.where(at).pos, [0, 0, 0], { rest: true, ...o }); }
  take(a, p) {
    p.gone = true; this.pickups = this.pickups.filter(x => x !== p);
    const full = a.f.slots.length >= TUNE.gun.maxSlots && isGun(a.weapon);
    if (full && a.f.ammo + a.f.reserve > 0) this.drop(a.weapon, a.chest, [-Math.sin(a.yaw), 0, -Math.cos(a.yaw)], { ammo: a.f.ammo + Math.min(a.f.reserve, 500) });
    this.give(a, p.weapon, p.ammo, { equip: true, replace: full });
    this.sfx('cock', a); this.g.event('pickup', { actor: a, weapon: p.weapon, ammo: p.ammo });
    if (a === this.g.player) { this.callout(gunOf(p.weapon).label, 'info'); this.count('pickup'); }
  }

  // ------------------------------------------------------------ controllers
  controlPlayer(a, dt) {
    if (!a.f) return false;
    if (a === this.g.player) { a.f.speedMul = this.speedMul; a.f.walkOnly = this.walkOnly; if (!this.g.cam.assist) this.camera.attach(); }
    return P.controlHero(this, a, dt);
  }
  playerCombat() {}                       // kept for compatibility; verbs run inside controlPlayer
  controlFoe(a, dt) { return a.f ? AI.updateFoe(this, a, dt) : false; }
  updateDead(a, dt) { AI.updateDead(this, a, dt); }
  aiDefend(e, src, m) { return AI.defend(this, e, src, m); }
  aiDodgeBullet(e, src, r) { return AI.dodgeBullet(this, e, src, r); }

  // Stop whatever a fighter is doing.
  interrupt(a) {
    const f = a?.f; if (!f || f.puppet) return;
    if (f.mv) ML.endMove(this, a, true);
    if (f.hero) {
      if (f.shelter) leaveCover(this, a, 'broken');
      if (f.state === 'grabbed') ML.endGrab(this, a, false);
      if (f.state === 'absorb' && f.ab) this.endAbsorb(a, false);
      if (f.mx) { for (const b of f.mx.list) b.alive = false; f.mx = null; this.endSlow(); }
      if (f.state === 'stopping') { this.dropStopped(a); a.hands.R = null; f.stopAll = 0; }
      if (f.state === 'vault' || f.state === 'dive' || f.state === 'wallrun') { a.grounded = false; a.vel[1] = 0; }
      f.vault = f.wall = null; f.finishing = f.countering = false; f.inv = Math.min(f.inv, 0.5); f.leaping = false;
      if (f.state !== 'idle' && f.state !== 'cine') stopOwn(a);
      if (f.state === 'cine') return;
    } else {
      if (f.grabbing?.f?.state === 'grabbed') { const h = f.grabbing; f.grabbing = null; f.state = 'idle'; ML.endGrab(this, h, false); a.base = f.stance; }
      if (f.state === 'bdodge') a.effect('ghost', 0);
      if (f.state === 'leap') { a.grounded = false; f.leap = null; }
      f.clashNext = false;
      if (a.base === 'stunned' || a.base === 'choke') a.base = f.stance;
      if (f.state === 'broken') f.guard = f.guardMax;
      if (f.state === 'windup' || f.state === 'aim') stopOwn(a);
      this.dir.free(a); f.pending = null; f.heldBy = null; f.pair = null; f.root = null; a.crouch = false;
    }
    f.tele = null; f.ghost = false; f.mv = null;
    setState(a, 'idle');
  }

  // ------------------------------------------------------------ queries
  foes(a) { return this.fighters.filter(f => f.alive && !f.removed && f !== a && f.team !== a.team && f.team !== 'neutral'); }
  nearest(a, max = 1e9) { let b = null, bd = max; for (const f of this.foes(a)) { const d = dist(a.pos, f.pos); if (d < bd) { bd = d; b = f; } } return b; }
  nearestVisible(a, max = 60) {
    let b = null, bd = max;
    const eye = a.f?.shelter ? eyeFrom(a) : a.eye;
    for (const f of this.foes(a)) { if (!ML.targetable(f)) continue; const d = dist(a.pos, f.pos) + (f.f.yielded ? 50 : 0) - (f === a.f?.aimAt ? 2 : 0); if (d < bd && this.g.world.clear(eye, f.chest)) { bd = d; b = f; } }
    return b;
  }
  get enemies() { return this.fighters.filter(f => f.alive && !f.removed && f.team === 'foe'); }
  heroes() { const L = this.fighters.filter(f => f.f?.hero && !f.removed); const p = this.g.player; if (p?.f?.hero && !L.includes(p)) L.unshift(p); return L; }
  engaged(a) { if (this.enc) return !this.enc.spec.calm; return this.fighters.some(f => live(f) && f.team !== a.team && f.team !== 'neutral' && !f.f?.passive && dist2(f.pos, a.pos) < 15); }
  isDuel(a) {
    const s = this.enc?.spec; if (s?.duel !== undefined) return !!s.duel;
    const L = this.foes(a); if (L.length !== 1) return false; const r = L[0].f?.arch?.role; return r === 'duelist' || r === 'boss' || r === 'agent' || !!L[0].f?.hero || !!L[0].f?.puppet || !!L[0].f?.def?.boss;
  }
  nonlethal(e) { return !!(this.enc?.spec.nonlethal ?? (e?.f?.def?.nonlethal ?? e?.f?.arch?.nonlethal)); }
  // `seen` asks about the frame actually drawn. Rules of the fight use the fixed cone, so screen shape never changes them.
  onScreen(a, seen) {
    const cam = this.g.cam; if (cam.mode !== 'follow') return true;
    const dx = a.pos[0] - cam.pos[0], dz = a.pos[2] - cam.pos[2];
    return Math.abs(wrap(Math.atan2(dx, dz) - cam.yaw)) < (seen ? this.camera.cone() : TUNE.ai.viewConeRad);
  }
  viewRay(a) {
    const g = this.g, cam = g.cam;
    if (a.f.aimDir) return { o: a.eye, d: norm(a.f.aimDir), cam: false };
    if (a === g.player && cam.mode === 'follow') {
      const cp = Math.cos(cam.pitch), d = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), Math.cos(cam.yaw) * cp];
      // start level with the hero so nothing behind them is hit
      const t = Math.max(0, (a.pos[0] - cam.pos[0]) * d[0] + (a.pos[1] + 1.5 - cam.pos[1]) * d[1] + (a.pos[2] - cam.pos[2]) * d[2]);
      return { o: madd(cam.pos, d, t), d, cam: true };
    }
    const y = a === g.player ? cam.yaw : (a.f.viewYaw ?? a.yaw);
    return { o: a.eye, d: [Math.sin(y), 0, Math.cos(y)], cam: false };
  }
  leapTargets() {
    const an = this.g.setDef?.anchors || {}; if (this._lt !== an) { this._lt = an; this._ltl = Object.keys(an).filter(k => /^leap/.test(k)).map(k => an[k]); }
    return this.leaps || this._ltl;
  }

  // ------------------------------------------------------------ feedback helpers
  sfx(name, at, o = {}) {
    const pos = at ? (Array.isArray(at) ? at : at.pos) : undefined, v = TUNE.feel.pitchVar;
    this.g.sfx(name, { pos: pos ? [pos[0], pos[1], pos[2]] : undefined, vol: o.vol ?? 1, rate: (o.rate ?? 1) * (1 + (this.g.rand() * 2 - 1) * v) });
  }
  throttle(k, sec) { const t = this.g.realTime; if (this.thr[k] > t) return false; this.thr[k] = t + sec; return true; }
  shake(a, v) { if (TUNE.on.shake && (!a || a === this.g.player)) this.g.shake(v * TUNE.opts.shakeMul); }
  screenFlash(v) { if (TUNE.opts.flashMul > 0) this.g.flash(v * TUNE.opts.flashMul); }
  camKick(d) { this.camera.addKick(d); }
  recoil(r) { this.camera.addRecoil(r); }
  flash(e, k = 1) { if (!TUNE.on.hitFlash || !e.f || TUNE.opts.flashMul <= 0) return; e.f.flash = TUNE.feel.flashSec; e.effect('flash', TUNE.feel.flashAmt * k * TUNE.opts.flashMul); }
  cine(a, e, o) { return this.camera.insert(a, e, o); }
  cineOrbit(a, o) { return this.camera.orbit(a, o); }
  // A repeat, or the next count of the same tally, replaces the one on screen.
  callout(text, kind = 'info') {
    const same = s => String(s).replace(/\d+/g, '#');
    if (this.callouts.length) this.callouts = this.callouts.filter(q => same(q.text) !== same(text));
    this.callouts.push({ text, kind, t: 0 }); if (this.callouts.length > 3) this.callouts.shift(); this.g.event('callout', { text, kind }); }
  count(k, a) { if (a && a !== this.g.player) return; this.counts[k] = (this.counts[k] || 0) + 1; if (this.enc) this.enc.counts[k] = (this.enc.counts[k] || 0) + 1; }
  bark(a, trig, force) { return this.barks.say(a, trig, force); }
  say(id, a) { return this.barks.play(id, a ? this.g.actor(a) : null, true); }
  key(action) {
    const I = this.g.input;
    if (I.device === 'pad' && P.padFocus(this, this.g.player)) { if (action === 'focus') action = 'special'; else if (action === 'attack') action = 'focus'; }
    if (I.device === 'touch') { if (action === 'sprint') return 'left stick'; if (this.hud) action = touchFor(this, action) || action; if (action === 'attack' && isGun(this.g.player?.weapon) && this.g.can('guns')) return 'Fire'; }
    return KEYS[I.device]?.[action] || KEYS.keys[action] || action;
  }
  // Keep every hint honest about the gamepad's swapped triggers while armed.
  nameKeys() {
    const I = this.g.input, raw = I.namer; if (!raw || raw.combat) return;
    const c = this;
    I.namer = a => {
      if (I.device === 'pad' && (a === 'focus' || a === 'attack') && c.hud && P.padFocus(c, c.g.player)) return raw(a === 'focus' ? 'special' : 'focus');
      if (I.device === 'touch' && c.hud?.touch) { if (a === 'sprint') return raw('move'); const b = touchFor(c, a, undefined, c.hud.touch); if (b && b !== a) return raw(b); }
      return raw(a);
    };
    I.namer.combat = true;
  }
  // Scripts often give a hint just before starting a fight. g.objective would erase it, so carry it over.
  objective(text, keep) {
    const g = this.g, hint = g.ui.hint, left = g.hintT;
    g.objective(text);
    if (keep && hint) { g.ui.hint = hint; g.hintT = left; }
  }
  freshHint() {
    const g = this.g, L = this.hintLog; if (!g.ui.hint) return false;
    return !L || L.shown !== g.ui.hint || g.hintT > L.left || g.realTime - L.at <= TUNE.flow.hintCarrySec;
  }
  // Follow the hint on screen and word it for the controls in use.
  syncHint() {
    const g = this.g, u = g.ui, I = g.input; let L = this.hintLog;
    if (!u.hint) { this.hintLog = null; return; }
    if (!L || L.shown !== u.hint || g.hintT > L.left) L = this.hintLog = { src: u.hint, shown: u.hint, at: g.realTime, left: 0, touch: false };
    L.left = g.hintT;
    if (typeof L.src !== 'string' || !L.src.includes('{')) return;
    if (I.device === 'touch') { if (!L.touch && !g.auto) { L.touch = true; u.hint = L.shown = touchHint(this, L.src); } return; }
    const swap = I.device === 'pad' && this.hud && !u.activity && P.padFocus(this, g.player);
    u.hint = L.shown = swap ? L.src.replace(/\{(focus|attack)\}/g, (m, a) => I.namer?.(a) || this.key(a)) : L.src;
  }
  hintOnce(id, text, dur = 5) { if (!TUNE.on.hints || !TUNE.opts.hints || this.g.opts.hints === false || this.taught.has(id) || this.enc?.spec.hints === false || this.g.auto) return; this.taught.add(id);
    // the shell fills in {focus} and {attack} from the fixed bindings, so name swapped pad buttons here
    const I = this.g.input;
    if (I.device === 'pad' && P.padFocus(this, this.g.player)) text = text.replace(/\{(focus|attack)\}/g, (m, a) => I.namer?.(a) || this.key(a));
    if (I.device === 'touch') text = touchHint(this, text);
    this.g.hint(text, dur); }
  alarm(pos) { this.alarmAt = pos; }
  noteBlocked(a, e) { if (a !== this.g.player) return; this.nBlocked = (this.nBlocked || 0) + 1; if (this.nBlocked >= TUNE.flow.hintAfterFails) this.hintOnce('guard', 'Break a guard with heavy strikes ({heavy}) or counter their attack.'); }

  addCombo(a, m) {
    const f = a.f; if (!f?.hero) return;
    f.combo++; f.comboT = 0;
    if (m?.clip) { f.variety = f.variety.filter(x => x !== m.clip); f.variety.push(m.clip); if (f.variety.length > TUNE.melee.varietyMax) f.variety.shift(); }
    this.addFocus(TUNE.focus.perHit, a);
    if (a === this.g.player) { this.combo = f.combo; this.g.stats.combo = Math.max(this.g.stats.combo, f.combo); if (this.enc) this.enc.best = Math.max(this.enc.best || 0, f.combo); if (f.combo % 10 === 0) { this.g.score(f.combo * 5, 'combo'); this.g.event('combo', { n: f.combo }); } }
  }
  dropCombo(a) { const f = a.f; if (!f) return; if (a === this.g.player && f.combo >= 5) this.g.event('comboEnd', { n: f.combo }); f.combo = 0; f.variety = []; f.lastFin = 0; if (a === this.g.player) this.combo = 0; }

  // ------------------------------------------------------------ damage
  allyScale(src, t, n) {
    if (src.team !== 'hero' || src.f?.hero) return t.team === 'hero' && !t.f?.hero ? n * 0.5 : n;
    n *= TUNE.ai.allyDmgMul * 1.5;
    if (this.enc?.spec.alliesKill || src.f?.def?.canKill || !live(this.g.player)) return n;
    const floor = Math.max(t.hpFloor || 0, t.maxHp * TUNE.ai.allyLeaveHpFrac);   // the finishing blow belongs to the player
    return Math.max(0, Math.min(n, t.hp - floor));
  }

  damage(t, n, src, o = {}) {
    const g = this.g; t = g.actor(t) || t; if (!t || !t.alive || t.removed) return 0;
    const f = t.f, remote = !!o.remote;
    if (!remote) {
      if (f?.inv > 0 || t.invulnerable || f?.cineInv) return 0;
      if (!(n >= 0)) n = 0;
      const D = this.diff, pvp = this.enc?.spec.pvp;
      if (src && src === g.player && t !== src) { n *= (this.boost?.dmg ?? 1) * (pvp ? 1 : D.dealtMul) * (g.auto && !o.execute ? TUNE.flow.botDmgMul : 1); }
      if (t === g.player) {
        n *= (this.boost?.taken ?? 1);
        if (!pvp) {
          n *= D.takenMul * (this.enc?.spec.damageTaken ?? 1);
          if (g.can('onehand')) n *= TUNE.one.takenMul;
          if (TUNE.on.adaptive) n *= this.pressure;
          if (TUNE.on.lastSliver && g.difficulty < 2 && !o.execute && o.kind) {
            if (t.hp < t.maxHp * TUNE.flow.lastSliverFrac) n *= TUNE.flow.lastSliverMul + 0.2;
            if (n >= t.hp && t.hp > t.maxHp * 0.3 && src) n = t.hp - 1;        // never from healthy to dead in one blow
          }
        }
        if (g.auto) n *= TUNE.flow.botDmgTakenMul;
      } else if (f?.hero && !pvp) n *= D.takenMul;
      if (f && !f.hero && !f.puppet) {
        if (o.kind && t.team === 'hero' && f.arch && !f.def.mortal && t.hp - n < 1) n = Math.max(0, t.hp - 1);   // allies go down hard but survive
        // bosses cannot skip a phase in one hit
        const ph = f.phases?.[f.phase || 0];
        if (ph !== undefined && !o.execute && o.kind) { const at = (typeof ph === 'number' ? ph : ph.at) * t.maxHp; if (t.hp - n < at) n = Math.max(0, t.hp - at); }
        if (f.def.armor) n *= 1 - f.def.armor;
      }
    }
    const floor = Math.min(t.hpFloor || 0, t.hp), before = t.hp;
    t.hp = Math.max(floor, t.hp - n);
    const dealt = before - t.hp, pinned = dealt <= 0 && n > 0 && t.hpFloor > 0;
    if (f) { f.hurtT = 0; f.lastSrc = src; }
    const { quiet, ...extra } = o;
    g.event('hit', { ...extra, target: t, src, dmg: pinned ? n : dealt, ...(pinned ? { pinned: true } : {}), ...(remote ? { remote: true } : {}) });
    if (!t.alive) return dealt;                                               // a listener killed it

    if (t === g.player) {
      if (o.kind !== 'chip' && (dealt > 0 || pinned)) {
        this.dropCombo(t); g.post.damage = Math.min(1, TUNE.feel.hurtGrade * (0.5 + dealt / 15)) * TUNE.opts.flashMul; g.postTarget.damage = 0;
        this.lastHurt = { from: src?.pos ? [...src.pos] : null, t: 0, dmg: dealt };
        this.shake(t, TUNE.feel.shakeHurt * clamp(dealt / 10, 0.4, 1.3));
        if (this.enc) this.enc.taken = (this.enc.taken || 0) + dealt;
        if (o.kind === 'bullet' || !quiet) { this.sfx('impact_flesh', t, { vol: 0.7 }); if (f && !f.mv && f.state === 'idle' && this.throttle('flinch', 0.5)) play(t, 'hit_shot', { upper: true }); }
        if (this.throttle('hurtv', 0.8)) this.sfx('hurt', t, { vol: 0.7 });
        if (t.hp < t.maxHp * 0.3 && t.hp > 0) this.bark(t, 'hurt');
        this.nHurt = (this.nHurt || 0) + 1;
        if (this.nHurt >= 4 && o.kind === 'melee') this.hintOnce('counter', 'Press {counter} under a chevron to counter. Dodge ({dodge}) the spiked red marker.');
      }
    } else if (src === g.player && src) { g.stats.hits++; g.score(10); this.count('hits'); if (this.enc) this.enc.dealt = (this.enc.dealt || 0) + dealt; }
    if (!quiet && t !== g.player && o.kind !== 'bullet') { g.fx('hit', { pos: o.point || t.chest }); this.sfx('punch', t); }

    if (t.hp <= 0) { this.kill(t, src, o); return dealt; }
    if (f && !f.hero && !f.puppet && f.arch) {
      if (!quiet && f.state !== 'held' && !f.passive) { if (f.arch.role === 'civilian') AI.panic(this, t, src?.pos || t.pos); if (!['down', 'air', 'phase', 'broken'].includes(f.state) && !(f.arch.poise > 20)) { this.interrupt(t); setState(t, 'hurt', 0.35); play(t, 'hit_face'); } }
      if (dealt > 0 && t.hp < t.maxHp * 0.6 && this.g.rand() < 0.15) this.bark(t, 'hurt');
      AI.checkPhase(this, t);
      if (t.hpFloor > 0 && t.hp <= t.hpFloor && !f.floored) { f.floored = true; f.floorT = 0; g.event('floor', { target: t, src }); }
    }
    return dealt;
  }

  kill(t, src, o = {}) {
    const g = this.g; t = g.actor(t) || t; if (!t) return;
    if (!t.alive && t.f?.dead) return;
    const f = t.f;
    const keep = f?.pair && f.pair.by === src && t.act === f.pair.act && (f.pair.meta.hold || f.pair.stand) && !f.def?.deathClip && !o.clip;
    if (f) { f.wasDown = f.state === 'down' && t.grounded; f.wasAir = f.state === 'air'; f.pair = null; }
    if (f && !f.puppet) { this.interrupt(t); f.dead = true; f.deadT = 0; f.settled = false; f.tele = null; f.lock = null; f.queue = null; f.jbuf = 0; f.blocking = f.aiming = false; f.stop = 0; setState(t, 'dead'); if (f.scaled) { t.timeScale = 1; f.scaled = false; } }
    else if (f) f.dead = true;
    t.alive = false; t.hp = 0; t.aim = null;
    if (!f?.puppet || f.def.puppetReact) {
      t.speed = 0; if (f) t.lookAt = null;
      const clip = o.clip || f?.def?.deathClip || (this.nonlethal(t) && t !== g.player ? 'knockdown' : 'death_back');
      if (keep) f.thud = 0.5;
      else if (f?.wasDown && !o.clip && !f.def?.deathClip) { f.thud = 0; f.kv = [0, 0, 0]; play(t, 'knockdown', { hold: true, from: this.g.clip('knockdown').dur, fade: 0.1 }); }   // already on the floor
      else if (f) { play(t, clip, { hold: true }); f.thud = 0.5; } else t.anim(clip, { hold: true });
      const b = f?.blow; if (f) f.blow = null;
      if (b && !o.kind && !o.clip && !f.def?.deathClip && g.realTime - b.at < 1.5) ML.deathReact(this, t, b.src, b.m, b.dir);
    }
    for (const h of this.fighters) if (h.f?.lock === t) P.setLock(this, h, null);
    g.event('kill', { target: t, src, ...(o.kind ? { kind: o.kind } : {}), ...(o.remote ? { remote: true } : {}) });
    if (t === g.player) {
      if (this.focusing) this.setFocus(false);
      this.camera.endInsert(); this.sfx('ko', t);
      const spec = this.enc?.spec;
      if (spec?.noFail) { spec.onDown?.(g, this.enc, src, o); return; }
      if (this.canCheckpoint()) { this.respawnAtCheckpoint(src); return; }
      const why = spec?.failText || this.failText(src, o);
      spec?.onFail?.(g, this.enc, src, why);
      g.fail(why);
      if (!t.alive) { const k = this.beatKey(); this.fails[k] = (this.fails[k] || 0) + 1; }
      return;
    }
    if (f?.hero) return;
    if (t.team !== 'hero' && t.team !== 'neutral') {
      g.stats.kills++; g.score(f?.arch?.score || 100, 'kill');
      if (src?.f?.hero) { this.addFocus(TUNE.focus.perKill, src); this.count('kill', src); if (src.f.perks?.leech) this.heal(src.maxHp * src.f.perks.leech, src); }
      this.sfx('ko', t, { vol: 0.7 });
      if (f) {
        if (isGun(t.weapon) && TUNE.on.drops && f.def.drop !== false && this.enc?.spec.drops !== false && !f.puppet && !f.absorbed) { this.drop(f.def.drop || t.weapon, t.chest, src?.pos ? dirTo(src.pos, t.pos) : [0, 0, 1]); t.hold(null, 'handR'); t.hold(null, 'handL'); }
        this.corpses.push(t);
        const cap = this.enc?.spec.maxCorpses ?? TUNE.flow.maxCorpses;
        while (this.corpses.length > cap) { const old = this.corpses.shift(); if (!old.alive && !old.removed && !old.f?.def?.actor && !old.f?.def?.id) old.remove(); }
        if (f.def.onKill) f.def.onKill(g, t, this.enc);
      }
      const left = this.enemies;
      if (src === g.player && !left.length && this.enc && !this.enc.spec.external) {
        const E = this.enc, S = E.spec, w = E.waves[E.wave] || {}, boss = !!f?.arch?.boss, final = E.wave >= E.waves.length - 1 && !E.pending.length;
        const last = { src, t, melee: o.kind === 'melee', boss, at: E.t };
        if (boss || (final && !(S.until || S.survive || S.goal || w.until || w.goal || w.survive))) this.lastBlow(last, final);
        else if (final) E.lastBlow = last;      // a scripted fight may go on after the room is cleared
      }
      if (f?.arch?.role === 'duelist' || f?.arch?.boss) this.bark(t, 'down', true);
      else if (left.length && g.rand() < 0.35) this.bark(left[0], 'down');
      else if (src?.f && !src.f.hero && src.team === 'hero') this.bark(src, 'kill');
      else if (!left.length) { const al = this.fighters.find(x => live(x) && x.team === 'hero' && !x.f?.hero); if (al) this.bark(al, 'clear'); }
    }
  }
  lastBlow({ src, t, melee, boss }, final = true) {
    if (TUNE.on.killSlowmo && (final || boss)) { if (this.focusing) this.setFocus(false); this.slow(TUNE.feel.killSlowScale, TUNE.feel.killSlowSec, { force: true }); }
    if (final && (melee || boss) && !this.camera.ins) this.cine(src, t, { dur: 1.1, force: true });
  }
  failText(src, o) {
    if (!src || src === this.g.player) return 'Your mind made it real.';
    const who = src.f?.def?.name || (['cop', 'guard', 'soldier', 'civilian', 'bigcop'].includes(src.cast) ? (src.f?.arch?.bark === 'thug' ? 'a thug' : src.cast === 'soldier' ? 'a soldier' : src.cast === 'guard' ? 'a guard' : 'an officer') : src.name);
    return o.kind === 'bullet' ? `Shot down by ${who}.` : `Beaten by ${who}.`;
  }
  heal(n = 1e9, who) { const p = who ? this.g.actor(who) : this.g.player; if (p && p.alive) p.hp = Math.min(p.maxHp, p.hp + n); return p?.hp || 0; }
  revive(a, frac = 1) {
    a = this.g.actor(a || 'player'); if (!a) return null;
    const f = a.f, was = !a.alive || f?.dead; if (f && !was) this.interrupt(a);
    a.alive = true; a.hp = Math.max(1, a.maxHp * clamp(frac, 0, 1)); a.visible = true; a.ragdoll = null;
    this.corpses = this.corpses.filter(x => x !== a);
    if (f) {
      Object.assign(f, { dead: false, settled: false, rag: null, ragOwn: null, root: null, wasDown: false, wasAir: false, kv: [0, 0, 0], inv: f.puppet ? 0 : 1.5, tele: null, mv: null, stop: 0, floored: false, yielded: false, thud: 0, queue: null });
      setState(a, 'idle');
      if (!f.puppet) { a.stopAnim(); if (f.hero) { f.hurtT = 9; if (was) { play(a, 'get_up', { dur: 0.8 }); setState(a, 'recover', 0.5); } else f.inv = 0; } else { a.base = f.stance || 'fight_idle'; f.t = 1; } }
      if (!this.fighters.includes(a) && (this.enc || !f.main)) this.fighters.push(a);
    } else a.stopAnim();
    this.g.event('revive', { actor: a });
    return a;
  }

  // ------------------------------------------------------------ props
  propOf(col) { return col?.id?.startsWith?.('prop:') ? this.g.props.get(col.id.slice(5)) || null : null; }
  damageProp(p, n, how = {}) {
    if (!p || p.broken || !p.breakable) return false;
    let hp = this.propHp.get(p); if (hp === undefined) hp = p.hp || (p.mat === 'glass' ? 1 : TUNE.gun.defaultPropHp);
    hp -= n; this.propHp.set(p, hp);
    this.g.event('propHit', { prop: p, dmg: n, hp: Math.max(0, hp), ...how });
    if (hp > 0) return false;
    this.breakProp(p, how); return true;
  }
  breakProp(p, how = {}) {
    const g = this.g, s = surfaceOf(p.mat), c = [p.pos[0], p.pos[1] + p.size[1] / 2, p.pos[2]];
    this.propHp.delete(p); p.destroy({ force: 5, ...how });
    this.sfx(s === 'glass' ? 'glass_break' : s === 'wood' ? 'wood_break' : s === 'metal' ? 'crash' : 'wall_break', c);
    const ex = p.explosive || p.data?.explosive;
    if (ex) this.explode(c, { radius: ex.radius || TUNE.gun.explodeRadiusM, dmg: ex.dmg || TUNE.gun.explodeDmg, src: g.player });
  }
  explode(at, o = {}) {
    const g = this.g, c = g.where(at).pos, R = o.radius || TUNE.gun.explodeRadiusM, dmg = o.dmg ?? TUNE.gun.explodeDmg;
    g.fx('explosion', { pos: [...c], scale: R / 4 }); g.fx('smoke_puff', { pos: [...c], scale: 2 }); this.sfx('explosion', c); g.shake(0.7);
    g.event('explode', { pos: [...c], radius: R });
    for (const e of [...this.fighters]) {
      if (!live(e) || !e.f) continue; const d = dist(e.chest, c); if (d > R) continue;
      const k = 1 - d / R * 0.7, dir = dirTo(c, e.pos), m = { tier: 'heavy', react: 'down', knock: 10 * k, dmg: dmg * k, breaks: true, kind: 'blast' };
      this.damage(e, dmg * k * (e.f.hero ? 0.35 : 1), o.src || null, { kind: 'explosion', dir, quiet: true });
      if (e.f.puppet || (e.alive && e.invulnerable)) continue;
      if (!e.alive) ML.deathReact(this, e, null, m, dir); else if (e.f.hero) ML.hurtHero(this, e, o.src, m, dir); else ML.react(this, e, o.src, m, dir);
    }
    this.blastProps(c, R, dmg);
  }
  blastProps(c, R, dmg) { for (const p of [...this.g.props.values()]) if (p.breakable && !p.broken && p.visible && dist(p.pos, c) < R + 0.5) this.damageProp(p, dmg, { point: [...p.pos], dir: dirTo(c, p.pos), force: 8 }); }
  meleeProps(a, m) {
    const p = a.at(0, 1, 0.9);
    for (const pr of this.g.props.values()) if (pr.breakable && !pr.broken && pr.visible && Math.hypot(pr.pos[0] - p[0], pr.pos[2] - p[2]) < Math.max(pr.size[0], pr.size[2]) / 2 + 0.4 && p[1] > pr.pos[1] - 0.5 && p[1] < pr.pos[1] + pr.size[1] + 0.8) { this.damageProp(pr, m.dmg * 1.5, { point: p, dir: [Math.sin(a.yaw), 0, Math.cos(a.yaw)], force: 5 }); this.sfx(impactFor(pr), p); }
  }
  // Non-solid breakables (panes, bottles, screens) along a ray.
  softProp(o, d, max) {
    if (this._softN !== this.g.props.size || this._softW !== this.g.props) { this._softN = this.g.props.size; this._softW = this.g.props; this._soft = [...this.g.props.values()].filter(p => p.breakable && !p.solid); }
    let best = null;
    for (const p of this._soft) {
      if (p.broken || !p.visible) continue;
      const cs = Math.cos(p.rot[1]), sn = Math.sin(p.rot[1]), rx = o[0] - p.pos[0], rz = o[2] - p.pos[2];
      const O = [rx * cs - rz * sn, o[1] - p.pos[1] - p.size[1] / 2, rx * sn + rz * cs], D = [d[0] * cs - d[2] * sn, d[1], d[0] * sn + d[2] * cs];
      let t0 = 0, t1 = best ? best.t : max, ok = true;
      for (let i = 0; i < 3 && ok; i++) { const h = Math.max(0.03, p.size[i] / 2); if (Math.abs(D[i]) < 1e-9) { if (Math.abs(O[i]) > h) ok = false; continue; } let a = (-h - O[i]) / D[i], b = (h - O[i]) / D[i]; if (a > b) [a, b] = [b, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 > t1) ok = false; }
      if (ok) best = { prop: p, t: t0, pos: madd(o, d, t0) };
    }
    return best;
  }

  // ------------------------------------------------------------ spawning
  spawnFoe(d = {}, i) {
    const g = this.g, type = d.type || 'thug', A = ARCH[type] || ARCH.thug;
    if (d.type && !ARCH[d.type]) g.warn(`unknown archetype ${d.type}`);
    let a = d.actor ? g.actor(d.actor) : null;
    let id = d.id;
    if (!id) { if (i === undefined) { do id = `${d.type || 'foe'}${this.waves}_x${++this.seq}`; while (g.actors.has(id)); } else { id = `${d.type || 'foe'}${this.waves}_${i}`; if (!this.spawning && g.actors.get(id)?.f && this.fighters.includes(g.actors.get(id))) id += `_${++this.seq}`; } }
    if (!a) {
      let at = d.at || (g.player ? this.spawnSpot(g.player, i || 0) : [0, 0, 0]);
      if (Array.isArray(at) && (Array.isArray(at[0]) || typeof at[0] === 'string')) at = at[(i || 0) % at.length];
      let cast = d.cast || A.cast;
      if (!d.cast && type === 'civilian') cast = g.rand.pick(['civilian', 'civilianf', 'civilian:casual', 'civilianf:casual']);
      if (!d.cast && type === 'thug') cast = ['civilian:casual', 'civilian:club', 'civilian:casual'][(this.seq + (i || 0)) % 3];
      a = g.spawn(id, cast, at, { name: d.name, seed: d.seed, data: d.data });
      if (d.spread) { const w = clearSpot(g, [a.pos[0] + Math.sin(d.spread * 2.4) * (0.6 + d.spread * 0.35), a.pos[1], a.pos[2] + Math.cos(d.spread * 2.4) * (0.6 + d.spread * 0.35)]); a.place(w); }
    } else { if (a.f && !a.f.hero) this.interrupt(a); a.stop(); a.leader = null; if (d.name) a.name = d.name; if (a.act?.hold || !a.alive) a.stopAnim(); }
    a.team = d.team || (String(type).startsWith('ally') ? 'hero' : type === 'civilian' ? 'neutral' : 'foe');
    const hpK = a.team === 'foe' && !d.puppet ? (this.enc?.spec.foeHp ?? 1) : 1;
    a.type = type; a.hp = a.maxHp = (d.hp || A.hp) * hpK; a.hpFloor = (d.floor || 0) * a.maxHp; a.alive = true; a.ragdoll = null;
    if (!d.turret && !(d.puppet && d.actor)) a.mode = 'ground';
    const guard = (d.guard ?? A.guard) * (a.team === 'foe' ? this.diff.guardMul : 1);
    const f = a.f = makeFighter({ t: (d.wait ?? 0.6) + g.rand() * 1.2, def: d, arch: A, puppet: !!d.puppet, dmg: (d.dmg || A.dmg) * (d.dmgMul || 1), acc: d.acc ?? A.acc, guard, guardMax: guard,
      phases: d.phases === false ? null : d.phases || A.phases || null, phase: 0, stamMax: d.stamina || TUNE.ai.agentDodgeBurst * (A.boss ? 1.3 : 1), ringJ: g.rand() * TUNE.ai.ringJitterM, delay: d.delay || 0,
      passive: !!d.passive, range: d.range, anchored: !!d.hold, index: this.roster.length, shootable: !!d.shootable });
    f.stam = f.stamMax; this.roster.push(a);
    if (A.role === 'gunner' && a.team === 'foe' && d.wait === undefined && g.player && isGun(g.player.weapon)) f.t = TUNE.firefight.waitSec + g.rand() * TUNE.firefight.waitJitterSec;
    f.stance = d.stance || (A.role === 'civilian' ? 'idle' : A.stance || (g.rand() < 0.5 ? 'fight_idle' : 'fight_idle_b'));
    const w = d.weapon || (d.actor && isGun(a.weapon) && d.weapon === undefined ? a.weapon : A.weapon) || 'fists';
    this.arm(a, w);
    if (A.role === 'agent') f.stance = A.stance;
    if (d.stance) f.stance = d.stance;
    if (A.baton && !isGun(w) && d.prop !== null) a.hold(d.prop || 'baton', 'handR'); else if (d.prop) a.hold(d.prop, 'handR');
    a.base = f.stance;
    if (!f.puppet && !d.actor && g.player && a.team === 'foe' && d.face !== false && !d.passive) a.yaw = yawTo(a.pos, g.player.pos);
    a.ctrl = (act, dt) => this.controlFoe(act, dt);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    if (d.boss) g.ui.boss = { name: d.name || a.name, actor: a, phase: 0, phases: f.phases ? f.phases.map(p => typeof p === 'number' ? p : p.at) : [] };
    if (this.enc && !this.spawning && (this.enc.spec.external || d.join) && this.enc.list && !this.enc.list.includes(a)) { if (this.enc.spec.external && this.enc.list.every(x => x.removed)) this.enc.list = []; this.enc.list.push(a); }
    if (d.enter === 'morph') { g.fx('agent_morph', { actor: a, pos: [...a.pos] }); this.sfx('morph', a); }
    else if (d.enter === 'code' || d.enter === 'jack_in') { g.fx('jack_in', { actor: a, pos: [...a.pos] }); this.sfx('jack_in', a, { vol: 0.5 }); }
    g.event('foeSpawn', { actor: a });
    return a;
  }
  spawnSpot(p, i) { const an = p.yaw + (i % 2 ? 1 : -1) * (0.4 + (i >> 1) * 0.5); return clearSpot(this.g, [p.pos[0] + Math.sin(an) * 7, p.pos[1], p.pos[2] + Math.cos(an) * 7]); }
  removeFighter(a) { a = this.g.actor(a) || a; if (!a) return; if (a.f) this.dir.free(a); this.fighters = this.fighters.filter(x => x !== a); this.forget(a); }
  forget(a) { for (const h of this.fighters) { const f = h.f; if (!f) continue; if (f.lock === a) P.setLock(this, h, null); if (f.target === a) f.target = null; if (f.aimAt === a) f.aimAt = null; if (f.mv?.target === a) f.mv.target = null; } if (this.g.cam.frameOn === a) this.g.cam.frameOn = null; if (this.g.ui.boss?.actor === a) this.g.ui.boss = null; }
  // Hand a fighter back to scripting.
  dismiss(a) { a = this.g.actor(a); if (!a?.f) return a; this.interrupt(a); this.removeFighter(a); a.ctrl = null; a.speed = 0; a.aim = null; a.lookAt = null; a.crouch = false; a.timeScale = 1; if (a.alive) { a.base = 'idle'; stopOwn(a); } return a; }

  // ------------------------------------------------------------ encounters
  beatKey() { return `${this.g.chapter?.id}:${this.g.beat}`; }
  fight(spec = {}) {
    const g = this.g; let p = g.player;
    if (!p) throw new Error('g.fight needs a player: call g.hero first');
    if (this.enc?.task) this.enc.task.cancel('replaced');
    const waves = spec.waves || [{ foes: spec.foes || [] }];
    const enc = this.enc = { spec, wave: -1, t: 0, waves, list: [], counts: {}, waveT: 0, kills0: g.stats.kills, taken: 0, dealt: 0, best: 0, pending: [] };
    for (const k of COUNTED) enc.counts[k] = 0;
    enc.alive = () => enc.list.filter(f => live(f) && f.team === 'foe');
    enc.end = (v = 'done') => enc.task?.cancel(v);
    enc.spawn = (d, i) => this.spawnFoe({ join: true, ...d }, i);
    if (spec.kit) g.abilities(spec.kit, spec); else if (!g.can('melee') && !g.can('guns') && !spec.keepKit) g.abilities('awakened');
    else if (spec.add || spec.remove) g.abilities([...g.kit], spec);
    if (!p.f?.hero) this.possess(p, spec);
    if (spec.hp) { p.hp = p.maxHp = spec.hp; }
    if (spec.playerFloor !== undefined) p.hpFloor = spec.playerFloor * p.maxHp;
    if (spec.weapon) { if (spec.keepArms !== true) p.f.slots = []; else this.stash(p); p.weapon = p.f.held = 'fists'; this.arm(p, spec.weapon, spec.infiniteAmmo ? Infinity : spec.ammo); }
    else if (spec.infiniteAmmo) p.f.reserve = Infinity;
    if (spec.weapons) for (const w of spec.weapons) this.give(p, w, undefined, { equip: !isGun(p.weapon) });
    if (spec.focus !== undefined) this.focus = spec.focus;
    if (!this.fighters.includes(p)) this.fighters.push(p);
    for (const h of this.roster) if (h.f?.hero && !h.removed && !this.fighters.includes(h)) this.fighters.push(h);
    g.control('walk'); this.camera.attach(); this.dir.reset(); this.botS = {}; this.extraPad = null; this.specialPad = false;
    const fails = this.fails[this.beatKey()] || 0;
    this.pressure = TUNE.on.adaptive && !spec.pvp && g.difficulty < 2 ? 1 - Math.min(TUNE.flow.adaptiveMax, fails * TUNE.flow.adaptiveStep) : 1;
    const carry = this.freshHint(); if (carry) enc.hint = this.hintLog?.shown === g.ui.hint ? this.hintLog.src : g.ui.hint;
    if (spec.text) this.objective(spec.text, carry);
    if (spec.music) g.music(spec.music, { level: 1 });
    this.spawning = true;
    try { for (const [i, d] of (spec.allies || []).entries()) this.spawnFoe({ type: 'ally', ...d }, 100 + i); } finally { this.spawning = false; }
    for (const k of spec.pickups || []) this.addPickup(k.weapon, k.at, k);

    const ck = this.ckpt && this.ckpt.key === this.beatKey() + ':' + (spec.id || spec.text || '') ? this.ckpt : null;
    const next = () => {
      enc.wave++; this.waves++; enc.waveT = 0; const w = waves[enc.wave] || { foes: [] };
      const defs = (typeof w.foes === 'function' ? w.foes(g, enc) : w.foes || []).flatMap(f => {
        const multi = Array.isArray(f.at) && (Array.isArray(f.at[0]) || typeof f.at[0] === 'string');
        return Array.from({ length: f.n || 1 }, (_, k) => ({ ...f, at: multi ? f.at[k % f.at.length] : f.at, id: f.n > 1 ? undefined : f.id, spread: f.n > 1 && f.at && (!multi || k >= f.at.length) ? k : 0 }));
      });
      enc.list = []; enc.pending = [];
      this.spawning = true;
      try {
        defs.forEach((f, i) => {
          const late = (f.after || 0) + (w.stagger || 0) * i;
          if ((late > 0 || (w.maxAlive && i >= w.maxAlive)) && !g.quick) enc.pending.push({ f, i, at: late });
          else enc.list.push(this.spawnFoe(f, i));
        });
      } finally { this.spawning = false; }
      if (w.text) this.objective(w.text, carry && enc.t === 0);
      if (w.kit) g.abilities(w.kit, w);
      if (w.weapon) this.arm(g.player, w.weapon, w.ammo);
      if (enc.wave > 0) { const h = w.heal ?? spec.healOnWave ?? TUNE.flow.healOnWaveFrac; if (h) this.heal(g.player.maxHp * h); }
      if (spec.checkpoint && enc.wave > 0) this.ckpt = { key: this.beatKey() + ':' + (spec.id || spec.text || ''), wave: enc.wave, pos: [...g.player.pos], yaw: g.player.yaw };
      const solo = enc.list.length === 1 && ML.isDuelist(enc.list[0].f);
      if (solo && enc.list[0].f.def.wait === undefined) enc.list[0].f.t = Math.min(enc.list[0].f.t, TUNE.melee.duelFirstSec);
      this.dir.gap = solo ? TUNE.melee.duelFirstSec : Math.max(this.dir.gap, TUNE.ai.firstAttackSec * (enc.wave ? 0.8 : 1));
      w.start?.(g, enc); g.event('wave', { index: enc.wave });
      const first = enc.list.find(f => f.team === 'foe');
      if (first && !g.quick) g.after(0.4, () => { if (this.enc === enc && live(first)) this.bark(first, 'alert', enc.wave === 0); });
      this.autoLock(g.player);
    };
    if (ck && spec.checkpoint === 'retry') enc.wave = ck.wave - 1;
    next();

    let wait = 0;
    return g.task((dt, rdt) => {
      enc.t += dt; enc.waveT += dt; const w = waves[enc.wave] || {}; p = g.player || p;
      if (this.respawning) { this.stepRespawn(rdt); return false; }
      if (enc.pending.length) {
        const n = enc.alive().length;
        const i = enc.pending.findIndex(q => q.at <= enc.waveT);
        if (i >= 0 && (!w.maxAlive || n < w.maxAlive)) { const q = enc.pending.splice(i, 1)[0]; this.spawning = true; try { enc.list.push(this.spawnFoe(q.f, q.i)); } finally { this.spawning = false; } }
      }
      const scripted = !!(spec.until || w.until);
      let alive = enc.list.filter(f => f.alive && !f.removed && f.team === 'foe');
      // foes pinned at their floor in a plain clear-the-room fight eventually yield
      if (!scripted && !spec.survive && !spec.external) {
        for (const f of alive) if (f.f && f.hpFloor > 0 && f.hp <= f.hpFloor && !f.f.yielded && !f.f.puppet) { f.f.floorT = (f.f.floorT || 0) + dt; if (f.f.def.yield !== false && (f.f.def.yield || spec.yield || f.f.floorT > TUNE.flow.floorYieldSec)) this.yieldFoe(f); }
        alive = alive.filter(f => !f.f?.yielded);
      }
      spec.update?.(g, enc, dt); w.update?.(g, enc, dt);
      if (this.enc !== enc) return false;
      if (g.quick && !spec.external && enc.t > TUNE.flow.quickKillSec + enc.wave * TUNE.flow.quickWaveSec) {
        for (const f of alive) { if (f.f?.puppet) continue; f.hpFloor = 0; if (scripted) { f.hp = Math.min(f.hp, 1); if (f.f) f.f.phases = null; } else this.kill(f, p); }
        if (scripted && enc.waveT > 6) { for (const k in enc.counts) enc.counts[k] += 1; for (const k in this.counts) this.counts[k] += 1; }
      }
      const won = () => { if (enc.lastBlow && enc.t - enc.lastBlow.at < 0.5) this.lastBlow(enc.lastBlow); enc.lastBlow = null; return { value: 'done' }; };
      if (spec.until?.(g, enc)) return won();
      if (spec.goal && this.goalMet(spec.goal, enc)) return won();
      if (spec.survive && enc.t >= (g.quick ? 2 : spec.survive)) return won();
      if (wait > 0) { wait -= dt; if (wait <= 0) next(); return false; }
      let cleared = w.until ? w.until(g, enc) : w.goal ? this.goalMet(w.goal, enc, true) : w.survive ? enc.waveT >= (g.quick ? 1 : w.survive) : !spec.until && !spec.survive && !spec.goal && !spec.external && alive.length === 0 && !enc.pending.length;
      if (this.botS.skip) { this.botS.skip = false; cleared = true; }
      if (!cleared && g.quick && (w.until || w.goal) && enc.waveT > (spec.quickMax ?? 14)) cleared = true;
      if (!cleared && g.quick && (spec.until || spec.goal) && !w.until && enc.t > (spec.quickMax ?? 14) + enc.wave) return { value: 'done' };
      if (cleared) {
        w.end?.(g, enc); g.event('waveEnd', { index: enc.wave });
        if (w.until || w.goal || w.survive) for (const f of enc.alive()) if (w.clear) this.dismiss(f).remove();
        if (enc.wave + 1 < waves.length) { enc.counts0 = { ...enc.counts }; const dl = waves[enc.wave + 1].delay ?? spec.waveDelay ?? TUNE.flow.waveDelaySec; if (dl > 0 && !g.quick) wait = dl; else next(); }
        else return won();
      }
      return false;
    }, { kind: 'fight', bot: inp => this.bot(inp), init: t => { enc.task = t; t.end = () => this.endFight(enc); } });
  }
  goalMet(goal, enc, perWave) { return Object.entries(goal).every(([k, n]) => (enc.counts[k] || 0) - (perWave ? enc.counts0?.[k] || 0 : 0) >= n); }
  yieldFoe(f) { this.interrupt(f); f.f.yielded = true; setState(f, 'yield'); f.f.untargetable = true; f.base = f.f.def.yieldPose || 'kneel'; stopOwn(f); this.g.event('yield', { actor: f }); }

  endFight(enc) {
    const g = this.g, spec = enc.spec, p = g.player;
    if (this.enc === enc) this.enc = null;
    g.ui.boss = null; if (spec.text || enc.waves.some(w => w.text)) g.ui.objective = '';
    if (enc.hint && g.ui.hint && (g.ui.hint === enc.hint || (this.hintLog?.src === enc.hint && this.hintLog.shown === g.ui.hint))) g.hint('');
    if (this.focusing) this.setFocus(false);
    this.respawning = null; this.ckpt = null; this.camera.endInsert();
    if (this.slowmo && this.slowmo.left > 1.5) this.endSlow();
    this.dir.reset(); this.ring = null;
    for (const f of [...this.fighters]) {
      if (f === p || f.removed) continue;
      if (f.f?.hero) continue;
      if (f.alive) {
        if (spec.keep || f.f?.def?.keep) this.dismiss(f);
        else if (f.team === 'foe') f.remove();
        else this.dismiss(f);
      }
    }
    this.fighters = this.fighters.filter(f => f.f?.hero && f !== p && !f.removed);
    this.bullets = this.bullets.filter(b => !b.live);
    if (p?.f) { if (!TUNE.opts.toggleAim) p.f.aimToggle = false; if (p.f.state !== 'absorb') this.interrupt(p); P.setLock(this, p, null); p.f.target = null; p.f.aiming = p.f.blocking = false; p.f.noAutoLock = false; p.aim = null; this.dropCombo(p); if (spec.playerFloor !== undefined) p.hpFloor = 0; }
    if (p) { p.timeScale = 1; if (p.f) { p.f.scaled = false; p.f.stop = 0; } }
    if (!spec.keepPickups) this.pickups = [];
    g.input.down.attack = false;
    this.pressure = 1;
    g.event('fightEnd', { enc, t: enc.t, taken: enc.taken, best: enc.best });
  }
  autoLock(p) {
    if (!p?.f || p.f.noAutoLock || this.enc?.spec.lock === false) return;
    if (this.enc?.spec.lock || (this.isDuel(p) && !isGun(p.weapon))) { const e = this.nearest(p, TUNE.cam.lockRangeM); if (e) { p.f.autoLock = true; P.setLock(this, p, e); } }
  }

  // In-fight checkpoints: with spec.checkpoint the fallen player rises again at the start of the current wave.
  canCheckpoint() { const s = this.enc?.spec; return !!(s && s.checkpoint && s.checkpoint !== 'retry' && TUNE.on.checkpoints && this.enc.wave > 0); }
  respawnAtCheckpoint(src) { this.respawning = { t: 0 }; this.g.stats.deaths++; this.g.event('checkpointRetry', { wave: this.enc.wave, src }); this.g.control('none'); }
  stepRespawn(rdt) {
    const g = this.g, r = this.respawning, enc = this.enc; r.t += rdt;
    g.post.fade = r.t < 1.2 ? clamp((r.t - 0.6) / 0.6, 0, 1) : clamp(1 - (r.t - 1.2) / 0.5, 0, 1);
    if (r.t >= 1.2 && !r.done) {
      r.done = true; const p = g.player;
      for (const f of enc.list) if (!f.removed) { this.removeFighter(f); if (f.f?.def?.actor) { f.alive = false; } else f.remove(); }
      this.bullets = []; this.revive(p, 1); p.f.inv = 2; this.interrupt(p); stopOwn(p);
      if (this.ckpt) p.place(this.ckpt.pos, this.ckpt.yaw);
      if (isGun(p.weapon)) { p.f.ammo = WEAPONS[p.weapon].mag; p.f.reserve = Math.max(p.f.reserve, p.f.ammo * 3); }
      this.focus = Math.max(this.focus, 0.5);
      const w = enc.waves[enc.wave];
      const defs = (typeof w.foes === 'function' ? w.foes(g, enc) : w.foes || []).flatMap(f => { const multi = Array.isArray(f.at) && (Array.isArray(f.at[0]) || typeof f.at[0] === 'string'); return Array.from({ length: f.n || 1 }, (_, k) => ({ ...f, at: multi ? f.at[k % f.at.length] : f.at, id: f.n > 1 ? undefined : f.id, spread: f.n > 1 && f.at && !multi ? k : 0 })); });
      this.waves++; this.spawning = true; try { enc.list = defs.map((f, i) => this.spawnFoe(f, i)); enc.pending = []; } finally { this.spawning = false; }
      enc.waveT = 0; w.start?.(g, enc); g.cam.follow({ snap: true }); g.control('walk');
    }
    if (r.t >= 1.7) { g.post.fade = 0; this.respawning = null; }
  }

  // ------------------------------------------------------------ legacy and scripted entry points
  shoot(a, f) { if (!a?.f || !f) return; a.yaw = yawTo(a.pos, f.pos); if (a.f.hero) { const l = a.f.lock; a.f.lock = f; a.f.botAim = true; if (isGun(a.weapon)) fireHero(this, a); a.f.botAim = false; a.f.lock = l; } else fireAt(this, a, f); }
  // Make an AI fighter perform a specific attack now.
  command(a, move, target) { a = this.g.actor(a); const t = this.g.actor(target || 'player'); if (!live(a) || !a.f || !t) return false; this.interrupt(a); a.f.target = t; AI.beginAttack(this, a, t, move); return true; }
  // Make a hero perform a move now (for scripted demonstrations).
  perform(a, move, target) { a = this.g.actor(a); if (!a?.f) return null; this.interrupt(a); return ML.startMove(this, a, move, { target: target ? this.g.actor(target) : null, force: true }); }
  stun(a, sec = 1.5) { a = this.g.actor(a); if (live(a) && a.f && !a.f.hero) { ML.guardBreak(this, a, null); a.f.dur = sec; } }
  lockOn(t) { if (this.g.player?.f) P.setLock(this, this.g.player, t ? this.g.actor(t) : null); }
  bot(inp) { return bot(this, inp); }

  // Fire a visible projectile from `from` toward `to`. Returns the bullet record.
  fireBullet(from, to, o = {}) {
    from = from.pos && !Array.isArray(from) ? from.pos : Array.isArray(from) ? from : this.g.where(from).pos;
    to = Array.isArray(to) ? to : this.g.where(to).pos;
    const b = { id: ++this.seq, pos: [from[0], from[1], from[2]], vel: madd([0, 0, 0], norm(sub(to, from)), o.speed || 60), from: [from[0], from[1], from[2]], t: 0, alive: true, hostile: o.hostile ?? true, ...o };
    if (o.dmg && !o.harmless && b.live === undefined) { b.live = true; b.team ??= b.hostile ? 'foe' : 'hero'; }
    this.bullets.push(b); this.g.event('bullet', { b }); return b;
  }
  bulletTime(o = {}) { return bulletTime(this, o); }

  // ------------------------------------------------------------ per step
  update(dt, rdt = dt) {
    const g = this.g; this.pathBudget = 1; this.beatT += dt;
    // drop fighters removed from outside
    if (this.fighters.some(f => f.removed || !f.f)) { const gone = this.fighters.filter(f => f.removed || !f.f); this.fighters = this.fighters.filter(f => !f.removed && f.f); for (const f of gone) { this.dir.free(f); this.forget(f); } }
    const p = g.player;
    if (p?.f?.hero && this.enc && !this.fighters.includes(p)) this.fighters.push(p);
    this.updateTime(dt, rdt);
    updateBullets(this, dt);
    if (this.pickups.length) updatePickups(this, dt);
    this.dir.update(dt);
    if (this.fighters.length > 1) separate(g, this.fighters, dt);
    if (this.enc || this.ring) updateRing(this, dt);
    for (const a of this.fighters) this.tickFighter(a, dt, rdt);
    if (p?.f && !this.fighters.includes(p)) this.tickFighter(p, dt, rdt);
    this.barks.update(rdt); this.camera.update(rdt);
    for (const c of this.callouts) c.t += rdt; if (this.callouts[0]?.t > 1.4) this.callouts.shift();
    if (this.hitMark && (this.hitMark.t -= rdt) <= 0) this.hitMark = null;
    if (this.lastHurt && (this.lastHurt.t += rdt) > 1.2) this.lastHurt = null;
    if (p?.f?.hero && p.alive) this.upkeep(p, dt, rdt);
    if ((this.intensityT -= rdt) <= 0 && this.enc) {
      this.intensityT = 1; const n = this.enemies.length; if (!n) this.alarmAt = null;
      if (TUNE.on.musicIntensity && this.enc.spec.music && g.musicId === this.enc.spec.music) { const lv = clamp(0.55 + n * 0.08 + this.combo * 0.02 + (g.ui.boss ? 0.3 : 0), 0, 1); if (Math.abs(lv - g.musicLevel) > 0.1) g.intensity(lv); }
    }
    this.hud = p && (this.enc || this.kitHud) ? this.buildHud(p) : null;
    if (this.roam || g.input.device === 'touch') syncRoam(this, rdt);
    if (this.hud && g.input.namer) this.nameKeys();
    if (g.ui.hint || this.hintLog) this.syncHint();
    if (this.hud && this.enc && g.input.device === 'pad' && this.enc.t > 6 && !g.ui.hint && !this.taught.has('padfocus') && P.padFocus(this, p)) this.hintOnce('padfocus', 'While armed, press {focus} for bullet time.');
  }
  tickFighter(a, dt, rdt) {
    const f = a.f;
    if (f.flash > 0 && (f.flash -= rdt) <= 0) a.effect('flash', 0);
    if (f.ghostT > 0 && (f.ghostT -= rdt) <= 0) a.effect('ghost', 0);
    if (f.puppet && f.remoteTick) f.remoteTick(a, rdt);
    // hp written directly from outside
    if (!f.hero && !f.puppet && a.alive && f.phases) AI.checkPhase(this, a);
    if (f.hero && f.stopped && f.state !== 'stopping') { f.stopLinger = (f.stopLinger || 0) + dt; if (f.stopLinger > TUNE.one.stopHoldSec) { f.stopLinger = 0; this.dropStopped(a); } } else if (f.hero) f.stopLinger = 0;
  }
  upkeep(p, dt, rdt) {
    const g = this.g, f = p.f, D = this.diff, spec = this.enc?.spec;
    if (spec && !spec.pvp) {
      const hid = ducked(p), rate = (spec.regen ?? D.regenPerSec) * (hid ? TUNE.cover.regenMul : 1), cap = p.maxHp * (spec.regen ? 1 : D.regenCapFrac);
      if (rate > 0 && f.hurtT > (hid ? TUNE.cover.regenDelaySec : TUNE.flow.regenDelaySec) && p.hp < cap) p.hp = Math.min(cap, p.hp + rate * dt);
      if (p.hp < p.maxHp * TUNE.feel.lowHpFrac && (this.hbT = (this.hbT || 0) - rdt) <= 0) { this.hbT = TUNE.feel.heartbeatSec; g.sfx('heartbeat', { vol: 0.6 }); }
      if (!f.lock && (this.lockT = (this.lockT || 0) - dt) <= 0) { this.lockT = 0.5; this.autoLock(p); }
      if (f.lock && f.autoLock && !spec.lock && isGun(p.weapon)) P.setLock(this, p, null);
      // an ally calls out threats from behind
      if (this.throttle('warnchk', 1)) { const e = this.enemies.find(e => e.f?.tele && e.f.tele.target === p && !this.onScreen(e)); if (e) { const al = this.fighters.find(x => live(x) && x.team === 'hero' && !x.f.hero); if (al) this.bark(al, 'warn'); } }
    }
  }

  buildHud(p) {
    const g = this.g, f = p.f || {}, W = WEAPONS[p.weapon], armed = W?.kind === 'gun' && g.can('guns');
    const h = { hp: clamp(p.hp / p.maxHp, 0, 1), focus: g.can('focus') ? this.focus : null, focusing: this.focusing, weapon: p.weapon, ammo: f.ammo ?? 0, reserve: f.reserve ?? 0, combo: this.combo, foes: this.enemies.length };
    if (!f.hero) return h;
    const boss = g.ui.boss?.actor, tgt = f.lock || (live(f.target) ? f.target : null) || (live(f.aimAt) ? f.aimAt : null);
    Object.assign(h, {
      hpNow: Math.ceil(p.hp), hpMax: p.maxHp, armed, label: armed ? gunOf(p.weapon).label : 'Unarmed', mag: W?.mag || 0, reloading: f.reload > 0 ? 1 - f.reload / f.reloadDur : 0,
      aiming: !!f.aiming, state: f.state, slots: f.slots.map(s => s.weapon), guard: f.pguard / TUNE.defend.playerGuardMax, blocking: f.blocking,
      comboT: clamp(1 - f.comboT / TUNE.melee.comboDropSec, 0, 1), locked: !!f.lock, riposte: f.riposte > 0,
      cover: f.shelter ? { low: f.shelter.low, peek: f.shelter.peek, flanked: !!f.shelter.flank } : null,
      target: tgt ? { actor: tgt, name: tgt.f?.def?.name || tgt.name, hp: clamp(tgt.hp / tgt.maxHp, 0, 1), guard: tgt.f?.guardMax ? tgt.f.guard / tgt.f.guardMax : null } : null,
      boss: boss ? { name: g.ui.boss.name, hp: clamp(boss.hp / boss.maxHp, 0, 1), guard: boss.f?.guardMax ? boss.f.guard / boss.f.guardMax : null, phase: boss.f?.phase || 0, phases: g.ui.boss.phases || [], stamina: boss.f?.arch?.bulletDodge ? (boss.f.tired > 0 ? 0 : boss.f.stam / boss.f.stamMax) : null } : null,
      hit: this.hitMark, hurt: this.lastHurt, callouts: this.callouts, wave: this.enc ? this.enc.wave : 0, waves: this.enc ? this.enc.waves.length : 0,
      threats: [], prompts: this.prompts(p, armed), touch: this.touchSet(armed),
    });
    h.reticle = armed && g.cam.mode === 'follow' && !['attack', 'down', 'grabbed'].includes(f.state);
    const top = h.prompts.find(q => q.action === 'interact' || q.p !== undefined) || (this.enc && this.enc.t < 40 ? h.prompts.find(q => q.kind === 'finisher' || q.kind === 'absorb' || q.kind === 'stop' || q.action === 'swap') : null);
    const dev = g.input.device, key = !top ? '' : dev === 'touch' ? touchFor(this, top.action, top.kind, h.touch) : top.action;
    h.hint = top && key && !this.ownCues ? `{${key}} ${top.label}` : '';
    for (const e of this.fighters) { const t = e.f?.tele; if (t && t.target === p && live(e)) h.threats.push({ actor: e, kind: t.kind, p: clamp(1 - t.left / t.dur, 0, 1), offscreen: !this.onScreen(e, true), angle: wrap(yawTo(p.pos, e.pos) - g.cam.yaw) }); }
    return h;
  }
  prompts(p, armed) {
    const g = this.g, f = p.f, out = [], add = (action, label, o = {}) => out.push({ action, label, key: this.key(action), ...o });
    if (!p.alive || !g.free) return out;
    if (f.state === 'grabbed') { add('attack', 'Break free', { urgent: true, p: (f.mash || 0) / (f.mashNeed || TUNE.defend.breakFreePresses) }); return out; }
    const th = ML.threats(this, p)[0];
    if (th && !g.can('onehand') && !armed && ML.clashFrom(this, p)) add('attack', 'Clash', { urgent: true, kind: 'clash', actor: th });
    else if (th && !g.can('onehand')) { if (th.f.tele.unblockable || !g.can('counter')) { if (g.can('dodge')) add('dodge', 'Dodge', { urgent: true, kind: 'heavy', actor: th }); } else add('counter', 'Counter', { urgent: true, kind: 'light', actor: th }); }
    else if (g.can('bullettime') && !(f.btCool > 0) && !this.noSlow && f.state === 'idle') { const s = this.aimer(p); if (s && (s.f.arch?.role === 'agent' || s.weapon === 'deagle')) add('dodge', 'Evade', { urgent: true, kind: 'shot', actor: s }); }
    if ((this.prT = (this.prT || 0) - 1) <= 0 || !this.prCache) {
      this.prT = 6; const c = this.prCache = [];
      const pk = g.can('guns') ? nearestPickup(this, p) : null; if (pk) c.push({ action: 'interact', label: `Take ${gunOf(pk.weapon).label.toLowerCase()}` });
      const s = P.offered(this, p, f.dirIn); if (s && (g.input.device !== 'touch' || (touchFor(this, 'special', s.kind) && !(armed && s.kind === 'disarm' && !asked(this, 'disarm')))) && (s.kind !== 'super' && s.kind !== 'push' || f.combo >= 6) && (!P.padFocus(this, p) || (P.PAD_SPECIAL.includes(s.kind) && !this.focusing))) c.push({ action: 'special', label: s.label, actor: s.e, kind: s.kind });
      if (armed && f.ammo === 0 && !(f.reload > 0) && f.reserve > 0) c.push({ action: 'reload', label: 'Reload' });
      if (!armed && f.slots.length && g.can('guns') && this.enc?.waveT < 6) c.push({ action: 'swap', label: 'Draw weapon' });
      if (!f.shelter && f.state === 'idle' && !pk && ((this.counts.cover || 0) < 6 || asked(this, 'cover')) && coverAllowed(this, p) && (this.enc?.spec.cover === true || this.foes(p).some(e => isGun(e.weapon)))) {
        const dev = g.input.device, touch = dev === 'touch', F = touch ? P.touchCover(this, p, f.dirIn) : findCover(this, p, { dir: f.dirIn, shield: true });
        if (F) c.push({ action: touch ? 'dodge' : dev === 'pad' && armed ? 'interact' : 'crouch', label: 'Take cover', kind: 'cover', at: [F.pos[0] - F.n[0] * TUNE.cover.gapM, F.pos[1] + Math.min(F.h, 1.4) + 0.25, F.pos[2] - F.n[2] * TUNE.cover.gapM] });
      }
    }
    for (const c of this.prCache) if (!c.actor || live(c.actor)) add(c.action, c.label, c);
    return out;
  }
  touchSet(armed) {
    // Kept stable while a layout is in use: rebuilding touch buttons drops held presses.
    const g = this.g, L = ['attack'], p = g.player;
    if (g.input.device === 'touch') return touchPads(this, armed);
    if (p?.mode === 'fly' && g.can('fly')) return ['jump', 'dodge', 'attack', 'special'];
    if (armed) { L.push('dodge'); if (g.can('melee')) L.push('heavy'); L.push('reload'); if (g.can('focus') && g.input.device !== 'pad') L.push('focus'); if (g.can('counter')) L.push('counter'); }
    else { if (g.can('melee')) L.push('heavy'); if (g.can('dodge')) L.push('dodge'); if (g.can('counter') || g.can('block')) L.push('counter'); if (g.can('focus')) L.push('focus'); if (g.can('finisher') || g.can('stopbullets') || g.can('absorb')) L.push('special'); }
    return L.filter(k => k !== 'dodge' || g.can('dodge'));
  }
}
Object.assign(Combat.prototype, time, powers, net);

const impactFor = pr => ({ wood: 'impact_wood', metal: 'impact_metal', glass: 'impact_glass' })[surfaceOf(pr.mat)] || 'impact_concrete';
const KEYS = {
  keys: { attack: 'LMB', heavy: 'K', counter: 'F', dodge: 'C', focus: 'Q', special: 'R', interact: 'E', reload: 'X', swap: 'G', jump: 'Space', lock: 'T', aim: 'RMB', sprint: 'Shift', crouch: 'Z' },
  pad: { attack: 'X', heavy: 'RB', counter: 'LB', dodge: 'B', focus: 'RT', special: 'D-Up', interact: 'Y', reload: 'D-Down', swap: 'D-Right', jump: 'A', lock: 'R3', aim: 'LT', sprint: 'L3', crouch: 'D-Left' },
  touch: { attack: 'Hit', heavy: 'Heavy', counter: 'Parry', dodge: 'Dodge', focus: 'Focus', special: 'Power', interact: 'Use', reload: 'Reload', swap: 'Swap', jump: 'Jump', lock: 'Lock', aim: 'Aim', sprint: 'Run', crouch: 'Duck' },
};
