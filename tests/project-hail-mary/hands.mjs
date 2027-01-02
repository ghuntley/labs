// Plays puzzles the way a person does: the autopilot chooses the next move, and this turns it
// into a real click, tap or key press on the control that makes it.
import assert from 'node:assert/strict';

/** Runs in the page. Describes the next input, or why there is none. */
function plan({ how, touch, k }) {
  const { app, E, T } = PHM, g = app.game;
  if (!g || g.over) return { end: true };
  if (document.body.dataset.sheet) return { end: true, sheet: document.body.dataset.sheet };
  if (g.loading || !g.view || document.body.dataset.loading) return { wait: 'loading' };
  const v = g.view, s = g.s, d = g.d, K = E.ENGINES[d.k], OP = K.OP, where = `${g.P.id || d.kind}:${g.i}`;
  if (g.ended) { g.hurryUp(); g.queue.length = 0; return g.net ? { end: true, over: s.over } : { wait: 'ending' }; }
  const st = g.st, keys = how === 'keys';
  const base = { where, n: s.n, kind: d.k };

  const hit = (e, sel) => {
    e.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, at = document.elementFromPoint(x, y);
    return e.contains(at) ? { x, y } : { err: `${sel} is covered by ${at?.id || at?.className?.baseVal || at?.className || 'nothing'}` };
  };
  // Hold a timing check at its moment, so that a real press lands in the band.
  const timed = (t, long) => {
    if (v.cool > 0 && !g.check) return { wait: 'cool' };
    t.rest = 0; t.tick = () => null;
    const at = keys ? { key: 'Space' } : { sel: '#press', ...hit(document.getElementById('press'), '#press') };
    if (t.kind === 'tap') t.t = t.period / 4;
    if (t.kind === 'stop') t.t = t.span;
    if (t.kind === 'hold' || t.kind === 'pat') return { ...base, ...at, hold: t.kind === 'hold' ? t.span * t.at : long ? T.longPressS * 1.5 : T.longPressS * 0.3 };
    return { ...base, ...at };
  };
  if (g.check) return timed(g.check.t);
  if (v.listen) return keys ? { ...base, key: 'Enter' } : { ...base, sel: '#onward', ...hit(document.getElementById('onward'), '#onward') };

  if (g.busy > 0 || g.net?.pending || v.pending || v.sent) return { wait: 'busy' };
  if (!g.myTurn) return { wait: 'turn' };
  let a = E.ai(s, d, g.me);
  if (d.k === 'scan' && v.guided && v.seeker && !s.ents.some(e => e.mark && !e.got)) a = null;
  if (!a) return { wait: 'partner' };
  const [op, x, y] = a;
  const btn = sel => {
    const e = document.querySelector('#hud ' + sel);
    if (!e) return { ...base, err: `no ${sel} for ${a}` };
    if (e.disabled) return { ...base, err: `${sel} disabled for ${a}` };
    return { ...base, sel: '#hud ' + sel, ...hit(e, sel) };
  };
  const key = (code, sel) => (keys ? { ...base, key: code } : btn(sel));
  const num = (i, sel) => (i < 9 ? key('Digit' + (i + 1), sel) : btn(sel));
  const arrow = dir => 'Arrow' + dir[0].toUpperCase() + dir.slice(1);
  const spot = (id, fallback) => {
    if (keys) {
      const L = v.live(); if (!L.some(p => p.id === id)) return fallback ? btn(fallback) : { ...base, err: `nothing to pick for ${a}` };
      if (v.cursor === id) return { ...base, key: 'Enter' };
      if (d.k !== 'lab' || v.bare) return { ...base, key: 'Tab' };
      if (!L.some(p => p.id === v.cursor)) return { ...base, key: 'ArrowRight' };
      const c = st.project(v.where(L.find(p => p.id === v.cursor))), t = st.project(v.where(L.find(p => p.id === id)));
      return { ...base, key: arrow(Math.abs(t.x - c.x) > Math.abs(t.y - c.y) ? (t.x > c.x ? 'right' : 'left') : t.y > c.y ? 'down' : 'up') };
    }
    st.look(st.goal, true); st.shiftNow = st.shift.slice(); st.update(0);
    const p = v.picks.find(q => q.id === id && !q.off?.());
    if (!p) return fallback ? btn(fallback) : { ...base, err: `nothing to pick for ${a}` };
    const q = st.project(v.where(p)), at = document.elementFromPoint(q.x, q.y);
    if (at?.id === 'scene' && v.pickAt(q.x, q.y, touch)?.id === id) return { ...base, x: q.x, y: q.y };
    return fallback ? btn(fallback) : { ...base, err: `target ${id} at ${Math.round(q.x)},${Math.round(q.y)} is covered by ${at?.id || at?.className || 'nothing'}` };
  };

  switch (d.k) {
    case 'talk':
      if (op === OP.SING) return key('Enter', '#sing');
      if (op === OP.CHORD) {
        for (const i of K.tonesOf(x)) if (!(v.keys & (1 << i))) return num(i, `.key[data-i="${i}"]`);
        return key('KeyE', '#send');
      }
      if (op === OP.UNDO) return key('KeyZ', '#undo');
      if (op === OP.SEND) return key('Enter', '#send');
      if (op === OP.ROTOR) return keys ? { ...base, key: v.rotI !== x ? 'ArrowRight' : y ? 'ArrowUp' : 'ArrowDown' } : btn(`[data-r="${x}"] [data-b="${y}"]`);
      return num(x, `[data-i="${x}"]`);
    case 'lab':
      if (op === OP.ANSWER) return num(x, `[data-a="${x}"]`);
      if (v.tool !== x) return num(x, `[data-t="${x}"]`);
      return keys || k % 2 ? spot(y, `[data-o="${y}"]`) : btn(`[data-o="${y}"]`);
    case 'dial': {
      if (op === OP.LOCK) return key('KeyE', '#lock');
      const b = y === 1 || y === 3 ? 1 : 0;
      if (keys) return { ...base, key: v.sel !== x ? 'ArrowDown' : b ? 'ArrowRight' : 'ArrowLeft' };
      return btn(`[data-d="${x}"] [data-b="${b}"]`);
    }
    case 'scan': return spot(x);
    case 'path': {
      if (op === OP.MOVE || op === OP.CALL) {
        if (x === 4) return key('KeyE', '[data-d="4"]');
        if (keys) return { ...base, key: arrow(v.screenDir(x)) };
        if (op === OP.MOVE && k % 3 === 2) {
          st.look(st.goal, true); st.shiftNow = st.shift.slice(); st.update(0);
          const j = K.step(d, s.at, x), q = st.project(v.at(j));
          if (document.elementFromPoint(q.x, q.y)?.id === 'scene' && !v.pickAt(q.x, q.y, touch) && v.cellAt(q.x, q.y) === j) return { ...base, x: q.x, y: q.y };
        }
        return btn(`[data-d="${x}"]`);
      }
      return key('KeyE', '#use');
    }
    case 'fly': return num(x, `[data-e="${x}"]`);
    case 'grow':
      if (op === OP.RUN) return key('KeyE', '#run');
      return keys ? num(x, `[data-k="${x}"]`) : k % 3 === 1 ? spot(x, `[data-k="${x}"]`) : btn(`[data-k="${x}"]`);
    case 'beat':
      if (v.calm) return v.kind === 'pat' ? key(y ? 'KeyE' : 'Enter', y ? '#long' : '#short') : key('Enter', '#press');
      return timed(v.t, y);
  }
  return { ...base, err: 'unknown kind' };
}

