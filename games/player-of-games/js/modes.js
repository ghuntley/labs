// The modes outside the story: the Grand Cycle, free play and the live table.
import * as A from '../core/azad.js';
import * as M from '../core/meta.js';
import { GAMES, GAME_IDS } from '../core/games/index.js';
import { SCENARIOS } from '../core/scenarios.js';
import { ENCOUNTERS } from '../core/campaign.js';
import { SALUTES } from '../core/net.js';
import * as P from '../core/profile.js';
import { thawGame } from '../core/resume.js';
import { AzadGame } from './play/azad.js';
import { TacticsGame } from './play/tactics.js';
import { LesserGame } from './play/lesser.js';
import { h, fill, btn, icon, sheet, toast, dropSheet } from './ui.js';
import { head, liveSheet, tile, seg, tabs, loadoutPicker, prepRoom, draft, ladder, standings, result, fxLabel, DOC_ICONS } from './panels.js';

const STOP = Symbol('stop');
const ask = async p => { const v = await p; if (v === null || v === undefined) throw STOP; return v; };
const flow = fn => async (app, ...a) => { try { await fn(app, ...a); } catch (e) { if (e !== STOP) { console.error(e); app.fail('Something went wrong on the board.'); } } };
const signed = n => (n >= 0 ? '+' : '−') + Math.abs(n);
const RIVALS = [['Lo Veshkar', 'rival1'], ['Ur Tamiro', 'admiral'], ['At-Kessin', 'rival2'], ['Lo Dreyul', 'colonel'], ['Golnesh Pra', 'minister']];
const LOOKS = ['gurgehPlay', 'rival1', 'admiral', 'rival2', 'colonel', 'minister'];

// ------------------------------------------------------------------ Grand Cycle
export function loadCycle(app) {
  const c = app.store.get('cycle');
  try { if (c && M.STAGES[c.stage] && Array.isArray(c.field) && c.field.length === 31 && c.p && Array.isArray(c.p.perks) && M.LEVELS[c.level] && ['prep', 'draft'].includes(c.phase)) return c; } catch { /* discard */ }
  return null;
}
const cycleAt = c => `${c.rng}:${c.stage}:${c.board}:${c.log?.length ?? 0}`;
export function keptCycle(app, c) { const f = app.store.get('game.cycle'); return c && f?.at === cycleAt(c) && thawGame(f, 'azad') ? f : null; }
const openFor = c => ({ doc: i => M.docOpen(c, i), tier: M.tierOf(c, 'arms') });

