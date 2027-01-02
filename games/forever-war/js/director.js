// Runs a chapter beat by beat. Rendering, sound and UI sit behind `host`,
// so the whole campaign can also run headless.
import { Sim, blankInput } from './sim.js';
import { Ride, Transit, Command, Task } from './modes.js';
import { makeWorld } from './maps.js';
import { FOES, WEAPONS } from './defs.js';
import { T } from './tuning.js';
import * as C from './campaign.js';
import { CAST } from './story/dsl.js';
import { clamp, hashStr } from './util.js';
import { spoken } from './lines.js';

const NULL = new Proxy({}, { get: (_, k) => (k === 'then' ? undefined : () => undefined) });

export const speaker = w => CAST[w]?.[0] ?? w;
export function check(cond, s) {
  if (!cond) return true;
  const v = { bond: s.bond, trust: s.trust, mercy: s.mercy, drift: C.drift(s), spent: s.spent };
  const m = /^(!?)(\w+)(?:([<>]=?|=)(-?[\d.]+))?$/.exec(cond); if (!m) return true;
  const [, not, k, op, n] = m;
  if (k[0] === 'f' && /^f\d+$/.test(k)) return C.hasFlag(s, +k.slice(1)) !== !!not;
  const a = v[k], b = +n;
  return op === '>' ? a > b : op === '<' ? a < b : op === '>=' ? a >= b : op === '<=' ? a <= b : a === b;
}

// Everything a scene needs loaded.
export function needs(ch, i) {
  const bodies = new Set(), props = new Set(), b0 = ch.beats[i];
  const wpn = w => { const W = WEAPONS[w]; if (W?.prop) props.add(W.prop); if (W?.off) props.add(W.off); if (W?.kind === 'bow') { props.add('sword'); props.add('shield'); } };
  const cast = c => { for (const e of c || []) { bodies.add(e.body); if (e.prop) props.add(e.prop); if (e.off) props.add(e.off); } };
  const grp = g => { const d = FOES[g[0]]; if (!d) return; bodies.add(g[4]?.body || d.body); if (d.prop) props.add(d.prop); if (d.off) props.add(d.off); };
  bodies.add(b0.body || 'mandella'); wpn(b0.weapon); cast(b0.cast);
  for (let j = i + 1; j < ch.beats.length && ch.beats[j].k !== 'scene' && ch.beats[j].k !== 'vista'; j++) {
    const b = ch.beats[j];
    for (const w of b.waves || []) if (Array.isArray(w)) w.forEach(grp);
    (b.spawn || []).forEach(grp); Object.values(b.ambush || {}).forEach(w => w.forEach(grp));
    if (b.skeet) grp(['skeet']);
    for (const it of b.items || []) if (it.prop) props.add(it.prop);
    if (b.t === 'carry') props.add(b.prop || 'crate');
    for (const f of [b, b.pre, b.post]) if (f) { wpn(f.weapon); cast(f.add); if (f.body) bodies.add(f.body); }
  }
  return { bodies: [...bodies], props: [...props] };
}

