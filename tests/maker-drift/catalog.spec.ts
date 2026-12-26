import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const launch_from_either_index = actions(()=>[ui.current.entry || 'Wait']);
export const enters_the_desert = eventually(()=>ui.current.view==='title' && ui.current.ready).within(18,'seconds');
