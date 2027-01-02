// Playing a board of Azad: selection, previews, cards, opponents and the HUD.
import * as A from '../../core/azad.js';
import { choose } from '../../core/ai.js';
import { T, FEEL } from '../../core/tuning.js';
import { Undo } from '../../core/feel.js';
import { BoardView, HL, TEAM_COLS, TEAM_MARKS, EL_COLS } from '../gfx/board.js';
import { venue } from '../gfx/venues.js';
import { Session } from './session.js';
import { h, fill, refill, btn, icon, banner, toast, CARD_ICONS, EL_ICONS } from '../ui.js';

const { K, C, OP, PIECES, GROUND, CARDS, EL } = A;
const pct = v => Math.round(v * 100) + '%';

export class AzadGame extends Session {
  /** o: { opts | state, names, title, kicker, venue, looks, reveal, goal, script, net, carry } */
  constructor(app, o) {
    super(app, o); this.kind = 'azad';
    this.s = this.restored('azad') || o.state || A.create(o.opts); this.g = A.geo(this.s.R);
    this.me = o.me ?? 0; this.names = o.names || this.s.pl.map((_, i) => (i === 0 ? 'You' : `Rival ${i}`));
    this.net = o.net || null; this.sel = -1; this.card = -1; this.src = -1; this.armed = -1; this.hov = -1;
    this.undo = new Undo(this.net ? 0 : o.undo ?? T.undoLimit); this.stats = { converts: 0, regicide: 0, lost: 0, moves: 0 };
    this.shown = this.s.pl.map(() => 0); this.loop = 0; this.pending = false; this.taught = app.taught;
    if (this.resumed) {
      const r = o.resume; Object.assign(this.stats, r.stats); if (Number.isInteger(r.undo)) this.undo.left = Math.max(0, Math.min(this.undo.left, r.undo));
      (o.script || []).forEach((b, i) => { if (r.fired?.includes(i)) b.done = true; });
    }
  }

  async init() {
    const v = venue(this.o.venue, this.s, this.o.looks || []);
    this.view = new BoardView(this.st, this.s, { ...v, me: this.me, reveal: this.o.reveal, sound: (n, k) => this.boardSound(n, k), float: (p, t, k, o) => this.float(p, t, k, TEAM_COLS[o]) });
    this.view.onEvent = e => this.onEvent(e);
    await this.view.init();
    if (this.dead) { this.view.dispose(); return this; }
    this.s.ev = [];
    this.mount();
    const home = this.s.pl[this.me]?.home ?? 0;
    let yaw = this.me > 0 ? Math.atan2(this.g.x[home], this.g.y[home]) : 0;
    if (v.yawLimit) yaw = Math.max(-0.5, Math.min(0.5, yaw)) + 0.2;
    this.home(this.view.radius + 0.6, { yaw, limit: v.yawLimit, k: 0.98 });
    this.buildHud(); this.refresh(); this.settle();
    this.app.sound.score(this.o.music || (this.o.venue === 'inferno' ? 'tense' : 'think')); this.app.sound.ambience(this.o.venue === 'inferno' ? 'fire' : this.o.venue === 'ship' ? 'hum' : null);
    const B = A.BOARDS[this.s.board];
    banner(B.name, this.o.goal?.text || B.text, { kicker: this.resumed ? 'Resumed' : this.o.kicker || this.o.title, s: 2.6, kind: 'big' });
    this.run();
    return this;
  }
  boardSound(n, k) { if (n === 'step') this.sfx(k === K.HEAVY || k === K.PREMISE ? 'heavy' : 'step', 0.7); else this.sfx(n); }
  get busy() { return this.view.busy || this.pending; }
  get mine() { return !this.s.over && this.s.turn === this.me && !this.auto && !this.over; }
  name(i) { return this.names[i] ?? `Player ${i + 1}`; }
  help() { this.app.help('azad'); }

