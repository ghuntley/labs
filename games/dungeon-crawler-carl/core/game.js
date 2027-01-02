// The running game: world state, the story director and every kind of objective.
// Rendering and UI listen to `events`; nothing here touches the DOM.
import { T, F, DIFFICULTY } from './tuning.js';
import { MOBS, BOSSES, ITEMS, RECIPES, FEATS, CHATTER, DEFAULT_LOOK, CAST, CRAWLERS } from './data.js';
import * as S from './state.js';
import { Combat, alive, hostile } from './combat.js';
import { makeLayout, moveIn, clampIn, route, clear, walkable, groundY, nearestWall, behind } from './layout.js';
import { rng, clamp, dist, angleTo, turn, damp, wrap } from './util.js';
import { CHAPTERS } from '../story/chapters.js';
import { spokenChoice } from './spoken.js';

export const emptyInput = () => ({ mx: 0, mz: 0, steer: 0, gas: 0 });
const BLOCK = { dozer: 2.2, chopper: 1, cart: 1.2, dummy: 0.5, moabrig: 1.2, stairwell: 0 };
const USE_PROP = { screen: null, door: 'door', gate: null, wc: 'wc', cage: 'cage', spikes: 'spikes' };
const ROOTED = new Set(['counter', 'bed', 'window', 'host', 'end', 'far', 'far2', 'next']);
const DO_LABEL = { call: 'Call Donut', brush: 'Brush Donut', tame: 'Hold on tight' };

export class Game {
  constructor(o = {}) {
    this.r = rng(o.seed ?? (Date.now() & 0xffffff));
    this.diff = DIFFICULTY[o.diff] || DIFFICULTY.normal;
    this.quick = !!o.quick; this.auto = !!o.auto; this.god = !!o.god;
    // voiceLen(who, text) gives a recording's length in seconds; with it, achievements and chosen replies are staged as lines
    this.voiceLen = o.voiceLen || null; this.voiceBusy = o.voiceBusy || null; this.staged = !!o.staged;
    this.events = []; this.input = emptyInput(); this.time = 0; this.uid = 0;
    this.s = o.state || S.stateAt(o.ch || 1, this.r);
    this.mode = 'idle'; this.hype = 0; this.favorT = 0; this.hypeIdle = 0; this.dealt = 0; this.chScore = 0; this.stop = 0; this.slow = 0;
    this.looks = {}; this.peers = new Map(); this.chatT = 0; this.refuseT = 0;
    this.ents = []; this.shots = []; this.teles = []; this.zones = []; this.drops = []; this.props = [];
    this.startChapter(o.ch || this.s.ch || 1, o.beat || 0, o.resume);
  }
  emit(t, d = {}) { if (this.ff) return; d.t = t; this.events.push(d); if (this.events.length > 600) this.events.splice(0, 200); }
  drain() { const e = this.events; this.events = []; return e; }
  ent(o) { const e = { id: ++this.uid, x: 0, z: 0, y: 0, yaw: 0, r: 0.4, speed: 0, hp: 1, max: 1, cd: 0, team: 'npc', ...o }; this.ents.push(e); return e; }
  note(text, tone = '') { this.emit('note', { text, tone }); }
  refuse(why) { if (this.time - this.refuseT > T.refuseGapMs / 1000) { this.refuseT = this.time; this.emit('refuse', { why }); } return false; }
  hitStop(ms) { if (F.hitStop) this.stop = Math.max(this.stop, ms / 1000); }
  shake(a) { this.emit('shake', { a }); }
  slowMo(k = 1) { if (F.slowMo) this.slow = T.slowMoS * k; }

  refresh() {
    this.D = S.derive(this.s); this.DD = S.deriveDonut(this.s);
    const p = this.carl;
    if (p) { const k = p.max ? p.hp / p.max : 1; p.max = this.D.hp; p.hp = Math.max(p.dead ? 0 : 1, k * p.max); p.maxMana = this.D.mana; p.mana = Math.min(p.mana ?? p.maxMana, p.maxMana); }
    const d = this.cat;
    if (d) { d.max = this.DD.hp; d.hp = Math.min(d.hp || d.max, d.max) || d.max; d.maxMana = this.DD.mana; d.mana = Math.min(d.mana ?? d.maxMana, d.maxMana); }
    this.emit('inv');
  }