export class Director {
  constructor(chapters, save, host = NULL, o = {}) {
    this.chapters = chapters; this.save = save; this.host = host; this.o = o; this.gen = 0; this.state = 'idle'; this.blank = blankInput();
  }
  // ------------------------------------------------------------ flow
  // `mark` is a bookmark from bookmark(): the exact place inside beat `bi`.
  async start(ci, bi = 0, mark = null) {
    const gen = ++this.gen; this.ci = ci; this.ch = this.chapters[ci]; this.stats = { time: 0, deaths: 0, kills: 0, bonus: 0, hp: 100 };
    this.sim = null; this.mode = null; this.W = null; this.sceneI = -1; this.tries = 0; this.queue = []; this.after = null; this.pending = 0; this.trail = []; this.line = null;
    bi = clamp(bi, 0, this.ch.beats.length - 1);
    if (mark && (mark.id !== this.ch.id || mark.bi !== bi)) mark = null;
    const B = this.ch.beats;
    // rebuild the stage that beat `bi` stands on
    let si = bi; while (si > 0 && !['scene', 'vista'].includes(B[si].k)) si--;
    if (si < bi && ['scene', 'vista'].includes(B[si].k) && !['ride', 'transit'].includes(B[bi].k)) {
      this.bi = si; await this.enter(B[si], gen); if (gen !== this.gen) return;
      for (let j = si + 1; j < bi; j++) {
        const b = B[j]; if (b.if && !check(b.if, this.save)) continue;
        // an effect that leads straight into this beat plays out in full
        const live = b.k === 'fx' && j === bi - 1 && !mark?.trail?.length;
        if (b.k === 'fx') this.apply(b, !live);
        if (b.pre) this.apply(b.pre, true);
        if (b.k === 'do' && this.sim) this.replay(b);
        if (b.post) this.apply(b.post, true);
      }
    }
    if (mark) {
      for (const k in this.stats) if (Number.isFinite(mark.stats?.[k])) this.stats[k] = Math.max(0, mark.stats[k]);
      if (Number.isFinite(mark.course)) this.pending = clamp(mark.course, -1, 1);
      if (this.sim && Array.isArray(mark.pos) && mark.pos.every(Number.isFinite)) this.apply({ at: { x: mark.pos[0], z: mark.pos[1], yaw: mark.pos[2] } }, true);
    }
    this.restore = mark && Array.isArray(mark.trail) && mark.trail.length ? mark.trail : null;
    this.bi = bi - 1; return this.next();
  }
  // Leave the stage as a finished objective would have.
  replay(b) {
    const s = this.sim, W = this.W;
    const stand = a => { const g = W.anchor(a), f = W.free(g.x, g.z, 0.4); this.apply({ at: { x: f.x, z: f.z, yaw: g.yaw || Math.atan2(g.x - s.p.x, g.z - s.p.z) } }, true); };
    if (b.each) for (let n = 1; n <= (b.n || 9); n++) if (b.each[n]) this.apply(b.each[n], true);
    if (b.t === 'go') stand(b.at);
    else if (b.t === 'carry') stand(b.to);
    else if (b.exit) stand(b.exit);
    else if (b.goalAt) stand(b.goalAt);
    else if (b.t === 'use' && b.items?.length) stand(b.items[b.items.length - 1].at);
    else if (b.t === 'escort') { const end = b.route[b.route.length - 1]; this.apply({ set: { [b.who]: { put: end, follow: false } } }, true); stand(end); }
    else if (b.t === 'fight' && b.waves?.length) { const g = W.anchor(b.waves[b.waves.length - 1][0][2]), d = Math.hypot(g.x - s.p.x, g.z - s.p.z); if (d > 45) stand([g.x + (s.p.x - g.x) / d * 30, g.z + (s.p.z - g.z) / d * 30]); }
    if (b.keep) {
      for (const g of b.spawn || []) s.spawnGroup(g);
      if (b.ring) s.foes().forEach((e, i, a) => { e.watch = 0.01 + (i / a.length - 0.5) * 4; const R = e.ring || 6; e.x = s.p.x + Math.sin(e.watch) * R; e.z = s.p.z + Math.cos(e.watch) * R; e.y = W.height(e.x, e.z); e.yaw = Math.atan2(s.p.x - e.x, s.p.z - e.z); e.st = 'sit'; });
    } else s.clearFoes();
  }
  // Where the player is inside the current beat, for resuming on this device.
  bookmark() {
    if (!this.ch || !['talk', 'card', 'do', 'task', 'cmd', 'ride', 'transit', 'dead'].includes(this.state)) return null;
    const s = this.sim, r = v => Math.round(v * 100) / 100;
    const m = { id: this.ch.id, bi: this.bi, course: this.pending || this.mode?.choice || 0, stats: Object.fromEntries(Object.entries(this.stats).map(([k, v]) => [k, Math.round(v)])), trail: this.trail.slice() };
    if (s) { const p = this.beat.k === 'do' && !this.keeps() ? this.snap : s.p; m.pos = [r(p.x), r(p.z), r(p.yaw)]; }
    return m;
  }
  // Objectives whose partial progress is worth keeping.
  keeps() { const b = this.beat; return b.k === 'do' && ['use', 'free', 'carry'].includes(b.t) && !b.limit && !b.race && !b.spawn && !b.hazard; }
  stop() { this.gen++; this.state = 'idle'; this.sim = null; this.mode = null; }
  async next() {
    const gen = this.gen;
    for (;;) {
      this.bi++;
      if (this.bi >= this.ch.beats.length) return this.finish();
      const b = this.ch.beats[this.bi];
      if (b.if && !check(b.if, this.save)) { this.restore = null; continue; }
      if (b.k === 'fx') { this.apply(b); continue; }
      this.trail = [];
      this.host.checkpoint?.(this.ci, this.bi);
      this.tries = 0;
      const at = this.bi;
      await this.enter(b, gen);
      if (gen !== this.gen) return;
      if (this.restore) { this.retrace(); if (this.bi !== at || gen !== this.gen) return; }
      if (this.state !== 'skip') return;
    }
  }
  // Walk back through what was done in this beat before leaving.
  retrace() {
    const trail = this.restore; this.restore = null; if (!trail) return;
    this.quiet = true;
    try {
      for (const e of trail) {
        if (this.beat !== this.ch.beats[this.bi] || !['talk', 'do'].includes(this.state)) break;
        if (typeof e === 'number') { if (this.state === 'talk') this.advance(e); else break; }
        else if (this.state === 'do' && this.sim) {
          const s = this.sim;
          if (e === 'd') { const it = s.items[0]; if (!it?.carry) break; s.items.shift(); it.done = true; s.obj.n++; s.emit('deliver', { n: s.obj.n, x: s.obj.goal.x, z: s.obj.goal.z }); }
          else { const it = s.items.find(q => q.i === e?.u && !q.done && !q.carry); if (!it) break; it.done = true; s.obj.n++; s.bonus += it.bonus || 10; s.emit('used', { it }); }
          this.drain();
          if (s.obj && !this.after && s.obj.t !== 'free' && s.obj.n >= s.obj.need) s.complete();
          this.drain();
        } else break;
      }
    } finally { this.quiet = false; }
    if (this.state === 'talk' && this.line) this.host.line?.(this.line, this);
  }
  opts() { return { seed: hashStr(this.ch.id) + this.bi + this.tries, diff: this.o.diff, quick: this.o.quick, god: this.o.god, ease: T.on.adaptive ? Math.max(0.55, 1 - this.tries * 0.15) : 1, gap: C.techGap(this.ch, this.save) }; }

