import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

export const fly_the_train = actions(()=>{
  const u=ui.current;
  if (u.modal || !u.ready) return ['Wait'];
  const keys=u.view==='hud'?[37,38,39,40,65,68,87,83,16,17,32,67,82,27]:[];
  return ['Wait',...Object.values(u.clicks),...keys.map(code=>({PressKey:{code}}))];
});
