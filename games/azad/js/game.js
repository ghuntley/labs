// A board being played: joins the session, the stage, the HUD and the voices.
import * as E from '../core/engine.js';
import * as AI from '../core/ai.js';
import { KINDS, K, CARDS, BOARDS, BLOOMS } from '../core/data.js';
import { Session, describe, groundText } from './session.js';
import { HL } from './stage.js';
import { T, ON } from './tuning.js';
import { ann, ANN, hint } from './lines.js';
import { direct } from './campaign.js';
import { solve } from './solve.js';
import { LESSONS, allows, marksOf, stuck } from './tutorial.js';
import { EMOTES } from './net.js';
import { keyFor, keyName } from './prefs.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const CHEAP = { lv: 1, beam: 1, width: 3 };

export class Game {
  /** o: { kind, s, me, title, goal, net, spec, puzzle, lesson, onEnd, onSave, chatter } */
  constructor(app, o) {
    this.app = app; this.o = o; this.kind = o.kind; this.title = o.title; this.st = app.stage; this.hud = app.hud; this.snd = app.sound; this.talk = app.talk;
    this.emotes = EMOTES; this.social = !!o.net || !!o.social; this.look = -1; this.busy = false; this.hurry = false; this.idle = 0; this.dead = false; this.state = 'play'; this.said = {}; this.fails = 0; this.ui = { walked: 0, turned: 0, viewed: false, sel: 0 };
    this.oneTurn = !!(o.puzzle || o.lesson !== undefined); this.watch = o.watch ?? -1;
    const S = this.S = new Session({ s: o.s, me: o.me || 0, net: o.net, free: this.oneTurn, undoable: o.undo !== false });
    if (app.auto) S.aiOpt = CHEAP; else if (this.st.r.mobile) S.aiOpt = { effort: T.aiPhoneEffort };
    if (o.spec) S.after = ev => { const n = S.s.story.fired.length, r = S.s.story.round; const out = direct(S.s, ev); if (S.s.story.fired.length !== n || (S.s.story.round !== r && o.spec.every)) S.replan = true; return out; };
    if (o.puzzle) { this.endLabel = 'Give up'; S.gate = a => (a.t === 'quo' || a.t === 'offer' ? 'Not in this problem' : ''); S.solver = s => solve(s, o.puzzle.done, 5, 20000)?.[0]; }
    if (o.lesson !== undefined) { this.setupLesson(o.lesson); this.keepTalk = !!o.keepTalk; }
    this.view = S.v;
    if (o.net) o.net.listen({ batch: (s, ev) => { S.receive(s, ev); this.pump(); }, error: e => this.deny(e), idle: () => { S.pending = false; S.cache = null; this.refresh(); }, closed: r => this.closed(r), status: ok => this.hud.net(ok ? 'Live table' : 'Reconnecting…') });
    this.talk.onBark = l => { for (const a of this.st.actors.values()) a.talk(!!l && a.role === l.who); };
  }
  color(i) { return this.st.color(i); }
  get canPlay() { return this.S.mine && !this.busy && this.state === 'play' && !this.hold; }
  goal() { if (this.L) return this.L.goal; return this.o.goal || 'Finish first'; }

  start(resumed) {
    this.hud.mount(this); this.hud.show(true); this.refresh();
    const v = this.S.v;
    if (this.L) { this.enterLesson(true); if (this.app.auto) this.pilot(); return; }
    if (this.o.puzzle) { this.hud.banner(this.o.puzzle.name, 'One turn. No dice.'); if (this.app.auto) this.pilot(); return; }
    this.hud.banner(BOARDS[v.board].name, resumed ? `Round ${v.round} of ${v.rounds}. ${this.goal()}` : this.goal());
    if (!resumed) { this.snd.play('begin', 0.8); if (this.o.chatter && this.kind !== 'learn') this.talk.bark(ann(ANN.begin)); this.talk.bark(ann(ANN.board + v.board)); if (v.pl.length > 2 && !v.flags.nopact && !this.o.spec && !this.app.prefs.seen) { this.talk.bark('common.pacts'); this.app.prefs.seen = 1; this.app.savePrefs(); } }
    if (this.S.net) this.hud.net('Live table');
    this.pump();
  }
  destroy(keepTalk) { this.dead = true; clearTimeout(this.pilotT); this.talk.onBark = null; if (!keepTalk) this.talk.quiet(); this.hud.unmount(); this.st.clearMarks(); this.st.pieces.sel = 0; this.st.pieces.flush(); if (this.st.board.g) this.st.board.highlight(null); this.S.net?.leave(); this.wake?.(); }

