import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const both_catalogues_list_the_game_once = always(() => ui.current.listed);
export const single_screen = always(() => !ui.current.screen || ui.current.visible === ui.current.screen);
export const thumb_sized_no_zoom = always(() => !ui.current.screen || ui.current.zoom && ui.current.sized);
export const both_live_boards = always(() => !ui.current.boards.length || ui.current.boards.join(',') === 'hype-v1,streak-v1');
export const native_play_target = always(() => ui.current.screen !== 'title' || ui.current.dialog || !!ui.current.clicks.play);
export const valid_rig_and_wallet = always(() => {
  const u = ui.current;
  return !u.screen || (u.best >= 0 && u.best <= 150000 && u.credits >= 0 && u.credits <= 1e6 &&
    (!u.levels.length || u.levels.length === 4 && u.levels.every(n => Number.isInteger(n) && n >= 0 && n <= 3)));
});
export const all_upgrades_are_priced_by_level = always(() => {
  const u = ui.current;
  return u.screen !== 'shed' || ['pole','panels','tape','bank'].every((id,i) =>
    !!u.clicks[id] === (u.credits >= [30,100,240,Infinity][u.levels[i]]));
});
export const one_live_display_and_correct_telegraph = always(() => {
  const u = ui.current;
  if (u.screen !== 'hud') return true;
  const calls = [['Drop','Hype'],['Breakdown','Fakeout'],['Groove','Bounce'],['Laser peak','Camera pan']];
  return /^m[0-3]$/.test(u.live) && calls[u.target]?.includes(u.call) &&
    (u.hint === 'Perfect!' || u.hint === 'Good!' || u.hint === 'Tap ' + ['Pokies','Crying','Floss dog','Toast'][u.target]) &&
    ['m0','m1','m2','m3','left','right','pause'].every(id => !!u.clicks[id]);
});
export const motion_preference_is_consistent_and_quiets_the_pulse = always(() => {
  const u = ui.current;
  return !u.screen || !u.motion || u.motionButtons && (u.screen !== 'hud' || u.motion === 'on' || u.pulse === '0');
});
export const leaving_play_drops_all_held_controls = always(() => ui.current.screen === 'hud' || !ui.current.held);
export const preview_is_for_one_different_pad_after_a_hit = always(() => {
  const u = ui.current;
  if (u.screen !== 'hud') return true;
  if (u.hint.startsWith('Tap ')) return !u.preview && u.activePad === `m${u.target}`;
  return !u.activePad && (!u.preview || (u.finalBeat && /^m[0-3]$/.test(u.preview) && u.preview !== `m${u.target}` &&
    ['Next','Tap','Queued'].includes(u.badge ?? '') && (u.badge !== 'Queued' || u.live === u.preview)));
});
export const brace_has_one_direction_and_never_obscures_save_it = always(() => {
  const u = ui.current;
  return u.screen !== 'hud' || !u.warning || (!u.danger && (u.lean === 'left' || u.lean === 'right') &&
    ['Gust','Bass drop','Surge'].includes(u.force));
});
export const valid_live_instruments = always(() => {
  const u = ui.current;
  return u.screen !== 'hud' || (u.charge > 0 && u.charge <= 100 && u.hearts > 0 && u.hearts <= 3 &&
    u.score >= 0 && u.score <= 150000 && u.streak >= 0 && u.streak <= 30 && u.mates >= Math.ceil(u.streak/2) &&
    u.mates <= 15 && u.tilt >= 0 && u.tilt <= 100 && [1,2,3,4,6,8].includes(u.multi));
});
export const earned_once_on_a_terminal_set = always(() => {
  const u = ui.current;
  return u.screen !== 'result' || (u.total === u.score && u.longest >= u.streak && u.longest <= 30 &&
    u.earned === 30 + Math.floor(u.score/300) + 3*u.mates + (u.reason === 'sunrise' ? 35 : 0) &&
    (u.reason === 'bonks' ? u.hearts === 0 : u.reason === 'battery' ? u.charge === 0 :
      u.reason === 'crash' ? u.tilt === 1 || u.tilt === 99 : u.reason === 'sunrise') && !!u.clicks.replay && !!u.clicks.upgrade);
});
