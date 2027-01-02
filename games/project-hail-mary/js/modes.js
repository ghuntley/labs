// Joint missions with a computer or live partner, and free play of any story puzzle.
import { Run, SKIP, SHIFT, CALLS } from '../core/net.js';
import { mission } from '../core/missions.js';
import { BARKS } from '../core/barks.js';
import { has } from '../core/save.js';
import { kept } from '../core/resume.js';
import { sceneAt } from '../core/script.js';
import { PUZZLES, PUZZLE_IDS } from '../core/puzzles/index.js';
import { CHAPTERS, ACTS, chapterOf } from './story/index.js';
import { Game, kindName } from './play/game.js';
import { briefing } from './director.js';
import { head, tabs, KIND_ICON } from './menus.js';
import { h, fill, btn, icon, toast, sheet, dropSheet, stars, roll } from './ui.js';

const NET = { off: 'Offline · computer partner', connecting: 'Computer partner', waiting: 'Computer partner · open to others', retrying: 'Reconnecting…', live: 'Live' };
const CALL_LABEL = ['Over here', 'Wait', 'Got it', 'Again?', 'Thanks', 'Hooray'];
const ROLE = ['Grace', 'Rocky'];

export async function liveSetup(app) {
  const d = app.data, box = h('div');
  const draw = () => fill(box, head('Two players, one crew', 'Joint missions', 'An endless run of problems for Grace and Rocky. Each of you sees and controls something the other cannot. You start at once with a computer partner, and a live partner joins when one is free.'),
    h('h3', 'Play as'),
    h('div.tiles.two', [['Grace', 'person', 'The scientist. Sees light, reads instruments.'], ['Rocky', 'rocky', 'The engineer. Hears through walls, fixes anything.']].map(([n, ic, t], i) => h('button.tile.r' + i, { id: 'role' + i, cls: app.prefs.role === i ? 'on' : '', 'aria-pressed': String(app.prefs.role === i), onclick: () => { app.setPref('role', i); draw(); } }, icon(ic), h('b', n), h('small', t)))),
    h('p.note', `Every ${SHIFT} problems make a shift. Seats swap every three problems in a live crew.`),
    h('div.chips', h('span.chip', icon('star'), `Best shift ${d.best}`), h('span.chip', icon('check'), `${d.crew} solved`), h('span.chip', icon('live'), `${d.live} live`)));
  draw();
  const v = await sheet(box, [{ label: 'Launch', v: 'go', icon: 'live' }, { label: 'Back', v: 'back', cls: 'ghost' }], { kind: 'live', label: 'Joint missions' });
  if (v === 'go') app.startLive(); else if (v === 'back') app.leave();
}

export class Crew {
  constructor(app) {
    this.app = app; this.link = app.link; this.role = app.prefs.role ? 1 : 0; this.live = false; this.pending = false; this.gen = 0;
    this.run = new Run(app.seed(), 0, this.role); this.shift = { n: 0, score: 0, solved: 0 };
    this.pill = h('span#net.pill'); this.score = h('span#score.pill');
    this.calls = h('div#calls', { hidden: true }, CALL_LABEL.slice(0, CALLS).map((t, i) => btn(t, () => { this.call(i); this.calls.hidden = true; }, { cls: 'sm', data: { call: i } })));
    this.callBtn = btn(null, () => { this.calls.hidden = !this.calls.hidden; }, { id: 'call', icon: 'chat', cls: 'ib', aria: 'Call out to your partner', title: 'Call out' });
  }
  get local() { return !this.live; }
  async start() {
    if (!this.app.quick) this.app.sound.voice.open('crew');
    const g = this.game = new Game(this.app, { puzzle: { title: 'Joint mission', partner: 'rocky', stages: [this.run.d] }, net: this });
    this.app.run(g);
    await g.ready;
    if (this.dead || g.dead) return;
    fill(g.el.net, h('div.row', this.pill, this.score, this.callBtn), this.calls);
    this.status(this.link.status); this.tally();
    g.bark('hello', true);
    this.link.attach(this, this.role);
  }
  status(s) { this.pill.textContent = s === 'live' && this.live ? `Live with ${this.names()[1 - this.me] || 'a partner'}` : NET[s] || NET.off; this.pill.dataset.s = s; document.body.dataset.net = s; }
  tally() { this.score.textContent = `${this.shift.score} pts · ${this.shift.n}/${SHIFT}`; document.body.dataset.solved = String(this.total || 0); }
  kicker() { return this.live ? 'Live crew' : 'Joint mission'; }
  names() { if (!this.live) return ROLE; return [0, 1].map(r => (r === this.me ? ROLE[r] : this.who[r] || `${ROLE[r]} (AI)`)); }
  ready() { return this.mount(this.run.d, this.run.s, this.role); }

