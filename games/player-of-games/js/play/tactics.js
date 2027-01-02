// Playing a tactical set piece.
import * as X from '../../core/tactics.js';
import { SCENARIOS } from '../../core/scenarios.js';
import { geo } from '../../core/azad.js';
import { T, FEEL } from '../../core/tuning.js';
import { Undo, closeSize, closeAxis } from '../../core/feel.js';
import { ArenaView, HL, SIDE_COLS, arenaLook } from '../gfx/arena.js';
import { Session } from './session.js';
import { h, fill, refill, btn, icon, banner, dialog } from '../ui.js';

const { TT, UNITS, ABIL } = X;
const AB_ICON = { shoot: 'target', zap: 'surge', shove: 'fist', dash: 'stride', boost: 'fire', roll: 'sway', focus: 'focus', shield: 'shield', gust: 'air', forage: 'heart', wide: 'target', topple: 'earth' };
const GROUND = [['Open ground', ''], ['Obstacle', 'Blocks movement and line of sight.'], ['Cover', 'Hits here do 1 less. Cover stops glancing shots and hides you from patrols.'], ['Rough ground', 'Costs 2 to cross.'], ['Burning ground', 'Costs 1 health to cross.'], ['Exit', 'End a move here to leave.'], ['Burning ground', 'Costs 1 health at the end of the turn.']];
const FOE = { chase: 'Closes in and strikes the marked ground.', shoot: 'Fires from range. Cover helps.', strike: 'Dives on the marked ground.', patrol: 'Watches the ground around it. Cover hides you.', race: 'Racing you through the gates.', run: 'Running the course.' };
const MUSIC = { hike: 'calm', race: 'voyage', nightwalk: 'mystery' };

export class TacticsGame extends Session {
  constructor(app, o) {
    super(app, o); this.kind = 'tactics'; this.def = SCENARIOS[o.id];
    this.s = this.restored('tac', o.id) || X.create(this.def, { seed: o.seed, easy: o.easy }); this.g = geo(this.s.R);
    this.sel = -1; this.ab = null; this.hov = -1; this.armed = -1; this.undo = new Undo(o.undo ?? 5); this.phase = 'intro';
    if (this.resumed && Number.isInteger(o.resume.undo)) this.undo.left = Math.max(0, Math.min(this.undo.left, o.resume.undo));
  }
  async init() {
    this.view = new ArenaView(this.st, this.s, { sound: (n, g, v, r) => this.sfx(n, g, r || 1, v), float: (v, t, k) => this.float(v, t, k), onItem: e => { const l = this.o.lines?.[e.label]; if (l) this.say(l[0], l[1], 6); } });
    await this.view.init();
    if (this.dead) { this.view.dispose(); return this; }
    this.mount(); this.home(this.view.radius, { yaw: 0.25, limit: 1.0, k: 0.95 });
    this.app.sound.score(MUSIC[this.def.id] || 'tense'); this.app.sound.ambience(arenaLook(this.def.set).amb);
    this.title(this.o.kicker || 'Encounter', this.def.title, X.objective(this.s));
    this.roster = h('div.roster'); this.finds = h('div.finds'); this.el.tl.append(this.roster, this.finds);
    this.s.ev = [];
    this.autoSelect(); this.refresh(); this.settle(); this.watch();
    banner(this.def.title, this.def.goal.text, { s: 2.2, kind: 'big', kicker: this.resumed ? 'Resumed' : undefined });
    this.begin();
    return this;
  }
  async begin() { if (!this.app.quick && !await this.wait(0.8)) return; this.startTurn(this.resumed); }
  store() { this.keep('tac', { undo: this.undo.left }); }
  get busy() { return this.view.busy || this.phase !== 'play'; }
  get unit() { return X.U(this.s, this.sel); }
  heroes() { return this.s.u.filter(u => u.side === 0 && u.hp > 0 && !u.out); }
  canAct(u) { return X.canMove(u) || UNITS[u.kind].ab.some(a => ABIL[a].ap > 0 && X.canUse(this.s, u, a)); }
  autoSelect() { const u = this.unit; if (u && u.hp > 0 && !u.out && this.canAct(u)) return; const n = this.heroes().find(q => this.canAct(q)) || this.heroes()[0]; this.sel = n ? n.id : -1; this.ab = null; }