  async enter(b, gen) {
    this.beat = b; const H = this.host;
    if (b.pre) this.apply(b.pre, !!this.restore);
    switch (b.k) {
      case 'scene': {
        this.state = 'load'; this.mode = null;
        this.W = makeWorld(b.map); this.sceneI = this.bi;
        const suit = (b.body || '').startsWith('suit');
        this.sim = new Sim(this.W, { ...this.opts(), spawn: b.at || 'start', weapon: b.weapon, suit, rules: b.rules });
        this.steady(); this.sim.hold = true;
        this.body = b.body || 'mandella'; this.camo = b.camo;
        for (const e of b.cast || []) this.addCast(e);
        await H.scene?.(b, this, needs(this.ch, this.bi)); if (gen !== this.gen) return;
        this.apply({ show: b.show, hide: b.hide, look: b.look }, true);
        this.state = 'skip'; return;
      }
      case 'vista':
        this.state = 'load'; this.sim = null; this.mode = null; this.W = null; this.sceneI = this.bi;
        await H.vista?.(b, this); if (gen !== this.gen) return;
        this.state = 'skip'; return;
      case 'card': this.state = 'card'; H.card?.(b, this); return;
      case 'talk': this.queue = b.lines.slice(); this.state = 'talk'; if (this.sim) { this.sim.hold = true; this.gather(b.lines); } if (!this.advanceLine()) this.state = 'skip'; return;
      case 'do': return this.beginDo(b);
      case 'task': {
        const al = C.alienation(this.ch, this.save), o = this.opts();
        if (b.kind === 'pick') { o.priceK = b.inflate ? 1 + al * 0.3 : 1; if (b.rich) o.budgetK = clamp(1 + C.drift(this.save) * 0.15, 0.85, 1.3); }
        this.mode = new Task(b, o); this.state = 'task'; if (this.sim) this.sim.hold = true; H.task?.(b, this.mode, this); return;
      }
      case 'cmd': { const pk = this.perks(b); this.mode = new Command(b, { ...this.opts(), icept: pk.reduce((n, p) => n + (p.icept || 0), 0), slow: pk.reduce((n, p) => n * (p.slow || 1), 1) }); for (const p of pk) H.perk?.(p, this); } this.state = 'cmd'; if (this.sim) this.sim.hold = true; H.cmd?.(b, this.mode, this); return;
      case 'ride': case 'transit': {
        this.state = 'load'; this.sim = null; this.W = null;
        this.mode = b.k === 'ride' ? new Ride(b, this.opts()) : new Transit(b, { ...this.opts(), choice: this.pending || 0 });
        this.pending = 0;
        await H.stage?.(b, this.mode, this); if (gen !== this.gen) return;
        this.radio = (b.radio || []).slice(); this.state = b.k; H.play?.(b, this); return;
      }
    }
  }
  steady() { const k = C.standing(this.save); Object.assign(this.sim, { allyMul: k.ally, regenMul: k.regen, rallyMul: k.rally }); }
  // Apply a change in standing and tell the player.
  grant(fx) { if (!fx) return; C.adjust(this.save, fx); if (this.sim) this.steady(); if (!this.quiet) this.host.chose?.({ fx }, this, true); }
  // Preparations made chapters ago pay off here.
  perks(b) { return (b.perks || []).filter(p => C.hasFlag(this.save, p.flag)); }
  // A clear spot in front of the player, at talking distance.
  beside(e) {
    const s = this.sim, p = s.p, W = this.W, [x0, z0, x1, z1] = W.bounds, R = W.indoor ? 2.2 : 2.8;
    for (let i = 0; i < 12; i++) {
      const a = p.yaw + (i % 2 ? 1 : -1) * (0.45 + Math.floor(i / 2) * 0.5), x = p.x + Math.sin(a) * R, z = p.z + Math.cos(a) * R;
      if (x < x0 + 0.6 || x > x1 - 0.6 || z < z0 + 0.6 || z > z1 - 0.6) continue;
      const f = W.free(x, z, 0.5); if (Math.hypot(f.x - x, f.z - z) > 0.3) continue;
      if (s.ents.some(q => q !== e && q.alive && Math.hypot(q.x - x, q.z - z) < 1.4)) continue;
      const y = W.height(x, z); if (!W.sees({ x, y: y + 1.5, z }, { x: p.x, y: p.y + 1.5, z: p.z })) continue;
      return { x, z, yaw: Math.atan2(p.x - x, p.z - z) };
    }
    const f = W.free(p.x + Math.sin(p.yaw) * R, p.z + Math.cos(p.yaw) * R); return { x: f.x, z: f.z, yaw: p.yaw + Math.PI };
  }
  put(e, a) { Object.assign(e, { x: a.x, z: a.z, y: this.sim.rules.swim ? this.sim.p.y : this.W.height(a.x, a.z), yaw: a.yaw || 0, goto: null, speed: 0 }); if (e.rest !== undefined) e.rest = e.yaw; }
  // Companions who speak in the coming exchange step up beside the player.
  gather(lines) {
    const s = this.sim, who = new Set();
    const walk = ls => { for (const l of ls || []) { if (typeof l === 'string') { who.add(l.split('|')[0]); continue; } who.add(l.w); for (const o of l.opts || []) walk(o.re); } };
    walk(lines);
    for (const w of who) {
      const e = s.npc(w); if (!e || !e.follow || e.st !== 'move' || e.goto || s.rules.swim) continue;
      const d = Math.hypot(e.x - s.p.x, e.z - s.p.z);
      if (d > 4.5 || d < 1.2) this.put(e, this.beside(e));
    }
  }
  addCast(e) {
    const s = this.sim, a = e.near ? this.beside() : e.at ? this.W.anchor(e.at) : { x: s.p.x - Math.sin(s.p.yaw) * 3 + (s.ents.length % 2 ? 2 : -2), z: s.p.z - Math.cos(s.p.yaw) * 3, yaw: s.p.yaw };
    const [ox, oz] = e.d || [0, 0];
    const { at, d: _d, near, ...rest } = e;
    const n = s.ally(e.who, e.body, a.x + ox, a.z + oz, { yaw: e.yaw ?? a.yaw ?? 0, ...rest });
    if (e.fixed || e.st === 'lie' || e.st === 'down' || e.exact) { n.x = a.x + ox; n.z = a.z + oz; n.y = this.W.height(n.x, n.z); }
    if (!e.follow && e.rest === undefined && (e.fixed || e.yaw !== undefined || e.pose)) n.rest = n.yaw;
    if (!e.extra) n.vip = true;
    return n;
  }
  // Stage directions.
  apply(f, instant) {
    if (!f) return; const s = this.sim;
    for (const t of [].concat(f.show || [])) { this.setTag(t, true); }
    for (const t of [].concat(f.hide || [])) { this.setTag(t, false); }
    if (f.fx && !instant) C.adjust(this.save, f.fx);
    if (f.course !== undefined && !instant) this.pending = f.course;
    if (s) {
      if (f.weapon) { s.setWeapon(f.weapon); s.stash = 0; }
      if (f.rules) Object.assign(s.rules, f.rules);
      if (f.at) { s.place(f.at); for (const e of s.ents) if (e.follow) { const q = this.W.free(s.p.x + (e.slot % 2 ? 2 : -2), s.p.z - 2 - e.slot); e.x = q.x; e.z = q.z; e.y = s.rules.swim ? s.p.y : this.W.height(q.x, q.z); } }
      if (f.body) { this.body = f.body; s.suit = f.body.startsWith('suit'); }
      if (f.camo) this.camo = f.camo;
      if (f.clear) s.ents = s.ents.filter(e => e.team !== 'ally' || (f.clear === 'extras' && !e.extra));
      for (const w of [].concat(f.drop || [])) s.ents = s.ents.filter(e => e.who !== w);
      for (const e of f.add || []) { s.ents = s.ents.filter(q => q.who !== e.who); this.addCast(e); }
      for (const [w, o] of Object.entries(f.set || {})) {
        const e = s.npc(w); if (!e) continue;
        const { to, put, near, ...rest } = o; Object.assign(e, rest);
        if (near) this.put(e, this.beside(e));
        if (put) { const a = this.W.anchor(put); Object.assign(e, { x: a.x, z: a.z, y: this.W.height(a.x, a.z), yaw: a.yaw || 0, goto: null }); }
        if (to) { const a = this.W.anchor(to); if (instant) Object.assign(e, { x: a.x, z: a.z, y: this.W.height(a.x, a.z) }); else { e.goto = a; e.fixed = false; } }
      }
      if (f.heal) s.p.hp = s.p.maxHp;
    }
    this.host.fx?.(f, this, instant || this.quiet);
  }
  setTag(t, on) { if (!this.W) return; for (const p of this.W.props) if (p.tag === t) { p.on = on; if (p.c) p.c.off = !on; } this.host.tag?.(t, on); }

