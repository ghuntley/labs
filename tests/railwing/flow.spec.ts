import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Miss the first departure on pass 2. Retry it, launch, bank on pass 3,
// then leave a fresh flight unpowered to test the first strip's overrun.
export const land_launch_and_retry = actions(()=>{
  const u=ui.current, click=(id:string)=>[u.clicks[id]??'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.help) return click(u.reduced?'closeHelp':'motion');
  if (u.modal) return ['Wait'];
  if (u.view==='title') return u.best ? ['Wait'] : click(u.reduced?'play':'help');
  if (u.view==='paused') return click('bank');
  if (u.view==='result') return click(u.banked?'again':'home');
  if (u.chain===2 || (u.pass===2 && !u.chain)) return ['Wait'];
  if (u.pass===3) return click('pause');
  if (u.pass===1 && u.phase==='air' && u.camera==='chase') return click('camera');
  if (u.phase==='roll') {
    if (u.camera==='tail') return click('camera');
    if ((u.rolled===19 || u.rollReady) && !u.hint.startsWith('boosting')) return [u.clicks.boost??{PressKey:{code:32}}];
  }
  if (u.phase==='climb' && u.camera==='wheel') return click('camera');
  return ['Wait'];
});
export const fly_with_reduced_motion = eventually(()=>ui.current.view==='hud' && ui.current.reduced).within(30,'seconds');
export const joined_a_moving_train = eventually(()=>ui.current.view==='hud' && ui.current.live.startsWith('live')).within(30,'seconds');
export const opening_flock_is_announced = eventually(()=>ui.current.cue==='bird flock ahead' && ui.current.hint.endsWith('glide under')).within(30,'seconds');
export const gold_ring_starts_the_chain = eventually(()=>ui.current.combo==='+100 ×2' && ui.current.bonus==='+100 ring!').within(36,'seconds');
export const skim_the_flock = eventually(()=>ui.current.combo==='+250 ×3' && ui.current.bonus==='+150 near miss!').within(42,'seconds');
export const centreline_rewards_precision = eventually(()=>ui.current.bonus.includes('centerline!')).within(50,'seconds');
export const second_leg_has_crosswinds = eventually(()=>!!ui.current.wind && ui.current.pass===2).within(58,'seconds');
export const tail_camera_on_final = eventually(()=>ui.current.camera==='tail' && ui.current.phase==='air').within(36,'seconds');
export const wheel_camera_rollout = eventually(()=>ui.current.camera==='wheel' && ui.current.phase==='roll').within(45,'seconds');
export const clean_liftoff_in_profile = eventually(()=>ui.current.camera==='side' && ui.current.phase==='climb' && ui.current.score>0).within(52,'seconds');
export const chained_pass = eventually(()=>ui.current.pass===2 && ui.current.best>0 && ui.current.camera==='chase').within(58,'seconds');
export const stack_ends_the_roll = eventually(()=>ui.current.view==='result' && ui.current.reason==='high car strike' &&
  ui.current.retry==='retry pass 2' && ui.current.chain===1).within(72,'seconds');
export const retry_is_a_clean_final = eventually(()=>{
  const u=ui.current;
  return u.view==='hud' && u.pass===2 && u.phase==='air' && u.banked>0 && u.score===u.banked &&
    u.camera==='chase' && u.distance.startsWith('deck in') && !u.combo && !u.bonus;
}).within(78,'seconds');
export const second_liftoff_reaches_third_final = eventually(()=>ui.current.pass===3 && ui.current.phase==='air' &&
  ui.current.camera==='chase' && ui.current.score>ui.current.banked).within(90,'seconds');
export const score_banked_once = eventually(()=>ui.current.view==='result' && ui.current.banked>0 && ui.current.chain===2).within(95,'seconds');
export const second_run_overruns = eventually(()=>ui.current.view==='result' && ui.current.reason==='ran out of runway' && !ui.current.banked).within(115,'seconds');
export const back_to_title_with_record = eventually(()=>ui.current.view==='title' && ui.current.best>0).within(118,'seconds');
