// Runs one chapter of the campaign: scenes, spoken lines, objectives and stage directions.
import { STORY } from './story.js';
import { level } from './levels.js';
import { Sim, idleInput } from './sim.js';
import { makeTask, Flight, readOptions, READS, VERDICTS } from './tasks.js';
import { T, ON, FOES } from './tuning.js';
import { clamp, dampAngle, wrap, hashStr } from './util.js';

export const CHAPTERS = STORY.filter(c => c.n > 0);
export const chapter = n => STORY.find(c => c.n === n);
export const BARKS = Object.fromEntries(chapter(0).scenes[0].steps.map(s => [s.kind, s.bg]));
export const ANIMALS = new Set(['sheep', 'horse', 'ostrich', 'raccoon', 'owl', 'goat', 'rabbits', 'donkey']);
export const NAMES = { n: '', rick: 'Rick Deckard', isidore: 'J.R. Isidore', iran: 'Iran', rachael: 'Rachael Rosen', pris: 'Pris', roy: 'Roy Baty', irmgard: 'Irmgard Baty', luba: 'Luba Luft',
  bryant: 'Inspector Bryant', resch: 'Phil Resch', garland: 'Inspector Garland', buster: 'Buster Friendly', mercer: 'Wilbur Mercer', eldon: 'Eldon Rosen', barbour: 'Bill Barbour',
  ann: 'Ann Marsten', polokov: 'Kadalyi', crams: 'Officer Crams', sloat: 'Hannibal Sloat', milt: 'Milt Borogrove', pilsen: 'Mrs. Pilsen', amanda: 'Amanda Werner', dealer: 'Animal dealer', dealer2: 'Animal dealer',
  announcer: 'Television', klugman: 'Mrs. Klugman', mcrae: 'Animal maker', ackers: 'Mr. Ackers', operator: 'Dispatch', french: 'Miss French', sergeant: 'Desk sergeant', clerk: 'Shop clerk',
  stagehand: 'Stagehand', param: 'Television expert', scruggs: 'Radio', voices: 'The fused', shopgirl: 'Supply clerk', foe1: 'Gunman', foe2: 'Gunwoman', partner: 'Partner' };
export const lineSec = s => Math.max(T.minLineSec, s.text.length / T.readCharsPerSec + 0.6);
export const each = (steps, f) => { for (const s of steps) { f(s); for (const o of s.opts || s.qs || []) each(o.steps, f); } };

// Bounty carried into a chapter, ignoring the remembered one.
export function bountyBefore(n) {
  let b = 0; for (const c of CHAPTERS) if (c.n > 1 && c.n < n) for (const sc of c.scenes) each(sc.steps, s => { if (s.t === 'do' && s.cmd === 'bounty') b += +s.args[0]; });
  return b;
}
export function looksIn(sc) {
  const out = new Set(); const add = l => { if (!ANIMALS.has(l)) out.add(l); };
  for (const c of sc.cast) add(c.look);
  each(sc.steps, s => { if (s.t === 'do' && s.cmd === 'put') { const [i, l] = s.args[0].split('='); add(l || i); } if (s.t === 'fight') for (const k of s.foes) { (FOES[k].looks || []).forEach(add); if (FOES[k].summon) (FOES[FOES[k].summon].looks || []).forEach(add); } });
  return [...out];
}

// Things that come and go over the course of the story.
export function tagsFor(n) {
  const t = new Set();
  if (n > 6) t.add('furn'); if (n < 19) t.add('pristv'); else t.add('pristv2'); if (n === 14) t.add('meal'); if (n >= 15) t.add('goatpen');
  return t;
}
const AFTER = { '6:pris': ['+furn'], '13:ktable': ['+meal'], '18:pristv': ['-pristv'], '18:tvspot': ['+pristv2'], '22:stove': ['+toadbox'] };
// Every spoken line of a chapter.
export function linesOf(ch) { const out = []; for (const sc of ch.scenes) { for (const l of sc.looks) each(l.steps, s => s.t === 'say' && out.push(s)); each(sc.steps, s => { if (s.t === 'say') out.push(s); for (const b of s.bg || []) out.push(b); }); } return out; }

export class Game {
  // o: { ch, scene, step, diff, voice: {start(line)->sec|0, stop()}, touch, assist, auto }
  constructor(o = {}) {
    this.o = o; this.ch = chapter(o.ch || 1); this.voice = o.voice || null;
    this.events = []; this.bounty = bountyBefore(this.ch.n); this.stasis = this.ch.n > 16; this.deaths = 0; this.time = 0;
    this.score = { right: 0, asked: 0, kills: 0, shots: 0, hits: 0, pts: o.pts || 0, gates: 0, found: 0 }; this.buff = 0; this.skipped = false; this.over = false; this.picks = {};
    this.enter(clamp(o.scene || 0, 0, this.ch.scenes.length - 1), o.step || 0);
  }
  emit(t, o = {}) { o.t = t; this.events.push(o); }