  // ------------------------------------------------------------ chapters
  /** `resume` is a mark() taken earlier; `this.s` must then be the state saved with it. */
  startChapter(n, beat = 0, resume = null) {
    const ch = CHAPTERS[clamp(n, 1, CHAPTERS.length) - 1];
    if (resume) beat = resume.beat;
    beat = clamp(beat | 0, 0, ch.beats.length - 1);
    this.ch = ch; this.s.ch = ch.n; S.setLevel(this.s, ch.lvl);
    this.nextLvl = (CHAPTERS[ch.n] || { lvl: ch.lvl + 1 }).lvl;
    this.clock = ch.clock; this.safe = !!ch.safe; this.hud = ch.hud !== 0 && (ch.n > 2 || S.has(this.s, 'hud'));
    this.carl = this.cat = this.p = this.donut = null; this.looks = {}; this.chScore = 0; this.chStart = this.time; this.chDeaths = 0; this.skipped = false; this.side = null; this.chKills = this.s.kills;
    this.over = null; this.snap = null; this.unranked = false; this.looted = false;
    this.ride = null; this.riding = false; this.flip = false; this.collapsed = false; this.rave = false; this.beacon = false;
    this.refresh();
    this.carl = { id: ++this.uid, kind: 'carl', look: 'carl', team: 'ally', x: 0, z: 0, y: 0, yaw: 0, r: T.bodyRadiusM, speed: 0, vx: 0, vz: 0, hp: this.D.hp, max: this.D.hp, mana: this.D.mana, maxMana: this.D.mana, cds: {}, buffs: {}, debuffs: {}, combo: -1, lastSwing: -9, inv: 0, mercy: 0, rollCd: 0, name: 'Carl' };
    this.cat = { id: ++this.uid, kind: 'donut', look: 'donut', team: 'ally', x: 0, z: 0, y: 0, yaw: 0, r: 0.3, speed: 0, vx: 0, vz: 0, hp: this.DD.hp, max: this.DD.hp, mana: this.DD.mana, maxMana: this.DD.mana, cd: 1, cds: {}, buffs: {}, debuffs: {}, combo: -1, lastSwing: -9, inv: 0, mercy: 0, rollCd: 0, cat: true, name: 'Donut' };
    this.p = this.carl; this.donut = this.cat;
    this.bi = -1; this.setN = 0; this.chose = {}; this.ents = [];
    this.loadSet(ch.set, ch.lay);
    this.setDonut(ch.donut);
    for (const c of ch.cast) this.castCmd(c);
    this.emit('chapter', { ch });

    const phase = resume ? resume.phase : 0, kept = resume ? this.s : null;
    if (resume) { let c = resume.chose; ch.beats.forEach((b, i) => { if (b.ch) { if (i < beat || (i === beat && phase === 2)) this.chose[i] = clamp(c % 4, 0, b.ch.length - 1); c = Math.floor(c / 4); } }); }
    // replay earlier beats silently so the world stands as it would have
    if (beat > 0 || phase) {
      if (kept) this.s = S.clone(kept);
      this.ff = true;
      for (let i = 0; i < beat; i++) { this.bi = i; this.beat = ch.beats[i]; this.goal = null; this.replay(this.beat); }
      this.ff = false;
    }
    if (kept) {
      for (const f of this.s.flags) S.flag(kept, f);
      this.s = kept;
      if (phase < 2) this.standAt(resume);
      this.chScore = resume.score; this.chDeaths = resume.deaths; this.chKills = this.s.kills - resume.kills; this.chStart = this.time - resume.time;
      this.skipped = !!(resume.flags & 1); this.unranked = !!(resume.flags & 2);
      if (phase < 2) this.loot(resume);
      this.hype = clamp(resume.hype, 0, 99);
    }
    this.refresh();
    this.carl.hp = this.carl.max * (resume?.hp ? clamp(resume.hp, 50, 100) / 100 : 1); this.carl.mana = this.carl.maxMana;
    if (beat > 0 || phase) this.emit('snap');
    if (phase === 2) {
      this.s = S.clone(kept); this.ff = true;
      this.bi = beat; this.beat = ch.beats[beat]; this.goal = null; this.replay(this.beat, true);
      for (const f of this.s.flags) S.flag(kept, f);
      this.ff = false; this.s = kept; this.loot(resume); this.standAt(resume); this.refresh(); this.markDone();
      this.carl.hp = this.carl.max * (resume.hp ? clamp(resume.hp, 50, 100) / 100 : 1);
      if (resume.left > 0) this.goal.left = (this.beat.mid || []).filter(x => x[0] === 'say' || x[0] === 'card').slice(-resume.left);
      if (!this.goal.left?.length) this.goal.left = null;
      this.emit('beat', { i: beat, b: this.beat }); this.emit('snap');
      this.aftermath();
      return;
    }
    this.enterBeat(beat, phase === 1);
  }
  loot(m) { if (m.flags & 4) { this.looted = true; for (const pr of this.props.filter(p => p.stash)) this.removeProp(pr); } }
  standAt(m) {
    const x = m.x / 10, z = m.z / 10;
    if (walkable(this.L, x, z, 0.3)) { this.place(x, z); this.carl.x = x; this.carl.z = z; this.carl.yaw = m.yaw / 100; }
    this.pathI = clamp(m.path, 0, Math.max(0, (this.L.path?.length || 1) - 1));
  }
  /** Runs a beat's lasting effects at once, as if it had been played. */
  replay(b, halt = false) {
    const run = l => { for (const x of l || []) { if (x[0] === 'say') this.gather(this.npc(x[1]), true); this.pass(x); } };
    this.focusPt = null; run(b.start); run(b.pre);
    if (halt) this.snapshot();
    this.beginGoal();
    const g = this.goal;
    if (b.t === 'talk' || b.t === 'show') { run(b.post); return; }
    const near = (q, d = 1.6) => { const D = dist(q, this.carl); if (D > d) this.place(q.x + (this.carl.x - q.x) / D * d, q.z + (this.carl.z - q.z) / D * d); };
    run(g.barks); g.barks = [];
    switch (b.t) {
      case 'go': case 'flee': this.place(g.pt.x, g.pt.z); break;
      case 'escort': { const e = g.who; const q = clampIn(this.L, g.pt.x, g.pt.z, 0.5); if (e.name === 'train') this.convoy(q.x - e.x, q.z - e.z, 0, e.yaw); e.x = q.x; e.z = q.z; near(q, 2); break; }
      case 'use': for (const t of g.targets) { const o = t.e || t.pr; near(o, 1.4 + (o.block?.r || 0)); t.done = true; this.lastPt = { x: o.x, z: o.z }; if (t.pr) t.pr.used = true; if (t.pr?.temp) this.removeProp(t.pr); this.pass(t.x); } break;
      case 'do': if (g.pt) near(g.pt, g.custom ? 3 : 2.5); break;
      case 'fight': if (!g.engaged) near(g.pt, 4); break;
      case 'play': if (g.drag) { this.cat.x = g.pt.x; this.cat.z = g.pt.z; } break;
      case 'boxes': while (this.s.boxes.length) S.openBox(this.s, this.s.boxes[0], this.r); break;
      case 'menu': for (const id of g.want) S.equip(this.s, id); break;
      case 'ask': {
        g.done = true; this.chose[this.bi] ??= 0; this.goal = g;
        if (halt) { this.markDone(); return; }
        run([g.choices[this.chose[this.bi]][2]]); run(b.post); return;
      }
    }
    g.done = true; this.lastPt = g.pt || this.lastPt; this.focusPt = null;
    for (const e of this.ents) if (e.ally && dist(e, this.carl) > 6) { const q = clampIn(this.L, this.carl.x + this.r.range(-3, 3), this.carl.z + this.r.range(-3, 3), 0.5); e.x = q.x; e.z = q.z; }
    for (const t of g.targets || []) if (t.pr?.temp) this.removeProp(t.pr);
    this.cleanupGoal(g); this.settle();
    if (b.t === 'play' && g.drag) this.place(this.carl.x, this.carl.z);
    if (halt) this.markDone(); else run(b.post);
  }
  pass(x) {
    if (x[0] === 'say' || x[0] === 'card') return;
    this.run(x); this.settle();
  }
  settle() {
    for (const e of this.ents) if (e.dest && !e.ally) { e.x = e.dest.x; e.z = e.dest.z; e.dest = null; e.walkHide = false; e.coming = false; if (e.leaving) e.gone = true; }
    for (const pr of this.props.filter(o => o.dest)) this.removeProp(pr);
    this.ents = this.ents.filter(e => !e.gone);
  }
  /** Where the player stands, for the autosave. */
  mark() {
    if (this.mode === 'end' || !this.snap) return null;
    const g = this.goal, b = this.beat, talky = b.t === 'talk' || b.t === 'show';
    let phase = 0, k = this.snap, s = k.s;
    if (g?.done && !talky && this.over) { phase = 2; k = this.over; s = k.s; }
    else {
      if (g && !talky && [...(b.start || []), ...(b.pre || [])].some(x => x[0] === 'say' || x[0] === 'card' || x[0] === 'ach')) phase = 1;
      s = this.rewind();
    }
    let chose = 0, m = 1;
    this.ch.beats.forEach((q, i) => { if (q.ch) { chose += (this.chose[i] || 0) * m; m *= 4; } });
    return { s, beat: this.bi, phase, x: k.x * 10, z: k.z * 10, yaw: wrap(k.yaw) * 100, path: k.pathI, score: k.score, deaths: this.chDeaths, kills: k.kills, time: k.time,
      flags: (this.skipped ? 1 : 0) | (this.unranked ? 2 : 0) | (k.looted ? 4 : 0), hype: this.favorT > 0 ? 0 : k.hype, hp: Math.ceil(k.hp * 100), chose, left: phase === 2 ? g.left?.length || 0 : 0 };
  }
  /** The state the beat began with, keeping what the player chose in the menu since. */
  rewind() {
    const k = this.snap, b = this.beat, now = this.s;
    const s = Object.assign(S.clone(k.s), { deaths: now.deaths, feats: [...now.feats], tally: { ...now.tally } });
    if (now.lvl === s.lvl) s.pts = { ...now.pts };
    if (k.worn && b.t !== 'menu') for (const slot of new Set([...Object.keys(k.worn), ...Object.keys(now.gear)])) {
      const id = now.gear[slot];
      if (k.worn[slot] === id || (id && !S.count(s, id))) continue;
      if (id) s.gear[slot] = id; else delete s.gear[slot];
    }
    return s;
  }
  place(x, z) {
    const q = clampIn(this.L, x, z, 0.6); this.carl.x = q.x; this.carl.z = q.z; this.carl.vx = this.carl.vz = 0;
    const c = clampIn(this.L, q.x + 1, q.z - 0.8, 0.4); if (!this.cat.fixed) { this.cat.x = c.x; this.cat.z = c.z; }
    for (const e of this.ents) if (e.ally) { const a = clampIn(this.L, q.x + this.r.range(-2, 2), q.z + this.r.range(-2, 2), 0.5); e.x = a.x; e.z = a.z; e.nav = null; }
    this.emit('snap');
  }
  loadSet(set, lay) {
    let steps = 0;
    for (let i = Math.max(0, this.bi); i < this.ch.beats.length; i++) {
      const b = this.ch.beats[i];
      if (i > this.bi && [...(b.start || []), ...(b.pre || [])].some(x => x[0] === 'set')) break;
      if (b.a?.[0] === 'next' || b.o?.at === 'next' || b.a?.[1] === 'next') steps++;
      if ((b.post || []).some(x => x[0] === 'set')) break;
    }
    this.setN++;
    this.L = makeLayout(lay, set, this.ch.n * 10 + this.setN, steps);
    this.set = set; this.lay = lay; this.pathI = 0;
    const keep = this.ents.filter(e => e.ally && e.party);
    this.ents = [this.carl, this.cat, ...keep]; this.shots = []; this.teles = []; this.zones = []; this.drops = []; this.props = []; this.shell = null; this.wedge = null; this.fogT = 0; this.flip = false; this.chaser = null;
    let st = this.L.spots.start; this.cat.fixed = false;
    if (lay === 'hall2' && set !== 'menagerie' && set !== 'distillery') { // a scene that opens on talk starts within sight of the cast
      const b = this.ch.beats[Math.max(0, this.bi)], lead = [...(b.start || []), ...(b.pre || [])], isSet = x => x[0] === 'set' && x[1] === set;
      const cmds = this.bi < 0 ? (b.t === 'talk' ? [...this.ch.cast, ...lead] : []) : lead.some(isSet) ? (b.t === 'talk' ? lead.slice(lead.findIndex(isSet)) : []) : (b.post || []).slice(Math.max(0, (b.post || []).findIndex(isSet)));
      if (cmds.some(x => (x[0] === 'npc' || x[0] === 'spawn') && /^npc/.test(x[2]))) st = { x: 0, z: -4 };
    }
    if (this.donutMode === 'stay') this.donutMode = 'follow';
    this.place(st.x, st.z); this.carl.yaw = this.L.yaw;
    if (this.L.spots.stash && this.ch.n > 7) this.addProp('stash', this.L.spots.stash.x, this.L.spots.stash.z, { stash: true, model: 'chest' });
    this.alarm = false; this.dimmed = false; this.lastPt = null; this.looted = false;
    this.setAt = this.time;
    this.emit('set', { set, lay, L: this.L });
  }
  spot(n, i = 0, of = 1) {
    const L = this.L, p = this.p;
    const rel = (f, s) => { const a = p.yaw; for (const k of [0, 1, -1, 2, -2, 3, 4]) { const b = a + k * 0.8, x = p.x + Math.sin(b) * f + Math.cos(b) * s, z = p.z + Math.cos(b) * f - Math.sin(b) * s; if (walkable(L, x, z, 0.7) && !behind(L, x, z, 0.7) && clear(L, p.x, p.z, x, z)) return { x, z }; } return clampIn(L, p.x + Math.sin(a) * f, p.z + Math.cos(a) * f, 0.7); };
    switch (n) {
      case 'here': return rel(5, 0);
      case 'near': return rel(2.6, 1.2);
      case 'near2': return rel(2.8, -1.6);
      case 'wall': { const w = nearestWall(L, this.lay === 'road' ? 6 : p.x, p.z - 3, 0.9); return w || rel(4, 0); }
      case 'close': { // within striking distance, on the side the threat came from
        const m = this.ents.find(e => e.monster && !e.gone), a = m ? angleTo(p, m) : this.lay === 'road' ? Math.PI : p.yaw;
        for (const k of [0, 0.6, -0.6, 1.2, -1.2, 3.14]) { const x = p.x + Math.sin(a + k) * 8, z = p.z + Math.cos(a + k) * 8; if (walkable(L, x, z, 1.5)) return { x, z }; }
        return clampIn(L, p.x + Math.sin(a) * 8, p.z + Math.cos(a) * 8, 1.5);
      }
      case 'next': {
        if (L.spots.next) return L.spots.next;
        // the next waypoint clearly ahead of the player
        let best = this.pathI; for (let k = 0; k < L.path.length; k++) if (Math.hypot(L.path[k][0] - p.x, L.path[k][1] - p.z) < 8) best = Math.max(best, k);
        this.pathI = Math.min(L.path.length - 1, best + 1);
        const w = L.path[this.pathI]; return { x: w[0], z: w[1] };
      }
      case 'spread': {
        if (L.spread?.[i]) return { x: L.spread[i][0], z: L.spread[i][1] };
        const c = this.lay === 'room' || this.lay === 'studio' ? { x: 0, z: 0 } : this.lay === 'street' ? { x: 0, z: 14 } : this.lay === 'arena' || this.lay === 'hall2' ? { x: 0, z: clamp(p.z + 6, -6, 6) } : p;
        const R = this.lay === 'room' ? Math.min(L.w, L.d) * 0.32 : this.lay === 'arena' || this.lay === 'hall2' ? 7 : 4.5;
        const a = (i / Math.max(of, 1)) * Math.PI * 2 + 0.6 + (this.bi % 3);
        return clampIn(L, c.x + Math.sin(a) * R, c.z + Math.cos(a) * R, 1);
      }
    }
    return L.spots[n] || L.spots.mid;
  }
  npc(id) { return this.ents.find(e => e.nid === id && !e.gone); }
  spawnNpc(spec, at, fl) {
    const [id, lk] = String(spec).split(':');
    if (lk) this.looks[id] = lk;
    const look = lk || this.looks[id] || DEFAULT_LOOK[id] || id;
    let e = this.npc(id);
    let q = this.spot(at);
    if (at === 'start' && dist(q, this.carl) < 1.2) q = this.spot('near'); // never on top of Carl
    if (e) { e.x = q.x; e.z = q.z; e.hidden = false; e.look = look; e.dest = null; e.leaving = false; e.yaw = q.yaw ?? angleTo(e, this.p); return e; }
    e = this.ent({ nid: id, kind: id, look, x: q.x, z: q.z, y: q.y || 0, name: CAST[id]?.[0] || id, hidden: fl === 'hidden', chair: fl === 'chair', crawler: CRAWLERS.has(id) || CRAWLERS.has(look), r: look === 'elemental' ? 2 : 0.45 });
    e.yaw = q.yaw ?? angleTo(e, this.p);
    e.rooted = ROOTED.has(at) || (look === 'mongo' && this.set === 'menagerie') || (look === 'dingo' && this.set === 'pound') || (this.ch.n === 33 && this.set === 'distillery') || this.lay === 'road' || this.lay === 'street';
    if (look === 'elemental' || look === 'tentacle') e.monster = true;
    if (id === 'mongo' && this.ch.n >= 47) { Object.assign(e, this.allyStats(), { ally: true, team: 'ally', pet: true }); }
    this.emit('spawn', { e });
    return e;
  }
  allyStats() { const c = S.curve(this.s.lvl); return { hp: c.hp, max: c.hp, dmg: c.hit * T.allyPower, cd: 1, slot: this.ents.filter(e => e.ally).length, def: {} }; }
  makeAlly(id) {
    let e = this.npc(id);
    if (!e) { e = this.spawnNpc(id, 'near'); e.party = true; }
    Object.assign(e, this.allyStats(), { ally: true, team: 'ally', ranged: id === 'yolanda' });
    if (this.set === 'pound' && Math.abs(e.x) > 8) e.x -= Math.sign(e.x) * 2; // out of the kennel
    return e;
  }
  castCmd([c, a, b, d]) {
    if (c === 'npc') this.spawnNpc(a, b, d);
    else if (c === 'at') this.run([c, a, b]);
    else if (c === 'prop') { const q = this.spot(b); this.addProp(a, q.x, q.z, { at: b }); }
    else if (c === 'donut') this.parkDonut(a);
    else if (c === 'ally') this.makeAlly(a);
    else if (c === 'crowd') for (let i = 0; i < b; i++) {
      const m = this.L.spots.mid, ang = i / b * 6.283 + 0.4, R = this.lay === 'room' ? 4 : 8;
      const q = clampIn(this.L, m.x + Math.sin(ang) * R * 1.1, m.z + Math.cos(ang) * R + (this.lay === 'room' ? 0 : 6), 0.8);
      const e = this.ent({ kind: 'extra', look: i % 2 ? 'elder2' : a, x: q.x, z: q.z, chair: i % 3 !== 2, crawler: true, extra: true, name: 'Resident' }); e.yaw = angleTo(e, m);
    }
  }
  addProp(name, x, z, o = {}) {
    const pr = { id: ++this.uid, name, model: name, x, z, y: 0, yaw: 0, r: 0.5, ...o };
    if (name === 'dozer') pr.yaw = o.at === 'lurk' ? -Math.PI / 2 : angleTo(this.L.spots.start, pr);
    if (o.at === 'lurk') this.carl.yaw = this.carl.faceTo = angleTo(this.carl, pr);
    if (name === 'chopper' || name === 'moabrig') pr.yaw = 0.8;
    if (name === 'train') pr.yaw = 0;
    if (name === 'potion') { pr.y = 0.84; pr.z += 0.2; }
    if (BLOCK[name]) { pr.block = { x, z, r: BLOCK[name] }; this.L.blocks.push(pr.block); }
    this.props.push(pr); this.emit('prop', { pr });
    return pr;
  }
  removeProp(pr) { pr.gone = true; this.props = this.props.filter(q => q !== pr); if (pr.block) this.L.blocks = this.L.blocks.filter(b => b !== pr.block); }
  setDonut(m) {
    const c = this.cat;
    if (!['none', 'follow', 'perch', 'carry', 'lead', 'blob', 'down'].includes(m)) return this.parkDonut(m);
    if (this.donutMode === 'none' || c.fixed) { const q = clampIn(this.L, this.carl.x + 1, this.carl.z + 0.5, 0.4); if (m !== 'down') { c.x = q.x; c.z = q.z; } }
    if (m === 'down' || m === 'blob') { const q = clampIn(this.L, this.carl.x + 1.4, this.carl.z + 1, 0.5); c.x = q.x; c.z = q.z; }
    c.fixed = false; c.y = 0; c.hidden = m === 'none'; this.donutMode = m;
    this.emit('donut', { m });
  }
  parkDonut(at) {
    const c = this.cat, q = this.spot(at);
    if (at === 'tree' && this.L.perch) { c.x = this.L.perch.x; c.z = this.L.perch.z; c.y = this.L.perch.y; }
    else if (at === 'shelf') { c.x = q.x; c.z = q.z; c.y = q.y || 1.2; }
    else { const w = clampIn(this.L, q.x + 0.8, q.z + 0.6, 0.4); c.x = w.x; c.z = w.z; c.y = 0; }
    c.fixed = true; c.hidden = false; c.perch = false; c.speed = 0; this.donutMode = 'stay'; c.yaw = angleTo(c, this.carl);
    this.emit('donut', { m: 'stay' });
  }