export const cycle = flow(async app => {
  app.screen('menu');
  let cy = loadCycle(app);
  const keep = () => { app.store.set('cycle', cy && ['prep', 'draft'].includes(cy.phase) ? cy : null); app.save(); };
  if (!cy) {
    const o = { level: 1, doc: 0, army: 'standard', deck: 'mixed', ...(app.store.get('kit') || {}) };
    if (!M.docOpen(app.career, o.doc)) o.doc = 0;
    const v = await ask(liveSheet(redraw => [head('Thirty-two entrants · one crown', 'The Grand Cycle', 'Fight up the ladder from the halls of Groasnachek to the walls of Castle Klaff. Prepare between rounds, draft studies, and carry your renown into the next cycle.'),
      ladder(M.STAGES, -1, { sub: s => `${s.where} · ${s.boards.map(b => A.BOARDS[b].name.replace('Board of ', '')).join(', ')}` }),
      seg('Difficulty', M.LEVELS.map((l, i) => [i, `${l.name} ×${l.mult}`]), o.level, v => { o.level = v; redraw(); }, 'lvl'),
      loadoutPicker(o, openFor(app.career), redraw)],
    [{ label: 'Enter the cycle', v: 'go', icon: 'crown' }, { label: 'Career', v: 'career', icon: 'laurel' }, { label: 'Back', v: 'back', cls: 'ghost' }], { kind: 'cycle', cls: 'wide', label: 'The Grand Cycle' }));
    app.store.set('kit', o);
    if (v === 'career') return app.leave('career');
    if (v === 'back') return app.leave();
    cy = M.newCycle(app.career, { ...o, seed: app.seed() }); keep();
  }
  const backdrop = async () => { const want = cy.stage < 3 ? 'palace' : 'klaff'; if (app.view?.id !== want) { app.screen('menu'); await app.scene(want); app.sound.score('empire'); app.sound.ambience('wind'); } app.screen('menu'); };

  for (;;) {
    const kept = keptCycle(app, cy);
    if (!kept) await backdrop();
    const st = M.stageOf(cy), foes = M.foesOf(cy);
    if (cy.phase === 'draft') {
      const v = cy.draft.length ? await ask(draft(cy.draft, { kicker: `${st.name} won` })) : 'skip';
      M.cycleDraft(cy, v === 'skip' ? null : v); keep(); continue;
    }
    if (cy.event) {
      const e = M.EVENTS.find(e => e.id === cy.event);
      if (!e) cy.event = null;
      else {
        const i = await ask(liveSheet((_, done) => [head(st.where, e.title, e.text), h('div.stack', e.opts.map((o, i) => h('button.choice', { disabled: o.need && cy.p.insight < o.need, onclick: () => done(i), data: { choice: i } }, h('kbd', String(i + 1)), h('span', o.t), h('small', fxLabel(o.fx) || 'Nothing changes'))))], [], { kind: 'event', label: e.title }));
        M.chooseEvent(cy, i); keep();
      }
    }
    if (cy.board === 0 && !kept) {
      const alive = cy.field.filter(f => f.alive).sort((a, b) => b.rating - a.rating);
      const v = await ask(prepRoom({ kicker: `${st.where} · stage ${cy.stage + 1} of ${M.STAGES.length}`, title: st.name, text: st.text, p: cy.p, days: () => cy.days, spend: id => M.cyclePrep(cy, id), group: st.foes > 1, foes,
        next: st.boards.map(b => A.BOARDS[b].name.replace('Board of ', '')).join(' · '), tier: cy.tier, open: openFor(app.career), changed: keep, top: () => ladder(M.STAGES, cy.stage),
        sideName: `Field (${alive.length + 1})`, side: () => [cy.news.length ? h('ul.news', cy.news.map(n => h('li', n))) : null, h('ol.fieldlist', alive.map(f => h('li', { cls: cy.foes.includes(f.id) ? 'me' : '' }, h('b', f.name), h('small', `${f.title} · ${A.DOCTRINES[f.doc].name}`), h('span', String(f.rating)))))],
        actions: [{ label: 'To the board', v: 'go', icon: 'next' }, { label: 'Save and leave', v: 'leave', cls: 'ghost' }, { label: 'Withdraw', v: 'quit', cls: 'ghost' }] }));
      if (v === 'leave') { keep(); return app.leave(); }
      if (v === 'quit') {
        const y = await ask(sheet(head('Withdraw', 'Abandon this cycle?', 'Your rating and the renown you have earned are kept.'), [{ label: 'Keep playing', v: 'no' }, { label: 'Abandon', v: 'yes', cls: 'danger' }], { kind: 'confirm' }));
        if (y === 'yes') { app.career.cycles++; cy = null; keep(); return app.leave(); }
        continue;
      }
    }
    const at = cycleAt(cy), m = M.cycleMatch(cy);
    if (app.quick) { m.opts.rounds = 2; m.opts.players[0].glory = 200; }
    const multi = st.boards.length > 1;
    const r = await ask(app.run(new AzadGame(app, { opts: m.opts, resume: kept, keep: g => app.store.set('game.cycle', { ...g, at }), reveal: m.reveal, names: m.names, looks: ['gurgehPlay', ...foes.map(f => f.look)], title: st.name, kicker: multi ? `Board ${cy.board + 1} of ${st.boards.length}` : st.where, venue: st.venue,
      carry: multi && cy.board ? cy.totals.slice() : null, goal: { text: st.pass > 1 ? `Finish in the top ${st.pass}` : multi ? 'Lead on total points' : 'Win the board', pass: r => r.place <= st.pass, won: 'Board won', lost: 'Board lost' } })));
    app.store.set('game.cycle', null);
    const out = M.cycleResult(cy, app.career, r);
    const gains = [`${signed(out.delta)} rating`, out.renown ? `+${out.renown} renown` : '', out.wager > 0 ? 'Wager won: +4 insight' : '', ...(out.laurels || []).map(l => `Laurel: ${l.name} (+${l.r})`), ...app.record('azad', r, { level: cy.level, rated: true })];
    const totals = cy.totals.slice(); keep();
    for (const l of out.laurels || []) toast(l.text, { title: l.name, icon: 'laurel', kind: 'gold' });
    if (!out.done) {
      await ask(result({ good: r.won, kicker: m.title, title: r.won ? 'Board won' : 'Board lost', text: `Next: the ${A.BOARDS[st.boards[cy.board]].name}. The winner of each board earns 10 bonus points.`, body: standings(r, 0, totals), gains, actions: [{ label: 'Next board', v: 'go', icon: 'next' }] }));
      continue;
    }
    const title = out.champion ? 'Crowned' : out.passed ? 'You advance' : out.repechage ? 'The second series' : 'Eliminated';
    const text = out.champion ? `The crown of Azad is yours. This cycle earned ${cy.earned} renown.` : out.passed ? `You finished ${ord(out.place)}. ${M.STAGES[cy.stage + 1].name} awaits.` : out.repechage ? 'Your patron has found you a place in the second series. Play the stage again.' : `You finished ${ord(out.place)} in the ${st.name}. This cycle earned ${cy.earned} renown.`;
    if (out.champion) app.sound.sting('victory');
    const end = out.champion || (!out.passed && !out.repechage);
    const v = await ask(result({ good: out.passed, kicker: st.name, title, text, body: standings(r, 0, multi ? totals : null), gains,
      actions: end ? [{ label: 'New cycle', v: 'again', icon: 'crown' }, { label: 'Career', v: 'career', icon: 'laurel' }, { label: 'Title', v: 'title', cls: 'ghost' }] : [{ label: 'Continue', v: 'go', icon: 'next' }] }));
    if (end) return app.leave(v === 'again' ? 'cycle' : v === 'career' ? 'career' : null);
  }
});
const ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th');

