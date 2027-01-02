import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import * as E from '../../games/azad/core/engine.js';
import * as AI from '../../games/azad/core/ai.js';
import { LESSER, lesser, autoplay } from '../../games/azad/core/lesser.js';
import { CHAPTERS, PEOPLE, build, direct, verdict, goalText } from '../../games/azad/js/campaign.js';
import { PUZZLES } from '../../games/azad/js/puzzles.js';
import { LESSONS, allows, practice, stuck } from '../../games/azad/js/tutorial.js';
import { SCRIPT } from '../../games/azad/js/script.js';
import { lines, ann, ANN, hint, HINT } from '../../games/azad/js/lines.js';
import { Session, describe } from '../../games/azad/js/session.js';
import { solve } from './solve.mjs';

const specs = CHAPTERS.flatMap(c => c.steps.filter(s => s.id));

test('the compiled script matches its source', () => {
  const src = JSON.parse(execFileSync(process.execPath, [new URL('story/compile.mjs', import.meta.url).pathname, '--json']));
  const have = Object.entries(SCRIPT).flatMap(([c, sc]) => Object.keys(sc).flatMap(k => lines(`${c}.${k}`)));
  assert.deepEqual(have.map(l => [l.id, l.who, l.text]), src.map(l => [l.id, l.who, l.shown]));
  for (const l of have) { assert.ok(PEOPLE[l.who], l.who); assert.ok(l.text.length > 1 && !/[[\]{}]/.test(l.text), l.id); }
});