  // ------------------------------------------------------------ dialogue
  advanceLine() {
    while (this.queue.length) {
      const l = this.queue.shift(); if (!check(l.if, this.save)) continue;
      this.line = { ...l, name: speaker(l.w), text: this.fill(l.t) };
      if (l.opts) this.line.opts = l.opts.filter(o => check(o.fx.if, this.save));
      if (!this.quiet && !this.restore) this.host.line?.(this.line, this); return true;
    }
    this.line = null; if (!this.quiet) this.host.line?.(null, this); return false;
  }
  fill(t) {
    if (!t || !t.includes('{')) return t;
    const c = C.clocks(this.ch, this.save);
    return t.replace(/\{(\w+)\}/g, (_, k) => ({ year: Math.round(c.year), age: Math.round(c.age), pay: C.money(this.ch, C.backPay(this.ch, this.save)), served: Math.round(c.served), mg: Math.round(C.marygayAge(this.ch, this.save)), gap: Math.round(C.techGap(this.ch, this.save) * 100) }[k] ?? _));
  }
  // Continue from a card or line; `i` picks an option.
  advance(i = 0) {
    if (this.state === 'card') { this.host.card?.(null, this); return this.end(); }
    if (this.state !== 'talk' || !this.line) return;
    if (!this.line.said && (this.beat.k === 'talk' || this.keeps())) this.trail.push(this.line.opts ? clamp(i, 0, this.line.opts.length - 1) : 0);
    if (this.line.opts) {
      const o = this.line.opts[clamp(i, 0, this.line.opts.length - 1)];
      C.adjust(this.save, o.fx); if (o.fx.course !== undefined) this.pending = o.fx.course;
      if (o.fx.bonus) this.stats.bonus += o.fx.bonus;
      if (o.fx.do) this.apply(o.fx.do);
      if (!this.quiet) this.host.chose?.(o, this);
      this.queue.unshift(...o.re);
      const said = this.o.speak && !this.quiet && spoken(o); if (said) this.queue.unshift({ w: 'M', t: said, said: true });
    }
    if (!this.advanceLine()) { if (this.after) { const a = this.after; this.after = null; this.state = 'do'; a(); } else return this.end(); }
    if (!this.quiet && this.state !== 'wait' && this.state !== 'load') this.host.moved?.(this);
  }
  // Lines spoken in the middle of an objective.
  interject(lines) {
    if (!lines?.length) return;
    this.queue = lines.map(l => (typeof l === 'string' ? { w: l.split('|')[0], t: l.split('|').slice(1).join('|') } : l));
    this.state = 'talk'; this.after = () => { if (this.sim.obj?.done) this.end(); };
    this.gather(this.queue);
    if (!this.advanceLine()) { this.state = 'do'; const a = this.after; this.after = null; a(); }
  }