  // ------------------------------------------------------------ lessons
  setupLesson(i) {
    const S = this.S; this.li = i; this.L = LESSONS[i]; this.endLabel = 'End turn';
    S.gate = a => { const L = this.L; if (a.c === -1 && a.t === 'card') return L.allow.includes('card') ? '' : 'Not in this lesson'; return allows(L, S.s, a) ? '' : `For now: ${L.goal.charAt(0).toLowerCase() + L.goal.slice(1)}`; };
    S.filter = cells => (this.L.only ? cells.filter(c => this.L.only(S.s, { t: 'card', c })) : cells);
    S.reply = (s, ev) => this.L.reply?.(s, ev);
    S.after = ev => { this.L.then?.(S.s, ev); return []; };
    S.solver = s => this.lessonHint(s);
  }
  lessonHint(s) {
    const L = this.L, p = s.pcs.find(p => p.o === 0); if (!p) return null;
    for (const t of ['read', 'merge']) if (L.allow.includes(t)) return { t, id: p.id };
    if (L.allow.includes('end')) return { t: 'end' };
    if (s.marks) return { t: 'card', i: 0, c: s.marks[0] };
    if (L.allow.includes('hit') || L.allow.includes('card')) return solve(s, x => L.done(x, [{ t: 'turn' }].filter(() => L.id === 'spare' && x.pcs.some(q => q.o === 0 && q.id === 1))), 4, 5000)?.[0];
    if (L.allow.includes('move')) {
      const g = E.geo(s), goal = s.goalCells?.[0];
      for (const q of s.pcs.filter(q => E.canAct(s, q))) { const rc = E.reach(s, q); let best = -1, bd = 1e9; for (let c = 0; c < g.n; c++) if (c !== q.c && rc.ok(c)) { const d = goal === undefined ? -g.d(c, q.c) : g.d(c, goal); if (d < bd) { bd = d; best = c; } } if (best >= 0) return { t: 'move', id: q.id, c: best }; }
    }
    return null;
  }
  enterLesson(first) {
    const L = this.L, S = this.S;
    if (L.enter) { L.enter(S.s); S.refresh(); }
    S.undo = []; S.cache = null; this.view = S.v; this.st.sync(S.v, first);
    if (L.id !== 'move') S.select(0);
    this.ui = { walked: 0, turned: 0, viewed: false, sel: 0 }; this.w0 = this.st.rig.walked; this.t0 = this.st.rig.turned; this.wantEnd = L.id === 'end'; this.hold = false;
    if (L.id === 'walk' && this.st.rig.mode !== 'walk') this.st.rig.setMode('walk');
    this.talk.bark(L.say, { now: !this.keepTalk }); this.keepTalk = false;
    const keys = this.app.input.touch ? L.touch : L.keys; this.hud.tip(keys || '');
    this.hud.el.dataset.lesson = this.li;
    this.o.onLesson?.(this.li); this.refresh();
  }
  async checkLesson(ev = []) {
    const L = this.L, S = this.S; if (!L || this.hold || this.dead) return;
    this.ui.sel = S.sel;
    if (L.done(S.s, ev, this.ui)) {
      this.hold = true; this.snd.play('good', 0.7); this.hud.tip('');
      if (L.after) { this.talk.bark(L.after, { now: true }); this.keepTalk = true; } else if (this.li > 3 && this.li % 4 === 1) { this.talk.bark(`learn.praise#${(this.li >> 2) % 3}`, { now: true }); this.keepTalk = true; }
      S.select(L.id === 'select' ? S.sel : 0); this.refresh();
      await this.linger(this.li < 3 ? 500 : 1300); if (this.dead) return;
      const nx = LESSONS[this.li + 1];
      if (!nx) { this.state = 'over'; this.o.onEnd({ won: true }); return; }
      if (nx.keep) { this.li++; this.L = nx; this.enterLesson(false); if (this.app.auto) this.pilot(); return; }
      this.o.onNext(this.li + 1, this.keepTalk); return;
    }
    if (L.wait && S.s.traps.length && S.mine) { E.act(S.s, 0, { t: 'end' }); S.refresh(); this.pump(); return; }
    if (S.mine && stuck(L, S.s)) {
      this.hold = true; this.fails++; this.hud.feed('Not quite. Try again.', '#c8a060'); this.snd.play('deny'); this.refresh();
      await this.linger(1400); if (this.dead) return;
      if (L.keep) { while (S.takeBack()); } else { S.s = L.make(); S.undo = []; S.refresh(); S.select(0); }
      this.view = S.v; this.st.sync(S.v, true); this.hold = false;
      if (this.fails >= 2) this.advise(true);
      this.refresh(); if (this.app.auto) this.pilot();
    }
  }

  /** Waits a moment, and for as long as the game is paused. */
  async linger(ms) { await sleep(this.app.quick ? 10 : ms); while (this.app.paused && !this.dead && !this.S.net) await sleep(100); }