/** Shorten the pauses between moves and stages. */
export const hurry = p => p.evaluate(() => {
  const { T, FEEL, app } = PHM;
  Object.assign(T, { aiThinkS: 0.02, aiStepS: 0.02, stageGapS: 0.02, endHoldS: 0.02, fadePerS: 60, resultGuardS: 0, chordGapS: 0.05, chordShortS: 0.05, cueGapS: 0, cueEndWaitS: 0, beatLeadS: 0.01, beatRestS: 0.01, burnS: 0.1, genS: 0.1, stepS: 0.05, busyS: 0.02, missMercyS: 0 });
  FEEL.reveal = false; app.sound.setVolume('voice', 0);
  const speed = () => {
    const g = app.game, v = g?.view;
    if (v && !v.hurried) { v.hurried = true; v.aiAfter = () => 0.02; v.wait = () => false; v.aiGap = 0.02; }
    if (g && !g.hurried) { g.hurried = true; const hold = g.hold.bind(g); g.hold = s => hold(Math.min(s, 0.03)); }
    if (g && !g.ended) g.queue.length = 0;
  };
  clearInterval(window.__hurry); window.__hurry = setInterval(speed, 20);
});

/**
 * Make up to `max` inputs on the current puzzle. how: 'click' | 'tap' | 'keys'.
 * Resolves when the puzzle ends, `max` is reached, or (with `yieldOn`) there is nothing to do.
 */
export async function play(p, { how = 'click', max = 2000, yieldOn = false, patience = 15000 } = {}) {
  let made = 0, since = Date.now(), last = '', same = 0;
  while (made < max) {
    const m = await p.evaluate(plan, { how, touch: how === 'tap', k: made });
    if (m.end) return { ...m, made };
    if (m.wait) {
      if (yieldOn && (m.wait === 'turn' || m.wait === 'partner')) return { ...m, made };
      assert.ok(Date.now() - since < patience, `stuck waiting for ${m.wait} after ${last}`);
      await p.waitForTimeout(30); continue;
    }
    assert.ok(!m.err, `${m.where}: ${m.err}`);
    const sig = `${m.where}/${m.n}/${m.sel || m.key || ''}`;
    same = sig === last && m.key !== 'Tab' ? same + 1 : 0; last = sig; since = Date.now();
    assert.ok(same < 12, `${m.where}: ${m.sel || m.key || 'a click in the scene'} does nothing`);
    if (m.hold !== undefined) {
      const held = h => p.evaluate(h => { const g = PHM.app.game, t = g.check?.t || g.view.t; const ok = t.held >= 0; if (ok) t.held = h; return ok; }, h);
      if (m.key) { await p.keyboard.down(m.key); assert.ok(await held(m.hold), `${m.where}: hold did not start`); await p.keyboard.up(m.key); }
      else if (how === 'tap') {
        // Playwright has no touch hold, so a held touch goes through the keyboard's twin on the same button
        await p.evaluate(() => { const b = document.getElementById('press'), r = b.getBoundingClientRect(), o = { bubbles: true, pointerId: 77, pointerType: 'touch', isPrimary: true, button: 0, clientX: r.x + 5, clientY: r.y + 5 }; b.dispatchEvent(new PointerEvent('pointerdown', o)); window.__up = () => b.dispatchEvent(new PointerEvent('pointerup', o)); });
        assert.ok(await held(m.hold), `${m.where}: hold did not start`); await p.evaluate(() => window.__up());
      } else { await p.mouse.move(m.x, m.y); await p.mouse.down(); assert.ok(await held(m.hold), `${m.where}: hold did not start`); await p.mouse.up(); }
    } else if (m.key) await p.keyboard.press(m.key);
    else if (how === 'tap') await p.touchscreen.tap(m.x, m.y);
    else await p.mouse.click(m.x, m.y);
    made++;
  }
  return { made };
}