test('every reference resolves and every line is used', () => {
  const used = new Set(), use = ref => { const L = lines(ref); assert.ok(L.length, ref); const m = /#(\d+)(?:-(\d+))?$/.exec(ref); if (m) assert.equal(L.length, (m[2] ?? m[1]) - m[1] + 1, ref); L.forEach(l => used.add(l.id)); };
  for (const c of CHAPTERS) {
    use(`${c.id}.lost`); assert.ok(c.steps.length < 64);
    for (const st of c.steps) {
      if (st.say) use(st.say);
      if (st.lesser) { assert.ok(PEOPLE[st.vs]); st.lesser.forEach(g => assert.ok(lesser(g))); }
      if (st.fire) use('emperor.fire');
      for (const h of st.on || []) if (h.say) use(h.say);
    }
  }
  for (const L of LESSONS) { use(L.say); if (L.after) use(L.after); }
  for (const r of ['learn.intro', 'learn.play', 'learn.won', 'learn.lost', 'learn.praise', 'common.begin', 'common.hints', 'common.lesser', 'common.pacts']) use(r);
  assert.equal(lines('common.begin').length, ANN.lesser + 1); assert.equal(lines('common.hints').length, Object.keys(HINT).length); assert.equal(lines('common.lesser').length, 6);
  assert.ok(lines(ann(ANN.move))[0].text.includes('move')); assert.ok(lines(hint('suggest')).length);
  for (const [c, sc] of Object.entries(SCRIPT)) for (const k in sc) for (const l of lines(`${c}.${k}`)) assert.ok(used.has(l.id), `${l.id} is never spoken`);
});

test('every campaign board builds, survives a save and plays to a verdict', () => {
  assert.equal(new Set(specs.map(s => s.id)).size, specs.length);
  for (const spec of specs) {
    let s = build(spec, { net: 2, bio: 1 }); assert.equal(s.cur, 0); assert.ok(goalText(spec.goal));
    assert.equal(new Set(s.pcs.map(p => p.c)).size, s.pcs.length, spec.id);
    let n = 0;
    while (!s.over && n++ < 300) { const ev = AI.playTurn(s, s.cur === 0 ? { lv: 1 } : { beam: 1, width: 3 }); direct(s, ev); if (n === 5) s = JSON.parse(JSON.stringify(s)); }
    assert.ok(s.over, spec.id); const v = verdict(s); assert.equal(typeof v.won, 'boolean'); assert.ok(v.place >= 1);
  }
  const soft = build(specs[3], { diff: 0 }), hard = build(specs[3], { diff: 2 });
  assert.ok(soft.pl[1].ai.lv < hard.pl[1].ai.lv && soft.pl[0].edge > hard.pl[0].edge);
});

test('every set piece has a solution a player can click', () => {
  for (const P of PUZZLES) {
    const S = new Session({ s: P.make(), free: true }); assert.ok(!P.done(S.s));
    const sol = solve(S.s, P.done); assert.ok(sol, P.id);
    for (const a of sol) {
      assert.ok(describe(S.v, a));
      let r;
      if (a.t === 'hit') { S.tap(E.piece(S.v, a.id).c, a.id); r = S.tap(-1, a.d); assert.ok(r.aim, P.id); assert.equal(r.aim.from, a.c); r = S.strike(!!a.s); }
      else if (a.t === 'move') { S.tap(-1, a.id); r = S.tap(a.c); }
      else if (a.t === 'card') { assert.equal(S.pickCard(a.i), ''); r = a.c < 0 ? S.commit() : S.tap(a.c); }
      else if (a.t === 'spring') { r = S.tap(a.c); assert.ok(r.spring); r = S.commit(); }
      else r = S.act(a);
      assert.ok(r.act, `${P.id}: ${r.err}`);
    }
    assert.ok(P.done(S.s), P.id);
    while (S.takeBack()); assert.deepEqual(S.s.pcs, P.make().pcs);
  }
});

test('the lessons can be completed in order', () => {
  let S;
  for (const L of LESSONS) {
    if (!L.keep) S = new Session({ s: L.make(), free: true });
    S.gate = a => (allows(L, S.s, a) ? '' : 'no'); S.reply = (s, ev) => L.reply?.(s, ev); S.after = ev => { L.then?.(S.s, ev); return []; };
    L.enter?.(S.s); S.refresh(); S.select(0); assert.ok(!stuck(L, S.s), `${L.id} starts stuck`);
    const ui = { walked: 9, turned: 9, viewed: true, sel: 0 }, mine = S.s.pcs.filter(p => p.o === 0), g = E.geo(S.s);
    let ev = [];
    const go = a => { const r = S.act(a); assert.ok(r.act, `${L.id}: ${r.err}`); ev = ev.concat(r.ev); while (S.houseTurn) { S.step(); ev = ev.concat(S.queue.pop().ev); } };
    const toward = c => { for (let i = 0; i < 4 && !L.done(S.s, ev, ui); i++) { let best = null; for (const p of S.s.pcs.filter(p => E.canAct(S.s, p))) { const rc = E.reach(S.s, p); for (let k = 0; k < g.n; k++) if (k !== p.c && rc.ok(k) && (!best || g.d(k, c) < best.d)) best = { d: g.d(k, c), a: { t: 'move', id: p.id, c: k } }; } assert.ok(best, L.id + ' stuck'); go(best.a); } };
    if (L.id === 'select') ui.sel = mine[0].id;
    else if (L.id === 'move') toward(g.at(0, 1));
    else if (L.id === 'end') go({ t: 'end' });
    else if (L.id === 'spare') { const D = S.s.pcs.find(p => p.o === 1); go({ t: 'hit', id: mine[0].id, d: D.id, s: 1 }); }
    else if (L.id === 'trap') { go({ t: 'card', i: 0, c: S.s.marks[0] }); E.act(S.s, 0, { t: 'end' }); S.step(); ev = S.queue.pop().ev; }
    else if (L.allow[0] === 'read' || L.allow[0] === 'merge') go({ t: L.allow[0], id: mine[0].id });
    else if (L.allow.length === 1 && L.allow[0] === 'move') toward(S.s.goalCells[0]);
    else if (L.allow.length) { const sol = solve(S.s, x => L.done(x, [])); assert.ok(sol, L.id); sol.forEach(go); }
    assert.ok(L.done(S.s, ev, ui), L.id);
  }
  const s = practice(); while (!s.over) AI.playTurn(s, { lv: 1 }); assert.ok(s.over);
});

test('a lesson gone wrong is noticed', () => {
  const L = id => LESSONS.find(l => l.id === id);
  let s = L('elem2').make(); assert.ok(E.act(s, 0, { t: 'card', i: 0, c: s.pcs[0].c }).ok); assert.ok(!L('elem2').done(s, []) && stuck(L('elem2'), s));
  s = L('source').make(); const p = s.pcs[0], rc = E.reach(s, p), c = [...s.ter.keys()].find(c => c !== p.c && rc.ok(c) && E.geo(s).d(c, s.goalCells[0]) > 2);
  assert.ok(E.act(s, 0, { t: 'move', id: p.id, c }).ok); assert.ok(s.ord > 0 && stuck(L('source'), s));
});

test('only moves that reveal nothing can be taken back', () => {
  const S = new Session({ s: E.createGame({ seed: 4, players: [{ pr: 2 }, { pr: 2, ai: { lv: 1 } }] }) });
  const p = S.ready()[1]; S.tap(p.c, p.id); const c = S.options().cells[0], before = JSON.stringify(S.s);
  assert.ok(S.act({ t: 'move', id: p.id, c }).act); assert.ok(S.canUndo()); assert.ok(S.takeBack()); assert.equal(JSON.stringify(S.s), before);
  S.act({ t: 'end' }); assert.ok(!S.canUndo()); assert.ok(S.houseTurn);
  let n = 0; while (S.step() && n++ < 50); assert.ok(S.mine); assert.equal(S.s.round, 2);
  assert.ok(S.advise()); assert.ok(S.danger().size > 0);
});

test('a strong rival thinks in slices and plays the same turn', () => {
  const make = () => new Session({ s: E.createGame({ seed: 4, players: [{ pr: 2 }, { pr: 2, ai: { lv: 3 } }] }) });
  const A = make(), B = make(); A.act({ t: 'end' }); B.act({ t: 'end' });
  const before = JSON.stringify(A.s);
  let n = 0; while (A.think(0.001) && n++ < 5000);
  assert.ok(n > 0); assert.equal(JSON.stringify(A.s), before);
  while (A.step(0.001) && n++ < 9000);
  while (B.step() && n++ < 9100);
  assert.ok(A.mine); assert.equal(JSON.stringify(A.s), JSON.stringify(B.s));
});

test('all six lesser games finish, and skill tells', () => {
  for (const G of LESSER) {
    let w = 0, l = 0;
    const N = G.id === 'circle' || G.id === 'precedence' ? 10 : 80;
    for (let i = 0; i < N; i++) { const s = G.create(i + 1); s.foe = 0; const [a, b] = autoplay(s, [3, 0], i + 7); assert.ok(s.over, G.id); assert.ok(Number.isFinite(a) && Number.isFinite(b)); if (a > b) w++; else if (a < b) l++; }
    assert.ok(w > l, `${G.id}: ${w}-${l}`);
  }
});

test('feel values carry their units', async () => {
  const { T } = await import('../../games/azad/js/tuning.js');
  for (const [k, v] of Object.entries(T)) assert.ok(Number.isFinite(v) && v >= 0, k);
  assert.match(readFileSync(new URL('../../games/azad/js/tuning.js', import.meta.url), 'utf8'), /hitStopMs/);
});
