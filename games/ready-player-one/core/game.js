// One player's campaign: the quest runner, progression, travel, contracts and raids.
// Pure logic. The interface reads `modal`, `prompt` and `goal` and drains `events`.
import { T, FEEL, DIFFICULTY } from './tuning.js';
import { clamp, dist, angleTo, rng, hashStr, fmt, wrap } from './util.js';
import { ZONES, ZONE_IDS, layout } from './zones.js';
import { STORY, LORE, SIDE, relicsAt, gearAt, scoreboard } from './story.js';
import { CAST, FOES, ALLIES, OUTFITS, SKINS, WEAPONS, ARMOR, TRINKETS, PERKS, ABILITIES, CROWDS } from './data.js';
import { Sim } from './sim.js';
import { GAMES, createGame } from './arcade.js';
import * as LIVE from './live.js';
import { optionLine } from './script.js';

export const GEAR = [...WEAPONS.map((g, i) => ({ ...g, slot: 0, i })), ...ARMOR.map((g, i) => ({ ...g, slot: 1, i })), ...TRINKETS.map((g, i) => ({ ...g, slot: 2, i }))];
const GEAR_BIT = Object.fromEntries(GEAR.map((g, i) => [g.id, i]));
export const gearById = id => GEAR[GEAR_BIT[id]];
const clone = o => JSON.parse(JSON.stringify(o));
const bit = (d, k, i) => !!(d[k + (i < 30 ? 'A' : 'B')] & (1 << i % 30));
const setBit = (d, k, i) => { d[k + (i < 30 ? 'A' : 'B')] |= 1 << i % 30; };
export const countBits = n => { let c = 0; while (n) { c += n & 1; n >>>= 1; } return c; };

// First chapter in which each zone appears.
export const FIRST = {};
for (const q of STORY) for (const s of q.steps) { FIRST[s.zone] ??= q.n; if (s.to) FIRST[s.to] ??= q.n; }
const EARLY = { ludus: 2, school: 2, basement: 3, gygax: 3, incipio: 4 };
export const unlockAt = id => EARLY[id] ?? FIRST[id] ?? 0;
/** Worlds offered on the star map. */
export const MAP_ZONES = ZONE_IDS.filter(id => !ZONES[id].story && !ZONES[id].parent || id === 'forest');

const HIDDEN = new Set(['gate1', 'gate2', 'joust', 'dossier', 'bus', 'delorean', 'sixers', 'shield', 'egg', 'button', 'ruin', 'blaze', 'stars']);
export const xpNeed = lvl => T.xpPerLevelBase + T.xpPerLevel * lvl;
export const huntScore = d => Math.min(LIVE.R.maxScore, d.sc + d.bonus);
const MAJOR = new Set(['copper', 'jade', 'crystal', 'egg']);

/** A save standing at the start of a chapter, for chapter select and tests. */
export function saveAt(ch, base) {
  const d = base ? clone(base) : LIVE.blank();
  ch = clamp(ch | 0, 0, STORY.length);
  const q = STORY[ch], prev = STORY[ch - 1];
  d.ch = ch; d.st = 0; d.at = Array(8).fill(0);
  d.lvl = Math.max(d.lvl, q ? q.lvl : 99);
  d.sc = Math.max(d.sc, q ? q.scoreBefore : prev.scoreAfter);
  for (const id of gearAt(ch, 0)) grant(d, id);
  if (ch >= 39) grant(d, 'robes');
  for (const id in FIRST) if (FIRST[id] < ch) setBit(d, 'seen', ZONES[id].i);
  if (!base) d.cr = ch * 400;
  return d;
}
/** A borrowed hero for visiting any chapter outside the campaign: that chapter's level, gear and perks. */
export function visitAt(ch, base) {
  const d = saveAt(ch);
  for (let i = 0; i < Math.floor(d.lvl / 10); i++) d.perks[i % d.perks.length]++;
  if (base) d.skin = base.skin;
  return d;
}
function grant(d, id) {
  const g = gearById(id); if (!g) return false;
  const b = 1 << GEAR_BIT[id]; if (d.own & b) return false;
  d.own |= b;
  if (g.slot < 2 && g.i > d.eq[g.slot]) d.eq[g.slot] = g.i;
  return true;
}

export class Game {
  constructor(save, o = {}) {
    this.d = clone(LIVE.validSave(save) ? save : LIVE.blank());
    this.d.own |= (1 << GEAR_BIT.shortsword) | (1 << GEAR_BIT.leather);
    if (!WEAPONS[this.d.eq[0]]) this.d.eq[0] = 0; if (!ARMOR[this.d.eq[1]]) this.d.eq[1] = 0;
    this.o = o; this.diff = DIFFICULTY[o.diff] ? o.diff : 'normal'; this.R = rng(o.seed || 99);
    this.events = []; this.modal = null; this.prompt = null; this.goal = null; this.t = 0; this.saveT = 0; this.clock = 0;
    this.cur = { ch: this.d.ch, st: Math.min(this.d.st, (STORY[this.d.ch]?.steps.length || 1) - 1) };
    this.replay = false; this.roam = false; this.run = null; this.side = null; this.items = []; this.tags = {}; this.look = null;
    this.peers = new Map(); this.net = null; this.deaths = 0; this.fails = 0; this.back = 'incipio'; this.ultraT = 0; this.ultraCd = 0;
    this.local = LIVE.initial(o.seed || 7); LIVE.presence(this.local, [{ seatId: 1, online: true }], 1000); this.localN = 0; this.localPrev = null;
    this.raidAcc = 0; this.raidSeen = 0; this.raidPaid = 0; this.raidEnt = null;
    const g = this;
    this.prof = { get lvl() { return g.level; }, get eq() { return g.d.eq; }, get perks() { return g.d.perks; }, has: id => g.has(id) };
  }
  emit(k, o = {}) { this.events.push({ k, ...o }); }
  toast(text, kind = 'info') { this.emit('toast', { text, kind }); }

  // ------------------------------------------------------------ profile
  get level() { return this.d.lvl; }
  has(id) { return !!(this.d.own & (1 << GEAR_BIT[id])); }
  get quest() { return STORY[this.cur.ch] || null; }
  get stepDef() { return this.quest?.steps[this.cur.st] || null; }
  get relics() { return this.replay ? relicsAt(this.cur.ch, this.cur.st) : relicsAt(this.d.ch, this.d.st); }
  get score() { return huntScore(this.d); }
  get perkPoints() { return Math.max(0, Math.floor(this.d.lvl / 10) - this.d.perks.reduce((a, b) => a + b, 0)); }
  get finished() { return this.d.ch >= STORY.length; }
  seen(id) { return bit(this.d, 'seen', ZONES[id].i); }
  loreFound(i) { return bit(this.d, 'lore', i); }
  sideDone(i) { return !!(this.d.side & (1 << i)); }
  credits(n) { this.d.cr = clamp(Math.round(this.d.cr + n), 0, LIVE.LIMITS.cr); }
  bonus(n) { this.d.bonus = clamp(this.d.bonus + n, 0, LIVE.LIMITS.bonus); this.emit('board'); }
  save() { this.mark(); this.d.time = Math.min(LIVE.LIMITS.time, this.d.time + Math.floor(this.clock)); this.clock %= 1; this.saveT = 0; this.emit('save'); }

