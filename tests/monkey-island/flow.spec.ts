import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1. Plays the whole adventure with real clicks.
// [flag gained, room, spot or other item, item used, reply]
const PLAN = [
  ['mitt', 'tavern', 'mitt'], ['cake', 'tavern', 'cake'], ['gauntlet', 'docks', 'gauntlet', 'mitt'], ['sardine', 'docks', 'bait'],
  ['feather', 'docks', 'duchess', 'sardine'], ['cutlass', 'shop', 'saffron', 'gauntlet'], ['lantern', 'shop', 'saffron', '', 'fog'],
  ['lorenzo', 'tavern', 'lorenzo', 'cutlass'], ['lensset', 'point', 'glass'], ['isolde', 'point', 'isolde', 'favor'],
  ['glowcap', 'temple', 'glowcap'], ['filled', '', '+lantern', 'glowcap'], ['gate', 'temple', 'figaro', 'feather'],
  ['idol', 'temple', 'idol', 'cake'], ['wisp', 'point', 'glass', 'glowlantern'], ['boarded', 'docks', 'boat'],
  ['log', 'ship', 'logbook', 'lens'], ['biscuit', 'ship', 'grub'], ['parrot', 'ship', 'custard', 'biscuit'],
  ['chest', 'ship', 'chest', 'mitt'], ['beaten', 'ship', 'gloam', '', 'duel'], ['reclaimed', 'ship', 'dropped'], ['won', 'ship', 'gloam', 'idol'],
];
const DOOR: Record<string, string> = { tavern: 'toTavern', shop: 'toShop', point: 'toPoint', temple: 'toJungle' };

export const sail_the_whole_voyage = actions(() => {
  const u = ui.current, c = u.clicks, or = (a: any) => a || 'Wait';
  if (!u.screen) return ['Wait'];
  if (u.screen === 'title') return [or(c.play)];
  if (u.screen === 'end') return [or(c.again)];
  if (u.modal) return [or(c['m-close'])];
  const [, room, spot, item, reply] = PLAN.find(p => !u.flags.includes(p[0])) ?? [];
  if (u.choosing) return [or(u.option[u.answer] || u.option[reply] || u.option.bye || u.option[u.options[0]])];
  if (u.busy) return [c.skip || { PressKey: { code: 32 } }];
  if (!spot || !Object.keys(u.spot).length) return ['Wait'];
  if (room && room !== u.room) return [or(u.spot[u.room === 'docks' ? DOOR[room] : 'out'])];
  if (item && u.held[0] !== item) return [or(u.item[item])];
  return [or(spot[0] === '+' ? u.item[spot.slice(1)] : u.spot[spot])];
});
export const sets_sail = eventually(() => ui.current.screen === 'play').within(15, 'seconds');
export const wins_a_cutlass = eventually(() => ui.current.items.includes('cutlass')).within(40, 'seconds');
export const fights_an_insult_duel = eventually(() => ui.current.duel === 'lorenzo' && ui.current.choosing === 'defend').within(50, 'seconds');
export const becomes_champion = eventually(() => ui.current.flags.includes('isolde')).within(65, 'seconds');
export const boards_the_ghost_ship = eventually(() => ui.current.room === 'ship').within(85, 'seconds');
export const finishes_with_renown = eventually(() => ui.current.screen === 'end' && ui.current.score > 3000).within(105, 'seconds');
export const sails_again = eventually(() => ui.current.runs >= 2 && ui.current.screen === 'play' && ui.current.progress === 0).within(115, 'seconds');
