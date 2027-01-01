import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&quick=1&speed=2&limit=120. Draft a doctrine, raise a barracks,
// train, research, cast a power, send the army at the enemy, hand the base to the
// steward, win, start another battle and return to harbour.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__flow ||= { trained: false, cast: false, marched: false, won: false, again: false, home: false, last: 0, sent: 0 });
  const s = d.body?.dataset.screen, h = d.getElementById('hud')?.dataset ?? {};
  if (s === 'play') {
    if (m.won) m.again = true;
    else {
      if (Number(h.queued) > 0) m.trained = true;
      if (Number(h.roads) > 0) m.cast = true;
      if (h.mode === 'attack') m.aiming = true;
      else if (m.aiming && !h.mode && Number(h.cmds) > m.last) { m.marched = true; m.aiming = false; m.sent = Number(h.t); }
      m.last = Number(h.cmds);
    }
  }
  if (s === 'results' && d.querySelector('#r-body h1')?.textContent === 'Victory') m.won = true;
  if (s === 'title' && m.again) m.home = true;
  return { ...m };
});

export const win_a_war_and_go_again = actions(() => {
  const u = ui.current, m = memo.current, go = (a: any) => [a || 'Wait'], c = (id: string) => go(u.b[id]);
  if (!u.ready || m.home) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.screen === 'title') return c('play');
  if (u.screen === 'results') return c('r-again');
  if (u.screen === 'pause') return c(m.again ? 'p-quit' : 'resume');
  if (u.over) return ['Wait'];
  if (m.again) return c('s-menu');
  if (u.mode === 'build') return c(u.b['m-ok'] ? 'm-ok' : 'm-no');
  if (u.mode === 'power') return go(u.ground);
  if (u.mode === 'attack') return go(u.foe);
  if (u.offer && u.docs === 0) return c('doc-0');
  if (u.blds < 2) return c('b-2');
  if (!m.cast) return c('p-0');
  if (!m.marched) return c(u.sel ? 'c-attack' : 'c-army');
  if (!u.barracks) return ['Wait'];
  if (!m.trained) return c('t-1');
  if (!u.up) return c('u-0');
  if (u.steward < 2) return c('s-steward');
  if (u.t - m.sent > 20 || !u.sel) return c(u.sel ? 'c-attack' : 'c-army');
  return ['Wait'];
});

export const doctrine_is_drafted = eventually(() => ui.current.docs >= 1).within(30, 'seconds');
export const barracks_rises = eventually(() => ui.current.barracks >= 1).within(45, 'seconds');
export const causeway_is_raised = eventually(() => memo.current.cast).within(40, 'seconds');
export const army_marches_out = eventually(() => memo.current.marched).within(45, 'seconds');
export const fighters_train_and_research_starts = eventually(() => memo.current.trained && ui.current.up >= 1).within(55, 'seconds');
export const war_is_won = eventually(() => memo.current.won).within(100, 'seconds');
export const another_battle_then_harbour = eventually(() => memo.current.home).within(115, 'seconds');