// ------------------------------------------------------------------ career
export const career = flow(async app => {
  app.screen('menu');
  let tab = 'unlocks';
  const c = app.career, d = app.data;
  const v = await ask(liveSheet(redraw => {
    const R = M.rankOf(c.rating), lo = M.RANKS[R.i][0];
    return [head('Career', R.name), h('div.rankbar', h('b', String(c.rating)), h('div', h('div.bar', h('i', { style: { width: (R.next ? Math.max(2, (c.rating - lo) / (R.next - lo) * 100) : 100) + '%' } })), h('small', R.next ? `${R.next - c.rating} to ${M.RANKS[R.i + 1][1]}` : 'The highest rank')), h('span.chip.gold', icon('laurel'), `${c.renown} renown`)),
      h('div.figures', [['Cycles', c.cycles], ['Crowns', c.crowns], ['Furthest', c.deepest ? M.STAGES[c.deepest - 1]?.name || '—' : '—'], ['Boards won', `${d.wins}/${d.games}`], ['Live wins', d.live], ['Best score', d.best]].map(([k, v]) => h('div', h('b', String(v)), h('small', k)))),
      tabs([['unlocks', 'Unlocks'], ['laurels', `Laurels ${c.laurels.length}/${M.LAURELS.length}`], ['ranks', 'Ranks']], tab, t => { tab = t; redraw(); }),
      tab === 'unlocks' ? [h('p.note', 'Earn renown in the Grand Cycle, from laurels and from winning boards.'), h('div.tiles', M.UNLOCKS.map(u => { const own = c.unlocks.includes(u.id); return tile({ id: 'u-' + u.id, data: { unlock: u.id }, icon: own ? 'check' : 'lock', name: u.name, text: u.text, on: own, off: !own && c.renown < u.cost, tag: own ? 'Owned' : `${u.cost} renown`, snd: own ? 'hover' : 'learn', fn: () => { if (M.buy(c, u.id)) { app.save(); redraw(); } } }); }))]
        : tab === 'laurels' ? h('div.tiles', M.LAURELS.map(l => { const own = c.laurels.includes(l.id); return h('div.tile', { cls: own ? 'on' : 'dim' }, icon('laurel'), h('div.tt', h('b', l.name), h('small', l.text)), h('span.tagc', `+${l.r}`)); }))
          : h('ol.fieldlist', M.RANKS.map(([v, n], i) => h('li', { cls: i === R.i ? 'me' : '' }, h('b', n), h('small', ''), h('span', String(v)))))];
  }, [{ label: 'Grand Cycle', v: 'cycle', icon: 'crown' }, { label: 'Back', v: 'back', cls: 'ghost' }], { kind: 'career', cls: 'wide', label: 'Career' }));
  app.leave(v === 'cycle' ? 'cycle' : null);
});

