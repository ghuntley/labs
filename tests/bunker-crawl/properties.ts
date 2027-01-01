import { always, next } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const PANELS: Record<string, string> = { loading: '', title: 'title', create: 'create', camp: 'camp', play: 'hud', paused: 'paused', dead: 'hud,dead', result: 'result' };
const playing = () => ui.current.screen === 'play';

export const trickle_down_listed_once = always(() => ui.current.listed);
export const game_boots = always(() => !ui.current.failed);

export const only_the_current_screen_shows = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  const want = u.sheet && (u.screen === 'paused' || u.screen === 'result') ? '' : PANELS[u.screen];
  return u.panels.join() === want;
});

export const sheet_opens_only_with_a_survivor = always(() => !ui.current.sheet || ['camp', 'play', 'paused', 'result'].includes(ui.current.screen));

export const canvas_locked_and_buttons_tappable = always(() => {
  const u = ui.current;
  return !u.here || u.screen === 'loading' || (u.locked && u.small.length === 0 && u.spill === 0);
});

export const no_garbled_text = always(() => !ui.current.garbled);

export const hud_values_in_range = always(() => {
  const u = ui.current;
  if (!playing()) return true;
  return u.floor >= 1 && u.floor <= 99 && u.lv >= 1 && u.lv <= 50 && u.kills >= 0 && u.hp >= 0 && u.hp <= Math.ceil(u.maxHp) &&
    u.live >= 0 && u.live <= 4 && u.allies <= 3 && u.crewRows <= 3 && u.feed <= 5 && (u.mode === 'coop' || u.live === 0);
});

export const progress_never_reverses_on_a_floor = always(() => {
  const { run, floor, kills, lv, open, mode } = ui.current;
  if (!playing()) return true;
  return next(() => {
    const u = ui.current;
    if (!playing() || u.run !== run || u.floor !== floor || u.mode !== mode) return true;
    return u.kills >= kills && u.lv >= lv && (!open || u.open);
  });
});

export const survivor_sheet_is_consistent = always(() => {
  const u = ui.current;
  if (!u.sheet) return u.wallet.every(v => v >= 0);
  return u.free >= 0 && u.attr >= 0 && u.bag >= 0 && u.bag <= 24 && !!u.tab && u.wallet.every(v => Number.isInteger(v) && v >= 0);
});

export const results_show_a_haul = always(() => {
  const u = ui.current;
  return u.screen !== 'result' || (u.total > 0 && u.shownTotal <= u.total && u.stats === 6 && u.state === 'done');
});
