import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';
export const visit_total_fire_ban = actions(() => [ui.current.entry || ui.current.clicks.play || 'Wait']);
export const opens_on_a_playable_district = eventually(
  () => ui.current.listed && (ui.current.title || ui.current.screen === 'play')
).within(20, 'seconds');