  // ------------------------------------------------------------ flow
  async pump() {
    if (this.busy || this.dead) return;
    this.busy = true; const S = this.S; this.paint(); this.hud.draw();
    try {
      for (;;) {
        while (this.app.paused && !this.dead && !S.net) await sleep(100);
        if (this.dead) return;
        const b = S.queue.shift();
        if (b) { await this.present(b); continue; }
        if (S.houseTurn) {
          if (!this.thinking) { this.thinking = true; const t0 = performance.now(); await this.ponder(); await sleep(Math.max(0, this.gap(T.aiThinkMs) - (performance.now() - t0))); if (this.dead) return; }
          S.step(T.aiSliceMs); if (S.pondering) await sleep(0); continue;
        }
        break;
      }
    } finally { this.busy = false; }
    if (this.dead) return;
    const was = this.thinking; this.thinking = false; this.view = S.v;
    if (S.v.over || (S.v.pl[S.me].out && !S.net)) return this.finish();
    if (this.o.puzzle) this.checkPuzzle();
    if (was && S.mine && !this.oneTurn) this.myTurn();
    this.idle = 0; this.refresh();
    if (S.mine) this.o.onSave?.(S.s);
    if (this.L) this.checkLesson(this.lastEv || []);
    if (this.app.auto) this.pilot();
    if (this.buffered && !this.app.paused && performance.now() - this.buffered.t < T.bufferMs && ON.buffer) { const f = this.buffered.f; this.buffered = null; f(); }
    this.buffered = null;
  }
  /** ?quick=1: the house plays the player's side, for tests. */
  pilot() {
    clearTimeout(this.pilotT);
    this.pilotT = setTimeout(() => {
      if (this.dead || this.state !== 'play') return;
      if (this.app.paused || !this.canPlay) return this.pilot();
      const S = this.S, L = this.L;
      if (L) {
        if (L.id === 'walk' || L.id === 'look') return this.pilot();
        if (L.id === 'select') { const p = S.v.pcs.find(q => q.o === 0 && q.k === K.troop); return this.handle(S.tap(p.c, p.id)); }
      }
      const a = this.oneTurn ? S.solver(S.s) : (S.s.ord > 0 && (this.piloted = (this.piloted || 0) + 1) <= 4 && AI.plan(S.s, CHEAP).find(a => !a.by && (a.t === 'move' || a.t === 'hit'))) || { t: 'end' };
      if (!a) return this.o.puzzle ? this.o.onEnd({ won: false }) : null;
      if (this.act(a)?.err && !this.oneTurn) this.act({ t: 'end' });
    }, 30);
  }
  /** Lets the house think in slices, so that the picture keeps moving. */
  async ponder() { const S = this.S; while (!this.dead && !this.app.paused && S.think(T.aiSliceMs)) await sleep(0); }
  gap(ms) { if (this.app.quick) return 0; const n = this.S.v.pl.length; return (ms * (n > 4 ? T.aiCrowdK : 1) * (this.hurry ? T.aiFastK : 1)) / this.app.prefs.speed; }
  async present(b) {
    const S = this.S, prev = this.view, mineAct = !!b.a && prev.cur === S.me, n = S.v.pl.length;
    const involved = b.ev.some(e => (e.t === 'hit' && (e.o === S.me || E.piece(prev, e.d)?.o === S.me)) || (e.t === 'trap' && (e.o === S.me || e.v === S.me)) || e.t === 'fall' || (e.t === 'die' && e.o === S.me));
    let sp = 1;
    if (!mineAct) { sp = (n > 4 ? (involved ? 0.6 : T.aiCrowdK) : 0.85) * (this.hurry ? T.aiFastK : 1) / this.app.prefs.speed; if (S.queue.length > 2) sp *= 0.4; }
    this.st.pieces.speed = this.app.quick ? 0 : Math.max(0.12, sp);
    await this.st.play(b.ev, b.v, { me: S.me, follow: !mineAct && (n <= 4 || involved), on: (e, k) => this.note(e, k, prev, b.v) });
    if (this.dead) return;
    this.st.pieces.speed = 1; this.view = b.v; this.lastEv = b.ev; this.hud.draw();
    for (const nt of b.notes || []) { if (nt.say) this.talk.bark(nt.say, { story: true }); if (nt.note) this.hud.feed(nt.note, '#d8b060', 'note'); }
    if (!mineAct && b.ev.some(e => e.t === 'move' || e.t === 'hit' || e.t === 'card')) await sleep(this.gap(T.aiGapMs));
  }
  myTurn() {
    const S = this.S, v = S.v; this.hurry = false; this.piloted = 0; this.turnAt = performance.now();
    this.snd.play('myturn', 0.8);
    const inc = v.pl[S.me].inc;
    this.hud.banner(v.round === v.rounds ? 'Final round' : `Round ${v.round}`, inc ? `Your holdings pay ${inc} points` : 'Your move', this.color(S.me));
    if (this.o.chatter && this.app.prefs.chatter) {
      const sc = S.scores(), top = Math.max(...sc), story = this.kind === 'story';
      if (v.round >= 4 && !this.said.behind && sc[S.me] < top * 0.7) { this.said.behind = 1; this.talk.bark(hint('behind'), { soft: true }); }
      else if (v.round === v.rounds && story) this.say('now', hint('now'), 5000);
      else if (v.round === 3 && !this.said.move) { this.said.move = 1; this.say('move', story ? hint('mine') : ann(ANN.move)); }
    }
  }
  say(k, i, gapMs = 20000) { const now = performance.now(); if (!this.app.prefs.chatter || now - (this.saidAt || 0) < gapMs) return; this.saidAt = now; this.talk.bark(i, { soft: true }); }
  note(e, k, prev, v) {
    const me = this.S.me, nm = i => (i === me ? 'You' : v.pl[i].name), F = (t, i) => this.hud.feed(t, this.color(i)), few = v.pl.length <= 4;
    const kn = id => { const p = E.piece(prev, id) || E.piece(v, id); return p ? KINDS[p.k].name : 'piece'; };
    switch (k) {
      case 'hit': { const D = E.piece(prev, e.d); if (e.o === me || D?.o === me) { const dice = e.r && e.r[0] ? ` · dice ${e.r[0]} v ${e.r[1]}` : ''; F(`${e.o === me ? 'Your' : nm(e.o) + "'s"} ${kn(e.id)} deals ${e.dmg}${e.back ? `, takes ${e.back}` : ''}${dice}`, e.o); }
        if (e.o === me && this.o.chatter && D) {
          if (e.kill && e.m < 0) this.say('lucky', hint('lucky'), 30000);
          else if (e.kill && KINDS[D.k].val >= 250 && Math.random() < 0.5) this.say('decent', hint(Math.random() < 0.5 ? 'decent' : 'elegant'), 40000);
          else if (!e.kill && e.m <= -2 && e.back >= 2 && Math.random() < 0.6) this.say('odd', hint('odd'), 40000);
        }
        break; }
      case 'die': if (e.how === 'fade') { if (e.o === me) F(`Your ${KINDS[e.k].name} has withered`, e.o); } else if (e.o === me) { F(`Your ${KINDS[e.k].name} is lost`, e.o); if (this.o.chatter && KINDS[e.k].val >= 200 && Math.random() < 0.4) this.say('x', hint('focus'), 45000); } else if (few || KINDS[e.k].val >= 300) { if (few) F(`${nm(e.o)} loses ${/^[AEIO]/.test(KINDS[e.k].name) ? 'an' : 'a'} ${KINDS[e.k].name}`, e.o); } break;
      case 'fall': this.hud.banner('A premise has fallen', e.o === me ? 'Your pieces lose heart' : v.pl[e.o].name, this.color(e.o)); this.say('fall', ann(ANN.fall), 5000); break;
      case 'turn': if (e.o === me || e.from === me || few) F(e.o === me ? `The ${kn(e.id)} joins you` : `${nm(e.o)} turns ${e.from === me ? 'your' : 'a'} ${kn(e.id)}`, e.o); break;
      case 'trap': if (e.o === me || e.v === me || few) { F(`${e.o === me ? 'Your' : nm(e.o) + "'s"} ${CARDS[e.k].name} trap springs on ${e.v === me ? 'you' : nm(e.v)}`, e.o); if (e.o === me || e.v === me) this.say('trap', e.o === me && this.o.chatter && Math.random() < 0.5 ? hint('elegant') : ann(ANN.trap)); } break;
      case 'lay': if (e.o === me) F(`${CARDS[e.k].name} lies with the Adjudicator`, e.o); else if (few) F(`${nm(e.o)} deposits a card with the Adjudicator`, e.o); break;
      case 'clear': F(`A ${CARDS[e.k].name} trap is exposed`, e.o); break;
      case 'card': if (e.o !== me && few) F(`${nm(e.o)} plays ${CARDS[e.k].name}`, e.o); break;
      case 'bloom': if (e.o === me) F(`Your seed blooms into ${/^[AEIO]/.test(KINDS[e.k].name) ? 'an' : 'a'} ${KINDS[e.k].name}`, e.o); break;
      case 'spot': F('Something hidden is revealed', me); break;
      case 'crux': if (e.o === me) F('Crux-point taken', me); break;
      case 'pact': F(`${nm(e.a)} and ${e.b === me ? 'you' : nm(e.b)} swear a pact`, e.a); if (e.a === me || e.b === me) this.say('pact', ann(ANN.pact), 5000); break;
      case 'refuse': if (e.a === me) F(`${nm(e.b)} refuses your pact`, e.b); break;
      case 'betray': F(`${nm(e.a)} ${e.a === me ? 'break' : 'breaks'} the pact with ${e.b === me ? 'you' : nm(e.b)}`, e.a); this.say('b', ann(ANN.broken), 5000); break;
      case 'dissolve': F('The alliance is dissolved', me); break;
      case 'lapse': if (e.a === me || e.b === me) F(`Your pact with ${nm(e.a === me ? e.b : e.a)} has lapsed`, me); break;
      case 'quo': if (e.o !== me && few) F(`${nm(e.o)} would end the game here`, e.o); else if (e.o === me && !v.over) F(v.quo.length > 1 ? `${v.quo.length} of ${E.alive(v).length} agree to end here` : 'The others will not end the game yet', me); break;
      case 'out': F(`${nm(e.o)} ${e.o === me ? 'are' : 'is'} out of the game`, e.o); { const a = this.st.seats[e.o]; if (a && e.o !== me) a.act('shake'); } break;
      case 'offer': if (e.b === me) this.snd.play('pact', 0.6); break;
    }
  }
  checkPuzzle() {
    const S = this.S, P = this.o.puzzle;
    if (P.done(S.s)) return this.solved();
    if (S.s.ord <= 0 && !(S.s.cardsLeft > 0 && S.s.pl[0].hand.length) && !S.springable().length) { this.fails++; this.hud.feed('Out of orders. Take a move back or start again.', '#c8a060', 'note'); this.snd.play('deny'); this.endLabel = 'Start again'; }
    else this.endLabel = S.undo.length ? 'Start again' : 'Give up';
  }
  solved() { if (this.state === 'over') return; this.state = 'over'; this.snd.play('good'); this.refresh(); this.linger(1100).then(() => !this.dead && this.o.onEnd({ won: true, fails: this.fails })); }
  async finish() {
    if (this.state === 'over' || this.closing) return;
    const S = this.S;
    if (this.o.puzzle) { if (this.o.puzzle.done(S.s)) return this.solved(); this.state = 'over'; this.refresh(); this.o.onEnd({ won: false }); return; }
    if (!S.s.over && !S.net) { // knocked out early: let the rest play on
      this.closing = true; this.state = 'over'; S.select(0); this.refresh();
      for (let guard = 0; !S.s.over && guard < 400; guard++) {
        const ev = AI.playTurn(S.s, { beam: 1, width: 4 }); S.after?.(ev);
        if (guard % 4 === 3) { await sleep(0); if (this.dead) return; }
      }
      S.gen = null; S.queue = []; S.refresh(); this.view = S.v; this.st.sync(S.v, true);
    }
    this.state = 'over'; S.select(0); this.refresh();
    const res = this.o.judge ? this.o.judge(S.s) : { won: E.placings(S.s)[0] === S.me };
    if (this.conceded && !this.app.quick) res.won = false;
    this.hud.banner(S.s.why === 'agreed' ? 'The game ends by agreement' : 'Play is concluded', '');
    if (this.kind !== 'learn') {
      this.talk.quiet();
      this.talk.bark(ann(S.s.why === 'agreed' ? ANN.agreed : res.won ? ANN.won : this.kind === 'story' ? ANN.over : ANN.lost), { now: true });
      if (res.won && this.kind === 'story' && this.app.prefs.chatter && S.s.why !== 'agreed') this.talk.bark(hint('settled'));
    }
    this.snd.sting(res.won ? 'victory' : 'defeat');
    if (this.st.me) this.st.me.act(res.won ? 'hands' : 'shake');
    if (res.won) for (const c of S.v.cruxes) this.st.fx.pillar(this.st.at(c), this.color(S.me), 0.8, 12, 2);
    await this.linger(2600); if (!this.dead) this.o.onEnd({ ...res, s: S.s });
  }
  concede() {
    const S = this.S; if (S.v.over) return;
    if (S.net) { const err = S.net.send({ t: 'quit' }); if (err) this.deny(err); return; }
    if (this.state !== 'play') return;
    this.conceded = true; S.gen = null; const r = E.act(S.s, S.me, { t: 'quit' }); S.refresh(); S.select(0); S.push(r.ev, { t: 'quit' }); this.pump();
  }
  closed(r) { if (this.dead || this.state === 'over' || this.S.v.over) return; this.state = 'over'; this.o.onClosed?.(r); }