  /** Remember exactly where the hero stands, so a returning player carries on from the same spot. */
  mark() {
    const sim = this.sim, d = this.d; if (!sim || this.replay || this.between) return;
    const p = sim.p, run = this.run, q = v => clamp(Math.round(v * 10), -1e5, 1e5);
    let at = p.ground || sim.L.zeroG ? p : p.safe, part = 0;
    if (run) {
      const s = run.s;
      if (run.phase !== 'seek') at = null; // mid-scene: begin the step again from its start
      else if (s.k === 'fight' && run.wave) { at = sim.checkpoint; part = run.resumed ? run.wave : run.wave - 1; }
      else if (s.k === 'get') for (const it of this.items) if (it.got) part |= 1 << it.i;
    } else if (!this.roam) at = null;
    if (p.dead) at = sim.checkpoint || null;
    const job = this.side ? this.side.i + 1 : 0;
    d.at = at ? [ZONES[this.zone].i + 1, q(at.x), q(at.y), q(at.z), clamp(Math.round(wrap(p.a) * 100), -400, 400), run ? 0 : 1, job, part] : [0, 0, 0, 0, 0, 0, job, 0];
  }
  /** The remembered spot, if it still makes sense. */
  marked() {
    const [z, x, y, zz, a, roam, , part] = this.d.at, zone = ZONE_IDS[z - 1]; if (!zone) return null;
    if (roam ? !this.canGo(zone) : this.stepDef?.zone !== zone) return null;
    const L = layout(zone), s = { x: x / 10, y: y / 10, z: zz / 10, a: a / 100 };
    if (!L.zeroG) { const g = L.ground(s.x, s.z, s.y + 0.5); if (g < -1e3 || Math.abs(g - s.y) > 2 * (L.giant || 1)) return null; s.y = g; }
    if (L.indoor && L.rooms.length && !L.roomAt(s.x, s.z)) return null;
    if (!L.indoor && !L.void && Math.hypot(s.x, s.z) > L.r) return null;
    if (!L.giant && L.blocked(s.x, s.z, s.y, 0.2)) return null;
    return { zone, s, roam: !!roam, part };
  }

  setLevel(l) {
    l = clamp(l, 1, 99); if (l <= this.d.lvl) return;
    const was = this.d.lvl; this.d.lvl = l; this.sim?.refresh();
    if (this.sim) { this.sim.p.hp = this.sim.st.hp; this.sim.p.heals = this.sim.st.heals; }
    this.emit('level', { lvl: l, was, learned: ABILITIES.filter(a => a.lvl > was && a.lvl <= l) });
  }
  gainXp(n) {
    const d = this.d; if (d.lvl >= 99) return;
    d.xp += Math.round(n);
    // Free play can carry a hero a little past the story's pace.
    const cap = Math.min(99, Math.max(9, (STORY[d.ch]?.lvl || 99) + 6));
    while (d.xp >= xpNeed(d.lvl)) { if (d.lvl >= cap) { d.xp = xpNeed(d.lvl) - 1; break; } d.xp -= xpNeed(d.lvl); this.setLevel(d.lvl + 1); }
  }
  pickPerk(i) { if (this.perkPoints < 1 || !PERKS[i] || this.d.perks[i] >= 5) return false; this.d.perks[i]++; this.sim.refresh(); this.emit('perk', { perk: PERKS[i] }); this.save(); return true; }
  perkOffer() { return this.R.shuffle(PERKS.map((_, i) => i).filter(i => this.d.perks[i] < 5)).slice(0, 3); }
  buy(id) {
    const g = gearById(id); if (!g || this.has(id) || !g.price) return false;
    if (this.d.cr < g.price) { this.toast('Not enough credits', 'deny'); return false; }
    this.credits(-g.price); grant(this.d, id); this.sim.refresh(); this.emit('gear', { g }); this.save(); return true;
  }
  equip(id) { const g = gearById(id); if (!g || g.slot > 1 || !this.has(id)) return; this.d.eq[g.slot] = g.i; this.sim.refresh(); this.emit('gear', { g, quiet: 1 }); this.save(); }
  setSkin(i) { this.d.skin = clamp(i | 0, 0, SKINS.length - 1); this.emit('outfit'); this.save(); }

  /** What the hero wears right now. */
  outfit() {
    const s = this.run?.s, q = this.quest, L = this.sim.L;
    const forced = this.run ? this.run.outfit || s.outfit || q.outfit : null;
    if (forced) return { key: forced, look: OUTFITS[forced] };
    if (L.real) return { key: 'wade', look: OUTFITS.wade };
    if (this.d.skin && SKINS[this.d.skin]) return { key: 'skin' + this.d.skin, look: SKINS[this.d.skin] };
    const o = ARMOR[this.d.eq[1]].outfit; return { key: o, look: OUTFITS[o] };
  }
  board() {
    const ch = this.replay ? this.cur.ch : this.d.ch;
    const rows = scoreboard(this.d.sc >= (STORY[ch]?.score || Infinity) ? ch + 1 : ch, this.score);
    if (!this.peers.size || ch >= 39) return rows;
    const live = [...this.peers.values()].filter(p => p.score > 0).map(p => ({ name: p.name, score: p.score, live: true }));
    return [...rows.filter(r => r.score > 0), ...live].sort((a, b) => b.score - a.score).concat(rows.filter(r => !r.score)).slice(0, 10);
  }

  // ------------------------------------------------------------ starting and travelling
  start(o = {}) {
    if (o.replay !== undefined) return this.startReplay(o.replay);
    if (o.zone) { this.roam = true; return this.enter(o.zone, o.at); }
    const m = this.marked(), job = this.d.at[6] && this.contracts()[this.d.at[6] - 1];
    if (job && job.open && !job.done) this.side = { ...job, run: null };
    if (m?.roam) { this.roam = true; return this.enter(m.zone, m.s); }
    if (!this.quest) { this.roam = true; return this.enter('incipio'); }
    if (!m) return this.resume();
    this.roam = false; this.modal = null;
    if (this.cur.st === 0) this.setLevel(this.quest.lvl);
    this.enter(m.zone, m.s, { story: 1 });
    const run = this.run;
    if (run?.s.k === 'get') { for (const it of this.items) if (m.part & (1 << it.i)) it.got = true; }
    if (run?.s.k === 'fight') { run.wave = Math.min(m.part, run.s.waves.length - 1); run.resumed = run.wave > 0; }
    this.updateGoal();
  }
  resume() {
    if (!this.quest) return;
    this.roam = false; this.modal = null;
    const q = this.quest, s = this.stepDef;
    if (this.cur.st === 0) this.setLevel(q.lvl);
    const at = this.cur.st === 0 ? q.at || 'start' : s.from;
    if (this.sim?.L.id === s.zone && this.cur.st > 0) { this.enterStep(); return; }
    this.enter(s.zone, at, { story: 1 });
    if (this.cur.st === 0) this.emit('chapter', { q });
  }
  startReplay(ch) {
    if (!STORY[ch]) return;
    this.leaveStep(); this.replay = true; this.roam = false; this.cur = { ch, st: 0 }; this.modal = null;
    this.enter(STORY[ch].zone, STORY[ch].at || 'start', { story: 1 }); this.emit('chapter', { q: this.quest });
  }
  endReplay() { this.leaveStep(); this.replay = false; this.cur = { ch: this.d.ch, st: this.d.st }; this.roam = true; }

