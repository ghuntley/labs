// The rules of one scene: movement, combat, foes, companions and objectives.
import { T, FOES } from './tuning.js';
import * as Piece from './pieces.js';
import * as Fight from './combat.js';
import { BARKS } from './story/barks.js';
import { buildLevel, anchor } from './maps.js';
import { CAST, parseLine } from './cast.js';
import { DIMS } from './propdims.js';
import { lineId, noteId, askId, voiceOf, parseNote, barkId } from './lines.js';
import { clamp, damp, turn, wrap, dist, rng, hash } from './util.js';

export const noInput = () => ({ mx: 0, mz: 0, aim: null, sprint: false, strike: false, strikeHeld: false, dodge: false, flash: false, call: false, flare: false, use: false, useHeld: false, pick: -1 });
const ms = v => v / 1000, RAD = Math.PI / 180;
const angTo = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
export const MOVES = [...T.combo, T.dashStrike, T.riposte];
const inArc = (a, yaw, b, deg) => Math.abs(wrap(angTo(a, b) - yaw)) <= deg * RAD / 2;

export class Sim {
  // o: { perks, god, dmgMul, diff, found:Set, quick, net }
  constructor(scene, o = {}) {
    this.scene = scene; this.o = o; this.perks = o.perks || {};
    this.L = o.level || buildLevel(scene.map, scene.key);
    this.R = rng(hash(scene.key || 'x') ^ 0x9e37);
    this.t = 0; this.events = []; this.foes = []; this.shots = []; this.flares = []; this.drops = []; this.objs = []; this.npcs = []; this.zones = []; this.waves = []; this.allies = []; this.framing = null; this.staged = null; this.thread = null; this.barkT = 4; this.dark = false; this.peers = new Map();
    this.queue = []; this.line = null; this.listening = false; this.lull = null; this.stop = 0; this.slow = 0; this.done = false; this.endT = 0;
    this.stats = { kills: 0, deaths: 0, pages: 0, perfect: 0, score: 0, steps: 0 };
    this.diff = o.diff ?? 1; this.mods = scene.mods || {};
    const L = this.L, who = CAST[scene.who] || CAST.navy;
    this.p = { x: L.start.x, z: L.start.z, y: L.floor(L.start.x, L.start.z), yaw: L.start.yaw, vx: 0, vz: 0, speed: 0, who: who.id, st: 'move', stT: 0, act: 0,
      hp: 0, maxHp: T.hpMax + 20 * this.perk('grit'), charge: T.chargeMax, flares: Math.min(T.flaresMax + this.perk('magnesium'), (this.mods.flares ?? T.flaresStart) + this.perk('magnesium')),
      inv: 0, dodgeCd: 0, sinceDodge: 9, riposte: 0, callCd: 0, comboT: 9, combo: 0, buf: null, bufT: 0, sinceHurt: 9, kx: 0, kz: 0, ward: this.perk('ward'), boon: 0, useT: 0, carry: null };
    this.p.hp = this.p.maxHp; this.p.maxFlares = T.flaresMax + this.perk('magnesium');
    this.check = { x: this.p.x, z: this.p.z };
    this.taken = [];
    this.echo = null; this.revealT = 0; this.choice = null; this.focus = null; this.nid = 0;

    // companions
    (scene.with || []).forEach((id, i) => this.addAlly(id, i));
    // bystanders
    for (const [id, at, dx = 0, dz = 0, x = {}] of scene.cast || []) this.addNpc(id, x.o?.exact ? anchor(L, [at, dx, dz]) : this.spot(at, dx, dz, 0.6), x);
    // build every step's objects up front so ids are stable for co-op
    this.steps = scene.steps.map((s, i) => this.prep(s, i));
    // loose pages
    (scene.notes || []).forEach((n, i) => {
      const { title, text, who } = parseNote(scene, n);
      const sides = L.sides.length, a = i < sides ? 's' + i : 1 + ((i * 2 + 1) % Math.max(1, L.path.length - 1));
      const pos = this.scatter(a, i + 7, 2.5, 5);
      this.objs.push({ id: 200 + i, kind: 'page', idx: i, x: pos.x, z: pos.z, y: L.floor(pos.x, pos.z), title, text, who, prop: 'page', done: !!o.found?.has(i), step: -1, hidden: i % 3 === 2 });
    });
    // supplies
    if (!this.mods.calm && !this.mods.noSupply) for (let i = 1; i < L.path.length; i += 2) {
      const pos = this.scatter(i, i + 31, 2, 4); this.drops.push({ x: pos.x, z: pos.z, y: L.floor(pos.x, pos.z), kind: i % 4 === 1 ? 'heal' : 'flare', fixed: true });
    }
    // roaming foes
    if (scene.foes) {
      const list = typeof scene.foes === 'string' ? scene.foes.split(/\s+/).flatMap(t => { const [k, n] = t.split('*'); return Array(+n || 1).fill(k); }) : scene.foes;
      list.forEach((k, i) => { const a = 1 + Math.floor(i * (L.path.length - 1) / list.length); const pos = this.scatter(Math.min(a, L.path.length - 1), i + 50, 1, 4); this.spawn(k, pos.x, pos.z, { id: 100 + i, idle: true }); });
    }
    this.si = -1; this.say(scene.intro); this.next();
    if (o.resume) this.restore(o.resume);
  }
  perk(id) { return this.perks[id] || 0; }
  emit(type, d = {}) { d.type = type; this.events.push(d); return d; }

  // ---------------------------------------------------------------- placement
  spot(at, dx = 0, dz = 0, r = 0.5) {
    const a = anchor(this.L, at); let p = this.L.nearestFree(a.x + dx, a.z + dz, r);
    for (let k = 0; k < 12 && this.taken.some(q => dist(q, p) < 1.3); k++) { const g = k * 2.4; p = this.L.nearestFree(a.x + dx + Math.cos(g) * (1.5 + k * 0.3), a.z + dz + Math.sin(g) * (1.5 + k * 0.3), r); }
    this.taken.push(p); return p;
  }
  scatter(at, seed, r0, r1) {
    const a = anchor(this.L, at), R = rng(hash(this.scene.key || '') + seed * 977);
    for (let k = 0; k < 16; k++) {
      const g = R() * 6.283, d = R.range(r0, r1), x = a.x + Math.cos(g) * d, z = a.z + Math.sin(g) * d;
      if (this.L.clear(x, z, 0.6) && this.L.reach(x, z) && this.L.sight(a.x, a.z, x, z) && !this.taken.some(q => Math.hypot(q.x - x, q.z - z) < 1.5)) { const p = { x, z }; this.taken.push(p); return p; }
    }
    return this.spot(at, R.range(-1, 1), R.range(-1, 1));
  }
  addNpc(id, pos, x = {}) {
    const n = { id: this.npcs.length, who: id, x: pos.x, z: pos.z, y: this.L.floor(pos.x, pos.z), yaw: x.yaw !== undefined ? x.yaw * RAD : this.R() * 6.28, st: x.pose || 'move', stT: 0, speed: 0, name: x.name, hidden: !!x.hidden, ...x.o };
    if (x.yaw === undefined) n.yaw = angTo(n, this.L.start);
    this.npcs.push(n); return n;
  }
  addAlly(id, i = this.allies.length) {
    const fx = Math.sin(this.p.yaw), fz = Math.cos(this.p.yaw), sd = (i % 2 ? 1 : -1) * (1.6 + (i >> 1) * 0.8);
    const p = this.spot(this.p, fx * 1.2 - fz * sd, fz * 1.2 + fx * sd);
    const a = { id: i, who: id, x: p.x, z: p.z, y: this.L.floor(p.x, p.z), yaw: this.p.yaw, st: 'move', stT: 0, speed: 0, cd: 1 + i, act: 0, ally: true, path: null, repath: 0 };
    this.allies.push(a); return a;
  }

  prep(s, i) {
    const st = { ...s, i, objs: [], state: 'wait', t: 0 };
    if (s.at !== undefined) { const a = anchor(this.L, s.at); const p = this.L.nearestFree(a.x + (s.dx || 0), a.z + (s.dz || 0), 0.5); st.pos = { x: p.x, z: p.z, y: this.L.floor(p.x, p.z) }; }
    if (s.type === 'use') {
      const count = {};
      s.items.forEach((it, k) => {
        const key = JSON.stringify(it.at), nth = count[key] = (count[key] || 0) + 1;
        let npc = it.npc && this.npcs.find(n => n.who === it.npc && !n.bound && dist(n, anchor(this.L, it.at)) < 8);
        const by = it.by && this.L.props.find(q => q.placed && q.name === it.by);
        const pos = npc ? npc : by ? this.spot(by, Math.sin(by.yaw) * 1.5, Math.cos(by.yaw) * 1.5) : it.dx !== undefined || it.dz !== undefined ? this.spot(it.at, it.dx || 0, it.dz || 0) : s.seek ? this.scatter(it.at, i * 10 + k, 2.5, 6) : (nth > 1 || s.spread) ? this.scatter(it.at, i * 10 + k, 2, s.spread || 4) : this.spot(it.at);
        if (it.npc && !npc) npc = this.addNpc(it.npc, pos, { pose: it.pose, name: it.name, hidden: s.late });
        if (npc) npc.bound = true;
        const prop = it.prop !== undefined ? it.prop : s.prop;
        const o = { id: this.nid++, kind: 'goal', step: i, k, x: pos.x, z: pos.z, y: this.L.floor(pos.x, pos.z), prop, npc, how: s.frame ? 'frame' : it.how || s.how || 'use', frame: !!s.frame, seek: !!s.seek, shadow: it.shadow, subject: it.subject, face: it.face, back: it.back, take: s.take, hold: it.hold ?? s.hold ?? 0,
          label: it.label || s.label || (s.frame ? 'Frame the shot' : npc ? `Talk to ${it.name || npc.name || CAST[npc.who].name}` : s.verb || (s.take ? 'Take' : 'Examine')), say: it.say, done: false, hidden: !!(it.hidden ?? s.hidden ?? s.seek), hp: s.hits || 1, fx: it.fx, yaw: (it.yaw ?? s.yaw) !== undefined ? (it.yaw ?? s.yaw) * RAD : (k * 2.1 + i), fixed: (it.yaw ?? s.yaw) !== undefined, s: it.s || s.s || 1, tint: it.tint || s.tint, lift: it.lift ?? s.lift ?? 0, ground: it.ground ?? s.ground };
        if (prop && !DIMS[prop]) throw new Error(`unknown prop ${prop} in ${this.scene.key}`);
        st.objs.push(o); this.objs.push(o);
      });
      st.need = s.need || st.objs.length;
    }
    if (s.type === 'escort' && s.who) { const pos = this.spot(s.from); st.npc = this.npcs.find(n => n.who === s.who && !n.escorted) || this.addNpc(s.who, pos, { pose: s.pose || 'crouch', name: s.name }); st.npc.escorted = true; }
    if (s.type === 'choose') { st.obj = { id: this.nid++, kind: 'choice', step: i, ...st.pos, prop: s.prop || null, how: 'use', label: s.label || 'Decide', done: false, yaw: 0, s: 1, lift: 0 }; if (s.npc) { st.obj.npc = this.npcs.find(n => n.who === s.npc) || this.addNpc(s.npc, this.spot(s.at, 1, 0)); st.obj.x = st.obj.npc.x; st.obj.z = st.obj.npc.z; } this.objs.push(st.obj); }
    if (s.type === 'fight') { st.waves = Array.isArray(s.foes[0]) ? s.foes : [s.foes]; st.wave = -1; }
    Piece.prep(this, st);
    return st;
  }