  async startTurn(quiet) {
    const s = this.s; this.undo.clear(); this.ab = null; this.armed = -1;
    const l = this.o.lines?.['t' + s.turn]; if (l && !quiet) this.say(l[0], l[1], 5);
    if (this.auto) {
      this.phase = 'ai'; this.refresh();
      if (!await this.wait(T.aiThinkS)) return;
      X.auto(s); await this.flush();
      if (this.dead) return;
      return s.over ? this.end() : this.startTurn();
    }
    this.phase = 'play'; this.idle = 0;
    if (s.turn > 1) { this.sfx('turn', 0.7); banner(`Turn ${s.turn}`, '', { s: 0.9 }); }
    this.sel = -1; this.autoSelect(); this.refresh(); this.watch(true); this.store();
  }
  flush() { const evs = this.s.ev; this.s.ev = []; this.view.highlight(new Map()); const p = this.view.play(evs, this.s); this.refresh(); return p; }
  snap() { const { def, ...rest } = this.s; return { def, ...JSON.parse(JSON.stringify(rest)) }; }
  async doIt(fn) {
    if (this.busy || this.over) return;
    const before = this.snap();
    if (!fn()) { this.sfx('deny'); return; }
    this.undo.push(before); this.ab = null; this.armed = -1; this.idle = 0; this.taught.tac = 1;
    await this.flush(); if (this.dead) return;
    if (this.s.over) return this.end();
    this.autoSelect(); this.refresh(); this.watch(); this.store();
    if (!this.heroes().some(u => this.canAct(u))) { const n = this.s.turn, snapN = this.undo.stack.length; if (await this.wait(T.autoEndS) && this.s.turn === n && this.undo.stack.length === snapN && this.phase === 'play') this.endTurn(); }
  }
  get taught() { return this.app.taught; }

  // ------------------------------------------------------------------ close view on narrow screens
  reframe() {
    super.reframe();
    const st = this.st, full = this.homeCam.size;
    const size = FEEL.follow && this.app.prefs.motion >= 0.3 && st.w < st.h ? closeSize(full, this.view.hex, st.h) : full;
    this.close = size < full;
    this.pins.box = this.close ? [T.tacEdgePx, this.free[0] + 30, st.w - T.tacEdgePx, st.h - this.free[1] - 30] : null;
    if (!this.close) return;
    this.homeCam.size = size; st.zoom = [Math.min(3.5, size * 0.5), full * 1.15];
    Object.assign(this.homeCam, this.focus(this.homeCam.yaw));
  }
  /** The ground to look at: the acting character, leaning toward what they are after or what threatens them. */
  focus(yaw) {
    const s = this.s, u = this.unit && this.unit.hp > 0 && !this.unit.out ? this.unit : this.heroes()[0];
    if (!u) return {};
    const c = Math.cos(yaw), sn = Math.sin(yaw), st = this.st, size = this.homeCam.size;
    const loc = k => { const p = this.view.pos(k); return [p.x * c - p.z * sn, p.x * sn + p.z * c]; };
    const near = l => l.reduce((b, k) => (b < 0 || this.g.d(u.c, k) < this.g.d(u.c, b) ? k : b), -1);
    const items = s.items.filter(i => !i.got).map(i => i.c), foes = s.u.filter(o => o.side !== 0 && o.hp > 0 && !UNITS[o.kind].hidden).map(o => o.c);
    let to = -1;
    if (this.ab && ABIL[this.ab].aim !== 'self') to = near(X.targets(s, u, this.ab));
    else if (items.length && (s.goal.type === 'collect' || (s.goal.n && s.got < s.goal.n))) to = this.def.ordered ? items[0] : near(items);
    else if (s.goal.type === 'reach') to = s.t.indexOf(TT.GOAL);
    else to = near(foes);
    const at = loc(u.c); let aim = to >= 0 ? loc(to) : [0, 0];
    if (this.reach?.size && !this.ab) { // never lean so far that the moves on offer fall out of view
      let x = 0, z = 0; for (const k of this.reach.keys()) { const q = loc(k); x += q[0]; z += q[1]; }
      x /= this.reach.size; z /= this.reach.size; aim = [(aim[0] + x * 2 - at[0]) / 2, (aim[1] + z * 2 - at[1]) / 2];
    }
    const free = Math.max(T.boardMinFrac, 1 - (this.free[0] + this.free[1]) / st.h), R = this.view.radius;
    const x = closeAxis(at[0], aim[0], size * st.w / st.h, R), z = closeAxis(at[1], aim[1], size * free / Math.sin(this.homeCam.pitch), R);
    return { x: x * c + z * sn, z: -x * sn + z * c };
  }
  /** Follow the acting character. `again` takes the view back after a drag, unless the player zoomed out to see the whole field. */
  watch(again) {
    if (!this.close || this.auto || this.dead) return;
    if (this.userCam) { if (!again || this.st.goal.size > this.homeCam.size * 1.1) return; this.userCam = false; }
    this.st.look(this.focus(this.st.goal.yaw));
  }
  resized() { super.resized(); this.watch(); }
  async endTurn() {
    if (this.busy || this.over) return;
    this.phase = 'ai'; this.ab = null; this.armed = -1; this.undo.clear(); this.sfx('end');
    X.endTurn(this.s); this.store(); await this.flush();
    if (this.dead) return;
    if (this.s.over) this.end(); else this.startTurn();
  }
  takeBack() { if (this.busy) return; const s = this.undo.pop(); if (!s) return this.sfx('deny'); this.s = s; this.ab = null; this.armed = -1; this.view.sync(s); this.autoSelect(); this.sfx('undo'); this.refresh(); this.watch(); this.store(); }
  async end() {
    if (this.phase === 'over') return; this.phase = 'over'; this.refresh();
    const s = this.s, won = !!s.won;
    this.app.sound.sting(won ? 'clear' : 'defeat');
    banner(won ? 'Success' : 'Setback', s.why, { s: 2, kind: 'big ' + (won ? 'good' : 'bad') });
    await this.wait(T.endHoldS);
    const mine = s.u.filter(u => u.side === 0);
    if (!this.dead) this.finish({ won, passed: won, why: s.why, turns: s.turn, hurt: mine.reduce((a, u) => a + u.max - u.hp, 0), got: s.got });
  }

