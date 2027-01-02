// Runs one scene: dialogue, choices, missions and the lines spoken over them. No DOM.
import { T } from './tuning.js';
import { createMission } from './sim/index.js';
import { IDLE } from './sim/base.js';

// Reactions only come from people who could plausibly be there.
const CAST = { climb: ['ty'], haul: ['ty', 'monkey'], salvage: ['argus'], survey: ['mathilda'], tub: ['astro', 'ty'], sync: ['astro', 'ty'], hover: ['astro'], ascent: ['astro', 'ty'], gap: [],
  sapl1: ['foster', 'adm', 'astro'], sapl2: ['foster', 'adm'], mapping: [], firewood: [], smuggle: ['has', 'spuler'], smuggle2: ['has', 'spuler'], sabotage: ['has'], evade: [], harvest: [], tribute: [], relief: [], skywatch: ['chris'], track: ['chris'], land: ['lyle'] };
const EARLY = { astro: 11, foster: 7, bell: 11, argus: 25, paris: 27, sharp: 27, kinyon: 27, mathilda: 18 };

export class Story {
  // scene: { steps, set, music, ch }. o: difficulty, auto, voiceLen(line), barks, god, bot, seed
  constructor(scene, o = {}) {
    this.scene = scene; this.o = o; this.auto = o.auto ?? true; this.events = []; this.heard = [];
    this.si = -1; this.set = scene.set; this.music = scene.music; this.mode = 'idle'; this.t = 0;
    this.stack = []; this.line = null; this.ask = null; this.lt = 0; this.dur = 0;
    this.m = null; this.def = null; this.tries = 0; this.phase = ''; this.pt = 0; this.q = []; this.cue = null; this.ct = 0; this.barkT = 0; this.score = 0; this.results = [];
    this.staged = [];
  }
  emit(type, d = {}) { this.events.push({ type, ...d }); }
  get done() { return this.mode === 'done'; }
  get bookmark() { const f = this.stack[0]; return { step: Math.max(0, this.si), line: this.mode === 'talk' && f ? Math.max(0, f.i - 1) : 0 }; }
  lineTime(l) { const v = this.o.voiceLen?.(l) || 0; return v ? v + T.lineGapS : Math.max(T.lineMinS, l.t.length / T.readCharsPerS + 0.6); }

  start(step = 0, line = 0) {
    step = Math.max(0, Math.min(step, this.scene.steps.length - 1));
    for (let i = 0; i < step; i++) for (const b of this.scene.steps[i].body || []) this.carry(b);
    this.enter(step, line);
  }
  // Staging from earlier in the scene still holds when resuming.
  carry(b) { if (b.c === 'set') { this.set = b.a[0]; this.staged = []; } else if (b.c === 'music') this.music = b.a[0]; else if (b.c && ['emerge', 'reveal', 'shatter', 'explode', 'zap', 'strike'].includes(b.c)) this.staged.push(b.c); }

  enter(i, line = 0) {
    this.si = i; this.line = this.ask = this.m = this.def = this.cue = null; this.q = []; this.stack = [];
    const st = this.scene.steps[i];
    if (!st) { this.mode = 'done'; this.emit('done'); return; }
    this.emit('step', { i });
    if (st.k === 'talk') {
      line = Math.max(0, Math.min(line, st.body.length - 1));
      for (const b of st.body.slice(0, line)) this.carry(b);
      this.mode = 'talk'; this.stack = [{ body: st.body, i: line }]; this.emit('set', { set: this.set, past: this.staged }); this.advance();
    } else { this.def = st; this.tries = 0; this.begin(); }
  }

  // ------------------------------------------------------------ dialogue
  advance() {
    if (this.mode !== 'talk' || this.ask) return;
    for (;;) {
      const f = this.stack[this.stack.length - 1];
      if (!f) { this.line = null; this.emit('hush'); return this.enter(this.si + 1); }
      if (f.i >= f.body.length) { this.stack.pop(); continue; }
      const b = f.body[f.i++];
      if (b.t) { this.line = b; this.lt = 0; this.dur = this.lineTime(b); this.heard.push(b); this.emit('line', { line: b }); return; }
      if (b.opts) { this.ask = b; this.line = null; this.lt = 0; this.emit('ask', { ask: b }); return; }
      this.carry(b);
      if (b.c === 'set') this.emit('set', { set: this.set, past: [] }); else if (b.c === 'music') this.emit('music', { n: this.music }); else this.emit('stage', { n: b.c });
    }
  }
  choose(i) {
    const o = this.ask?.opts[i]; if (!o) return false;
    this.ask = null; this.stack.push({ body: o.body, i: 0 }); this.emit('chose', { i }); this.advance(); return true;
  }
  // Skip ahead to the next choice or the end of this stretch of talk.
  skip() {
    if (this.mode !== 'talk') return;
    let n = 0; while (this.mode === 'talk' && !this.ask && n++ < 500) this.advance();
    this.events = this.events.filter(e => e.type !== 'line' && e.type !== 'stage');
    for (const e of this.events) if (e.type === 'set') e.past = this.staged;
  }
  upcoming(n = 2) { const f = this.stack[this.stack.length - 1]; return f ? f.body.slice(f.i).filter(b => b.t).slice(0, n) : []; }