  // ---------------------------------------------------------------- dialogue
  say(lines, now = false, step = this.si, extra) {
    if (!lines || this.mute) return;
    const L = [].concat(lines).filter(Boolean).map(raw => Object.assign(parseLine(raw), { vid: lineId(this.scene, raw), step }, extra));
    for (const l of L) l.voice = voiceOf(this.scene, l);
    this.hush(l => l.bark);
    if (now) { const rest = this.queue.filter(l => !l.ask); for (const l of rest.slice(2)) if (!l.note) this.emit('unheard', { line: l }); this.queue = L.concat(rest.slice(0, 2)); this.line = null; } else this.queue.push(...L);
    // a player racing ahead leaves the oldest lines in the journal
    while (this.queue.length > T.backlogMax) { const i = this.queue.findIndex(l => !l.staged && !l.ask); if (i < 0) break; this.emit('unheard', { line: this.queue.splice(i, 1)[0] }); }
  }
  // ---- pacing. What is said should keep step with what is done, so while several
  // lines are still to be heard the next objective waits. Danger never waits.
  get owed() { let n = 0; for (const l of this.queue) if (!l.note && !l.bark && !l.ask) n++; return n; }
  get paced() { return !!this.o.pace && !this.o.quick && !this.mute && !this.peers.size && !this.combat && !this.foes.some(f => !f.dead && f.group < 0); }
  hurried(s) {
    if (s.hurried === undefined) {
      const lines = [s.pre, s.found, s.say, ...(s.items || []).map(i => i.say)].flat().filter(Boolean).slice(0, 2);
      s.hurried = !!(s.flee || s.sneak || s.ambush || s.carry || (s.hazard ?? this.mods.hazard) || this.mods.drift || s.mods?.drift) ||
        lines.some(l => /^(panic|urgent|shout)$/.test(parseLine(l).mood)) || [].concat(s.fx || []).some(f => /^(quake|roar|growl|lightsout|shot|glass)$/.test(f));
    }
    return s.hurried;
  }
  // how many waiting lines the next objective tolerates
  slack(s) { return s.type === 'choose' || s.type === 'fight' || (s.type === 'hold' && s.foes.length) ? 1 : T.listenAhead - 2; }
  lulls(s) {
    const nx = this.steps[this.si + 1];
    if (!nx || !this.paced) return false;
    if (s.heed) return this.owed > 0;
    if (this.hurried(s) || this.hurried(nx) || nx.type === 'lead' || nx.type === 'beat') return false;
    return this.owed >= (nx.type === 'choose' ? 2 : T.listenAhead);
  }
  pace() {
    if (this.lull) {
      const nx = this.steps[this.si + 1];
      if (this.paced && this.owed > (this.lull.heed ? 0 : this.slack(nx))) return true;
      this.wake(); return false;
    }
    const s = this.step;
    return !!s && s.type === 'use' && s.need > 1 && !this.framing && this.queue.length >= T.listenAhead && this.paced && !this.hurried(s) && this.owed >= T.listenAhead;
  }
  wake() { const s = this.lull; if (!s) return; this.lull = null; this.listening = false; if (s.heed && s.after) this.effect(s.after, s); this.next(); }
  get talking() { return !!(this.line && !this.line.bark && !this.line.note) || this.queue.some(l => !l.note && !l.bark); }
  bark(kind, who) {
    if (this.o.quick || this.line || this.queue.length || this.t < this.barkT || this.ending) return;
    const cands = (who ? [who] : [...this.allies.map(a => a.who), this.p.who]).filter(w => BARKS[w]?.[kind]);
    if (!cands.length || (kind !== 'revive' && this.R() > T.barkChance)) return;
    const raw = this.R.pick(BARKS[this.R.pick(cands)][kind]), vid = barkId(raw);
    if (!this.voiced(vid)) return;
    const l = parseLine(raw); this.barkT = this.t + T.barkGapSec;
    this.queue.push(Object.assign(l, { vid, voice: l.who, bark: true }));
  }
  // A recorded voice for this line, in seconds; 0 when it is only read.
  voiced(id) { return (this.o.voice && !this.o.quick && this.o.voice(id)) || 0; }
  skipLine() { if (this.line) { this.line.t = this.line.dur; this.line.cut = true; } }
  hush(test) { this.queue = this.queue.filter(l => !test(l)); if (this.line && test(this.line)) this.skipLine(); }
  tickLines(dt) {
    if (this.line) { if (!this.line.held) this.line.t += dt; if (this.line.t >= this.line.dur) this.line = null; }
    while (!this.line && this.queue.length) {
      const l = this.queue.shift(), secs = this.voiced(l.vid);
      if ((!secs && (l.note || l.ask)) || (l.ask && !this.choice)) continue; // already on screen as text
      if (secs) {
        const nx = this.queue[0], gap = nx && nx.voice !== l.voice ? T.voiceTurnGapSec : T.voiceGapSec;
        this.line = { ...l, t: 0, rate: 1, secs, dur: secs + gap * Math.max(0.3, this.o.read || 1) };
      } else {
        const hurry = this.queue.length > 4 ? 0.7 : 1;
        this.line = { ...l, t: 0, dur: this.o.quick ? 0.05 : Math.min(T.lineMaxSec, T.lineBaseSec + l.text.length * T.linePerCharSec) * hurry * (this.o.read || 1) };
      }
      this.emit('line', { line: this.line });
    }
  }

  // ---------------------------------------------------------------- steps
  get step() { return this.lull ? null : this.steps[this.si] || null; }
  next() {
    this.si++;
    const s = this.step;
    if (!s) { this.finishScene(); return; }
    s.state = 'on'; s.t = 0; this.stuckT = 0;
    for (const o of s.objs) if (o.npc) o.npc.hidden = false;
    this.say(s.pre);
    if (s.fx) this.effect(s.fx, s);
    if (s.ambush && !this.mute) this.spawnGroup(s.ambush, s.pos || s.objs[0] || this.p, s.i);
    if (s.type === 'go' && s.flee && !this.mute) { this.spawnChaser(s); }
    if (!this.mute) Piece.begin(this, s);
    if (s.give && !this.mute) this.give(s.give);
    this.emit('step', { step: s });
    if (s.obj?.pending) { const net = this.net; this.net = null; this.useObj(s.obj, true); this.net = net; return; }
    if (s.type === 'use' && s.objs.filter(o => o.done).length >= s.need) { const net = this.net; this.net = null; this.complete(s); this.net = net; }
  }
  complete(s) {
    if (s.state === 'done') return;
    s.state = 'done'; this.stats.steps++; this.addScore(T.score.step);
    Piece.end(this, s);
    this.say(s.say);
    if (s.type === 'fight' && !this.mute) this.bark('clear');
    if (this.mods.thread && !this.thread) this.thread = [{ x: this.p.x, y: this.p.y, z: this.p.z }];
    const lull = this.lulls(s);
    if (s.after && !(lull && s.heed)) this.effect(s.after, s);
    if (s.flee) for (const f of this.foes) if (f.chaser) this.vanish(f);
    if (s.type === 'hold') for (const f of this.foes) if (f.group === s.i && !f.dead) this.vanish(f);
    if (s.join) { const n = this.npcs.find(n => n.who === s.join); if (n) n.gone = true; const a = this.addAlly(s.join); if (n) { a.x = n.x; a.z = n.z; } }
    if (s.leave) for (const a of this.allies) if ([].concat(s.leave).includes(a.who)) { a.gone = true; if (!this.mute && s.kind !== 'haul') { const n = this.addNpc(a.who, a); n.yaw = a.yaw; n.stays = true; } }
    this.allies = this.allies.filter(a => !a.gone);
    this.check = { x: this.p.x, z: this.p.z };
    this.p.hp = Math.min(this.p.maxHp, this.p.hp + this.p.maxHp * 0.15);
    this.emit('stepDone', { step: s });
    this.net?.step(s.i);
    if (lull) { this.lull = s; this.listening = true; this.emit('lull', { step: s }); } else this.next();
  }
  finishScene() {
    if (this.ending) return;
    this.ending = true; this.queue = this.queue.filter(l => !l.note); this.say(this.scene.outro);
    for (const f of this.foes) if (!f.dead) this.vanish(f);
    this.shots.length = 0; this.zones.length = 0; this.waves.length = 0;
    this.emit('ending');
  }
  addScore(n) { this.stats.score += Math.round(n); }
  give(g) {
    const p = this.p;
    if (g === 'heal') p.hp = p.maxHp; else if (g === 'flare') p.flares = Math.min(p.maxFlares, p.flares + 2); else if (g === 'charge') p.charge = T.chargeMax; else if (g === 'boon') p.boon = T.beaconBoonSec;
    this.emit('give', { what: g });
  }
  effect(fx, s) {
    for (const f of [].concat(fx)) {
      if (f === 'lightsout') this.dark = true; else if (f === 'lightson') this.dark = false;
      if (this.mute && /^(heal|flare|boon|charge|hurt)/.test(f)) continue;
      if (f === 'heal' || f === 'flare' || f === 'boon' || f === 'charge') this.give(f);
      else if (f.startsWith('hurt')) this.hurt(this.p.maxHp * 0.15, null, true);
      else if (f.startsWith('warp:')) { const a = anchor(this.L, isNaN(f.slice(5)) ? f.slice(5) : +f.slice(5)); this.place(a.x, a.z); }
      else if (f.startsWith('become:')) this.p.who = f.slice(7);
      else if (f.startsWith('hide:')) { for (const n of this.npcs) if (n.who === f.slice(5)) n.gone = true; }
      else if (f.startsWith('show:')) { for (const n of this.npcs) if (n.who === f.slice(5)) { n.hidden = false; n.gone = false; } }
      else if (f.startsWith('pose:')) { const [, w, pose] = f.split(':'); for (const n of this.npcs) if (n.who === w) { n.st = pose; n.stT = 0; } }
      else if (f.startsWith('move:')) { const [, w, at] = f.split(':'); const a = this.spot(isNaN(at) ? at : +at, 1, 1); for (const n of this.npcs) if (n.who === w) { n.x = a.x; n.z = a.z; n.y = this.L.floor(a.x, a.z); } }
      if (!this.mute) this.emit('fx', { fx: f, step: s });
    }
  }
  place(x, z) {
    const q = this.L.nearestFree(x, z, 0.4), p = this.p; p.x = q.x; p.z = q.z; p.y = this.L.floor(q.x, q.z); p.vx = p.vz = 0;
    this.allies.forEach((a, i) => { const r = this.L.nearestFree(q.x + (i % 2 ? 1.6 : -1.6), q.z + 0.5, 0.3); a.x = r.x; a.z = r.z; a.y = this.L.floor(r.x, r.z); a.path = null; });
    this.emit('warp');
  }