  // ------------------------------------------------------------------ flow
  async run() {
    const id = ++this.loop;
    if (!this.app.quick) await this.wait(this.net ? 0.2 : T.revealS * 0.7);
    while (!this.dead && id === this.loop && !this.s.over) {
      await this.hook('turn');
      if (this.dead || id !== this.loop || this.s.over) break;
      this.refresh();
      if (this.net) { if (this.mine) this.announce(); return; }
      if (this.mine) { this.announce(); this.idle = 0; this.store(); return; } // a move made while the board opened can still be undone
      await this.aiTurn(id);
    }
    if (!this.dead && id === this.loop && this.s.over) this.end();
  }
  store() { this.keep('azad', { stats: this.stats, undo: this.undo.left, fired: (this.o.script || []).flatMap((b, i) => (b.done ? [i] : [])) }); }
  announce() {
    const key = this.s.round + ':' + this.s.turn; if (this.said === key) return; this.said = key;
    this.sfx('turn');
    const last = this.s.round === this.s.rounds;
    banner(last ? 'Final round' : 'Your turn', `Round ${this.s.round} of ${this.s.rounds}`, { col: TEAM_COLS[this.me], s: 1.3, kind: last ? 'warn' : '' });
    this.follow({ x: this.homeCam.x, z: this.homeCam.z }, 1);
  }
  async aiTurn(id) {
    const s = this.s, i = s.turn, r = s.round;
    this.stat({ turn: i, phase: 'ai' });
    if (!await this.wait(T.aiThinkS)) return;
    for (let n = 0; n < 14 && !s.over && s.turn === i && s.round === r; n++) {
      if (this.dead || id !== this.loop) return;
      const cmd = choose(s, i);
      if (!this.apply(i, cmd) && !this.apply(i, [OP.END, 0, 0, 0])) break;
      const c = cmd[0] === OP.MOVE ? cmd[2] : cmd[0] === OP.CARD && cmd[2] ? cmd[2] : -1;
      if (c >= 0 && s.pl.length <= 4) this.follow(this.view.field.pos(c));
      await this.flush();
      if (cmd[0] !== OP.END && !await this.wait(T.aiGapS)) return;
    }
    if (!s.over && s.turn === i && s.round === r) { this.apply(i, [OP.END, 0, 0, 0]); await this.flush(); }
  }
  apply(i, cmd) {
    const ok = A.act(this.s, i, cmd);
    if (ok) this.tally(this.s.ev);
    return ok;
  }
  tally(evs) {
    for (const e of evs) {
      if (e.e === 'convert' && e.o === this.me) this.stats.converts++;
      if (e.e === 'take' && e.by === this.me && e.k === K.PREMISE) this.stats.regicide++;
      if (e.e === 'take' && e.o === this.me) this.stats.lost++;
    }
  }
  flush() { const evs = this.s.ev; this.s.ev = []; const p = this.view.play(evs, this.s); this.refresh(); return p.then(() => { if (!this.dead) this.refresh(); }); }

  async hook(when) {
    const sc = this.o.script; if (!sc || this.net) return;
    for (const b of sc) {
      if (b.done || (b.when || 'turn') !== when) continue;
      if (b.round && (this.s.round < b.round || (this.s.turn !== this.me && !b.any))) continue;
      if (b.if && !b.if(this.s, this)) continue;
      b.done = true;
      if (b.fx) { b.fx(this.s, this); await this.flush(); }
      if (b.say) { this.say(b.who || '', b.say, 6); if (b.hold && !this.app.quick) await this.wait(b.hold); }
      if (b.banner) banner(b.banner, b.sub || '', { s: 2.4, kind: 'warn' });
      if (b.sound) this.sfx(b.sound);
    }
  }

  /** A command from the player. */
  async command(cmd) {
    if (!this.mine || this.busy) return false;
    const s = this.s, r = s.round;
    this.deselect(true); this.idle = 0; this.hinted = null;
    if (this.net) {
      this.pending = true; this.refresh();
      const ok = await this.net.send(cmd);
      this.pending = false; if (!ok && !this.dead) { this.sfx('deny'); this.refresh(); }
      return ok;
    }
    const snap = A.clone(s), rng0 = s.rng, traps0 = s.traps.length;
    if (!this.apply(this.me, cmd)) { this.sfx('deny'); this.refresh(); return false; }
    this.stats.moves++;
    if (cmd[0] === OP.END) this.sfx('end');
    // only moves that revealed nothing hidden or random can be taken back
    const same = !s.over && s.turn === this.me && s.round === r;
    if (same && cmd[0] === OP.MOVE && s.rng === rng0 && s.traps.length === traps0) this.undo.push(snap); else this.undo.clear();
    await this.flush();
    if (this.dead) return true;
    await this.hook('move');
    if (this.dead) return true;
    this.store();
    if (s.over || s.turn !== this.me || s.round !== r) { this.undo.clear(); this.run(); return true; }
    if (!A.canMove(s, this.me) && !(A.canCard(s, this.me) && s.pl[this.me].hand.some(c => A.targets(s, this.me, c).length))) {
      const seq = s.seq; if (await this.wait(T.autoEndS) && s.seq === seq && this.s === s) this.command([OP.END, 0, 0, 0]);
    }
    return true;
  }
  takeBack() {
    if (!this.mine || this.busy) return;
    const s = this.undo.pop(); if (!s) { this.sfx('deny'); return; }
    this.s = s; this.deselect(true); this.view.sync(s); this.sfx('undo'); this.refresh(); this.store();
  }

