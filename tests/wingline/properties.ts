import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const both_catalogues_link_once = always(()=>ui.current.listed);
export const exactly_one_scene_with_live_webgl = always(()=>{
  const u=ui.current;
  return !u.ready || (u.engine && !u.duplicate && u.view===(u.screen==='play'?'hud':u.screen));
});
export const zoom_locked_and_thumbs_clear = always(()=>{
  const u=ui.current; return !u.ready || (u.locked && u.sized && u.separated);
});
export const motion_preference_matches_control_and_suppresses_flashes = always(()=>{
  const u=ui.current;
  return !u.ready || (u.motion===String(u.reduced) && (!u.systemReduced || u.reduced) && (!u.reduced || u.flashHidden));
});
export const releases_controls_off_course = always(()=>!ui.current.ready || ui.current.view==='hud' || !ui.current.held);
export const live_means_human_seats_only = always(()=>!ui.current.ready || /^(Solo|[1-8] live)$/.test(ui.current.live));
export const bounded_flight_instruments = always(()=>{
  const u=ui.current;
  return !u.ready || u.view!=='hud' || (u.total===18 && u.passed+u.missed<=18 && u.score>=0 && u.score<=26840 &&
    u.score%10===0 && u.alt>=0 && u.alt<=1200 && u.speed>=0 && u.speed<475 && u.energy>=0 && u.energy<=100);
});
export const flare_after_final_gate_only = always(()=>{
  const u=ui.current;
  return !u.ready || u.view!=='hud' || u.phase!=='chute' || (u.pull==='Flare' && u.passed+u.missed===18 && u.alt<=207);
});
export const classified_landings_match_the_scoreboard = always(()=>{
  const u=ui.current;
  return !u.ready || ((!u.board || u.board==='score-v1') && (u.view!=='result' ||
    (/^(Bullseye|On target|On deck|Splashdown) · \d+\.\d m off centre$/.test(u.landing) && u.result===`${u.score} pts` &&
    u.summary.startsWith(`${u.passed}/18 gates`) && u.passed+u.missed===18)));
});
