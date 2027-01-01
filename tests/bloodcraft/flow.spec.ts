import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?demo=path. Hand in a hunt, take the next quest, infuse gear,
// gather a party, seal a pact, strike the effigy, then leave for the title.
const key = (code: number) => ({ PressKey: { code } });
export const heroes_errand = actions(() => {
  const u = ui.current, b = u.b;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return ['Wait'];
  if (u.screen === 'paused') return [b.quit || 'Wait'];
  if (u.turned < 1 || u.accepted < 1) return [u.dialog ? b.dlgOk || key(69) : key(69)];
  if (u.infused < 1) return [u.panel === 'char' ? b.inf1 || 'Wait' : key(67)];
  if (u.party < 4) return [u.panel === 'party' ? b.muster || 'Wait' : key(80)];
  if (u.panel) return [u.close || key(27)];
  if (u.pacts < 1) return [key(82)];
  if (u.casts < 1) return [u.target < 0 ? key(9) : key(49), 'Wait'];
  if (u.dodges < 1) return [key(16)];
  return [b.btnPause || 'Wait'];
});
export const quest_turned_in_and_levelled = eventually(() => ui.current.turned >= 1 && ui.current.lvl >= 4).within(40, 'seconds');
export const gear_infused = eventually(() => ui.current.infused >= 1).within(60, 'seconds');
export const pact_sealed_with_party = eventually(() => ui.current.party === 4 && ui.current.pacts >= 1).within(80, 'seconds');
export const spell_cast = eventually(() => ui.current.casts >= 1).within(100, 'seconds');
export const returned_to_title = eventually(() => ui.current.casts >= 1 && ui.current.screen === 'title').within(115, 'seconds');