  // ------------------------------------------------------------ commands
  run(x) {
    const [c, a, b] = x, s = this.s;
    switch (c) {
      case 'ach': { const had = s.ach.length; S.apply(s, x, this.r); if (s.ach.length > had) { this.emit('ach', { title: a, text: b, box: x[3], staged: !!this.staging }); this.score(100); } return; }
      case 'codex': { const had = s.codex.length; S.apply(s, x, this.r); if (s.codex.length > had) this.emit('codex', { title: a }); return; }
      case 'lvl': if (S.setLevel(s, a)) this.levelUp(); return;
      case 'xp': this.gainXp(a); return;
      case 'give': S.apply(s, x, this.r); this.emit('loot', { id: a, n: b ?? 1 }); this.refresh(); return;
      case 'gold': S.apply(s, x, this.r); this.emit('loot', { id: 'gold', n: a }); return;
      case 'learn': S.apply(s, x, this.r); this.emit('learn', { a }); this.refresh(); return;
      case 'skill': { const up = (s.skills[a] || 0) < b; S.apply(s, x, this.r); if (up) this.emit('skill', { k: a, n: b }); this.refresh(); return; }
      case 'views': S.apply(s, x, this.r); this.emit('views'); return;
      case 'star': S.apply(s, x, this.r); this.emit('star', { k: a }); return;
      case 'card': this.emit('card', { title: a, text: b }); return;
      case 'heal': this.carl.hp = this.carl.max; this.carl.debuffs = {}; this.emit('heal', { e: this.carl, n: 0 }); return;
      case 'hurt': this.carl.hp = Math.max(1, this.carl.hp - this.carl.max * a); return;
      case 'buff': this.carl.buffs[a] = 120; return;
      case 'debuff': this.afflict(a, b || 10); return;
      case 'cure': this.carl.debuffs = {}; return;
      case 'hud': this.hud = a === 'on'; if (this.hud) S.flag(s, 'hud'); this.emit('hud'); return;
      case 'safe': this.safe = !!a; this.emit('hud'); return;
      case 'clock': this.clock = String(a); this.emit('hud'); return;
      case 'fx': this.fx(a); return;
      case 'set': {
        this.loadSet(a, b?.lay || 'room');
        this.safe = ['guild', 'fastfood', 'reststop', 'shelter', 'chicken', 'kitchen', 'greenroom', 'studio', 'trailer', 'deathwatch'].includes(a);
        this.emit('hud'); return;
      }
      case 'donut': this.setDonut(a); return;
      case 'spawn': { const e = this.spawnNpc(a, b, x[3]); if (b === 'close') { this.carl.yaw = this.carl.faceTo = angleTo(this.carl, e); this.emit('snap'); } return; }
      case 'at': { const q = this.spot(a); this.place(q.x, q.z); this.carl.yaw = q.yaw ?? this.L.yaw; return; }
      case 'ally': this.makeAlly(a); return;
      case 'hide': { const e = this.npc(a); if (e) { if (e.walkHide) e.leaving = true; else e.gone = true; } return; }
      case 'move': {
        if (a === 'donut') return this.parkDonut(b);
        const e = this.npc(a);
        if (!e) { const pr = this.props.find(o => o.name === a); if (pr) { const q = this.spot(b); pr.dest = { x: q.x, z: q.z }; } return; }
        const q = this.spot(b); e.dest = clampIn(this.L, q.x, q.z, 0.5); e.pose = null; e.walkHide = true; e.rooted = ROOTED.has(b) || b === 'mid' || b === 'wall'; e.coming = false; return;
      }
      case 'pose': { const e = this.npc(a); if (e) e.pose = b; return; }
      case 'prop': { const q = this.spot(b); for (const o of this.props.filter(o => o.name === a)) this.removeProp(o); this.addProp(a, q.x, q.z, { at: b }); return; }
      case 'unprop': for (const o of this.props.filter(o => o.name === a)) this.removeProp(o); return;
      case 'ride': this.riding = a === 'on'; if (this.riding) for (const o of this.props.filter(o => o.name === 'chopper')) this.removeProp(o); return;
      case 'unmask': { const e = this.npc(a); if (e) { e.unmasked = true; this.emit('unmask', { e }); } return; }
    }
    if (S.apply(s, x, this.r)) this.refresh();
  }
  fx(n) {
    if (n === 'collapse') { this.collapsed = true; }
    if (n === 'beacon') this.beacon = true;
    if (n === 'rave') this.rave = true;
    if (n === 'flip') this.flip = true;
    if (n === 'unflip') this.flip = false;
    if (['bigboom', 'boom', 'collapse', 'quake', 'slam', 'crash', 'erupt', 'rumble', 'passby'].includes(n)) this.shake(n === 'bigboom' || n === 'collapse' ? 1 : 0.5);
    if (n === 'alarm' || n === 'red') this.alarm = true;
    if (n === 'lights') this.dimmed = true;
    const at = this.chaser || this.ents.find(e => e.monster && !e.gone) || this.focusPt || this.lastPt || this.spot('here');
    this.emit('fx', { n, x: at.x, z: at.z, story: true });
  }

  // ------------------------------------------------------------ progression feedback
  gainXp(n) { if (S.addXp(this.s, n, Math.max(this.s.lvl, this.nextLvl))) this.levelUp(); this.emit('xp', { n }); }
  levelUp() { this.refresh(); this.carl.hp = this.carl.max; this.carl.mana = this.carl.maxMana; this.emit('levelup', { lvl: this.s.lvl }); }
  score(n) { if (this.ff) return; n = Math.round(n); this.chScore += n; this.s.score = Math.min(9999999, this.s.score + n); }
  feat(id) {
    const f = FEATS[id]; if (!f || this.s.feats.includes(id) || this.noFeats || this.ff) return;
    this.s.feats.push(id);
    const box = f[2] ? { tier: f[2], kind: f[3], items: [] } : null;
    if (box) S.addBox(this.s, box, 'carl', true);
    this.emit('ach', { title: f[0], text: f[1], box, feat: true });
  }
  tally(k, n, feat) { const t = this.s.tally; t[k] = (t[k] || 0) + 1; if (t[k] >= n) this.feat(feat); }
  addHype(n, why) {
    if (!F.hype || !S.has(this.s, 'style')) return;
    n *= this.D.hypeK; this.hypeIdle = 0; this.hypeGain = (this.hypeGain || 0) + n;
    if (this.favorT <= 0) {
      this.hype = Math.min(100, this.hype + n);
      if (this.hype >= 100) this.favor();
    }
    const v = this.s.views;
    if (v[0] > 0) { v[0] *= 1 + n * 0.0004; v[1] *= 1 + n * 0.0002; v[2] *= 1 + n * 0.0001; }
    else this.buzz = (this.buzz || 0) + n;
    if (why) this.chatter(why);
  }
  favor(shared) {
    if (shared && !S.has(this.s, 'style')) return;
    this.favorT = T.favorS; this.hype = 100;
    this.emit('favor', { shared });
    this.feat('favor');
    if (!this.dropGiven || this.time - this.dropGiven > 60) { this.dropGiven = this.time; S.addBox(this.s, { tier: this.r() < 0.3 ? 'gold' : 'silver', kind: 'Benefactor', items: [] }, 'carl', true); this.emit('sponsor'); }
    this.carl.hp = Math.min(this.carl.max, this.carl.hp + this.carl.max * 0.25);
  }
  chatter(k, force) {
    if (!force && (this.time < this.chatT || !S.has(this.s, 'style'))) return;
    this.chatT = this.time + 5 + this.r() * 5;
    this.emit('chat', { text: this.r.pick(CHATTER[k]), k });
  }

