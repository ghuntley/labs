import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Fly with effects off. An early tap must get feedback, not open the chute.
export const exit_to_touchdown = actions(()=>{
  const u=ui.current;
  if(!u.ready) return ['Wait'];
  if(u.width>700) return [{SetViewport:{width:660,height:400}}];
  if(u.guide) return [(u.reduced ? u.clicks.close : u.clicks.motion) || 'Wait'];
  if(u.modal) return ['Wait'];
  if(u.view==='title' && !u.result) return [(u.reduced ? u.clicks.play : u.clicks.help) || 'Wait'];
  if(u.view==='hud' && !u.passed && !u.prompt) return [u.clicks.pull || {PressKey:{code:32}}];
  if(u.view==='paused') return [u.clicks.resume || 'Wait'];
  if(u.view==='result') return [u.clicks.home || 'Wait'];
  return ['Wait'];
});
export const early_pull_explained = eventually(()=>ui.current.reduced && ui.current.prompt==='Chute unlocks after gate 18').within(22,'seconds');
export const trimmed_opening_pass = eventually(()=>ui.current.passed>0 && ui.current.score>=300).within(24,'seconds');
export const reserve_canopy_opens = eventually(()=>ui.current.phase==='chute').within(94,'seconds');
export const reaches_barge = eventually(()=>ui.current.landing.startsWith('On target') && parseInt(ui.current.result)>1800).within(109,'seconds');
export const returns_to_menu = eventually(()=>ui.current.view==='title' && !!ui.current.result).within(115,'seconds');
