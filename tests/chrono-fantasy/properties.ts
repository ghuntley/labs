import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const SCREENS = ['title', 'scene', 'field', 'engage', 'battle', 'ending'];
const MAPS = ['pass', 'hearth', 'vale', 'ash', 'still', 'opera', 'sky', 'spire', 'ruin'];
const playing = () => ['scene', 'field', 'engage', 'battle'].includes(ui.current.screen) && !!ui.current.map;

export const chronicle_listed_once = always(() => ui.current.listed);
export const surface_locked_and_controls_tappable = always(() => !ui.current.screen || (ui.current.locked && ui.current.tappable));
export const no_scene_ever_fails = always(() => ui.current.errors === 0);
export const one_screen_at_a_time = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  return SCREENS.includes(u.screen) && u.title === (u.screen === 'title') && u.hud === (u.screen === 'field') &&
    u.battle === (u.screen === 'battle') && !!u.fight === u.battle && u.ending === (u.screen === 'ending');
});
export const panels_match_state_and_fit_the_screen = always(() => !ui.current.screen || (!!ui.current.panel === ui.current.panelShown && ui.current.panelFits));
export const dialogue_has_words = always(() => {
  const u = ui.current;
  if (!u.screen) return true;
  if (u.dlgShown && u.screen !== 'scene') return false;
  return !(u.dlgShown && (u.dlg === 'say' || u.dlg === 'choice')) || (u.dlgText.length > 0 && (u.dlg !== 'choice' || u.choices > 0));
});
export const chronicle_stays_in_bounds = always(() => {
  const u = ui.current;
  if (!playing()) return true;
  return MAPS.includes(u.map) && u.stage >= 0 && u.stage <= 21 && u.level >= 1 && u.level <= 20 && u.party >= 1 && u.party <= 3 &&
    Number.isInteger(u.gold) && u.gold >= 0 && u.gold <= 999999;
});
export const hero_stays_on_the_map_with_a_goal = always(() => {
  const u = ui.current;
  return u.screen !== 'field' || (u.x >= 0 && u.y >= 0 && u.x < 2048 && u.y < 2048 && u.objective.length > 0);
});
export const battle_vitals_stay_in_bounds = always(() => {
  const u = ui.current;
  return u.screen !== 'battle' || (u.rows >= 1 && u.rows <= 3 && u.hp.every(([hp, max]) => max > 0 && hp >= 0 && hp <= max));
});
export const presence_is_consistent = always(() => {
  const u = ui.current;
  if (!playing()) return true;
  if (!u.live) return u.peers === 0 && u.mates === 0 && u.liveText === 'Solo';
  return u.peers <= 7 && u.mates <= 2 && u.mates <= u.peers && u.liveText !== 'Solo';
});