  enter(i, step = 0) {
    this.hush();
    this.bank();
    const sc = this.sc = this.ch.scenes[i]; this.si = i;
    const L = this.L = level(sc.level, sc.variant);
    each(sc.steps, s => { if (s.t === 'do' && s.cmd === 'open') L.setDoor(s.args[0], false); });
    this.sim = new Sim(L, { seed: hashStr(this.ch.n + ':' + i), diff: this.o.diff, touch: this.o.touch, assist: this.o.assist, stasis: this.stasis, god: this.o.god });
    const m = L.marks[sc.at]; this.sim.place(m.x, m.z, m.yaw); this.sim.eyeLock = m.eye;
    if (m.eye) this.sim.p.eye = m.eye;
    this.sim.kit(sc.kit || 'none');
    this.cast = new Map(); this.fx = {};
    if (sc.steps.find(s => s.t === 'do' && s.cmd === 'sfx' && /^tv/.test(s.args[0]))?.args[0] === 'tvon') this.fx.tv = 0;
    this.taken = new Set(); this.tags = tagsFor(this.ch.n); this.tries = 0; this.cpSpot = null; this.flight = null;
    const fl = sc.steps.find(s => s.t === 'fly'); if (fl) this.flight = new Flight(fl.kind);
    for (const c of sc.cast) this.put(c.id, c.look, c.at, c.pose);
    this.looks = sc.looks.map(l => ({ ...l, seen: false }));
    this.props = new Map();
    sc.steps.forEach((s, i) => { for (const n of [].concat(s.at || [])) { const th = L.marks[n]?.thing; if (th && th !== 'weeds' && !this.props.has(n)) this.props.set(n, th === 'toad' ? 0 : Math.max(0, i - (th === 'book' ? 0 : 1))); } });
    this.stack = [{ steps: sc.steps, i: 0 }]; this.act = null; this.line = null; this.gap = 0.6; this.bg = []; this.bgLine = null; this.bgT = 0; this.choice = null; this.downT = 0; this.cp = 0; this.endT = 0;
    this.sceneT = 0; this.aside = null;
    // resume: replay stage directions up to the saved step
    step = clamp(step, 0, sc.steps.length);
    for (let k = 0; k < step; k++) this.replay(sc.steps[k]);
    this.stack[0].i = step; this.cp = step;
    if (step) { const s = this.lastSpot; if (s) this.sim.place(s.x, s.z, s.yaw); }
    this.lastSpot = null;
    this.opening(step);
    this.emit('scene', { sc, i });
  }
  // Someone busy with their own affairs, who keeps facing the way they were placed.
  aloof(c, d) { return c.id === 'luba' && this.sc.level === 'opera' || c.id === 'papageno' || c.id === 'clerk' || (c.id === 'luba' && this.sc.level === 'museum' && d > 5) || /^v\d|guard|cop/.test(c.id) || c.id === 'mercer' && !!this.L.meta.path; }
  // A scene that opens in conversation opens facing the people in it, and they face the player.
  opening(step) {
    const p = this.sim.p, who = new Set();
    for (let k = step; k < this.sc.steps.length; k++) {
      const s = this.sc.steps[k]; if (s.t === 'do') continue; if (s.t !== 'say') break;
      if (!s.wire && !s.inner) who.add(s.who);
    }
    this.lastFocus = null;
    const near = [...this.cast.values()].filter(c => who.has(c.id) && !c.animal && c.pose !== 'dead' && Math.hypot(c.x - p.x, c.z - p.z) < 9 && Math.abs(c.y - p.y) < 2);
    if (!near.length) return;
    let x = 0, z = 0;
    for (const c of near) {
      const d = Math.hypot(c.x - p.x, c.z - p.z) || 1; x += (c.x - p.x) / d; z += (c.z - p.z) / d;
      if (!c.pose && !this.aloof(c, d)) c.yaw = Math.atan2(p.x - c.x, p.z - c.z);
    }
    const c = near.find(c => c.id === [...who].find(w => near.some(o => o.id === w)));
    this.lastFocus = c.id;
    const one = Math.atan2(c.x - p.x, c.z - p.z), all = Math.atan2(x, z);
    p.yaw = Math.hypot(x, z) > near.length * 0.9 ? all : one;
  }
  bank() { if (!this.sim || this.sim.banked) return; this.sim.banked = true; for (const k of ['kills', 'shots', 'hits']) this.score[k] += this.sim.stats[k]; this.score.pts += this.sim.stats.score; }
  get points() { return this.score.pts + (this.sim.banked ? 0 : this.sim.stats.score); }
  after(s) { for (const t of AFTER[`${this.ch.n}:${s.at}`] || []) t[0] === '+' ? this.tags.add(t.slice(1)) : this.tags.delete(t.slice(1)); }
  replay(s) {
    if (s.t === 'use') this.after(s);
    if (s.t === 'task' && s.at) this.taken.add(s.at);
    if (s.t === 'do') this.exec(s, true);
    else if (s.t === 'choose') each(s.opts[0].steps, q => q.t === 'do' && this.exec(q, true));
    else if (s.t === 'go' || s.t === 'use' || (s.t === 'task' && s.at)) { const q = this.spot(s.at); if (q) this.lastSpot = q; }
    else if (s.t === 'seek') { for (const a of s.at) this.taken.add(a); this.lastSpot = this.spot(s.at[s.at.length - 1]); }
    else if (s.t === 'fight') { const z = this.L.zones[s.zone || '-']; if (z && s.zone) { const q = z[0], prev = this.lastSpot || this.sim.p; if (Math.hypot(q.x - prev.x, q.z - prev.z) > 30) this.lastSpot = { x: q.x, z: q.z, yaw: 0 }; } }
  }
  spot(name) {
    const c = this.cast.get(name);
    if (c) { const m = this.L.marks[name]; if (m?.t) return m; const a = Math.atan2(this.sim.p.x - c.x, this.sim.p.z - c.z), s = this.L.snap(c.x + Math.sin(a) * 1.6, c.z + Math.cos(a) * 1.6); return { x: s.x, z: s.z, yaw: Math.atan2(c.x - s.x, c.z - s.z) }; }
    return this.L.marks[name];
  }
  // Where to look for a target.
  aimAt(name) {
    const c = this.cast.get(name);
    if (c && !c.gone) return { x: c.x, y: c.y + (c.animal ? ({ horse: 1.5, ostrich: 1.6, donkey: 1.1, sheep: 0.8, goat: 0.8, owl: 0.25 }[c.look] || 0.3) : c.pose === 'sit' ? 1.15 : c.pose === 'kneel' || c.pose === 'dead' ? 0.6 : 1.55), z: c.z, who: c };
    const m = this.L.marks[name]; if (!m) return null;
    return m.t ? { x: m.t[0], y: m.t[1], z: m.t[2], m } : { x: m.x, y: m.y + 1, z: m.z, m };
  }

