// Runs one chapter: walks its beats, stages each in the world and reports progress.
import { T, F } from './tuning.js';
import { FOES, arcOf } from './data.js';
import { World, noInput } from './sim.js';
import { makeLayout, spot, around, confine, free, ENVS } from './layout.js';
import { siteFor, settle } from './site.js';
import { derive, beatsFor } from './rpg.js';
import { plainClothes, speechSec, headcount, listed, hosts, crowdOf, landmark, escortKind, chaseKind, quarry, hazardFor, isDash, canSee, route, lengthOf, along, clearOf, area, company, heading, drill, relief } from './route.js';
import { companionFor, lookCtx } from './looks.js';
import { present } from './stage.js';
import { token, workbench, craftLook } from './craft.js';
import { clamp, dist, yawTo, angDiff, rng, turnTo } from './util.js';

export const COMBAT = new Set(['fight', 'duel', 'boss', 'defend', 'command']);
const BARK = new Set(['explore', 'gather', 'escape', 'chase', 'fly', 'bridge', 'escort', 'search', 'stealth']);
const HURRY = new Set(['escape', 'chase', 'survive']);
const spoken = L => (L || []).filter(l => l && l[1]);
const AT_NPC = new Set(['talk', 'debate']);
const AT_SPOT = new Set(['craft', 'oath', 'resolve']);
// Which minigame each craft uses.
export const GAMES = { heal: 'hold', fabrial: 'seq', sketch: 'trace', study: 'seq', trade: 'timing', rhythm: 'timing', cook: 'hold', train: 'spar', soulcast: 'hold', lightweave: 'trace', scheme: 'seq', sail: 'timing', build: 'timing' };
const HAZ = { lunge: '#ff5030', arrows: '#ffb080', storm: '#a0c0ff', flood: '#60b0ff', fire: '#ff7020', lightning: '#ff4050', rubble: '#c0a080', voidlight: '#b060ff' };

/** The scene a beat is actually staged in. */
export function stageEnv(b, ch) {
  let env = ENVS[b.env] ? b.env : ENVS[ch.env] ? ch.env : 'plains';
  if (env === 'sky' && b.type !== 'fly') env = b.type === 'resolve' || b.type === 'oath' ? 'vision' : COMBAT.has(b.type) || ['chase', 'escape', 'survive'].includes(b.type) ? 'plains' : 'tower';
  if (b.type === 'bridge' && !['plains', 'battlefield'].includes(env)) env = 'plains';
  if (b.type === 'fly' && !ENVS[env].out) env = 'sky';
  if (COMBAT.has(b.type) && b.foe && FOES[b.foe]?.ai === 'giant' && (!ENVS[env].out || ENVS[env].corridor) && env !== 'depths' && env !== 'chasm') env = 'battlefield';
  return env;
}

export class Mission {
  constructor(ch, C, save, o = {}) {
    this.ch = ch; this.C = C; this.save = save; this.o = o; this.at = C.at[ch.id] ?? 0;
    this.beats = beatsFor(ch, o.arc); this.R = rng(ch.id);
    this.i = -1; this.phase = 'start'; this.ui = null; this.events = []; this.time = 0; this.deaths = 0; this.fails = 0;
    this.stats = { kills: 0, perfects: 0, xp: 0, coins: 0, found: [], tones: [], wrong: 0, taken: 0 };
    this.tonics = Math.max(save.tonics, 2); this.sworn = {}; this.quick = !!o.quick;
    this.found = new Set(); this.cast = Object.fromEntries((ch.cast || []).map(c => [c.name, c]));
    if (o.from > 0 && o.from < this.beats.length) this.i = o.from - 1;
    const r = o.resume && Number.isInteger(o.resume.beat) && o.resume.beat >= 0 && o.resume.beat < this.beats.length ? o.resume : null;
    if (r) this.restore(r); else for (let k = 0; k <= this.i; k++) this.grant(this.beats[k]);
    this.next();
    if (r) this.replay(r);
  }

