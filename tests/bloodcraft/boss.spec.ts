import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?demo=boss: the autopilot finishes the last phase of the fight.
export const watch = actions(() => ['Wait']);
export const valdris_falls = eventually(() => ui.current.kills >= 1 && !ui.current.boss).within(80, 'seconds');
export const spoils_collected = eventually(() => ui.current.looted >= 1 || ui.current.kills >= 1 && ui.current.ichor > 240).within(85, 'seconds');