  // ---- live play
  adopt(s, evs, fresh) {
    const was = this.s.turn + ':' + this.s.round;
    this.s = s; this.tally(evs);
    if (fresh) { this.view.sync(s); this.refresh(); } else this.view.play(evs, s).then(() => { if (!this.dead) { this.refresh(); if (this.s.over) this.end(); } });
    if (was !== s.turn + ':' + s.round) { this.deselect(true); if (this.mine) this.announce(); }
    else if (this.sel >= 0 && !A.byId(s, this.sel)) this.deselect(true);
    this.refresh();
    if (fresh && s.over) this.end();
  }

  onEvent(e) {
    if (e.e === 'out') { banner(e.o === this.me ? 'Your Premise has fallen' : `${this.name(e.o)} is out`, '', { col: TEAM_COLS[e.o], kind: 'warn', s: 2 }); }
    else if (e.e === 'betray') { banner('The pact is over', 'Every player for themselves', { kind: 'warn', s: 2.2 }); this.sfx('warn'); }
    else if (e.e === 'card' && e.o !== this.me) {
      const c = CARDS[e.card]; this.float(null, `${this.name(e.o)} ${e.card === C.AMBUSH ? 'deposits a card with the Adjudicator' : `plays ${c.name}`}`, 'card', TEAM_COLS[e.o]);
    }
  }

  result() {
    const s = this.s, sc = A.scores(s), rank = A.ranking(s);
    return { win: s.win, won: s.win === this.me, scores: sc, out: s.pl.map(p => p.out), rank, place: rank.indexOf(this.me) + 1,
      kills: s.pl.map(p => p.kills), glory: s.pl.map(p => p.glory), names: this.names, round: s.round, board: s.board, ...this.stats };
  }
  async end() {
    if (this.ending) return; this.ending = true;
    this.deselect(true); this.refresh(); this.stat({ phase: 'over' });
    const r = this.result(), G = this.o.goal || {}, pass = G.pass ? G.pass(r) : r.won;
    r.passed = !!pass;
    // a board the story lets you lose is still shown as a loss
    const good = pass && (r.won || !G.free);
    if (!this.net) {
      this.app.sound.sting(good ? 'victory' : 'defeat');
      const p = A.premise(this.s, this.s.win); if (p) { const v = this.view.field.pos(p.c); this.st.fx.pillar(v.x, v.y, v.z, this.view.col(this.s.win, 3), 12, 1.2, 1.6); this.st.fx.wave(v.x, v.y, v.z, 8, this.view.col(this.s.win, 2), 1.4); }
      banner(good ? (G.won || 'Victory') : (G.lost || (G.free ? 'Board lost' : 'Defeat')), `${this.name(this.s.win)} ${this.s.win === this.me && this.name(this.me) === 'You' ? 'hold' : 'holds'} the board`, { s: 2, kind: 'big ' + (good ? 'good' : 'bad') });
      await this.wait(T.endHoldS);
    }
    if (!this.dead) this.finish(r);
  }
  concede() {
    if (this.s.over) return;
    if (this.net) { this.net.send([OP.RESIGN, 0, 0, 0]); return; }
    this.loop++; A.act(this.s, this.me, [OP.RESIGN, 0, 0, 0]); if (!this.s.over) A.finish(this.s);
    this.flush().then(() => this.end());
  }

  // ------------------------------------------------------------------ selection
  get piece() { return this.sel >= 0 ? A.byId(this.s, this.sel) : null; }
  canAct(p) { return p && p.o === this.me && !p.done && this.s.orders > 0 && this.mine; }
  select(p) {
    this.card = -1; this.src = -1; this.armed = -1; this.sel = p.id; this.view.select(p.id);
    this.reach = this.canAct(p) ? A.reach(this.s, p) : null;
    this.sfx('select', 0.8); this.taught.select = 1; this.paint(); this.refresh();
  }
  deselect(quiet) { this.sel = -1; this.card = -1; this.src = -1; this.armed = -1; this.reach = null; this.tg = null; this.view.select(-1); if (!quiet) { this.paint(); this.refresh(); } else this.paint(); }
  pickCard(i) {
    const s = this.s, c = s.pl[this.me]?.hand[i];
    if (c === undefined) return;
    if (this.card === i) { if (CARDS[c].aim === 'none' && this.canPlay(i)) return this.command([OP.CARD, i, 0, 0]); return this.deselect(); }
    this.deselect(true); this.card = i; this.sfx('card');
    this.tg = this.canPlay(i) ? new Set(A.targets(s, this.me, c)) : new Set();
    this.paint(); this.refresh();
  }
  canPlay(i) { const s = this.s, c = s.pl[this.me]?.hand[i]; return this.mine && c !== undefined && A.canCard(s, this.me) && A.targets(s, this.me, c).length > 0; }
  get cardId() { return this.card >= 0 ? this.s.pl[this.me]?.hand[this.card] : undefined; }

