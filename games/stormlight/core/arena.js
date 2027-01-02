// Hold the Oathgate: endless co-op waves. The shared reducer owns the foes;
// this mirrors them into a local World so combat feels the same as the campaign.
import { World, noInput } from './sim.js';
import { makeLayout, confine } from './layout.js';
import { derive } from './rpg.js';
import { HERO } from './data.js';
import { ROSTER, NET, OP, initial, presence, reduce, tick } from './shared.js';
import { damp, dist, yawTo, turnTo, clamp } from './util.js';
import { T } from './tuning.js';

export const ARENA_LOOK = { kaladin: 'Kaladin', shallan: 'Shallan', dalinar: 'Dalinar', adolin: 'Adolin', navani: 'Navani', jasnah: 'Jasnah', venli: 'Venli', lift: 'Lift', rysn: 'Rysn', szeth: 'Szeth', bridge: 'Teft', taravangian: 'Taravangian', tales: 'Wit' };

/** A private copy of the shared world for solo play. */
export class LocalHub {
  constructor(seed = 7) { this.w = initial(seed); this.now = 1000; this.id = 1; this.n = 0; this.q = []; presence(this.w, [{ seatId: 1, online: true }], this.now); }
  op(o, a = 0, b = 0) { this.n++; this.q.push([o, a, b]); if (this.q.length > NET.maxOps) this.flush(); }
  flush(p = this.p || [0, 0, 0, 0, 0, 100, 0], z = this.z ?? NET.arena) { this.p = p; this.z = z; while (this.q.length > NET.maxOps) { const part = this.q.splice(0, NET.maxOps); reduce(this.w, { p, h: 0, z, n: this.n - this.q.length, q: part }, null, { seatId: 1, now: this.now }); } reduce(this.w, { p, h: 0, z, n: this.n, q: this.q }, null, { seatId: 1, now: this.now }); this.q = []; }
  step(dt, p, z) { this.now += dt * 1000; this.flush(p, z); tick(this.w, this.now); }
}
export const pack = (p, anim = 0, flags = 0) => [clamp(Math.round(p.x * 10), -3000, 3000), clamp(Math.round(p.y * 10), -500, 2000), clamp(Math.round(p.z * 10), -3000, 3000), Math.round((((p.yaw % 6.2832) + 9.4248) % 6.2832 - 3.1416) * 100), anim & 255, clamp(Math.ceil((p.hp / p.maxHp) * 100), 0, 100), flags];

export class Arena {
  constructor(C, save, hero, o = {}) {
    this.C = C; this.hero = hero; this.o = o; this.events = []; this.env = 'plains'; this.mood = 'dusk'; this.phase = 'play'; this.ui = null; this.details = []; this.found = new Set(); this.isArena = true;
    this.ch = { id: 'arena', title: 'Hold the Oathgate', place: 'The Oathgate plateau', beats: [], details: [], cast: [] }; this.beats = []; this.i = 0; this.time = 0;
    const L = makeLayout('plains', 99); L.solids = [{ model: 'none', x: 0, z: 0, r: 2.2 }]; L.start = { x: 0, z: 6 }; L.hx = L.hz = 30;
    const at = C.index.length - 1, H = HERO[hero];
    // Everyone fights at the height of their oaths here; scores stay comparable because damage is normalised.
    const S = derive(save, C, hero, at, { ideal: Math.max(3, ...H.ideals.map(i => i[1])), pov: ARENA_LOOK[hero] });
    this.norm = 1.6 / ((S.dmg + S.power) / 2);
    const w = this.w = new World(L, { seed: 5, diff: o.diff ?? 1 }); w.scale = 1;
    w.setPlayer(S, { tonics: 3, pov: ARENA_LOOK[hero], heroId: hero });
    this.hub = o.hub || new LocalHub(); this.map = new Map(); this.pend = new Map(); this.sendT = 0; this.run = -1; this.wave = 0; this.over = false; this.score = 0; this.kills = 0; this.respawn = 0;
    this.g = { marks: [] }; this.stats = { kills: 0, perfects: 0, xp: 0, coins: 0, found: [], tones: [] };
    this.who = ARENA_LOOK[hero];
    this.emit('scene', { env: this.env, mood: this.mood }); this.emit('hero', { pov: this.who, hero });
  }
  get beat() { return { type: 'arena', obj: 'Hold the Oathgate', pov: this.who }; }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  setHub(h) { this.hub = h; for (const a of this.map.values()) { a.dead = true; a.gone = true; a.deadT = 9; } this.map.clear(); this.pend.clear(); this.run = -1; }
  focus() { return null; } refresh() {} act() {} interact() {} skip() {} retry() {}
  status() { const A = this.hub.w?.arena; if (!A || !A.on) return 'Gathering'; if (A.over) return 'The Oathgate has fallen'; return A.rest ? `Wave ${A.wave + 1} approaches` : `Wave ${A.wave} · Oathgate ${Math.ceil((A.gate / NET.gateHp) * 100)}%`; }

