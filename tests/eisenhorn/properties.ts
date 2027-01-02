import { always, next } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

type U = typeof ui.current;
const ok = (f: (u: U) => boolean) => always(() => !ui.current.ready || f(ui.current));
const playing = (f: (u: U) => boolean) => always(() => !ui.current.ready || !ui.current.hud || f(ui.current));
const SCREEN: Record<string, string> = { title: 'title', paused: 'pausemenu', card: 'card', summary: 'summary' };

export const listed_once_in_catalog = always(() => ui.current.listed);
export const renderer_never_fails = always(() => ui.current.screen !== 'error');
export const exactly_one_screen_matches_state = ok(u =>
  (u.screen === 'play' ? u.panels.length === 0 : u.panels.length === 1 && u.panels[0] === SCREEN[u.screen]) &&
  u.hud === (u.screen === 'play' || u.screen === 'paused'));
export const scene_is_drawn_and_touch_locked = ok(u => u.drawn && u.locked);
export const every_shader_compiles = always(() => ui.current.shaderErrors === 0);
export const effects_follow_the_quality_tier = ok(u => u.tier === 'min' ? u.effects === '' :
  ['high', 'ultra'].includes(u.tier) ? u.effects === 'pom ao gi vol bloom dof' : u.effects.includes('bloom'));
export const buttons_are_touch_sized = ok(u => u.small === 0);
export const no_dialog_over_live_play = ok(u => u.screen !== 'play' || !u.dialog);
export const score_display_never_leads = playing(u => Number.isInteger(u.score) && u.score >= 0 && u.shownScore <= u.score);
export const conviction_matches_its_stance = playing(u => u.rad >= 0 && u.rad <= 100 &&
  (Math.abs(u.rad - 35) < 1 || Math.abs(u.rad - 62) < 1 || u.stance === (u.rad < 35 ? 'Puritan' : u.rad > 62 ? 'Radical' : 'Pragmatist')));
export const health_stays_bounded = playing(u => !u.live || (u.hp >= 0 && u.hp <= u.max && u.shownHp === u.hp && u.foes >= 0 && u.foes < 60));
export const every_scene_has_a_place_and_goal = playing(u => u.place.length > 0 && u.goal.length > 0 && u.ch >= 0 && u.ch < 79);
export const one_story_box_at_a_time = playing(u => u.boxes.length === (u.ui ? 1 : 0) &&
  (!u.ui || u.boxes[0] === (u.ui === 'talk' ? 'talk' : u.ui === 'rite' ? 'rite' : 'panel')));
export const text_stays_at_the_edges = playing(u => u.stray.length === 0);
export const dialogue_always_has_words = playing(u => u.ui !== 'talk' || u.line.trim().length > 0);
export const subtitles_hide_only_for_spoken_lines = playing(u => u.ui !== 'talk' || !u.nosubs || u.replay);
export const voices_belong_to_the_current_scene = playing(u => !u.voice || (!!u.ui && u.voice.startsWith(u.beat + '.')));
export const silence_on_the_title = ok(u => u.screen !== 'title' || !u.voice);
export const deductions_have_one_answer = playing(u => u.ui !== 'deduce' || (u.options >= 2 && u.solved <= 1));
export const interrogation_meters_stay_bounded = playing(u => u.ui !== 'probe' || (u.meters.length === 2 && u.meters.every(m => m >= 0 && m <= 100)));
export const title_offers_to_continue_saved_progress = ok(u => u.screen !== 'title' ||
  (u.savedAt ? u.playLabel.startsWith('Continue') : u.playLabel.startsWith('Begin')));
export const checkpoint_follows_the_scene = playing(u => !u.at || u.loading || u.at.startsWith(`${u.ch}.${u.beat}.`));
export const restart_chapter_only_when_resuming = ok(u => u.screen !== 'card' || !u.clicks.cagain || u.goLabel === 'Resume');
export const quitting_keeps_the_place = always(() => {
  const u = ui.current;
  if (u.screen !== 'paused' || !u.at) return true;
  const [ch, beat, step, line, found] = u.at.split('.').map(Number);
  return next(() => {
    const v = ui.current;
    if (v.screen !== 'title') return true;
    const w = v.savedAt.split('.').map(Number);
    return w[0] === ch && w[1] === beat && w[2] >= step && (w[2] > step || (w[3] >= line && w[4] >= found));
  });
});
export const summaries_report_results = ok(u => u.screen !== 'summary' || (u.title.length > 0 && (u.kind === 'lost' || (u.stats >= 5 && u.final >= 0 && u.perks <= 3))));
