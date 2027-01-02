// The edges of the screen during play.
import { $, h, fill, fmt, btn, icon, ibtn } from './ui.js';
import * as E from '../core/engine.js';
import { KINDS, K, CARDS, SUITS, ELEMENTS, TERRAIN, SENSES, STRAINS, BLOOMS, GROUNDS, PREMISES, BOARDS, SIGILS, BEATS } from '../core/data.js';
import { R } from '../core/rules.js';
import { groundText } from './session.js';
import { T } from './tuning.js';
import { keyFor, keyName } from './prefs.js';

export const SUIT_COL = ['#e0604a', '#e0b040', '#a080e8', '#58a8d8'];
const SPECIAL = { read: ['Read a sign', 'Free, once a turn'], guise: ['Disguise', 'Look like a Troop'], merge: ['Merge', 'Three troops become a Composite'], split: ['Split', 'Break into three troops'], rest: ['Rest', '+2 morale, costs an order'] };
const PHASE = ['Opening', 'Middle game', 'Endgame'];
const sgn = v => (v > 0 ? '+' + v : '−' + -v);
const range = (a, b) => (a === b ? String(a) : `${a}–${b}`);
const pct = v => Math.round(v * 100) + '%';

export function cardFace(k, attrs = {}) {
  const c = CARDS[k], el = c.kind === 'el' ? ELEMENTS[c.el] : null;
  return h('button.card.' + c.kind, { type: 'button', style: { '--c': el ? el.color : SUIT_COL[c.suit] }, 'aria-label': `${c.name}. ${c.text}`, ...attrs },
    h('span.ck', icon(el ? el.id : c.kind === 'trap' ? 'trap' : 's' + c.suit), c.kind === 'trap' ? 'Trap' : el ? 'Element' : SUITS[c.suit]), h('b', c.name), h('small', c.text));
}