  canGo(id) { const z = ZONES[id]; return !!z && !z.story && this.d.ch >= unlockAt(id); }
  fare(id) { return this.seen(id) || id === 'gygax' || this.stepDef?.zone === id ? 0 : ZONES[id].fare || 0; }
  travel(id, at) {
    if (!this.roam && this.stepDef?.k === 'travel' && this.stepDef.to === id && this.run) { this.modal = null; return this.finishStep(); }
    if (!this.canGo(id) && this.stepDef?.zone !== id) { this.toast(`${ZONES[id]?.name || id} is not open yet`, 'deny'); return false; }
    const f = this.fare(id); if (f > this.d.cr) { this.toast(`The fare is ${fmt(f)} credits`, 'deny'); return false; }
    this.credits(-f); this.modal = null;
    if (!this.roam && this.stepDef && this.stepDef.zone !== id) { this.leaveStep(); this.roam = true; }
    if (this.roam && !this.replay && this.stepDef?.zone === id && this.cur.st > 0) this.roam = false;
    this.enter(id, at); return true;
  }

  enter(id, at, o = {}) {
    this.leaveStep();
    const prev = this.sim?.L;
    if (prev && !prev.story && prev.id !== 'basement' && !prev.real) this.back = prev.parent || prev.id;
    const L = layout(id);
    const spot = typeof at === 'object' ? at : L.spots[at] || L.spawn;
    this.sim = new Sim(L, this.prof, { diff: this.diff, seed: hashStr(id) + this.R.int(1e6), god: this.o.god, at: spot });
    this.sim.canFight = !L.real && !L.safe;
    this.sim.populate(this.d.ch, this.o.crowd ?? 1);
    this.zone = id; this.raidEnt = null; this.ultraT = 0; this.prompt = null; this.items = []; this.channel = null;
    if (this.side) this.side.run = null;
    const first = !this.seen(id); setBit(this.d, 'seen', ZONES[id].i);
    this.placeLore();
    this.emit('zone', { id, first, story: !!o.story });
    this.applyTags();
    if (!this.roam && this.stepDef?.zone === id) this.enterStep();
    this.syncRaid();
    this.updateGoal();
    if (prev && this.roam && !this.replay) this.save();
  }
  exitOpen(e) {
    if (e.to[0] === '*') return true;
    if (e.until && this.d.ch > e.until) return false;
    if (typeof e.need === 'number' && this.d.ch < e.need) return false;
    return this.canGo(e.to);
  }

  /** One hidden Almanac page per chapter, tucked away in that chapter's world. */
  placeLore() {
    const L = this.sim.L; this.pages = [];
    if (L.void || L.story || this.replay) return;
    const spots = Object.values(L.spots).filter(s => s.id !== 'start');
    for (const q of STORY) {
      if (q.n > this.d.ch || this.loreFound(q.n) || loreZone(q) !== L.id || !spots.length) continue;
      const R = rng(q.n * 7919 + 1), s = spots[R.int(spots.length)], keep = this.sim.R; this.sim.R = R;
      let p = this.sim.freeSpot(s.x, s.z, (L.indoor ? 5 : 22) * this.sim.k, s.y);
      if (!L.findPath(L.spawn.x, L.spawn.z, p.x, p.z)) p = { x: s.x, y: s.y, z: s.z };
      this.sim.R = keep;
      this.pages.push({ ...p, n: q.n });
    }
  }

  applyTags() {
    const L = this.sim.L, s = this.run?.s, tags = {};
    for (const t of [...L.items, ...L.signs, ...L.fx]) if (t.tag) tags[t.tag] = !HIDDEN.has(t.tag);
    if (L.id === 'forest') tags.sixers = this.d.ch >= 16 && this.d.ch < 39;
    if (L.id === 'chthonia') { tags.army = !!s; tags.war = !!s && this.cur.ch >= 35; }
    if (L.id === 'stacks') { const ch = s ? this.cur.ch : this.d.ch; tags.home = ch < 14; tags.ruin = ch >= 14; tags.blaze = ch === 14; }
    if (L.id === 'grotto' && this.relics.includes('guitar')) tags.guitar = false;
    if (s) {
      if (L.id === 'office') { tags.egg = this.cur.st === 4; tags.button = this.cur.st >= 8; }
      for (const t of s.show || []) tags[t] = true;
      if (this.run.done) for (const t of s.reveal || []) tags[t] = true;
      for (const t of s.hide || []) if (!(s.k === 'use' && !this.run.done)) tags[t] = false;
    }
    let changed = false;
    for (const c of L.cols) if (c.tag) { const off = !tags[c.tag]; if (!!c.off !== off) { c.off = off; changed = true; } }
    if (changed) L._nav = null;
    this.tags = tags;
    const look = s?.look || (L.id === 'stacks' && this.run && this.cur.ch === 14 ? 'burn' : L.look);
    this.look = look; this.emit('tags', { tags, look });
  }

