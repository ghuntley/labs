import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const follow_wingline = actions(()=>[ui.current.entry || 'Wait']);
export const opens_title = eventually(()=>ui.current.ready && ui.current.view==='title').within(19,'seconds');
