// Hooks for multiplayer. The transport belongs to the lead; this only shapes state and events.
import { Input } from '../core/input.js';
import { KITS } from '../core/vocab.js';
import { damp, dampAngle, dist } from '../core/util.js';
import { makeFighter, live, isGun } from './body.js';
import { initHero } from './player.js';
import { startMove, moveDef } from './melee.js';

const r2 = v => Math.round(v * 100) / 100;
const v2 = p => [r2(p[0]), r2(p[1]), r2(p[2])];

export const net = {
  // Another hero simulated here from external input. Returns the actor; write to actor.f.input.
  // o: {id, cast, at, kit, weapon, ammo, hp, team, input, name}
  addHero(o = {}) {
    const g = this.g;
    const a = o.actor ? g.actor(o.actor) : g.spawn(o.id || `hero${++this.seq}`, o.cast || 'trinity', o.at || (g.player ? g.player.at(1.5, 0, 0) : [0, 0, 0]), { name: o.name });
    a.team = o.team || 'hero'; a.hp = a.maxHp = o.hp || 100; a.alive = true; a.mode = 'ground';
    const kit = new Set(Array.isArray(o.kit) ? o.kit : KITS[o.kit || 'hero'] || []);
    a.f = initHero(makeFighter({ kit, input: o.input || new Input(), speedMul: o.speed || 1, focus: 1, viewYaw: a.yaw, def: o, index: this.roster.length, remoteHero: true, netId: o.netId ?? o.id }));
    this.roster.push(a);
    a.ctrl = (act, dt) => { const r = this.controlPlayer(act, dt); if (!o.manualInput) act.f?.input.endStep(g.rdt || dt); return r; };
    if (o.weapon) this.arm(a, o.weapon, o.ammo);
    if (!this.fighters.includes(a)) this.fighters.push(a);
    return a;
  },
  // Feed one frame of input to an extra hero: {mx, my, yaw, down:[..]|{..}, hit:[..]}
  heroInput(a, s = {}) {
    a = this.g.actor(a); const i = a?.f?.input; if (!i) return;
    i.mx = s.mx || 0; i.my = s.my || 0; if (s.yaw !== undefined) a.f.viewYaw = s.yaw; if (s.aim) a.f.aimDir = s.aim;
    if (s.down) { const on = new Set(Array.isArray(s.down) ? s.down : Object.keys(s.down).filter(k => s.down[k])); for (const k of Object.keys(i.down)) if (i.down[k] && !on.has(k)) i.release(k); for (const k of on) i.press(k); }
    for (const k of s.hit || []) i.tap(k);
  },
  // A hero shown from replicated transforms. Equivalent to spawnFoe({puppet:true, team:'hero'}).
  addRemote(o = {}) {
    const a = this.spawnFoe({ type: 'ally', team: 'hero', ...o, puppet: true });
    a.f.netId = o.netId ?? o.id; a.f.remote = true;
    a.f.remoteTick = (act, rdt) => {
      const n = act.f.netTo; if (!n) return;
      if (dist(act.pos, n.pos) > 6) act.place(n.pos, n.yaw);
      else { for (let i = 0; i < 3; i++) act.pos[i] = damp(act.pos[i], n.pos[i] + (n.vel?.[i] || 0) * Math.min(n.age, 0.2), 15, rdt); act.yaw = dampAngle(act.yaw, n.yaw, 15, rdt); }
      n.age += rdt;
    };
    return a;
  },
  removeHero(a) { a = this.g.actor(a); if (!a) return; this.removeFighter(a); a.remove(); },

  // Stable index of a fighter: position in enc.list, else in the spawn roster.
  indexOf(a) { const i = this.enc ? this.enc.list.indexOf(a) : -1; return i >= 0 ? i : -1; },
  byIndex(i) { return (typeof i === 'string' ? this.g.actor(i) : this.enc?.list[i]) || null; },
  // Apply damage that happened elsewhere. Accepts an index into enc.list, an actor id or an actor.
  remoteDamage(i, n, src = null, o = {}) {
    const t = i && i.pos ? i : this.byIndex(i); if (!t) return 0;
    return this.damage(t, n, src && !src.pos ? this.byIndex(src) : src, { ...o, remote: true });
  },
  remoteKill(i, src = null) { const t = i && i.pos ? i : this.byIndex(i); if (t) this.kill(t, src && !src.pos ? this.byIndex(src) : src, { remote: true }); },

  // Compact snapshot of one fighter / all fighters.
  pack(a) {
    a = this.g.actor(a); if (!a) return null;
    const s = { i: a.f?.netId ?? a.id, p: v2(a.pos), y: r2(a.yaw), s: r2(a.speed), h: Math.ceil(a.hp), m: a.maxHp, w: a.weapon, b: a.base, st: a.f?.state || '' };
    if (a.speed > 0.05) s.d = [r2(a.moveDir[0]), r2(a.moveDir[2])];
    if (a.act) s.a = [a.act.clip, r2(a.act.t), r2(a.act.speed), a.act.seq, (a.act.hold ? 1 : 0) | (a.act.upper ? 2 : 0) | (a.act.loop ? 4 : 0) | (a.act.mirror ? 8 : 0)];
    if (!a.alive) s.x = 1; if (a.crouch) s.c = 1;
    return s;
  },
  unpack(a, s, o = {}) {
    a = this.g.actor(a); if (!a || !s) return a;
    if (a.f?.remoteTick && !o.snap) a.f.netTo = { pos: s.p, yaw: s.y, age: 0, vel: s.d ? [s.d[0] * s.s, 0, s.d[1] * s.s] : null };
    else { a.pos = [...s.p]; a.yaw = s.y; }
    a.speed = s.s || 0; if (s.d) a.moveDir = [s.d[0], 0, s.d[1]];
    if (s.m) a.maxHp = s.m; if (s.h !== undefined) a.hp = s.h;
    if (s.w && s.w !== a.weapon) this.arm(a, s.w);
    if (s.b) a.base = s.b; a.crouch = !!s.c;
    if (s.x && a.alive) { a.alive = false; if (a.f) a.f.dead = true; } else if (!s.x && !a.alive) { a.alive = true; if (a.f) a.f.dead = false; }
    if (s.a) { const [clip, t, speed, seq, fl] = s.a; if (a.f && a.f.netSeq !== seq) { a.f.netSeq = seq; a.anim(clip, { from: t, speed, hold: !!(fl & 1), upper: !!(fl & 2), loop: !!(fl & 4), root: false, fade: 0.06 }); if (fl & 8) a.act.mirror = true; } }
    else if (a.act && a.alive && a.f?.netSeq !== undefined) { a.stopAnim(); a.f.netSeq = undefined; }
    return a;
  },
  snapshot() { return { w: this.enc ? this.enc.wave : -1, f: (this.enc ? this.enc.list : this.fighters).map(a => (a.removed ? null : this.pack(a))) }; },
  applySnapshot(snap) { (snap.f || []).forEach((s, i) => { const a = this.byIndex(i); if (a && s) this.unpack(a, s); }); },

  // Attack events: [kind, who, move, target, x, y, z]. Collected when `record` is on or `net` is a callback.
  emitAttack(a, move, target, dir) {
    if (!this.record && !this.net) return;
    if (a !== this.g.player && !this.recordAll && !a.f?.remoteHero) return;
    const id = x => (!x ? null : x.f?.netId ?? (this.indexOf(x) >= 0 ? this.indexOf(x) : x.id));
    const e = [move.startsWith('fire:') ? 'f' : 'a', id(a), move.startsWith('fire:') ? move.slice(5) : move, id(target), ...(dir ? v2(dir) : [])];
    if (this.record) { this.outbox.push(e); if (this.outbox.length > 256) this.outbox.shift(); }
    if (typeof this.net === 'function') this.net(e); else this.net?.send?.(e);
  },
  drainEvents() { const o = this.outbox; this.outbox = []; return o; },
  // Replay a remote attack cosmetically on a puppet.
  playAttack(a, e) {
    a = this.g.actor(a); if (!a || !e) return;
    const [kind, , move, , x, y, z] = e, g = this.g;
    if (kind === 'f') { const d = x !== undefined ? [x, y, z] : [Math.sin(a.yaw), 0, Math.cos(a.yaw)], p = a.at(0.15, 1.4, 0.6); g.fx('muzzle', { pos: p, dir: d, actor: a }); g.fx('tracer', { pos: p, to: [p[0] + d[0] * 40, p[1] + d[1] * 40, p[2] + d[2] * 40], dir: d }); this.sfx(move === 'lightning_rifle' ? 'zap' : move.replace('dual_', ''), a, { vol: 0.7 }); a.anim(/rifle|shotgun/.test(move) ? 'rifle_fire' : /dual/.test(move) ? 'dual_fire' : /smg/.test(move) ? 'smg_fire' : 'pistol_fire', { upper: true }); return; }
    const clip = move.startsWith('dodge:') ? move.slice(6) : move === 'dive' ? 'dive_shoot' : moveDef(move).clip;
    a.anim(clip, { root: false, fade: 0.06 }); this.sfx('whoosh', a, { vol: 0.5 });
  },
};