  // ------------------------------------------------------------------ input
  /** The ability a plain click on this cell would use. */
  quick(c) {
    const u = this.unit; if (!u) return null;
    if (this.ab) return X.targets(this.s, u, this.ab).includes(c) ? this.ab : null;
    const o = X.unitAt(this.s, c); if (!o || o.side === 0) return null;
    return UNITS[u.kind].ab.find(a => ABIL[a].aim === 'foe' && X.canUse(this.s, u, a) && X.targets(this.s, u, a).includes(c)) || null;
  }
  useAb(a) {
    const u = this.unit; if (!u || this.busy) return;
    const touch = this.app.input.device === 'touch';
    if (!X.canUse(this.s, u, a)) { this.sfx('deny'); if (touch) this.say(ABIL[a].name, `${ABIL[a].text} Not available now.`, 4, null); return; }
    if (ABIL[a].aim === 'self') {
      // without a pointer to hover, the first tap explains and the second commits
      if (touch && this.app.prefs.confirm !== 'never' && this.ab !== a) { this.ab = a; this.armed = u.c; this.hov = -1; this.sfx('select'); this.refresh(); return; }
      return this.doIt(() => X.use(this.s, u.id, a));
    }
    this.ab = this.ab === a ? null : a; this.armed = -1; this.sfx('select'); this.refresh(); this.watch();
  }
  hover(x, y) { if (!this.over) this.point(x < 0 ? -1 : this.view.pick(x, y)); }
  point(c, kb) { if (c === this.hov && !kb) return; this.hov = c; this.view.hover(c); this.st.canvas.style.cursor = c >= 0 && !this.busy && (this.quick(c) || (this.reach?.get(c) && !this.reach.get(c).blocked)) ? 'pointer' : ''; this.paint(); this.info(); }
  tap(x, y, touch) { const c = this.view.pick(x, y); if (this.phase === 'play') this.queue(() => this.press(c, touch)); }
  press(c, touch) {
    if (this.busy || c < 0) return;
    const u = this.unit, o = X.unitAt(this.s, c), ab = this.quick(c);
    const mv = !this.ab && this.reach?.get(c) && !this.reach.get(c).blocked;
    if (ab || mv) {
      const mode = this.app.prefs.confirm, risky = ab || this.s.marks.some(m => m.c === c);
      if (this.armed !== c && (mode === 'always' || (touch && mode !== 'never' && risky))) { this.armed = c; this.hov = c; this.sfx('select', 0.5); this.refresh(); return; }
      return this.doIt(() => (ab ? X.use(this.s, u.id, ab, c) : X.move(this.s, u.id, c)));
    }
    this.armed = -1;
    if (this.ab) { this.ab = null; this.refresh(); return; }
    if (o && o.side === 0) { this.sel = o.id; this.sfx('select'); this.refresh(); this.watch(); return; }
    if (o) this.sfx('deny', 0.5);
    this.hov = c; this.refresh();
  }
  act(a, soft) {
    if (this.common(a)) return true;
    const u = this.unit;
    if (a === 'cancel') { if (this.ab || this.armed >= 0) { this.ab = null; this.armed = -1; this.refresh(); return true; } return !!soft; }
    if (a === 'end') { this.endTurn(); return true; }
    if (a === 'undo') { this.takeBack(); return true; }
    if (a === 'hint') { this.say('Counsel', this.def.brief, 6); return true; }
    if (a === 'next') { const l = this.heroes(); if (l.length < 2) return false; this.sel = l[(l.indexOf(u) + 1) % l.length].id; this.ab = null; this.cursor = this.unit.c; this.refresh(); this.watch(true); this.point(this.cursor, true); return true; }
    if (a === 'card' && u) { const l = UNITS[u.kind].ab, n = l[l.indexOf(this.ab) + 1]; if (n) this.useAb(n); else { this.ab = null; this.refresh(); } return true; }
    if (a[0] === 'n' && a.length === 2) { const ab = u && UNITS[u.kind].ab[+a[1] - 1]; if (ab) this.useAb(ab); return true; }
    if (['up', 'down', 'left', 'right'].includes(a)) return this.moveCursor(a, () => Array.from({ length: this.g.n }, (_, c) => ({ c, ...this.view.screen(c) })), u ? u.c : 0);
    if (a === 'confirm') { const c = this.armed >= 0 ? this.armed : this.cursor; if (c >= 0) this.press(c, false); else if (u) { this.cursor = u.c; this.point(u.c, true); } return true; }
    return false;
  }

