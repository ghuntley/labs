import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// No random pauses: take the trimmed glide and let the reserve chute open.
export const exit_to_touchdown = actions(()=>{
  const u=ui.current;
  if(!u.ready || u.modal) return ['Wait'];
  if(u.width>700) return [{SetViewport:{width:660,height:400}}];
  if(u.view==='title' && !u.result) return [u.clicks.play || 'Wait'];
  if(u.view==='paused') return [u.clicks.resume || 'Wait'];
  if(u.view==='result') return [u.clicks.home || 'Wait'];
  return ['Wait'];
});
export const trimmed_opening_pass = eventually(()=>ui.current.passed>0 && ui.current.score>=300).within(24,'seconds');
export const reserve_canopy_opens = eventually(()=>ui.current.phase==='chute').within(94,'seconds');
export const reaches_barge = eventually(()=>ui.current.landing.startsWith('On target') && parseInt(ui.current.result)>1800).within(109,'seconds');
export const returns_to_menu = eventually(()=>ui.current.view==='title' && !!ui.current.result).within(115,'seconds');