  put(id, look, at, pose = '') {
    const m = this.L.marks[at]; if (!m) return null;
    let x = m.ax ?? m.x, z = m.az ?? m.z;
    const p = this.sim.p;
    if (!pose && m.ax === undefined && Math.hypot(x - p.x, z - p.z) < 1) {
      // never inside the player: stand a pace away, ahead if there is room
      for (let k = 0; k < 12; k++) {
        const a = p.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.52, qx = p.x + Math.sin(a) * 1.5, qz = p.z + Math.cos(a) * 1.5;
        if (this.L.free(qx, qz, 0.3) && this.L.sees(p.x, p.y + 1.5, p.z, qx, p.y + 1.5, qz)) { x = qx; z = qz; break; }
      }
    }
    const c = { id, look, x, z, y: this.L.floorAt(x, z) + (m.ay || 0) + (m.seat || 0), yaw: m.ayaw ?? m.yaw, home: m.ayaw ?? m.yaw, pose, animal: ANIMALS.has(look), path: null, speed: 0, fixed: m.ax !== undefined };
    this.cast.set(id, c); this.emit('cast', { c }); return c;
  }
  send(c, at, pose, leave) {
    const m = this.L.marks[at]; if (!c || !m) return;
    c.pose = ''; c.after = pose || ''; c.leave = !!leave; c.goal = m; c.path = this.L.path(c.x, c.z, m.x, m.z) || []; c.path.push({ x: m.x, z: m.z }); c.pi = 0;
  }
  exec(s, instant) {
    const [a, b, c] = s.args, who = this.cast.get(a);
    switch (s.cmd) {
      case 'sfx': if (!instant) this.emit('sfx', { id: a }); if (a === 'tvon') { this.fx.tv = 1; delete this.fx.silence; } if (a === 'tvoff') this.fx.tv = 0; break;
      case 'fx': this.fx[a] = 1; if (a === 'light') delete this.fx.dark; if (a === 'bloom') { delete this.fx.decay; delete this.fx.dim; } if (!instant) this.emit('fx', { id: a }); break;
      case 'bounty': this.bounty += +a; if (!instant) this.emit('bounty', { n: +a }); break;
      case 'kit': this.sim.kit(a); break;
      case 'give': this.stasis = this.sim.stasis = true; if (!instant) this.emit('give', { id: a }); break;
      case 'hurt': if (!instant) this.emit('hurt'); break;
      case 'open': case 'close': this.L.setDoor(a, s.cmd === 'open'); if (!instant) this.emit('door', { id: a, open: s.cmd === 'open' }); break;
      case 'put': { const [i, l] = a.split('='), o = this.put(i, l || i, b, c), p = this.sim.p;
        if (o && !o.animal && !o.pose && !this.aloof(o, Math.hypot(o.x - p.x, o.z - p.z))) o.yaw = Math.atan2(p.x - o.x, p.z - o.z);
        break; }
      case 'hide': if (who) { this.cast.delete(a); this.emit('uncast', { c: who }); } break;
      case 'pose': if (who) { who.was = who.pose; who.pose = b; if (b === 'dead') who.fell = !instant; } break;
      case 'move': case 'leave':
        if (!who) break;
        if (instant) { if (s.cmd === 'leave') this.cast.delete(a); else this.put(a, who.look, b, c); }
        else this.send(who, b, c, s.cmd === 'leave');
        break;
      case 'follow': if (who) { this.cast.delete(a); this.emit('uncast', { c: who }); this.sim.addAlly(a, who.x, who.z, who.look); } break;
    }
  }

