import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&quick=1&auto=1&hold=1&speed=2. Choose the Rook, buy in the shop,
// cast, leap, march, pick a talent, win by checkmate, unlock and face the next rival, and go home.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__flow ||= { bought: false, cast: false, leapt: false, moved: false, talent: false, won: false, again: false, home: false, hero: -1, ticked: false, earned: false, unlocked: false, kept: false });
  const s = d.body?.dataset.screen, h = d.getElementById('hud')?.dataset ?? {};
  if (s === 'play') {
    if (m.won) { if (h.stage === '1') m.again = true; }
    else {
      if (Number(h.cb) < 125) m.ticked = true;
      if (Number(h.banked) > 0) m.earned = true;
      m.hero = Number(h.hero);
      if (Number(h.buys) > 0) m.bought = true;
      if (Number(h.casts) > 0) m.cast = true;
      if (Number(h.gambits) > 0) m.leapt = true;
      if (Number(h.moves) > 0) m.moved = true;
      if (Number(h.talents) > 0) m.talent = true;
    }
  }
  if (s === 'results' && d.querySelector('#r-body h1')?.textContent === 'Victory') { m.won = true; if (/Tamsin unlocked/.test(d.getElementById('r-unlock')?.textContent ?? '')) m.unlocked = true; }
  if (s === 'title' && m.again) { m.home = true; m.kept = d.getElementById('title')?.dataset.rung === '1' && d.getElementById('rival-name')?.textContent === 'Tamsin'; }
  return { ...m, chosen: d.getElementById('hero-2')?.getAttribute('aria-checked') === 'true', aiming: !!d.querySelector('.ab.aiming') };
});

export const win_by_checkmate_and_go_again = actions(() => {
  const u = ui.current, m = memo.current, go = (a: any) => [a || 'Wait'], c = (id: string) => go(u.b[id]);
  if (!u.ready || m.home) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.screen === 'title') return c(m.chosen ? 'play' : 'hero-2');
  if (u.screen === 'results') return c('r-again');
  if (u.screen === 'pause') return c(m.again ? 'p-quit' : 'resume');
  if (u.over) return ['Wait'];
  if (m.again) return c('h-menu');
  if (!m.bought) return c(u.shop ? 'buy' : 'shopbtn');
  if (u.shop) return c('shop-x');
  if (u.dead) return ['Wait'];
  if (m.aiming) return go(u.ground);
  if (!m.cast) return c(u.can[0] ? 'ab-0' : 'ab-2');
  if (!m.leapt) return c('ab-4');
  if (!m.moved) return go(u.ground);
  if (!m.talent && u.talentsOpen) return c('tal-0');
  return ['Wait'];
});

export const chosen_piece_takes_the_field = eventually(() => memo.current.hero === 2).within(25, 'seconds');
export const item_is_bought = eventually(() => memo.current.bought).within(35, 'seconds');
export const ability_is_cast = eventually(() => memo.current.cast).within(45, 'seconds');
export const gambit_is_played = eventually(() => memo.current.leapt).within(50, 'seconds');
export const piece_marches = eventually(() => memo.current.moved).within(55, 'seconds');
export const talent_is_chosen = eventually(() => memo.current.talent).within(70, 'seconds');
export const match_is_won = eventually(() => memo.current.won).within(100, 'seconds');
export const clock_runs_down = eventually(() => memo.current.ticked).within(60, 'seconds');
export const increment_is_earned = eventually(() => memo.current.earned).within(100, 'seconds');
export const next_rival_is_unlocked = eventually(() => memo.current.unlocked).within(100, 'seconds');
export const next_rival_then_home = eventually(() => memo.current.home && memo.current.kept).within(115, 'seconds');
