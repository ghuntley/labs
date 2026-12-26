import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const catalogues_link_once = always(()=>ui.current.listed);
export const one_screen_with_a_live_webgl_buffer = always(()=>{
  const u=ui.current;
  return !u.ready || (u.ok && !u.duplicate && u.view===(u.screen==='play'?'hud':u.screen));
});
export const no_zoom_and_separate_thumb_targets = always(()=>{
  const u=ui.current;
  return !u.ready || (u.locked && u.sized && u.clear);
});
export const input_released_on_leaving_the_desert = always(()=>!ui.current.ready || ui.current.view==='hud' || !ui.current.held);
export const motion_setting_matches_the_guide_and_suppresses_flashes = always(()=>{
  const u=ui.current;
  return !u.ready || (u.motionPressed===u.reduced && (!u.prefersReduced || u.reduced) && (!u.reduced || !u.flash));
});
export const a_queued_dive_is_not_a_breach = always(()=>{
  const u=ui.current;
  if (!u.ready || u.view!=='hud' || !u.phase) return true;
  return (u.diveLabel==='Breach')===(u.phase==='dive') && u.below===(u.phase==='dive') &&
    (u.diveLabel!=='Queued' || (u.phase==='ride' || u.phase==='surge'));
});
export const only_real_seats_count_as_live = always(()=>!ui.current.ready || /^(Solo|[1-8] live)$/.test(ui.current.live));
export const radar_always_has_a_visible_spice_blow = always(()=>{
  const u=ui.current;
  return !u.ready || u.view!=='hud' || !u.phase || u.spice;
});
export const ride_telemetry_is_bounded = always(()=>{
  const u=ui.current;
  if (!u.ready || u.view!=='hud') return true;
  return u.score>=200*u.kills && u.score%25===0 && u.charge>=0 && u.charge<=100 && u.length>=65 && u.length<=109 &&
    /^(1:[0-2][0-9]|1:30|0:[0-5][0-9])$/.test(u.timer);
});
export const finished_points_match_the_board_units = always(()=>{
  const u=ui.current;
  return !u.ready || ((!u.board || u.board==='score-v1') && (u.view!=='result' ||
    (/^\d+ pts$/.test(u.result) && parseInt(u.result)%25===0 && /KO · \d+ spice/.test(u.summary))));
});
