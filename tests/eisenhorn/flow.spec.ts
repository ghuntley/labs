import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1&ch=x04: drive, investigate, fight and interrogate through one
// chapter, close it, then carry on into the next chapter's pursuit and deduction.
export const follow_the_chronicle = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.close || 'Wait'];
  if (u.screen === 'title') return [c.play || 'Wait'];
  if (u.screen === 'card') return [c.cgo || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.screen === 'summary') return [c.perk || c.sgo || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_conclave = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const drives_the_speeder = eventually(() => ui.current.ch === 4 && ui.current.mode === 'ride').within(30, 'seconds');
export const gathers_evidence = eventually(() => ui.current.ch === 4 && ui.current.found > 0).within(45, 'seconds');
export const fights_in_the_manor = eventually(() => ui.current.ch === 4 && ui.current.mode === 'combat').within(60, 'seconds');
export const questions_a_suspect = eventually(() => ui.current.ch === 4 && ui.current.ui === 'probe').within(75, 'seconds');
export const closes_the_chapter = eventually(() => ui.current.screen === 'summary' && ui.current.kind === 'won' && ui.current.final > 500).within(90, 'seconds');
export const deduces_in_the_next_chapter = eventually(() => ui.current.ch === 5 && ui.current.ui === 'deduce').within(115, 'seconds');