  // ------------------------------------------------------------ speech
  say(s) {
    let sec = 0; if (this.voice && !this.rushing) sec = this.voice.start(s) || 0;
    return { ...s, t: 0, dur: sec || lineSec(s), voiced: !!sec, name: NAMES[s.who] ?? s.who };
  }
  hush() { if (this.voice && (this.line || this.bgLine)) this.voice.stop(); this.line = this.bgLine = null; }
  get speaking() { return this.line || this.bgLine; }
  // Pass over the rest of this conversation.
  skipTalk() {
    if (this.aside) { this.aside = null; this.hush(); return; }
    if (this.act && this.act.type !== 'test') { this.hush(); this.bg = []; return; }
    this.hush(); this.gap = 0; this.rushing = true;
    for (let i = 0; i < 200; i++) {
      if (this.act && this.stack.length < 2) break;
      const keep = this.act; this.act = null; this.advance(); if (keep) this.act = keep;
      if (!this.line) { if (this.gap > 0 && !this.choice) { this.gap = 0; continue; } break; }
      this.line = null;
    }
    this.rushing = false; this.gap = 0.2;
  }
  // Give up on the current objective and move on.
  skipAct() {
    const a = this.act; if (!a || a.type === 'test') return false;
    this.skipped = true; this.hush(); this.aside = null; this.bg = [];
    if (this.sim.p.dead) { this.sim.revive(); this.downT = 0; }
    if (a.type === 'fight') this.sim.clearFoes();
    if (a.type === 'seek') for (const n of a.left) this.taken.add(n);
    if (a.s.at && !Array.isArray(a.s.at)) { const q = this.spot(a.s.at); if (q) this.sim.place(q.x, q.z, q.yaw); }
    if (a.fly) a.fly.done = true;
    this.finish(); return true;
  }
  again() { const l = this.speaking; if (!l) return; const sec = this.voice?.start(l) || 0; l.t = 0; l.voiced = !!sec; l.dur = sec || lineSec(l); }
  skip() {
    if (this.line) { if (this.line.t < 0.25) return; this.voice?.stop(); this.line = null; this.gap = 0.05; }
    else if (this.bgLine && this.bgLine.t > 0.25) { this.voice?.stop(); this.bgLine = null; this.bgT = 0.2; }
  }

