import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const one_link_on_each_catalogue = always(()=>ui.current.listed);
export const only_one_screen = always(()=>{
  const u=ui.current;
  return !u.screen || (!u.reload && u.view===(u.screen==='play'?'hud':u.screen));
});
export const zoom_lock_and_large_independent_touch_targets = always(()=>{
  const u=ui.current;
  return !u.screen || (u.locked && u.round && u.reachable && u.pads);
});
export const reduced_motion_matches_the_control_and_stops_hud_pops = always(()=>{
  const u=ui.current;
  return !u.ready || (u.reduced===u.motionChecked && (!u.systemReduced || u.reduced) && (!u.reduced || !u.popping));
});
export const flare_and_boost_respect_height_roll_and_power = always(()=>{
  const u=ui.current;
  return u.view!=='hud' || ((u.action==='flare')===(u.phase==='air') &&
    (u.cue!=='flaring' || (u.phase==='air' && u.height<=2.4)) &&
    (u.phase!=='roll' || !u.rollReady || u.rolled>=20) &&
    (!u.hint.startsWith('boosting') || (u.phase==='roll' && u.rollReady && u.throttle===100)));
});
export const flight_survives_camera_switches = always(()=>{
  const u=ui.current;
  return u.view!=='hud' || (u.ready && u.surface && !!u.clicks.pause && !!u.clicks.camera &&
    ['chase','tail','wheel','side'].includes(u.camera||'') && ['air','roll','climb','out'].includes(u.phase||''));
});
export const bounded_flight_instruments = always(()=>{
  const u=ui.current;
  return u.view!=='hud' || (u.air>0 && u.air<=250 && u.train>=97 && u.train<=155 && u.height>=0 && u.height<=35 &&
    u.throttle>=0 && u.throttle<=100 && u.score>=0 && u.pass>=1 && u.route>=0 && u.route<=100 && !!u.cue &&
    /^(solo · ghosts|live · (1 pilot|[2-8] pilots))$/.test(u.live));
});
export const bonuses_shear_and_impact_match_the_instruments = always(()=>{
  const u=ui.current;
  return u.view!=='hud' || ((!u.combo || /^(\+[\d,]+ )?×[1-5]$/.test(u.combo)) &&
    (!u.bonus || /^\+\d+ .+!$/.test(u.bonus)) && (!u.bonus.includes('near miss') || u.bonus==='+150 near miss!') &&
    (!u.wind || (u.pass>1 && /^(wind|shear) [←→] \d\.\d m\/s$/.test(u.wind))) &&
    (u.phase!=='out' || /^(bird|gantry|high car) strike$/.test(u.cue)));
});
export const tyres_stay_on_deck_during_rollout = always(()=>ui.current.view!=='hud'||ui.current.phase!=='roll'||ui.current.height===0);
export const first_liftoff_banks_first_points = always(()=>{
  const u=ui.current;
  return u.view!=='hud'|| (u.score>0)===(u.pass>1 || u.phase==='climb');
});
export const strip_and_wind_match_the_current_pass = always(()=>{
  const u=ui.current;
  return u.view!=='hud' || (u.clearHud && u.limit===(u.pass===1?100:u.pass<=3?87.5:u.pass<=5?75:62.5) &&
    (u.pass===1 || !['air','roll'].includes(u.phase||'') || !!u.wind || u.cameraNotice));
});
export const rematch_or_menu_after_a_run = always(()=>{
  const u=ui.current;
  return u.view!=='result'||(u.best>=u.banked && u.banked>=0 && !!u.reason && (u.modal || !!(u.clicks.again && u.clicks.home)));
});
export const can_pause_without_banking = always(()=>{
  const u=ui.current;
  return u.view!=='paused'||u.modal||!!(u.clicks.resume && u.clicks.restart && u.clicks.bank && u.clicks.quit);
});
