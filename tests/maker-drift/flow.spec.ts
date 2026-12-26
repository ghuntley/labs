import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Follow the thumpers, dive after the first pickup, then ride straight to a
// cutoff or the Shield Wall. See both a rival KO and our own respawn.
export const ride_breach_respawn_and_bank = actions(()=>{
  const u=ui.current, tap=(id:string)=>[u.clicks[id] ?? 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.width>720) return [{SetViewport:{width:640,height:400}}];
  if (u.guide) return tap(u.reduced?'close':'motion');
  if (u.modal) return ['Wait'];
  if (u.view==='title') return u.result ? ['Wait'] : tap(u.reduced?'play':'help');
  if (u.view==='paused') return tap('end');
  if (u.view==='result') return tap('home');
  if (u.score<25 || u.phase==='down') return ['Wait'];
  if (!u.rises) return u.phase==='ride' ? tap('dive') : ['Wait'];
  // The first diamond can refill an opening tap before the next sample.
  // Surge after breaching and change camera once we see the burn.
  if (u.camera==='chase') return tap(u.charge<100?'camera':'surge');
  if (u.kills>0 && u.life>0 && u.phase==='ride') return tap('pause');
  return ['Wait'];
});
export const can_tap_surge_with_motion_off = eventually(()=>ui.current.reduced && ui.current.charge<100).within(30,'seconds');
export const grows_on_spice = eventually(()=>ui.current.view==='hud' && ui.current.length>65).within(35,'seconds');
export const breaches_and_switches_to_high_view = eventually(()=>ui.current.rises>0 && ui.current.camera==='high').within(50,'seconds');
export const can_trap_a_rival_on_the_opening_run = eventually(()=>ui.current.kills>0 && ui.current.score>=200).within(86,'seconds');
export const comes_back_after_a_knockout = eventually(()=>ui.current.life>0 && ui.current.phase==='ride').within(86,'seconds');
export const pause_can_bank_the_score = eventually(()=>parseInt(ui.current.result)>=25).within(96,'seconds');
export const back_at_the_menu = eventually(()=>!!ui.current.result && ui.current.view==='title').within(105,'seconds');
