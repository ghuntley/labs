import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.live || !ui.current.hud || f(ui.current));
const SHEETS: Record<string, string> = { title: 'menu', paused: 'pausemenu', result: 'result', lobby: 'lobby', play: '', scene: '', lesser: '' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const one_sheet_matches_the_screen = ok(u => (u.screen === 'brief' ? u.sheet === 'brief' || u.sheet === '' : u.sheet === (SHEETS[u.screen] ?? `${u.screen}-sheet`)));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const hud_only_over_a_board = ok(u => !u.hud || ['play', 'paused', 'codex', 'settings'].includes(u.screen));
export const dialogue_only_in_scenes = ok(u => !u.talk || ['scene', 'paused', 'codex', 'settings'].includes(u.screen));
export const lesser_table_only_in_lesser_games = ok(u => !u.lesser || ['lesser', 'paused', 'codex', 'settings'].includes(u.screen));
export const every_choice_is_listed = ok(u => (u.screen !== 'chapters' || u.rows === 9) && (u.screen !== 'puzzles' || u.rows === 12) && (u.screen !== 'lessers' || u.rows === 6));
export const voice_volume_is_offered = ok(u => u.screen !== 'settings' || (u.voiceVol >= 0 && u.voiceVol <= 1));
export const dialogue_has_words = ok(u => !u.talk || u.line.length > 0);

export const board_state_is_bounded = playing(u => ['play', 'over'].includes(u.state) && ['free', 'story', 'learn', 'puzzle', 'live'].includes(u.mode) &&
  u.round >= 1 && u.round <= u.rounds + 1 && u.ord >= 0 && u.ord <= 12 && u.cur >= 0 && u.cur < 10 && u.pieces >= 0 && u.pieces < 200 && ['walk', 'seat'].includes(u.view));
export const wreckage_stays_bounded = ok(u => u.wrecks >= 0 && u.wrecks <= 6);
export const score_is_a_whole_number = playing(u => Number.isInteger(u.score) && u.score >= 0);
export const every_board_has_a_goal = playing(u => u.goal.length > 0);
export const hand_shows_every_card = playing(u => u.cards === u.hand && u.hand <= 12);
export const pips_count_the_orders_left = playing(u => u.state === 'over' || u.pips === u.ord);
export const only_the_mover_acts = playing(u => u.turn !== 'me' || (u.cur === u.me && u.state === 'play'));
export const panel_follows_selection = playing(u => (u.panel !== 'aim' || (u.aim === 1 && u.sel > 0)) && (u.panel !== 'piece' || u.sel > 0));
export const lessons_stay_in_range = playing(u => u.lesson < 21 && (u.lesson < 0 || u.mode === 'learn'));
export const text_stays_at_the_edges = ok(u => u.stray.length === 0);

export const lesser_game_is_valid = ok(u => !u.lesser || (['cards', 'precedence', 'dice', 'nursery', 'circle', 'elements'].includes(u.game) && ['play', 'over'].includes(u.lstate) && (u.lstate !== 'over' || [-1, 0, 1].includes(u.lres))));
export const results_are_decided = ok(u => u.screen !== 'result' || ((u.won === '0' || u.won === '1') && Number.isInteger(u.final) && u.final >= 0));
export const saved_place_is_valid = ok(u => !u.run || (['story', 'skirmish'].includes(u.run.kind) && u.run.ch >= 0 && u.run.ch < 8 && u.run.step >= 0 && u.run.step < 64 && u.run.round >= 0));
export const story_board_is_saved = playing(u => u.mode !== 'story' || u.turn !== 'me' || !u.run || (u.run.kind === 'story' && u.run.round === u.round));