  step(dt, inp = noInput()) {
    this.time += dt; const w = this.w, p = w.p;
    w.step(dt, p.dead ? noInput() : inp);
    for (const e of w.events) {
      if (e.type === 'remoteHit') { const n = Math.max(1, Math.round(e.n * this.norm * (e.src?.hero ? 1 : 0.5))); this.pend.set(e.a.rid, (this.pend.get(e.a.rid) || 0) + n); continue; }
      this.events.push(e);
    }
    w.events.length = 0;
    if ((this.sendT -= dt) <= 0) { this.sendT = 0.1; for (const [id, n] of this.pend) { const k = Math.min(n, NET.hitCap); this.hub.op(OP.HIT, id, k); if (n > k) this.pend.set(id, n - k); else this.pend.delete(id); } }
    if (this.hub instanceof LocalHub) this.hub.step(dt, pack(p), NET.arena);
    if (p.dead) { this.respawn += dt; if (this.respawn > 5) { this.respawn = 0; Object.assign(p, { dead: false, hp: p.maxHp, x: 0, z: 6, inv: 2, light: p.maxLight }); w.state(p, 'idle'); this.emit('respawn'); } }
    const A = this.hub.w?.arena; if (!A) return;
    if (A.run !== this.run) { if (this.run >= 0) { Object.assign(p, { dead: false, hp: p.maxHp, tonics: 3, x: 0, z: 6 }); w.state(p, 'idle'); this.emit('restart'); } this.run = A.run; this.over = false; this.wave = 0; this.score = 0; }
    if (A.wave !== this.wave) { this.wave = A.wave; if (A.wave) { this.emit('wave', { n: A.wave, boss: A.wave % 5 === 0 }); p.tonics = Math.min(T.maxTonics, p.tonics + (A.wave > 1 ? 1 : 0)); } }
    const sc = A.score.find(s => s[0] === this.hub.id); if (sc) { this.score = sc[1]; this.kills = sc[2]; }
    if (A.over && !this.over) { this.over = true; this.emit('arenaOver', { wave: A.wave, score: this.score }); }
    const seen = new Set();
    for (const f of A.foes) {
      const [id, k, x, z, hp, max, atk, tgt] = f; seen.add(id); let a = this.map.get(id); const R = ROSTER[k];
      if (!a) { a = w.foe(R[0], x / 10, z / 10, { remote: true, puppet: true, rid: id, boss: k >= 8, swings: atk, noLoot: false }); a.maxHp = max; this.map.set(id, a); if (k >= 8) this.g.boss = a; }
      a.hp = hp; a.tx = x / 10; a.tz = z / 10;
      if (atk !== a.swings) { a.swings = atk; w.state(a, 'windup', k === 2 ? 'cast' : k >= 8 ? 'heavy' : 'light' + (1 + (atk % 3))); a.strikeAt = this.time + 0.55; a.strikeMe = tgt === this.hub.id; a.reach = R[3]; if (a.strikeMe) this.emit('telegraph', { a, mv: 'swing' }); a.windup = 0.55; }
    }
    for (const [id, a] of this.map) {
      if (!seen.has(id)) { this.map.delete(id); this.pend.delete(id); if (this.g.boss === a) this.g.boss = null; if (A.over) { a.dead = a.gone = true; a.deadT = 9; } else { w.kill(a, p); } continue; }
      const ox = a.x, oz = a.z; a.x = damp(a.x, a.tx, 8, dt); a.z = damp(a.z, a.tz, 8, dt); if (Math.hypot(a.x, a.z) < 4) confine(w.L, a, Math.min(a.r || 0.4, 1.5)); a.vx = (a.x - ox) / dt; a.vz = (a.z - oz) / dt;
      a.yaw = turnTo(a.yaw, Math.hypot(a.vx, a.vz) > 1 ? Math.atan2(a.vx, a.vz) : yawTo(a, dist(a, p) < 12 ? p : { x: 0, z: 0 }), 8 * dt);
      if (a.strikeAt && this.time >= a.strikeAt) {
        a.strikeAt = 0; w.state(a, 'recover');
        if (a.strikeMe && dist(a, p) < a.reach + 1.5) w.hurt(p, p.maxHp * (a.boss ? 0.16 : 0.07) * (1 + Math.min(this.wave, 20) * 0.03), a, { knock: a.boss ? 10 : 3 });
        this.emit('foeSwing', { a, heavy: a.boss });
      }
      if (a.st === 'recover' && a.stT > 0.5) w.state(a, 'idle');
    }
  }
}