  paint() {
    const m = new Map(), s = this.s;
    if (this.hinted && this.sel < 0 && this.card < 0) for (const c of this.hinted) m.set(c, HL.GOAL);
    if (this.card >= 0 && this.tg) {
      if (CARDS[this.cardId]?.aim !== 'none') for (const c of this.tg) m.set(c, HL.TARGET);
      if (this.src >= 0) m.set(this.src, HL.SELECT);
      if (this.armed >= 0) m.set(this.armed, HL.SELECT);
    } else if (this.piece) {
      if (this.reach) {
        for (const [c, o] of this.reach) if (!o.blocked) m.set(c, o.atk ? HL.ATTACK : HL.MOVE);
        const t = this.armed >= 0 ? this.armed : this.hov, o = this.reach.get(t);
        if (o && !o.blocked) for (const c of A.pathTo(this.reach, this.piece.c, t)) if (c !== t || !o.atk) m.set(c, HL.PATH);
      } else if (this.piece.o !== this.me) for (const [c, o] of A.reach(s, this.piece)) if (!o.blocked) m.set(c, HL.DANGER);
      m.set(this.piece.c, HL.SELECT);
    }
    this.view.highlight(m);
  }

  cellAt(x, y) {
    if (x < 0) return -1;
    const c = this.view.field.pick(this.st.ray(x, y));
    // a highlighted empty cell wins over a piece standing in front of it, unless the pointer is on a target piece
    const live = q => (this.reach ? (this.reach.get(q)?.atk || A.at(this.s, q)?.o === this.me) : this.tg ? this.tg.has(q) : true);
    const p = this.view.pick(x, y, pc => live(pc.c));
    if (p >= 0 && A.at(this.s, p) && live(p)) return p;
    return c;
  }
  hover(x, y) { if (this.over) return; this.point(this.cellAt(x, y)); }
  point(c, kb) {
    if (c === this.hov && !kb) return;
    const old = [...this.view.pieces.values()].find(p => p.hover); if (old) old.hover = false;
    this.hov = c; this.view.hover(c);
    const p = c >= 0 ? A.at(this.s, c) : null; if (p && this.view.pieces.get(p.id)) this.view.pieces.get(p.id).hover = true;
    this.st.canvas.style.cursor = c >= 0 && (this.legal(c) || (p && p.o === this.me)) ? 'pointer' : '';
    if (this.reach) this.paint();
    this.info();
    if (kb) { const v = this.view.field.pos(c), q = this.st.project(v); if (q.x < 80 || q.y < 100 || q.x > this.st.w - 80 || q.y > this.st.h - 160) { this.userCam = true; this.st.look({ x: v.x, z: v.z }); this.st.clampGoal(); } }
  }
  legal(c) {
    if (!this.mine || c < 0) return false;
    if (this.card >= 0) return CARDS[this.cardId].aim !== 'none' && this.tg?.has(c);
    const o = this.reach?.get(c); return !!o && !o.blocked;
  }
  tap(x, y, touch) { const c = this.cellAt(x, y); this.idle = 0; this.queue(() => this.press(c, touch)); }
  press(c, touch) {
    if (this.over || this.dead) return;
    const s = this.s, p = c >= 0 ? A.at(s, c) : null;
    if (this.legal(c)) {
      const confirm = touch ? this.app.prefs.confirm !== 'never' && (this.app.prefs.confirm === 'always' || this.card >= 0 || this.reach.get(c).atk) : this.app.prefs.confirm === 'always';
      const picking = this.card >= 0 && this.cardId === C.AIR && this.src < 0;
      if (confirm && !picking && this.armed !== c) { this.armed = c; this.hov = c; this.sfx('select', 0.5); this.paint(); this.info(); this.controls(); return; }
      return this.commit(c);
    }
    if (this.card >= 0) { if (c >= 0 && this.mine) this.sfx('deny', 0.6); this.deselect(); if (!p) return; }
    if (p && p.id !== this.sel) { this.select(p); return; }
    if (this.sel >= 0) { this.sfx('back', 0.6); this.deselect(); }
    else if (touch) { this.hov = c; this.info(); }
  }
  commit(c) {
    if (!this.legal(c)) return;
    if (this.card >= 0) {
      if (this.cardId === C.AIR) {
        if (this.src < 0) { this.src = c; this.tg = new Set(A.targets(this.s, this.me, C.AIR, c)); this.sfx('select'); this.paint(); this.refresh(); return; }
        return this.command([OP.CARD, this.card, this.src, c]);
      }
      return this.command([OP.CARD, this.card, c, 0]);
    }
    this.taught.move = 1;
    return this.command([OP.MOVE, this.sel, c, 0]);
  }
  nextPiece() {
    const list = this.s.pc.filter(p => this.canAct(p)); if (!list.length) return false;
    const i = list.findIndex(p => p.id === this.sel), p = list[(i + 1) % list.length];
    this.select(p); this.cursor = p.c; this.point(p.c, true); return true;
  }
  hint() {
    if (!this.mine || this.busy) return;
    const t = A.clone(this.s); t.pl[this.me].skill = 1; t.pl[this.me].style = 6; t.traps = t.traps.filter(x => x.o === this.me || this.o.reveal);
    const [op, a, b, c] = choose(t, this.me);
    this.deselect(true);
    if (op === OP.MOVE) { const p = A.byId(this.s, a); this.select(p); this.armed = b; this.hov = b; this.cursor = b; this.say('Counsel', `${PIECES[p.k].name}: ${A.at(this.s, b) ? 'strike here' : `take this ${GROUND[this.s.t[b]].name.toLowerCase()}`}. Confirm to play it.`, 5); }
    else if (op === OP.CARD) {
      this.pickCard(a); const id = this.cardId;
      if (id === C.AIR) { this.src = b; this.tg = new Set(A.targets(this.s, this.me, C.AIR, b)); this.armed = c; } else if (CARDS[id].aim !== 'none') this.armed = b;
      this.say('Counsel', `Play ${CARDS[id].name}. Confirm to play it.`, 5);
    } else this.say('Counsel', 'Nothing more is worth the risk. End your turn.', 4);
    this.idle = 0; this.paint(); this.refresh();
  }
  act(a, soft) {
    if (this.common(a)) return true;
    this.idle = 0;
    if (a === 'cancel') { if (this.sel >= 0 || this.card >= 0) { this.sfx('back', 0.6); this.deselect(); return true; } return !!soft; }
    if (a === 'end') { if (this.mine) this.queue(() => this.command([OP.END, 0, 0, 0])); return true; }
    if (a === 'undo') { this.takeBack(); return true; }
    if (a === 'hint') { this.hint(); return true; }
    if (a === 'next') return this.nextPiece();
    if (a[0] === 'n' && a.length === 2) { this.pickCard(+a[1] - 1); return true; }
    if (a === 'card') { const n = this.s.pl[this.me]?.hand.length || 0; if (this.card + 1 < n) this.pickCard(this.card + 1); else this.deselect(); return true; }
    if (['up', 'down', 'left', 'right'].includes(a)) {
      const start = this.piece?.c ?? this.s.pc.find(p => this.canAct(p))?.c ?? A.premise(this.s, this.me)?.c ?? 0;
      return this.moveCursor(a, () => Array.from({ length: this.g.n }, (_, c) => ({ c, ...this.view.screen(c) })), start);
    }
    if (a === 'confirm') {
      if (this.card >= 0 && CARDS[this.cardId].aim === 'none') { if (this.canPlay(this.card)) this.command([OP.CARD, this.card, 0, 0]); return true; }
      if (this.armed >= 0) { this.commit(this.armed); return true; }
      if (this.cursor >= 0) { const c = this.cursor; this.queue(() => this.press(c, false)); return true; }
      return this.nextPiece();
    }
    return false;
  }

