import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const bloodcraft_listed_once = always(() => ui.current.listed);
export const health_stays_in_band = always(() => !ui.current.screen || ui.current.screen === 'title' || (ui.current.hp >= 0 && ui.current.hp <= 400));
export const level_stays_capped = always(() => !ui.current.level || (ui.current.level >= 1 && ui.current.level <= 10));
export const quest_index_bounded = always(() => ui.current.quest >= 0 && ui.current.quest <= 5);
export const play_controls_are_present = always(() => ui.current.screen !== 'play' || ui.current.targets);