  // ------------------------------------------------------------ drawing
  refresh() { this.paint(); this.hud.draw(); }
  paint() {
    const S = this.S, st = this.st, m = new Map(), marks = []; if (!st.board.g) return;
    const v = S.v; st.pieces.sel = this.busy ? 0 : S.sel; st.pieces.marks = null; st.pieces.expose = this.L?.id === 'flank';
    const goals = this.L ? marksOf(this.L, S.s) : v.goalCells || [];
    if (S.threats && !this.busy) for (const c of S.danger()) m.set(c, HL.danger);
    for (const c of goals) { m.set(c, HL.goal); if (goals.length <= 4 || c === goals[0]) marks.push({ c, color: 0xffc850, beam: true }); }
    if (!this.busy && this.state === 'play') {
      const p = S.piece, o = S.options();
      if (S.mode) for (const c of S.mode.cells) if (c >= 0) m.set(c, S.mode.t === 'spring' ? HL.hit : S.mode.t === 'deploy' ? HL.move : HL.card);
      else if (S.aim) { m.set(S.aim.D.c, HL.hit); for (const c of S.aim.ways) m.set(c, c === S.aim.from ? HL.sel : HL.move); for (const c of S.aim.path) if (c !== S.aim.from) m.set(c, HL.hover); marks.push({ c: S.aim.D.c, color: 0xff4030 }); st.pieces.marks = new Set([S.aim.D.id]); }
      else if (p) {
        for (const c of o.cells) if (m.get(c) !== HL.goal) m.set(c, HL.move);
        if (o.look && p.o !== S.me) for (const c of o.look) m.set(c, HL.danger);
        for (const t of o.targets) { m.set(t.D.c, HL.hit); marks.push({ c: t.D.c, color: 0xff4030 }); }
        st.pieces.marks = new Set(o.targets.map(t => t.D.id)); if (p.o !== S.me) st.pieces.inspect = p.id; else st.pieces.inspect = 0;
        m.set(p.c, HL.sel); if (S.confirm >= 0) m.set(S.confirm, HL.sel);
        if (p.k === K.seed && p.o === S.me && o.cells.length) { const left = E.strainsLeft(p); if (left.length === 1) for (const c of o.cells) if (this.goodGround(v, p, left[0], c)) m.set(c, HL.hint); }
      }
      if (S.hint) { const a = S.hint, q = a.id && E.piece(v, a.id), D = a.d && E.piece(v, a.d); for (const c of [q?.c, a.c, D?.c]) if (c !== undefined && c >= 0) { m.set(c, HL.hint); marks.push({ c, color: 0x60ff80, beam: true }); } }
      if (this.hoverC >= 0 && !m.has(this.hoverC)) m.set(this.hoverC, HL.hover);
      if (this.hoverC >= 0 && p && o.rc && o.cells.includes(this.hoverC) && !S.aim) for (const c of E.pathTo(o.rc, p.c, this.hoverC)) m.set(c, HL.sel);
    }
    if (!S.piece) st.pieces.inspect = 0;
    if (st.pieces.expose && !st.pieces.marks) st.pieces.marks = new Set(v.pcs.filter(p => p.o !== S.me).map(p => p.id));
    st.board.highlight(m); st.mark(marks);
  }
  goodGround(v, p, strain, c) { return BLOOMS[strain][E.groundOf(v, p.o, c)] !== 'fodder'; }

