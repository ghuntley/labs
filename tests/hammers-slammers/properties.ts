import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || f(ui.current));
const fighting = (f: (u: U) => boolean) => always(() => !ui.current.ready || ui.current.screen !== 'play' || !ui.current.hud || f(ui.current));
const FIGHT = ['fight', 'contract', 'op'], STORY = ['talk', 'choice'];
const KINDS = ['move', 'tow', 'run', 'fight', 'sweep', 'take', 'chase', 'escort', 'hold', 'defend', 'sky', 'op'];
const PANEL: Record<string, string> = { title: 'title', paused: 'pausemenu', result: 'result' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const one_screen_matches_state = ok(u => PANEL[u.screen] ? u.panels.length === 1 && u.panels[0] === PANEL[u.screen] : ['play', 'deploy'].includes(u.screen) && u.panels.length === 0);
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = playing(u => !u.dialog);
export const every_chapter_is_offered = ok(u => u.dialog !== 'dlg-ch' || u.chapters === 44);
export const contracts_offer_three_wars_or_show_one = ok(u => u.dialog !== 'dlg-con' || (u.offers === 3 && u.sides === 0) || (u.offers === 0 && u.sides === 2));
export const hud_and_story_follow_the_mode = ok(u =>
  u.hud === (FIGHT.includes(u.mode) && (u.screen === 'play' || u.screen === 'paused')) &&
  u.story === (STORY.includes(u.mode) && u.screen === 'play') && (!u.touch || (u.hud && u.screen === 'play')));
export const play_is_always_in_some_mode = playing(u => FIGHT.includes(u.mode) || STORY.includes(u.mode));
export const story_position_is_valid = playing(u => u.mode === 'contract' || u.mode === 'op' ? u.ch === -1 : u.ch >= 0 && u.ch < 44 && u.step >= 0 && u.step < 64);
export const dialogue_has_words = playing(u => u.mode !== 'talk' || (u.overlays.join() === 'talk' && u.line.length > 0 && u.who.length > 0));
export const choices_offer_options = playing(u => u.mode !== 'choice' || (u.overlays.join() === 'choice' && u.ask.length > 0 && u.options >= 2));
export const every_fight_has_an_objective = fighting(u => u.goal.length > 0 && KINDS.includes(u.goalKind) && (u.mode === 'op') === (u.goalKind === 'op'));
export const chapter_label_matches = fighting(u => u.mode !== 'fight' || u.ch >= 33 || u.chap.startsWith(`${u.ch + 1}/33`));
export const gauges_stay_bounded = fighting(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore >= 0 && u.hp >= 0 && u.hp <= 100 && u.shownHp === u.hp && u.feed <= 5);
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
export const only_campaign_fights_can_be_skipped = ok(u => u.screen !== 'paused' || u.skipShown === (u.mode === 'fight'));
export const results_say_what_happened = ok(u => u.screen !== 'result' || (u.resk.length > 0 && u.rest.length > 0 && u.resgo.length > 0 && (u.mode !== 'done' || (u.stats >= 12 && /complete/.test(u.resk)))));
export const voice_state_is_valid = ok(u => ['idle', 'wait', 'play'].includes(u.voice) && u.voiced >= 0 && ['none', 'loading', 'ready'].includes(u.vpack));
export const voice_volume_is_offered = ok(u => u.dialog !== 'dlg-set' || (u.voiceVol >= 0 && u.voiceVol <= 1));
export const place_is_saved_while_playing = playing(u => !u.save || u.ch < 0 || u.loading || (u.save.ch === u.ch && (u.save.step === u.step || u.save.step === u.step + 1) && u.save.pts >= 0));
export const continue_is_offered_after_starting = ok(u => u.screen !== 'title' || !u.save || u.save.ch === 0 || u.playLabel === 'Continue');