  // ------------------------------------------------------------------ HUD
  paint() {
    const s = this.s, m = new Map(); if (this.view.busy || s.over) return this.view.highlight(m);
    const open = !s.goal.n || s.got >= s.goal.n;
    for (let c = 0; c < this.g.n; c++) if (s.t[c] === TT.GOAL && open) m.set(c, HL.GOAL);
    const u = this.unit;
    if (this.phase === 'play' && u) {
      if (this.reach) for (const [c, o] of this.reach) if (!o.blocked) m.set(c, HL.MOVE);
      for (const k of s.marks) m.set(k.c, HL.DANGER);
      const t = this.armed >= 0 ? this.armed : this.hov;
      if (this.reach?.get(t) && !this.reach.get(t).blocked) for (const c of X.path(this.reach, t)) m.set(c, HL.PATH);
      for (const a of this.ab ? [this.ab] : UNITS[u.kind].ab.filter(a => ABIL[a].aim === 'foe' && X.canUse(s, u, a))) for (const c of X.targets(s, u, a)) m.set(c, ABIL[a].aim === 'foe' && !ABIL[a].scare ? HL.ATTACK : HL.TARGET);
      m.set(u.c, HL.SELECT);
    } else for (const k of s.marks) m.set(k.c, HL.DANGER);
    this.view.highlight(m);
  }
  refresh() {
    if (this.dead || !this.roster) return;
    const s = this.s, u = this.unit, play = this.phase === 'play' && !this.view.busy;
    this.reach = play && u && !this.ab && X.canMove(u) ? X.reach(s, u) : null;
    this.view.sel = play ? this.sel : -1;
    for (const v of this.view.units.values()) { const q = X.U(s, v.id); v.spent = q && q.side === 0 && play && !this.canAct(q); }
    document.getElementById('h-sub').textContent = X.objective(s);
    fill(this.roster, s.u.filter(q => q.side === 0).map(q => h('button.urow', { cls: (q.id === this.sel ? 'sel ' : '') + (q.hp <= 0 || q.out ? 'out' : ''), onclick: () => { if (q.hp > 0 && !q.out && !this.busy) { this.sel = q.id; this.ab = null; this.armed = -1; this.refresh(); this.watch(true); } } },
      h('span', q.name || UNITS[q.kind].name), h('b', q.out ? 'Safe' : `${q.hp}/${q.max}`), h('div.bar', h('i', { style: { width: (q.hp / q.max * 100) + '%' } })),
      h('span.ap', [0, 1].map(i => h('i', { cls: i < q.ap && !q.out ? 'on' : '' }))))));
    const open = s.goal.type === 'reach' && (!s.goal.n || s.got >= s.goal.n);
    fill(this.finds, this.def.ordered ? null : s.items.filter(i => !i.got).map(i => h('span.tag', icon('star'), i.label)), open ? h('span.tag.exit', icon('muster'), 'Exit: the green ground') : null);
    refill(this.el.bc, u && !s.over ? h('div#abils', UNITS[u.kind].ab.map((a, i) => {
      const A = ABIL[a], ok = play && X.canUse(s, u, a), cd = u.cd[a] || 0;
      return h('button.abil', { cls: (this.ab === a ? 'sel ' : '') + (ok ? '' : 'off'), onclick: () => this.useAb(a), snd: 'hover', title: A.text, 'aria-disabled': String(!ok), data: { ab: a } },
        h('kbd', String(i + 1)), icon(AB_ICON[a]), h('b', A.name), h('small', cd ? `Ready in ${cd}` : A.ap === 0 ? 'Free' : A.ap === 2 ? 'Whole turn' : '1 action'));
    })) : null);
    const done = play && !this.heroes().some(q => X.canMove(q));
    refill(this.el.br,
      this.armed >= 0 && play ? btn(this.quick(this.armed) ? ABIL[this.quick(this.armed)].name : 'Move here', () => this.press(this.armed, false), { id: 'confirm', cls: 'primary go', icon: 'check' }) : null,
      h('div.ctlrow', btn(String(this.undo.left), () => this.takeBack(), { id: 'undo', icon: 'undo', disabled: !play || !this.undo.can, title: 'Undo (Z)', aria: 'Undo', snd: 'hover' }), btn(null, () => this.act('hint'), { id: 'hint', icon: 'hint', cls: 'ib', aria: 'Hint', title: 'Hint (H)' })),
      h('div.waiting', play ? `Turn ${s.turn}` : s.over ? '' : '…'),
      btn('End turn', () => this.endTurn(), { id: 'end', aria: 'End turn', cls: 'endturn' + (done ? ' primary' : ''), disabled: !play, icon: 'hourglass', title: 'End turn (E)', snd: 'hover' }));
    const tap = this.app.input.device === 'touch' ? 'Tap' : 'Click', strike = u && UNITS[u.kind].ab.find(a => ABIL[a].aim === 'foe');
    this.tip(!play || !this.app.prefs.hints ? '' : ABIL[this.ab]?.aim === 'self' ? 'Confirm to act.' : this.ab ? `Choose a target for ${ABIL[this.ab].name}. ${ABIL[this.ab].text}` : this.armed >= 0 ? 'Confirm to act.' :
      u && s.marks.some(m => m.c === u.c) && X.canMove(u) ? 'You are standing in danger. Move off the striped ground.' :
      s.turn === 1 && !this.taught.tac ? `${tap} a blue hex to move. Each turn allows one move and one action.` : s.turn <= 2 && strike ? `${tap} a marked target to use ${ABIL[strike].name}.` : '');
    this.paint(); this.info();
    this.stat({ turn: s.turn, phase: s.over ? 'over' : play ? 'play' : 'busy', hp: this.heroes().reduce((a, q) => a + q.hp, 0), foes: s.u.filter(q => q.side === 1 && q.hp > 0).length, scenario: this.def.id });
  }
  info() {
    const s = this.s, c = this.armed >= 0 ? this.armed : this.hov, box = this.el.info, out = [];
    if (this.ab) out.push(h('div.ihead', icon(AB_ICON[this.ab]), h('b', ABIL[this.ab].name)), h('p', ABIL[this.ab].text));
    if (c >= 0 && !s.over && ABIL[this.ab]?.aim !== 'self') {
      const o = X.unitAt(s, c), mk = s.marks.find(m => m.c === c), it = s.items.find(i => i.c === c && !i.got), ab = this.phase === 'play' ? this.quick(c) : null;
      if (o) {
        const K = UNITS[o.kind];
        out.push(h('div.ihead', { style: { '--c': SIDE_COLS[o.side] } }, h('span.mark', ['◆', '▲', '●'][o.side]), h('b', o.name || K.name), h('small', K.relentless ? 'Unstoppable' : `${o.hp}/${o.max}`)));
        if (K.ai) out.push(h('p', FOE[K.ai] || '')); else out.push(h('p', `Moves ${K.mv}. ${o.ap} action${o.ap === 1 ? '' : 's'} left.${o.shield ? ' Shielded.' : ''}`));
        if (o.stun) out.push(h('p.note', 'Stunned.'));
        if (ab) out.push(h('p.note', `${ABIL[ab].name}: ${ABIL[ab].text}`));
      } else if (it) out.push(h('div.ihead', icon('star'), h('b', it.label)), h('p', 'Pass through this hex.'));
      else if (s.t[c] !== TT.OPEN) out.push(h('div.ihead', h('b', GROUND[s.t[c]][0])), h('p', GROUND[s.t[c]][1]));
      if (mk) out.push(h('p.danger', `Danger: ${mk.dmg} damage here when the turn ends.`));
    }
    fill(box, out); box.classList.toggle('on', out.length > 0);
  }
  help() {
    dialog(this.def.title, [h('p', this.def.brief), h('ul', h('li', 'Each character has two actions a turn. Moving costs one and can be done once. Abilities cost the rest.'), h('li', 'Striped orange ground will be struck when you end your turn. Step out of it.'), h('li', 'Some enemies also land a glancing blow as they close in. Cover softens hits and stops glancing shots.'), h('li', 'You can undo actions within the turn.')),
      h('h3', 'Abilities'), h('div.entries', [...new Set(this.s.u.filter(u => u.side === 0).flatMap(u => UNITS[u.kind].ab))].map(a => h('div.entry', icon(AB_ICON[a]), h('div', h('b', ABIL[a].name), h('p', ABIL[a].text)))))]);
  }
  tick(dt) {
    const s = this.s;
    for (const v of this.view.units.values()) {
      const K = UNITS[v.kind]; if (K.relentless || K.ai === 'race' || K.ai === 'run') { if (this.app.prefs.marks || v.side === 1) this.pins.set(v.id, v.pin, () => h('span.pm', { style: { '--c': SIDE_COLS[v.side] } }, h('em', ['◆', '▲', '●'][v.side])), 'x'); continue; }
      const q = X.U(s, v.id), st = q?.stun ? 1 : 0;
      this.pins.set(v.id, v.pin, () => h('span.hp', { style: { '--c': SIDE_COLS[v.side] }, cls: v.side ? 'foe' : '' }, h('i', { style: { width: (v.hp / v.max * 100) + '%' } }), st ? h('em', '✦') : null), `${v.hp}${st}`);
    }
    if (s.items.length && !this.def.ordered) s.items.forEach((it, i) => { if (!it.got) this.pins.set('i' + i, (this.ip ||= {})[i] ||= this.view.pos(it.c, 1.8), () => h('span.mark2', icon('star')), 'i'); });
    if (s.goal.type === 'reach' && (!s.goal.n || s.got >= s.goal.n)) { const c = s.t.indexOf(TT.GOAL); if (c >= 0) this.pins.set('exit', this.xp ||= this.view.pos(c, 1.2), () => h('span.mark2.exit', icon('muster')), 'e'); }
    if (this.close) {
      const next = s.items.findIndex(i => !i.got);
      if (this.def.ordered && next >= 0) this.pins.set('i' + next, (this.ip ||= {})[next] ||= this.view.pos(s.items[next].c, 2.2), () => h('span.mark2', icon('star')), 'i');
      for (const id of this.pins.map.keys()) this.pins.edge(id);
    }
    this.pins.sweep();
    if (this.phase === 'play' && !this.view.busy && FEEL.hints && (this.idle += dt) > T.hintAfterS * 1.5) { this.idle = 0; if (this.app.prefs.hints) this.say('Counsel', this.def.brief, 6); }
  }
  dispose() { this.st.canvas.style.cursor = ''; super.dispose(); }
}
