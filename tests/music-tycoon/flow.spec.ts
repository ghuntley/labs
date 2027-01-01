import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run with ?quick=34. Researches, releases, gigs, moves, hires, hypes, finishes the career and starts again.
export const a_whole_career = actions(() => {
  const u = ui.current, c = u.c;
  const go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  switch (u.modal) {
    case 'setup': return go(c.begin);
    case 'compose': return go(c.record);
    case 'stage': return go(c.go);
    case 'review': return go(c.done);
    case 'event': return go(c.opt || c.ok);
    case 'research': return go(u.lab || u.tech ? c.close : c.learn || c.close);
    case 'work': return go(c.gig || c.close);
    case 'studio': return go(u.tier ? c.close : c.move);
    case 'band': return go(u.crew > 1 ? c.close : c.hire || c.search || c.close);
    case 'finale': return go(c.again);
    case 'debt': return go(c.rescue);
    case '': break;
    default: return go(c.ok || c.resume || c.close);
  }
  if (u.screen === 'title') return go(c.start);
  if (u.over) return ['Wait'];
  if (u.sideOpen) return go(u.hypes ? c.sideClose : c.hype || c.sideClose);
  if (!u.tech && !u.lab) return go(c.research);
  if (u.job) return u.job === 'rec' ? [{ PressKey: { code: 32 } }, 'Wait'] as any : ['Wait'];
  if (!u.releases) return go(c.compose);
  if (!u.gigs) return go(c.work);
  if (!u.tier) return go(c.studio);
  if (u.crew < 2) return go(c.band);
  if (!u.hypes && c.side) return go(c.side);
  return go(c.compose);
});
const seen = (f: (u: typeof ui.current) => boolean, s: number) => eventually(() => f(ui.current)).within(s, 'seconds');
export const starts_research = seen(u => u.lab === 1 || u.tech > 0, 20);
export const reaches_the_mix = seen(u => u.stage === '2', 40);
export const gets_reviewed = seen(u => u.modal === 'review' && u.reviews === 4, 50);
export const plays_a_gig = seen(u => u.gigs > 0, 60);
export const moves_and_hires = seen(u => u.tier === 1 && u.crew === 2, 70);
export const hypes_the_scene = seen(u => u.hypes > 0, 80);
export const finishes_the_career = seen(u => u.modal === 'finale', 100);
export const starts_another_career = seen(u => u.runs > 1 && u.releases === 0 && u.tier === 0, 115);