  // ------------------------------------------------------------ flow
  advance() {
    for (let guard = 0; guard < 50; guard++) {
      if (this.act || this.line || this.choice || this.gap > 0) return;
      const top = this.stack[this.stack.length - 1];
      if (top.i >= top.steps.length) {
        if (this.stack.length > 1) { this.stack.pop(); top.then?.(); continue; }
        if (this.si + 1 < this.ch.scenes.length) { this.leaving = true; this.emit('leave'); }
        else if (!this.over) { this.over = true; this.bank(); this.score.pts += T.chapterPts + Math.max(0, T.flawlessPts - this.deaths * 100); this.emit('end'); }
        return;
      }
      if (this.stack.length === 1) this.cp = top.i;
      const s = top.steps[top.i++];
      if (s.t === 'say') { this.line = this.say(s); if (!this.rushing) this.emit('line', { line: this.line }); return; }
      if (s.t === 'do') { this.exec(s); if (s.cmd === 'move' && this.cast.get(s.args[0])?.path) this.gap = 0.5; continue; }
      if (s.t === 'choose') { this.choice = { text: s.text, opts: s.opts.map(o => o.text), kind: 'choice', s }; this.emit('choice'); return; }
      this.begin(s); return;
    }
  }
  // Called by the host once the screen has faded.
  next() { if (this.leaving) { this.leaving = false; this.enter(this.si + 1); } }

  begin(s) {
    const a = this.act = { s, t: 0, type: s.t, label: s.label };
    this.bg = (s.bg || []).slice(); this.bgT = 1.0; this.sim.eyeLock = undefined;
    if (s.t === 'seek') a.left = s.at.slice();
    if (s.t === 'fight') { this.sim.ease = ON.adaptive ? Math.min(T.adaptiveMax, (this.tries || 0) * T.adaptivePerDeath) : 0; this.sim.startFight(s.foes, s.zone, this.o.scale ?? T.waveScale); this.emit('save'); }
    if (s.t === 'task') { a.task = makeTask(s, hashStr(s.label)); if (s.kind === 'spare' || s.kind === 'mercy' || s.kind === 'burn' || s.kind === 'jam') this.sim.hold = true; if (s.kind === 'pulse' || s.kind === 'scan') this.sim.hold = true; }
    if (s.t === 'fly') a.fly = this.flight || new Flight(s.kind);
    if (s.t === 'test') { a.q = -1; a.phase = 'ask'; a.reads = []; this.sim.locked = true; const m = this.L.marks[this.sc.at]; if (m.eye) this.sim.eyeLock = m.eye; this.nextQ(); }
    if (s.t === 'go' || s.t === 'use') this.emit('save');
    this.emit('act', { a });
  }
  finish() {
    const a = this.act; this.act = null; this.sim.hold = false; this.sim.locked = false; this.tries = 0;
    if (a.type === 'use') this.after(a.s);
    if (a.type === 'task' && a.s.at) this.taken.add(a.s.at);
    if (a.type !== 'go') this.score.pts += Math.round((a.type === 'fight' ? T.fightPts : T.actPts) * (this.buff > 0 ? 1.5 : 1));
    if (a.fly) { this.score.gates += a.fly.passed; this.score.pts += a.fly.passed * T.gatePts; }
    // whatever was still being said carries on into the quiet that follows
    if (this.bgLine && !this.o.auto && !this.line) { this.line = this.bgLine; this.line.carried = true; this.bgLine = null; }
    if (this.bgLine) { this.voice?.stop(); this.bgLine = null; }
    if (this.bg.length && !this.o.auto && a.type === 'seek') this.stack.push({ steps: this.bg, i: 0 });
    this.bg = []; this.gap = 0.35; this.emit('done', { a });
  }
  nextQ() {
    const a = this.act; a.q++;
    if (a.q >= a.s.qs.length) {
      a.phase = 'verdict';
      this.choice = { text: a.s.kind === 'self' ? 'What do the needles say about you?' : 'Your verdict', opts: Object.values(VERDICTS), keys: Object.keys(VERDICTS), kind: 'verdict' };
      this.emit('choice'); return;
    }
    a.phase = 'ask'; a.qt = 0; a.read = a.s.qs[a.q].read;
    const Q = a.s.qs[a.q].steps; a.at = a.s.kind === 'self' ? 1 : Math.min(2, Q.length);
    this.stack.push({ steps: Q, i: 0, then: () => { a.phase = 'trace'; if (a.answered !== a.q) { a.answered = a.q; a.qt = 0; } } });
  }
  choose(i) {
    const c = this.choice; if (!c || i < 0 || i >= c.opts.length) return;
    this.choice = null;
    if (c.kind === 'choice') { this.picks[c.text] = i; this.stack.push({ steps: c.s.opts[i].steps, i: 0 }); this.emit('chose', { i }); return; }
    const a = this.act, key = c.keys[i];
    if (c.kind === 'read') {
      const ok = key === a.read; this.score.asked++; if (ok) { this.score.right++; this.score.pts += T.readPts; }
      a.reads.push({ read: a.read, ok }); this.emit('reading', { ok, read: READS[a.read] }); a.phase = 'rest'; a.wait = 1.3; return;
    }
    const ok = key === a.s.verdict; this.emit('verdict', { ok, verdict: VERDICTS[a.s.verdict] });
    if (!ok) { a.wrong = (a.wrong || 0) + 1; this.choice = { ...c, text: a.s.verdict === 'unclear' ? 'Look again. Nothing here is consistent.' : a.s.verdict === 'android' ? 'Look again at what the needles missed.' : 'Look again. Those reactions were immediate.' }; this.emit('choice'); return; }
    this.finish();
  }