  // ------------------------------------------------------------ input
  deny(t) { if (!t) return; this.snd.play('deny'); this.hud.deny(t); }
  act(a) {
    if (this.state !== 'play') return;
    const out = a.t === 'accept' || a.t === 'refuse';
    if (!this.canPlay && !(out && !this.S.pending)) return this.deny(this.S.v.cur !== this.S.me ? 'Wait for your turn' : '');
    const r = this.S.act(a); this.handle(r); return r;
  }
  handle(r) {
    this.idle = 0;
    if (r.err) { this.deny(r.err); return; }
    if (r.act || r.sent) {
      const a = r.act || r.sent; this.look = -1; this.hud.side = null; this.hud.b.hint.classList.remove('glow');
      if (a.t === 'end') this.snd.play('endturn', 0.7);
      if (this.st.me && (a.t === 'move' || a.t === 'hit')) { const c = a.c; if (c >= 0) { this.st.me.faceTo(this.st.board.X(c), this.st.board.Z(c)); } }
      if (r.act) this.pump(); else this.refresh();
      return;
    }
    if (r.sel) { this.look = -1; this.hud.side = null; this.snd.play('select'); this.st.buzz(8); }
    else if (r.aim) { this.snd.play('aim'); this.st.buzz(10); }
    else if (r.off) this.snd.play('deselect');
    else if (r.look !== undefined) { this.look = this.look === r.look ? -1 : r.look; this.snd.play('click', 0.6); }
    else if (r.confirm !== undefined || r.spring) this.snd.play('click');
    this.refresh();
    if (this.L) this.checkLesson([]);
  }
  tap(x, y, touch) {
    if (this.state !== 'play') return;
    if (this.busy || this.S.pending) { this.buffered = { t: performance.now(), f: () => this.tap(x, y, touch) }; return; }
    if (this.hold) return;
    const S = this.S; let { c, id, ground, miss } = this.st.pick(x, y, touch);
    // when placing something on the ground, prefer the ground under the finger
    if (S.mode && ground >= 0 && S.mode.cells.has(ground) && !S.mode.cells.has(c)) { c = ground; id = 0; }
    if (S.aim && ground >= 0 && S.aim.ways.includes(ground) && id === S.sel) { c = ground; id = 0; }
    // a near miss on a bystander, over ground the chosen piece can reach, means the ground
    if (id && !S.mode && !S.aim && ground >= 0 && ground !== c && S.piece) {
      const o = S.options();
      if (o.cells.includes(ground) && (id === S.sel ? miss > 0.3 : !o.targets.some(t => t.D.id === id) && miss > 0.45)) { c = ground; id = 0; }
    }
    if (c < 0 && !id) { if (this.look >= 0 || this.hud.side) { this.look = -1; this.hud.side = null; this.refresh(); } else if (S.cancel()) this.handle({ off: 1 }); return; }
    if (S.mode?.t === 'card' && S.mode.cells.has(-1)) { S.cancel(); return this.handle({ off: 1 }); }
    if (S.mode?.t === 'spring' && c !== S.mode.c) { S.cancel(); return this.handle({ off: 1 }); }
    this.hud.side = null;
    this.handle(S.tap(c, id, this.app.prefs.confirmMove));
  }
  hover(x, y) {
    if (this.state !== 'play' || this.busy || this.L?.keys) return;
    let c = -1; if (x >= 0) c = this.st.pick(x, y, false).c;
    if (c === this.hoverC) return; this.hoverC = c;
    const v = this.S.v, p = c >= 0 ? E.at(v, c) : null;
    this.st.canvas.style.cursor = p || (this.S.mode?.cells.has(c)) || this.S.options().cells.includes(c) ? 'pointer' : '';
    let tip = '';
    if (c >= 0) {
      tip = p ? `${KINDS[p.k].name} · ${p.m}/${KINDS[p.k].mor} · ${groundText(v, c)}` : (v.crux[c] ? 'Crux-point · ' : '') + groundText(v, c);
      const t = p && this.S.options().targets.find(t => t.D.id === p.id);
      if (t) { const A = this.S.piece, o = E.odds(v, A, p, t.from, this.S.g.d(A.c, t.from)); tip = `${KINDS[p.k].name} · ${o.a} against ${o.d}${o.kill > 0 ? ` · ${Math.round(o.kill * 100)}% to destroy` : ''}`; }
    }
    this.hud.tip(tip); this.paint();
  }
  advise(auto) {
    const a = this.S.advise();
    if (!a) { this.hud.feed(this.o.puzzle ? 'No way through from here. Take a move back.' : 'Follow the instruction above.', '#c8a060'); return; }
    this.hud.feed(describe(this.S.v, a), '#60d080', 'note');
    if (!this.L && !auto) this.talk.bark(hint('suggest'), { soft: true });
    const c = a.c >= 0 ? a.c : E.piece(this.S.v, a.id)?.c; if (c !== undefined) this.st.rig.focus(this.st.board.X(c), this.st.board.Z(c), 0.7);
    if (a.t === 'end') this.wantEnd = true;
    this.refresh();
  }
  emote(i) { this.st.me?.act(EMOTES[i][1]); this.snd.play('emote'); this.app.hall.emote(i); this.hud.feed(`You: ${EMOTES[i][0]}`, this.color(this.S.me)); }