// ------------------------------------------------------------------ free play
/** The unfinished free-play game, if any. */
export function keptFree(app) {
  const f = app.store.get('game.free');
  if (!f || typeof f.pick !== 'string' || !f.o || !thawGame(f, f.kind, f.pick.slice(2))) return null;
  return f;
}
export const keptName = f => (f.pick === 'go' ? A.BOARDS[f.s.board].name : f.pick[0] === 'g' ? GAMES[f.pick.slice(2)].name : SCENARIOS[f.pick.slice(2)].title);

export const free = flow(async (app, tab = 'azad') => {
  app.screen('menu');
  const o = { board: 0, foes: 1, level: 1, rounds: 8, venue: 'hall', doc: 0, army: 'standard', deck: 'mixed', ...(app.store.get('free') || {}) };
  if (!M.docOpen(app.career, o.doc)) o.doc = 0;
  for (;;) {
    let kept = keptFree(app);
    let v = await ask(liveSheet((redraw, done) => {
      const set = k => x => { o[k] = x; redraw(); };
      return [head('Free play', tab === 'azad' ? 'A board of Azad' : tab === 'games' ? 'Other games' : 'Encounters'),
        kept ? h('div.tiles', tile({ id: 'resume-free', icon: 'next', name: `Resume: ${keptName(kept)}`, text: 'Pick up the game you left unfinished.', on: true, fn: () => done('resume') })) : null,
        tabs([['azad', 'Azad'], ['games', 'Other games'], ['tac', 'Encounters']], tab, t => { tab = t; redraw(); const g = document.getElementById('go'); if (g) g.hidden = t !== 'azad'; }),
        tab === 'azad' ? [h('div.tiles.sm', A.BOARDS.map((b, i) => tile({ id: 'b' + i, name: b.name, text: b.text, icon: ['hex', 'earth', 'fire', 'target'][i], on: o.board === i, fn: () => set('board')(i) }))),
          h('div.fields', seg('Rivals', [1, 2, 3, 4, 5].map(n => [n, String(n)]), o.foes, set('foes')), seg('Difficulty', M.LEVELS.map((l, i) => [i, l.name]), o.level, set('level')), seg('Rounds', [5, 8, 12].map(n => [n, String(n)]), o.rounds, set('rounds')),
            seg('Venue', [['hall', 'Hall'], ['park', 'Park'], ['klaff', 'Klaff'], ['ship', 'Ship'], ['void', 'Void']], o.venue, set('venue'))),
          loadoutPicker(o, openFor(app.career), redraw)]
          : tab === 'games' ? [seg('Difficulty', M.LEVELS.map((l, i) => [i, l.name]), o.level, set('level')), h('div.tiles', GAME_IDS.map(id => { const G = GAMES[id], won = P.wonLesser(app.data, id); return tile({ id: 'g-' + id, data: { game: id }, icon: won ? 'check' : G.view === 'table' ? 'cards' : 'hex', name: G.name, text: G.blurb, tag: won ? 'Won' : G.origin, on: won, fn: () => done('g:' + id) }); }))]
            : h('div.tiles', Object.values(SCENARIOS).map(S => tile({ id: 't-' + S.id, data: { tac: S.id }, icon: 'target', name: S.title, text: S.goal.text, fn: () => done('t:' + S.id) })))];
    }, [{ label: 'Play', v: 'go', icon: 'next' }, { label: 'Back', v: 'back', cls: 'ghost' }], { kind: 'free', cls: 'wide', label: 'Free play', hideGo: tab !== 'azad' }));
    app.store.set('free', o);
    if (v === 'back') return app.leave();
    let cfg = { ...o };
    if (v === 'resume') { v = kept.pick; cfg = { ...o, ...kept.o }; } else { kept = null; app.store.set('game.free', null); }
    for (;;) {
      let again;
      const seed = kept?.seed ?? app.seed(), kp = { resume: kept, keep: g => app.store.set('game.free', { ...g, pick: v, o: cfg, seed }) };
      kept = null;
      const done = r => { app.store.set('game.free', null); return r; };
      if (v === 'go') {
        const o = cfg, p = M.newProfile({ doc: o.doc, army: o.army, deck: o.deck });
        const foes = RIVALS.slice(0, o.foes).map(([name, look], i) => ({ name, look, doc: (seed + i * 2) % 5, style: (seed + i * 3) % 7, skill: [0.35, 0.65, 0.95][o.level] }));
        const m = M.buildMatch(p, { board: o.board, rounds: app.quick ? 2 : o.rounds, foes, first: seed % 2 });
        const r = done(await ask(app.run(new AzadGame(app, { ...kp, opts: m.opts, names: ['You', ...foes.map(f => f.name)], looks: ['gurgehPlay', ...foes.map(f => f.look)], venue: o.venue, kicker: 'Free play' }))));
        const gains = app.record('azad', r, { level: o.level, opp: [950, 1150, 1400][o.level] });
        again = await ask(result({ good: r.won, kicker: A.BOARDS[o.board].name, title: r.won ? 'Victory' : 'Defeat', body: standings(r), gains, actions: AGAIN }));
      } else if (v[0] === 'g') {
        const id = v.slice(2), G = GAMES[id];
        if (!app.taught[id]) { app.taught[id] = 1; const b = await ask(sheet([head(G.origin, G.name, G.blurb), h('ol.rules', G.rules.map(r => h('li', r)))], [{ label: 'Play', v: 'go', icon: 'next' }, { label: 'Back', v: 'back', cls: 'ghost' }], { kind: 'brief', label: G.name })); if (b === 'back') { delete app.taught[id]; break; } }
        const r = done(await ask(app.run(new LesserGame(app, { ...kp, id, seed, skill: [0.3, 0.6, 0.95][cfg.level], opts: app.quick ? app.short(id) : {} }))));
        again = await ask(result({ good: r.won, kicker: G.name, title: r.full ? 'Full Web' : r.won ? 'Victory' : r.draw ? 'A draw' : 'Defeat', text: r.text, gains: app.record('game', r, { id }), actions: AGAIN }));
      } else {
        const id = v.slice(2), S = SCENARIOS[id];
        const r = done(await ask(app.run(new TacticsGame(app, { ...kp, id, lines: ENCOUNTERS[id]?.lines, easy: cfg.level === 0 }))));
        again = await ask(result({ good: r.won, kicker: S.title, title: r.won ? 'Success' : 'Setback', text: r.why, gains: [`${r.turns} turns`], actions: AGAIN }));
      }
      if (again !== 'again') break;
    }
    app.screen('menu'); app.attract();
  }
});
const AGAIN = [{ label: 'Play again', v: 'again', icon: 'undo' }, { label: 'Back', v: 'back', cls: 'ghost' }];