  // ------------------------------------------------------------ quest steps
  spot(id) { return this.sim.L.spots[id] || this.sim.L.spawn; }
  enterStep() {
    this.leaveStep();
    const s = this.stepDef, sim = this.sim, L = sim.L, k = sim.k;
    if (!s || s.zone !== L.id) return;
    const run = this.run = { s, t: 0, cast: {}, done: false, phase: 'seek', wave: 0, foes: [] };
    this.deaths = 0; this.fails = 0; sim.assist = 1;
    this.applyTags();
    const form = s.form || (L.giant ? this.quest.form || (L.id === 'chthonia' ? 'mech' : 'mech_s') : null);
    if (form !== sim.p.form) sim.setForm(form);
    sim.p.fly = !!s.fly;
    if (s.k === 'fight') sim.canFight = true;
    // keep the stage clear of wandering camps
    for (const c of sim.camps) { c.mute = s.at && [].concat(s.at).some(a => dist(this.spot(a), c) < 45 * k) || L.giant; if (c.mute) { for (const e of c.live) e.gone = true; c.on = false; } }

    // cast
    const cast = { ...(s.cast || {}) };
    if (s.who && !cast[s.who] && CAST[s.who]?.look && s.at && s.who !== 'trevor' && (s.k === 'talk' || s.k === 'quiz')) {
      const prev = this.quest.steps.slice(0, this.cur.st).reverse().find(p => p.zone === s.zone && (p.who === s.who && p.k === 'talk' || p.cast?.[s.who]));
      cast[s.who] = s.k === 'quiz' && prev ? prev.cast?.[s.who] || prev.at : s.at;
    }
    for (const [who, c] of Object.entries(cast)) {
      const [at, a, b, pz] = [].concat(c), sp = this.spot(at), off = typeof a === 'number';
      const x = sp.x + (off ? a : 0), z = sp.z + (off ? b : 0);
      const giant = L.giant && ALLIES['g_' + who];
      const e = sim.npc({ who, x, z, a: sp.a, gy: off ? undefined : sp.y, pose: off ? pz : a, look: giant ? giant.look : undefined });
      if (off && L.blocked(x, z, e.y, 0.3)) Object.assign(e, sim.freeSpot(sp.x, sp.z, 2.5, sp.y));
      e.story = true; e.tag = 'story'; e.name = CAST[who].name; run.cast[who] = e;
      for (const o of sim.ents) if (o.npc && !o.story && (o.who === who || (o.name && o.name === e.name))) o.hidden = true;
    }
    for (const a of s.ally || []) { let e = sim.ents.find(e => e.ally && e.type === a && e.tag === 'ally'); if (!e) e = sim.ally(a, { tag: 'ally' }); e.keep = true; }
    sim.clear(e => e.tag === 'ally' && !e.keep); for (const e of sim.ents) e.keep = false;
    if (s.boss) { const sp = this.spot(L.spots.wizard ? 'wizard' : 'arena'); const e = sim.spawn(s.boss, sp.x, sp.z + 40, { exact: 1, tag: 'story', props: { passive: true } }); e.a = angleTo(e, sim.p); }

    for (const e of Object.values(run.cast)) if (dist(e, sim.p) < 1.2 * k) {
      const a = e.a, x = e.x + Math.sin(a) * 2.2 * k, z = e.z + Math.cos(a) * 2.2 * k, y = L.ground(x, z, e.y + 1);
      sim.place(Math.abs(y - e.y) < 1.5 && !L.blocked(x, z, y, 0.4) && (!L.rooms.length || !L.indoor || L.roomAt(x, z)) ? { x, y, z, a: a + Math.PI } : sim.freeSpot(e.x, e.z, 3 * k, e.y));
      sim.p.a = angleTo(sim.p, e);
    }
    run.at = s.at && s.k !== 'travel' ? this.spot([].concat(s.at)[0]) : null;
    if (s.k === 'get') {
      const n = s.n || 3;
      for (let i = 0; i < n; i++) {
        const sp = this.spot(s.at[i % s.at.length]), keep = sim.R; sim.R = rng(this.cur.ch * 977 + this.cur.st * 31 + i + 1);
        let p = sim.freeSpot(sp.x, sp.z, s.spread || 5, sp.y); sim.R = keep;
        if (!L.void && !L.findPath(sp.x, sp.z, p.x, p.z)) p = { x: sp.x, y: sp.y, z: sp.z };
        this.items.push({ ...p, m: s.item, i });
      }
      run.total = n;
    }
    if (s.k === 'travel') run.exit = L.exits.find(e => e.to === s.to) || null;
    if (s.k === 'fight') sim.checkpoint = { x: sim.p.x, y: sim.p.y, z: sim.p.z, a: sim.p.a };
    this.emit('step', { s, i: this.cur.st }); this.emit('outfit');
    run.wait = 0.35;
    this.updateGoal();
  }
  leaveStep(keepAllies) {
    if (!this.sim) return;
    this.sim.clear(e => e.tag === 'story' || (!keepAllies && e.tag === 'ally') || (e.add && e.add.tag === 'story'));
    for (const e of this.sim.ents) e.hidden = false;
    for (const c of this.sim.camps) c.mute = false;
    this.sim.p.fly = false; this.sim.p.pose = null; this.sim.p.mate = null; this.sim.checkpoint = null; this.sim.assist = 1;
    this.sim.canFight = !this.sim.L.real && !this.sim.L.safe;
    this.run = null; this.items = []; this.channel = null;
  }
  get immediate() { const s = this.run?.s; return !!s && (s.k === 'say' || s.k === 'choose' || !!s.auto || ((s.k === 'quiz' || s.k === 'play') && !s.at)); }

