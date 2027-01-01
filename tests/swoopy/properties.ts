import { always, next } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const PANEL: Record<string, string> = { title: 'title', play: 'hud', paused: 'paused', result: 'result', lobby: 'lobby' };
const playing = () => ui.current.screen === 'play';

export const swoopy_listed_once = always(() => ui.current.listed);

export const exactly_one_screen_shows = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  if (u.screen === 'loading') return u.panels.length === 0;
  return u.panels.length === 1 && u.panels[0] === PANEL[u.screen];
});

export const canvas_locked_and_buttons_tappable = always(() => {
  const u = ui.current;
  return !PANEL[u.screen] || (u.locked && u.targets && u.fits);
});

export const hud_numbers_stay_in_range = always(() => {
  const u = ui.current;
  if (!playing()) return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.score % 10 === 0 && u.shownScore <= u.score &&
    u.lives >= 0 && u.lives <= u.feathers && (u.feathers === 3 || u.feathers === 5) &&
    u.drops >= 0 && u.drops <= 10 && u.pops <= 20 && u.boostReady === u.boostOn;
});

export const score_never_drops_within_a_run = always(() => {
  const { run, score, drops } = ui.current;
  if (!playing()) return true;
  return next(() => !playing() || ui.current.run !== run || (ui.current.score >= score && ui.current.drops <= drops));
});

export const race_board_is_sorted_and_includes_you = always(() => {
  const u = ui.current;
  if (!playing() || u.mode !== 'race') return true;
  return u.clock >= 0 && u.clock <= 90 && (u.rows.length === 0 || (u.mine === 1 && u.rows.length <= 5 && u.rows.every((v, i) => !i || v <= u.rows[i - 1])));
});

export const results_match_the_run = always(() => {
  const u = ui.current;
  if (u.screen !== 'result') return true;
  return u.total === u.score && u.stats === 6 && (u.mode !== 'race' || u.final >= 1);
});