  // ------------------------------------------------------------ director
  enterBeat(i, brief = false) {
    if (i >= this.ch.beats.length) return this.endChapter();
    this.bi = i; this.beat = this.ch.beats[i]; this.goal = null; this.focusPt = null; this.buf = null; this.over = null;
    this.snapshot();
    this.emit('beat', { i, b: this.beat });
    if (brief) {
      // the lead-in was heard before: keep its effects and go straight to the objective
      this.ff = true; for (const x of [...(this.beat.start || []), ...(this.beat.pre || [])]) this.pass(x); this.ff = false;
      this.queueL = []; this.after = null; this.line = null; this.emit('snap'); this.beginGoal(); return;
    }
    this.seq(this.beat.start, () => this.seq(this.beat.pre, () => this.beginGoal()));
  }
  stamp() { return { s: S.clone(this.s), x: this.carl.x, z: this.carl.z, yaw: this.carl.yaw, pathI: this.pathI, score: this.chScore, kills: this.s.kills - this.chKills, hype: this.hype, hp: this.carl.hp / this.carl.max, looted: this.looted, time: this.time - this.chStart }; }
  markDone() { this.over = this.stamp(); }
  snapshot() {
    this.snap = { ...this.stamp(), worn: null, set: this.set, lay: this.lay, setN: this.setN, pathI: this.pathI, safe: this.safe, hud: this.hud, dm: this.donutMode, flip: this.flip, riding: this.riding, alarm: this.alarm,
      cat: { x: this.cat.x, z: this.cat.z, y: this.cat.y, fixed: this.cat.fixed },
      npcs: this.ents.filter(e => (e.nid || e.extra) && !e.gone).map(e => ({ ...e })), props: this.props.map(p => ({ ...p })), buffs: { ...this.carl.buffs } };
  }
  /** Play a list of lines and commands, then continue. */
  seq(list, then) {
    this.queueL = list ? [...list] : []; this.after = then;
    if (this.time - (this.setAt ?? -9) < 0.05) this.gatherAll();
    this.pump();
  }
  gatherAll() { for (const x of this.queueL) { if (x[0] === 'set') break; if (x[0] === 'say') this.gather(this.npc(x[1]), true); } }
  pump() {
    while (this.queueL.length) {
      const x = this.queueL.shift();
      if (x[0] === 'say') { this.say(x[1], x[2]); return; }
      if (x[0] === 'card' || (x[0] === 'ach' && this.staged)) {
        if (x[0] === 'ach') { this.staging = true; this.run(x); this.staging = false; }
        for (const e of this.ents) e.talk = false;
        this.line = { who: x[0], title: x[1], text: x[2], box: x[3] || null, t: 0 }; this.setMode('talk'); this.emit('line', { line: this.line }); return;
      }
      this.run(x);
      if (x[0] === 'spawn' && this.time - (this.setAt ?? -9) < 0.05) this.gatherAll();
    }
    this.line = null; const f = this.after; this.after = null; f?.();
  }
  say(who, text) {
    this.line = { who, text, t: 0 }; this.setMode('talk');
    for (const e of this.ents) e.talk = false;
    const sp = who === 'carl' ? this.carl : who === 'donut' ? this.cat : this.npc(who) || this.ents.find(e => e.kind === who && alive(e));
    if (sp?.nid) this.gather(sp, this.time - (this.setAt ?? -9) < 0.05);
    if (sp) { sp.talk = true; this.speaker = sp; if (sp !== this.carl && !sp.chair && !sp.fixed && !sp.pose && !sp.perch) sp.yaw = angleTo(sp, this.carl); if (sp !== this.carl && dist(sp, this.carl) > 0.8 && !this.carl.mv) this.carl.faceTo = angleTo(this.carl, sp); }
    this.emit('line', { line: this.line, e: sp });
  }
  /** Whoever speaks to Carl comes over to talking distance. */
  gather(e, now) {
    if (!e || e.rooted || e.ally || e.chair || e.pose || e.monster || e.hidden || e.y > 0 || (e.dest && !e.coming) || this.lay === 'studio' || this.ride) return;
    const c = this.carl, d = dist(e, c);
    if (d < (this.lay === 'room' ? 3.2 : 3.4) || d > 14 || e.coming) return;
    const a = angleTo(c, e), R = this.lay === 'room' ? 2.3 : 2.5;
    for (const k of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8]) {
      const x = c.x + Math.sin(a + k) * R, z = c.z + Math.cos(a + k) * R;
      if (!walkable(this.L, x, z, 0.6) || behind(this.L, x, z, 0.6) || !clear(this.L, c.x, c.z, x, z) || this.ents.some(o => o !== e && o.nid && !o.gone && Math.hypot((o.dest || o).x - x, (o.dest || o).z - z) < 1.3)) continue;
      if (this.L.blocks.some(b => Math.hypot(b.x - x, b.z - z) < b.r + 0.5)) continue;
      if (now) { e.x = x; e.z = z; e.yaw = angleTo(e, c); } else { e.dest = { x, z }; e.coming = true; e.nav = null; }
      return;
    }
  }
  /** Companions gather in a loose ring while people talk. */
  mingle(e, dt) {
    const c = this.carl; e.speed = 0;
    if (e.ringFor !== this.bi + this.setN * 100) {
      e.ringFor = this.bi + this.setN * 100; e.ring = null;
      const d = dist(e, c);
      if (d < 2.2 || d > 5) {
        const a = c.yaw + [0.7, -0.7, 1.4, -1.4, 0, 2.2][(e.slot || 0) % 6], q = clampIn(this.L, c.x + Math.sin(a) * 3, c.z + Math.cos(a) * 3, 0.6);
        if (dist(q, c) > 1.5) { if (this.time - (this.setAt ?? -9) < 0.05 || d > 8 || d < 1.2) { e.x = q.x; e.z = q.z; e.yaw = angleTo(e, c); } else if (clear(this.L, e.x, e.z, q.x, q.z)) e.ring = q; }
      }
    }
    if (e.ring && this.steer(e, e.ring.x, e.ring.z, 3.5, dt, 0.3)) e.ring = null;
    if (!e.ring) e.yaw = turn(e.yaw, angleTo(e, c), 5 * dt);
  }
  setMode(m) {
    if (m !== 'play') { this.buf = null; if (this.p) { this.p.vx = this.p.vz = 0; this.p.speed = 0; if (this.p.mv && m !== 'menu') this.p.mv = null; } }
    if (this.mode !== m) { this.mode = m; this.emit('mode', { m }); }
  }
  advance() { if (this.mode === 'talk' && this.line) { for (const e of this.ents) e.talk = false; this.pump(); return true; } return false; }
  /** Skip the rest of the current conversation, keeping its effects. */
  skipTalk() {
    if (this.mode !== 'talk') return;
    for (const e of this.ents) e.talk = false;
    const rest = this.queueL; this.queueL = [];
    for (const x of rest) if (x[0] !== 'say' && x[0] !== 'card') this.run(x);
    this.pump();
  }
  finishGoal() {
    const g = this.goal; if (!g || g.done) return;
    g.done = true; this.lastPt = g.pt || this.lastPt; this.focusPt = null;
    // lines the player outran are kept for the aftermath, unless they only make sense mid-fight
    const left = this.staged && !g.skipped && !g.o.live && ['go', 'escort', 'ride', 'fight', 'boss'].includes(g.kind) ? g.barks.filter(talky) : [];
    for (const x of g.barks) if (!talky(x)) this.run(x);
    g.barks = []; g.left = left.length ? left : null;
    for (const t of g.targets || []) if (t.pr?.temp) this.removeProp(t.pr);
    this.cleanupGoal(g);
    this.emit('goaldone', { g });
    this.score(100);
    if (this.ch.n >= 10) this.feat('ch10'); if (this.ch.n >= 28) this.feat('ch27');
    this.markDone(); this.emit('over');
    this.aftermath();
  }
  cleanupGoal(g) {
    for (const e of this.ents) if (e.team === 'foe' && !e.dead) { e.gone = true; this.cancelAtk(e); }
    if (this.chaser) this.chaser.gone = true;
    if (g.kind === 'flee' || g.kind === 'fight') this.alarm = false;
    this.teles = []; this.shots = []; this.zones = []; this.chaser = null; this.shell = null;
    this.wedge = null; this.carl.carry = null; this.carl.sneak = false;
    if (this.p === this.cat) this.unswap();
    if (this.ride) this.endRide();
    for (const d of this.drops) this.collect(d); this.drops = [];
    this.carl.debuffs = {};
  }
  endChapter() {
    this.goal = null; this.line = null;
    const bonus = Math.max(0, 500 - this.chDeaths * 100); this.score(bonus);
    const last = this.ch.n >= CHAPTERS.length;
    if (last) this.s.done = true;

    this.result = { ch: this.ch.n, title: this.ch.title, score: this.chScore, time: this.time - this.chStart, deaths: this.chDeaths, kills: this.s.kills - this.chKills, skipped: this.skipped, last };
    if (!last) this.s.ch = this.ch.n + 1;
    this.setMode('end'); this.emit('end', this.result);
  }
  nextChapter() { if (this.mode === 'end' && !this.result.last) this.startChapter(this.ch.n + 1); }

  fail(why) {
    if (this.mode === 'dead') return;
    this.p.dead = true; this.carl.dead = true; this.s.deaths++; this.chDeaths++; this.why = why; this.deadT = 0;
    this.buf = null; this.setMode('dead'); this.emit('dead', { why });
    this.feat('died'); if (this.s.deaths >= 5) this.feat('died5');
  }
  retry() {
    if (this.mode !== 'dead') return;
    const k = this.snap;
    const extra = this.s.boxes.filter(b => !k.s.boxes.some(o => o.kind === b.kind && o.tier === b.tier) && !b.items.length);
    this.s = this.rewind(); this.s.boxes.push(...extra.slice(0, 2)); k.s = S.clone(this.s);
    if (this.p === this.cat) this.unswap();
    if (this.ride) this.endRide();
    if (k.set !== this.set || k.lay !== this.lay || k.setN !== this.setN) { this.setN = k.setN - 1; this.loadSet(k.set, k.lay); }
    this.ents = [this.carl, this.cat, ...k.npcs.map(e => ({ ...e, id: ++this.uid }))];
    this.props = k.props.map(p => ({ ...p, id: ++this.uid })); this.L.blocks = [...(this.L.trunk ? [this.L.trunk] : this.L.fixed || []), ...this.props.filter(p => p.block).map(p => p.block)];
    this.shots = []; this.teles = []; this.zones = []; this.drops = []; this.shell = null; this.chaser = null; this.wedge = null;
    Object.assign(this.carl, { dead: false, mv: null, cds: {}, debuffs: {}, buffs: { ...k.buffs }, carry: null, inv: 1, max: 0 });
    Object.assign(this.cat, { dead: false, mv: null, cds: {}, down: 0, drag: false, ...k.cat });
    this.refresh(); this.carl.hp = this.carl.max; this.carl.mana = this.carl.maxMana; this.cat.hp = this.cat.max; this.cat.mana = this.cat.maxMana;
    this.looted = k.looted; this.over = null;
    Object.assign(this, { pathI: k.pathI, safe: k.safe, hud: k.hud, donutMode: k.dm, flip: k.flip, riding: k.riding, alarm: k.alarm, hype: this.hype * 0.5 });
    this.carl.x = k.x; this.carl.z = k.z;
    this.emit('reset'); this.emit('snap');
    // skip the lead-in on a retry
    const b = this.beat; for (const x of [...(b.start || []), ...(b.pre || [])]) if (x[0] !== 'say' && x[0] !== 'card') this.run(x);
    this.goal = null; this.beginGoal();
  }

  // ------------------------------------------------------------ objectives
  beginGoal() {
    const b = this.beat, o = b.o || {}, a = b.a || [];
    this.carl.faceTo = null;
    if (this.snap && !this.ff) this.snap.worn = { ...this.s.gear };
    const g = this.goal = { kind: b.t, text: b.goal || '', t: 0, barks: [...(b.mid || [])], barkT: 0.8, o, n: 0, need: o.need, taint: !!o.taint };
    if (o.time) g.limit = o.time;
    g.cues = o.cue !== undefined ? String(o.cue).split(',') : [];
    const play = () => { this.setMode('play'); this.emit('goal', { g }); };
    switch (b.t) {
      case 'talk': case 'show': g.done = true; if (this.ff) return; this.seq(b.post, () => this.enterBeat(this.bi + 1)); return;
      case 'go': case 'flee': {
        g.pt = this.spot(a[0]);
        if (o.cold) { g.limit = o.cold; g.cold = true; }
        if (o.sneak) this.carl.sneak = true;
        if (o.carry) { this.carl.carry = o.carry; const e = this.npc(o.carry); if (e) e.gone = true; }
        if (dist(g.pt, this.p) < 3 && b.t === 'flee') g.pt = this.farPoint();
        if (g.limit) g.limit = Math.max(g.limit, this.pathLen(g.pt) / 4 + 6);
        if (o.chaser) this.spawnChaser(o.chaser, g.pt);
        if (o.mobs) for (const [k, n] of parseWave(o.mobs)) for (let i = 0; i < n; i++) this.spawnFoe(k, this.p.x + this.r.range(-3, 3), this.p.z - 6, { hpK: 0.6 });
        return play();
      }
      case 'survive': g.hold = +a[0]; g.pt = { x: this.p.x, z: this.p.z }; if (o.chaser) this.spawnChaser(o.chaser, null, g.hold); return play();
      case 'escort': {
        let e = this.npc(a[0]) || this.props.find(p => p.name === a[0]);
        if (!e) e = this.spawnNpc(a[0], 'near');
        if (e.block) { this.L.blocks = this.L.blocks.filter(q => q !== e.block); e.block = null; }
        g.who = e; g.pt = this.spot(a[1]); e.pose = null; e.dest = null; return play();
      }
      case 'use': {
        const list = b.tg || [['Look', ['say', 'n', '...']]];
        g.targets = list.map(([label, x], i) => {
          const t = { label, x, done: false };
          const who = a[0] === 'donut' ? this.cat : this.npc(a[0]);
          if (who) { t.e = who; return t; }
          let pr = o.at === 'spread' || a[0] === 'graffiti' ? null : this.props.find(p => p.name === a[0] && !p.temp);
          const q = this.spot(o.at || 'near', i, list.length);
          if (pr && pr.name === 'cart' && o.at === 'end') { pr.x = q.x; pr.z = q.z - 1; if (pr.block) Object.assign(pr.block, { x: pr.x, z: pr.z }); }
          if (!pr) {
            const model = a[0] in USE_PROP ? USE_PROP[a[0]] : a[0];
            const fixed = ['door', 'counter', 'end', 'exit'].includes(o.at) && (a[0] === 'door' || a[0] === 'screen');
            if (model && !fixed) {
              pr = this.addProp(a[0], q.x, q.z, { model, temp: !['cot', 'meal', 'cookies', 'fruit', 'toaster', 'graffiti', 'rubble', 'cage', 'wc', 'corpse', 'spikes'].includes(a[0]), yaw: angleTo(q, this.p) });
              if (a[0] === 'photo') pr.y = (q.y || 1.15);
              // some targets are fixtures of the set itself
              if (this.lay === 'street' || (this.set === 'kitchen' && a[0] === 'toaster') || (this.set === 'greenroom' && a[0] === 'fruit' && i === 2)) pr.model = null;
              else if (this.set === 'greenroom' && a[0] === 'fruit' && i === 1) pr.model = 'treats';
              if (a[0] === 'cot' && (this.lay === 'room' || this.set === 'shelter')) pr.yaw = -Math.PI / 2;
              if (o.at === 'spread' && this.L.fixtures) pr.model = null;
              if (a[0] === 'graffiti') pr.label = label;
              if (a[0] === 'graffiti' && /floor/i.test(g.text)) { pr.model = 'floorspray'; pr.yaw = angleTo(this.p, q); }
              else if (a[0] === 'graffiti' || a[0] === 'wc') {
                const wl = nearestWall(this.L, q.x, q.z, a[0] === 'wc' ? 0.2 : 0.03, this.props.filter(o => o !== pr && o.name === a[0]));
                if (wl) { Object.assign(pr, wl); if (a[0] === 'graffiti') pr.model = 'spray'; } else if (a[0] === 'graffiti') pr.model = 'floorspray';
              }
              if (a[0] === 'corpse') { const c = [...this.ents].reverse().find(e => e.dead && !e.gone); if (c && o.at === 'here') { pr.x = c.x; pr.z = c.z; pr.model = null; } }
            } else pr = this.addProp(a[0], q.x, q.z, { model: null, temp: true });
          }
          t.pr = pr; return t;
        });
        return play();
      }
      case 'do': {
        g.verb = a[0]; g.count = o.n || 1;
        if (o.at) { g.pt = this.spot(o.at); this.focusPt = g.pt; }
        if (DO_LABEL[g.verb]) { g.custom = DO_LABEL[g.verb]; if (g.verb !== 'call') g.pt = null; }
        if (g.verb === 'heal' && this.carl.hp >= this.carl.max) this.carl.hp = this.carl.max * 0.7;
        if (g.verb === 'raise') { const q = this.spot('near'); const c = this.spawnFoe('clurichaun', q.x, q.z); c.dead = true; c.deadT = -20; c.hp = 0; }
        return play();
      }
      case 'fight': {
        g.waves = String(a[0]).split(';').map(parseWave); g.queue = []; g.pt = this.spot(o.at || 'here'); g.spawnT = 0; g.total = g.waves.flat().reduce((s, w) => s + w[1], 0);
        g.hpK = (g.total > 8 ? 0.8 : g.total <= 2 ? 1.5 : 1.15) * (o.tough || 1);
        g.engaged = o.at === 'here' || !o.at || dist(g.pt, this.p) < 10;
        if (o.need === 'jug' && S.count(this.s, 'jug') < 3) S.give(this.s, 'jug', 3);
        this.tookHit = false; return play();
      }
      case 'boss': {
        const q = this.lay === 'arena' ? clampIn(this.L, this.p.x, this.p.z + 11, 4) : this.lay === 'hall2' ? { x: 0, z: clamp(this.p.z + 10, -14, 15) } : this.spot('here');
        if (this.lay === 'hall2' && Math.abs(q.z - this.p.z) < 6) q.z = this.p.z - 10;
        if (a[0] === 'swineball') {
          this.wedge = { x: 0, z: -6 };
          this.addProp('redoubt', 0, -6, { yaw: 0 });
          this.place(0, -1); q.x = 0; q.z = 12;
        }
        g.boss = this.spawnFoe(a[0], q.x, q.z, { start: o.hp || 1, until: o.until || 0, hold: true });
        g.intro = this.quick ? 0.2 : T.introS; this.tookHit = false; g.top = g.boss.hp;
        if (!g.cues.length) g.cues = g.barks.map((_, i) => i / g.barks.length * T.barkBossSpread);
        this.emit('boss', { e: g.boss, def: BOSSES[a[0]] }); this.chatter('boss', true);
        return play();
      }
      case 'play': {
        this.swap(!!o.drag);
        if (a[1] === 'hunt') { g.kind = 'fight'; g.hunt = true; g.waves = String(a[2]).split(';').map(parseWave); g.queue = []; g.pt = this.spot('here'); g.spawnT = 0; g.engaged = true; g.total = g.waves.flat().reduce((s, w) => s + w[1], 0); g.hpK = 0.7 * (o.tough || 1); }
        else { g.kind = 'go'; g.pt = this.spot(a[1]); g.drag = true; g.limit = Math.max(o.time || 30, this.pathLen(g.pt) / 2 + 8); }
        return play();
      }
      case 'ride': this.startRide(a[0], o.len || 400, o.chaser); return play();
      case 'boxes': {
        g.who = o.who || 'carl';
        if (!this.s.boxes.length) S.addBox(this.s, { tier: 'bronze', kind: 'Adventurer', items: [] }, g.who);
        this.s.boxes.sort((x, y) => rank(x) - rank(y));
        g.total = this.s.boxes.length; g.got = []; this.side = null;
        this.setMode('boxes'); this.emit('goal', { g }); return;
      }
      case 'menu': g.tab = a[0]; g.want = o.need ? o.need.split(',') : []; for (const id of g.want) if (!S.count(this.s, id)) S.give(this.s, id); return play();
      case 'ask': g.choices = b.ch; this.setMode('ask'); this.emit('goal', { g }); return;
      case 'craft': {
        const R = RECIPES[a[0]] || RECIPES.jug; g.recipe = R; g.steps = R.steps.length; g.pos = 0; g.dir = 1; g.zone = 0.3 + this.r() * 0.4; g.perfect = 0; g.miss = 0;
        this.setMode('craft'); this.emit('goal', { g }); return;
      }
    }
    if (!this.ff) this.finishGoal();
  }
  farPoint() { let best = this.L.spots.end, bd = -1; for (const k of ['start', 'end', 'mid', 'side']) { const q = this.L.spots[k], d = dist(q, this.p); if (d > bd) { bd = d; best = q; } } return best; }
  pathLen(pt) { let x = this.p.x, z = this.p.z, L = 0; for (let i = 0; i < 12; i++) { const w = route(this.L, x, z, pt.x, pt.z), d = Math.hypot(w.x - x, w.z - z); L += d; x = w.x; z = w.z; if (d < 0.1 || (w.x === pt.x && w.z === pt.z)) break; } return L; }
  goalPoint() {
    const g = this.goal; if (!g || g.done) return null;
    if (g.targets) { let b = null; for (const t of g.targets) if (!t.done) { const o = t.e || t.pr; if (!b || dist(o, this.p) < dist(b, this.p)) b = o; } return b; }
    if (g.who && g.kind === 'escort') return dist(g.who, this.p) > 7 && dist(this.p, g.pt) > dist(g.who, g.pt) ? g.who : g.pt;
    if (g.kind === 'fight' && g.engaged) return null;
    if (g.kind === 'survive') return null;
    return g.pt || null;
  }

  swap(drag) {
    const c = this.cat; this.prevDonut = this.donutMode;
    c.hidden = false; c.fixed = false; c.perch = false; c.y = 0; c.drag = drag; c.hp = c.max; c.mv = null; c.cds = {}; c.dead = false;
    const q = clampIn(this.L, this.carl.x + (drag ? 0 : 1), this.carl.z + (drag ? 1.5 : 0), 0.5); c.x = q.x; c.z = q.z; c.yaw = this.carl.yaw;
    this.donutMode = 'player'; this.p = c; this.donut = null; this.carl.lying = drag; this.emit('swap', { on: true });
  }
  unswap() {
    const c = this.cat; this.p = this.carl; this.donut = c; c.drag = false; c.mv = null; c.vx = c.vz = 0;
    if (this.carl.lying) { this.carl.x = c.x; this.carl.z = c.z; }
    this.carl.lying = false; this.donutMode = 'follow'; this.emit('swap', { on: false });
  }

  spawnChaser(kind, pt, hold) {
    const old = this.npc(kind); if (old) old.gone = true;
    for (const pr of this.props.filter(p => p.name === kind)) this.removeProp(pr);
    let q;
    if (kind === 'dozer' && this.lay === 'entry') { q = { x: 17, z: 39 }; if (this.p.x > 8) this.place(8, 39); }
    else if (old && dist(old, this.p) > 5 && dist(old, this.p) < 20) q = { x: old.x, z: old.z };
    else {
      const a = pt ? angleTo(pt, this.p) : 0; q = null;
      for (const d of [14, 11, 8, 6]) { for (const k of [0, 0.7, -0.7, 1.4, -1.4, 3.14]) { const x = this.p.x + Math.sin(a + k) * d, z = this.p.z + Math.cos(a + k) * d; if (walkable(this.L, x, z, 1)) { q = { x, z }; break; } } if (q) break; }
      q ||= clampIn(this.L, this.p.x, this.p.z - 8, 1);
    }
    const name = { dozer: 'the Murder Dozer', bard: 'the goblin war party', elemental: 'the Rage Elemental' }[kind] || kind;
    this.chaser = this.ent({ kind, look: kind, team: 'chaser', x: q.x, z: q.z, r: kind === 'bard' ? 0.6 : 1.8, name, wait: kind === 'dozer' ? 2.2 : 1.6, hold, monster: true });
    this.chaser.yaw = angleTo(this.chaser, this.p); this.chaser.d0 = dist(this.chaser, this.p);
    if (pt && !hold) this.p.yaw = angleTo(this.p, route(this.L, this.p.x, this.p.z, pt.x, pt.z)); // face the way out
    this.emit('spawn', { e: this.chaser });
  }

  // verbs the story is waiting for
  wants(a) { const g = this.goal; return !!g && !g.done && g.kind === 'do' && g.verb === a; }
  allowSafe(k) { return this.wants(k); }
  storyAct(a) {
    const g = this.goal;
    if (g && g.kind === 'do' && g.custom && (a === 'act' || a === 'light')) { this.customAct(); return 'block'; }
    if (a === 'act') return 'block';
    if (g && g.kind === 'do' && g.verb === a && g.pt && dist(g.pt, this.p) > (a === 'heavy' ? 4 : 16)) { this.refuse('Get closer to the target'); return 'block'; }
    if (g && g.kind === 'boss' && g.intro > 0 && a !== 'roll') return 'block';
    return null;
  }
  customAct() {
    const g = this.goal;
    if (g.pt && dist(g.pt, this.p) > 6) return this.refuse('Get closer');
    if ((g.cd || 0) > this.time) return false;
    g.cd = this.time + 0.5;
    this.emit('anim', { e: this.p, a: g.verb === 'call' ? 'roar' : 'use', dur: 0.7 }); this.emit('sfx', { n: g.verb === 'call' ? 'call' : 'use', e: this.p });
    this.did(g.verb, 1); return true;
  }
  did(a, n) {
    const g = this.goal; if (!g || g.done) return;
    if (g.kind === 'do' && g.verb === a) { g.n++; this.emit('progress', { g }); if (g.n >= g.count) g.finishIn = ['bomb', 'jug', 'missile'].includes(a) ? 0.7 : 0.5; }
  }

  // ---- interaction
  interactable() {
    const g = this.goal, p = this.p;
    if (this.mode !== 'play') return null;
    let best = null, bd = 1e9;
    if (g?.targets && !g.done) for (const t of g.targets) { if (t.done) continue; const o = t.e || t.pr, d = dist(o, p) - (o.block?.r || (this.L.fixed && this.L.fixed.some(b => dist(b, o) < b.r) ? 0.8 : 0)) - (t.pr?.name === 'stairwell' ? 2 : 0) - (behind(this.L, o.x, o.z) ? 1.2 : 0); if (d < T.reachM + (t.e?.y > 1 ? 1 : 0) && d < bd) { bd = d; best = { t, label: t.label, o }; } }
    if (best) return best;
    if (g?.custom && !g.done && (!g.pt || dist(g.pt, p) < 6)) return { custom: true, label: g.custom };
    for (const pr of this.props) if (pr.stash && dist(pr, p) < T.reachM) return { stash: pr, label: 'Open hidden stash', o: pr };
    const free = this.freeBoxes();
    if (free) return { boxes: true, label: `Open bonus loot (${free})` };
    return null;
  }
  interact() {
    const it = this.interactable(); if (!it) return false;
    if (it.custom) return this.customAct();
    if (it.stash) { this.removeProp(it.stash); this.looted = true; const had = this.s.feats.includes('secret'); this.feat('secret'); if (had) S.addBox(this.s, { tier: 'bronze', kind: 'Looter', items: [] }, 'carl', true); S.give(this.s, 'gold', 25); this.emit('loot', { id: 'gold', n: 25 }); this.emit('fx', { n: 'coins', x: it.stash.x, z: it.stash.z }); return true; }
    if (it.boxes) return this.openFree();
    const t = it.t, g = this.goal; t.done = true; g.n++;
    this.p.yaw = angleTo(this.p, it.o); this.lastPt = { x: it.o.x, z: it.o.z };
    this.emit('anim', { e: this.p, a: 'use', dur: 0.8 }); this.emit('sfx', { n: 'use', e: this.p });
    if (t.pr) t.pr.used = true;
    if (t.pr?.temp) this.removeProp(t.pr);
    this.emit('progress', { g });
    this.seq([t.x], () => { if (g.targets.every(q => q.done)) this.finishGoal(); else this.setMode('play'); });
    return true;
  }
  choose(i) {
    const g = this.goal; if (this.mode !== 'ask' || !g.choices[i]) return false;
    const [h] = g.choices[i]; g.done = true; this.chose[this.bi] = i;
    this.addHype(h * T.hypePerChoice * 0.5, h >= 3 ? 'taunt' : null); this.score(h * 60);
    this.emit('chose', { h }); this.markDone(); this.emit('over');
    this.aftermath();
    return true;
  }
  aftermath() {
    const b = this.beat, next = () => this.enterBeat(this.bi + 1);
    if (b.t === 'ask') {
      const c = b.ch[this.chose[this.bi] || 0], said = this.staged && spokenChoice(c);
      return this.seq([...(said ? [['say', said[0], said[1]]] : []), c[2], ...(b.post || [])], next);
    }
    const g = this.goal;
    this.seq(g.left ? [...g.left, ...(b.post || [])] : b.post, next);
  }
  /** Boxes earned by play may be opened in any safe room; the story's own wait for their scene. */
  freeBoxes() { return this.safe && !this.ride && this.p === this.carl && S.has(this.s, 'inventory') && this.goal?.kind !== 'menu' ? this.s.boxes.filter(b => b.x).length : 0; }
  openFree() {
    const n = this.freeBoxes(); if (!n || (this.mode !== 'play' && this.mode !== 'menu')) return false;
    this.side = { kind: 'boxes', total: n, got: [], n: 0 };
    this.s.boxes.sort((x, y) => (y.x ? 1 : 0) - (x.x ? 1 : 0) || rank(x) - rank(y));
    this.setMode('boxes'); this.emit('goal', { g: this.side }); return true;
  }
  get boxGoal() { return this.side || this.goal; }
  get boxesLeft() { return this.side ? this.side.total - this.side.n : this.s.boxes.length; }
  openNext() {
    if (this.mode !== 'boxes' || this.boxesLeft <= 0) return null;
    const g = this.boxGoal, b = this.s.boxes[0]; if (!b) return null;
    const items = S.openBox(this.s, b, this.r); g.n++; g.got.push({ b, items });
    for (const [id] of items) { const it = ITEMS[id]; if (it?.slot && !it.who && !this.s.gear[it.slot] && !b.items.length) S.equip(this.s, id); }
    if (this.s.opened >= 10) this.feat('boxes10');
    this.refresh(); this.emit('box', { b, items, left: this.boxesLeft });
    return { b, items };
  }
  closeBoxes() {
    if (this.mode !== 'boxes') return;
    while (this.openNext());
    if (this.side) { this.side = null; this.setMode('play'); return; }
    this.finishGoal();
  }
  // menus
  openMenu(tab) {
    if (this.mode !== 'play' || this.ride) return false;
    const g = this.goal;
    if (!S.has(this.s, 'menu') && g?.kind !== 'menu') return this.refuse('Finish the tutorial to unlock your menus');
    if (!this.hud && g?.kind !== 'menu') return this.refuse('Your menus are disabled here');
    this.menuTab = g?.kind === 'menu' && !g.done ? g.tab : tab || 'stats';
    this.setMode('menu'); return true;
  }
  menuReady() { const g = this.goal; return !g || g.kind !== 'menu' || g.done || g.want.every(id => S.worn(this.s, id)); }
  closeMenu() {
    if (this.mode !== 'menu') return;
    this.setMode('play');
    if (this.goal?.kind === 'menu' && !this.goal.done && this.menuReady()) this.finishGoal();
  }
  toggleGear(id) { const ok = S.worn(this.s, id) ? S.unequip(this.s, id) : S.count(this.s, id) && S.equip(this.s, id); if (ok) { this.refresh(); this.emit('gear', { id }); } return !!ok; }
  assign(k) { const ok = S.assign(this.s, k); if (ok) this.refresh(); return ok; }
  respec() { for (const k in this.s.pts) this.s.pts[k] = 0; this.refresh(); }
  /** Give up on the current objective and move the story on. */
  skipGoal() {
    const g = this.goal; if (this.mode !== 'play' || !g || g.done) return false;
    for (const id of g.want || []) S.equip(this.s, id);
    this.skipped = g.skipped = true; this.refresh(); this.done(g); return true;
  }

  craftHit() {
    const g = this.goal; if (this.mode !== 'craft') return;
    const d = Math.abs(g.pos - g.zone), w = T.craftWindow / 2 + g.miss * 0.04;
    if (d <= w || this.quick) {
      const perfect = d <= T.craftPerfect / 2; if (perfect) { g.perfect++; this.score(50); }
      g.n++; g.miss = 0; g.zone = 0.2 + this.r() * 0.6;
      this.emit('craft', { ok: true, perfect, n: g.n });
      if (g.n >= g.steps) { if (g.perfect === g.steps) this.feat('craft'); this.addHype(10); this.finishGoal(); }
    } else { g.miss++; this.emit('craft', { ok: false }); }
  }

  // ---- riding
  startRide(kind, len, chaser) {
    this.ride = { kind, len: this.quick ? 120 : len, d: 0, x: 0, v: 8, obs: [], next: 30, boost: 0, heat: 0, chaser, gap: 22, bombs: 0, bombCd: 0, hits: 0, z0: this.carl.z, look: 0, lookCd: 0, fuse: 0 };
    if (chaser && !this.quick) this.lookBack(T.rideLookBackS);
    this.saved = { x: this.carl.x, z: this.carl.z };
    this.emit('ride', { on: true, kind });
  }
  /** Turns the camera on the pursuer for a moment, with the road kept clear meanwhile. */
  lookBack(s) {
    const R = this.ride, to = R.d + Math.max(R.v, T.rideSpeedMps) * s + 28;
    R.look = s; R.lookCd = s + T.rideLookGapS; R.obs = R.obs.filter(o => o.d > to || o.d < R.d - 2); R.next = Math.max(R.next, to);
  }
  endRide() { this.ride = null; this.carl.x = this.saved.x; this.carl.z = this.saved.z; this.carl.yaw = 0; this.carl.speed = 0; this.emit('ride', { on: false }); this.emit('snap'); }
  rideAct(a) {
    const R = this.ride;
    if (a === 'roll' && R.heat < 0.7) { R.boost = 1.2; R.heat += 0.35; this.emit('sfx', { n: 'boost', e: this.p }); return true; }
    if ((a === 'light' || a === 'bomb' || a === 'jug' || a === 'heavy') && R.chaser && R.bombCd <= 0) {
      R.bombCd = 1.6; R.bombs++; R.gap = Math.min(30, R.gap + 7); this.addHype(6, 'big'); this.score(40); R.fuse = T.rideFuseS;
      if (R.lookCd <= 0 && !this.quick && R.len - R.d > 80) this.lookBack(T.rideBlastLookS);
      this.emit('fx', { n: 'dropbomb', x: R.x, z: 0 }); return true;
    }
    return false;
  }
  stepRide(dt) {
    const R = this.ride, i = this.input, g = this.goal;
    R.look -= dt; R.lookCd -= dt;
    if (R.fuse > 0 && (R.fuse -= dt) <= 0) { this.shake(0.3); this.emit('fx', { n: 'blast', x: R.x, z: 0 }); }
    R.boost -= dt; R.bombCd -= dt; R.heat = Math.max(0, R.heat - dt * 0.15);
    const top = R.boost > 0 ? T.rideBoostMps : T.rideSpeedMps * (i.gas < -0.3 ? 0.7 : 1);
    R.v = damp(R.v, top, 1.5, dt); R.d += R.v * dt;
    const steer = R.look > 0 ? clamp(-R.x * 0.3, -0.5, 0.5) : i.steer;
    R.x = clamp(R.x + steer * T.rideSteerMps * dt, -T.rideHalfWidthM, T.rideHalfWidthM); R.lean = damp(R.lean || 0, steer, 8, dt);
    while (R.next < R.d + 90 && R.next < R.len - 20) {
      const lane = this.r.int(5), coin = this.r() < 0.35;
      R.obs.push({ id: ++this.uid, d: R.next, x: (lane - 2) * 2.2, coin, k: this.r.int(3) });
      if (!coin && this.r() < 0.4) R.obs.push({ id: ++this.uid, d: R.next, x: (((lane + 2) % 5) - 2) * 2.2, k: this.r.int(3) });
      R.next += 16 + this.r() * 12;
    }
    for (const o of R.obs) {
      if (o.hit || Math.abs(o.d - R.d) > 1.2 || Math.abs(o.x - R.x) > 1.3) continue;
      o.hit = true;
      if (o.coin) { S.give(this.s, 'gold', 5); this.score(20); this.addHype(2); this.emit('fx', { n: 'coins', x: this.carl.x, z: this.carl.z }); }
      else { R.v *= 0.55; R.hits++; R.gap -= 5; this.shake(0.5); this.emit('fx', { n: 'crash', x: this.carl.x, z: this.carl.z }); this.carl.mercy = 0; this.hurt(this.carl.max * 0.08, null, { why: 'Wiped out on the Copper Chopper' }); if (!this.ride || this.mode !== 'play') return; }
    }
    R.obs = R.obs.filter(o => o.d > R.d - 30);
    if (R.chaser) { if (R.look <= 0) R.gap -= dt * 1.6; if (R.gap < 4) { R.gap = 12; this.hurt(this.carl.max * 0.15, null, { why: 'Caught by the Rage Elemental' }); this.shake(0.6); if (this.mode !== 'play') return; } }
    this.carl.x = R.x; this.carl.z = 0; this.carl.yaw = R.lean * 0.25; this.carl.speed = R.v;
    if (R.d >= R.len) { this.score(Math.max(0, 300 - R.hits * 60)); this.finishGoal(); }
  }

  collect(d) { if (d.gold) { S.give(this.s, 'gold', d.gold); this.emit('coin', { n: d.gold }); } else { S.give(this.s, d.item, 1); this.emit('loot', { id: d.item, n: 1 }); } }

  // ------------------------------------------------------------ frame
  update(dt, input = this.input) {
    this.input = input;
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.slow > 0) { this.slow -= dt; dt *= T.slowMoScale; }
    this.time += dt;
    const g = this.goal;
    if (this.line) this.line.t += dt;
    if (this.mode === 'dead') { this.deadT += dt; return; }
    if (this.mode === 'craft') {
      g.t += dt; g.pos += g.dir * dt / T.craftSweepS * (1 + g.n * 0.12);
      if (g.pos > 1) { g.pos = 1; g.dir = -1; } if (g.pos < 0) { g.pos = 0; g.dir = 1; }
      if (g.limit && (g.limit -= dt) <= 0) { g.limit = 0; g.over = true; this.note('Out of time! You force it together.', 'pink'); this.finishGoal(); }
      return;
    }
    this.stepNpcs(dt);
    if (this.mode === 'talk' && this.carl.faceTo != null) this.carl.yaw = turn(this.carl.yaw, this.carl.faceTo, 6 * dt);
    if (this.mode === 'talk' && !this.ride) for (const e of this.ents) if (e.ally && !e.dead && !e.down && !e.gone) this.mingle(e, dt);
    if (this.mode !== 'play') { if (this.mode === 'talk' && this.donut) this.stepDonut(this.cat, dt); for (const e of this.ents) if (e.dead) { e.deadT += dt; if (e.team === 'foe') this.slide(e, dt); } return; }

    if (this.buf && (this.buf.t -= dt) <= 0) this.buf = null;
    else if (this.buf && this.canAct() && !(this.buf.a === 'roll' && this.p.rollCd > 0)) { const a = this.buf.a; this.buf = null; this.act(a); }
    if (this.mode !== 'play') return;

    // hype
    if (this.favorT > 0) { this.favorT -= dt; this.hype = Math.max(0, this.favorT / T.favorS * 100); }
    else if ((this.hypeIdle += dt) > T.hypeDecayDelayS) { this.hype = Math.max(0, this.hype - T.hypeDecayPerS * dt); if (this.hypeIdle > 25 && this.foes().length) { this.hypeIdle = 10; this.chatter('idle'); } }

    if (this.ride) this.stepRide(dt); else this.stepPlayer(dt);
    if (this.mode !== 'play') return;
    if (this.donut) this.stepDonut(this.cat, dt);
    for (const e of this.ents) {
      if (e.gone) continue;
      if (e.dead) { if (e !== this.carl && e !== this.cat) { e.deadT += dt; if (e.team === 'foe') this.slide(e, dt); if (e.deadT > T.corpseS) e.gone = true; } continue; }
      if (e.team === 'foe') this.stepFoe(e, dt);
      else if (e.ally) this.stepAlly(e, dt);
      else if (e.team === 'chaser') this.stepChaser(e, dt);
      if (this.mode !== 'play') return;
    }
    this.separate();
    this.stepShots(dt);
    if (this.mode !== 'play') return;
    if (this.shell && (this.shell.t -= dt) <= 0) this.shell = null;
    for (const d of this.drops) {
      d.t += dt; const D = dist(d, this.p);
      if (d.t > 0.6 && (D < 6 || d.t > 6)) { const k = Math.min(1, dt * (8 + d.t * 4)); d.x += (this.p.x - d.x) * k; d.z += (this.p.z - d.z) * k; if (D < 0.7) { d.got = true; this.collect(d); } }
    }
    if (this.drops.some(d => d.got)) this.drops = this.drops.filter(d => !d.got);
    if (this.ents.some(e => e.gone)) this.ents = this.ents.filter(e => !e.gone);
    this.stepGoal(dt);
  }
  /** The whole party walks with the train. */
  convoy(dx, dz, sp, yaw) {
    for (const o of this.ents) if ((o.nid && !o.gone && !o.ally) || (o === this.cat && o.fixed)) { moveIn(this.L, o, dx, dz, 0.5); o.speed = sp; o.yaw = yaw; }
  }
  stepNpcs(dt) {
    for (const pr of this.props) if (pr.dest && this.steer(pr, pr.dest.x, pr.dest.z, 6, dt, 0.5)) { this.removeProp(pr); break; } // driven off for good
    for (const e of this.ents) {
      if (!e.nid || e.ally || e.gone) continue;
      e.speed = 0;
      if (e.dest) { if (this.steer(e, e.dest.x, e.dest.z, e.leaving ? 5 : e.coming ? 2.6 : e.monster ? 9 : e.dest && this.lay === 'road' && dist(e, e.dest) > 8 ? 6 : 3.5, dt, 0.3) || (e.walkT = (e.walkT || 0) + dt) > 8) { e.dest = null; e.walkT = 0; e.walkHide = false; e.coming = false; if (e.leaving) e.gone = true; } }
    }
    if (this.mode !== 'play' && this.ents.some(e => e.gone)) this.ents = this.ents.filter(e => !e.gone);
  }
  stepPlayer(dt) {
    const p = this.p, i = this.input;
    p.inv -= dt; p.mercy -= dt; p.rollCd -= dt;
    for (const k in p.cds) if (p.cds[k] > 0) p.cds[k] = Math.max(0, p.cds[k] - dt);
    for (const k in p.buffs) if ((p.buffs[k] -= dt) <= 0) delete p.buffs[k];
    for (const k in p.debuffs) if ((p.debuffs[k] -= dt) <= 0) delete p.debuffs[k];
    if (p.debuffs.poison) { p.ptick = (p.ptick || 0) - dt; if (p.ptick <= 0) { p.ptick = 1; this.hurt(p.max * 0.015, null, { dot: true, why: 'Succumbed to poison' }); if (p.dead) return; } }
    if (!p.debuffs.taint && p.hp < p.max) p.hp = Math.min(p.max, p.hp + p.max * this.D.regen * (this.foes().length ? 0.35 : 2) * dt);
    p.mana = Math.min(p.maxMana, p.mana + dt * (p.cat ? 2 : 0.25 + p.maxMana * 0.03));

    let mx = i.mx, mz = i.mz; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    let top = p.cat ? (p.drag ? T.dragSpeedMps : T.catSpeedMps) : p.carry ? T.carrySpeedMps : p.sneak ? T.sneakSpeedMps : T.runSpeedMps;
    if (this.goal?.o?.swarm) top *= 0.75;
    if (this.favorT > 0) top *= 1.15;
    const mv = p.mv;
    if (mv) {
      mv.t += dt;
      if (mv.kind === 'roll') {
        const k = mv.t / mv.dur, v = T.rollDistM / T.rollS * (1.35 - 0.7 * k);
        p.vx = Math.sin(mv.a) * v; p.vz = Math.cos(mv.a) * v;
        if (mv.t >= mv.dur) { p.mv = null; p.vx *= T.rollCarry; p.vz *= T.rollCarry; }
      } else {
        const v = mv.t < mv.at ? mv.lunge / mv.at : 0;
        p.vx = Math.sin(mv.a) * v + mx * top * 0.15; p.vz = Math.cos(mv.a) * v + mz * top * 0.15;
        if (!mv.hit && mv.t >= mv.at) { mv.hit = true; this.landMelee(mv); }
        if (mv.t >= mv.dur) p.mv = null;
      }
    } else {
      const tx = mx * top, tz = mz * top, dvx = tx - p.vx, dvz = tz - p.vz, dl = Math.hypot(dvx, dvz);
      const rate = top / (m > 0.05 ? T.accelS : T.stopS) * (p.vx * tx + p.vz * tz < 0 ? T.turnAccelFactor : 1), st = rate * dt;
      if (dl <= st) { p.vx = tx; p.vz = tz; } else { p.vx += dvx / dl * st; p.vz += dvz / dl * st; }
      if (m > 0.1) p.yaw = turn(p.yaw, Math.atan2(mx, mz), T.faceRateRadS * dt);
    }
    const ox = p.x, oz = p.z;
    moveIn(this.L, p, p.vx * dt, p.vz * dt, p.r);
    p.speed = mv && mv.kind !== 'roll' ? 0 : Math.hypot(p.x - ox, p.z - oz) / dt;
    if (p.drag) { const c = this.carl, d = dist(c, p); if (d > 1.6) { c.x += (p.x - c.x) / d * (d - 1.6); c.z += (p.z - c.z) / d * (d - 1.6); } c.yaw = angleTo(c, p); }
  }
  separate() {
    const L = this.ents;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.dead || a.gone || a.hidden || a.perch || a.extra || a.y > 2) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (b.dead || b.gone || b.hidden || b.perch || b.extra || b === this.cat && a === this.carl) continue;
        if (a === this.p && b.ally && !b.down) { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = a.r + b.r + 0.2; if (d < m) { const k = (m - d) * 0.3; moveIn(this.L, b, (d > 0.01 ? dx / d : 1) * k, (d > 0.01 ? dz / d : 0) * k, 0.35); } continue; }
        if ((a === this.p && b.team !== 'foe') || (b === this.p && a.team !== 'foe') || a.team === 'chaser' || b.team === 'chaser') continue;
        const dx = b.x - a.x, dz = b.z - a.z, m = a.r + b.r; if (Math.abs(dx) > m || Math.abs(dz) > m) continue;
        const d = Math.hypot(dx, dz) || 0.01; if (d >= m) continue;
        const push = (m - d) * 0.5, ux = dx / d, uz = dz / d;
        const fa = a.team === 'npc' || a.ai === 'turret' || a.ai === 'still' || a.boss ? 0 : 1, fb = b.team === 'npc' || b.ai === 'turret' || b.ai === 'still' || b.boss ? 0 : 1;
        if (fa) moveIn(this.L, a, -ux * push * (fb ? 1 : 2), -uz * push * (fb ? 1 : 2), 0.35);
        if (fb) moveIn(this.L, b, ux * push * (fa ? 1 : 2), uz * push * (fa ? 1 : 2), 0.35);
      }
    }
  }
  stepChaser(e, dt) {
    const p = this.p, g = this.goal; e.speed = 0;
    if (e.hold) { // looms closer over the countdown and never quite arrives
      const k = clamp(g.t / e.hold, 0, 1), want = Math.max(3.5, e.d0 * (1 - k * k));
      if (dist(e, p) > want) this.steer(e, p.x, p.z, 3 + k * 14, dt, want); else e.yaw = turn(e.yaw, angleTo(e, p), 5 * dt);
      return;
    }
    if ((e.wait -= dt) > 0) return;
    const d = dist(e, p), base = (p.carry ? T.carrySpeedMps : T.runSpeedMps);
    const v = base * (d > 18 ? 1.4 : d > 10 ? 1.0 : 0.8);
    this.steer(e, p.x, p.z, v, dt);
    if (d < e.r + 0.5 && !this.god) this.fail(`Caught by ${e.name}`);
  }
  /** How far through a fight the player is, 0..1. */
  progress(g) {
    if (g.boss) { const e = g.boss; return e.dead || e.beaten ? 1 : clamp((g.top - e.hp) / Math.max(1, g.top - e.floor), 0, 1); }
    let hurt = 0; for (const e of this.ents) if (e.wave && alive(e)) hurt += 1 - e.hp / e.max;
    return clamp((g.n + hurt) / Math.max(1, g.total), 0, 1);
  }
  /** Whether the next line's moment has come. */
  cued(g, dt) {
    const c = g.cues[0];
    if (!F.barkCues || c === undefined || c === '' || g.finishIn !== undefined) return true;
    const at = +c;
    if (at >= 0) return this.progress(g) >= at || (at > 0 && (g.cueT = (g.cueT || 0) + dt) > T.barkCueWaitS * 2.5);
    const met = c === 'blast' ? g.blasted : c === 'weak' ? g.exposed : c === 'hit' ? g.struck : c === 'kill' ? g.n > 0 : true;
    return met || (g.cueT = (g.cueT || 0) + dt) > T.barkCueWaitS * (c === 'weak' ? 3 : 1);
  }

  stepGoal(dt) {
    const g = this.goal; if (!g || g.done) return;
    g.t += dt; const p = this.p;
    // fight talk waits for the fight itself and then for its moment
    const brawl = g.kind === 'fight' || g.kind === 'boss', waiting = brawl && (g.kind === 'fight' ? !g.engaged : g.intro > 0);
    if (g.barks.length && (g.barkT -= dt) <= 0 && !waiting && !(this.voiceBusy?.() && talky(g.barks[0])) && (!brawl || this.cued(g, dt))) {
      const x = g.barks.shift(); g.barkT = T.barkGapS; g.cues.shift(); g.cueT = 0;
      const len = this.voiceLen?.(x[0] === 'say' ? x[1] : x[0], x[2]) || 0;
      if (len) g.barkT = Math.max(1.5, len + T.barkPauseS);
      else if (this.staged && talky(x)) g.barkT = Math.max(T.barkGapS, 1.2 + x[2].length / T.readCharsPerS);

      if (len) g.talkUntil = g.t + len;
      if (x[0] === 'say') this.emit('bark', { who: x[1], text: x[2], dur: g.barkT }); else { this.run(x); if (x[0] !== 'card') g.barkT = 0.2; }
    }
    if (g.finishIn !== undefined) {
      g.finishIn -= dt;
      if (g.finishIn <= 0 && (g.finishIn < -T.barkLingerS || !(g.talkUntil - g.t > T.voiceYieldS - 1.5))) this.done(g);
      return;
    }
    if (g.limit && g.t > g.limit) { if (this.god) return this.done(g); return this.fail(g.cold ? 'You froze to death in the Seattle cold' : g.drag ? 'The fire caught up with you' : 'Out of time'); }
    switch (g.kind) {
      case 'go': case 'flee': if (dist(p, g.pt) < T.arriveM + (g.kind === 'flee' ? 0.8 : 0)) this.done(g); break;
      case 'survive': if (g.t >= g.hold) this.done(g); break;
      case 'escort': {
        const e = g.who; e.speed = 0;
        if (dist(e, p) < 9 || dist(p, g.pt) < dist(e, g.pt)) {
          const sp = e.name === 'train' ? 4.5 : 4.2, ox = e.x, oz = e.z, there = this.steer(e, g.pt.x, g.pt.z, sp, dt, 1.5);
          if (e.name === 'train') this.convoy(e.x - ox, e.z - oz, sp, e.yaw);
          if (there) this.done(g);
        }
        break;
      }
      case 'fight': {
        if (!g.engaged) { if (dist(p, g.pt) < 9) { g.engaged = true; g.barkT = Math.max(g.barkT, T.barkFightDelayS); } else break; }
        const live = this.ents.filter(e => e.wave && alive(e)).length;
        g.n = g.total - live - g.queue.length - g.waves.flat().reduce((s, w) => s + w[1], 0);
        if (!g.queue.length && (!live || (g.waves.length && g.waveN > 2 && live <= T.waveOverlap))) {
          if (!g.waves.length) {
            if (p.hp < p.max * 0.15) this.feat('close');
            g.finishIn = this.quick ? 0.1 : 0.9; break;
          }
          const w = g.waves.shift(); g.waveN = 0; for (const [k, n] of w) for (let i = 0; i < n; i++) { g.queue.push(k); g.waveN++; }
          g.center = dist(p, g.pt) < 12 ? g.pt : { x: p.x, z: p.z }; this.emit('wave', { left: g.waves.length });
        }
        if (g.queue.length && live < T.maxAlive && (g.spawnT -= dt) <= 0) {
          g.spawnT = T.spawnGapS; const k = g.queue.shift();
          let q = null;
          for (let t = 0; t < 12 && !q; t++) { const a = this.r() * 6.283, r = 4 + this.r() * 5, x = g.center.x + Math.sin(a) * r, z = g.center.z + Math.cos(a) * r; if (walkable(this.L, x, z, 0.8) && Math.hypot(x - p.x, z - p.z) > 4) q = { x, z }; }
          q ||= clampIn(this.L, g.center.x, g.center.z, 0.8);
          this.spawnFoe(k, q.x, q.z, { wave: true, hpK: g.hpK, dmgK: g.hunt ? 0.5 : 1 });
        }
        break;
      }
      case 'boss': {
        const e = g.boss;
        if (g.intro > 0) { if ((g.intro -= dt) <= 0) { e.hold = false; g.barkT = Math.max(g.barkT, T.barkFightDelayS); this.emit('fight', { e }); } break; }
        if (e.dead || e.beaten) { if (!this.tookHit) this.feat('flawless'); if (e.beaten) { this.slowMo(); for (const f of this.foes()) if (f.add) { f.dead = true; f.deadT = 0; } this.teles = []; } g.finishIn = this.quick ? 0.1 : 1.6; }
        break;
      }
    }
  }
  done(g) {
    this.finishGoal();
  }
  skipIntro() { if (this.goal?.kind === 'boss' && this.goal.intro > 0.05) this.goal.intro = 0.05; }
  get y() { return groundY(this.L, this.p.x, this.p.z); }
}
Object.assign(Game.prototype, Combat);
const rank = b => ['bronze', 'silver', 'gold', 'platinum', 'legendary', 'celestial'].indexOf(b.tier);
const talky = x => x[0] === 'say' || x[0] === 'card';
export const parseWave = s => s.split(',').map(w => { const [k, n] = w.split(':'); return [k, +(n || 1)]; }).filter(w => MOBS[w[0]]);