  /** Put a problem on the table. Only the latest request survives. */
  async mount(d, s, me) {
    const g = this.game, gen = ++this.gen; dropSheet(); this.calls.hidden = true; this.restEl = null;
    g.P = { title: d.title, partner: 'rocky', stages: [d] };
    this.mounted = 0;
    const go = async () => {
      if (gen !== this.gen || this.dead) return;
      await g.mount(d, s, me);
      if (gen !== this.gen || this.dead) return;
      this.mounted = gen;
      if (this.live) { g.s = this.world.s; g.view?.sync?.(); g.view?.draw?.(); g.progress(); if (g.s.over && !g.ended) g.finishStage(); }
    };
    this.chain = (this.chain || Promise.resolve()).then(() => (g.view ? g.change(go) : go())).catch(e => console.error(e));
    await this.chain;
  }
  send(role, a) {
    if (this.live) {
      if (this.pending || role !== this.me) return false;
      this.pending = true;
      this.link.send(a).then(ok => { this.pending = false; if (!ok && this.live && !this.dead) { this.game.sfx('deny', 0.4); this.game.view?.sync?.(); this.game.view?.draw?.(); } });
      return true;
    }
    if (!this.run.act(role, a, performance.now())) { if (role === this.role && !this.game.auto) { this.game.sfx('deny', 0.5); this.game.view?.denied?.(a); } return false; }
    this.game.after(this.run.s.ev, role);
    return true;
  }
  skip() { this.send(this.live ? this.me : this.role, [SKIP, 0, 0]); }

  // ---- live
  adopt(w, seat, names, fresh) {
    if (this.dead) return;
    const me = w.seats.indexOf(seat), g = this.game;
    this.who = w.seats.map(s => (s ? names.get(s) || 'Guest' : null));
    const last = w.ev.length ? w.ev[w.ev.length - 1].n : 0;
    if (fresh || !this.live || me !== this.me || w.g !== this.g) {
      const joined = !this.live;
      if (joined) { this.bank(); toast(`${this.who[1 - me] || 'Another player'} joined your crew.`, { title: 'Live partner', icon: 'live', kind: 'good' }); }
      this.live = true; this.me = me; this.g = w.g; this.world = w; this.evn = last; this.scored = !!w.over; this.pending = false;
      this.status('live');
      const s = { ...w.s, ev: w.s.n ? [] : w.ev };
      this.mount(mission(w.seed, w.i), s, me).then(() => { if (joined && this.live) g.bark('hello', true); });
      return;
    }
    this.world = w;
    const evs = w.ev.filter(e => e.n > this.evn); if (evs.length) this.evn = last;
    if (this.restEl) this.restEl.textContent = `Next problem in ${w.rest}s`;
    if (this.mounted !== this.gen || g.loading || !g.view) return;
    if (w.s.n !== g.s.n || w.over !== g.s.over || evs.length) { g.s = w.s; g.after(evs, evs[0]?.by ?? -1); }
  }
  release() {
    if (this.dead || !this.live) return;
    this.toLocal(); toast('Your partner left. Carrying on with a computer partner.', { icon: 'live' });
    this.mount(this.run.d, this.run.s, this.role);
  }
  toLocal() { this.bank(); this.live = false; this.pending = false; if (this.run.over) this.run.next(); this.status(this.link.status); }
  call(i) { const r = this.live ? this.me : this.role; if (this.live) this.link.salute(i); this.say(r, i); }
  salute(seat, i) { const r = this.world ? this.world.seats.indexOf(seat) : -1; if (r >= 0) this.say(r, i); }
  say(r, i) { const L = BARKS[(r ? 'rsay' : 'say') + i]?.[0]; if (L && this.game?.el) this.game.speak(...L); }