  // Where the guide points.
  target() {
    const s = this.step, p = this.p; if (!s) return null;
    const own = Piece.target(this, s); if (own !== undefined) return own;
    if (s.type === 'use') { let best = null, bd = 1e9; for (const o of this.active(s)) { const d = dist(o, p); if (d < bd) { bd = d; best = o; } } return best; }
    if (s.type === 'fight' && s.wave >= 0) { let best = null, bd = 1e9; for (const f of this.foes) if (!f.dead && f.group === s.i) { const d = dist(f, p); if (d < bd) { bd = d; best = f; } } return best || s.pos; }
    if (s.type === 'escort') return s.following ? s.pos : s.npc;
    if (s.type === 'choose') return s.obj;
    return s.pos;
  }
  active(s) { const left = s.objs.filter(o => !o.done); return s.seq ? left.slice(0, 1) : left; }
  progressText() {
    const s = this.step; if (!s) return '';
    if (s.type === 'use' && s.need > 1) return `${Math.min(s.need, s.objs.filter(o => o.done).length)}/${s.need}`;
    if (s.type === 'fight' && s.wave >= 0 && !s.bossName) { const left = this.foes.filter(f => !f.dead && f.group === s.i).length + s.waves.slice(s.wave + 1).reduce((n, w) => n + w.length, 0); return `${left} left`; }
    if (s.type === 'hold' && s.started) return `${Math.ceil(s.secs - s.held)}s`;
    return Piece.progress(this, s);
  }