  // ------------------------------------------------------------ missions
  begin() {
    this.mode = 'play'; this.m = createMission(this.def.id, { difficulty: this.o.difficulty, tries: this.tries, god: this.o.god, seed: this.o.seed });
    this.phase = this.o.brief === false || this.tries ? 'go' : 'brief'; this.pt = 0; this.q = []; this.cue = null; this.barkT = 3; this.stop = 0; this.slow = 0;
    this.emit('mission', { m: this.m, def: this.def });
    if (this.phase === 'go') this.emit('go');
  }
  go() { if (this.phase === 'brief') { this.phase = 'go'; this.pt = 0; this.emit('go'); } }
  retry() { if (this.phase !== 'over') return; this.tries++; this.begin(); }
  // Leave the result behind, won or given up.
  proceed() {
    if (this.mode !== 'play') return;
    if (this.m.state === 'won') { this.score += this.m.score; this.results.push({ id: this.m.id, stars: this.m.stars, score: this.m.score }); }
    this.emit('hush');
    this.enter(this.si + 1);
  }
  bark(g, force) {
    if (!force && (this.barkT > 0 || this.cue || this.q.length)) return false;
    const ch = this.scene.ch?.n || 99, cast = CAST[this.m?.id];
    const L = (this.o.barks?.[g] || []).filter(l => force || g.startsWith('deal.') || g.startsWith('live.') || (cast ? cast.includes(l.w) : ch >= (EARLY[l.w] || 0)));
    if (!L.length) return false;
    const l = L[Math.floor(Math.random() * L.length)];
    this.barkT = T.barkGapS + Math.random() * 4; this.q.push({ l, bark: true }); return true;
  }
  say(name) {
    const L = this.def.cues?.[name]; if (!L) return false;
    if (name === 'push' && this.tries) return false;
    this.q = name === 'win' ? [] : this.q.filter(q => !q.bark);
    if (name === 'win' && this.cue?.bark) this.cue = null;
    for (const l of L) this.q.push({ l, k: name });
    return true;
  }
  skipCue() { if (this.cue) { this.cue = null; this.emit('hush'); } }
  speak(dt) {
    this.barkT -= dt;
    if (this.cue) { this.ct += dt; if (this.ct >= this.cue.dur) { this.cue = null; this.emit('cueEnd'); } }
    if (!this.cue && this.q.length) { this.cue = this.q.shift(); this.cue.dur = this.lineTime(this.cue.l); this.ct = 0; if (!this.cue.bark) this.heard.push(this.cue.l); this.emit('speak', { line: this.cue.l }); }
  }

  step(dt, inp = IDLE) {
    this.t += dt;
    if (this.mode === 'talk') {
      this.lt += dt;
      if (this.ask) { if (this.o.bot && this.lt > (this.o.talkS ?? 1)) this.choose(0); }
      else if (this.line && ((this.auto && this.lt >= this.dur) || (this.o.talkS !== undefined && this.lt >= this.o.talkS))) this.advance();
      return;
    }
    if (this.mode !== 'play') return;
    const m = this.m; this.pt += dt;
    if (this.phase === 'brief') { if (this.o.bot && this.pt > (this.o.talkS ?? 1)) this.go(); return; }
    if (this.phase === 'go') {
      if (this.stop > 0) this.stop -= dt;
      else {
        let k = 1; if (this.slow > 0) { this.slow -= dt; k = T.slowMoScale; }
        m.step(dt * k, this.o.bot ? m.drive(dt * k) : inp);
      }
      for (const e of m.events.splice(0)) {
        this.events.push(e);
        if (e.type === 'cue') { if (!this.tries || e.name !== 'start') this.say(e.name); }
        else if (e.type === 'bark') this.bark(e.g);
        else if (e.type === 'kill' && e.big) { if (m.kind === 'fly') this.stop = T.hitStopS; else if (e.s > 2) this.slow = T.slowMoS * 0.6; }
        else if (e.type === 'impact' && m.kind === 'billiards') this.stop = T.hitStopHeavyS;
        else if (e.type === 'chop' && e.perfect) this.stop = T.hitStopS;
        else if (e.type === 'found' && m.kind === 'track') this.bark('scan.hit');
        else if (e.type === 'nofind' && m.kind === 'track') this.bark('scan.miss');
        else if (e.type === 'won') { this.phase = 'outro'; this.pt = 0; if (!this.say('win')) { this.q = []; if (m.def.me === 'ty' || m.id === 'free') this.bark(m.kind === 'deal' ? 'deal.win.ty' : e.stars === 3 ? 'great.ty' : 'win.ty', true); } }
        else if (e.type === 'lost') { this.phase = 'outro'; this.pt = 0; this.q = []; if (!this.say('lose') && (m.def.me === 'ty' || m.kind === 'industry' || m.kind === 'land')) this.bark(m.kind === 'deal' ? 'deal.lose.ty' : 'lose.ty', true); }
      }
    }
    this.speak(dt);
    if (this.phase === 'outro') {
      const won = m.state === 'won', talking = this.cue || this.q.length;
      if (this.pt >= (won ? T.outroS : T.retryDelayS) && (!talking || !won || this.pt > T.outroMaxS || this.o.talkS !== undefined)) { this.phase = 'over'; this.pt = 0; this.emit('over', { won }); }
    }
    if (this.phase === 'over' && this.o.bot && this.o.flow && this.pt > this.o.flow) { if (m.state === 'won') this.proceed(); else this.retry(); }
  }
}