export class Hud {
  constructor(app) {
    this.app = app; this.el = $('#hud'); this.shown = []; this.feedT = []; this.bannerT = 0; this.open = false;
    const A = a => () => { app.sound.play('click'); app.game?.action(a); };
    const key = a => (app.input.touch ? '' : ` (${keyName(keyFor(app.prefs, a))})`);
    this.b = {
      menu: ibtn('menu', 'Menu', A('menu'), { id: 'b-menu' }), view: ibtn('view', 'High seat' + key('view'), A('view'), { id: 'b-view' }),
      next: ibtn('next', 'Next ready piece' + key('next'), A('next'), { id: 'b-next' }), undo: ibtn('undo', 'Take back' + key('undo'), A('undo'), { id: 'b-undo' }),
      hint: ibtn('hint', 'Ask for advice' + key('hint'), A('hint'), { id: 'b-hint' }), threat: ibtn('threat', 'Show threats' + key('threat'), A('threat'), { id: 'b-threat' }),
      pact: ibtn('pact', 'Pacts and terms', A('pact'), { id: 'b-pact' }), emote: ibtn('wave', 'Gesture' + key('emote'), A('emote'), { id: 'b-emote' }),
      rotl: ibtn('rotl', 'Turn left', A('rotl'), { id: 'b-rotl' }), rotr: ibtn('rotr', 'Turn right', A('rotr'), { id: 'b-rotr' }),
      zin: ibtn('zin', 'Closer', A('zin'), { id: 'b-zin' }), zout: ibtn('zout', 'Further', A('zout'), { id: 'b-zout' }),
    };
    fill($('#tools'), h('div.grp', this.b.menu, this.b.view, this.b.next, this.b.undo, this.b.hint, this.b.threat, this.b.pact, this.b.emote), h('div.grp.cam', this.b.rotl, this.b.rotr, this.b.zin, this.b.zout));
    this.end = btn('End turn', A('end'), 'primary', { id: 'b-end' }); this.fast = btn([icon('fast'), h('span', 'Hurry')], A('fast'), '', { id: 'b-fast' });
    fill($('#acts'), this.fast, this.end);
    // a clicked button must not keep the keyboard from the board
    this.el.addEventListener('click', e => { if (e.detail) e.target.closest?.('button')?.blur(); });
    $('#hand').addEventListener('wheel', e => { const el = e.currentTarget; if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { el.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    $('#scores').addEventListener('click', () => { this.open = !this.open; this.draw(); });
    this.upright = matchMedia('(max-aspect-ratio: 1/1), (max-width: 600px)'); this.upright.addEventListener?.('change', () => this.g && this.place());
  }
  /** On an upright screen, subtitles move up while a panel fills the bottom. */
  place() { if (this.app.screen === 'play' || this.g) this.app.talk.dock(this.upright.matches && !$('#panel').hidden ? $('#upper') : undefined); }
  show(on) { this.el.hidden = !on; if (!on) { this.el.removeAttribute('data-state'); } }
  mount(g) {
    this.g = g; this.shown = g.S.scores().slice(); this.sig = ''; this.open = false; this.side = null;
    fill($('#feed')); $('#banner').className = ''; $('#banner').textContent = ''; $('#tip').textContent = ''; $('#offer').hidden = true; $('#net').textContent = '';
    $('#title').textContent = g.title; this.el.dataset.mode = g.kind; this.draw();
  }
  unmount() { this.g = null; this.show(false); for (const k of Object.keys(this.el.dataset)) delete this.el.dataset[k]; }

  banner(text, sub = '', col) {
    const b = $('#banner'); fill(b, h('b', text), sub ? h('span', sub) : null); b.style.setProperty('--c', col || '#d8b060');
    b.classList.remove('on'); void b.offsetWidth; b.classList.add('on');
    clearTimeout(this.bannerT); this.bannerT = setTimeout(() => b.classList.remove('on'), T.bannerS * 1000);
  }
  feed(text, col, cls = '') {
    const f = $('#feed'), e = h('div.msg' + (cls ? '.' + cls : ''), { style: { '--c': col || '#8a8070' } }, text);
    f.prepend(e); while (f.children.length > 3) f.lastChild.remove();
    setTimeout(() => { e.classList.add('out'); setTimeout(() => e.remove(), 400); }, T.toastS * 1000 * (cls === 'note' ? 2 : 1));
  }
  deny(text) { const f = $('#feed'); if (f.firstChild?.textContent === text) { f.firstChild.animate?.([{ transform: 'translateX(-4px)' }, { transform: 'none' }], 150); return; } this.feed(text, '#c05040', 'no'); }
  tip(text) { const t = $('#tip'); if (t.textContent !== text) t.textContent = text; }
  net(text) { const t = $('#net'); if (t.textContent !== text) t.textContent = text; }

  tick(dt) {
    const g = this.g; if (!g) return;
    const sc = (g.view || g.S.v).sc || g.S.scores();
    sc.forEach((v, i) => {
      const cur = this.shown[i] ?? v; if (cur === v) return;
      const d = v - cur, st = Math.max(Math.abs(d) * Math.min(1, dt * T.countUpPerS), 30 * dt);
      this.shown[i] = Math.abs(d) <= st ? v : cur + Math.sign(d) * st;
      const e = this.rows?.[i]; if (e) e.textContent = fmt(this.shown[i]);
    });
    if (g.S.net) { const c = $('#clock'); if (c) c.textContent = `${Math.ceil(g.S.net.clock / 1000)}s`; }
  }

  draw() {
    const g = this.g; if (!g) return;
    const S = g.S, v = g.view || S.v, sc = v.sc || S.scores(), mine = g.canPlay;
    const d = this.el.dataset;
    Object.assign(d, { state: g.state, round: v.round, rounds: v.rounds, ord: v.cur === S.me ? v.ord : 0, cur: v.cur, me: S.me, score: sc[S.me], turn: mine ? 'me' : 'them', sel: S.sel || 0, aim: S.aim ? 1 : 0, pieces: v.pcs.length, view: this.app.stage.rig.mode, hand: v.pl[S.me].hand.length });
    $('#goal').textContent = g.goal();
    fill($('#round'), g.oneTurn ? `${BOARDS[v.board].short}` : `${BOARDS[v.board].short} · Round ${Math.min(v.round, v.rounds)} of ${v.rounds} · ${PHASE[E.phase(v)]}`, S.net ? [' · ', h('span#clock', `${Math.ceil(S.net.clock / 1000)}s`)] : null);

    // standings
    const ol = $('#scores'); ol.hidden = !!g.oneTurn;
    if (!g.oneTurn) {
      const order = v.pl.map((_, i) => i).sort((a, b) => sc[b] - sc[a] || a - b), many = order.length > 4;
      let list = order; if (many && !this.open) { list = order.slice(0, 3); for (const i of [S.me, v.cur, g.watch]) if (i !== undefined && i >= 0 && !list.includes(i)) list.push(i); list.sort((a, b) => order.indexOf(a) - order.indexOf(b)); }
      this.rows = {};
      fill(ol, list.map(i => {
        const p = v.pl[i], col = g.color(i), ally = i !== S.me && E.allied(v, i, S.me), nt = v.nt?.[i] || 0;
        const num = this.rows[i] = h('span.num', fmt(this.shown[i] ?? sc[i]));
        return h('li' + (i === v.cur && !v.over ? '.cur' : '') + (i === S.me ? '.me' : '') + (p.out ? '.out' : ''), { style: { '--c': col }, title: `${PREMISES[p.pr].name}: ${PREMISES[p.pr].text}` },
          many ? h('span.rk', order.indexOf(i) + 1) : null, h('span.sg', SIGILS[i]), h('span.nm', p.name), ally ? h('span.tag', 'ally') : null,
          nt && i !== S.me ? h('span.tag', { title: 'Cards with the Adjudicator' }, icon('trap'), nt) : null, S.net?.away?.[i] && i !== S.me ? h('span.tag', 'away') : null, num);
      }), many ? h('li.more', this.open ? 'Show fewer' : `All ${order.length} players`) : null);
    }

    // tools
    const seat = this.app.stage.rig.mode === 'seat';
    if (this.seat !== seat) { this.seat = seat; fill(this.b.view, icon(seat ? 'walk' : 'view')); this.b.view.setAttribute('aria-label', seat ? 'Walk the board' : 'High seat'); }
    this.b.undo.hidden = !!S.net; this.b.undo.disabled = !S.canUndo() || g.busy;
    this.b.hint.hidden = !!S.net; this.b.hint.disabled = !mine;
    this.b.next.disabled = !mine || !S.ready().length;
    this.b.threat.hidden = !!g.oneTurn; this.b.threat.setAttribute('aria-pressed', S.threats);
    this.b.pact.hidden = !!g.oneTurn || !!S.gate; this.b.emote.hidden = !g.social;
    $('#controls').hidden = seat;
    this.el.classList.toggle('seat', seat);

    // orders
    const n = v.cur === S.me ? v.ord : 0, max = Math.max(n, v.pl[S.me].orders);
    fill($('#pips'), h('span.lbl', v.over ? 'Concluded' : v.cur === S.me ? 'Orders' : `${v.pl[v.cur].name} is moving`), v.cur === S.me && !v.over ? h('span.dots', { 'aria-label': `${n} orders left` }, [...Array(max)].map((_, i) => h('i' + (i < n ? '.on' : '')))) : null);
    this.end.hidden = v.cur !== S.me || v.over; this.end.disabled = !mine; this.end.textContent = g.endLabel || 'End turn';
    this.end.classList.toggle('glow', mine && (g.wantEnd || (n === 0 && !g.oneTurn)));
    this.fast.hidden = v.cur === S.me || v.over || !!S.net || !!g.oneTurn; this.fast.setAttribute('aria-pressed', !!g.hurry);

    this.drawHand(g, v, mine); this.drawPanel(g, v, mine); this.drawOffer(g, v); if (g.state === 'play' || this.app.screen === 'play') this.place();
  }

  drawHand(g, v, mine) {
    const S = g.S, p = v.pl[S.me], traps = S.springable();
    const room = p.res.map(k => (mine && v.depLeft > 0 && E.deployCells(v, S.me, k).length ? 1 : 0));
    const sig = [room.join(''), p.hand.join(), p.res.join(), traps.map(t => t.c).join(), S.mode ? S.mode.t + S.mode.i + S.mode.c : '', mine, v.cardsLeft, v.depLeft, S.hint ? S.hint.t + S.hint.i : ''].join('|');
    if (sig === this.sig) return; this.sig = sig;
    const on = (t, i) => S.mode?.t === t && S.mode.i === i, hinted = (t, i) => S.hint?.t === t && S.hint.i === i;
    fill($('#hand'),
      traps.map(t => btn([icon('trap'), h('b', 'Call in'), h('small', CARDS[t.k].name)], () => g.action('spring:' + t.c), 'chip.hot', { 'aria-pressed': String(S.mode?.t === 'spring' && S.mode.c === t.c) })),
      p.res.map((k, i) => btn([icon(KINDS[k].id), h('b', KINDS[k].name), h('small', mine && v.depLeft > 0 && !room[i] ? 'No room' : 'Deploy')], () => g.action('res' + i), 'chip' + (room[i] ? '' : '.dim') + (hinted('deploy', i) ? '.hinted' : ''), { 'aria-pressed': String(on('deploy', i)), 'aria-label': `Deploy ${KINDS[k].name}` })),
      p.hand.map((k, i) => { const c = cardFace(k, { onclick: () => g.action('card' + i), 'aria-pressed': String(on('card', i)), data: { i } }); if (!mine || v.cardsLeft <= 0) c.classList.add('dim'); if (hinted('card', i)) c.classList.add('hinted'); return c; }));
  }

  drawOffer(g, v) {
    const S = g.S, o = $('#offer'), f = v.offers.find(f => f.to === S.me);
    o.hidden = !f || v.over; if (o.hidden) { o.dataset.k = ''; return; }
    if (o.dataset.k === String(f.from)) return; o.dataset.k = f.from;
    fill(o, h('span', `${v.pl[f.from].name} offers a pact for ${R.pactRounds} rounds.`), btn('Accept', () => g.act({ t: 'accept', p: f.from }), 'primary', { id: 'b-accept' }), btn('Refuse', () => g.act({ t: 'refuse', p: f.from }), '', { id: 'b-refuse' }));
  }

  drawPanel(g, v, mine) {
    const S = g.S, P = $('#panel'), A = a => () => g.action(a);
    const close = ibtn('close', 'Close', A('cancel'), { id: 'p-close' });
    let body = null, kind = '';
    if (this.side) { kind = 'side'; body = this.sideBody(g, v, close); }
    else if (S.aim && mine) {
      kind = 'aim'; const a = S.aim, ka = KINDS[a.A.k], kd = KINDS[a.D.k];
      const col = side => h('ul', a.parts.filter(p => p[0] === side).map((p, i) => h('li' + (i && p[2] < 0 ? '.neg' : ''), h('span', p[1]), h('b', i ? sgn(p[2]) : p[2]))));
      const verdict = a.kill >= 0.99 ? 'Destroys' : a.kill > 0 ? `${pct(a.kill)} to destroy` : a.m >= 0 ? 'Advantage' : 'Disadvantage';
      body = [h('header', h('h3', `${ka.name} → ${kd.name}`), close),
        h('div.vs', h('div', h('div.big', { style: { color: g.color(a.A.o) } }, a.a), col(0)), h('div', h('div.big', { style: { color: g.color(a.D.o) } }, a.d), col(1))),
        h('div.odds', h('b' + (a.kill > 0.5 ? '.good' : a.m < 0 ? '.bad' : ''), verdict), h('span', `Deals ${range(a.lo, a.hi)} of ${a.D.m}`), h('span', `Takes ${range(a.blo, a.bhi)} of ${a.A.m}`), a.die > 0 ? h('span.bad', `${pct(a.die)} risk of loss`) : null, v.dice ? h('small', 'Dice shift the margin by up to 2') : null),
        h('div.btns', btn('Strike', A('confirm'), 'primary', { id: 'p-strike' }), a.spare ? btn('Spare', A('spare'), 'alt', { id: 'p-spare', title: 'Accept its surrender: it joins you' }) : null, a.ways.length > 1 ? btn([icon('turn'), 'Approach'], A('approach'), '', { id: 'p-way', title: 'Strike from another side' }) : null)];
    } else if (S.mode && mine) {
      kind = 'mode'; const m = S.mode;
      if (m.t === 'deploy') { const k = KINDS[m.k]; body = [h('header', h('h3', icon(k.id), `Deploy ${k.name}`), close), this.stats(k), h('p', k.text), h('p.do', 'Choose a lit cell.')]; }
      else {
        const c = CARDS[m.k], now = m.t === 'spring' || m.cells.has(-1);
        body = [h('header', h('h3', c.name), close), h('p', c.text),
          m.t === 'spring' ? h('p.do', `It will strike the ${KINDS[(t => t && E.trapVictim(v, t))(v.traps.find(t => t.c === m.c && t.o === S.me))?.k]?.name || 'enemy'}.`) : h('p.do', now ? 'Costs no order.' : c.kind === 'trap' ? 'Choose a lit cell. The card waits face down with the Adjudicator until an enemy steps on it, or you call it in from next round.' : 'Choose a lit cell.'),
          now ? h('div.btns', btn(m.t === 'spring' ? 'Call it in' : 'Play', A('confirm'), 'primary', { id: 'p-play' })) : null];
      }
    } else if (S.piece) {
      kind = 'piece'; const p = S.piece, k = KINDS[p.k], own = p.o === S.me, o = S.options(), el = ELEMENTS[k.el];
      const tags = [];
      if (E.shaken(p)) tags.push('Shaken'); if (p.st) tags.push('Stunned'); else if (p.a && own && v.cur === S.me) tags.push('Has acted');
      if (p.sap) tags.push('Sapped'); if (p.up) tags.push('Feinting'); if (p.dis) tags.push('Disguised'); if (E.lurking(v, p)) tags.push('Hidden'); if (p.life !== undefined) tags.push(`${p.life} rounds left`);
      const harm = Object.entries(k.harm).map(([t, x]) => `${TERRAIN[t].name} ${sgn(x)}`).join(' · ');
      const beats = v.board === 2 ? BEATS.filter(b => b[0] === k.el).map(b => ELEMENTS[b[1]].name).join(', ') : '';
      body = [h('header', h('h3', { style: { '--c': g.color(p.o) } }, h('span.sg', SIGILS[p.o]), k.name), close),
        h('div.who', `${own ? 'Yours' : v.pl[p.o].name + (E.allied(v, p.o, S.me) ? ' · ally' : '')} · ${groundText(v, p.c)}${v.crux[p.c] ? ' · crux-point' : ''}`),
        h('div.mor', { style: { '--c': g.color(p.o), '--v': p.m / k.mor }, role: 'img', 'aria-label': `Morale ${p.m} of ${k.mor}` }, h('i'), h('span', `Morale ${p.m}/${k.mor}`)),
        this.stats(k, E.moveOf(v, p), k.curve[E.phase(v)]),
        tags.length ? h('div.tags', tags.map(t => h('span', t))) : null,
        p.k === K.seed && own ? this.seed(v, p) : h('p', k.text),
        harm || beats ? h('p.fine', [harm && `Harmonics: ${harm}`, beats && `${el.name}: overcomes ${beats}`].filter(Boolean).join('. ')) : null,
        S.confirm >= 0 ? h('div.btns', btn('Move here', A('confirm'), 'primary', { id: 'p-move' })) : null,
        o.specials.length && mine ? h('div.btns', o.specials.map(t => btn(t === 'guise' && p.dis ? 'Drop disguise' : SPECIAL[t][0], A('sp:' + t), 'alt', { id: 'p-' + t, title: SPECIAL[t][1] }))) : null];
    } else if (g.look >= 0) {
      kind = 'look'; const c = g.look, t = TERRAIN[v.ter[c]], tr = v.traps.find(t => t.c === c);
      body = [h('header', h('h3', v.crux[c] ? (v.crux[c] > 1 ? 'Great crux-point' : 'Crux-point') : groundText(v, c)), close),
        h('p', v.crux[c] ? `Pays ${BOARDS[v.board].crux * v.crux[c]} points at the start of each of its holder's turns.` : t.text + (v.hgt[c] > 0 ? ' Climbing costs 1 extra. The higher side in a clash gains +1.' : '')),
        h('p.fine', v.own[c] >= 0 ? `Held by ${v.own[c] === S.me ? 'you' : v.pl[v.own[c]].name}.` : 'Unclaimed.'), tr ? h('p.do', `${tr.o === S.me ? 'Your' : 'Enemy'} trap: ${CARDS[tr.k].name}. ${CARDS[tr.k].text}`) : null];
    }
    P.hidden = !body; P.dataset.kind = kind; if (body) fill(P, body); else P.textContent = '';
  }
  stats(k, mv = k.mv, cv = 0) { const s = (l, x) => h('div', h('b', x), h('span', l)); return h('div.stats', s('Move', mv), s('Attack', k.atk ? k.atk + cv : '—'), s('Defence', k.def + cv), s('Worth', k.val)); }
  seed(v, p) {
    const left = E.strainsLeft(p), here = E.groundOf(v, p.o, p.c), wait = Math.max(1, R.seedRounds - (E.creed(v, p.o).grow ? 1 : 0) - p.age);
    const forms = gr => [...new Set(left.map(i => KINDS[K[BLOOMS[i][gr]]].name))].join(' or ');
    return h('div.seed', h('div.signs', SENSES.map((S, j) => { const x = E.signOf(p, j); return h('span' + (x < 0 ? '.unk' : ''), h('small', S.name), x < 0 ? '?' : S.v[x]); })),
      h('p.fine', `${left.length === 1 ? STRAINS[left[0]].name + ' strain' : left.map(i => STRAINS[i].name).join(' or ')} · blooms in ${wait} round${wait > 1 ? 's' : ''}`),
      h('ul.grow', Object.keys(GROUNDS).map(gr => h('li' + (gr === here ? '.here' : ''), h('span', GROUNDS[gr]), h('b', forms(gr))))));
  }
  sideBody(g, v, close) {
    const S = g.S;
    if (this.side === 'emote') return [h('header', h('h3', 'Gesture'), close), h('div.btns', g.emotes.map((e, i) => btn(e[0], () => { this.side = null; g.emote(i); this.draw(); })))];
    const t = E.tally(v), me = t[S.me];
    return [h('header', h('h3', 'Pacts and terms'), close),
      h('p.fine', `${PREMISES[v.pl[S.me].pr].name}: ${PREMISES[v.pl[S.me].pr].text}`),
      h('div.stats', [['Banked', me.bank], ['Ground', me.land], ['Pieces', me.mat], ['Income', E.income(v, S.me)]].map(([l, x]) => h('div', h('b', fmt(x)), h('span', l)))),
      S.canPact() ? h('ul.pacts', v.pl.map((p, i) => {
        if (i === S.me || p.out) return null;
        const pact = v.pacts.find(q => (q.a === i && q.b === S.me) || (q.b === i && q.a === S.me));
        return h('li', { style: { '--c': g.color(i) } }, h('span.sg', SIGILS[i]), h('span.nm', p.name, h('small', PREMISES[p.pr].name)),
          pact ? (pact.sworn ? h('small', 'Sworn') : btn('Break', () => g.act({ t: 'break', p: i }), '', { disabled: !g.canPlay, title: `Costs ${R.betrayCost} points` })) : btn('Offer pact', () => g.act({ t: 'offer', p: i }), '', { disabled: !g.canPlay }));
      })) : null,
      S.canPact() ? h('p.fine', `Allies cannot strike each other for ${R.pactRounds} rounds. Breaking a pact costs ${R.betrayCost} points.`) : null,
      h('div.btns', btn(v.quo.length && !v.quo.includes(S.me) ? 'Agree to end here' : 'Propose ending here', () => g.act({ t: 'quo' }), '', { id: 'p-quo', disabled: !g.canPlay || !S.canHalt() })),
      h('p.fine', v.quo.includes(S.me) ? 'You have agreed to end the game as it stands.' : `From round ${Math.ceil(v.rounds * R.statusQuoFrom)}, if every player agrees, the game ends as it stands.`)];
  }
}
