import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Fly the trimmed approach, rotate on the first strip, then explicitly bank
// at the second approach. Leave the rematch unpowered to test the overrun.
export const land_launch_and_retry = actions(()=>{
  const u=ui.current, click=(id:string)=>[u.clicks[id]??'Wait'];
  if (!u.ready || u.modal) return ['Wait'];
  if (u.view==='title') return u.best ? ['Wait'] : click('play');
  if (u.view==='paused') return click('bank');
  if (u.view==='result') return click(u.banked?'again':'home');
  if (u.banked) return ['Wait'];
  if (u.pass>1) return click('pause');
  if (u.phase==='air' && u.camera==='chase') return click('camera');
  if (u.phase==='roll') {
    if (u.camera==='tail') return click('camera');
    if (u.rollReady) return [u.clicks.boost??{PressKey:{code:32}}];
  }
  if (u.phase==='climb' && u.camera==='wheel') return click('camera');
  return ['Wait'];
});
export const joined_a_moving_train = eventually(()=>ui.current.view==='hud' && ui.current.live.startsWith('live')).within(30,'seconds');
export const opening_flock_is_announced = eventually(()=>ui.current.cue==='bird flock ahead' && ui.current.hint.endsWith('glide under')).within(30,'seconds');
export const gold_ring_starts_the_chain = eventually(()=>ui.current.combo==='+100 ×2' && ui.current.bonus==='+100 ring!').within(36,'seconds');
export const skim_the_flock = eventually(()=>ui.current.combo==='+250 ×3' && ui.current.bonus==='+150 near miss!').within(42,'seconds');
export const centreline_rewards_precision = eventually(()=>ui.current.bonus.includes('centerline!')).within(50,'seconds');
export const second_leg_has_crosswinds = eventually(()=>!!ui.current.wind && ui.current.pass===2).within(58,'seconds');
export const tail_camera_on_final = eventually(()=>ui.current.camera==='tail' && ui.current.phase==='air').within(36,'seconds');
export const wheel_camera_rollout = eventually(()=>ui.current.camera==='wheel' && ui.current.phase==='roll').within(45,'seconds');
export const clean_liftoff_in_profile = eventually(()=>ui.current.camera==='side' && ui.current.phase==='climb' && ui.current.score>0).within(52,'seconds');
export const chained_pass = eventually(()=>ui.current.pass===2 && ui.current.best>0).within(58,'seconds');
export const score_banked_once = eventually(()=>ui.current.view==='result' && ui.current.banked>0 && ui.current.chain===1).within(70,'seconds');
export const second_run_overruns = eventually(()=>ui.current.view==='result' && ui.current.reason==='ran out of runway' && !ui.current.banked).within(100,'seconds');
export const back_to_title_with_record = eventually(()=>ui.current.view==='title' && ui.current.best>0).within(110,'seconds');