  // ------------------------------------------------------------ objectives
  beginDo(b) {
    const s = this.sim; if (!s) { this.state = 'skip'; return; }
    s.hold = false; s.ease = this.opts().ease; s.firstMiss = undefined;
    this.snap = { x: s.p.x, z: s.p.z, yaw: s.p.yaw, w: s.wid, ents: s.ents.filter(e => e.team === 'ally').map(e => ({ ...e })), kills: s.kills, bonus: s.bonus };
    s.p.hp = Math.max(s.p.hp, b.t === 'fight' || b.t === 'survive' ? T.fightStartHp : 70);
    const pk = this.perks(b);
    s.setObjective(pk.some(p => p.thin) ? { ...b, waves: b.waves.map(w => w.map(g => (g[1] > 2 ? [g[0], g[1] - 1, ...g.slice(2)] : g))) } : b); this.radio = (b.radio || []).slice(); this.state = 'do';
    this.host.play?.(b, this);
    for (const p of pk) this.host.perk?.(p, this);
  }
  retry() {
    const b = this.beat; this.tries++;
    if (b.k === 'do') {
      const s = this.sim, n = this.snap;
      s.ents = n.ents.map(e => ({ ...e })); s.shots = []; s.drops = []; s.zones = []; s.kills = n.kills; s.bonus = n.bonus;
      Object.assign(s.p, { hp: s.p.maxHp, dead: false, cause: '', st: 'move', dodgeT: 0, mercy: 1, carry: null, crouch: false, rallyCd: 0, buff: 0 });
      s.place(n); s.setWeapon(n.w); s.stash = 0; this.host.respawn?.(this);
      return this.beginDo(b);
    }
    if (b.k === 'ride') { this.mode = new Ride(b, this.opts()); this.state = 'load'; const gen = this.gen; return Promise.resolve(this.host.stage?.(b, this.mode, this)).then(() => { if (gen === this.gen) { this.radio = (b.radio || []).slice(); this.state = 'ride'; this.host.play?.(b, this); } }); }
    return this.enter(b, this.gen);
  }
  skip() { // mercy exit after repeated failure, or from the pause menu
    if (!['do', 'task', 'cmd', 'ride', 'transit', 'dead'].includes(this.state)) return;
    if (this.sim) { const s = this.sim; if (s.p.dead) { Object.assign(s.p, { hp: s.p.maxHp, dead: false, st: 'move' }); this.host.respawn?.(this); } if (this.beat.k === 'do') { if (this.beat.each) for (const k in this.beat.each) this.apply(this.beat.each[k], true); if (s.obj?.goal) s.place(s.obj.goal); s.obj = null; } }
    this.mode = null; this.end();
  }
  end() {
    const b = this.beat;
    if (b.k === 'do' && this.sim) { const s = this.sim; this.stats.kills += s.kills; this.stats.bonus += s.bonus; s.kills = 0; s.bonus = 0; this.stats.hp = s.p.hp; if (!b.keep) s.clearFoes(); s.obj = null; s.hold = true; s.items = []; s.p.vx = s.p.vz = 0; s.p.speed = 0; s.p.crouch = false; s.p.carry = null; }
    if (this.mode) { this.stats.kills += this.mode.kills; this.stats.bonus += this.mode.bonus; this.mode = null; }
    this.host.ended?.(b, this);
    if (b.post) this.apply(b.post);
    this.state = 'wait';
    const p = this.next();
    return this.host.error ? p.catch(e => this.host.error(e)) : p;
  }
  finish() {
    const s = this.save, par = this.ch.par || 420;
    const score = C.chapterScore({ ...this.stats, par });
    C.markDone(s, this.ci); s.best = Math.max(s.best, score); s.score = Math.min(1e7, s.score + score); s.runs++;
    s.ch = Math.min(this.ci + 1, this.chapters.length - 1); s.beat = 0;
    this.state = 'end'; this.result = { ...this.stats, score, last: this.ci === this.chapters.length - 1 };
    this.host.finish?.(this.result, this);
  }

