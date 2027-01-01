import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || f(ui.current));
const factory = (f: (u: U) => boolean) => playing((u) => u.mode !== 'factory' || u.views === 'cine' || f(u));

export const listed_once_in_catalog = always(() => ui.current.listed);
export const game_never_fails_to_load = always(() => !ui.current.failed);
export const canvas_is_drawn_and_touch_locked = ok((u) => u.locked);
export const visible_layers_match_the_screen = ok((u) =>
  u.screen === 'title' ? u.views === 'title' : u.screen === 'play' && u.views === (u.mode === 'galaxy' ? 'hud,galaxy' : u.views === 'cine' ? 'cine' : 'hud'));
export const dialog_matches_state = ok((u) => u.modal === 'labs' || u.modalShown === !!u.modal);
export const factory_stays_in_bounds = playing((u) =>
  u.built >= 0 && u.built <= 320 && u.belts >= 0 && u.belts <= 1400 && u.plate >= 0 && u.plate <= 9999 && u.min >= 0 &&
  u.power >= 15 && u.power <= 100 && u.speed >= 1 && u.speed <= 3 && u.techs >= 0 && u.techs <= 20);
export const conquest_follows_awakening = playing((u) =>
  u.era >= 0 && u.era <= 4 && u.held >= 0 && u.held <= 15 && u.fleets <= 4 && (u.era >= 3 || (u.held === 0 && u.fleets === 0)) && (u.won === 1) === (u.era === 4));
export const one_tool_at_a_time = factory((u) => u.pressed === 1 && u.placing === (u.tool !== 'select') && u.tools >= 6 && u.tools <= 13);
export const inspector_follows_selection = factory((u) => u.inspecting === !!u.sel);
export const stock_shows_counts = factory((u) => u.stock.length > 0 && u.stock.every((s) => /^\d+$/.test(s)));
export const hud_text_is_sane = factory((u) => u.goal.length > 0 && u.res.length > 0 && /^[123]×$/.test(u.speedText));
export const galaxy_counter_matches = playing((u) => u.mode !== 'galaxy' || u.gcount === `${u.held} / 15`);
export const concord_is_bounded = playing((u) => u.allies <= 5 && u.peers <= u.allies && (u.live || u.peers === 0) && ['calm', 'siege'].includes(u.siege));
export const dialogs_have_their_content = playing((u) =>
  (u.modal !== 'research' || u.techCards === 20) && (u.modal !== 'victory' || (u.stats === 6 && u.won === 1)) && (u.modal !== 'concord' || u.peerRows >= 1));
export const toasts_do_not_pile_up = playing((u) => u.toasts <= 4);
export const controls_are_tappable = playing((u) => u.small.length === 0);
