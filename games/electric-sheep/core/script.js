// The vocabulary chapters are written in. `io` is either the live front end
// or a headless stand-in for tests. Every decision passes through `decide`,
// so a chapter can be resumed by replaying its decision log and skipping ahead to the same step.
import * as G from './rpg.js';
import { Interview, autoplay } from './vk.js';
import { T } from './tuning.js';
import { direct, STOCK } from './voice.js';

export class Abort extends Error {}

export class Script {
  // `replay` holds past decisions; `ahead` is how many steps past the last of them to skip.
  constructor(sheet, io, { cases = {}, codex = {}, replay = [], ahead = 0, chapter = 1, who = 'deckard' } = {}) {
    this.at = 0; this.resuming = replay.length > 0 || ahead > 0;
    this.who = who;
    this.s = sheet; this.io = io; this.cases = cases; this.book = codex; this.chapter = chapter;
    this.replay = replay.slice(); this.log = []; this.dead = false; this.tmp = new Set();
    this.tally = { xp: 0, cash: 0, emp: 0, found: [], results: [] };
    this.where = null; this.present = {};
    this.ahead = Math.max(ahead, ...this.replay.slice(this.replay.findLastIndex(e => !e?.edit) + 1).map(e => e.at || 0));
  }
  get skipping() { return this.replay.length > 0 || this.ahead > 0; }
  live() { if (this.dead) throw new Abort(); }
  // Reapply case-file edits at the step where they were made.
  drain(all) { while (this.replay[0]?.edit && (all || (this.replay[0].at || 0) <= this.at)) { const e = this.replay.shift(); G.edit(this.s, e.edit); this.log.push(e); } }
  async arrive() {
    this.drain();
    if (this.resuming && !this.skipping) { this.resuming = false; await this.io.resync?.(this); this.live(); }
  }
  edit(op, id) { if (this.skipping || !G.edit(this.s, [op, id])) return false; this.log.push({ edit: [op, id], at: this.at }); this.io.saved?.(this); return true; }
  async out(fn, ...a) {
    this.live(); await this.arrive();
    if (this.skipping) {
      if (!this.replay.some(e => !e?.edit)) this.ahead--;
      this.at++; await this.io.ghost?.(fn, a); this.live(); this.drain();
      return undefined;
    }
    this.io.saved?.(this);
    const r = await this.io[fn]?.(...a); this.live(); this.at++; return r;
  }
  async decide(fn, ...a) {
    this.live(); this.drain(true);
    if (this.replay.length) { const v = this.replay.shift(); this.log.push(v); this.at = 0; await this.io.ghost?.(fn, a); this.drain(); return v; }
    this.ahead = 0; await this.arrive();
    this.io.saved?.(this);
    const v = await this.io[fn](...a); this.live();
    this.log.push(v); this.at = 0; this.io.saved?.(this);
    return v;
  }

  // ---------------------------------------------------------------- staging
  async scene(set, o = {}) { this.where = set; this.present = { ...(o.cast || {}) }; this.staging = { set, o }; await this.out('scene', set, o); }
  shot(s, o) { return this.out('shot', s, o); }
  async enter(key, spec, o) { this.present[key] = spec; await this.out('enter', key, spec, o); }
  async exit(key, o) { delete this.present[key]; await this.out('exit', key, o); }
  act(key, what, arg) { return this.out('act', key, what, arg); }
  fx(name, arg) { return this.out('fx', name, arg); }
  wait(sec) { return this.out('wait', sec); }
  card(title, sub, kicker, o) { return this.out('card', title, sub, kicker, o); }

  // ---------------------------------------------------------------- words
  say(who, text, expr, o) { return this.out('line', { who, voice: who, raw: text, face: expr, ...direct(text, expr), ...o }); }
  narrate(text, o) { return this.out('line', { who: null, voice: 'narrator', kind: 'narr', raw: text, ...direct(text), ...o }); }
  think(text, o) { return this.out('line', { who: null, voice: this.who, kind: 'think', raw: text, ...direct(text), ...o }); }
  // Speak under another name, e.g. a voice behind a door.
  alias(who, name, block, o = {}) { return this.talk(block, { ...o, name, alias: who }); }
  // Several lines at once: "who.expr: text" per line; ">" narrates, "~" thinks.
  async talk(block, o) {
    for (const raw of block.split('\n')) {
      const l = raw.trim(); if (!l) continue;
      if (l[0] === '>') await this.narrate(l.slice(1).trim(), o);
      else if (l[0] === '~') await this.think(l.slice(1).trim(), o);
      else { const m = /^(\w+)(?:\.(\w+))?:\s*(.*)$/.exec(l); if (!m) throw new Error('bad line: ' + l); await this.say(m[1], m[3], m[2], o?.alias && o.alias !== m[1] ? { ...o, name: undefined } : o); }
    }
  }
  doc(title, body, o) { return this.out('doc', { title, body, ...o }); }
  call(who, o) { return this.out('call', who, o); }
  hangup() { return this.out('call', null); }