  // ------------------------------------------------------------ resuming
  grant(b) { if (b.type === 'oath') { const h = arcOf(b.pov); this.sworn[h] = Math.max(this.sworn[h] || 0, this.C.idealAt(h, this.at, true) || b.ideal); } }
  restore(r) {
    this.i = r.beat - 1; const s = r.stats || {}, n = v => (Number.isFinite(v) && v > 0 ? Math.min(v, 1e5) : 0), D = (this.ch.details || []).length;
    for (const k of ['kills', 'perfects', 'xp', 'coins', 'wrong', 'taken', 'skipped']) if (s[k] !== undefined) this.stats[k] = n(s[k]);
    this.stats.tones = (Array.isArray(s.tones) ? s.tones : []).filter(t => typeof t === 'string').slice(0, 40);
    this.stats.found = [...new Set((Array.isArray(r.found) ? r.found : []).filter(k => Number.isInteger(k) && k >= 0 && k < D))];
    this.found = new Set(this.stats.found); this.stats.xp += n(r.lore);
    if (Number.isInteger(r.tonics)) this.tonics = clamp(r.tonics, 0, 9);
    for (let k = 0; k < r.beat; k++) this.grant(this.beats[k]);
    this.back = r;
  }
  /** Everything needed to pick this chapter up again. */
  snapshot() {
    const b = this.beat, g = this.g, u = this.ui, p = this.w.p; if (!b || !g || this.phase === 'done') return null;
    const s = { beat: this.i, stats: this.mark.stats, found: [...this.found], lore: (this.found.size - this.mark.stats.found.length) * T.xpDetail, tonics: this.mark.tonics, pos: this.mark.pos, hp: this.mark.hp };
    const line = u?.kind === 'lines' ? Math.max(0, u.i - (u.lead || 0)) : 0, at = [+p.x.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2)];
    if (g.stage === 'after') Object.assign(s, { stage: 'after', line, stats: this.mark2, lore: 0, at });
    else if (g.stage === 'intro') Object.assign(s, { stage: 'intro', line, at });
    else if (g.stage === 'main') {
      if (b.type === 'talk') Object.assign(s, { stage: 'main', line, pick: g.pick ?? -1, at });
      else if (b.type === 'debate') Object.assign(s, { stage: 'main', round: g.round, score: g.score, at });
      else if (g.stepN !== undefined) Object.assign(s, { stage: 'main', step: g.stepN, at });
      else if (b.type === 'oath') Object.assign(s, { stage: 'main', at });
      else if (b.type === 'search') Object.assign(s, { stage: 'main', got: g.items.filter(i => i.got).map(i => i.k), at });
    } else if (this.phase === 'go') s.walk = at;
    return s;
  }
  replay(r) {
    const b = this.beat, g = this.g, p = this.w.p, int = (v, hi) => (Number.isInteger(v) ? clamp(v, 0, hi) : 0);
    const put = a => { if (Array.isArray(a) && a.length === 3 && a.every(Number.isFinite)) { p.x = a[0]; p.z = a[1]; p.yaw = a[2]; confine(this.w.L, p); } };
    const seek = () => { if (this.ui?.kind === 'lines') this.ui.i = int(r.line, this.ui.lines.length - 1); };
    if (!r.stage) { if (this.phase === 'go') put(r.walk); return; }
    if (g.at && g.at !== g.npc) put(r.at); else if (g.npc) { put(r.at); if (dist(g.npc, p) > 3) Object.assign(g.npc, around(this.w.L, this.R, p, 1.8, 2.4)); }
    if (r.stage === 'intro') { if (this.phase === 'go') this.intro(); if (g.stage === 'intro') seek(); return; }
    g.marks = []; if (g.npc) this.face(g.npc);
    if (r.stage === 'after') {
      this.grant(b); if ((this.sworn[this.hero] || 0) > this.w.S.ideal) this.spawnHero(this.w.p);
      if (r.stats) for (const k of ['kills', 'perfects', 'coins', 'wrong', 'taken']) this.stats[k] = Number.isFinite(r.stats[k]) ? clamp(r.stats[k], 0, 1e5) : 0;
      this.ui = null; this.finish(true); seek(); return;
    }
    if (r.stage !== 'main') return;
    this.ui = null; this.start();
    if (b.type === 'talk' && this.ui?.kind === 'choice' && b.choices[r.pick]) { this.act('pick', r.pick); seek(); }
    else if (b.type === 'debate') { g.round = int(r.round, b.rounds.length); g.score = int(r.score, g.round); this.round(); }
    else if (b.type === 'resolve') { g.stepN = int(r.step, b.steps.length); this.resolveStep(); }
    else if (g.steps) { g.stepN = int(r.step, g.steps.length); this.mini(); }
    else if (b.type === 'search' && Array.isArray(r.got)) { for (const i of g.items) if (r.got.includes(i.k) && !i.got) { i.got = true; g.left--; } this.markItems(); if (!g.left) this.finish(); }
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  get beat() { return this.beats[this.i]; }
  get hero() { return arcOf(this.beat?.pov || this.ch.pov); }

  // ------------------------------------------------------------ staging
  scene(env, mood) {
    env = stageEnv(this.beat, this.ch);
    const variant = this.at % 3, site = siteFor(env, this.ch.place, this.beat.obj);
    if (!this.w || this.w.L.env !== env || (env === 'sky' && this.w.L.site?.kind !== site.kind)) {
      const old = this.w?.p;
      this.w = new World(settle(makeLayout(env, variant), site), { seed: this.at * 31 + this.i, diff: this.o.diff ?? 1 });
      this.npcs = {}; this.placeDetails();
      this.env = env; this.mood = mood; this.spawnHero(old); this.emit('scene', { env, mood });
    } else if (mood !== this.mood) { this.mood = mood; this.emit('mood', { mood }); }
  }
  placeDetails() {
    // Each detail lives in the scene of the beat nearest its position in the chapter.
    const D = this.ch.details || [], env = this.w.L.env, R = rng(this.ch.id + env);
    if (!this.homes) this.homes = D.map((d, k) => stageEnv(this.beats[Math.min(this.beats.length - 1, Math.floor((k / D.length) * this.beats.length))], this.ch));
    this.details = [];
    D.forEach((d, k) => {
      if (this.found.has(k) || this.homes[k] !== env) return;
      const s = spot(this.w.L, R, this.w.L.start, R.range(6, 26), 2);
      this.details.push({ k, ...d, prop: token(d.prop, d.title, env), x: s.x, z: s.z });
    });
  }
  spawnHero(old) {
    const b = this.beat, hero = this.hero, ideal = Math.max(this.C.idealAt(hero, this.at), this.sworn[hero] || 0);
    const S = derive(this.save, this.C, hero, this.at, { ideal, pov: b.pov });
    // Foes track the hero's real strength, keeping most but not all of the reward for growing stronger.
    const w = this.w; w.scale = Math.max(1, ((S.dmg * 0.65 + S.power * 0.35) / 1.15) ** 0.9); w.dscale = Math.max(1, (S.hp / 125) ** 0.9);
    const pos = w.p ? { x: w.p.x, z: w.p.z, yaw: w.p.yaw } : {};
    if (w.p) w.actors = w.actors.filter(a => a !== w.p);
    const p = w.setPlayer(S, { ...pos, tonics: this.tonics, pov: b.pov, heroId: hero });
    if (old && old.pov === b.pov) p.hp = clamp((old.hp / old.maxHp) * p.maxHp, p.maxHp * 0.6, p.maxHp);
    const r = this.back; this.back = null;
    if (r) { if (Array.isArray(r.pos) && r.pos.length === 3 && r.pos.every(Number.isFinite)) { [p.x, p.z, p.yaw] = r.pos; confine(w.L, p); } if (r.hp > 0) p.hp = clamp(r.hp, 0.6, 1) * p.maxHp; }
    this.who = b.pov; this.emit('hero', { pov: b.pov, hero });
  }
  npc(name, near, far = 12) {
    if (!name) return null;
    let n = this.npcs[name];
    if (n && !n.dead && this.w.actors.includes(n)) { if (near && dist(n, near) > 30) Object.assign(n, around(this.w.L, this.R, near, 3, 5)); return n; }
    const c = this.cast[name] || { name, look: 'commoner_m' }, s = near ? spot(this.w.L, this.R, near, far) : around(this.w.L, this.R, this.w.p, 3, 6);
    const small = ['spren_f', 'spren_m', 'cryptic', 'wisp', 'creature'].includes(c.look);
    n = this.npcs[name] = this.w.actor({ name, look: c.look, note: c.note, x: s.x, z: s.z, team: 2, npc: true, fixed: true, ghost: small, small, yaw: this.R.range(0, 6.28) });
    return n;
  }
  clearStage() {
    const w = this.w; w.actors = w.actors.filter(a => a === w.p || (a.npc && !a.temp)); w.zones = []; w.shots = []; w.peace = false;
    for (const a of w.actors) if (a.npc) { a.pose = null; a.mode = undefined; a.vx = a.vz = 0; a.y = 0; a.aloft = false; a.ghost = a.small; }
    w.p.pace = 0; w.p.riposte = 0;
    for (const k in this.npcs) if (!w.actors.includes(this.npcs[k])) delete this.npcs[k];
    const p = w.p; if (p.mode === 'fly') { p.y = 0; confine(w.L, p, 1); } p.mode = 'ground'; p.flyTo = undefined; p.locked = false; p.vx = p.vz = 0; w.state(p, 'idle'); p.dodgeT = 0; p.queued = null; p.blocking = false;
  }

  // ------------------------------------------------------------ flow
  next() {
    if (this.w) { this.tonics = this.w.p.tonics; this.clearStage(); }
    this.i++; this.g = null; this.ui = null;
    if (this.i >= this.beats.length) { this.phase = 'done'; this.stats.xp += T.xpChapter; this.stats.coins += Math.round(T.spheresChapter * this.w.S.greed); this.emit('complete'); return; }
    this.begin();
  }
  begin() {
    const b = this.beat, env = b.env || this.ch.env, mood = b.mood || this.ch.mood;
    this.scene(env, mood);
    if (this.who !== b.pov) { for (const k in this.npcs) if (k === b.pov) { this.w.actors = this.w.actors.filter(a => a !== this.npcs[k]); delete this.npcs[k]; } this.spawnHero(null); }
    else if ((this.sworn[this.hero] || 0) > this.w.S.ideal) this.spawnHero(this.w.p);
    const w = this.w, p = w.p; w.calm = !COMBAT.has(b.type) && b.type !== 'survive'; w.adapt = F.adapt ? Math.min(T.adaptMax, this.fails * T.adaptStep) : 0;
    p.wind = w.S.tal.wind; p.cds = [0, 0, 0]; p.light = p.maxLight;
    this.g = { t: 0, marks: [], idle: 0 }; this.idleT = 0;
    this.mark = { stats: this.copyStats(), tonics: p.tonics, pos: [+p.x.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2)], hp: +(p.hp / p.maxHp).toFixed(2) };
    // keep at most a few bystanders
    const names = Object.keys(this.npcs); while (names.length > 5) { const k = names.shift(); if (k !== b.npc) { w.actors = w.actors.filter(a => a !== this.npcs[k]); delete this.npcs[k]; } }
    this.emit('beat', { i: this.i, beat: b });
    const small = Math.min(w.L.hx, w.L.hz) < 14;
    if (AT_NPC.has(b.type) || AT_SPOT.has(b.type)) {
      const comp = b.npc && ['spren_f', 'spren_m', 'cryptic', 'wisp'].includes(this.cast[b.npc]?.look);
      if (b.type === 'oath' || b.type === 'resolve' || comp) {
        // companions and inner moments happen where you stand
        if (b.npc) { const n = this.npc(b.npc); if (dist(n, p) > 6 || comp) Object.assign(n, around(w.L, this.R, p, 1.8, 2.6)); this.g.npc = n; }
        this.g.at = { x: p.x, z: p.z }; return this.intro();
      }
      if (AT_NPC.has(b.type) || (b.npc && b.type === 'craft')) {
        this.g.npc = this.npc(b.npc, p, small ? 7 : 14); this.g.at = this.g.npc;
        if (b.type === 'craft' && !this.g.npc.small && craftLook(b, w.L.env, true).patient) this.g.npc.pose = 'down';
      } else { this.g.at = spot(w.L, this.R, p, small ? 6 : 12); this.g.prop = workbench(b, w.L.env); }
      this.g.marks = [{ x: this.g.at.x, z: this.g.at.z, label: b.npc || b.obj, kind: 'goal' }];
      this.phase = 'go'; return;
    }
    this.intro();
  }
  say(lines, then, bark = false) {
    lines = (lines || []).filter(l => l && l[1]);
    if (!lines.length) return then();
    if (bark) { this.emit('bark', { lines }); return then(); }
    const owed = this.owed(); this.ui = { kind: 'lines', lines: owed.length ? [...owed, ...lines] : lines, i: 0, lead: owed.length }; this.after = then; this.phase = 'talk';
  }
  /** Lines still waiting to be heard from the road, so that a conversation does not swallow them. */
  owed() { const L = this.o.owed?.(this); return Array.isArray(L) ? spoken(L).slice(-T.owedMax) : []; }
  /** Says whatever is owed before going on. */
  settle(then) { const owed = this.owed(); if (!owed.length) return then(); this.ui = { kind: 'lines', lines: owed, i: 0, lead: owed.length }; this.after = then; this.phase = 'talk'; }
  intro() {
    const b = this.beat; this.g.marks = []; this.g.stage = 'intro';
    if (this.g.npc) this.face(this.g.npc); else if (this.g.prop && dist(this.w.p, this.g.at) > 0.3) this.w.p.yaw = yawTo(this.w.p, this.g.at);
    const bark = this.barked(b);
    const modal = !BARK.has(b.type) && !spoken(b.lines).length;
    if (modal) this.settle(() => this.start()); else this.say(b.lines, () => this.start(), bark);
  }
  /** Whether a beat's opening lines are spoken on the move. */
  barked(b) { return BARK.has(b.type) && (b.lines?.length || 0) <= (F.routes && !this.quick && ['explore', 'escort'].includes(b.type) ? 5 : 3); }
  face(n) { const p = this.w.p; if (dist(n, p) > 0.1) { n.yaw = yawTo(n, p); p.yaw = yawTo(p, n); } }
  copyStats() { return { ...this.stats, found: [...this.stats.found], tones: [...this.stats.tones] }; }
  finish(again) {
    const b = this.beat; if (this.phase === 'outroDone') return;
    if (!again) this.stats.xp += T.xpBeat;
    this.g.stage = 'after'; this.mark2 = this.copyStats(); this.fails = 0; this.ui = null; this.g.marks = [];
    this.w.zones = []; this.w.shots = []; this.w.peace = true;
    for (const a of this.w.actors) if (a.team === 1 && !a.dead) { a.dead = true; a.gone = true; a.deadT = 9; }
    this.w.p.pace = 0;
    if (!again) this.emit('beatDone', { i: this.i, beat: b });
    const p = this.w.p; if (p.mode !== 'fly') { p.vx = p.vz = 0; }
    const nb = this.beats[this.i + 1], on = () => { this.phase = 'outroDone'; this.next(); };
    // Whatever is still unheard is said here before the scene or the point of view changes.
    const leave = !nb || (!!this.o.owed && (nb.pov !== b.pov || stageEnv(nb, this.ch) !== this.w.L.env));
    if (leave && !spoken(b.after).length) return this.settle(on);
    this.say(b.after, on, BARK.has(b.type) && (b.after?.length || 0) <= 1 && !leave);
  }
  fail(why) { if (this.phase !== 'play') return; this.phase = 'failed'; this.why = why; this.deaths++; this.fails++; this.failT = 0; this.emit('failed', { why }); }
  retry() {
    const w = this.w; this.tonics = Math.max(this.tonics, 2, w.p.tonics); w.p.dead = false; this.clearStage();
    this.spawnHero(null); if (this.g?.from) Object.assign(w.p, this.g.from);
    this.ui = null; const keepFails = this.fails; this.begin(); this.fails = keepFails;
    if (this.phase === 'talk') { this.ui = null; this.start(); }
  }
  skip() { if (this.phase === 'done') return; if (this.phase === 'failed') { this.w.p.dead = false; this.spawnHero(null); } this.ui = null; if (this.beat.type === 'oath') this.swear(); this.stats.skipped = (this.stats.skipped || 0) + 1; this.next(); }

  // ------------------------------------------------------------ beats
  start() {
    const b = this.beat, w = this.w, p = w.p, g = this.g, R = this.R, L = w.L; this.phase = 'play'; this.ui = null; g.t = 0; g.stage = 'main'; g.from = { x: p.x, z: p.z };
    const far = clamp(Math.max(L.hx, L.hz) * T.travelMul, 14, 48) * (this.quick ? 0.3 : 1);
    const q = this.quick ? 0.35 : 1;
    switch (b.type) {
      case 'talk':
        if (b.choices?.length) { this.ui = { kind: 'choice', who: b.npc, options: b.choices }; this.phase = 'talk'; } else this.finish();
        return;
      case 'debate': g.round = 0; g.score = 0; return this.round();
      case 'explore': {
        const talk = this.barked(b) ? speechSec(b.lines) : 0;
        this.way(this.road(far, clamp(talk * 0.8, T.routeMinSec, T.routeMaxSec) * T.runSpeed * 0.85), b.target);
        if (!this.long) { if (b.npc) { g.npc = this.npc(b.npc); this.join(g.npc); } this.arrive(b.target); break; }
        const co = this.gather();
        if (co.guide) { g.npc = this.npc(co.guide); this.join(g.npc); this.guide(g.npc); }
        if (co.band) { this.band(co.band, b.obj, co.guide || co.with.length ? 2 : 3); if (!g.npc && /^(follow|tail)\b/i.test(b.obj)) this.guide(g.party[0]); }
        this.arrive(b.target, null, co); break;
      }
      case 'escort': {
        const kind = g.how = escortKind(b), talk = this.barked(b) ? speechSec(b.lines) : 0, hauls = kind === 'haul';
        const pace = !this.long ? T.runSpeed : kind === 'help' ? T.runSpeed * T.helpSpeedMult : hauls ? T.haulSpeed : kind === 'follow' ? T.guideSpeed : T.runSpeed * 0.85;
        const own = !b.npc && (kind === 'lead' || hauls || kind === 'carry');
        const to = b.target || (this.long ? heading(b.obj) : '');
        const label = to && !(own && ((crowdOf(to) || hosts(to, this.cast).length) || kind === 'carry' && !landmark(to, !!L.def.out, L.env) || /wagon|cart/i.test(to))) ? to : 'Destination';
        this.way(this.road(far, clamp(talk * 0.8, T.routeMinSec + 2, T.routeMaxSec) * pace), label);
        const co = this.long ? company(b, b.pov, this.cast) : { with: [], meet: [] };
        if (b.npc) { g.npc = this.npc(b.npc); this.join(g.npc); for (const n of co.with) if (n !== b.npc) this.join(this.npc(n)); }
        else {
          const named = own && kind === 'lead' ? hosts(b.target, this.cast).filter(h => !h.extra) : [];
          const crowd = crowdOf(b.obj)?.length ? crowdOf(b.obj) : crowdOf(b.target);
          if (named.length) { g.npc = this.npc(named[0].name); this.join(g.npc); for (const h of named.slice(1)) this.join(this.npc(h.name)); }
          else if (kind === 'lead' && this.long && crowd?.length) { this.band(crowd, b.obj, 3); g.npc = g.party[0]; }
          else { g.npc = w.actor({ name: b.target, look: 'commoner_m', team: 2, npc: true, temp: true, fixed: true, hidden: true, ghost: true, ...around(L, R, p, 2, 3) }); g.carry = (!hauls && kind !== 'boat') || !this.long; }
        }
        if (this.long) {
          if (b.npc && kind === 'lead' && co.band) this.band(co.band, b.obj, 2);
          if (kind === 'follow' && g.npc) this.guide(g.npc);
          if (kind === 'help') { p.pace = pace; if (g.follow) g.follow.gap = 1.3; }
          if (hauls) { const c = along(p, g.route, 5); g.cart = { x: c.x, z: c.z, yaw: c.yaw, d: 5, len: lengthOf(p, g.route) }; g.marks = [{ ref: g.cart, label: g.label, kind: 'goal' }]; }
        }
        if (label !== 'Destination' || co.meet.length) this.arrive(label !== 'Destination' ? to : '', null, co); break;
      }
      case 'search': g.items = b.items.map((it, k) => ({ ...it, prop: token(it.prop, it.name, L.env, true), k, ...spot(L, R, p, (10 + k * 8) * (this.quick ? 0.4 : 1) + 2, 2) })); g.left = g.items.length; this.markItems(); if (this.long && !/^find\b/i.test(b.obj)) this.gather(); break;
      case 'gather': {
        const n = this.quick ? 2 : b.count; const c = spot(L, R, p, far * 0.6);
        // strung out along a way, so that gathering leads somewhere
        const trail = this.long ? route(L, R, p, clamp(n * 9, 24, 60), { leg: 20 }) : null, len = trail && lengthOf(p, trail);
        const look = token(b.prop, b.item, L.env, true);
        g.items = Array.from({ length: n }, (_, k) => ({ k, name: b.item, prop: look, ...(trail ? around(L, R, along(p, trail, (len * (k + 1)) / n), 0.5, 3.5) : around(L, R, c, 2, 10)) })); g.left = n; this.markItems(); if (this.long && !/^(bring|collect)\b/i.test(b.obj)) this.gather(); break;
      }
      case 'fight': {
        const n = clamp(Math.round(b.count * q), 1, 8), o = { haste: 0.75, dmgMul: 1.2 * clamp((10 / (FOES[b.foe]?.dmg || 10)) ** 0.5, 0.75, 1.3), hpMul: T.foeHp * clamp(1.6 - n * 0.12, 0.7, 1.5) * clamp((55 / (FOES[b.foe]?.hp || 55)) ** 0.6, 0.3, 1.4) };
        // a large host comes on in two bodies
        const more = this.long && n >= 6 && FOES[b.foe]?.ai !== 'giant' ? Math.round(n * 0.5) : 0;
        this.spawnFoes(b.foe, b.foeName, n - (more ? 2 : 0), o); if (more) g.more = { n: more, o, at: Math.ceil((n - 2) * T.reinforceAt) };
        this.spawnAllies(b.allies || 0); break;
      }
      case 'duel': case 'boss': {
        const D = FOES[b.foe] || FOES.soldier, giant = D.ai === 'giant', boss = b.type === 'boss';
        const target = (boss ? T.bossHp : T.duelHp) * (giant ? 1.15 : 1) * q * (b.outcome === 'lose' || b.outcome === 'draw' ? 0.8 : 1);
        const floor = b.outcome === 'lose' ? 0.45 : b.outcome === 'draw' ? 0.3 : 0;
        const [f] = this.spawnFoes(b.foe, b.foeName, 1, { hpMul: target / D.hp, dmgMul: (13 / D.dmg) * (boss ? 1.05 : 1.1), boss: true, elite: true, floor, keep: true, champion: boss, mundane: b.foe === 'thug' || b.foe === 'soldier' || b.foeName === 'Tyn' });
        g.boss = f; g.furyAt = floor + (1 - floor) * T.furyAt; this.spawnAllies(b.allies || 0); if (this.npcs[b.foeName]) this.hide(b.foeName); if (b.npc) this.hide(b.npc); break;
      }
      case 'defend': {
        const s = spot(L, R, p, 8), who = hosts(b.target, this.cast), one = who[0];
        const low = /fallen|wounded|collaps|over fallen/i.test(b.obj + ' ' + b.target) || b.pov === 'Syl';
        const pose = low ? 'down' : /finishes/i.test(b.obj) ? 'channel' : one?.look === 'child' || /protect|keep .* away/i.test(b.obj) ? 'crouch' : 'guard';
        const poseOf = h => (pose === 'guard' && (h.look === 'child' || /sailors/i.test(b.target)) ? 'crouch' : pose);
        const look = one ? { name: one.name, look: one.look, note: one.note, pose: poseOf(one), person: true, extra: one.extra } : { name: b.target, look: 'ward', model: /fabrial/i.test(b.target) ? 'fabrial' : undefined };
        if (one) this.hide(one.name);
        g.ward = w.actor({ team: 0, objective: true, fixed: true, x: s.x, z: s.z, hp: T.defendHp * w.scale, maxHp: T.defendHp * w.scale, r: 1, yaw: yawTo(s, p), ...look });
        who.slice(1).forEach((h, i) => { if (!h.extra) this.hide(h.name); w.actor({ team: 2, npc: true, temp: true, fixed: true, ghost: true, name: h.name, look: h.look, note: h.note, pose: poseOf(h), extra: h.extra, x: s.x + (i ? -1.3 : 1.3), z: s.z + 0.8, yaw: yawTo(s, p) }); });
        const count = headcount(b.foe, b.foeName, this.cast);
        g.wave = 0; g.waves = this.quick ? 1 : T.defendWaves; g.marks = [{ x: s.x, z: s.z, label: b.target, kind: 'ward' }]; this.spawnAllies(b.allies ?? 1);
        if (count) this.hold(count); else this.wave();
        break;
      }
      case 'command': {
        g.squads = []; const c = spot(L, R, p, 16);
        const giant = FOES[b.foe]?.ai === 'giant', fronts = giant ? 1 : T.commandSquads;
        for (let k = 0; k < fronts; k++) { const s = around(L, R, c, k ? 9 : 0, k ? 14 : 1); const fs = this.spawnFoes(b.foe, b.foeName, this.quick || giant ? 1 : 3, { hpMul: giant ? (T.duelHp / FOES[b.foe].hp) * q : T.foeHp * 0.8 * clamp((55 / (FOES[b.foe]?.hp || 55)) ** 0.6, 0.5, 1.2) }, s); const al = this.spawnAllies(2, around(L, R, s, 4, 6)); al.forEach(a => { a.guard = true; }); g.squads.push({ ...s, fs, al }); }
        g.order = 0; break;
      }
      case 'survive': {
        g.dur = T.surviveSec * (this.quick ? 0.25 : 1); g.tick = 1; g.haz = b.hazard || 'rubble'; g.wind = R.range(0, 6.28);
        if (this.long && isDash(b)) { g.dash = true; this.way(this.road(far, T.surviveSec * T.runSpeed * 0.8, { onward: true }), b.target || 'Safety', 'exit'); }
        else if (this.long) { g.safeT = 2.5; g.relief = relief(b); }
        if (this.long) this.gather();
        break;
      }
      case 'escape': {
        const haz = hazardFor(b, this.mood, L.env), count = b.foe ? headcount(b.foe, b.foeName, this.cast) : 0;
        g.calm = !b.foe && !haz;
        this.way(this.road(far * 1.3, g.calm ? T.routeMinSec * T.runSpeed : T.escapeSec * T.sprintSpeed * 0.85, { onward: true }), b.target, 'exit');
        const co = this.long ? this.gather() : null; if (co?.band) this.band(co.band, b.obj, 3);
        if (g.calm || co?.meet.length || hosts(b.target, this.cast).length) this.arrive(b.target, /collaps/i.test(b.obj) ? 'down' : null, co);
        if (b.foe) {
          const D = FOES[b.foe] || FOES.soldier, giant = D.ai === 'giant', n = count || T.escapeFoes;
          // pursuers start behind the hero
          let at = around(L, R, p, 8, 12);
          if (this.long) { const back = yawTo(g.goal, p); let bs = -1e9; for (let i = 0; i < 40; i++) { const a = R.range(0, 6.283), d = R.range(9, 13), c = { x: p.x + Math.sin(a) * d, z: p.z + Math.cos(a) * d }; if (!free(L, c.x, c.z, 1.2)) continue; const sc = -Math.abs(angDiff(back, a)); if (sc > bs) { bs = sc; at = c; } } }
          const fs = this.spawnFoes(b.foe, b.foeName || D.name, n, { noLoot: true, hpMul: count ? 6 : 1.5, pure: this.long }, at);
          const names = listed(b.foeName), lead = /^(\w+) and /.exec(b.foeName || '')?.[1];
          fs.forEach((f, i) => {
            if (names[i]) f.name = names[i]; else if (lead && i === 0) f.name = lead;
            f.speed = Math.min(f.speed, 5.2); f.cd += 1; f.look = plainClothes(f.name, i) || undefined;
            if (this.long) {
              f.drive = true; f.hunter = true; f.lag = i * 1.6; f.inv = 1e9;
              // some of a pack wait further along the way to cut the hero off
              if (i > 0 && !giant) { const q = along(p, g.route, 14 + i * 12), s = i % 2 ? 1 : -1; Object.assign(f, clearOf(L, R, { x: q.x + Math.cos(q.yaw) * s * 7, z: q.z - Math.sin(q.yaw) * s * 7 }, 0, 4, [p], 10)); f.yaw = yawTo(f, p); f.ambush = true; }
            }
          });
          if (this.long) { g.hunters = fs; g.lunge = 1.6; g.haz = D.ai === 'ranged' ? 'arrows' : D.ai === 'caster' ? 'voidlight' : giant ? 'quake' : 'lunge'; }
          else g.tick = 1;
        } else if (haz) { g.tick = 1; g.haz = haz; g.wind = R.range(0, 6.28); }
        break;
      }
      case 'chase': {
        const how = g.how = this.long ? chaseKind(b, this.cast) : 'pursue', who = this.long ? quarry(b, this.cast) : [];
        const talk = this.barked(b) ? speechSec(b.lines) : 0; g.min = this.quick ? 1 : this.long ? clamp(talk * 0.8, T.chaseMinSec, T.chaseMaxSec) : T.chaseMinSec;
        const make = (h, s, i) => { if (h.look) this.hide(h.name); return w.actor({ team: 2, npc: true, temp: true, fixed: true, ghost: true, name: h.name, look: h.look || null, note: h.note, kind: h.look ? undefined : h.kind, x: s.x, z: s.z, lag: i }); };
        if (how === 'reach') {
          this.way(this.road(far * 1.3, g.min * T.sprintSpeed * 0.85, { onward: true }), !who[0] && b.foe ? heading(b.obj) || b.target : b.target, 'goal');
          if (who[0]) { const end = g.route[g.route.length - 1]; g.runner = make(who[0], end, 0); g.runner.yaw = yawTo(end, p); if (/run back/i.test(b.obj)) g.runner.pose = 'down'; }
          else this.arrive(b.target);
          if (b.foe) { g.haz = FOES[b.foe]?.ai === 'flyer' ? 'voidlight' : 'arrows'; g.tick = 1; g.wind = R.range(0, 6.28); }
          this.gather(who.map(h => h.name));
          break;
        }
        const s = spot(L, R, p, how === 'follow' ? 7 : 12); const look = this.cast[b.target]?.look;
        const list = who.length ? who : [{ name: b.target, look: look || (b.foe ? null : 'rogue'), kind: b.foe }];
        g.pack = list.map((h, i) => make(h, i ? around(L, R, s, 1.2, 2.5) : s, i)); g.runner = g.pack[0];
        if (this.npcs[b.target]) this.hide(b.target);
        if (this.long) this.gather(list.map(h => h.name));
        if (how === 'follow') { g.route = route(L, R, s, g.min * 8, { leg: 26, max: 4 }); g.legN = 0; g.leg = g.route[0]; }
        else g.leg = this.flee(s);
        g.marks = [{ ref: g.runner, label: b.target, kind: how === 'follow' ? 'goal' : 'foe' }]; break;
      }
      case 'stealth': {
        p.mode = 'sneak'; const s = spot(L, R, p, far * 1.2); this.way([s], b.target, 'exit'); g.alert = 0; g.guards = []; g.chances = this.quick ? 0 : T.stealthChances; g.lureCd = 0;
        const D = FOES[b.foe] || FOES.soldier, giant = D.ai === 'giant', kind = FOES[b.foe] ? b.foe : 'soldier';
        const count = headcount(kind, b.foeName, this.cast), room = area(L), len = dist(p, s);
        // as many watchers as the ground and the story allow
        const n = this.quick ? 1 : clamp(Math.min(count || 3, room < 500 ? 1 : room < 1300 || len < 22 ? 2 : 3), 1, 3);
        g.sight = T.stealthSight * clamp(Math.sqrt(room) / 40, 0.7, 1) * (giant ? 1.5 : 1);
        const names = listed(b.foeName), lead = /^(\w+) and /.exec(b.foeName || '')?.[1];
        const dx = s.x - p.x, dz = s.z - p.z, dl = len || 1, ux = dx / dl, uz = dz / dl;
        for (let k = 0; k < n; k++) {
          const t = n === 1 ? 0.6 : 0.35 + (k / (n - 1)) * 0.45, side = k % 2 ? 1 : -1, mid = { x: p.x + dx * t, z: p.z + dz * t };
          const reach = clamp(dl * 0.22, 3, 7) * (giant ? 1.6 : 1);
          // patrols cross the way, so that there is always a moment to pass
          const end = (sg, off) => { for (let i = 0; i < 12; i++) { const o = off * (1 - i * 0.06), j = R.range(-2, 2), c = { x: mid.x - uz * sg * o + ux * j, z: mid.z + ux * sg * o + uz * j }; if (free(L, c.x, c.z, 1) && dist(c, p) > g.sight * 0.8 && dist(c, s) > 4) return c; } return clearOf(L, R, mid, 2, 6, [p, s], 5); };
          const a = giant ? clearOf(L, R, { x: mid.x - uz * side * 4, z: mid.z + ux * side * 4 }, 0, 3, [p, s], 8) : end(side, reach), c = giant ? clearOf(L, R, { x: a.x + ux * 6, z: a.z + uz * 6 }, 0, 3, [s], 6) : end(-side, reach * R.range(0.5, 1));
          const name = names[k] || (lead && k === 0 ? lead : b.foeName), cast = this.cast[name];
          const f = w.foe(kind, a.x, a.z, { name, hold: true, watcher: true, sight: g.sight, ...(cast && !giant && !['soldier', 'shardbearer', 'officer', 'rogue', 'warform', 'fused'].includes(cast.look) ? { look: cast.look, note: cast.note } : plainClothes(name, k) ? { look: plainClothes(name, k), note: k % 2 ? 'woman' : 'man' } : {}) });
          if (cast) this.hide(name);
          f.a = a; f.b = c; f.to = c; f.wait = R.range(0.3, 1.5); f.yaw = yawTo(a, c); g.guards.push(f);
          if (giant) { f.r = 2; f.fixed = true; }
        }
        const co = this.long ? this.gather() : null;
        if (co?.guide) { g.npc = this.npc(co.guide); this.join(g.npc); }
        for (const a of g.party || []) { a.mode = 'sneak'; a.ghost = true; }
        if (b.target !== b.foeName) this.arrive(b.target, null, co);
        break;
      }
      case 'fly': {
        p.mode = 'fly'; p.y = Math.max(p.y, 3); p.leap = !L.def.sky && /\b(leap|jump|slide|slice|spring)/i.test(b.obj); const n = this.quick ? 2 : p.leap ? 4 : this.long ? clamp(Math.round((speechSec(this.barked(b) ? b.lines : null) * 0.8 * T.flySpeed) / 26), 6, 10) : 6; let a = R.range(0, 6.28), c = { x: p.x, z: p.z }; g.rings = [];
        const rad = L.def.sky ? 55 : Math.max(L.hx, L.hz) + 10;
        for (let k = 0; k < n; k++) { a += R.range(-0.9, 0.9); let x = c.x + Math.sin(a) * 26, z = c.z + Math.cos(a) * 26; if (Math.hypot(x, z) > rad) { a = Math.atan2(-c.x, -c.z) + R.range(-0.6, 0.6); x = c.x + Math.sin(a) * 26; z = c.z + Math.cos(a) * 26; } c = { x, z, y: p.leap ? R.range(4, 8) : L.env === 'chasm' ? R.range(6, 14) : ['city', 'market', 'wilds', 'village', 'ship'].includes(L.env) ? R.range(16, 26) : R.range(8, 22) }; if (L.env === 'chasm') c.x = clamp(c.x, -6, 6); g.rings.push(c); }
        g.ring = 0; this.ring(); this.emit('takeoff');
        if (this.long && !p.leap) {
          const co = company(b, b.pov, this.cast), flier = n => ({ name: n, look: this.cast[n]?.look || 'commoner_m', note: this.cast[n]?.note });
          const with_ = /chase szeth/i.test(b.obj) ? [{ name: 'Szeth', look: 'shin', ahead: true }] : co.with.filter(n => !['spren_f', 'spren_m', 'cryptic'].includes(this.cast[n]?.look)).map(n => ({ ...flier(n), ahead: /behind/i.test(b.obj) }));
          if (/windrunners/i.test(b.obj)) with_.push({ name: 'Windrunner 1', look: 'radiant', note: 'Windrunner', extra: true }, { name: 'Windrunner 2', look: 'radiant', note: 'Windrunner', extra: true });
          if (/carry the team/i.test(b.obj)) with_.push(...Object.keys(this.cast).filter(n => present(n, b.pov, this.cast[n]) && !/spren/.test(this.cast[n].look)).slice(0, 3).map(flier));
          if (/skybreakers/i.test(b.obj)) with_.push({ name: 'Skybreakers', kind: 'skybreaker' }, { name: 'Skybreakers', kind: 'skybreaker' });
          if (/harness/i.test(b.obj)) with_.push({ name: 'Heavenly Ones', kind: 'heavenly' });
          g.wing = with_.map((h, i) => { this.hide(h.name); return w.actor({ team: 2, npc: true, temp: true, fixed: true, ghost: true, aloft: true, mode: 'fly', slot: i, ...h, x: p.x + 3 + i * 2, y: p.y + 1, z: p.z }); });
        }
        break;
      }
      case 'bridge': {
        p.mode = 'carry'; Object.assign(p, { x: 0, z: L.hz * 0.8, yaw: Math.PI }); this.way([{ x: 0, z: -L.hz * (this.quick ? -0.3 : 0.75) }], b.target, 'exit');
        g.crew = 20; g.tick = 2.5; g.volley = null; w.calm = false; break;
      }
      case 'craft': {
        const game = b.skill === 'train' && F.routes ? drill(b, this.cast) : GAMES[b.skill] || 'timing';
        if (game === 'spar' && !this.o.noSpar) {
          w.calm = false; const n = this.quick ? 1 : clamp(b.steps.length - 1, 1, 3);
          const look = this.cast[b.npc]?.look; if (b.npc) this.hide(b.npc);
          const fs = this.spawnFoes('dummy', b.npc || 'Training partner', n, { noLoot: true, look, spar: true, hpMul: 2.5 }, around(L, R, p, 4, 6)); g.spar = true;
          // one partner of each name: the others are whoever the lesson mentions
          const text = [b.obj, ...b.steps].join(' '), more = Object.keys(this.cast).filter(k => k !== b.npc && text.includes(k) && present(k, b.pov, this.cast[k]));
          fs.forEach((f, i) => { if (!b.npc || !i) return; const k = more[i - 1]; if (k) { this.hide(k); f.name = k; f.look = this.cast[k].look; } else f.name = `${look === 'bridgeman' ? 'Bridgeman' : 'Trainee'} ${i}`; });
          break;
        }
        const beside = !!g.npc && !g.npc.small; g.work = craftLook(b, L.env, beside);
        if (beside && (g.work.fx === 'steam' || (g.work.fx === 'chips' && g.work.pose === 'kneel'))) g.prop = g.work.fx === 'steam' ? 'cauldron' : 'crate';
        if (g.work.patient) { g.npc.pose = 'down'; if (dist(p, g.npc) > 1.7) { const y = yawTo(g.npc, p); Object.assign(p, confine(L, { x: g.npc.x + Math.sin(y) * 1.3, z: g.npc.z + Math.cos(y) * 1.3 })); } }
        else if (g.prop && beside) { if (dist(p, g.npc) > 2.4) { const y = yawTo(g.npc, p); Object.assign(p, confine(L, { x: g.npc.x + Math.sin(y) * 2.2, z: g.npc.z + Math.cos(y) * 2.2 })); } }
        else if (g.prop && dist(p, g.at) > 0.3) { p.yaw = yawTo(p, g.at); const d = dist(p, g.at); if (d > 2.4) { p.x = g.at.x - Math.sin(p.yaw) * 2; p.z = g.at.z - Math.cos(p.yaw) * 2; confine(L, p); } }
        g.game = game === 'spar' ? 'timing' : game; g.stepN = 0; g.steps = this.quick ? b.steps.slice(0, 1) : b.steps; this.mini(); return;
      }
      case 'oath': this.ui = { kind: 'hold', mode: 'oath', text: b.words, label: 'Speak the Words', need: T.oathHoldSec, t: 0, ideal: b.ideal }; this.phase = 'talk'; return;
      case 'resolve': g.stepN = 0; this.resolveStep(); return;
      default: return this.finish();
    }
    this.emit('play', { beat: b });
  }
  get long() { return F.routes && !this.quick; }
  road(far, len, o) {
    const w = this.w, L = w.L, p = w.p;
    // a flight down a passage begins at one end of it
    if (this.long && o?.onward && L.def.corridor && Math.abs(p.z) < L.hz * 0.45) { const s = p.z >= 0 ? 1 : -1; Object.assign(p, confine(L, { x: p.x, z: s * L.hz * 0.62 }, 1), { yaw: s > 0 ? Math.PI : 0 }); this.g.from = { x: p.x, z: p.z }; this.emit('shift'); }
    return this.long ? route(L, this.R, p, Math.max(len, Math.min(far, 30)), { leg: T.routeLegM, ...o }) : [spot(L, this.R, p, far)];
  }
  /** Sets a way to travel; only its next point is marked. */
  way(pts, label, kind = 'goal') { const g = this.g; g.route = pts; g.legN = 0; g.label = label; g.markKind = kind; g.origin = { x: this.w.p.x, z: this.w.p.z }; this.nextLeg(); }
  nextLeg() { const g = this.g, s = g.route[g.legN], end = g.legN === g.route.length - 1; g.goal = s; g.marks = [{ x: s.x, z: s.z, label: g.label, kind: end ? g.markKind : 'via' }]; }
  /** Moves along the way. True on reaching its end. */
  travel(who = this.w.p) {
    const g = this.g, end = !g.route || g.legN >= g.route.length - 1;
    if (end) return dist(who, g.goal) < T.reachRange;
    if (dist(who, g.goal) < T.waypointM) { g.legN++; this.emit('via', { x: g.goal.x, z: g.goal.z, n: g.legN }); this.nextLeg(); }
    return false;
  }
  left() { const g = this.g; return g.route ? lengthOf(this.w.p, g.route.slice(g.legN)) : dist(this.w.p, g.goal); }
  /** Brings on whoever travels with the hero. */
  gather(skip = []) {
    const co = company(this.beat, this.who, this.cast);
    co.with = co.with.filter(n => !skip.includes(n)); co.meet = co.meet.filter(n => !skip.includes(n));
    for (const n of co.with) { const a = this.npc(n); this.join(a); if (!this.g.npc || n === this.beat.npc) this.g.npc = a; }
    return co;
  }
  /** Someone who comes along. */
  join(n) {
    const g = this.g, p = this.w.p; g.party ||= [];
    if (dist(n, p) > 8) Object.assign(n, around(this.w.L, this.R, p, 2, 3));
    if (g.party.includes(n)) return;
    n.slot = g.party.length; n.gap = 0; n.pose = null; if (this.long) n.ghost = true; g.party.push(n); g.follow ||= n;
  }
  band(looks, name, n) {
    if (!looks?.length) return;
    for (let i = 0; i < n; i++) this.join(this.w.actor({ name: `${name} ${i + 1}`, look: looks[i % looks.length], note: name, team: 2, npc: true, temp: true, fixed: true, ghost: true, extra: true, ...around(this.w.L, this.R, this.w.p, 2, 4) }));
  }
  guide(n) { const g = this.g; g.guide = n; n.ghost = true; g.party = g.party.filter(a => a !== n); g.follow = g.party[0] || null; g.guideLabel = n.extra ? g.label : n.name; g.marks = [{ ref: n, label: g.guideLabel, kind: 'goal' }]; }
  /** Whoever or whatever waits at the end of the way. */
  arrive(target, pose, co) {
    const g = this.g, L = this.w.L, end = g.route[g.route.length - 1], prev = g.route[g.route.length - 2] || g.origin, y = yawTo(prev, end);
    const busy = n => n === this.who || n === g.guide?.name || g.party?.some(a => a.name === n) || (!co && n === this.beat.npc);
    let who = hosts(target, this.cast).filter(h => !busy(h.name) && (h.extra || !this.cast[h.name] || present(h.name, this.who, this.cast[h.name]) || this.cast[h.name].look === 'creature'));
    if (co) {
      const met = co.meet.filter(n => !busy(n) && !who.some(h => h.name === n)).map(n => ({ name: n }));
      who = [...met, ...who].slice(0, 3);
      if (!who.length && co.host) who = [0, 1, 2].map(i => ({ name: `${target} ${i + 1}`, look: co.host[i % co.host.length], note: this.beat.obj, extra: true }));
    }
    if (who.length) {
      who.forEach((h, i) => {
        const s = confine(L, { x: end.x + Math.sin(y) * 1.5 + Math.cos(y) * (i - (who.length - 1) / 2) * 1.6, z: end.z + Math.cos(y) * 1.5 - Math.sin(y) * (i - (who.length - 1) / 2) * 1.6 }, 0.8);
        const a = h.extra ? this.w.actor({ ...h, team: 2, npc: true, temp: true, fixed: true }) : this.npc(h.name);
        Object.assign(a, { x: s.x, z: s.z, yaw: y + Math.PI, pose }); if (!i && !h.extra) g.host = a;
      });
      g.greeted = true; return;
    }
    const model = landmark(target, !!L.def.out, L.env); if (model) g.landmark = { model, x: end.x, z: end.z, yaw: y };
  }
  /** A defence against named foes or a single monster: hold them off until help comes. */
  hold(count) {
    const g = this.g, b = this.beat, w = this.w, D = FOES[b.foe] || FOES.soldier, names = listed(b.foeName);
    g.holdFor = this.quick ? 4 : T.defendHoldSec; g.waves = 1; g.wave = 1;
    const total = (count === 1 ? T.bossHp * 1.1 : T.bossHp * 1.3) * (this.quick ? 0.35 : 1);
    g.raiders = this.spawnFoes(b.foe, b.foeName, count, { hpMul: total / count / D.hp, dmgMul: (13 / D.dmg) * (count === 1 ? 1 : 0.7), boss: count === 1, elite: true, keep: true, floor: 0.15, ward: true }, spot(w.L, this.R, g.ward, 14));
    g.raiders.forEach((f, i) => { if (names[i]) { f.name = names[i]; this.hide(names[i]); } else this.hide(b.foeName); f.raid = 5 + i * 3; });
    if (count === 1) { g.boss = g.raiders[0]; g.furyAt = 0.6; }
    this.emit('wave', { n: 1, hold: b.foeName });
  }
  /** A champion pressed hard fights harder. */
  enrage(f) {
    const w = this.w; f.fury = true; f.speed *= 1.15; f.specCd = 1.5; f.stun = 0;
    f.color = f.mundane ? null : { assassin: '#a8c8ff', pursuer: '#ff3030', heavenly: '#c060ff', fused: '#ff5030', stormform: '#ff3040', unmade: '#b060ff', skybreaker: '#a0b0ff', spren: '#b080ff' }[f.kind] || (/Ishar/.test(f.name) ? '#ffe9a0' : /Amaram/.test(f.name) ? '#c040ff' : null);
    f.inv = 1.2; w.zones = w.zones.filter(z => z.owner !== f); w.state(f, 'recover', 'shout'); f.stT = -0.6; f.chain = 0;
    const p = w.p, d = dist(p, f); if (d < 7) { const y = yawTo(f, p); p.kx = Math.sin(y) * 14; p.kz = Math.cos(y) * 14; }
    this.emit('fury', { a: f, color: f.color || '#ff6040' });
    const adds = f.kind === 'unmade' && /Re-Shephir/.test(f.name) ? 'midnight' : null;
    if (adds && !this.quick) this.spawnFoes(adds, FOES[adds].name, 3, { hpMul: 1.2, noLoot: true }, around(w.L, this.R, f, 5, 8));
  }
  flee(r) { let best = r, bs = -1; for (let k = 0; k < 6; k++) { const s = spot(this.w.L, this.R, r, 20, 3), v = dist(s, this.w.p) + dist(s, r) * 0.5; if (v > bs) { bs = v; best = s; } } return best; }
  hide(name) { const n = this.npcs[name]; if (n) { this.w.actors = this.w.actors.filter(a => a !== n); delete this.npcs[name]; } }
  markItems() { this.g.marks = this.g.items.filter(i => !i.got).map(i => ({ x: i.x, z: i.z, label: i.name, kind: this.beat.type === 'search' ? 'clue' : 'item' })); }
  ring() { const g = this.g, r = g.rings[g.ring]; g.marks = [{ ...r, label: g.ring === g.rings.length - 1 ? this.beat.target : '', kind: 'ring' }]; this.w.p.flyTo = r.y; }
  spawnFoes(kind, name, n, o, at) {
    const w = this.w, c = at || spot(w.L, this.R, w.p, 13), out = [];
    if (!FOES[kind]) kind = 'soldier';
    if (FOES[kind].ai === 'giant') n = Math.min(n, 2);
    for (let k = 0; k < n; k++) {
      // mixed groups: fold a shooter or a heavy into larger mobs
      let kk = kind; if (n >= 4 && !o.spar && !o.pure) { if (k === n - 1 && ['soldier', 'spearman', 'warform'].includes(kind)) kk = kind === 'warform' ? 'stormform' : 'archer'; if (k === n - 2 && kind === 'soldier') kk = 'brute'; if (k === n - 1 && kind === 'warform' && this.at < 150) kk = 'archer'; }
      const s = n === 1 ? c : around(w.L, this.R, c, 1, 5);
      const f = w.foe(kk, s.x, s.z, { ...o, name: n === 1 || kk === kind ? name : FOES[kk].name }); f.yaw = yawTo(f, w.p);
      out.push(f);
    }
    return out;
  }
  spawnAllies(n, at) { const out = []; for (let k = 0; k < Math.min(n, 5); k++) { const s = around(this.w.L, this.R, at || this.w.p, 2, 4); out.push(this.w.ally(s.x, s.z)); } return out; }
  wave() {
    const g = this.g, b = this.beat; g.wave++;
    const D = FOES[b.foe] || FOES.soldier, heavy = D.hp >= 90;
    const c = spot(this.w.L, this.R, g.ward, 16), n = D.ai === 'giant' ? 1 : (heavy ? 1 : 2) + g.wave;
    if (g.wave > 1) g.ward.hp = Math.min(g.ward.maxHp, g.ward.hp + g.ward.maxHp * T.wardMend);
    this.spawnFoes(b.foe, b.foeName, n, { hpMul: T.foeHp * (D.ai === 'giant' ? 0.5 : 0.6 * clamp((55 / D.hp) ** 0.8, 0.4, 1.2)), ward: true }, c).forEach((f, k) => { f.siege = k % 2 === 0; });
    this.emit('wave', { n: g.wave, of: g.waves });
  }
  round() {
    const g = this.g, r = this.beat.rounds[g.round];
    if (!r) { if (g.score === this.beat.rounds.length) { this.stats.perfects++; this.stats.xp += T.xpPerfect * 2; } return this.finish(); }
    const order = r.options.map((o, k) => k); if (this.R() < 0.5) order.reverse();
    this.ui = { kind: 'debate', who: this.beat.npc, claim: r.claim, options: order.map(k => ({ ...r.options[k], k })), round: g.round, of: this.beat.rounds.length, tried: [] }; this.phase = 'talk';
  }
  resolveStep() {
    const s = this.beat.steps; if (this.g.stepN >= s.length) return this.finish();
    this.ui = { kind: 'hold', mode: 'resolve', text: s[this.g.stepN], label: 'Hold', need: this.quick ? 0.2 : T.resolveHoldSec, t: 0, n: this.g.stepN, of: s.length }; this.phase = 'talk';
  }
  swear() {
    const b = this.beat, hero = this.hero, canon = this.C.idealAt(hero, this.at, true);
    this.sworn[hero] = Math.max(this.sworn[hero] || 0, canon || b.ideal);
  }
  mini() {
    const g = this.g; if (g.stepN >= g.steps.length) return this.finish();
    const R = this.R, u = { kind: 'game', game: g.game, skill: this.beat.skill, text: g.steps[g.stepN], n: g.stepN, of: g.steps.length, t: 0, misses: 0, v: 0 };
    if (g.game === 'timing') { u.zone = R.range(0.3, 0.75); u.win = T.timingWindow; u.pos = 0; u.dir = 1; }
    if (g.game === 'hold') { u.zone = R.range(0.55, 0.8); u.win = 0.13; u.fill = 0; u.on = false; }
    if (g.game === 'seq') { u.seq = Array.from({ length: T.seqLen + (g.stepN % 2) - 1 }, () => R.int(0, 3)); u.pos = 0; u.show = 0.6 + u.seq.length * 0.55; }
    if (g.game === 'trace') { const n = 5; u.pts = Array.from({ length: n }, (_, k) => ({ x: 0.15 + (k / (n - 1)) * 0.7, y: clamp(0.5 + Math.sin(k * 1.7 + R() * 3) * 0.28 + R.range(-0.08, 0.08), 0.15, 0.85) })); u.pos = 0; }
    this.ui = u; this.phase = 'talk';
  }
  miniDone(perfect) {
    const u = this.ui; if (perfect && !u.misses) { this.stats.perfects++; this.stats.xp += T.xpPerfect; }
    this.emit('step', { perfect: perfect && !u.misses, skill: u.skill, n: this.g.stepN, of: this.g.steps.length, fx: this.g.work?.fx }); this.g.stepN++; this.mini();
  }
  miss() { const u = this.ui; u.misses++; this.emit('miss'); if (u.misses >= 3) return this.miniDone(false); if (u.win) u.win *= 1.35; }

  /** Input for whatever modal interaction is open. */
  act(a, v) {
    const u = this.ui; if (!u) return;
    if (u.kind === 'lines') { if (a === 'skip') u.i = u.lines.length; else if (a === 'next') u.i++; if (u.i >= u.lines.length) { this.ui = null; const f = this.after; this.after = null; f(); } return; }
    if (u.kind === 'choice' && a === 'pick') { const c = u.options[v]; if (!c) return; this.g.pick = v; this.stats.tones.push(c.tone); this.emit('virtue', { tone: c.tone }); this.ui = null; return this.say(c.reply, () => this.finish()); }
    if (u.kind === 'debate' && a === 'pick') {
      const o = u.options[v]; if (!o || u.tried.includes(v)) return;
      if (o.good) { if (!u.tried.length) this.g.score++; this.g.round++; this.emit('right'); this.ui = null; this.say([[u.who, o.reply]], () => this.round()); }
      else { u.tried.push(v); u.reply = o.reply; this.stats.wrong++; this.emit('wrong'); }
      return;
    }
    if (u.kind === 'hold') {
      if (a === 'hold') { u.t += v; if (u.t >= u.need) this.act('done'); }
      else if (a === 'release') u.t = Math.max(0, u.t - v * 2);
      else if (a === 'done') {
        this.ui = null;
        if (u.mode === 'oath') { this.swear(); this.spawnHero(this.w.p); this.w.p.hp = this.w.p.maxHp; this.emit('oath', { words: u.text, ideal: u.ideal }); this.finish(); }
        else { this.emit('resolve', { n: this.g.stepN }); this.g.stepN++; this.resolveStep(); }
      }
      return;
    }
    if (u.kind === 'game') {
      if (a === 'auto') return this.miniDone(false);
      if (u.game === 'timing' && a === 'press') { const d = Math.abs(u.pos - u.zone); return d <= u.win ? this.miniDone(d <= T.timingPerfect + 0.02) : this.miss(); }
      if (u.game === 'hold') { if (a === 'press') u.on = true; if (a === 'release' && u.on) { u.on = false; const d = Math.abs(u.fill - u.zone); if (d <= u.win) return this.miniDone(d < 0.05); u.fill = 0; return this.miss(); } }
      if (u.game === 'seq' && a === 'pick') { if (u.show > 0) { u.show = 0; } if (u.seq[u.pos] === v) { u.pos++; this.emit('tick', { n: u.pos }); if (u.pos >= u.seq.length) this.miniDone(true); } else { u.pos = 0; u.show = 0.4 + u.seq.length * 0.55; u.t = 0; this.miss(); } return; }
      if (u.game === 'trace' && a === 'pick' && v === u.pos) { u.pos++; this.emit('tick', { n: u.pos }); if (u.pos >= u.pts.length) this.miniDone(u.t < 6); }
    }
  }
  stepUi(dt) {
    const u = this.ui; if (!u || u.kind !== 'game') return; u.t += dt;
    if (u.game === 'timing') { u.pos += u.dir * T.timingSpeed * dt; if (u.pos > 1) { u.pos = 1; u.dir = -1; } if (u.pos < 0) { u.pos = 0; u.dir = 1; } }
    if (u.game === 'hold' && u.on) { u.fill += dt / (T.holdTargetSec * 1.3); if (u.fill >= 1.05) { u.on = false; u.fill = 0; this.miss(); } }
    if (u.game === 'seq' && u.show > 0) u.show -= dt;
  }

  /** The thing the interact button would use right now. */
  focus() {
    const p = this.w.p, g = this.g; let best = null, bd = T.interactRange;
    const test = (o, kind, r = 0) => { const d = dist(p, o) - r; if (d < bd) { bd = d; best = { kind, o }; } };
    if (this.phase === 'go') test(g.at, 'goal', 0.8);
    if (this.phase === 'play' && this.beat.type === 'search') for (const i of g.items) if (!i.got) test(i, 'clue', 0.5);
    if (this.phase === 'play' && this.beat.type === 'stealth' && this.long) return g.lureCd <= 0 && g.guards.some(f => dist(f, p) < T.lureRangeM + f.r) ? { kind: 'lure', o: g } : null;
    if (!best && (this.phase === 'go' || (this.phase === 'play' && !COMBAT.has(this.beat.type) && !HURRY.has(this.beat.type) && p.mode === 'ground'))) for (const d of this.details) if (!this.found.has(d.k)) test(d, 'detail', -0.6);
    return best;
  }
  interact(f = this.focus()) {
    if (!f) return false; const g = this.g;
    if (f.kind === 'goal') { this.w.p.vx = this.w.p.vz = 0; this.intro(); }
    else if (f.kind === 'lure') this.lure();
    else if (f.kind === 'clue') { for (const n of g.party || []) n.vx = n.vz = 0; f.o.got = true; g.left--; this.markItems(); this.w.play(this.w.p, 'interact'); this.emit('clue', { item: f.o }); this.say([[f.o.name, f.o.text]], () => { this.phase = 'play'; if (!g.left) this.finish(); }); this.ui && (this.ui.clue = true); }
    else if (f.kind === 'detail') { this.found.add(f.o.k); this.stats.found.push(f.o.k); this.stats.xp += T.xpDetail; this.emit('detail', { d: f.o }); }
    return true;
  }

  // ------------------------------------------------------------ per step
  step(dt, inp = noInput()) {
    this.time += dt;
    if (this.phase === 'done') return;
    if (this.phase === 'failed') { this.failT += dt; this.w.step(dt); this.drain(); return; }
    if (this.phase === 'talk') { this.stepUi(dt); return; }
    const w = this.w, p = w.p;
    if (inp.hit.interact && this.interact()) { this.drain(); if (this.phase !== 'play' && this.phase !== 'go') return; }
    w.step(dt, inp); this.drain();
    if (this.w !== w) return;
    if (p.dead) {
      if (this.beat.outcome === 'lose' || this.beat.outcome === 'draw') { if (this.g.t > 6 || this.quick) { p.dead = false; p.hp = 1; w.state(p, 'idle'); return this.finish(); } }
      return this.fail(COMBAT.has(this.beat.type) ? `Struck down by ${this.beat.foeName || 'your foes'}` : this.beat.type === 'survive' || this.beat.type === 'escape' ? 'Overwhelmed' : this.beat.type === 'bridge' ? 'The bridge fell' : 'You have fallen');
    }
    this.idleT = Math.hypot(p.vx, p.vz) > 0.5 ? 0 : this.idleT + dt;
    if (this.phase === 'go') { if (this.o.autoTalk !== false && dist(p, this.g.at) < 2.2) this.interact({ kind: 'goal' }); return; }
    if (this.phase === 'play') this.stepBeat(dt, inp);
  }
  drain() {
    for (const e of this.w.events) {
      if (e.type === 'kill' && e.a.team === 1 && !e.a.spar) { this.stats.kills++; this.stats.xp += T.xpKill * (e.a.boss ? 5 : 1); }
      if (e.type === 'pickup' && e.kind === 'coin') this.stats.coins += T.spheresKill;
      if (e.type === 'parry' || e.type === 'perfect') this.stats.perfects++;
      if (e.type === 'hurt') this.stats.taken += e.n;
      this.events.push(e);
    }
    this.w.events.length = 0;
  }
  hazards(dt, kind, every = T.hazardEverySec) {
    const g = this.g, w = this.w, p = w.p; g.tick -= dt; if (g.tick > 0) return; g.tick = every * this.R.range(0.7, 1.2);
    const lead = { x: p.x + p.vx * 0.5, z: p.z + p.vz * 0.5 }, R = this.R;
    const put = (s, r = T.hazardRadius, late = 0) => w.zones.push({ x: s.x, z: s.z, r, t: 0, warn: T.hazardWarnSec + late, dmg: (T.hazardDamage / 100) * p.maxHp, team: 1, color: HAZ[kind] || '#fff', kind });
    const shape = this.long ? (g.shape = ((g.shape ?? 0) + 1) % 4) : 0;
    if (shape === 1) {
      // a front sweeping across the hero's path
      const y = (g.wind || 0) + R.range(-0.5, 0.5), dx = Math.sin(y), dz = Math.cos(y);
      for (let k = -2; k <= 2; k++) put({ x: lead.x + dx * k * 3.4, z: lead.z + dz * k * 3.4 }, 2.3, 0.3 + k * 0.16);
      g.tick += 0.5;
    } else if (shape === 3) {
      // a wall with one gap in it
      const y = Math.hypot(p.vx, p.vz) > 1 ? Math.atan2(p.vx, p.vz) : R.range(0, 6.28), gap = R.pick([-1, 1]);
      for (let k = -2; k <= 2; k++) if (k !== gap) put({ x: lead.x + Math.cos(y) * k * 4 + Math.sin(y) * 2, z: lead.z - Math.sin(y) * k * 4 + Math.cos(y) * 2 }, 2.2, 0.35);
      g.tick += 0.6;
    } else for (let k = 0; k < 3; k++) put(k ? around(w.L, R, lead, 2, 7) : lead, T.hazardRadius, k * 0.15);
  }
  /** Companions keep pace with the hero. */
  escort(dt) {
    const g = this.g, w = this.w, p = w.p;
    for (const n of g.party || []) {
      if (n.hidden) continue;
      const d = dist(n, p), sp = Math.hypot(p.vx, p.vz), side = n.slot % 2 ? -1 : 1, row = Math.floor(n.slot / 2);
      if (d > 30) { Object.assign(n, around(w.L, this.R, p, 2, 3)); continue; }
      if (!this.long) { if (d > 3) { w.walk(n, p, d > 8 ? 7.5 : Math.max(T.escortSpeed, sp), dt); confine(w.L, n); } else { w.move(n, 0, 0, 0, dt); n.yaw = turnTo(n.yaw, yawTo(n, p), 5 * dt); } continue; }
      // abreast of the hero or a step ahead, where the camera can see them
      const out = (n.gap || 2) + row * 1.2, back = n.gap ? -0.3 : -1.4 + row * 1.6, y = p.yaw;
      const to = confine(w.L, { x: p.x + Math.cos(y) * side * out - Math.sin(y) * back, z: p.z - Math.sin(y) * side * out - Math.cos(y) * back }, 0.6), e = dist(n, to);
      if (sp > 0.5 ? e > 0.6 || d > 4 : d > 4 + row * 2) { w.walk(n, to, clamp(Math.max(sp, 2) + (e - 1) * 1.5, 1.5, 11), dt); confine(w.L, n); }
      else { w.move(n, 0, 0, 0, dt); if (sp <= 0.5) n.yaw = turnTo(n.yaw, yawTo(n, p), 5 * dt); }
    }
  }
  /** Walks someone along the way ahead of the hero, waiting when they fall behind. */
  lead(n, speed, dt) {
    const g = this.g, w = this.w, p = w.p, d = dist(n, p);
    if (d > T.guideWaitM) g.waiting = true;
    if (g.waiting && d < T.guideWaitM * 0.55) g.waiting = false;
    if (g.waiting || g.arrived) { w.move(n, 0, 0, 0, dt); n.yaw = turnTo(n.yaw, yawTo(n, p), 5 * dt); return !!g.arrived; }
    w.walk(n, g.goal, speed * clamp(1.5 - d / 8, 0.6, 1.35), dt); confine(w.L, n);
    // a guide who cannot find the way round steps past the obstacle
    const leg = g.legN, gap = dist(n, g.goal);
    if (g.best === undefined || gap < g.best - 0.5) { g.best = gap; g.stall = 0; } else g.stall += dt;
    if (g.stall > 2.5) { const q = along(n, [g.goal], Math.min(gap, 4)); Object.assign(n, confine(w.L, { x: q.x, z: q.z }, 0.6)); g.stall = 0; g.best = undefined; }
    if (this.travel(n)) g.arrived = true;
    if (g.legN !== leg) g.best = undefined;
    g.marks = [{ ref: n, label: g.guideLabel, kind: 'goal' }];
    return !!g.arrived;
  }
  hunt(dt) {
    const g = this.g, w = this.w, p = w.p, live = g.hunters.filter(f => !f.dead);
    for (const f of live) {
      if (f.stun > 0 || f.air > 0) continue;
      if (f.hover) f.y = 1.2;
      const d = dist(f, p) - f.r;
      if (f.ambush) { f.vx = f.vz = 0; f.yaw = turnTo(f.yaw, yawTo(f, p), 6 * dt); if (d < 13) { f.ambush = false; g.lunge = Math.min(g.lunge, 0.4); } continue; }
      // those who move like light get ahead of their quarry
      if ((f.ai === 'blink' || f.ai === 'flyer') && live.length === 1 && f.st === 'idle' && (f.cut = (f.cut ?? 3.5) - dt) <= 0) {
        f.cut = 6; const q = along(p, g.route.slice(g.legN), 11), c = confine(w.L, { x: q.x + Math.cos(q.yaw) * 3, z: q.z - Math.sin(q.yaw) * 3 }, 1);
        if (dist(c, p) > 6) { const col = f.kind === 'pursuer' ? '#ff3030' : '#c0c8ff'; this.emit('blink', { x: f.x, z: f.z, color: col }); f.x = c.x; f.z = c.z; f.yaw = yawTo(f, p); this.emit('blink', { x: f.x, z: f.z, color: col }); w.state(f, 'recover'); f.stT = -0.3; g.lunge = 0.7; continue; }
      }
      const run = Math.hypot(p.vx, p.vz), on = run > 3 && g.t > 0.4 && !(f.root > 0);
      // now and then the foremost surges up alongside, where the hero can see it
      const surge = Math.sin((g.t / T.flankEverySec) * 6.283 - 0.6), flank = on && f === live[0] && d < 26 && surge > -0.5;
      const beside = () => {
        const hx = p.vx / run, hz = p.vz / run, big = f.ai === 'giant', up = Math.max(0, surge);
        if (!f.flank) { const s = (f.x - p.x) * hz - (f.z - p.z) * hx; f.flank = Math.abs(s) > 1.5 ? Math.sign(s) : (p.x * hz - p.z * hx > 0 ? -1 : 1); }
        const out = (big ? f.r + 3.5 : T.flankM) * f.flank, fw = (big ? -1.5 : 1) * up - (1 - up) * 3;
        const x = p.x + hx * fw + hz * out - f.x, z = p.z + hz * fw - hx * out - f.z, vx = p.vx + x * 3, vz = p.vz + z * 3, v = Math.hypot(vx, vz) || 1;
        w.walk(f, { x: f.x + (vx / v) * 5, z: f.z + (vz / v) * 5 }, Math.min(v, 18) * (1 - w.adapt * 0.3), dt);
      };
      if (!flank) f.flank = 0;
      // they gather themselves on the run, so that each blow does not cost them the chase
      if (f.st === 'windup') {
        if (flank) beside(); else if (on && d > 1.5) w.walk(f, p, run, dt); else f.vx = f.vz = 0;
        if (f.stT >= f.windup) { w.state(f, 'recover'); this.emit('foeSwing', { a: f, heavy: true }); } continue;
      }
      if (f.st === 'recover') { if (flank && f.stT >= 0) beside(); else w.move(f, 0, 0, 0, dt); if (f.stT > (on ? 0.15 : 0.35)) w.state(f, 'idle'); continue; }
      if (f.root > 0) { w.move(f, 0, 0, 0, dt); continue; }
      if (flank) { beside(); continue; }
      // they close from afar and hang just behind, so that sprinting keeps you clear and walking does not
      const keep = 1.2 + f.lag, sp = g.t < 0.6 ? 3 : clamp(T.escapeSpeed * (0.8 + (d - f.lag) / 14), 4, 14) * (f.ai === 'giant' ? 0.95 : 1) * (1 - w.adapt * 0.5);
      if (d > keep) w.walk(f, p, sp, dt); else { w.move(f, 0, 0, 0, dt); f.yaw = turnTo(f.yaw, yawTo(f, p), 8 * dt); }
    }
    if ((g.lunge -= dt) > 0 || !live.length) return;
    const f = live.filter(f => f.st === 'idle' && !f.ambush && !(f.stun > 0)).sort((a, b) => dist(a, p) - dist(b, p))[0];
    const ranged = g.haz === 'arrows' || g.haz === 'voidlight';
    if (!f || (!ranged && dist(f, p) - f.r > 14)) { g.lunge = 0.3; return; }
    g.lunge = T.lungeEverySec * this.R.range(0.8, 1.25) * (this.o.diff === 0 ? 1.4 : 1);
    const warn = T.lungeWarnSec, at = confine(w.L, { x: p.x + p.vx * warn, z: p.z + p.vz * warn }, 0.5), giant = f.ai === 'giant';
    f.mv = ranged ? 'shoot' : 'charge'; f.windup = warn; f.tgt = p; f.yaw = yawTo(f, at); w.state(f, ranged ? 'recover' : 'windup', ranged ? (g.haz === 'arrows' ? 'shoot' : 'cast') : 'heavy');
    if (ranged) f.stT = 0;
    w.zones.push({ x: at.x, z: at.z, r: giant ? 3.6 : 2.4, t: 0, warn, dmg: (T.lungeDamage / 100) * p.maxHp, team: 1, color: HAZ[g.haz] || '#ff5030', kind: g.haz === 'lunge' ? 'quake' : g.haz, src: f, owner: ranged ? null : f, leap: ranged || giant ? null : f });
    if (ranged) for (const s of [-1, 1]) { const y = yawTo(p, at) + s * 1.57; w.zones.push({ x: at.x + Math.sin(y) * 4, z: at.z + Math.cos(y) * 4, r: 2, t: 0, warn: warn + 0.2, dmg: (T.lungeDamage / 100) * p.maxHp, team: 1, color: HAZ[g.haz], kind: g.haz }); }
    this.emit('telegraph', { a: f, mv: 'charge' });
  }
  /** Draws the nearest watchers' eyes elsewhere for a while. */
  lure() {
    const g = this.g, w = this.w, p = w.p; if (!this.long) return;
    if (g.lureCd > 0) return this.emit('refuse', { why: 'Wait before trying that again' });
    const near = g.guards.filter(f => dist(f, p) < T.lureRangeM + f.r); if (!near.length) return this.emit('refuse', { why: 'No watcher near enough' });
    // a spot off to the side, away from the way ahead
    const y = yawTo(p, g.goal), f0 = near[0], s = angDiff(y, yawTo(p, f0)) > 0 ? 1 : -1;
    const at = confine(w.L, { x: f0.x + Math.sin(y + s * 1.9) * 8, z: f0.z + Math.cos(y + s * 1.9) * 8 }, 1);
    for (const f of near) { f.lured = T.lureSec; f.lureAt = at; }
    g.lureCd = T.lureCooldownSec; g.lures = (g.lures || 0) + 1;
    g.lure = { x: at.x, z: at.z, how: this.lureName() }; this.emit('lure', g.lure);
  }
  lureName() {
    const at = id => this.C.at[id] ?? 0, c = companionFor(this.who, lookCtx(this.C, this.at, { era: this.ch.era }));
    if (c === 'Pattern') return 'Illusion';
    if (c === 'Syl' && this.at > at('wok-006') && !(this.at >= at('wor-064') && this.at < at('wor-084')) && this.env !== 'shadesmar') return 'Send Syl';
    return c === 'Wyndle' ? 'Send Wyndle' : 'Toss a stone';
  }

  stepBeat(dt, inp) {
    const b = this.beat, g = this.g, w = this.w, p = w.p; g.t += dt;
    if (g.party && !g.carry) this.escort(dt);
    switch (b.type) {
      case 'explore': case 'escape': case 'escort': {
        if (g.haz && !g.hunters) this.hazards(dt, g.haz, this.long ? 1.5 : 1.3);
        if (g.hunters) this.hunt(dt);
        let there;
        if (g.cart) {
          // the load rolls on while the hero stays with it
          const c = g.cart; const gap = dist(c, p); g.rolling = gap < 8; if (g.rolling) c.d = Math.min(c.len, c.d + T.haulSpeed * (gap < 4.5 ? 1.6 : 1) * dt);
          const q = along(g.origin, g.route, c.d); c.x = q.x; c.z = q.z; if (c.d < c.len) c.yaw = turnTo(c.yaw, q.yaw, 2.5 * dt);
          there = c.d >= c.len;
        } else if (g.guide) there = this.lead(g.guide, T.guideSpeed, dt) && dist(p, g.guide) < 5;
        else there = this.travel();
        g.wait = false;
        if (there) {
          if (b.type === 'escort' && !g.carry && !g.guide && !g.cart && g.npc && !g.npc.hidden && dist(g.npc, g.goal) > 7) {
            g.waitT = (g.waitT || 0) + dt; if (g.waitT < 3) { g.wait = true; break; }
            Object.assign(g.npc, around(w.L, this.R, p, 1.5, 2.5));
          }
          for (const n of [...(g.party || []), g.guide]) if (n) n.vx = n.vz = 0;
          if (g.host) this.face(g.host);
          this.finish();
        }
        break;
      }
      case 'gather':
        for (const i of g.items) if (!i.got && dist(p, i) < T.pickupRadius) { i.got = true; g.left--; this.emit('gather', { item: i, n: g.items.length - g.left }); this.markItems(); }
        if (!g.left) this.finish(); break;
      case 'fight': case 'craft':
        if (g.more && w.foes.length <= g.more.at) { const m = g.more; g.more = null; this.spawnFoes(b.foe, b.foeName, m.n, m.o, spot(w.L, this.R, p, 16)); this.emit('wave', { n: 2, more: true }); }
        if (!w.foes.length) { g.end = (g.end || 0) + dt; if (g.end > 0.9) this.finish(); } break;
      case 'command': {
        for (const s of g.squads) if (!s.won && s.fs.every(f => f.dead)) { s.won = true; this.emit('squad', { left: g.squads.filter(q => !q.won).length }); for (const a of s.al) a.guard = false; }
        g.marks = g.squads.filter(s => !s.won).map(s => ({ ref: s.fs.find(f => !f.dead), label: 'Front', kind: 'foe' }));
        // orders: the interact key rallies every squad to the nearest front
        g.order -= dt; if (inp.hit.interact && g.order <= 0) { g.order = 8; for (const a of w.allies) { a.guard = false; a.buff = 6; this.w.heal(a, a.maxHp * 0.3); } this.emit('order'); }
        if (!w.foes.length) this.finish(); break;
      }
      case 'duel': case 'boss': {
        const f = g.boss;
        if (f.champion && F.fury && !f.fury && !f.dead && !f.yielded && !f.hold && f.hp < f.maxHp * g.furyAt && !f.air) this.enrage(f);
        if (f.dead || f.yielded || (f.floor && g.t > 45)) { g.end = (g.end || 0) + dt; if (f.yielded) { f.hold = true; w.peace = true; } if (g.end > 1.1) this.finish(); }
        break;
      }
      case 'defend':
        if (g.ward.dead) return this.fail(`${b.target} was lost`);
        if (g.holdFor) {
          for (const f of g.raiders) {
            // raiders turn on the ward now and then, until the hero draws them off
            f.raid -= dt; if (f.raid <= 0 && !f.siege) { f.siege = true; f.raidHp = f.hp; f.raid = 6; this.emit('raid', { a: f }); }
            else if (f.siege && (f.raid <= 0 || f.raidHp - f.hp > f.maxHp * 0.06)) { f.siege = false; f.raid = this.R.range(6, 9); }
            if (f === g.boss && F.fury && !f.fury && f.hp < f.maxHp * g.furyAt && !f.air) this.enrage(f);
          }
          if (g.t >= g.holdFor || g.raiders.every(f => f.yielded || f.dead)) this.finish();
          break;
        }
        if (!w.foes.length) { if (g.wave >= g.waves) this.finish(); else this.wave(); } break;
      case 'survive':
        this.hazards(dt, g.haz, T.hazardEverySec * (g.dash ? 1.25 : 1.2 - (g.t / g.dur) * 0.5));
        if (g.dash) { if (this.travel() || g.t > g.dur * 3) this.finish(); break; }
        if (this.long) {
          // pockets of shelter open up in the storm; reaching one mends and steadies
          if (!g.safe && (g.safeT -= dt) <= 0) { g.safe = { ...spot(w.L, this.R, p, 9), t: 0 }; g.marks = [{ x: g.safe.x, z: g.safe.z, label: g.relief, kind: 'exit' }]; }
          if (g.safe) {
            g.safe.t += dt;
            if (dist(p, g.safe) < 2.2) { w.heal(p, p.maxHp * 0.12); this.stats.perfects++; this.stats.xp += T.xpPerfect; this.emit('shelter', { x: g.safe.x, z: g.safe.z, what: g.relief }); w.zones = w.zones.filter(z => dist(z, p) > 5); g.tick = 1.2; g.safe = null; g.safeT = 3; g.marks = []; }
            else if (g.safe.t > 6) { g.safe = null; g.safeT = 1.5; g.marks = []; }
          }
        }
        if (g.t >= g.dur) this.finish(); break;
      case 'chase': {
        if (g.how === 'reach') { if (g.haz) this.hazards(dt, g.haz, 1.8); if (this.travel()) { if (g.runner) this.face(g.runner); this.finish(); } break; }
        const r = g.runner, d = dist(r, p);
        if (g.how === 'follow') {
          const last = g.legN >= g.route.length - 1;
          if (g.arrived) { w.move(r, 0, 0, 0, dt); r.yaw = turnTo(r.yaw, yawTo(r, p), 5 * dt); }
          else {
            w.walk(r, g.leg, d > 16 ? 0 : T.chaseSpeed * clamp(1.35 - d / 14, 0.45, 1.1), dt); if (d > 16) r.vx = r.vz = 0; confine(w.L, r);
            g.legT = (g.legT || 0) + (d > 16 ? 0 : dt);
            if (dist(r, g.leg) < 2.5 || g.legT > 9) { g.legT = 0; if (last) g.arrived = true; else g.leg = g.route[++g.legN]; }
          }
          this.packUp(dt);
          if ((g.arrived && d < 5) || g.t > 70) this.caught();
          break;
        }
        // rubber band: the quarry tires when far ahead and hurries when pressed
        const min = g.min, tired = clamp((g.t - min) / 12, 0, 1);
        const sp = g.t < min ? T.chaseSpeed * clamp(1.5 - d / 16, 0.7, 1.6) : T.chaseSpeed * clamp(1.15 - d / 40, 0.6, 1.05) * (1 - tired * 0.4);
        w.walk(r, g.leg, sp, dt); confine(w.L, r);
        if (dist(r, g.leg) < 2.5 || (g.legT = (g.legT || 0) + dt) > 5) { g.leg = this.flee(r); g.legT = 0; }
        this.packUp(dt);
        if ((g.t >= min && d < T.chaseCatch + 0.4) || g.t > 50) this.caught();
        break;
      }
      case 'stealth': {
        let seen = false; g.lureCd -= dt;
        if (inp.hit.a0 || (inp.hit.light && g.lureCd <= 0 && this.focus())) this.lure();
        for (const f of g.guards) {
          f.sees = false;
          if (f.lured > 0) { f.lured -= dt; f.vx = f.vz = 0; f.yaw = turnTo(f.yaw, yawTo(f, f.lureAt), 4 * dt); continue; }
          if (f.wait > 0) { f.wait -= dt; f.vx = f.vz = 0; f.yaw += dt * 0.8; }
          else { w.walk(f, f.to, T.stealthPatrol * (f.ai === 'giant' ? 0.7 : 1), dt); f.stuck = (f.stuck || 0) + dt; if (dist(f, f.to) < 0.8 || f.stuck > 10) { f.to = f.to === f.a ? f.b : f.a; f.wait = T.stealthPauseSec; f.stuck = 0; } }
          const d = dist(f, p) - (f.ai === 'giant' ? f.r : 0), sight = f.sight = g.sight * (p.sprinting ? 1.3 : 1) * (1 - w.adapt);
          if (g.t < T.stealthGraceSec && !this.quick) continue;
          if (d < 1.6 || (d < sight && Math.abs(angDiff(f.yaw, yawTo(f, p))) < (T.stealthConeDeg * Math.PI) / 360 && (f.ai === 'giant' || canSee(w.L, f, p)))) {
            seen = f.sees = true; g.alert += (dt / T.stealthNoticeSec) * (d < 4 ? 1.6 : 0.8) * (this.o.diff === 0 ? 0.6 : this.o.diff === 2 ? 1.25 : 1) * (1 - w.adapt);
            // a suspicious watcher stops to look
            if (g.alert > 0.3) { f.wait = Math.max(f.wait, 0.4); f.yaw = turnTo(f.yaw, yawTo(f, p), 1.5 * dt); }
          }
        }
        if (seen && !g.seen) this.emit('noticed'); g.seen = seen;
        if (!seen) g.alert = Math.max(0, g.alert - T.stealthDecay * dt);
        if (g.alert >= 1) {
          if (g.chances-- <= 0) return this.fail(`Spotted by ${b.foeName}`);
          // one slip is forgiven: fall back out of sight
          const by = g.guards.find(f => f.sees) || g.guards[0], y = yawTo(by, p);
          const back = clearOf(w.L, this.R, { x: p.x + Math.sin(y) * 6, z: p.z + Math.cos(y) * 6 }, 0, 5, g.guards, g.sight);
          Object.assign(p, { x: back.x, z: back.z, vx: 0, vz: 0 }); for (const n of g.party || []) Object.assign(n, around(w.L, this.R, p, 1, 2));
          g.alert = 0.2; g.seen = false; for (const f of g.guards) { f.sees = false; f.wait = 1.5; f.yaw += Math.PI; }
          this.emit('slip', { a: p });
        }
        if (dist(p, g.goal) < T.reachRange) this.finish(); break;
      }
      case 'fly': {
        const r = g.rings[g.ring];
        for (const a of g.wing || []) {
          const y = p.yaw, side = a.slot % 2 ? -1 : 1, fw = a.ahead ? 9 : 3 + a.slot * 2.5, out = a.ahead ? 3 : 4 + a.slot;
          const tx = p.x + Math.sin(y) * fw + Math.cos(y) * side * out, tz = p.z + Math.cos(y) * fw - Math.sin(y) * side * out, ty = p.y + 0.8 + a.slot * 0.7 + Math.sin(g.t + a.slot) * 0.5;
          const k = 1 - Math.exp(-2.5 * dt), ox = a.x, oz = a.z; a.x += (tx - a.x) * k; a.z += (tz - a.z) * k; a.y += (ty - a.y) * k; a.vx = (a.x - ox) / dt; a.vz = (a.z - oz) / dt;
          if (Math.hypot(a.vx, a.vz) > 2) a.yaw = turnTo(a.yaw, Math.atan2(a.vx, a.vz), 5 * dt);
        }
        if (Math.hypot(r.x - p.x, r.z - p.z) < T.flyRingRadius && Math.abs(r.y - p.y) < T.flyRingRadius * 1.6) {
          // how near the heart of the ring this heading will pass
          const sp = Math.hypot(p.vx, p.vz), off = sp > 1 ? Math.abs((r.x - p.x) * p.vz - (r.z - p.z) * p.vx) / sp : 9;
          const clean = this.long && off < T.flyCleanM && Math.abs(r.y - p.y) < 3; if (clean) { this.stats.perfects++; this.stats.xp += 2; }
          g.ring++; this.emit('ring', { n: g.ring, clean, ...r }); if (g.ring >= g.rings.length) { for (const a of g.wing || []) a.vx = a.vz = 0; this.finish(); } else this.ring();
        }
        break;
      }
      case 'bridge': {
        g.tick -= dt;
        if (!g.volley && g.tick <= 0) { g.volley = { t: 0 }; this.emit('volley'); }
        if (g.volley) {
          g.volley.t += dt;
          if (g.volley.t >= T.volleyWarnSec) {
            const ok = p.brace; g.volley = null; g.tick = T.volleyEverySec * this.R.range(0.8, 1.2);
            if (ok) { this.stats.perfects++; g.crew -= this.R() < 0.3 ? 1 : 0; } else { g.crew -= this.R.int(2, 4); w.hurt(p, p.maxHp * 0.16, null, { unblockable: true }); }
            this.emit('volleyHit', { ok });
          }
        }
        if (dist(p, g.goal) < 4) this.finish(); break;
      }
    }
  }

  packUp(dt) { const g = this.g, r = g.runner, w = this.w; for (const a of g.pack || []) { if (a === r) continue; const y = r.yaw + (a.lag % 2 ? 2.3 : -2.3), to = { x: r.x + Math.sin(y) * 2, z: r.z + Math.cos(y) * 2 }, e = dist(a, to); if (e > 0.8) { w.walk(a, to, clamp(Math.hypot(r.vx, r.vz) + e, 0, 13), dt); confine(w.L, a); } else w.move(a, 0, 0, 0, dt); } }
  caught() { const g = this.g; for (const a of g.pack || [g.runner]) { a.vx = a.vz = 0; a.yaw = yawTo(a, this.w.p); } this.face(g.runner); this.finish(); }

  /** Re-reads the hero's numbers after the character sheet changes. */
  refresh() { const w = this.w, p = w.p, S = derive(this.save, this.C, this.hero, this.at, { ideal: w.S.ideal, pov: this.who }); p.hp = (p.hp / p.maxHp) * S.hp; p.maxHp = S.hp; p.maxLight = S.light; w.S = S; }

  /** One line of progress for the HUD. */
  status() {
    const b = this.beat, g = this.g; if (!b || !g) return '';
    if (this.phase === 'go') return g.npc ? `Find ${b.npc}` : 'Approach';
    if (this.phase !== 'play') return '';
    const w = this.w;
    switch (b.type) {
      case 'search': case 'gather': return `${g.items.length - g.left} / ${g.items.length}`;
      case 'fight': case 'craft': case 'command': return `${w.foes.length + (g.more?.n || 0)} remaining`;
      case 'defend': return `${g.holdFor ? `Hold ${Math.max(0, Math.ceil(g.holdFor - g.t))}s` : `Wave ${g.wave} / ${g.waves}`} · ${Math.ceil((g.ward.hp / g.ward.maxHp) * 100)}%`;
      case 'survive': return g.dash ? `${Math.round(this.left())} m` : `${Math.max(0, Math.ceil(g.dur - g.t))}s`;
      case 'fly': return `${g.ring} / ${g.rings.length}`;
      case 'stealth': return g.alert > 0.05 ? `Alert ${Math.round(g.alert * 100)}%` : 'Unseen';
      case 'bridge': return g.volley ? 'Volley! Brace!' : `Crew ${Math.max(g.crew, 1)}`;
      case 'chase': return g.how === 'reach' ? `${Math.round(this.left())} m` : g.how === 'follow' ? `${Math.round(g.arrived ? dist(w.p, g.runner) : dist(w.p, g.runner) + lengthOf(g.runner, g.route.slice(g.legN)))} m` : '';
      default: if (g.cart) return g.rolling ? `${Math.round(g.cart.len - g.cart.d)} m` : 'Stay with the load'; if (g.wait) return `Wait for ${g.npc.extra ? 'the others' : g.npc.name}`; return g.goal ? `${Math.round(this.left())} m` : '';
    }
  }
}