  action(a) {
    const S = this.S, rig = this.st.rig;
    if (a === 'menu') { if (this.cancel()) return; return this.app.pause(); }
    if (a === 'cancel') { this.cancel(); return; }
    if (a === 'view') { rig.setMode(rig.mode === 'walk' ? 'seat' : 'walk'); this.snd.play('view'); this.ui.viewed = true; this.app.prefs.view = rig.mode; this.app.savePrefs(); this.refresh(); if (this.L) this.checkLesson(); return; }
    if (a === 'rotl' || a === 'rotr') { const d = a === 'rotl' ? -1 : 1; if (rig.mode === 'seat') { rig.seat.tyaw -= d * Math.PI / 4; rig.turned += 0.8; } else rig.look(d * 0.8, 0); return; }
    if (a === 'zin' || a === 'zout') { rig.zoom(a === 'zin' ? 1 / T.zoomStep : T.zoomStep); return; }
    if (a === 'threat') { S.threats = !S.threats; return this.refresh(); }
    if (a === 'pact' || a === 'emote') { if (a === 'emote' && !this.social) return; if (a === 'pact' && (this.oneTurn || S.gate)) return; this.hud.side = this.hud.side === a ? null : a; this.look = -1; return this.refresh(); }
    if (a === 'fast') { if (S.houseTurn) { this.hurry = !this.hurry; this.refresh(); } return; }
    if (this.state !== 'play') return;
    if (a === 'undo') { if (this.busy) return; if (S.takeBack()) { this.snd.play('undo'); this.view = S.v; this.st.sync(S.v, true); if (this.o.puzzle) this.endLabel = S.undo.length ? 'Start again' : 'Give up'; this.refresh(); this.o.onSave?.(S.s); } else this.deny(S.net ? '' : 'Only plain moves can be taken back'); return; }
    if (!this.canPlay) { if (this.busy && a === 'next') this.buffered = { t: performance.now(), f: () => this.action(a) }; else if (S.v.cur !== S.me && !this.oneTurn) this.deny('Wait for your turn'); return; }
    this.idle = 0;
    if (a === 'next') { const id = S.nextReady(); if (!id) return this.deny('No piece is ready'); const p = S.piece; rig.focus(this.st.board.X(p.c), this.st.board.Z(p.c), 0.6); if (rig.mode === 'walk') this.face(p.c); return this.handle({ sel: p }); }
    if (a === 'hint') return this.advise();
    if (a === 'end') {
      if (this.o.puzzle) { if (S.undo.length) { this.fails++; S.s = this.o.puzzle.make(); S.undo = []; S.refresh(); S.select(0); S.hint = null; this.view = S.v; this.st.sync(S.v, true); this.endLabel = 'Give up'; this.snd.play('undo'); return this.refresh(); } return this.o.onEnd({ won: false, quit: true }); }
      if (performance.now() - (this.turnAt || 0) < T.endTurnGraceMs && !this.app.quick) return;
      this.wantEnd = false; return this.act({ t: 'end' });
    }
    if (a === 'confirm') { if (S.aim) return this.handle(S.strike(false)); if (S.mode) return this.handle(S.commit()); if (S.confirm >= 0 && S.piece) return this.act({ t: 'move', id: S.sel, c: S.confirm }); return; }
    if (a === 'spare') { if (S.aim) this.handle(S.strike(true)); return; }
    if (a === 'approach') { if (S.cycleWay()) { this.snd.play('click'); this.refresh(); } return; }
    if (a === 'special') { const t = S.options().specials[0]; if (t) this.act({ t, id: S.sel }); else if (S.springable()[0]) this.act({ t: 'spring', c: S.springable()[0].c }); return; }
    if (a.startsWith('sp:')) return this.act({ t: a.slice(3), id: S.sel });
    if (a.startsWith('spring:')) { const c = +a.slice(7), t = S.v.traps.find(t => t.c === c && t.o === S.me); if (!t) return; S.select(0); S.mode = { t: 'spring', c, k: t.k, cells: new Set([c]) }; rig.focus(this.st.board.X(c), this.st.board.Z(c)); this.snd.play('card'); return this.refresh(); }
    const m = /^(card|res)(\d)$/.exec(a);
    if (m) { const err = m[1] === 'card' ? S.pickCard(+m[2]) : S.pickReserve(+m[2]); if (err) return this.deny(err); this.look = -1; this.hud.side = null; this.snd.play('card'); this.refresh(); }
  }
  face(c) { const r = this.st.rig; this.turnTo = Math.atan2(-(this.st.board.X(c) - r.x), -(this.st.board.Z(c) - r.z)); }
  cancel() { if (this.hud.side) { this.hud.side = null; this.refresh(); return true; } if (this.look >= 0) { this.look = -1; this.refresh(); return true; } if (this.S.cancel()) { this.handle({ off: 1 }); return true; } return false; }

