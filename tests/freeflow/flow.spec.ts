import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?q=min&quick=1&auto=1&speed=3. Pick Vegeta and the Ginyu Force,
// pause and resume, win, fight again, then drop into a live duel and leave.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__flow ||= { vegeta: false, paused: false, resumed: false, hit: false, floored: false, won: false, again: false, home: false, live: false, left: false });
  const s = d.body?.dataset.screen, h = d.getElementById('hud')?.dataset ?? {};
  if (s === 'play' && h.run === 'ginyu') {
    if (/Vegeta/.test(d.getElementById('h-name')?.textContent ?? '')) m.vegeta = true;
    if (m.won) m.again = true;
    else { if (Number(h.dealt) > 0) m.hit = true; if (m.paused) m.resumed = true; if (Number(h.downs) > 0 || Number(h.grabs) > 0) m.floored = true; }
  }
  if (s === 'pause' && h.run === 'ginyu') m.paused = true;
  if (s === 'results' && h.run === 'ginyu' && (Number(h.downs) > 0 || Number(h.grabs) > 0)) m.floored = true;
  if (s === 'results' && d.querySelector('#r-body h1')?.textContent === 'Victory') m.won = true;
  if (s === 'title' && m.again) m.home = true;
  if (s === 'play' && h.run === 'live-duel' && h.net === 'live') m.live = true;
  if (s === 'title' && m.live) m.left = true;
  const on = (id: string) => d.getElementById(id)?.getAttribute('aria-checked') === 'true';
  return { ...m, ginyu: on('mode-ginyu'), hero: on('hero-1'), duel: on('mode-live-duel') };
});

export const win_a_fight_and_go_live = actions(() => {
  const u = ui.current, m = memo.current, c = (id: string) => [u.b[id] || 'Wait'];
  if (!u.ready || m.left) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.panel) return c('panel-close');
  if (u.screen === 'title') {
    if (m.home) return c(m.duel ? 'play' : 'mode-live-duel');
    return c(!m.ginyu ? 'mode-ginyu' : !m.hero ? 'hero-1' : 'play');
  }
  if (u.screen === 'results') return c(m.again || !m.won ? 'r-menu' : 'r-again');
  if (u.screen === 'pause') return c(m.again ? 'p-quit' : 'resume');
  if (u.over) return ['Wait'];
  if (u.mode === 'live-duel') return m.live ? c('h-menu') : ['Wait'];
  if (m.again || (m.hit && !m.paused)) return c('h-menu');
  return ['Wait'];
});

export const chosen_fighter_enters = eventually(() => memo.current.vegeta).within(20, 'seconds');
export const blows_land = eventually(() => memo.current.hit).within(30, 'seconds');
export const pause_and_resume = eventually(() => memo.current.resumed).within(35, 'seconds');
export const foes_are_put_on_the_floor = eventually(() => memo.current.floored).within(60, 'seconds');
export const fight_is_won = eventually(() => memo.current.won).within(60, 'seconds');
export const rematch_then_home = eventually(() => memo.current.home).within(70, 'seconds');
export const live_duel_joined_and_left = eventually(() => memo.current.left).within(85, 'seconds');