  // ---------------------------------------------------------------- choices
  // options: [{ t, v, need:[stat,n], if, emp, tag, once, lock, aloud }]
  // `aloud` is a delivery: once chosen, the lead speaks the quoted text.
  view(options) {
    return options.map((o, i) => (typeof o === 'string' ? { t: o, v: i } : { v: i, ...o })).filter(o => o.if === undefined || o.if)
      .map(o => ({ ...o, locked: !!o.need && !G.passes(this.s, o.need[0], o.need[1]) }));
  }
  async choose(options, prompt, o = {}) {
    const opts = this.view(options);
    if (!opts.length) throw new Error('empty choice');
    const i = await this.decide('choose', opts, prompt, o);
    const pick = opts.find(x => x.v === i && !x.locked) || opts.find(x => !x.locked) || opts[0];
    if (pick.emp) this.emp(pick.emp);
    if (pick.set) this.set(pick.set);
    if (pick.need) this.xp(10, `${G.STATS[pick.need[0]].name} check`);
    if (pick.cash) this.cash(pick.cash);
    if (pick.aloud) await this.say(this.who, `[${pick.aloud}] ${pick.t.replace(/^"|"$/g, '')}`);
    return pick.v;
  }
  // A hub of topics. Each { t, run, end, if, need, again }. Resolves with the ending topic's value.
  async topics(list, prompt, o = {}) {
    const used = new Set();
    for (let n = 0; n < 40; n++) {
      const opts = list.map((x, i) => ({ ...x, v: i, if: !!((x.if === undefined || (typeof x.if === 'function' ? x.if() : x.if)) && (!used.has(i) || x.again) && (!x.after || used.size >= x.after)) }));
      const left = opts.filter(x => x.if);
      if (!left.length) return undefined;
      const i = await this.choose(opts, prompt, { ...o, hub: true });
      used.add(i); const x = list[i];
      const r = await x.run?.();
      if (x.end) return r ?? x.v ?? i;
    }
  }
  // Inspect a set. spots: [{ at, t, run, req, exit, if, again }]
  async explore({ goal, spots, need, done = 'Move on' }) {
    const seen = new Set(); const req = spots.map((s, i) => (s.req ? i : -1)).filter(i => i >= 0);
    const enough = () => (need !== undefined ? seen.size >= need : req.every(i => seen.has(i)));
    for (let n = 0; n < 60; n++) {
      const open = spots.map((s, i) => ({ ...s, v: i, seen: seen.has(i) })).filter(s => (s.if === undefined || (typeof s.if === 'function' ? s.if() : s.if)) && (!s.exit || enough()));
      const canLeave = enough() && !spots.some(s => s.exit);
      const i = await this.decide('explore', { goal, spots: open, leave: canLeave ? done : null, left: need !== undefined ? Math.max(0, need - seen.size) : req.filter(r => !seen.has(r)).length });
      if (i === -1) { if (canLeave) return; continue; }
      const s = spots[i]; if (!s) continue;
      const first = !seen.has(i); seen.add(i);
      if (first && !s.exit) this.xp(5);
      if (!first && s.again === undefined && !s.exit) { await this.narrate(s.rep || STOCK.rep); continue; }
      const r = await s.run?.(first);
      if (s.exit || r === 'leave') return i;
    }
  }

  // ---------------------------------------------------------------- sheet
  has(f) { return this.tmp.has(f) || G.flag(this.s, f); }
  set(f, on = true) { G.setFlag(this.s, f, on); }
  note(f) { this.tmp.add(f); } // clue for this chapter only
  emp(n) { G.feel(this.s, n); this.tally.emp += n; this.cue('emp', n); }
  cash(n, why) { G.addCash(this.s, n); this.tally.cash += n; this.cue('cash', n, why); }
  xp(n, why) { const up = G.gainXp(this.s, n); this.tally.xp += n; this.cue('xp', n, why); if (up) this.cue('level', G.levelOf(this.s.xp)); }
  stat(id) { return G.stat(this.s, id); }
  cue(...a) { if (!this.skipping) this.io.cue?.(...a); }
  learn(id) {
    const i = Object.keys(this.book).indexOf(id);
    if (i < 0) throw new Error('no codex entry ' + id);
    if (knows(this.s, i)) return;
    know(this.s, i); this.tally.found.push(id); G.gainXp(this.s, 5); this.tally.xp += 5; this.cue('codex', id);
  }
  retire(name, n = 1) { this.s.kills = Math.min(99999, this.s.kills + n); this.cash(T.bountyDollars * n, `Bounty: ${name}`); }
  give(id) { G.grant(this.s, id); this.cue('pet', id); }
  lose(id) { G.take(this.s, id); }
  owns(id) { return G.owns(this.s, id); }
  get pets() { return G.ANIMALS.filter(a => G.owns(this.s, a.id)); }

