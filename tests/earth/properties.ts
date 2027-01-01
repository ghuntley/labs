import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

const ok = (f: (u: typeof ui.current) => boolean) => always(() => !ui.current.ready || f(ui.current));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const planet_starts = always(() => !ui.current.here || ui.current.screen !== 'error');
export const screens_match_state = ok((u) =>
  u.title === (u.screen === 'title') && u.menu === (u.screen === 'paused') && (u.screen !== 'play' || u.hud) && (u.screen !== 'title' || !u.hud));
export const globe_is_drawn_and_touch_locked = ok((u) => u.drawn && u.locked);
export const buttons_are_touch_sized = ok((u) => u.small === 0);
export const mode_is_known = ok((u) => ['free', 'approach', 'dive', 'scan', 'result'].includes(u.mode));
export const altitude_stays_in_bounds = ok((u) => Number.isFinite(u.alt) && u.alt > -1000 && u.alt < 7e7 && !u.altText.includes('NaN'));
export const run_panel_only_during_a_descent = ok((u) => u.run === (u.mode === 'dive' || u.mode === 'scan'));
export const score_and_chain_are_bounded = ok((u) => !u.run || (Number.isInteger(u.score) && u.score >= 0 && u.score <= 5000 && u.chain >= 0 && u.chain <= u.hit));
export const ten_gate_pips_in_a_descent = ok((u) => !u.run || (u.pips === 10 && u.hit <= 10));
export const actions_hidden_while_diving = ok((u) => u.mode !== 'dive' || !u.actions);
export const results_only_after_a_descent = ok((u) => !u.result || (u.mode === 'result' && u.final >= 300 && u.final <= 5000 && u.runs >= 1));
export const survey_is_a_percentage = ok((u) => u.survey >= 0 && u.survey <= 100);
export const atlas_count_matches = ok((u) => u.charted >= 0 && u.charted <= 24 && u.count === `${u.charted}/24`);
export const one_popover_at_a_time = ok((u) => u.pops <= 1 && (u.screen !== 'paused' || u.pops === 0));
export const crew_badge_matches_link = ok((u) => u.screen !== 'play' || (u.live ? /^\d live$/.test(u.liveText) : u.liveText === 'Solo'));
