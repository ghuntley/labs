import { actions, eventually, extract } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?go=dungen&solo&q=min in a small window: raise the graphics quality in a dungeon,
// see carved stone and the light and lens effects, turn depth of field off, and come back down.
const memo = extract(({ document: d, window: w }) => {
  const m = ((w as any).__look ||= { low: false, rich: false, sharp: false, down: false });
  const g = d.getElementById('scene')?.dataset ?? {}, fx = g.fx ?? '', settled = d.body?.dataset.loading === '0';
  if (settled && g.tier === 'low' && g.relief === 'pom' && /ao/.test(fx) && /bloom/.test(fx)) m.low = true;
  if (settled && g.tier === 'medium' && g.relief === 'cut' && /contact/.test(fx) && /dof/.test(fx) && Number(g.clutter) > 0 && Number(g.decals) > 0) m.rich = true;
  if (m.rich && g.tier === 'medium' && g.dof === '0' && /ao/.test(fx) && !/dof/.test(fx)) m.sharp = true;
  if (m.sharp && settled && g.tier === 'min' && !fx && !g.relief) m.down = true;
  return { ...m, open: !!d.getElementById('o-q') };
});
const press = registerCustomAction('press', async (d, _w, id: string) => { d.getElementById(id)?.click(); });
const option = registerCustomAction('setOption', async (d, _w, kv: string) => {
  const [id, v] = kv.split('='), e = d.getElementById(id) as HTMLInputElement; e.value = v; e.dispatchEvent(new Event(e.tagName === 'SELECT' ? 'change' : 'input'));
});
const set = (id: string, v: string) => option(`${id}=${v}`);
export const change_the_look = actions(() => {
  const u = ui.current, m = memo.current, g = u.gfx;
  if (!u.ready || u.loading || m.down) return ['Wait'];
  if (u.screen === 'play') return [press('b-pause')];
  if (u.screen !== 'paused') return ['Wait'];
  if (!m.open) return [press('settings2')];
  if (!m.low) return [g.tier === 'low' ? 'Wait' : set('o-q', 'low')];
  if (!m.rich) return [g.tier === 'medium' ? 'Wait' : set('o-q', 'medium')];
  if (!m.sharp) return [g.dof === 0 ? 'Wait' : set('o-dof', '0')];
  return [g.tier === 'min' ? 'Wait' : set('o-q', 'min')];
});
export const low_quality_adds_relief_and_bloom = eventually(() => memo.current.low).within(25, 'seconds');
export const medium_quality_carves_stone_and_lights_it = eventually(() => memo.current.rich).within(40, 'seconds');
export const depth_of_field_turns_off = eventually(() => memo.current.sharp).within(48, 'seconds');
export const minimal_quality_drops_the_effects = eventually(() => memo.current.down).within(55, 'seconds');