  // ------------------------------------------------------------------ HUD
  buildHud() {
    const B = A.BOARDS[this.s.board];
    this.title(this.o.kicker || 'Azad', this.o.title || B.name, this.o.goal?.text || (this.o.title ? B.name : `Hold the most ground after ${this.s.rounds} rounds`));
    this.rows = this.s.pl.map((p, i) => {
      const r = { val: h('b.sc', '0'), sub: h('small'), bar: h('i') };
      r.el = h('div.prow', { style: { '--c': TEAM_COLS[i] }, data: { p: i } }, h('span.mark', TEAM_MARKS[i]), h('div.pn', h('span', this.name(i)), r.sub), r.val, h('div.sbar', r.bar));
      return r;
    });
    this.roundEl = h('div#round'); this.clockEl = h('span#clock');
    fill(this.el.tc, h('div.scoreboard', this.rows.map(r => r.el)));
    this.el.tl.append(h('div.roundline', this.roundEl, this.clockEl));
    this.handEl = h('div#hand'); fill(this.el.bc, this.handEl);
  }
  refresh() {
    if (this.dead || !this.rows) return;
    const s = this.s, sc = A.scores(s), top = Math.max(20, ...sc);
    if (this.sel >= 0) { const p = this.piece; if (!p) this.deselect(true); else this.reach = this.canAct(p) ? A.reach(s, p) : null; }
    s.pl.forEach((p, i) => {
      const r = this.rows[i];
      r.el.classList.toggle('turn', s.turn === i && !s.over); r.el.classList.toggle('out', !!p.out);
      const ally = i !== this.me && A.allied(s, i, this.me), pact = !ally && i !== this.me && s.pl.some((q, j) => j !== i && j !== this.me && !q.out && A.allied(s, i, j));
      const carry = this.o.carry ? ` · total ${this.o.carry[i] + sc[i]}` : '';
      const tally = this.o.tally?.[i] ? ` · ${this.o.tally[i]} won` : '';
      r.sub.textContent = p.out ? 'Eliminated' : `${A.DOCTRINES[p.doc].name}${ally ? ' · ally' : pact ? ' · coalition' : ''}${carry}${tally}`;
      r.bar.style.width = (sc[i] / top * 100) + '%'; r.goal = sc[i];
    });
    this.roundEl.textContent = `Round ${s.round}/${s.rounds}`;
    // hand
    const me = s.pl[this.me], hand = me ? me.hand : [];
    const key = hand.join() + '|' + this.card + '|' + hand.map((_, i) => +this.canPlay(i)).join('');
    if (key !== this.handKey) {
      this.handKey = key;
      fill(this.handEl, hand.map((c, i) => {
        const D = CARDS[c], ok = this.canPlay(i);
        return h('button.gcard', { cls: `${this.card === i ? 'sel' : ''} ${ok ? '' : 'off'} c${c}`, style: D.el !== undefined ? { '--c': EL_COLS[D.el] } : null, onclick: () => this.pickCard(i), snd: 'hover', title: D.text, 'aria-label': `${D.name}: ${D.text}`, data: { card: c } },
          h('kbd', String(i + 1)), icon(CARD_ICONS[c]), h('b', D.name), h('small', D.text));
      }));
    }
    this.controls(); this.info(); this.coach();
    this.stat({ round: s.round, rounds: s.rounds, turn: s.turn, me: this.me, orders: s.orders, hand: hand.length, pieces: s.pc.length, score: sc[this.me] ?? 0, phase: s.over ? 'over' : this.mine ? (this.busy ? 'busy' : 'play') : 'ai', sel: this.sel, players: s.pl.length });
  }
  controls() {
    const s = this.s, mine = this.mine;
    const pips = h('div.pips', { title: 'Orders left this turn' }, h('span', 'Orders'), Array.from({ length: Math.max(s.per, s.orders) }, (_, i) => h('i', { cls: i < s.orders && mine ? 'on' : '' })));
    const buffs = [s.surge && mine ? h('span.buff', icon('surge'), '+2 attack') : null, s.stride && mine ? h('span.buff', icon('stride'), '+1 move') : null];
    const c = this.cardId, go = mine && (this.armed >= 0 || (c !== undefined && CARDS[c].aim === 'none' && this.canPlay(this.card)));
    const spent = mine && s.orders <= 0;
    refill(this.el.br,
      go ? btn(c !== undefined ? `Play ${CARDS[c].name}` : this.reach?.get(this.armed)?.atk ? 'Attack' : 'Move here', () => this.act('confirm'), { id: 'confirm', cls: 'primary go', icon: 'check' }) : null,
      h('div.ctlrow',
        mine ? buffs : null,
        mine && !this.net && (this.o.undo ?? T.undoLimit) > 0 ? btn(String(this.undo.left), () => this.takeBack(), { id: 'undo', icon: 'undo', disabled: !this.undo.can || this.busy, title: 'Undo last move (Z)', aria: `Undo, ${this.undo.left} left`, snd: 'hover' }) : null,
        mine && this.app.prefs.hints ? btn(null, () => this.hint(), { id: 'hint', icon: 'hint', title: 'Hint (H)', aria: 'Hint', cls: 'ib' + (this.nudge ? ' nudge' : '') }) : null),
      mine ? pips : h('div.waiting', { style: { '--c': TEAM_COLS[s.turn] } }, s.over ? 'The board is settled' : s.pl[this.me]?.out ? 'You are out of this board' : this.auto && s.turn === this.me ? 'Autopilot' : `${this.name(s.turn)} is thinking…`),
      btn('End turn', () => this.act('end'), { id: 'end', aria: 'End turn', cls: 'endturn' + (spent ? ' primary' : ''), disabled: !mine || this.pending, icon: 'hourglass', title: 'End turn (E)', snd: 'hover' }));
  }
  coach() {
    if (!this.mine || !this.app.prefs.hints) return this.tip('');
    const touch = this.app.input.device === 'touch', tap = touch ? 'Tap' : 'Click', c = this.cardId;
    if (c !== undefined) {
      const D = CARDS[c];
      return this.tip(!this.canPlay(this.card) ? (A.canCard(this.s, this.me) ? `${D.name} has no target right now.` : 'You have already played a card this turn.') : D.aim === 'none' ? `Confirm to play ${D.name}.` : c === C.AIR ? (this.src < 0 ? 'Choose one of your pieces to carry.' : 'Choose where it lands.') : this.armed >= 0 ? 'Confirm to play the card.' : `Choose a marked target for ${D.name}.`);
    }
    if (this.armed >= 0) return this.tip(touch ? 'Tap again or press the button to confirm.' : 'Confirm to play this move.');
    if (this.s.orders <= 0) return this.tip('No orders left. Play a card or end your turn.');
    if (this.reach) return this.tip(this.taught.move > 0 && this.app.veteran ? '' : `${tap} a blue hex to move or a red one to attack. Each move claims ground.`);
    if (!this.taught.move || (!this.app.veteran && this.s.round <= 2)) return this.tip(`${tap} one of your pieces. Crux-points, the golden shrines, are worth 6 each.`);
    this.tip('');
  }
  info() {
    const s = this.s, box = this.el.info; if (!box) return;
    const c = this.armed >= 0 ? this.armed : this.hov, p = c >= 0 ? A.at(s, c) : null, sel = this.piece, cid = this.cardId;
    const out = [];
    const o = sel && this.reach && c >= 0 ? this.reach.get(c) : null;
    if (cid !== undefined) out.push(h('div.ihead', icon(CARD_ICONS[cid]), h('b', CARDS[cid].name)), h('p', CARDS[cid].text));
    if (o?.atk && p) {
      const od = A.odds(s, sel, p, o.from);
      const verdict = od.win >= 0.99 ? 'Certain' : od.win >= 0.7 ? 'Likely' : od.win >= 0.4 ? 'Even' : od.win > 0 ? 'Risky' : 'Hopeless';
      out.push(h('div.odds', { cls: od.win >= 0.6 ? 'good' : od.win >= 0.3 ? 'mid' : 'bad' },
        h('div.vs', h('span', { style: { color: TEAM_COLS[sel.o] } }, String(od.atk)), h('em', 'vs'), h('span', { style: { color: TEAM_COLS[p.o] } }, String(od.def))),
        h('div.chance', h('b', pct(od.win)), ` ${verdict}`), h('div.bar', h('i', { style: { width: pct(od.win) } })),
        h('small', od.el ? `${A.EL_WHY[od.el > 0 ? sel.el : p.el]}: ${od.el > 0 ? '+2 to you' : '+2 to them'}. ` : '', s.board === 2 ? 'No dice on this board.' : 'Each side adds a die of 0–2.', od.diff <= -1 ? ' A heavy loss destroys your piece.' : '')));
    }
    const show = p || sel;
    if (show && (cid === undefined || p)) {
      const D = PIECES[show.k], gr = GROUND[s.t[show.c]];
      out.push(h('div.ihead', { style: { '--c': TEAM_COLS[show.o] } }, h('span.mark', TEAM_MARKS[show.o]), h('b', D.name), h('small', this.name(show.o))),
        h('div.stats', h('span', { title: 'Strength' }, icon('sword'), String(A.base(s, show))), h('span', { title: 'Move' }, icon('stride'), String(A.moveOf(s, show))),
          h('span.mor', { title: `Morale ${show.m} of 3` }, icon('heart'), [1, 2, 3].map(i => h('i', { cls: i <= show.m ? 'on' : '' }))),
          s.board === 2 ? h('span', { style: { color: EL_COLS[show.el] } }, icon(EL_ICONS[show.el]), EL[show.el]) : null),
        o?.atk ? null : h('p', D.text),
        show.k === K.SEED ? h('p.note', `Here it will grow into: ${PIECES[A.growsInto(s, o && !o.atk ? c : show.c)].name}.`) : null,
        o?.atk ? h('p.note', `${gr.name}. ${gr.text}`) : show.o === this.me && show.done && this.mine ? h('p.note', 'Already moved this turn.') : show.o !== this.me && show === sel ? h('p.note', 'Striped ground shows where it can reach.') : null);
    } else if (c >= 0 && cid === undefined) {
      const gr = GROUND[s.t[c]], own = s.own[c];
      out.push(h('div.ihead', { style: { '--c': own >= 0 ? TEAM_COLS[own] : '#888' } }, h('b', gr.name), h('small', own >= 0 ? this.name(own) : 'Unclaimed')), h('p', gr.text + (s.burn[c] ? ' Burning: costs 1 morale.' : '')), h('p.note', `Worth ${gr.pts} · costs ${gr.cost} to enter`));
    }
    if (sel && this.reach && !o?.atk && cid === undefined) { // the odds on every target in reach
      const list = [...this.reach].filter(([, q]) => q.atk).map(([t, q]) => { const f = A.at(s, t); return f && { f, w: A.odds(s, sel, f, q.from).win }; }).filter(Boolean).sort((a, b) => b.w - a.w).slice(0, 4);
      if (list.length) out.push(h('div.targets', list.map(({ f, w }) => h('div', { cls: w >= 0.6 ? 'good' : w >= 0.3 ? 'mid' : 'bad', style: { '--c': TEAM_COLS[f.o] } }, h('span.mark', TEAM_MARKS[f.o]), h('span', PIECES[f.k].name), h('b', pct(w))))));
    }
    fill(box, out); box.classList.toggle('on', out.length > 0);
  }