  /** Trigger the current step. */
  trigger() {
    const run = this.run; if (!run || run.phase !== 'seek' || this.modal) return;
    const s = run.s, p = this.sim.p;
    const who = run.cast[s.who] || Object.values(run.cast)[0];
    if (who && (s.k === 'talk' || s.k === 'quiz' || s.k === 'choose') && !p.fly && (s.k !== 'quiz' || !run.at || dist(run.at, who) < 4 * this.sim.k)) this.standBy(who, T.talkDistM);
    if (who && s.k !== 'fight') p.a = angleTo(p, who); else if (run.at && (s.k === 'use' || s.k === 'play')) p.a = run.at.a;
    if (s.hold && !run.held) { this.channel = { t: 0, dur: s.hold, label: s.verb, x: p.x, z: p.z }; return; }
    run.phase = 'active'; p.mount = false;
    if (s.pose && s.k !== 'choose') p.pose = s.pose;
    if (s.k === 'say' && s.fx) this.fx(s.fx);
    switch (s.k) {
      case 'say': case 'talk': case 'go': case 'use':
        if (s.k === 'use' && (s.hide || s.reveal)) { run.done = true; this.applyTags(); }
        return this.complete();
      case 'travel': return this.finishStep();
      case 'choose': return this.open({ k: 'choose', who: s.who, prompt: s.prompt, opts: s.opts.map(o => o.t), src: s.opts });
      case 'quiz': return this.openQuiz(s);
      case 'play': return this.openGame(s.game, s.o || {}, true);
    }
  }
  /** Step to a natural distance for a conversation, keeping the side the hero came from. */
  standBy(e, want, slack = 0.7) {
    const sim = this.sim, p = sim.p, L = sim.L, k = sim.k > 1 ? sim.k * T.giantTalkMul : 1, d = dist(p, e) / k;
    if (Math.abs(d - want) <= slack || d > 9 || Math.abs(p.y - e.y) > 1.5 * k) return;
    const a0 = d > 0.3 ? angleTo(e, p) : e.a;
    for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
      const a = a0 + off, x = e.x + Math.sin(a) * want * k, z = e.z + Math.cos(a) * want * k, y = L.ground(x, z, e.y + 0.3 * k);
      if (Math.abs(y - e.y) > 0.8 * k || L.blocked(x, z, y, 0.4) || (L.indoor && L.rooms.length && !L.roomAt(x, z))) continue;
      if (!L.indoor && !L.void && Math.hypot(x, z) > L.r - 1) continue;
      // never hop over a counter or through a wall
      if (k === 1 && (L.cast(e.x, e.y + 1.4, e.z, x, y + 1.4, z) < 1 || (off && L.cast(p.x, p.y + 0.7, p.z, x, y + 0.7, z) < 1))) continue;
      if (Object.values(this.run.cast).some(c => c !== e && Math.hypot(c.x - x, c.z - z) < 0.9 * k)) continue;
      sim.place({ x, y, z, a: a + Math.PI }); p.ground = true; if (!e.n?.st) e.a = a;
      return true;
    }
    return false;
  }
  fx(name) { this.emit('fx', { fx: name }); if (name === 'board') this.emit('board'); }

  complete() {
    const run = this.run, s = run.s; run.phase = 'outro'; run.done = true;
    if (s.fx && s.k !== 'say') this.fx(s.fx);
    if (s.k === 'fight' && s.fx === 'levelup') this.reward();
    if (s.lines.length) this.talk(s.lines, () => this.finishStep()); else this.finishStep();
  }
  reward() {
    const run = this.run, s = run.s, q = this.quest; if (run.paid) return; run.paid = true;
    if (s.give) { this.emit('relic', { id: s.give, major: MAJOR.has(s.give) }); if (MAJOR.has(s.give)) this.sim.p.pose = 'lift'; }
    if (this.replay) return;
    if (s.cr) { this.credits(s.cr); this.emit('credits', { n: s.cr }); }
    for (const id of s.gear || []) if (grant(this.d, id)) this.emit('gear', { g: gearById(id) });
    if (s.gear) { this.sim.refresh(); this.emit('outfit'); }
    if (s.fx === 'levelup' || MAJOR.has(s.give)) this.milestone(q);
  }
  milestone(q) {
    if (q.score && q.score > this.d.sc) { const was = this.d.sc; this.d.sc = q.score; this.emit('score', { n: q.score - was, total: this.score }); this.emit('board'); }
    // The first key and gate raise the hero on the spot; later chapters do so on arrival.
    if (q.n === 8 || q.n === 11) this.setLevel(q.lvl);
  }
  finishStep() {
    const run = this.run; if (!run) return;
    const s = run.s, q = this.quest; this.reward();
    this.sim.p.pose = null; this.sim.p.mate = null; this.modal = null;
    this.cur.st++;
    if (!this.replay) this.d.st = this.cur.st;
    this.emit('stepdone', { s });
    if (this.cur.st >= q.steps.length) return this.finishChapter();
    this.save();
    const next = this.stepDef;
    if (s.k === 'travel') { this.enter(s.to, s.at || 'start', { story: 1 }); return; }
    this.leaveStep(!!next.ally);
    this.enterStep();
  }
  finishChapter() {
    const q = this.quest, replay = this.replay;
    this.leaveStep();
    let cr = 0;
    if (!replay) {
      this.milestone(q);
      cr = T.chapterCreditBase + T.chapterCreditPerLevel * q.lvl; if (q.n < 8) cr = q.n ? 40 : 0;
      this.credits(cr);
      if (q.n === 38 && grant(this.d, 'robes')) this.emit('gear', { g: gearById('robes') });
      this.d.ch = q.n + 1; this.d.st = 0; this.cur = { ch: this.d.ch, st: 0 }; this.d.at = [0, 0, 0, 0, 0, 0, this.side ? this.side.i + 1 : 0, 0];
      const next = STORY[this.d.ch]; if (next && next.n !== 8 && next.n !== 11) this.setLevel(next.lvl);
      this.between = true; this.save(); this.between = false; this.emit('publish');
    } else this.endReplay();
    this.roam = true; this.applyTags(); this.emit('outfit');
    if (this.sim.L.giant) this.sim.setForm(this.sim.L.id === 'chthonia' ? 'mech' : 'mech_s');
    this.updateGoal();
    this.open({ k: 'chapter', q, cr, replay, next: replay ? null : STORY[q.n + 1] || null, end: q.n === STORY.length - 1, canRoam: q.n >= 2 });
  }
  /** Leave the chapter card. */
  proceed(roam) {
    const m = this.modal; if (m?.k !== 'chapter') return;
    this.modal = null;
    if (roam && m.canRoam || !m.next) {
      this.roam = true;
      if (!this.canGo(this.zone) || m.end || this.sim.L.real) this.enter(this.canGo('incipio') ? 'incipio' : 'ludus');
      else { this.updateGoal(); this.save(); }
      return;
    }
    this.resume();
  }
  /** Skip the current objective (assist). */
  skipStep() {
    if (!this.run) return;
    this.modal = null; this.sim.frozen = false;
    this.sim.clear(e => e.tag === 'story' && !e.npc);
    this.finishStep();
  }

  // ------------------------------------------------------------ conversations
  open(m) { this.modal = m; m.t = 0; this.sim.frozen = true; this.sim.p.vx = this.sim.p.vz = 0; this.emit('modal', { m }); }
  close() { this.modal = null; this.sim.frozen = false; this.emit('modal', { m: null }); }
  talk(lines, then) { this.open({ k: 'talk', lines, i: 0, then }); this.line(); }
  line() {
    const m = this.modal, l = m.lines[m.i], run = this.run, t = run?.s.touch;
    if (t && m.i === (run.touchAt ?? t.at ?? 0) && !this.sim.p.mate) this.touch(t);
    if (run?.s.cue && m.i === run.s.cue[0]) this.fx(run.s.cue[1]);
    for (const e of Object.values(this.run?.cast || {})) { e.talking = false; if (e.basePose !== undefined) e.pose = e.basePose; }
    const e = this.speaker(l.who);
    if (e && !l.call) { e.talking = true; if (l.pose) { e.basePose = e.pose ?? null; e.pose = l.pose; } }
    this.emit('line', { l, e });
  }
  speaker(who) { return this.run?.cast[who] || this.sim.ents.find(e => e.ally && (e.type === who || e.type === 'g_' + who)) || null; }
  advance(all) {
    const m = this.modal; if (m?.k !== 'talk') return;
    if (!all && ++m.i < m.lines.length) return this.line();
    for (const e of Object.values(this.run?.cast || {})) { e.talking = false; if (e.basePose !== undefined) e.pose = e.basePose; }
    this.close(); m.then?.();
  }
  choose(i) {
    const m = this.modal; if (m?.k !== 'choose' || !m.src[i]) return;
    const s = this.run.s, mine = optionLine(s, m.src[i]), said = mine ? [mine, ...m.src[i].lines] : m.src[i].lines;
    if (s.touch) this.run.touchAt = mine ? said.length - 1 : 0; // words first, if any were spoken
    this.run.phase = 'outro'; this.close();
    this.talk(said, () => this.finishStep());
  }
  /** Bring two people together for a hug, a handshake or joined hands. */
  touch(t) {
    const sim = this.sim, p = sim.p, e = this.speaker(t.who || this.run.s.who); if (!e) return;
    const want = T.touchDistM[t.pose], from = t.face !== undefined ? t.face + Math.PI / 2 : t.from;
    if (from !== undefined || (!this.standBy(e, want, 0.02) && Math.abs(dist(p, e) - want) > 0.02)) {
      const b = from ?? (dist(p, e) > 0.3 ? angleTo(e, p) : e.a);
      sim.place({ x: e.x + Math.sin(b) * want, y: e.y, z: e.z + Math.cos(b) * want }); p.ground = true;
    }
    const a = angleTo(p, e);
    if (t.pose === 'hands') { // side by side, turned a little toward each other
      const f = t.face ?? a + Math.PI / 2; p.face = e.face = f; p.a = f + wrap(a - f) * 0.2; e.a = f + wrap(a + Math.PI - f) * 0.2;
    }
    else {
      p.a = a; e.a = a + Math.PI;
      if (t.pose === 'hug') { const x = p.x + Math.cos(a) * T.touchSideM, z = p.z - Math.sin(a) * T.touchSideM; if (!sim.L.blocked(x, z, p.y, 0.3)) { p.x = x; p.z = z; } }
    }
    p.pose = e.pose = e.basePose = t.pose; p.mate = e; e.mate = p;
    if (t.outfit) { this.run.outfit = t.outfit; this.emit('outfit'); }
    if (t.fx) this.fx(t.fx);
  }
  openQuiz(s) { this.open({ k: 'quiz', title: s.title || 'Puzzle', who: s.who, qs: s.qs, i: 0, flick: !!s.flick, strikes: 0, misses: 0, pts: 0 }); this.ask(); }
  ask() { const m = this.modal, [q, ...a] = m.qs[m.i]; m.q = q; m.right = a[0]; m.opts = this.R.shuffle(a.map((t, i) => ({ t, ok: !i, off: false }))); }
  answer(i) {
    const m = this.modal; if (m?.k !== 'quiz') return; const o = m.opts[i]; if (!o || o.off) return;
    if (!o.ok) {
      o.off = true; m.misses++; m.strikes++; this.emit('wrong', { flick: m.flick });
      if (m.flick && m.strikes >= 3) { m.strikes = 0; m.i = 0; m.pts = 0; this.toast('Three strikes. Back to the top of the scene.', 'deny'); this.ask(); }
      return;
    }
    m.pts += 100; this.emit('right');
    if (++m.i < m.qs.length) return this.ask();
    if (!m.misses && !this.replay) this.bonus(100);
    this.close(); this.complete();
  }

  // ------------------------------------------------------------ arcade
  openGame(id, o = {}, story = false) {
    const g = createGame(id, { ...o, k: DIFFICULTY[this.diff].arcade * (this.fails >= T.assistAfterFails ? 0.8 : 1), seed: this.R.int(1e6) + 1 });
    this.open({ k: 'game', id, o, g, story, phase: 'intro', title: o.title || GAMES[id].name, fails: this.fails });
    if (!this.sim.p.pose && !this.sim.p.form) this.sim.p.pose = 'play';
  }
  startGame() { const m = this.modal; if (m?.k === 'game' && m.phase === 'intro') { m.phase = 'play'; this.emit('gamestart'); } }
  tickGame(dt, inp) {
    const m = this.modal; if (m?.k !== 'game') return; m.t += dt;
    if (m.phase !== 'play') return;
    m.g.tick(dt, inp);
    if (m.g.over) {
      m.phase = 'end'; m.t = 0;
      const slot = GAMES[m.id].slot, sc = Math.min(9_999_999, Math.round(m.g.score));
      if (slot !== undefined && sc > this.d.best[slot]) { m.best = this.d.best[slot] > 0; this.d.best[slot] = sc; }
      if (m.g.won && !m.story && !this.replay) { m.cr = 50 + this.d.lvl * 10; this.credits(m.cr); this.bonus(50); }
      if (!m.g.won && m.story) { this.fails++; m.fails = this.fails; }
      this.emit('gameover', { won: m.g.won });
    }
  }
  /** After a game: 'go' continues or retries, 'skip' passes a story game, 'quit' walks away. */
  endGame(how = 'go') {
    const m = this.modal; if (m?.k !== 'game') return;
    const won = m.g.won || (how === 'skip' && m.story);
    this.sim.p.pose = this.run?.s.pose && won ? this.run.s.pose : null;
    if (m.story && won) { this.close(); return this.complete(); }
    if (how === 'go') return this.openGame(m.id, m.o, m.story);
    this.close();
    if (m.story && this.run) { this.run.phase = 'seek'; this.run.manual = true; }
    else this.save();
  }

  // ------------------------------------------------------------ contracts
  contracts(giver) { return SIDE.map((c, i) => ({ ...c, i, done: this.sideDone(i), open: this.d.ch >= c.need && this.canGo(c.zone) })).filter(c => !giver || c.giver === giver); }
  accept(i) {
    const c = this.contracts()[i]; if (!c || !c.open || c.done) return;
    this.dropSide(); this.side = { ...c, run: null }; this.toast(`Contract accepted: ${c.title}`, 'quest'); this.emit('contract'); this.save();
    if (this.modal?.k === 'panel') this.close();
  }
  dropSide() { if (this.side) { this.sim.clear(e => e.tag === 'side' || e.add?.tag === 'side'); this.side = null; this.save(); } }

  // ------------------------------------------------------------ fights
  wave(run, waves, at, tag, s = {}) {
    const sim = this.sim, w = waves[run.wave++], k = sim.k;
    run.foes = [];
    for (const [type, n] of Object.entries(w)) for (let i = 0; i < n; i++) {
      const boss = FOES[type].ai === 'boss';
      const e = sim.spawn(type, at.x, at.z, { y: at.y, spread: boss ? 2 : (sim.L.indoor ? 6 : 10) * k, aggro: 1, tag, hpK: this.o.quick ? 0.1 : 1, props: s.until ? { floor: s.until } : {} });
      if (s.hp) e.hp = e.max * s.hp;
      e.cd += i * 0.3; run.foes.push(e);
      if (boss) this.emit('boss', { e });
    }
    this.emit('wave', { n: run.wave, of: waves.length });
  }
  /** Returns true when every wave is beaten. */
  runFight(run, waves, at, tag, dt, s) {
    const sim = this.sim, p = sim.p;
    if (!run.wave || run.resumed) {
      if (dist(p, at) > T.fightStartM * sim.k * (sim.L.void ? 0.8 : 1) || Math.abs(p.y - at.y) > 10 * sim.k) return false;
      if (tag === 'story') sim.checkpoint = { x: p.x, y: p.y, z: p.z, a: p.a };
      run.resumed = false; this.wave(run, waves, at, tag, s); return false;
    }
    if (run.foes.some(e => !e.dead && !e.done && !e.gone)) { run.gap = 0; return false; }
    run.gap = (run.gap || 0) + dt;
    if (run.gap < (run.foes.some(e => e.boss) ? 1.6 : 0.9)) return false;
    if (run.wave < waves.length) { this.wave(run, waves, at, tag, s); if (tag === 'story') this.save(); return false; }
    return true;
  }

  // ------------------------------------------------------------ raids
  get world() { return this.net ? this.net.w : this.local; }
  get seat() { return this.net ? this.net.seat : 1; }
  now() { return this.net ? this.net.now() : 1000 + this.t * 1000; }
  get raid() { const b = this.world.b; return { ...b, ...LIVE.RAIDS[b.r], name: FOES[LIVE.RAIDS[b.r].foe].name, left: Math.max(0, (b.end - this.now()) / 1000) }; }
  get raidsOpen() { return this.d.ch >= 4 || !!this.o.raids; }
  command(c) {
    if (this.net) return this.net.send(c);
    const st = { p: [ZONES[this.zone].i, 0, 0, 0, 0, 0, 0], c: [0, 1, 0, 0, 0], n: ++this.localN, q: [c] };
    LIVE.reduce(this.local, st, this.localPrev, { seatId: 1, now: this.now() }); this.localPrev = st;
  }
  attach(net) { this.net = net; this.raidAcc = 0; this.raidSeen = net.w.b.st === 1 ? 0 : net.w.b.id; this.raidPaid = net.w.b.st === 1 ? 0 : net.w.b.id; this.dropRaid(); this.syncRaid(); }
  detach() { this.net = null; this.peers.clear(); this.raidAcc = 0; this.raidSeen = this.local.b.id; this.raidPaid = this.local.b.st === 1 ? 0 : this.local.b.id; this.dropRaid(); if (this.sim) this.syncRaid(); }
  dropRaid() { if (this.raidEnt) { const e = this.raidEnt; this.sim.clear(o => o === e || o.add === e || o.raider); for (const h of this.sim.hazards) if (h.src === e) h.dead = true; this.raidEnt = null; } }
  rally() { this.command([LIVE.OP.RALLY, 0, 0]); this.syncRaid(); }
  syncRaid() {
    if (!this.sim || !this.raidsOpen) return;
    const b = this.world.b, R = LIVE.RAIDS[b.r];
    if (b.st === 1 && this.raidSeen !== b.id) { this.raidSeen = b.id; this.emit('raid', { raid: this.raid }); }
    const here = b.st === 1 && R.zone === this.zone && !this.replay && !(this.run && (this.run.s.k === 'fight' || this.sim.L.giant));
    if (this.raidEnt && (!here || this.raidEnt.raid !== b.id)) {
      if (b.st === 2 && this.raidEnt.raid === b.id) { this.sim.kill(this.raidEnt); this.sim.clear(o => o.raider); this.raidEnt = null; } else this.dropRaid();
    }
    if (b.st === 2 && this.raidPaid !== b.id) {
      this.raidPaid = b.id; const mine = b.by.find(r => r[0] === this.seat);
      if (mine) { const cr = 1000 + this.d.lvl * 150; this.d.raids++; this.credits(cr); this.bonus(T.raidScore); this.gainXp(xpNeed(this.d.lvl) * 0.8); this.emit('raidwon', { name: FOES[R.foe].name, cr, share: mine[1] / b.max, n: b.by.length }); this.save(); this.emit('publish'); }
    }
    if (here && !this.raidEnt) {
      const [x, z] = this.sim.L.raid;
      this.raidEnt = this.sim.spawn(R.foe, x, z, { exact: 1, hpK: 1.6, props: { raid: b.id } });
      // Other gunters answer the call when nobody else is around.
      if (![...this.peers.values()].some(p => p.zone === this.zone)) {
        const kinds = this.sim.L.giant ? ['g_aech', 'g_shoto'] : ['gunter', 'gunter2'];
        kinds.forEach((t, i) => { const a = this.sim.ally(t, { raider: true, name: ['Gunter Vex', 'Gunter Moth'][i] }); const s = this.sim.freeSpot(x, z, 14 * this.sim.k, this.raidEnt.y); Object.assign(a, s, { post: s }); if (!this.sim.L.giant) a.d.look = CROWDS.adventurer[(b.id + i * 3) % CROWDS.adventurer.length]; });
      }
    }
    if (this.raidEnt) this.raidEnt.hp = this.raidEnt.max * b.hp / b.max;
  }
  tickRaid(dt) {
    if (!this.raidsOpen) return;
    if (!this.net) {
      const b = this.local.b;
      // Offline, the next boss turns up somewhere the hero can reach.
      if (b.st !== 1 && this.now() >= b.end) { const ok = LIVE.RAIDS.map((r, i) => i).filter(i => this.canGo(LIVE.RAIDS[i].zone)); if (ok.length) { const i = ok[(b.id + this.local.seed) % ok.length]; LIVE.tick(this.local, this.now()); b.r = i; } }
      else LIVE.tick(this.local, this.now());
    }
    if ((this.raidT = (this.raidT || 0) - dt) <= 0) {
      this.raidT = 0.25;
      if (this.raidAcc >= 1 && this.raidEnt) { const v = Math.min(LIVE.R.maxHit, Math.floor(this.raidAcc)); this.raidAcc -= v; this.command([LIVE.OP.HIT, this.raidEnt.raid, v]); }
      this.syncRaid();
    }
  }
  joinRaid() {
    const r = this.raid; if (r.st !== 1) return;
    const [x, z] = ZONES[r.zone].raid, L = layout(r.zone), d = Math.hypot(x, z) || 1, off = 45 * (L.giant || 1);
    const px = x - x / d * off, pz = z - z / d * off;
    if (this.replay) this.endReplay();
    this.leaveStep(); this.roam = true; this.modal = null;
    this.enter(r.zone, { x: px, z: pz, y: L.ground(px, pz), a: Math.atan2(x - px, z - pz) });
  }
  joinPeer(id) {
    const p = this.peers.get(id); if (!p || !ZONES[p.zone]) return;
    if (this.replay) this.endReplay();
    this.leaveStep(); this.roam = true; this.modal = null;
    this.enter(p.zone, { x: p.x + 1.5, z: p.z + 1.5, y: p.y, a: p.a });
    const s = this.sim.freeSpot(p.x, p.z, 3 * this.sim.k, p.y); this.sim.place({ ...s, a: p.a });
  }

  // ------------------------------------------------------------ the Beta Capsule, as a burst of power in free play
  get canUltra() { return this.relics.includes('capsule') && !this.run && this.sim.canFight && !this.sim.L.indoor && !this.sim.L.void; }
  ultra() {
    if (!this.canUltra || this.ultraT > 0) return;
    if (this.ultraCd > 0) return this.toast(`The capsule recharges in ${Math.ceil(this.ultraCd)} s`, 'deny');
    this.ultraWas = this.sim.p.form; this.ultraT = T.ultraTimeS; this.ultraCd = T.ultraCooldownS;
    this.sim.setForm('ultra'); this.sim.p.hp = this.sim.st.hp; this.fx('transform');
  }

  // ------------------------------------------------------------ per step
  step(dt, inp = {}) {
    const sim = this.sim; if (!sim) return;
    this.t += dt; this.clock += dt;
    if (this.modal) { this.modal.t += dt; sim.frozen = true; sim.step(dt); this.drain(); this.tickRaid(dt); return; }
    sim.frozen = false;
    if (this.channel) {
      const c = this.channel; c.t += dt;
      if (Math.hypot(inp.mx || 0, inp.mz || 0) > 0.3 && c.t > 0.3) this.channel = null;
      else { inp = {}; if (c.t >= c.dur) { this.channel = null; this.run.held = true; this.trigger(); } }
    }
    if (inp.use) this.interact();
    if (inp.ultra) this.ultra();
    if (this.sim !== sim || this.modal) { this.drain(sim); return; }
    sim.step(dt, inp);
    this.drain();
    if (this.ultraCd > 0) this.ultraCd -= dt;
    if (this.ultraT > 0 && (this.ultraT -= dt) <= 0) { this.ultraT = 0; sim.setForm(this.ultraWas); }
    this.tickRun(dt);
    if (this.sim !== sim) return;
    this.tickWorld(dt); this.tickRaid(dt);
    if ((this.saveT += dt) > T.autosaveS) this.save();
    this.updateGoal(); this.findPrompt();
  }
  drain(sim = this.sim) {
    for (const e of sim.events) {
      switch (e.k) {
        case 'loot': if (e.c.kind === 'coin' && !this.replay) this.credits(e.c.v); break;
        case 'kill':
          if (!e.e.raid && !this.replay) { this.d.kills = Math.min(LIVE.LIMITS.kills, this.d.kills + 1); if (!e.e.add) this.gainXp(xpNeed(this.d.lvl) * T.xpPerKillFrac * Math.min(6, e.e.d.hp)); }
          break;
        case 'raidhit': if (e.e === this.raidEnt) this.raidAcc += e.frac * LIVE.R.bossHp * (e.ally ? 0.6 : 1); break;
        case 'died': {
          this.deaths++;
          if (this.run?.s.k === 'fight') { if (FEEL.assist) sim.assist = Math.max(T.assistFloor, sim.assist * T.assistPerDeath); }
          else if (!this.raidEnt && !this.replay) { e.lost = Math.floor(this.d.cr * T.deathCreditLossFrac); this.credits(-e.lost); }
          e.why = e.src?.name ? `Defeated by ${e.src.name}` : 'You were defeated';
          break;
        }
        case 'respawn': {
          const run = this.run;
          if (run?.s.k === 'fight' && run.wave && sim.p.inv > 1) { sim.clear(o => o.tag === 'story' && !o.npc || o.add?.tag === 'story'); run.wave--; run.foes = []; run.gap = 0; if (run.wave) this.wave(run, run.s.waves, run.at, 'story', run.s); }
          if (this.side?.run && sim.p.inv > 1) { sim.clear(o => o.tag === 'side' || o.add?.tag === 'side'); this.side.run = null; }
          break;
        }
      }
      this.events.push(e);
    }
    sim.events.length = 0;
  }
  tickRun(dt) {
    const run = this.run; if (!run || this.modal) return;
    const s = run.s, sim = this.sim, p = sim.p, k = sim.k; run.t += dt;
    if (p.dead) return;
    if (run.phase !== 'seek') return;
    if (this.immediate && !run.manual) { if ((run.wait -= dt) <= 0) this.trigger(); return; }
    if (run.t > T.hintAfterS && !run.hinted) { run.hinted = true; this.emit('late'); }
    switch (s.k) {
      case 'go': if (dist(p, run.at) < T.arriveM * k * (sim.L.indoor ? 0.7 : 1) * (s.fly ? 1.6 : 1) && Math.abs(p.y - run.at.y) < 6 * k) this.trigger(); break;
      case 'get':
        for (const it of this.items) if (!it.got && dist(p, it) < T.pickupM * k && Math.abs(p.y - it.y) < 4) { it.got = true; this.emit('got', { it, n: this.items.filter(i => i.got).length, of: run.total }); this.save(); }
        if (this.items.every(i => i.got)) { this.items = []; this.complete(); }
        break;
      case 'fight': if (this.runFight(run, s.waves, run.at, 'story', dt, s)) { sim.checkpoint = null; this.complete(); } break;
    }
  }
  tickWorld(dt) {
    const sim = this.sim, p = sim.p;
    for (const pg of this.pages) if (!pg.got && dist(p, pg) < T.pickupM * sim.k && Math.abs(p.y - pg.y) < 5 * sim.k) {
      pg.got = true; setBit(this.d, 'lore', pg.n); this.bonus(T.loreScore); this.credits(100 + this.d.lvl * 20); this.emit('lore', { n: pg.n, page: LORE[pg.n], pg }); this.save();
    }
    const c = this.side;
    if (c && c.zone === this.zone && !p.dead && !this.replay && !(this.run?.s.k === 'fight')) {
      c.run ||= { wave: 0, foes: [] };
      if (this.runFight(c.run, c.foes, this.spot(c.at), 'side', dt)) {
        this.d.side |= 1 << c.i; this.credits(c.cr); this.bonus(T.sideScore); this.gainXp(xpNeed(this.d.lvl) * 0.6);
        this.emit('sidedone', { c }); this.side = null; this.save(); this.emit('publish');
      }
    }
  }

  updateGoal() {
    const sim = this.sim, run = this.run, q = this.quest, s = this.stepDef, p = sim.p;
    let g = null;
    if (run) {
      g = { title: q.title, ch: q.n, text: s.goal || '', at: run.at, kind: s.k, i: this.cur.st, n: q.steps.length };
      if (s.k === 'talk' && run.cast[s.who] && !s.cast?.[s.who]) g.at = run.cast[s.who];
      if (s.k === 'get') { const left = this.items.filter(i => !i.got); g.count = `${run.total - left.length}/${run.total}`; g.at = left.sort((a, b) => dist(a, p) - dist(b, p))[0] || run.at; }
      if (s.k === 'fight' && run.wave && !run.resumed) { const left = run.foes.filter(e => !e.dead && !e.done); g.count = `${s.waves.length > 1 ? `Wave ${run.wave}/${s.waves.length} · ` : ''}${left.length} left`; g.at = left.sort((a, b) => dist(a, p) - dist(b, p))[0] || run.at; g.fighting = true; }
      if (s.k === 'travel') { g.at = run.exit; g.travel = !run.exit; g.to = s.to; }
      if (this.immediate && run.manual) { g.travel = true; g.at = null; }
    } else if (q) g = { title: q.title, ch: q.n, text: `Continue the Hunt: ${ZONES[s.zone].name}`, travel: true, resume: true, to: s.zone, kind: 'resume' };
    else g = { title: 'The Hunt is won', ch: 40, text: 'The OASIS is yours. Take contracts, hunt world bosses, find lost pages.', kind: 'free' };
    const c = this.side;
    this.sideGoal = c ? { title: c.title, text: c.zone === this.zone ? (c.run?.wave ? `${c.run.foes.filter(e => !e.dead).length} foes left` : c.text) : `Travel to ${ZONES[c.zone].name}`, at: c.zone === this.zone ? this.spot(c.at) : null, to: c.zone } : null;
    this.goal = g;
  }

  findPrompt() {
    const sim = this.sim, p = sim.p, run = this.run, k = sim.k; let best = null, bd = 1e9;
    const offer = (o, label, act, extra = {}) => { const d = dist(p, o) - (extra.bias || 0); if (d < (T.interactM + (extra.pad || 0)) * k && Math.abs(p.y - o.y) < 4 * k && d < bd) { bd = d; best = { label, act, x: o.x, y: o.y, z: o.z, ...extra }; } };
    if (p.dead || this.channel) { this.prompt = null; return; }
    if (run && run.phase === 'seek') {
      const s = run.s, verb = s.verb || s.pre || { talk: `Talk to ${CAST[s.who]?.name}`, quiz: s.title || 'Think it over', play: `Play ${GAMES[s.game]?.name}`, travel: s.goal, use: 'Examine' }[s.k];
      if (this.goal?.travel) best = { label: s.k === 'travel' ? s.goal : verb || s.goal, act: () => this.trigger(), story: true, anywhere: true };
      else if (run.exit) offer(run.exit, s.goal, () => this.trigger(), { story: true, bias: 3, pad: 3 });
      else if (['talk', 'use', 'quiz', 'play'].includes(s.k) && run.at) offer(this.goal.at || run.at, verb, () => this.trigger(), { story: true, bias: 3, pad: 2 });
    }
    if (!best?.story || best.anywhere) {
      const keep = best; if (keep) bd = 1e9;
      for (const e of sim.L.exits) {
        if (run && (run.exit === e || (e.to[0] !== '*' && (sim.L.story || this.replay)))) continue;
        if (run && e.to[0] !== '*' && run.s.k === 'fight') continue;
        if (!this.exitOpen(e)) continue;
        if (run && e.to === '*back') continue;
        offer(e, e.label || ZONES[e.to]?.name, () => this.useExit(e), { kind: e.kind });
      }
      for (const e of sim.ents) if (e.npc && !e.story && !e.hidden) {
        if (e.n.shop) offer(e, `Trade with ${e.name}`, () => this.panel('shop'), { pad: 1.5, kind: 'shop' });
        else if (e.n.side) offer(e, `Contracts from ${e.name}`, () => this.panel('contracts', { giver: e.who }), { pad: 1, kind: 'side' });
      }
      if (!best) best = keep;
    }
    this.prompt = best;
  }
  interact() { if (this.modal || !this.prompt) return false; const a = this.prompt.act; this.prompt = null; this.emit('use'); a(); return true; }
  /** The "go to objective" key: resume or travel. */
  follow() {
    if (this.modal) return;
    if (this.goal?.resume) return this.resume();
    if (this.goal?.travel) return this.trigger();
    if (this.sideGoal && !this.sideGoal.at && !this.run) return this.travel(this.sideGoal.to);
  }
  useExit(e) {
    if (e.to === '*back') return this.travel(this.canGo(this.back) ? this.back : 'ludus');
    if (e.to === '*map' || e.to === '*board' || e.to === '*shop') return this.panel(e.to.slice(1));
    if (e.to[0] === '*') return this.openGame(e.to.slice(1));
    if (this.run) { this.leaveStep(); this.roam = true; }
    this.enter(e.to, e.at);
  }
  panel(id, o = {}) { if (this.modal && this.modal.k !== 'panel') return; this.open({ k: 'panel', id, ...o }); }
}

export function loreZone(q) {
  const ok = id => !ZONES[id].story && !ZONES[id].void;
  if (ok(q.zone)) return q.zone;
  const s = q.steps.find(s => ok(s.zone)); if (s) return s.zone;
  return ['incipio', 'ludus', 'gygax'][q.n % 3];
}
