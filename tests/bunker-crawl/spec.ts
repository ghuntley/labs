import { actions } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from '@antithesishq/bombadil/browser/defaults';
export * from './properties.ts';

const key = (code: number) => ({ PressKey: { code } });

export const wander_the_bunker = actions(() => {
  const u = ui.current, c = (id: string) => u.clicks[id] || 'Wait';
  if (u.dialog) return [u.close || key(27), ...u.options, 'Wait'];
  if (u.sheet) return [...u.options, ...u.tabs, c('autoBuild'), c('learn'), c('equip'), c('sheetClose'), c('sheetClose')];
  switch (u.screen) {
    case 'title': return [c('play'), c('play'), c('play'), c('quick'), c('coop'), c('newHero'), c('settings'), c('help')];
    case 'create': return [c('createGo'), c('createGo'), c('createNext'), c('reroll'), ...u.options, ...u.tabs];
    case 'camp': return [c('descend'), c('descend'), c('plan'), c('campCoop'), c('campBack'), ...u.options];
    case 'play': return [...[87, 65, 83, 68, 74, 49, 50, 32, 81, 69, 77].map(key), c('ab0'), c('openGear'), c('openSkills'), c('pause'), 'Wait', 'Wait', 'Wait'];
    case 'paused': return [c('resume'), c('resume'), c('pauseSheet'), c('quit')];
    case 'dead': return [c('respawn'), c('giveUp')];
    case 'result': return [c('again'), c('resSheet'), c('home')];
  }
  return ['Wait'];
});