  update(dt, inp) {
    const rig = this.st.rig, S = this.S;
    if (this.turnTo !== undefined) { const d = Math.atan2(Math.sin(this.turnTo - rig.yaw), Math.cos(this.turnTo - rig.yaw)); if (Math.abs(d) < 0.01 || inp.x || inp.y || inp.turn) this.turnTo = undefined; else rig.yaw += d * (1 - Math.exp(-T.faceEasePerS * dt)); }
    this.hud.tick(dt);
    if (S.net) S.net.stand(rig.x, rig.z, this.st.me?.yaw || 0);
    if (S.net?.others) S.net.others.forEach((p, i) => { const a = this.st.seats[i]; if (!p || !a || i === S.me) return; a.remote = true; const x = p[0] / 100, z = p[1] / 100, d = Math.hypot(x - a.pos.x, z - a.pos.z); if (d > 12) a.place(x, this.st.ground(x, z), z); else if (d > 0.3) a.go(x, z, Math.max(3, d * 4)); else { a.goal = null; a.vel.set(0, 0, 0); a.want = p[2] / 100; } });
    if (this.L && !this.hold && (this.L.id === 'walk' || this.L.id === 'look')) { this.ui.walked = rig.walked - this.w0; this.ui.turned = rig.turned - this.t0; if (this.app.auto) { this.ui.walked = 9; this.ui.turned = 9; } this.checkLesson(); }
    if (this.canPlay && !this.oneTurn && !S.net) {
      this.idle += dt;
      if (this.idle > T.hintAfterS && this.app.prefs.hints && !this.nudged) { this.nudged = true; this.hud.b.hint.classList.add('glow'); this.hud.feed(this.app.input.touch ? 'The lamp offers advice whenever you want it.' : `Press ${keyName(keyFor(this.app.prefs, 'hint'))} for advice.`, '#60d080', 'note'); }
    } else if (this.idle < 1) this.nudged = false;
    if (!this.oneTurn) this.snd.setHeat(S.v.over ? 0 : Math.min(1, (S.v.round - 1) / Math.max(1, S.v.rounds - 1)) * 0.9);
  }
}