  // ---- results
  async ended(won) {
    const gen = this.gen, g = this.game, pts = this.live ? this.world.last : this.run.last;
    if (!(this.live && this.scored)) {
      this.scored = true; this.shift.n++; this.shift.score += pts;
      if (won) { this.shift.solved++; this.total = (this.total || 0) + 1; this.app.data.crew++; if (this.live) this.app.data.live++; }
      this.tally();
      if (this.shift.n >= SHIFT) this.bank(true);
    }
    await g.wait(1.2);
    if (gen !== this.gen || this.dead) return;
    const out = h('div.big', '0');
    const body = [won ? h('div.award', '+', out) : null, this.done ? h('p.shift', icon('star'), ` Shift complete: ${this.done.score} points${this.done.best ? ', a new best!' : ''}`) : h('p.note', `Shift: ${this.shift.score} points after ${this.shift.n} of ${SHIFT}.`)];
    this.done = null;
    if (this.live) { this.restEl = h('p.note', `Next problem in ${this.world.rest || 0}s`); body.push(this.restEl); }
    const p = this.app.ask({ kind: 'result', kicker: this.kicker(), title: won ? 'Solved together' : 'Moving on', text: won ? '' : 'That one got away. On to the next.', body, cls: won ? 'won' : 'lost',
      actions: this.live ? [{ label: 'Stay', v: 'stay' }, { label: 'Leave', v: 'quit', cls: 'ghost' }] : [{ label: 'Next problem', v: 'go', icon: 'next' }, { label: 'Leave', v: 'quit', cls: 'ghost' }] });
    if (won) roll(out, pts);
    const v = await p;
    if (gen !== this.gen || this.dead || v === null) return;
    if (v === 'quit') return this.app.leave();
    if (v === 'go' && !this.live) { this.run.next(); await this.mount(this.run.d, this.run.s, this.role); if (!this.dead && this.run.n % 3 === 0) g.bark('start', true); }
  }
  /** Close the books on a shift. Only full shifts count toward the best. */
  bank(full) {
    const S = this.shift; this.shift = { n: 0, score: 0, solved: 0 };
    if (!S.n) return;
    if (full) { const best = S.score > this.app.data.best; this.done = { score: S.score, best }; this.app.shiftDone(S.score); if (best) this.app.sound.sting('victory'); }
    else this.app.save();
    this.tally();
  }
  suspend() { this.link.leave(); if (this.live) { this.toLocal(); this.stale = true; } }
  resume() { if (this.dead) return; if (this.stale || (this.run.over && !this.app.ui.sheet)) { this.stale = false; this.done = null; if (this.run.over) this.run.next(); this.mount(this.run.d, this.run.s, this.role); } this.link.attach(this, this.role); }
  dispose() { this.dead = true; this.gen++; this.bank(); this.app.sound.voice.id = null; this.link.leave(); delete document.body.dataset.net; delete document.body.dataset.solved; }
}

// ------------------------------------------------------------------ free play
export const keptFree = app => { const f = app.store.get('free'); return f && PUZZLES[f.id] ? kept(f, PUZZLES[f.id]) : null; };

export async function free(app, tab) {
  const d = app.data, box = h('div'), K = keptFree(app);
  let cur = tab ?? (K ? chapterOf(K.id).act : CHAPTERS[d.ch]?.act || 0);
  const draw = () => fill(box, head('Free play', 'The workbench', 'Replay any problem from the story.'),
    K ? btn(`Resume: ${PUZZLES[K.id].title}`, () => app.ui.sheet?.done({ id: K.id, resume: K }), { id: 'resume-free', icon: 'play', cls: 'wide' }) : null,
    tabs(ACTS.map((a, i) => [i, `${i + 1}. ${a.title}`]), cur, v => { cur = v; draw(); }),
    h('div.tiles', CHAPTERS.filter(c => c.act === cur).flatMap(c => c.plays).map(p => {
      const P = PUZZLES[p.id], i = PUZZLE_IDS.indexOf(p.id), k = P.stages[0].k;
      return h('button.tile', { data: { p: p.id }, cls: has(d, 'solved', i) ? 'done' : '', onclick: () => app.ui.sheet?.done({ id: p.id }) }, icon(KIND_ICON[k]), h('b', P.title), h('small', kindName(k)), has(d, 'gold', i) ? stars(3) : has(d, 'solved', i) ? icon('check', 'ok') : null);
    })));
  draw();
  const v = await sheet(box, [{ label: 'Back', v: 'back', cls: 'ghost', id: 'back' }], { kind: 'free', cls: 'wide', label: 'Free play', nofocus: true });
  if (v === 'back') return app.leave();
  if (!v) return;
  const P = PUZZLES[v.id], C = chapterOf(v.id), b = C.plays.find(p => p.id === v.id);
  if (!v.resume) {
    const i = PUZZLE_IDS.indexOf(v.id);
    const a = await app.ask(briefing(P, { stars: has(d, 'gold', i) ? 3 : 0 }));
    if (a === null) return;
    if (a !== 'go') return free(app, cur);
  }
  if (!app.quick) app.sound.voice.open(C.id);
  for (let again = true, resume = v.resume; again; resume = null) {
    const g = new Game(app, { puzzle: P, cues: b.cues, home: sceneAt(C.beats, C.beats.indexOf(b)), seed: app.seed(), resume, keep: f => app.store.set('free', f) });
    const r = await app.run(g);
    if (!r) return;
    app.store.set('free', null); app.solved(P.id, r);
    const n = await app.ask({ kind: 'result', kicker: P.title, title: r.skipped ? 'Skipped' : 'Solved', body: r.skipped ? null : [h('div.award', stars(r.stars)), h('p.note', `${r.miss} mistake${r.miss === 1 ? '' : 's'} · ${r.hints} hint${r.hints === 1 ? '' : 's'}`)], actions: [{ label: 'Back to the workbench', v: 'list', icon: 'left' }, { label: 'Play again', v: 'again', icon: 'undo' }] });
    if (n === null) return;
    again = n === 'again';
  }
  app.sound.voice.id = null;
  app.open('free', cur);
}