  tick(dt) {
    for (const r of this.rows || []) {
      const i = +r.el.dataset.p, g = r.goal ?? 0; let v = this.shown[i];
      if (v !== g) { v += (g - v) * Math.min(1, dt * 10); if (Math.abs(g - v) < 0.5) v = g; this.shown[i] = v; }
      const t = String(Math.round(v)); if (r.val.textContent !== t) r.val.textContent = t;
    }
    if (this.mine && !this.busy) {
      this.idle += dt;
      const n = FEEL.hints && this.idle > T.hintAfterS;
      if (n !== !!this.nudge) { this.nudge = n; this.controls(); }
    }
    if (this.net) { const t = this.s.over ? '' : `${this.net.left}s`; if (this.clockEl.textContent !== t) { this.clockEl.textContent = t; this.clockEl.classList.toggle('low', this.mine && this.net.left <= 10); } }
    // markers over pieces: a gauge of the odds on targets, morale on the hurt, shapes for colour-blind play
    const s = this.s, marks = this.app.prefs.marks;
    for (const pc of this.view.pieces.values()) {
      const p = A.byId(s, pc.id); if (!p) continue;
      const o = this.reach?.get(p.c), v = (pc.pin ||= pc.holder.position.clone()); v.copy(pc.holder.position); v.y += (p.k === K.PREMISE ? 2.5 : 1.9);
      if (o?.atk && this.piece) {
        const w = Math.round(A.odds(s, this.piece, p, o.from).win * 100);
        this.pins.set(p.id, v, () => h('span.odd', { cls: w >= 60 ? 'good' : w >= 30 ? 'mid' : 'bad', style: { '--w': w + '%' } }, h('i')), 'o' + w);
      } else if (!this.view.busy && (p.m !== 2 || marks || (this.canAct(p) && this.sel < 0 && this.card < 0 && this.s.round <= 2 && !this.app.veteran))) {
        const rd = this.canAct(p) && p.m === 2 && !marks;
        this.pins.set(p.id, v, () => h('span.pm', { style: { '--c': TEAM_COLS[p.o] }, cls: rd ? 'ready' : '' }, marks ? h('em', TEAM_MARKS[p.o]) : null, p.m !== 2 ? [1, 2, 3].map(i => h('i', { cls: i <= p.m ? 'on' : '' })) : null), `m${p.m}${p.o}${marks}${rd}`);
      }
    }
    this.pins.sweep();
  }
  dispose() { this.st.canvas.style.cursor = ''; super.dispose(); }
}