// ------------------------------------------------------------------ live table
const NET = { off: 'Offline · local game', connecting: 'Connecting…', retrying: 'Reconnecting…', waiting: 'Open table · waiting for a rival', live: 'Live' };

export class LiveTable {
  constructor(app) { this.app = app; this.link = app.link; this.game = null; this.gen = 0; this.dead = false; this.evn = 0; this.doc = app.prefs.doc || 0; this.pill = h('span#net.pill'); }
  async start() {
    if (!this.app.quick) this.app.sound.voice.open('table');
    await this.local();
    if (!this.dead) this.link.attach(this, this.doc);
  }
  status(s) {
    this.pill.textContent = s === 'live' ? `Live · ${this.link.people || 2} players` : NET[s] || NET.off; this.pill.dataset.s = s; document.body.dataset.net = s;
  }
  dress(g) {
    this.status(this.link.status);
    const quit = btn('Resign', () => {
      if (!quit.dataset.sure) { quit.dataset.sure = '1'; quit.textContent = 'Resign this board?'; return; }
      calm(); menu.hidden = true; g.concede();
    }, { id: 'resign', cls: 'sm danger' });
    const calm = () => { delete quit.dataset.sure; quit.textContent = 'Resign'; };
    const menu = h('div#salutes', { hidden: true }, SALUTES.map((t, i) => btn(t, () => { this.link.salute(i); g.say('You', t, 3, 'table'); menu.hidden = true; }, { cls: 'sm' })), quit);
    fill(g.el.bl, this.pill, g.net && g.me >= 0 ? [menu, btn('Salute', () => { calm(); quit.hidden = g.s.over || !!g.s.pl[g.me]?.out; menu.hidden = !menu.hidden; }, { id: 'salute', icon: 'chat', cls: 'sm' })] : null);
  }
  async local() {
    const gen = ++this.gen, seed = this.app.seed(); dropSheet(); this.seated = false;
    const g = new AzadGame(this.app, { opts: { seed, board: seed % 3, rounds: this.app.quick ? 2 : 8, players: [{ doc: this.doc }, { doc: (this.doc + 1 + seed % 4) % 5, ai: 1, style: seed % 7, skill: 0.6 }] },
      names: ['You', RIVALS[seed % 5][0]], looks: [LOOKS[0], RIVALS[seed % 5][1]], venue: 'hall', kicker: 'Open table', undo: 0 });
    this.game = g;
    const done = this.app.run(g, () => this.dress(g));
    done.then(async r => {
      if (!r || gen !== this.gen || this.dead) return;
      const gains = this.app.record('azad', r, { level: 1, opp: 1100 });
      const v = await result({ good: r.won, kicker: 'Open table', title: r.won ? 'Victory' : 'Defeat', body: standings(r), gains, actions: [{ label: 'Next game', v: 'go', icon: 'next' }, { label: 'Leave', v: 'quit', cls: 'ghost' }] });
      if (gen !== this.gen || this.dead || v === null) return;
      if (v === 'go') this.local(); else this.app.leave();
    });
    await g.ready;
  }
  names(w, names) { return w.seats.map((s, i) => (s ? (i === this.me ? 'You' : names.get(s) || 'Guest') : RIVALS[i % 5][0] + ' (AI)')); }
  adopt(w, seat, names, fresh) {
    if (this.dead) return;
    const me = w.seats.indexOf(seat), s = A.unpack(w.b);
    this.status('live');
    if (fresh || !this.seated || me !== this.me || this.g !== w.g) {
      const gen = ++this.gen; dropSheet();
      this.seated = true; this.me = me; this.g = w.g; this.evn = w.ev.length ? w.ev[w.ev.length - 1].n : 0; this.latest = null; this.scored = !!s.over;
      const g = this.game = new AzadGame(this.app, { state: s, me, net: this.link, names: this.names(w, names), looks: LOOKS, venue: ['hall', 'park', 'klaff'][s.board] || 'hall', kicker: me < 0 ? 'Watching · you join the next game' : 'Live table', tally: w.tally });
      this.app.run(g, () => { this.dress(g); if (this.latest) { g.adopt(this.latest, [], true); this.latest = null; } }).then(r => { if (r && gen === this.gen && !this.dead) this.over(r); });
      return;
    }
    const g = this.game, evs = w.ev.filter(e => e.n > this.evn);
    if (evs.length) this.evn = evs[evs.length - 1].n;
    g.o.tally = w.tally;
    const nm = this.names(w, names);
    nm.forEach((n, i) => { if (g.names[i] !== n) { g.names[i] = n; const el = g.rows?.[i]?.el.querySelector('.pn span'); if (el) el.textContent = n; } });
    if (!g.rows) { this.latest = s; return; }
    if (s.seq !== g.s.seq || evs.length || s.over !== g.s.over) g.adopt(s, evs, false);
    if (this.restEl) this.restEl.textContent = `Next game in ${w.rest}s`;
  }
  async over(r) {
    const gen = this.gen; let gains = [];
    if (!this.scored && this.me >= 0) { this.scored = true; gains = this.app.record('azad', { ...r, me: this.me }, { level: 1, opp: 1200, live: true }); this.app.sound.sting(r.won ? 'victory' : 'defeat'); }
    this.restEl = h('p.note.center', `Next game in ${this.link.rest || 0}s`);
    const v = await result({ good: r.won, kicker: 'Live table', title: r.won ? 'Victory' : this.me < 0 ? `${r.names[r.win]} wins` : 'Defeat', body: [standings(r, this.me), this.restEl], gains, actions: [{ label: 'Stay at the table', v: 'stay' }, { label: 'Leave', v: 'quit', cls: 'ghost' }] });
    this.restEl = null;
    if (v === 'quit' && gen === this.gen && !this.dead) this.app.leave();
  }
  release() { if (this.dead || !this.seated) return; toast('The live table closed. Carrying on locally.', { icon: 'live' }); this.local(); }
  salute(seat, i) { const w = this.link.world, k = w ? w.seats.indexOf(seat) : -1; if (this.game?.el && SALUTES[i]) { this.game.say(k >= 0 ? this.game.name(k) : this.link.names.get(seat) || 'Guest', SALUTES[i], 4, 'table') || this.app.sound.play('voice'); } }
  suspend() { this.link.leave(); if (this.seated) { this.seated = false; this.resumeLocal = true; } }
  resume() { if (this.dead) return; if (this.resumeLocal) { this.resumeLocal = false; this.local(); } this.link.attach(this, this.doc); }
  dispose() { this.dead = true; this.gen++; this.app.sound.voice.id = null; this.link.leave(); delete document.body.dataset.net; }
}

export const liveSetup = flow(async app => {
  app.screen('menu');
  const v = await ask(liveSheet(redraw => [head('Up to four players', 'Live Azad', 'Take a seat at the open table. A local game starts at once, and when another player arrives the shared table takes over. Forty-five seconds a turn.'),
    h('h3', 'Doctrine'), h('div.tiles.sm', A.DOCTRINES.map((d, i) => tile({ id: 'doc' + i, name: d.name, text: d.text, icon: DOC_ICONS[i], on: (app.prefs.doc || 0) === i, fn: () => { app.setPref('doc', i); redraw(); } })))],
  [{ label: 'Take a seat', v: 'go', icon: 'live' }, { label: 'Back', v: 'back', cls: 'ghost' }], { kind: 'live', cls: 'mid', label: 'Live Azad' }));
  if (v === 'go') app.startLive(); else app.leave();
});