  // ---------------------------------------------------------------- trials
  mods(extra = {}) {
    const m = G.interviewMods(this.s, this.io.assist);
    return { ...m, ...extra, patience: extra.fixed ? 0 : m.patience + (extra.patience || 0), flags: [...this.s.flags, ...this.tmp, ...(extra.flags || [])] };
  }
  async interview(id, o = {}) {
    const c = typeof id === 'string' ? this.cases[id] : id;
    if (!c) throw new Error('no case ' + id);
    const subj = { ...c, ...o.patch };
    const iv = new Interview(subj, this.mods(o.mods));
    if (o.heat) iv.addHeat(o.heat);
    if (this.partial && !this.replay.some(e => !e?.edit)) { iv.restore(this.partial); this.partial = null; }
    // recorded as [verdict, [[qid, mark], ...], broke]
    const rec = await this.decide('interview', iv, o);
    const res = rec.result || replayInterview(new Interview(subj, { ...this.mods(o.mods), patience: 99 }), rec);
    this.s.judged = Math.min(99999, this.s.judged + 1); if (res.right) this.s.right = Math.min(99999, this.s.right + 1);
    this.tally.results.push(res);
    for (const f of iv.flags) if (f.startsWith('k_')) this.tmp.add(f);
    for (const [qid] of rec.marks || []) for (const f of [].concat(iv.qs.get(qid)?.sets || [])) this.tmp.add(f);
    this.xp(res.xp, o.hidden || subj.hidden ? 'Interview' : `Interview: grade ${res.grade}`);
    return res;
  }
  async duel(o) { const r = await this.decide('duel', { ease: this.ease(), ...o }); this.xp(20 + (r.perfect || 0) * 10, 'Standoff'); return r; }
  async fly(o) { const r = await this.decide('fly', { ease: 1 + (this.stat('hand') - 1) * 0.05, ...o }); if (r.passed) this.xp(r.passed * 2, 'Clean flying'); return r; }
  async climb(o) { const r = await this.decide('climb', { ease: (G.hasPerk(this.s, 'fusion') ? 1.4 : 1) * (1 + (this.stat('hand') - 1) * 0.04), ...o }); this.xp(15, 'Fusion'); return r; }
  async search(o) { const r = await this.decide('search', { ease: 1 + (this.stat('eye') - 1) * 0.08, ...o }); this.xp(15, 'Found'); return r; }
  async haggle(o) { return this.decide('haggle', { purse: this.s.cash, charm: this.stat('heart') + this.stat('nerve') - 2, ...o }); }
  async dial(o = {}) {
    const code = await this.decide('dial', o);
    if (G.MOODS.some(m => m.code === code)) { this.s.mood = code; this.cue('mood', code); }
    return code;
  }
  ease() { return 1 + (this.stat('hand') - 1) * 0.06 + (G.hasPerk(this.s, 'quick') ? 0.3 : 0); }
}

export function record(iv, res) { return { v: res.verdict, marks: iv.log.map(e => [e.id, e.mark]), broke: res.broke, left: iv.patience }; }
export function replayInterview(iv, rec) {
  for (const [id, m] of rec.marks) { const q = iv.qs.get(id); if (!q) continue; iv.over = null; iv.measure(q); iv.mark(m); }
  iv.patience = rec.left || 0; iv.over = rec.broke ? 'broke' : null;
  return iv.judge(rec.v);
}

// codex bitset as hex
export function knows(s, i) { const c = parseInt(s.seen[i >> 2] || '0', 16); return !!(c & (1 << (i & 3))); }
export function know(s, i) {
  const a = s.seen.padEnd((i >> 2) + 1, '0').split(''); a[i >> 2] = (parseInt(a[i >> 2], 16) | (1 << (i & 3))).toString(16); s.seen = a.join('');
}

// Headless front end. `policy(kind, data, n)` may steer decisions.
export function autopilot(policy = () => undefined, trace) {
  let n = 0; const pick = (k, d, def) => { const v = policy(k, d, n++); return v === undefined ? def() : v; };
  const log = k => (...a) => { trace?.(k, ...a); };
  const io = { assist: false };
  for (const k of ['scene', 'shot', 'enter', 'exit', 'act', 'fx', 'wait', 'card', 'line', 'doc', 'call', 'cue']) io[k] = log(k);
  io.choose = (opts, prompt, o) => pick('choose', { opts, prompt, o }, () => { const ok = opts.filter(x => !x.locked); return ok[0].v; });
  io.explore = d => pick('explore', d, () => { const s = d.spots.find(x => !x.seen && !x.exit) || d.spots.find(x => x.exit); return s ? s.v : -1; });
  io.interview = (iv, o) => pick('interview', { iv, o }, () => record(iv, autoplay(iv)));
  io.duel = o => pick('duel', o, () => ({ won: true, perfect: 1, hurt: 0 }));
  io.fly = o => pick('fly', o, () => ({ passed: o.gates || 10, total: o.gates || 10 }));
  io.climb = o => pick('climb', o, () => ({ struck: 1 }));
  io.search = o => pick('search', o, () => ({ found: true }));
  io.haggle = o => pick('haggle', o, () => ({ deal: o.purse >= o.floor, price: Math.min(o.purse, o.ask) }));
  io.dial = o => pick('dial', o, () => (o.codes || [481])[0]);
  return io;
}