  // Targets the player should head for now.
  targets() {
    const a = this.act; if (!a) return [];
    const s = a.s, out = [];
    const add = (n, kind) => { const t = this.aimAt(n); if (t) out.push({ ...t, id: n, kind, stand: t.m || this.spot(n) }); };
    if (s.t === 'go' || s.t === 'use') add(s.at, s.t);
    if (s.t === 'seek') for (const n of a.left) add(n, 'use');
    if (s.t === 'task' && s.at) add(s.at, 'task');
    return out;
  }
  // Small things that lie about before and between the steps that concern them.
  lying() { return [...this.props].filter(([n, from]) => (this.L.marks[n].thing === 'sensor' ? this.taken.has(n) : !this.taken.has(n) && this.cp >= from)).map(([n]) => n).map(n => ({ ...this.aimAt(n), id: n, kind: 'prop' })); }
  reach(t) {
    const p = this.sim.p, dx = t.x - p.x, dz = t.z - p.z, d = Math.hypot(dx, dz), dy = Math.abs((t.m ? t.m.y : t.who.y) - p.y);
    const ds = t.m ? Math.hypot(t.m.x - p.x, t.m.z - p.z) : d;
    const ang = Math.acos(clamp(((dx) * Math.sin(p.yaw) * Math.cos(p.pitch) + (t.y - this.sim.eyeY) * Math.sin(p.pitch) + dz * Math.cos(p.yaw) * Math.cos(p.pitch)) / (Math.hypot(dx, t.y - this.sim.eyeY, dz) || 1), -1, 1));
    return { d, near: (d < T.useRangeM + 0.6 || ds < T.useRangeM * 0.7) && dy < 2.2, ang, facing: ang < T.useConeDeg * Math.PI / 180 || d < 1 };
  }
  get prompt() {
    if (this.choice || this.sim.p.dead) return null;
    const a = this.act;
    if (a && (a.type === 'use' || a.type === 'seek') && !a.arrived && !this.aside) for (const t of this.targets()) { const r = this.reach(t); if (r.near && r.facing) return { id: t.id, text: a.type === 'seek' ? 'Take' : a.label }; }
    if (!this.line && !this.aside && (!a || a.type !== 'fight' && a.type !== 'test' && a.type !== 'fly' && a.type !== 'task')) for (const l of this.looks) { if (l.seen) continue; const t = this.aimAt(l.at), r = this.reach(t); if (r.near && r.facing) return { id: l.at, text: l.label, look: l }; }
    return null;
  }

  retry() {
    this.tries = (this.tries || 0) + 1; const s = this.act.s;
    this.sim.clearFoes(); this.sim.revive(); this.hush();
    if (this.cpSpot) this.sim.place(this.cpSpot.x, this.cpSpot.z, this.cpSpot.yaw);
    this.act = null; this.begin(s); this.emit('retry');
  }

