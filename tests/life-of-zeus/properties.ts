import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const no_uncaught_errors = always(() => ui.current.errors === 0);
export const listed_once_in_catalog = always(() => ui.current.listed);
export const stage_locked_and_buttons_tappable = always(() => !ui.current.ready || (ui.current.locked && ui.current.targets));
export const one_panel_per_screen = always(() => {
  const u = ui.current;
  if (!u.ready) return true;
  const want = u.screen === 'play' || u.screen === 'paused' ? '' : u.screen;
  return u.panels === want && u.pauseShown === (u.screen === 'play');
});
export const vitals_stay_in_range = always(() => {
  const u = ui.current;
  if (!u.ready || !u.inWorld) return true;
  return Number.isInteger(u.score) && u.score >= 0 && u.score <= 9999999 && u.hp >= 0 && u.hp <= u.maxHp && u.maxHp >= 6 && u.maxHp <= 12 &&
    u.storm >= 0 && u.storm <= 99 && u.x >= 0 && u.x <= 1600 && u.y >= -1 && u.y <= 1000 && u.foes <= 40 &&
    ['baby', 'child', 'youth', 'cupbearer', 'rebel', 'storm', 'king'].includes(u.form);
});
export const solo_screens_agree = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'solo') return true;
  if (u.screen === 'title') return !u.inWorld;
  if (u.ch < 1 || u.ch > 6 || u.boons !== u.ch - 1) return false;
  if (u.screen === 'card') return u.cardTitle.length > 0 && u.hp > 0;
  if (u.screen === 'boon') return u.choices === 3 && u.ch < 6;
  if (u.screen === 'over') return u.hp === 0 && u.why.length > 0;
  if (u.screen === 'ending') return u.runs > 0 && u.lives > 0 && u.ch === 6 && u.final >= u.score;
  return u.screen === 'play' || u.screen === 'paused';
});
export const pantheon_is_bounded = always(() => {
  const u = ui.current;
  if (!u.ready || u.mode !== 'coop' || !u.inWorld) return true;
  return u.gods >= 1 && u.gods <= 6 && u.peers <= 5 && u.maxHp === 6 && u.score <= 200000 && u.wave <= 4 && (u.screen !== 'podium' || (u.rows >= 1 && u.state === 'over'));
});
export const one_mantle_and_one_god_chosen = always(() => !ui.current.ready || ui.current.modal !== 'wardrobeMenu' || ui.current.worn === 2);