  // ------------------------------------------------------------ tick
  step(dt, inp) {
    const st = this.state;
    if (st === 'do' || st === 'talk' || st === 'task' || st === 'cmd' || st === 'card') {
      if (this.sim) {
        if (st === 'do') { this.stats.time += dt; this.sim.step(dt, inp); }
        else { this.blank.yaw = this.sim.p.yaw; this.sim.frozen = true; this.sim.step(dt, this.blank); this.sim.frozen = false; }
        this.drain();
      }
    }
    if (this.mode && ['task', 'cmd', 'ride', 'transit'].includes(this.state)) {
      const m = this.mode, b = this.beat; this.stats.time += dt;
      m.step(dt, inp); this.chatter(m.t);
      for (const e of m.events.splice(0)) this.host.event?.(e, this);
      if (m.failed) return this.die(m.failed);
      if (m.done) {
        if (b.k === 'transit') { const d = m.drift; C.addDrift(this.save, d); this.host.arrived?.(b, d, this); }
        if (b.k === 'task') { const r = m.result || {}; this.grant(b.reward); if (r.perfect) this.grant(b.perfect); for (const i of r.chosen || []) this.grant(b.items[i].fx); if (b.spend && r.spent) C.adjust(this.save, { spend: Math.round(r.spent / m.budget * b.spend) }); }
        if (b.reward && b.k !== 'task') this.grant(b.reward);
        this.end();
      }
    }
  }
  chatter(t) { while (this.radio?.length && this.radio[0][0] <= t) { const [, w, text] = this.radio.shift(); this.host.radio?.(speaker(w), this.fill(text), this, { w, t: text }); } }
  die(why) { this.stats.deaths++; this.state = 'dead'; this.why = why; this.host.dead?.(why, this); }
  drain() {
    const s = this.sim, b = this.beat;
    for (const e of s.events.splice(0)) {
      if (!this.quiet) this.host.event?.(e, this);
      if (this.state !== 'do') continue;
      if (e.type === 'used') {
        const it = e.it; this.grant(it.fx); if (it.do) this.apply(it.do);
        if (this.keeps()) this.trail.push({ u: it.i });
        if (it.note && !this.quiet) this.host.radio?.('', this.fill(it.note), this, { w: 'N', t: it.note });
        if (it.say) this.interject(it.say);
        if (!this.quiet && this.keeps()) this.host.moved?.(this);
      }
      if (e.type === 'deliver') { if (b.each?.[e.n]) this.apply(b.each[e.n]); if (this.keeps()) { this.trail.push('d'); if (!this.quiet) this.host.moved?.(this); } }
      if (e.type === 'wave' && b.onWave?.[e.n]) { const [w, t] = b.onWave[e.n]; this.host.radio?.(speaker(w), t, this, { w, t }); }
      if (e.type === 'slip') { this.grant({ mercy: -5 }); if (b.slip) this.host.radio?.(speaker(b.slipBy || 'N'), b.slip, this, { w: b.slipBy || 'N', t: b.slip }); }
      if (e.type === 'dead') return this.die(e.cause);
      if (e.type === 'fail') return this.die(e.why);
      if (e.type === 'complete') {
        const ob = s.obj;
        // lines the player outran still get heard
        if (this.radio?.length && !this.o.quick && !this.quiet) { this.radio.length = Math.min(this.radio.length, 2); this.chatter(1e9); }
        this.grant(b.reward);
        if (ob.won) this.grant(b.won);
        if (ob.t === 'hold' && !ob.slips) this.grant(b.clean);
        this.grant((ob.joined || 0) > 15 ? b.joined : b.spared);
        if (this.state === 'do') return this.end();
      }
    }
    if (this.state === 'do' && s.obj) this.chatter(s.obj.el);
  }
}