  update(dt, inp = idleInput()) {
    if (this.over || this.leaving) return;
    this.time += dt; this.sceneT += dt; this.buff = Math.max(0, this.buff - dt); this.sim.buff = this.buff > 0 ? 1.4 : 1;
    for (const l of [this.line, this.bgLine]) if (l?.voiced && this.voice?.clock) { const c = this.voice.clock(l); if (c === null) { l.voiced = false; l.dur = Math.max(l.t + 1, lineSec(l)); } else if (c !== undefined) l.t = c - dt; }
    const sim = this.sim, p = sim.p;
    // speech
    if (this.line) { this.line.t += dt; if (inp.skip) this.skip(); else if (this.line.t >= this.line.dur + (this.line.voiced ? 0.1 : 0.3) && (this.o.autoText !== false || this.o.auto || this.line.carried)) { this.line = null; this.gap = T.lineGapSec; } }
    else if (this.gap > 0) this.gap -= dt;
    if (this.aside) { // optional inspection, spoken over the current objective
      if (!this.line && this.gap <= 0) { const s = this.aside.shift(); if (s) { this.line = this.say(s); this.emit('line', { line: this.line }); } else this.aside = null; }
    }

    if (p.dead) { this.downT += dt; sim.step(dt, idleInput()); for (const e of sim.events) { if (e.t === 'down') { this.deaths++; this.downBy = e.by; this.emit('down', { by: e.by }); } (this.simEvents ||= []).push(e); } sim.events.length = 0; if (this.downT > T.retrySec && (inp.use || inp.fireP || inp.skip || this.downT > (this.o.holdDown ? 1e9 : 6) || this.o.auto)) { this.downT = 0; this.retry(); } return; }

    if (this.flight && this.act?.type !== 'fly') { this.flight.update(dt, idleInput(), true); this.flight.ev.length = 0; }
    const a = this.act;
    const talking = !!this.line && !this.aside;
    sim.locked = !!this.choice || a?.type === 'test' || (talking && !a && this.sceneT < 0.1);
    if (!this.flight) sim.step(dt, this.choice ? idleInput() : inp);
    for (const e of sim.events) {
      if (e.t === 'down') { this.deaths++; this.downBy = e.by; this.emit('down', { by: e.by }); }
      if (e.t === 'fight') this.cpSpot = { x: p.x, z: p.z, yaw: p.yaw };
      (this.simEvents ||= []).push(e);
    }
    sim.events.length = 0;
    if (this.simEvents?.length > 300) this.simEvents.splice(0, 200);
    this.people(dt);

    if (a) {
      a.t += dt;
      // lines spoken along the way
      if (this.bgLine) { this.bgLine.t += dt; if (inp.skip && a.type !== 'fight') this.skip(); else if (this.bgLine.t >= this.bgLine.dur + 0.1) { this.bgLine = null; this.bgT = T.bgGapSec; } }
      else if (this.bg.length && !this.line) { this.bgT -= dt; if (this.bgT <= 0) { this.bgLine = this.say(this.bg.shift()); this.emit('line', { line: this.bgLine, bg: 1 }); } }
      const pending = this.bg.length > 0 || !!this.bgLine;
      switch (a.type) {
        case 'go': { const t = this.targets()[0], st = t.stand; if (a.arrived || (Math.hypot(st.x - p.x, st.z - p.z) < T.goRadiusM + (t.who ? 1.2 : 0) && Math.abs(this.L.floorAt(st.x, st.z) - p.y) < 2.5)) this.settle(a, pending, dt); break; }
        case 'use': case 'seek': if (inp.use && !this.aside) { const q = this.prompt; if (q && !q.look) {
          this.emit('use', { id: q.id });
          if (a.type === 'use') this.settle(a, pending, 0, true);
          else { a.left.splice(a.left.indexOf(q.id), 1); this.taken.add(q.id); if (!a.left.length) this.finish(); }
        } else if (a.arrived) this.settle(a, pending, dt); } break;
        case 'fight': if (!sim.fight) { a.after = (a.after || 0) + dt; if (a.after > 1.2) this.finish(); } break;
        case 'task': {
          const k = a.task, t = this.targets()[0]; let c = { near: true, facing: true, angle: 0 };
          if (t) { const r = this.reach(t); c = { near: r.near || (k.aim && r.d < 8) || (k.mode === 'scan' && r.d < 8), facing: r.facing, angle: r.ang }; }
          k.update(dt, inp, c); for (const e of k.ev) this.emit('task', { e, kind: k.kind, k }); k.ev.length = 0;
          if (k.done) { a.after = (a.after || 0) + dt; if (a.after > 0.5) this.finish(); }
          break;
        }
        case 'fly': { const f = a.fly; f.hold = pending && !this.o.auto; if (f.hold && f.owed === undefined) f.owed = this.bg.reduce((s, l) => s + (this.voice?.sec?.(l) || lineSec(l)) + T.bgGapSec, 0); f.update(dt, inp, this.o.auto); for (const e of f.ev) this.emit('fly', { e }); f.ev.length = 0; p.x = f.x; p.y = f.y; p.z = f.z; if (f.done) this.finish(); break; }
        case 'test':
          a.qt = (a.qt || 0) + dt;
          if (a.phase === 'ask' && this.line && a.answered !== a.q && this.stack[this.stack.length - 1].i >= a.at && (a.at > 1 || this.line.t > this.line.dur * 0.5)) { a.answered = a.q; a.qt = 0; }
          // let the trace finish drawing before asking what it showed
          if (a.phase === 'trace' && (a.qt >= T.traceSec || this.o.auto)) { a.phase = 'read'; a.wait = 0; const keys = readOptions(a.read); this.choice = { text: 'What did the needles show?', opts: keys.map(k => READS[k]), keys, kind: 'read' }; this.emit('choice'); }
          if (a.phase === 'rest') { a.wait -= dt; if (a.wait <= 0) this.nextQ(); }
          break;
      }
    }
    if (inp.use && !this.aside && !this.line && this.act === a) { const q = this.prompt; if (q?.look) { q.look.seen = true; this.score.found++; this.score.pts += T.lookPts; this.aside = q.look.steps.filter(s => s.t === 'say'); if (this.bgLine) { this.voice?.stop(); this.bgLine = null; } this.emit('use', { id: q.id }); } }
    if (!this.aside && (!this.act || (this.act.type === 'test' && this.stack.length > 1))) {
      if (this.act) { const keep = this.act; this.act = null; this.advance(); this.act = keep; } else this.advance();
    }
  }
  // Arriving early lets the remaining lines play out before moving on.
  settle(a, pending, dt, now) {
    if (!a.arrived) { a.arrived = true; if (now) this.emit('arrived'); }
    if (pending && !this.o.auto) { this.bgT = Math.min(this.bgT, 0.3); return; }
    this.finish();
  }