  // Fights hold off a little so that what is being said can be heard.
  ready(s, dt) {
    if (this.o.quick || !this.talking || this.peers.size) return true;
    s.held0 = (s.held0 || 0) + dt; return s.held0 > T.fightWaitSec;
  }
  tickStep(dt, I) {
    const s = this.step, p = this.p; if (!s || p.st === 'down') return;
    s.t += dt; if (!this.staged && !this.listening) this.stuckT += dt;
    Piece.tick(this, s, dt, I);
    if (s !== this.step || s.carry || this.listening) return;
    if (this.stuckT > T.hintAfterSec) { this.stuckT = 0; this.emit('hint'); this.revealT = T.revealSec; }
    const near = (q, r) => dist(p, q) < r;
    switch (s.type) {
      case 'go': if (near(s.pos, s.r || T.goRadiusM)) this.complete(s); break;
      case 'fight':
        if (s.wave < 0) { if ((near(s.pos, s.r || 9) && this.L.sight(p.x, p.z, s.pos.x, s.pos.z) || s.now) && this.ready(s, dt)) this.wave(s); }
        else if (!this.foes.some(f => !f.dead && f.group === s.i)) { if (s.wave < s.waves.length - 1) { s.gap = (s.gap || 0) + dt; if (s.gap > 1.2) { s.gap = 0; this.wave(s); } } else this.complete(s); }
        break;
      case 'hold':
        if (!s.started) { if (near(s.pos, s.r || 6) && (!s.foes.length || this.ready(s, dt))) { s.started = true; s.held = 0; s.spawnT = 0.5; s.n = 0; this.emit('holdStart'); } break; }
        s.away = !near(s.pos, (s.r || 6) + 4);
        if (!s.away) s.held += dt * (this.o.quick ? 4 : 1);
        s.spawnT -= dt;
        if (s.spawnT <= 0 && s.foes.length) {
          s.spawnT = s.every || 4;
          const alive = this.foes.filter(f => !f.dead && f.group === s.i).length;
          for (let k = 0; k < (s.batch || 2) && alive + k < 6; k++) this.spawnNear(s.foes[s.n++ % s.foes.length], s.pos, { id: 300 + s.i * 20 + (s.n % 20), group: s.i });
        }
        if (s.held >= s.secs) this.complete(s);
        break;
      case 'escort': {
        const n = s.npc;
        if (!s.following) { if (near(n, 3)) { s.following = true; n.st = 'move'; n.stT = 0; this.say(s.found); this.emit('follow', { npc: n }); if (s.foes) this.spawnGroup(s.foes, n, s.i); } break; }
        this.follow(n, p, dt, 1.8, 0);
        if (near(s.pos, (s.r || 3.5)) && dist(n, s.pos) < 9) { n.speed = 0; n.st = s.endPose || 'move'; this.complete(s); }
        break;
      }
    }
  }
  wave(s) {
    s.wave++;
    const list = s.waves[s.wave];
    const at = s.now || dist(s.pos, this.p) > 12 ? this.p : s.pos;
    list.forEach((k, i) => this.spawnNear(k, at, { id: 300 + s.i * 20 + ((s.wave * 7 + i) % 20), group: s.i, name: k === 'boss' ? s.bossName : undefined, hpMul: s.hpMul, look: k === 'boss' ? s.look : undefined, kind: s.kind }, s.now ? 7 : 4));
    if (s.waveSay?.[s.wave]) this.say(s.waveSay[s.wave]);
    else if (s.wave === 0) this.bark('fight');
    this.emit('wave', { n: s.wave, boss: !!s.bossName });
  }
  spawnGroup(spec, at, g) {
    const list = typeof spec === 'string' ? spec.split(/\s+/).flatMap(t => { const [k, n] = t.split('*'); return Array(+n || 1).fill(k); }) : spec;
    list.forEach((k, i) => this.spawnNear(k, at, { id: 600 + g * 10 + i, group: -10 - g }, 6));
  }
  spawnChaser(s) {
    // appear behind the player, away from the goal
    const p = this.p; let best = null, bd = -1;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * 6.283, x = p.x + Math.cos(a) * 11, z = p.z + Math.sin(a) * 11;
      if (!this.L.clear(x, z, 0.5) || !this.L.reach(x, z)) continue;
      const d = Math.hypot(x - s.pos.x, z - s.pos.z) + (this.L.sight(p.x, p.z, x, z) ? 5 : 0); if (d > bd) { bd = d; best = { x, z }; }
    }
    if (!best) { const prev = this.L.path[0]; best = dist(prev, p) > 6 ? prev : this.L.nearestFree(p.x + 5, p.z + 5); }
    const f = this.spawn(s.chaser || 'beast', best.x, best.z, { id: 900 + s.i, chaser: true });
    f.delay = 1.5; if (!this.mute) this.emit('fx', { fx: 'growl' });
  }

  // ---------------------------------------------------------------- interaction
  usable(o) {
    if (o.done) return false;
    if (o.kind === 'page') return true;
    const s = this.step; if (!s || o.step !== s.i) return false;
    if (o.kind === 'goal' && s.seq && this.active(s)[0] !== o) return false;
    return true;
  }
  findFocus() {
    const p = this.p; let best = null, bd = 1e9;
    for (const pr of this.peers.values()) if (pr.down && dist(pr, p) < T.reviveRadiusM) return { kind: 'revive', peer: pr, label: `Help ${pr.name} up`, x: pr.x, z: pr.z, y: pr.y, hold: T.reviveSec };
    for (const o of this.objs) {
      if (!this.usable(o) || (o.how && o.how !== 'use') || (this.listening && o.kind !== 'page')) continue;
      const d = dist(o, p) - (o.kind === 'page' ? -0.4 : 0) - (o.s > 1.5 ? o.s : 0);
      if (d < T.useRadiusM && d < bd) { bd = d; best = o; }
    }
    return best || (this.combat ? null : Piece.frameTarget(this));
  }
  useObj(o, remote = false) {
    if (o.done) return;
    if (o.kind === 'page') { o.done = true; this.stats.pages++; this.addScore(T.score.page); this.emit('page', { o }); const raw = this.scene.notes[o.idx], vid = noteId(this.scene, raw); if (this.voiced(vid)) this.queue.push({ ...parseNote(this.scene, raw), vid, note: o }); return; }
    if (o.kind === 'tape' || o.kind === 'work' || o.kind === 'load' || (o.frame && !remote && !o.shot)) { if (!remote) Piece.use(this, o); return; }
    if (o.kind === 'choice') { if (remote) { o.done = true; this.choice = null; const s = this.steps[o.step]; if (s === this.step) this.complete(s); return; } this.choice = this.steps[o.step]; this.emit('choice', { step: this.choice });
      const vid = askId(this.scene, this.choice.q); if (this.voiced(vid)) { if (this.line?.note) { this.queue.unshift({ ...this.line, started: false, held: false, cut: false }); this.line = null; } const q = parseLine(this.choice.q); this.queue.unshift({ ...q, vid, ask: true, voice: voiceOf(this.scene, q) }); }
      return; }
    o.done = true; o.doneT = this.t;
    const s = this.steps[o.step];
    this.say(o.say, false, o.step); if (o.fx) this.effect(o.fx, s);
    if (o.npc) { o.npc.talkT = 3; }
    this.stuckT = 0;
    this.emit('used', { o, remote });
    if (!remote) this.net?.obj(o.id);
    if (s === this.step && s.objs.filter(q => q.done).length >= s.need) this.complete(s);
  }
  pick(i) {
    const s = this.choice; if (!s || !s.opts[i]) return;
    this.choice = null; s.obj.done = true; s.picked = i;
    this.hush(l => l.ask); const op = s.opts[i]; this.say(op.say, true, s.i); if (op.fx) this.effect(op.fx, s);
    this.net?.obj(s.obj.id); this.emit('picked', { i });
    this.complete(s);
  }
  // goals satisfied by an action other than 'use'
  trigger(how, test) {
    const s = this.step; if (!s || s.type !== 'use' || this.listening) return 0;
    let n = 0;
    for (const o of this.active(s)) if (o.how === how && test(o)) { n++; if (how === 'strike' && --o.hp > 0) { this.emit('knock', { o }); this.stop = 0.06; continue; } this.useObj(o); }
    return n;
  }

  // ---------------------------------------------------------------- player
  setSt(e, st) { e.st = st; e.stT = 0; }
  // crawl through the passage, and stand again where it opens out
  get crawling() { if (!this.mods.crawl) return false; const r = this.L.roomAt(this.p.x, this.p.z); return !r || r.h < 8; }
  get speedMul() { return (1 + 0.08 * this.perk('stride')) * (this.mods.speed || 1); }
  get dmgMul() { return (1 + 0.2 * this.perk('edge')) * (this.p.boon > 0 ? T.boonMul : 1); }

  tickPlayer(dt, I) {
    const p = this.p, M = this.mods;
    p.stT += dt; p.sinceDodge += dt; p.riposte -= dt; p.inv -= dt; p.dodgeCd -= dt; p.callCd -= dt; p.comboT += dt; p.sinceHurt += dt; p.boon = Math.max(0, p.boon - dt); p.bufT -= dt;
    if (p.bufT <= 0) p.buf = null;
    for (const a of ['dodge', 'flash', 'call', 'flare', 'strike', 'use']) if (I[a]) { p.buf = a; p.bufT = ms(T.bufferMs); break; }

    if (p.st === 'down') {
      p.downT -= dt; p.vx = p.vz = 0; p.speed = 0;
      const helper = this.allies.find(a => !CAST[a.who].kid);
      if (p.downT <= 0) { const up = !!helper && !this.soloRevived && (this.soloRevived = true); this.respawn(up); if (up) { this.barkT = 0; this.bark('revive', helper.who); } }
      return;
    }
    if (p.st === 'getup') { if (p.stT > 0.6) this.setSt(p, 'move'); return; }

    p.charge = Math.min(T.chargeMax, p.charge + T.chargeRegenPerSec * (1 + 0.4 * this.perk('cell')) * (M.calm ? 3 : 1) * dt);
    if (p.sinceHurt > T.regenDelaySec && p.hp < p.maxHp * T.regenCapFrac) p.hp = Math.min(p.maxHp * T.regenCapFrac, p.hp + T.regenPerSec * dt);

    // current action
    let free = p.st === 'move', canCancel = free, canDodge = free, lock = 0;
    if (p.st === 'strike') {
      const c = MOVES[p.act], lead = ms(c.leadMs), end = lead + ms(c.activeMs);
      if (!p.hitDone && p.stT >= lead) { p.hitDone = true; this.doStrike(c); }
      if (p.stT < end) { const v = c.lungeM / end * (p.lungeK ?? 1); this.L.move(p, Math.sin(p.yaw) * v * dt, Math.cos(p.yaw) * v * dt, T.bodyRadiusM); }
      canCancel = p.stT >= lead + ms(c.cancelMs); canDodge = p.stT >= lead;
      if (p.stT >= end + ms(c.recoverMs)) { this.setSt(p, 'move'); free = canCancel = canDodge = true; }
      else if (canCancel && (I.mx || I.mz) && !p.buf && p.stT > end + 0.08) { this.setSt(p, 'move'); free = true; }
    } else if (p.st === 'dodge') {
      const k = p.stT / ms(T.dodgeMs), v = T.dodgeMps * (1.25 - 0.6 * k);
      this.L.move(p, p.dx * v * dt, p.dz * v * dt, T.bodyRadiusM);
      p.sinceDodge = 0;
      if (k >= 1) { this.setSt(p, 'move'); p.vx = p.dx * T.runMps; p.vz = p.dz * T.runMps; free = canCancel = true; }
      else if (k > 0.6) canCancel = true;
    } else if (p.st === 'flash' || p.st === 'call' || p.st === 'throw') {
      const lead = p.st === 'throw' ? 0.12 : ms(T.flashLeadMs), rec = ms(p.st === 'call' ? T.callRecoverMs : T.flashRecoverMs);
      if (!p.hitDone && p.stT >= lead) { p.hitDone = true; p.st === 'flash' ? this.doFlash() : p.st === 'call' ? this.doCall() : this.doFlare(); }
      canDodge = p.hitDone; lock = 0.4;
      if (p.stT >= lead + rec) { this.setSt(p, 'move'); free = canCancel = true; }
    } else if (p.st === 'hurt') { if (p.stT >= ms(T.hurtMs)) { this.setSt(p, 'move'); free = canCancel = canDodge = true; } else canDodge = p.stT > 0.1; }
    else if (p.st === 'aim') { Piece.tickFrame(this, dt, I); if (p.st === 'aim') { p.buf = null; p.speed = 0; return; } free = canCancel = canDodge = true; }
    else if (p.st === 'use' && p.using?.kind === 'work') {
      p.useT += dt;
      const push = Math.hypot(I.mx, I.mz) > 0.3; if (!push) p.letGo = true;
      if (push && p.letGo) { this.setSt(p, 'move'); p.using = null; p.work = null; free = canCancel = canDodge = true; }
      else { if (p.buf && p.buf !== 'call' && p.buf !== 'flare') { p.buf = null; Piece.use(this, p.using); } p.buf = null; p.vx = p.vz = p.speed = 0; return; }
    }
    else if (p.st === 'use') {
      const o = p.using; p.useT += dt;
      const gone = !o || (o.kind === 'revive' ? !o.peer.down : o.done) || dist(o, p) > T.useRadiusM + 1;
      if (gone || ((I.mx || I.mz) && p.useT > 0.15)) { this.setSt(p, 'move'); p.using = null; free = canCancel = canDodge = true; }
      else if (p.useT >= o.hold) { if (o.kind === 'revive') { this.net?.revive(o.peer.seat); o.peer.down = false; this.emit('revived', { peer: o.peer }); this.addScore(200); } else this.useObj(o); this.setSt(p, 'move'); p.using = null; free = true; }
      canDodge = true;
    }

    // start a buffered action
    const mag = Math.min(1, Math.hypot(I.mx, I.mz));
    let a = p.buf; if (!a && I.strikeHeld && free && !M.calm && !p.carry) a = 'strike';
    if (a && this.staged) { p.buf = null; if (a === 'use' || a === 'strike') this.skipLine(); a = null; }
    if (a && !this.choice) {
      const armed = !M.noFight && !p.carry;
      if (p.carry && a !== 'use' && a !== 'call' && this.t > (this.fullT || 0)) { this.fullT = this.t + 3; this.emit('deny', { why: 'Your hands are full' }); }
      if ((a === 'flash' || a === 'strike') && free && !this.combat && Piece.frameTarget(this)) { p.buf = null; Piece.use(this, Piece.frameTarget(this)); return; }
      if (a === 'dodge' && canDodge && p.dodgeCd <= 0 && !M.float && !p.carry) {
        p.buf = null; const d = mag > 0.1 ? Math.atan2(I.mx, I.mz) : p.yaw;
        p.dx = Math.sin(d); p.dz = Math.cos(d); p.yaw = d; p.inv = Math.max(p.inv, ms(T.dodgeIFramesMs)); p.dodgeCd = ms(T.dodgeMs + T.dodgeCooldownMs) * (1 - 0.15 * this.perk('stride')); p.perfect = false;
        this.setSt(p, 'dodge'); this.emit('dodge');
      } else if (canCancel && a !== 'dodge') {
        if (a === 'strike') {
          p.buf = null;
          if (armed || this.nearGoal('strike', 4)) {
            const special = !armed ? 0 : p.riposte > 0 ? 4 : p.sinceDodge < ms(T.dashStrikeWindowMs) && this.combat ? 3 : 0;
            p.act = special || (p.comboT < ms(T.comboResetMs) + 0.3 ? (p.combo + 1) % 3 : 0); p.combo = special ? 1 : p.act; p.comboT = 0; p.hitDone = false;
            if (special === 4) { p.riposte = 0; p.inv = Math.max(p.inv, 0.4); }
            p.sinceDodge = 9;
            const want = mag > 0.1 ? Math.atan2(I.mx, I.mz) : (I.aim ?? p.yaw);
            const tgt = (special ? this.seek(want, 6, special === 4 ? 180 : 100) : this.seek(want, T.magnetM, T.magnetDeg)) || this.seek(want, 2.6, 180);
            p.lungeK = 1;
            if (tgt) { p.yaw = angTo(p, tgt); p.lungeK = clamp((dist(p, tgt) - (tgt.r || 0) - 0.8) / MOVES[p.act].lungeM, 0, special ? 2.2 : 1.8); } else p.yaw = want;
            this.setSt(p, 'strike'); p.vx = p.vz = 0; this.emit('swing', { n: p.act });
          }
        } else if (a === 'flash') {
          p.buf = null;
          const cost = p.carry ? 1e9 : M.calm || this.nearGoal('flash', 14) ? 0 : T.flashCost;
          if (p.charge >= cost) { p.charge -= cost; p.hitDone = false; const want = I.aim ?? (mag > 0.1 ? Math.atan2(I.mx, I.mz) : p.yaw); const tgt = this.seek(want, T.flashReachM, 50, 'flash'); p.yaw = tgt ? angTo(p, tgt) : want; this.setSt(p, 'flash'); }
          else if (!p.carry) this.emit('deny', { why: 'The flash is still charging' });
        } else if (a === 'call') {
          p.buf = null;
          if (p.callCd <= 0 || this.nearGoal('call', 8)) { p.hitDone = false; p.callCd = T.callCooldownSec * (1 - 0.2 * this.perk('voice')); this.setSt(p, 'call'); } else this.emit('deny', { why: 'Catch your breath' });
        } else if (a === 'flare') {
          p.buf = null;
          if (p.carry) { /* hands full */ } else if (p.flares > 0) { p.flares--; p.hitDone = false; p.yaw = I.aim ?? (mag > 0.1 ? Math.atan2(I.mx, I.mz) : p.yaw); this.setSt(p, 'throw'); } else this.emit('deny', { why: 'No flares left' });
        } else if (a === 'use') {
          p.buf = null; const o = this.focus;
          if (o) { p.yaw = angTo(p, o); if (o.hold) { p.using = o; p.useT = 0; this.setSt(p, 'use'); this.emit('useStart', { o }); } else this.useObj(o); }
          else if (this.line) this.skipLine();
        }
      }
    }

    // locomotion
    const moving = p.st === 'move' || lock;
    const S = this.step;
    let top = (M.ride ? T.rideMps : M.crawl ? (this.crawling ? T.crawlMps : T.crawlMps * 1.5) : M.float ? T.floatMps : p.carry ? T.carryMps : I.sprint ? T.sprintMps : S?.watch ? T.sneakMps : S?.type === 'lead' && !S.fast && !this.o.quick ? T.leadMps * 1.5 : T.runMps) * this.speedMul * (lock || 1);
    if (this.choice || this.staged) top = 0;
    const tvx = moving ? I.mx * top : 0, tvz = moving ? I.mz * top : 0;
    if (p.st !== 'dodge') {
      const acc = top / (mag > 0.1 ? T.accelSec : T.stopSec) * ((tvx * p.vx + tvz * p.vz) < 0 ? T.turnAccelMul : 1) * (M.float || M.ride ? 0.25 : 1) * (M.ice ? 0.3 : 1);
      const ddx = tvx - p.vx, ddz = tvz - p.vz, dl = Math.hypot(ddx, ddz), st = Math.max(acc, 20 * (M.float || M.ice || M.ride ? 0.3 : 1)) * dt;
      if (dl <= st) { p.vx = tvx; p.vz = tvz; } else { p.vx += ddx / dl * st; p.vz += ddz / dl * st; }
      const ox = p.x, oz = p.z;
      this.L.move(p, (p.vx + p.kx) * dt, (p.vz + p.kz) * dt, T.bodyRadiusM);
      if (M.drift && p.st === 'move') this.L.move(p, M.drift[0] * dt, M.drift[1] * dt, T.bodyRadiusM);
      // the floor runs away beneath you
      if (S?.mods?.drift && S.started && p.st === 'move') { const v = S.mods.drift * (0.7 + 0.3 * Math.sin(this.t * 1.3)) * dt; if (dist(p, S.pos) < (S.r || 6) + 3) this.L.move(p, 0, v, T.bodyRadiusM); }
      p.speed = damp(p.speed, Math.hypot(p.x - ox, p.z - oz) / dt, 20, dt);
      if (this.staged) { const who = Piece.speakerOf(this, this.line); if (who && who !== p) p.yaw = turn(p.yaw, angTo(p, who), 5, dt); }
      else if (p.st === 'move' && mag > 0.1) p.yaw = turn(p.yaw, Math.atan2(I.mx, I.mz), M.ride ? 6 : T.turnRate, dt);
    } else p.speed = T.dodgeMps;
    p.kx = damp(p.kx, 0, T.pushDecay, dt); p.kz = damp(p.kz, 0, T.pushDecay, dt);
    this.L.settle(p, 18, dt);
  }
  nearGoal(how, r) { const s = this.step; return !!s && s.type === 'use' && this.active(s).some(o => o.how === how && dist(o, this.p) < r); }
  seek(yaw, r, deg, how = 'strike') {
    const p = this.p; let best = null, bs = 1e9;
    const consider = (e, rad = 0) => { const d = dist(e, p) - rad; if (d > r) return; const da = Math.abs(wrap(angTo(p, e) - yaw)); if (da > deg * RAD && d > 1) return; const sc = d + da * 3; if (sc < bs && this.L.sight(p.x, p.z, e.x, e.z)) { bs = sc; best = e; } };
    const s = this.step; if (s?.type === 'use') for (const o of this.active(s)) if (o.how === how) consider(o);
    if (best && how === 'flash') return best;
    for (const f of this.foes) if (!f.dead && f.st !== 'spawn') consider(f, f.r);
    return best;
  }

  doStrike(c) {
    const p = this.p; let hit = 0;
    for (const f of this.foes) {
      if (f.dead || f.st === 'spawn') continue;
      const d = dist(f, p) - f.r;
      if (d < c.reachM && (inArc(p, p.yaw, f, c.arcDeg) || d < 0.8)) {
        hit++; const fin = f.st === 'stun' && !f.D.boss, rip = p.act === 4, k = this.perk('riposte');
        this.damage(f, c.dmg * this.dmgMul * (fin ? T.finisherMul : 1) * (rip ? 1 + 0.4 * k : 1), { push: c.pushMps, from: p, heavy: p.act >= 2, melee: true, riposte: rip, light: rip });
        if (rip && hit === 1) p.hp = Math.min(p.maxHp, p.hp + T.riposteHeal * (1 + k));
        if (rip && !f.dead && !f.D.boss && !f.D.immortal) this.stun(f, 1);
      }
    }
    hit += this.trigger('strike', o => dist(o, p) < c.reachM + 0.8 + (o.s > 1 ? o.s : 0));
    if (hit) { this.stop = Math.max(this.stop, ms(c.stopMs)); p.charge = Math.min(T.chargeMax, p.charge + T.chargePerHit); }
    if (p.act === 2 && this.perk('ember')) this.shots.push({ x: p.x, z: p.z, y: p.y + 1.1, vx: Math.sin(p.yaw) * 16, vz: Math.cos(p.yaw) * 16, life: 0.6, dmg: 14 * this.perk('ember') * this.dmgMul, mine: true, r: 0.8, pierce: new Set() });
    this.emit('strike', { n: p.act, hit, x: p.x, y: p.y, z: p.z, yaw: p.yaw });
  }
  doFlash() {
    const p = this.p, reach = T.flashReachM * (1 + 0.3 * this.perk('strobe')); let n = 0; const lit = [];
    for (const f of this.foes) {
      if (f.dead || dist(f, p) - f.r > reach || !(inArc(p, p.yaw, f, T.flashArcDeg) || dist(f, p) < 2) || !this.L.sight(p.x, p.z, f.x, f.z)) continue;
      this.expose(f, T.flashStunSec); this.damage(f, T.flashDmg * this.dmgMul, { from: p, push: 3, light: true }); n++; lit.push(f);
    }
    for (let k = 0; k < this.perk('strobe') && lit.length; k++) { const src = lit[lit.length - 1]; const f = this.foes.find(f => !f.dead && !lit.includes(f) && dist(f, src) < 7); if (f) { this.expose(f, T.flashStunSec); this.damage(f, T.flashDmg, { from: src, light: true }); lit.push(f); this.emit('arc', { a: src, b: f }); } }
    n += this.trigger('flash', o => dist(o, p) < Math.max(reach, 12) && (inArc(p, p.yaw, o, 100) || dist(o, p) < 3));
    for (const o of this.objs) if (o.hidden && dist(o, p) < reach) o.seen = this.t + T.revealSec;
    this.emit('flash', { x: p.x, y: p.y, z: p.z, yaw: p.yaw, n, reach });
    this.net?.ev(1, p.x, p.z);
  }
  expose(f, stun) {
    const D = f.D; f.exposed = T.exposedSec; f.seen = true;
    const k = D.boss ? 0.6 : D.immortal ? 1.3 : 1;
    if (f.stunCd > 0) return;
    f.stunCd = D.boss ? 10 : D.immortal ? 5 : 4;
    this.stun(f, stun * k);
  }
  stun(f, t) { if (f.dead || f.watch) return; f.chain = 0; this.release(f); this.setSt(f, 'stun'); f.stunFor = t; f.tele = null; }
  doCall() {
    const p = this.p, v = this.perk('voice');
    this.echo = { x: p.x, y: p.y + 1, z: p.z, t: 0 }; this.revealT = T.revealSec;
    for (const o of this.objs) if (o.hidden && dist(o, p) < T.callRadiusM) o.seen = this.t + T.revealSec;
    for (const f of this.foes) {
      if (f.dead) continue; const d = dist(f, p);
      if (d < T.callRadiusM) { f.seen = true; if (f.D.veiled) f.exposed = Math.max(f.exposed, 5); }
      if (d < T.callStunRadiusM + v * 2) { if (!f.D.boss && !f.D.immortal && f.stunCd <= 0) { this.stun(f, T.callStunSec); f.stunCd = 4; } if (v) this.damage(f, 12 * v * this.dmgMul, { from: p, push: 6, light: true }); }
    }
    this.trigger('call', o => dist(o, p) < 7);
    // how far is the nearest wall? that sets the echo the player hears
    let far = 0; for (let i = 0; i < 8; i++) far = Math.max(far, this.L.ray(p.x, p.z, Math.cos(i * 0.785), Math.sin(i * 0.785), 40));
    this.emit('call', { x: p.x, y: p.y, z: p.z, far });
    this.net?.ev(2, p.x, p.z);
  }
  doFlare() {
    const p = this.p, dx = Math.sin(p.yaw), dz = Math.cos(p.yaw); let d = Math.max(0.5, this.L.ray(p.x, p.z, dx, dz, T.flareThrowM) - 0.6);
    while (d > 0.5 && this.L.at(p.x + dx * d, p.z + dz * d) < 0) d -= 0.5;
    this.addFlare(p.x + dx * d, p.z + dz * d, p.x, p.z, false);
    this.net?.ev(3, p.x + dx * d, p.z + dz * d);
  }
  addFlare(x, z, fx, fz, remote) {
    const m = this.perk('magnesium');
    this.flares.push({ x, z, y: this.L.floor(x, z), fx, fz, fy: this.L.floor(fx, fz) + 1.5, t: 0, life: T.flareLifeSec, r: T.flareRadiusM * (1 + 0.2 * m), dps: T.flareDps * (1 + 0.5 * m), remote });
    if (this.flares.length > 8) this.flares.shift();
    this.emit('flare', { x, z });
  }

  hurt(dmg, from, force = false) {
    const p = this.p;
    if (p.st === 'down' || this.ending) return false;
    if (!force) {
      if (p.st === 'dodge' && !p.perfect && p.stT <= ms(T.perfectWindowMs) + 0.1) {
        p.perfect = true; p.riposte = ms(T.riposteWindowMs); this.stats.perfect++; this.addScore(T.score.perfect); p.charge = Math.min(T.chargeMax, p.charge + T.perfectCharge); this.slow = ms(T.perfectSlowMs); p.dodgeCd = 0;
        if (this.perk('thread')) for (const f of this.foes) if (!f.dead && dist(f, p) < 6) this.expose(f, 1.5);
        this.emit('perfect');
      }
      if (p.inv > 0) return false;
    }
    let d = dmg * (this.o.dmgMul ?? 1) * this.diff * (this.o.adapt ? 1 - Math.min(T.adaptMax, this.stats.deaths * T.adaptPerDeath) : 1);
    if (p.hp < p.maxHp * T.lastStandFrac) d *= T.lastStandMul;
    if (this.o.god || force) d = Math.min(d, Math.max(0, p.hp - 1));
    p.hp = Math.max(0, p.hp - d); p.inv = ms(T.mercyMs); p.sinceHurt = 0;
    if (from) { const a = angTo(from, p); p.kx = Math.sin(a) * 7; p.kz = Math.cos(a) * 7; }
    this.emit('hurt', { dmg: d, from });
    if (p.hp > 0 && p.hp < p.maxHp * 0.3) this.bark('low', p.who);
    if (p.hp <= 0) {
      if (p.ward) { p.ward = 0; p.hp = p.maxHp * 0.3; p.inv = 2; this.emit('ward'); for (const f of this.foes) if (!f.dead && dist(f, p) < 6) this.expose(f, 2); return true; }
      this.stats.deaths++; this.setSt(p, 'down'); p.buf = null; p.using = null; p.work = null; this.framing = null; this.choice = null;
      p.downT = this.peers.size ? T.downSec : T.soloDownSec;
      for (const f of this.foes) this.release(f);
      this.emit('down', { by: from?.name || from?.D?.name || '' });
    } else if (!force && p.st !== 'dodge') { this.setSt(p, 'hurt'); p.using = null; p.work = null; this.framing = null; }
    return true;
  }
  respawn(here) {
    const p = this.p; p.hp = here ? p.maxHp * 0.6 : p.maxHp; p.inv = 2; p.charge = T.chargeMax; p.kx = p.kz = 0;
    if (!here) {
      this.place(this.check.x, this.check.z); this.soloRevived = false;
      const s = this.step;
      // reset the encounter in progress
      if (s && (s.type === 'fight' || s.type === 'hold')) { this.foes = this.foes.filter(f => f.group !== s.i && !f.minion); this.drops = this.drops.filter(d => !d.relief); if (s.type === 'fight') s.wave = -1; else { s.started = false; } if (s.now && dist(p, s.pos) < 3) { /* retriggers */ } }
      if (s?.flee) { this.foes = this.foes.filter(f => !f.chaser); this.spawnChaser(s); }
      for (const f of this.foes) if (!f.dead && f.idle0) { f.x = f.hx; f.z = f.hz; f.hp = f.maxHp; f.aware = false; this.setSt(f, 'idle'); f.tele = null; }
      this.shots.length = 0; this.zones.length = 0; this.waves.length = 0;
    }
    this.setSt(p, 'getup'); this.emit('respawn', { here });
  }

  // ---------------------------------------------------------------- foes
  spawn(k, x, z, o = {}) {
    const D = k === 'boss' ? Fight.bossDef(o.kind) : FOES[k]; if (!D) throw new Error('unknown foe ' + k);
    const scale = (this.o.foeHp || 1) * (o.hpMul || 1) * (1 + 0.5 * this.peers.size) * Fight.giftScale(this.perks, D.boss);
    const f = { id: o.id ?? 0, k, D, x, z, y: this.L.floor(x, z), hx: x, hz: z, yaw: angTo({ x, z }, this.p), hp: D.hp * (D.immortal ? 1 : scale), r: D.r, st: 'spawn', stT: 0, cd: 0.2 + this.R() * 0.8, poise: 0, exposed: 0, kx: 0, kz: 0, speed: 0,
      group: o.group ?? -1, aware: !o.idle, idle0: !!o.idle, chaser: !!o.chaser, name: o.name || D.name, look: o.look, seen: !D.veiled, seenT: 0, path: null, repath: 0, n: 0, phase: 0, stunCd: 0, strafe: this.R() < 0.5 ? 1 : -1, uid: (this.uid = (this.uid || 0) + 1) };
    f.maxHp = f.hp; f.chain = 0; f.turned = 0; f.relief = 0; f.blinkT = 2 + this.R() * 2; if (o.idle) f.st = 'idle';
    const prior = this.ledger?.[f.id];
    if (prior && !D.immortal && !o.chaser && !o.minion) { f.hp -= prior; if (f.hp <= 0) { f.hp = 0; f.dead = true; f.gone = true; } }
    this.foes.push(f);
    if (!o.idle && !f.dead) this.emit('spawn', { f });
    return f;
  }
  spawnNear(k, at, o, rmin = 4) {
    let pos = null;
    for (let i = 0; i < 20 && !pos; i++) {
      const a = this.R() * 6.283, d = rmin + this.R() * 5, x = at.x + Math.cos(a) * d, z = at.z + Math.sin(a) * d;
      if (this.L.clear(x, z, 0.6) && this.L.reach(x, z) && Math.hypot(x - this.p.x, z - this.p.z) > 3.5 && this.L.sight(at.x, at.z, x, z)) pos = { x, z };
    }
    if (!pos) for (let i = 0; i < 20 && !pos; i++) { const a = this.R() * 6.283, x = this.p.x + Math.cos(a) * 6, z = this.p.z + Math.sin(a) * 6; if (this.L.clear(x, z, 0.5) && this.L.reach(x, z) && this.L.sight(this.p.x, this.p.z, x, z)) pos = { x, z }; }
    pos ||= this.L.nearestFree(at.x, at.z, 0.4);
    return this.spawn(k, pos.x, pos.z, o);
  }
  vanish(f) { if (f.dead) return; this.release(f); f.dead = true; f.vanished = true; this.setSt(f, 'dead'); f.tele = null; }
  release(f) { f.token = false; }
  damage(f, dmg, o = {}) {
    if (f.dead) return;
    const D = f.D;
    if (!o.remote) {
      if (f.watch) return;
      if (f.exposed > 0) dmg *= T.exposedMul; else if (D.armor && !o.light) dmg *= D.armor; else if (D.veiled && !o.light) dmg *= 0.5;
      if (D.immortal) { dmg = 0; if (o.melee) this.emit('immune', { f }); }
    }
    f.aware = true; if (f.st === 'idle') this.setSt(f, 'move');
    f.hp -= dmg; f.flashT = ms(T.hitFlashMs);
    if (o.from && !D.boss && !D.immortal) { const a = angTo(o.from, f), k = (o.push || 0) * (D.armor ? 0.3 : 1); f.kx = Math.sin(a) * k; f.kz = Math.cos(a) * k; }
    if (!o.remote && dmg > 0) { if (!f.minion) this.net?.hit(f.id, dmg); this.emit('hit', { f, dmg, heavy: o.heavy, light: o.light, ally: o.ally, riposte: o.riposte, weak: !!D.armor && f.exposed <= 0 && !o.light }); }
    if (o.melee && !D.armor && !D.boss && !D.immortal && f.poise <= 0 && (f.st === 'move' || (o.heavy && f.st === 'wind') || f.st === 'rec')) { if (f.st === 'wind') f.cd = 0.5; this.release(f); f.tele = null; this.setSt(f, 'hurt'); f.poise = T.poiseSec; }
    if (f.hp <= 0) this.kill(f, o);
  }
  kill(f, o = {}) {
    f.hp = 0; f.dead = true; this.release(f); f.tele = null; this.setSt(f, 'dead');
    this.stats.kills++; this.addScore(f.D.boss ? T.score.boss : T.score.kill);
    if (o.melee) this.stop = Math.max(this.stop, ms(T.killStopMs));
    if (this.perk('hearth')) this.p.hp = Math.min(this.p.maxHp, this.p.hp + 5 * this.perk('hearth'));
    if (f.D.boss) { this.slow = 1.2; for (const g of this.foes) if (!g.dead && g.minion) this.vanish(g); this.shots.length = 0; this.zones.length = 0; this.waves.length = 0; }
    else if (!this.foes.some(g => !g.dead && g.group === f.group) && f.group >= 0) this.slow = Math.max(this.slow, 0.35);
    // drops, with a guarantee after a dry spell
    this.dry = (this.dry || 0) + 1;
    if (!f.minion && (this.R() < 0.22 || this.dry > 6)) { this.dry = 0; this.drops.push({ x: f.x, z: f.z, y: f.y, kind: this.p.hp < this.p.maxHp * 0.6 || this.R() < 0.5 ? 'heal' : this.R() < 0.5 ? 'flare' : 'charge' }); }
    this.emit('kill', { f });
    if (this.perk('kindle') && f.exposed > 0) { this.emit('burst', { x: f.x, y: f.y, z: f.z }); for (const g of this.foes) if (!g.dead && dist(g, f) < 4) this.damage(g, 15 * this.perk('kindle'), { from: f, push: 5, light: true }); }
  }

  steer(e, tx, tz, speed, dt, r = 0.35) {
    const L = this.L; let gx = tx, gz = tz;
    e.repath = (e.repath || 0) - dt;
    if (e.repath <= 0) { e.repath = 0.4 + this.R() * 0.3; e.direct = L.walkable(e.x, e.z, tx, tz, 0.25); if (!e.direct) e.path = L.findPath(e.x, e.z, tx, tz); else e.path = null; }
    if (!e.direct && e.path?.length) { while (e.path.length > 1 && dist(e, e.path[0]) < 0.5) e.path.shift(); gx = e.path[0].x; gz = e.path[0].z; }
    const dx = gx - e.x, dz = gz - e.z, d = Math.hypot(dx, dz);
    if (d < 0.05) { e.speed = 0; return; }
    const v = Math.min(speed, d / dt + 0.01), ox = e.x, oz = e.z;
    L.move(e, dx / d * v * dt, dz / d * v * dt, r);
    e.speed = damp(e.speed || 0, Math.hypot(e.x - ox, e.z - oz) / dt, 12, dt);
    e.yaw = turn(e.yaw, Math.atan2(dx, dz), 10, dt);
  }
  follow(e, tgt, dt, gap, i) {
    const d = dist(e, tgt);
    if (d > 28) { const q = this.L.nearestFree(tgt.x - Math.sin(tgt.yaw) * 2 + (i - 1), tgt.z - Math.cos(tgt.yaw) * 2, 0.3); e.x = q.x; e.z = q.z; e.path = null; e.repath = 0; }
    else if (d > gap + (e.speed > 0.5 ? 0 : 1.2)) this.steer(e, tgt.x, tgt.z, clamp(d * 1.6, 2, Math.max(T.sprintMps, (tgt.speed || 0) * 1.1)), dt, 0.3);
    else { e.speed = damp(e.speed, 0, 10, dt); }
    this.L.settle(e, 15, dt);
  }

  tickFoe(f, dt) {
    const D = f.D, p = this.p; f.stT += dt; f.flashT = (f.flashT || 0) - dt;
    if (f.dead) { if (f.stT > 1.2) f.gone = true; return; }
    if (f.watch) return;
    f.exposed -= dt; f.cd -= dt; f.stunCd -= dt; f.poise -= dt;
    if (Math.abs(f.kx) + Math.abs(f.kz) > 0.05) { this.L.move(f, f.kx * dt, f.kz * dt, 0.3); f.kx = damp(f.kx, 0, T.pushDecay, dt); f.kz = damp(f.kz, 0, T.pushDecay, dt); }
    this.L.settle(f, 15, dt);
    const d = dist(f, p), down = p.st === 'down';
    // flares burn and repel
    for (const fl of this.flares) if (fl.t > T.flareFlightSec && dist(fl, f) < fl.r) {
      f.burn = (f.burn || 0) + fl.dps * dt; f.seen = true; if (D.veiled) f.exposed = Math.max(f.exposed, 1);
      if (f.burn > 5) { this.damage(f, f.burn, { light: true, remote: fl.remote, ally: true }); f.burn = 0; if (f.dead) return; }
      if (!D.boss && f.st === 'move') { const a = angTo(fl, f); this.L.move(f, Math.sin(a) * 2.5 * dt, Math.cos(a) * 2.5 * dt, 0.3); }
    }
    switch (f.st) {
      case 'spawn': if (f.stT > T.spawnSec + (f.delay || 0)) this.setSt(f, 'move'); return;
      case 'idle':
        f.speed = 0;
        if (d < T.aggroM && !this.staged && !this.step?.sneak && (d < 6 || this.L.sight(f.x, f.z, p.x, p.z))) { f.aware = true; this.setSt(f, 'move'); this.emit('alert', { f }); for (const g of this.foes) if (g.st === 'idle' && dist(g, f) < 8) { g.aware = true; this.setSt(g, 'move'); } }
        return;
      case 'hurt': f.speed = 0; if (f.stT > 0.3) this.setSt(f, 'move'); return;
      case 'stun': f.speed = 0; if (f.stT > f.stunFor) { this.setSt(f, 'move'); f.cd = Math.max(f.cd, 0.5); } return;
      case 'rec': f.speed = damp(f.speed, 0, 10, dt); if (f.stT > (f.chain > 0 ? 0.15 : D.rec * (f.phase ? 0.75 : 1))) { this.setSt(f, 'move'); if (f.chain > 0) f.cd = 0; } return;
      case 'wind': {
        f.speed = 0; const k = f.stT / f.wind;
        Fight.winding(this, f, dt);
        if (k < 0.6 && f.mode !== 'rain' && f.mode !== 'cross') { f.yaw = turn(f.yaw, angTo(f, p), 8, dt); this.aimTele(f); }
        if (f.tele) f.tele.k = Math.min(1, k);
        if (k >= 1) this.foeAct(f);
        return;
      }
      case 'act': {
        if (f.mode === 'lunge') {
          const v = D.dash || 15; this.L.move(f, Math.sin(f.yaw) * v * dt, Math.cos(f.yaw) * v * dt, 0.3); f.speed = v;
          if (!f.struck && dist(f, p) < f.r + 0.7) { f.struck = true; this.hurt(D.dmg, f); }
          if (f.stT > f.dashT) this.setSt(f, 'rec');
        } else if (f.stT > 0.35) this.setSt(f, 'rec');
        return;
      }
    }
    // chase
    if (down) { f.speed = damp(f.speed, 0, 5, dt); return; }
    // a long fight gives something back along the way
    if (D.boss && f.hp < f.maxHp * (T.bossReliefAt[f.relief] ?? 0)) {
      f.relief++;
      const a = angTo(p, f) + 1.6 * f.strafe, r = Math.max(0, Math.min(T.bossReliefM, this.L.ray(p.x, p.z, Math.sin(a), Math.cos(a), T.bossReliefM) - 0.6)), q = this.L.nearestFree(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r, 0.4);
      this.drops.push({ x: q.x, z: q.z, y: this.L.floor(q.x, q.z), kind: 'heal', relief: true });
    }
    if (D.boss && !f.phase && f.hp < f.maxHp / 2) {
      f.phase = 1; f.turned = f.n; f.chain = 0; this.emit('phase', { f }); this.emit('fx', { fx: 'roar' }); this.say(this.steps[f.group]?.phaseSay, true);
      (D.minions ?? 'shade wisp wisp').split(' ').filter(Boolean).forEach((m, i) => { this.spawnNear(m, f, { id: 800 + i, group: -50, minion: true }, 3).minion = true; });
    }
    if (this.step?.sneak || this.staged) { f.speed = damp(f.speed, 0, 5, dt); return; }
    if (D.blink && (f.blinkT -= dt) <= 0 && d > 5 && d < 16) { f.blinkT = D.blink; if (Fight.blinkNear(this, f, 2.6)) { f.cd = Math.max(f.cd, 0.5); f.seenT = 0; return; } }
    let sp = D.speed * (f.phase ? 1.2 : 1) * (this.o.foeSpeed || 1);
    if (f.chaser) sp = d > 16 ? 9 : d < 5 ? D.speed * 0.85 : Math.max(D.speed, T.runMps * this.speedMul * 0.93);
    const see = d < 20 && this.L.sight(f.x, f.z, p.x, p.z);
    f.seenT = see ? f.seenT + dt : 0;
    const want = D.keep || D.reach * 0.75 + 0.2;
    // those without a turn to attack circle and wait
    const waiting = !D.keep && !D.boss && !D.immortal && see && d < T.circleM + 1 && this.foes.filter(g => g.token && !g.D.keep).length >= T.meleeTokens;
    if (waiting) { const a = angTo(f, p) + f.strafe * (d < T.circleM * 0.7 ? 2.2 : 1.5), v = sp * T.circleSpeedMul * dt, ox = f.x, oz = f.z; this.L.move(f, Math.sin(a) * v, Math.cos(a) * v, 0.3); f.speed = damp(f.speed, Math.hypot(f.x - ox, f.z - oz) / dt, 10, dt); f.yaw = turn(f.yaw, angTo(f, p), 8, dt); if (f.speed < 0.2 && this.R() < dt * 2) f.strafe *= -1; }
    else if (d > want + f.r * 0.5 || !see) this.steer(f, p.x, p.z, sp, dt, Math.min(0.45, f.r));
    else {
      f.yaw = turn(f.yaw, angTo(f, p), 8, dt);
      if (D.keep) { const a = angTo(f, p) + (d < D.keep * 0.6 ? Math.PI : f.strafe * 1.57); const ox = f.x, oz = f.z; this.L.move(f, Math.sin(a) * sp * 0.5 * dt, Math.cos(a) * sp * 0.5 * dt, 0.3); f.speed = damp(f.speed, Math.hypot(f.x - ox, f.z - oz) / dt, 10, dt); if (this.R() < dt * 0.5) f.strafe *= -1; }
      else f.speed = damp(f.speed, 0, 10, dt);
    }
    // separation
    for (const g of this.foes) if (g !== f && !g.dead) { const q = dist(f, g), m = f.r + g.r; if (q < m && q > 1e-3) this.L.move(f, (f.x - g.x) / q * (m - q) * 0.5, (f.z - g.z) / q * (m - q) * 0.5, 0.3); }
    if (d < f.r + 0.3 && d > 1e-3 && p.st !== 'dodge') this.L.move(p, (p.x - f.x) / d * (f.r + 0.3 - d), (p.z - f.z) / d * (f.r + 0.3 - d), T.bodyRadiusM);

    const reach = D.boss ? 14 : D.reach + f.r * 0.5 + 0.4;
    const behind = this.viewYaw !== undefined && d > 3 && Math.abs(wrap(angTo(p, f) - this.viewYaw)) > 1.3;
    if (f.cd <= 0 && d < reach && see && f.seenT > (behind ? T.offscreenGraceSec : T.onScreenGraceSec * (d < 4 ? 0.4 : 1))) {
      const ranged = !!D.keep;
      const used = this.foes.filter(g => g.token && !!g.D.keep === ranged).length;
      if (!D.boss && !D.immortal && used >= (ranged ? T.rangedTokens : T.meleeTokens)) { f.cd = 0.3; return; }
      f.token = true; f.n++;
      const chained = f.chain > 0;
      f.mode = D.mode === 'boss' ? Fight.chooseMove(this, f, d) : D.mode;
      f.wind = Math.max(0.5, D.wind * (f.phase ? 0.85 : 1) * (chained ? 0.75 : 1) * (Fight.WIND[f.mode] || 1));
      f.cd = D.wind + D.rec + (D.boss ? T.bossGapSec + this.R() * 0.3 : 0.2 + this.R() * 0.6);
      this.setSt(f, 'wind'); f.yaw = angTo(f, p); this.aimTele(f);
      this.emit('wind', { f });
    }
  }
  aimTele(f) {
    const D = f.D, p = this.p, k = f.tele?.k || 0;
    if (Fight.aim(this, f, k)) return;
    if (f.mode === 'melee') f.tele = { k, shape: 'disc', x: f.x + Math.sin(f.yaw) * D.reach * 0.5, z: f.z + Math.cos(f.yaw) * D.reach * 0.5, r: D.reach * 0.62 + 0.2 };
    else if (f.mode === 'slam') f.tele = { k, shape: 'disc', x: f.x, z: f.z, r: D.reach + (D.boss ? 1.5 : 0.4) };
    else if (f.mode === 'lunge') { const len = Math.min(D.boss ? 14 : 9, dist(f, p) + 2.5); f.tele = { k, shape: 'lane', x: f.x, z: f.z, yaw: f.yaw, len, w: f.r + 0.5 }; }
    else if (f.mode === 'shoot') f.tele = { k, shape: 'lane', x: f.x, z: f.z, yaw: f.yaw, len: this.L.ray(f.x, f.z, Math.sin(f.yaw), Math.cos(f.yaw), 22), w: 0.45 };
    else if (f.mode === 'rain') { if (!f.tele) { f.tele = { k, shape: 'none' }; const n = f.phase ? 6 : 4; for (let i = 0; i < n; i++) { const a = i * 2.4 + f.n, r = i ? 2.5 + i * 0.5 : 0; this.zones.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, y: p.y, r: 2.2, t: -i * 0.12, dur: f.wind + 0.2, dmg: D.dmg * 0.8, src: f }); } } }
    else f.tele = { k, shape: 'none' };
  }
  foeAct(f) {
    const D = f.D, p = this.p, t = f.tele; this.release(f); f.tele = null; this.setSt(f, 'act'); f.struck = false;
    if (Fight.act(this, f, t)) { /* handled */ }
    else if (f.mode === 'melee' || f.mode === 'slam') { if (Math.hypot(p.x - t.x, p.z - t.z) < t.r + T.hurtRadiusM * 0.5) this.hurt(D.dmg, f); }
    else if (f.mode === 'lunge') f.dashT = t.len / (D.dash || 15);
    else if (f.mode === 'shoot') {
      const dx = Math.sin(t.yaw), dz = Math.cos(t.yaw), rx = p.x - t.x, rz = p.z - t.z, al = rx * dx + rz * dz;
      if (al > 0 && al < t.len && Math.abs(rx * dz - rz * dx) < t.w + T.hurtRadiusM) this.hurt(D.dmg, f);
    } else if (f.mode === 'cast') {
      const n = this.diff > 1.15 ? 3 : 1, wide = f.idle0 && f.n === 1 && this.diff <= 1 ? 0.14 * f.strafe : 0; // an ambusher's first bolt goes wide
      for (let i = 0; i < n; i++) { const a = f.yaw + wide + (i - (n - 1) / 2) * 0.25; this.shots.push({ x: f.x, z: f.z, y: f.y + 1.3, vx: Math.sin(a) * 9, vz: Math.cos(a) * 9, life: 2.5, dmg: D.dmg, r: 0.35, src: f }); }
    }
    this.emit('foeAct', { f, tele: t });
  }

  tickAlly(a, dt) {
    const p = this.p, C = CAST[a.who]; a.stT += dt; a.cd -= dt;
    if (a.st === 'strike' || a.st === 'flash') { a.speed = 0; if (!a.hitDone && a.stT > 0.12) { a.hitDone = true; if (a.tgt && !a.tgt.dead && dist(a, a.tgt) < 4 + a.tgt.r) this.damage(a.tgt, 5, { from: a, push: 2, ally: true }); } if (a.stT > 0.5) this.setSt(a, 'move'); return; }
    let tgt = null, bd = 10;
    if (this.staged) { a.speed = damp(a.speed, 0, 8, dt); a.yaw = turn(a.yaw, angTo(a, p), 4, dt); return; }
    if (!C.kid && !this.mods.calm) for (const f of this.foes) if (!f.dead && f.aware && !f.D.immortal && f.st !== 'spawn') { const d = dist(f, a); if (d < bd && dist(f, p) < 14) { bd = d; tgt = f; } }
    if (tgt) {
      if (bd > tgt.r + 1.5) this.steer(a, tgt.x, tgt.z, 5.5, dt, 0.3);
      else { a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, angTo(a, tgt), 12, dt); if (a.cd <= 0) { a.cd = 1.3 + this.R() * 0.6; a.tgt = tgt; a.hitDone = false; a.act = (a.act + 1) % 3; this.setSt(a, 'strike'); } }
      this.L.settle(a, 15, dt);
    } else if (p.st === 'down' && !C.kid) this.follow(a, p, dt, 1, a.id);
    else {
      // walk a little ahead and to the side, out of the camera's way
      if (a.head === undefined || p.speed > 1 || p.work) a.head = p.yaw;
      const vy = a.head, fx = Math.sin(vy), fz = Math.cos(vy), sd = (a.id % 2 ? 1 : -1) * (p.work ? 2.6 : 1.6), back = p.work ? 1.5 : -1.2 - (a.id >> 1) * 1.6;
      const tx = p.x - fx * back - fz * sd, tz = p.z - fz * back + fx * sd;
      if (this.L.clear(tx, tz, 0.4) && this.L.sight(p.x, p.z, tx, tz) && dist(a, p) < 12) {
        const d = Math.hypot(tx - a.x, tz - a.z);
        if (d > (a.speed > 0.5 ? 0.4 : 1.8)) this.steer(a, tx, tz, clamp(d * 2.2, 1.8, Math.max(T.sprintMps, p.speed * 1.15)), dt, 0.3);
        else { a.speed = damp(a.speed, 0, 10, dt); a.yaw = turn(a.yaw, p.yaw, 3, dt); }
        this.L.settle(a, 15, dt);
      } else this.follow(a, p, dt, 2 + a.id * 0.9, a.id);
    }
  }

  // ---------------------------------------------------------------- frame
  update(dt, I) {
    if (this.done) return;
    if (this.choice) { if (I.pick >= 0) this.pick(I.pick); this.tickLines(dt); return; }
    if (this.stop > 0) { this.stop -= dt; for (const a of ['dodge', 'flash', 'call', 'flare', 'strike', 'use']) if (I[a]) { this.p.buf = a; this.p.bufT = ms(T.bufferMs); break; } return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.perfectSlowScale; }
    this.t += dt;
    const p = this.p;
    this.listening = this.pace();
    this.focus = p.st === 'down' || this.ending || this.staged || this.framing || p.carry ? null : this.findFocus();
    if (I.view !== undefined) this.viewYaw = I.view;
    this.tickPlayer(dt, this.ending ? noInput() : I);
    if (this.thread) { const l = this.thread[this.thread.length - 1]; if (dist(l, p) > 1.2) { this.thread.push({ x: p.x, y: p.y, z: p.z }); if (this.thread.length > 220) this.thread.splice(1, 1); } }
    this.tickLines(dt);
    if (this.echo) { this.echo.t += dt; if (this.echo.t > 2.5) this.echo = null; }
    this.revealT -= dt;
    for (const f of this.foes) this.tickFoe(f, dt);
    if (this.foes.some(f => f.gone)) this.foes = this.foes.filter(f => !f.gone);
    for (const a of this.allies) this.tickAlly(a, dt);
    for (const n of this.npcs) if (n.wade && !n.hidden) { // coming ashore out of the water
      const [dx, dz] = n.wade, d = Math.hypot(dx, dz), v = Math.min(d, T.wadeMps * dt);
      if (d > 0.01) { n.x += dx / d * v; n.z += dz / d * v; n.wade = [dx - dx / d * v, dz - dz / d * v]; n.yaw = Math.atan2(dx, dz); n.speed = T.wadeMps; n.y = -clamp((n.x - (this.L.waterX ?? 1e9) - 1.2) * 0.22, 0, 1); }
      else { n.wade = null; n.speed = 0; n.y = 0; }
    }
    for (const n of this.npcs) { n.stT += dt; if (n.talkT > 0) { n.talkT -= dt; } if ((n.talkT > 0 || dist(n, p) < 5) && n.st === 'move' && !n.guide && !(this.step?.npc === n && this.step.following)) n.yaw = turn(n.yaw, angTo(n, p), 4, dt); }
    for (const s of this.shots) {
      s.life -= dt; s.x += s.vx * dt; s.z += s.vz * dt;
      if (this.L.at(s.x, s.z) < 0) { s.life = 0; this.emit('fizz', { x: s.x, y: s.y, z: s.z }); continue; }
      if (s.mine) { for (const f of this.foes) if (!f.dead && !s.pierce.has(f) && dist(f, s) < s.r + f.r) { s.pierce.add(f); this.damage(f, s.dmg, { from: s, push: 4, light: true }); } }
      else if (dist(s, p) < s.r + T.hurtRadiusM) { if (this.hurt(s.dmg, s.src) || p.st !== 'dodge') s.life = 0; }
    }
    this.shots = this.shots.filter(s => s.life > 0);
    for (const z of this.zones) { z.t += dt; if (z.t >= z.dur) { z.over = true; if (Fight.inZone(z, p)) this.hurt(z.dmg, z.src); this.emit('quake', { x: z.x, y: z.y, z: z.z, r: z.r || 2, lane: z.shape === 'lane' ? z : null }); } }
    this.zones = this.zones.filter(z => !z.over);
    Fight.tickWaves(this, dt); Fight.tickHazards(this, dt);
    for (const fl of this.flares) { fl.t += dt; if (fl.t > T.flareFlightSec && dist(fl, p) < fl.r && p.st !== 'down') p.hp = Math.min(p.maxHp, p.hp + T.flareHealPerSec * dt); }
    this.flares = this.flares.filter(f => f.t < f.life);
    for (const d of this.drops) {
      const q = dist(d, p), useful = d.kind === 'heal' ? p.hp < p.maxHp : d.kind === 'flare' ? p.flares < p.maxFlares : p.charge < T.chargeMax - 10;
      if (!useful || p.st === 'down') continue;
      if (q < T.magnetPickM && !d.fixed || q < T.pickRadiusM + 0.5) { const k = Math.min(1, dt * 10); d.x += (p.x - d.x) * k; d.z += (p.z - d.z) * k; }
      if (q < 0.9) { d.got = true; if (d.kind === 'heal') p.hp = Math.min(p.maxHp, p.hp + 30); else if (d.kind === 'flare') p.flares++; else p.charge = T.chargeMax; this.emit('pickup', { kind: d.kind }); }
    }
    this.drops = this.drops.filter(d => !d.got);
    // walking over a page is not enough; but drifting close in the void or on a bike collects
    if (this.mods.ride || this.mods.float) for (const o of this.objs) if (!o.done && this.usable(o) && (o.kind === 'page' || o.how === 'use') && o.kind !== 'choice' && o.kind !== 'work' && dist(o, p) < 2.5) this.useObj(o);
    this.tickStep(dt, I);
    if (this.ending) {
      this.endT += dt;
      if ((!this.line && !this.queue.length && this.endT > (this.o.quick ? 0.1 : 1.2)) || I.skipAll) { this.done = true; this.emit('done'); }
      else if (I.use && this.endT > 0.3) this.skipLine();
    }
  }

  // ---------------------------------------------------------------- co-op
  remoteObj(id) { const o = this.objs.find(o => o.id === id); if (o && !o.done) { if (o.kind === 'choice' && this.steps[o.step] !== this.step) { o.pending = true; return; } this.useObj(o, true); } }
  remoteStep(i) {
    // catch up to a teammate who finished a step we share
    let guard = 0; this.wake();
    while (this.step && this.si <= i && guard++ < 20) {
      const s = this.step; const net = this.net; this.net = null;
      for (const o of s.objs) o.done = true; if (s.obj) s.obj.done = true; this.choice = null;
      for (const f of this.foes) if (f.group === s.i && !f.dead) this.vanish(f);
      if (s.type === 'escort' && s.npc) { s.npc.x = s.pos.x; s.npc.z = s.pos.z; s.npc.y = s.pos.y; s.npc.st = 'move'; s.npc.speed = 0; }
      this.complete(s); this.wake(); this.net = net;
    }
  }
  remoteHit(id, seat, total) {
    const seen = this.seenHits ||= {}, key = id + ':' + seat, prev = seen[key] || 0; if (total <= prev) return;
    seen[key] = total; this.ledger ||= {}; this.ledger[id] = (this.ledger[id] || 0) + total - prev;
    const f = this.foes.find(f => f.id === id && !f.dead); if (f && !f.D.immortal) this.damage(f, total - prev, { remote: true });
  }
  // ---------------------------------------------------------------- keeping your place
  snapshot() {
    const s = this.step, p = this.p, safe = p.st === 'down' || this.combat || s?.flee || s?.sneak || p.carry ? this.check : p;
    let mask = 0; if (s) s.objs.forEach((o, i) => { if (o.done && i < 16) mask |= 1 << i; });
    const q = s && s.type === 'measure' && s.on ? s.obj : safe;
    return { si: Math.min(this.si + (this.lull ? 1 : 0), this.steps.length - 1), mask, x: q.x, z: q.z, hp: Math.round(clamp(p.hp / p.maxHp, 0.3, 1) * 100), flares: p.flares };
  }
  restore(r) {
    const n = clamp(r.si | 0, 0, this.steps.length - 1), keep = { ...this.stats };
    if (n > 0) {
      this.mute = true; this.queue.length = 0;
      this.foes = this.foes.filter(f => !f.chaser);
      for (let i = 0; i < n; i++) {
        const s = this.step, q = s.pos || s.objs[s.objs.length - 1];
        if (q) { this.p.x = q.x; this.p.z = q.z; }
        this.remoteStep(i);
      }
      this.foes = this.foes.filter(f => !f.dead && !f.chaser);
      this.mute = false; this.stats = keep; this.events.length = 0; this.thread = null;
      const s = this.step;
      this.say(s.pre);
      if (s.fx) this.effect(s.fx, s);
      if (s.flee) this.spawnChaser(s);
    }
    const s = this.step;
    s.objs.forEach((o, i) => { if (i < 16 && r.mask & (1 << i)) { o.done = true; o.doneT = 0; } });
    if (Number.isFinite(r.x) && Number.isFinite(r.z) && this.L.inside(Math.floor(r.x), Math.floor(r.z))) { this.place(r.x, r.z); this.check = { x: this.p.x, z: this.p.z }; }
    else if (n > 0) { this.place(this.p.x, this.p.z); this.check = { x: this.p.x, z: this.p.z }; }
    if (s.sneak && s.watch) { this.foes = this.foes.filter(f => f !== s.watch); s.watch = null; }
    if (n > 0 || s.sneak) Piece.begin(this, s);
    if (n > 0 && this.mods.thread) this.thread = [{ x: this.p.x, y: this.p.y, z: this.p.z }];
    // those left behind stay where they were left
    if (n > 0) for (let i = 0; i < n; i++) { const t = this.steps[i]; if (t.leave && t.kind !== 'haul') for (const w of [].concat(t.leave)) { const q = t.pos || t.objs[0]; if (q && !this.allies.some(a => a.who === w)) this.addNpc(w, this.spot(q, 1, 0.5)); } }
    if (s.type === 'lead') { const q = this.L.nearestFree(this.p.x + 1.2, this.p.z + 1, 0.3); if (dist(q, s.npc) > 8) { s.npc.x = q.x; s.npc.z = q.z; s.npc.y = this.L.floor(q.x, q.z); } }
    if (r.hp) this.p.hp = this.p.maxHp * clamp(r.hp / 100, 0.3, 1);
    if (Number.isFinite(r.flares)) this.p.flares = clamp(r.flares, 0, this.p.maxFlares);
    const t = this.target(); if (t && dist(t, this.p) > 1) this.p.yaw = angTo(this.p, t);
    this.events = [{ type: 'step', step: s }];
    this.resumed = true;
  }
  get combat() { return this.foes.some(f => !f.dead && f.aware && dist(f, this.p) < 18); }
  get bossFoe() { return this.foes.find(f => f.D.boss && !f.dead) || null; }
}