  people(dt) {
    const p = this.sim.p, sp = this.speaking;
    for (const c of this.cast.values()) {
      c.speed = 0; c.talk = !!sp && sp.who === c.id && !sp.inner && !sp.wire;
      if (c.path) {
        let w = c.path[c.pi]; const v = T.walkNpcMps * (c.leave ? 1.3 : 1.15);
        if (w) {
          const dx = w.x - c.x, dz = w.z - c.z, d = Math.hypot(dx, dz), s = v * dt;
          if (d <= s) { c.x = w.x; c.z = w.z; c.pi++; } else { c.x += dx / d * s; c.z += dz / d * s; c.yaw = dampAngle(c.yaw, Math.atan2(dx, dz), 8, dt); }
          c.speed = v; c.y = this.L.floorAt(c.x, c.z);
        }
        if (c.pi >= c.path.length) { c.path = null; c.pose = c.after; c.home = c.goal.yaw; if (c.leave) { this.cast.delete(c.id); this.emit('uncast', { c }); continue; } }
        continue;
      }
      // Mercer keeps ahead on the climb
      if (c.id === 'mercer' && this.L.meta.path && this.act) {
        const P = this.L.meta.path, tz = Math.max(P[P.length - 1][1] - 6, p.z - 9);
        if (tz < c.z - 0.5) { let i = 0; while (i < P.length - 2 && P[i + 1][1] > c.z) i++; const [ax, az] = P[i], [bx, bz] = P[i + 1], u = clamp((c.z - az) / (bz - az), 0, 1), tx = ax + (bx - ax) * u + 1.2;
          const v = clamp((c.z - tz) * 0.8, 0.8, 4); c.z -= v * dt; c.x += clamp(tx - c.x, -1, 1) * dt; c.y = this.L.floorAt(c.x, c.z); c.speed = v; c.yaw = dampAngle(c.yaw, Math.PI, 4, dt); }
        continue;
      }
      if (c.animal || c.pose === 'dead' || c.pose === 'kneel') continue;
      const to = Math.atan2(p.x - c.x, p.z - c.z), d = Math.hypot(p.x - c.x, p.z - c.z);
      c.lookA = 0;
      if (c.pose === 'sit') { c.yaw = dampAngle(c.yaw, c.home, 5, dt); c.lookA = wrap(to - c.yaw); }
      else if (this.aloof(c, d)) c.yaw = dampAngle(c.yaw, c.home, 4, dt);
      else if (d < 9) {
        // The body stays open to the player, as on a stage, and the head turns to whoever else is speaking.
        const o = sp && sp.who !== c.id && !sp.wire ? this.cast.get(sp.who) : null;
        const want = o && !c.talk && Math.hypot(o.x - c.x, o.z - c.z) < 8 && d > 1 ? Math.atan2(o.x - c.x, o.z - c.z) : to;
        const body = to + clamp(wrap(want - to), -0.5, 0.5) * 0.6;
        const off = wrap(body - c.yaw); if (Math.abs(off) > 0.5 || c.pose === 'aim') c.turning = true; if (Math.abs(off) < 0.1) c.turning = false;
        if (c.turning) c.yaw = dampAngle(c.yaw, body, 4, dt); c.lookA = wrap(want - c.yaw);
      }
    }
  }
  get save() { return this.leaving ? { ch: this.ch.n, scene: this.si + 1, step: 0 } : { ch: this.ch.n, scene: this.si, step: this.cp }; }
}
