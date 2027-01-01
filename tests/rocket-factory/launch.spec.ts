// Run on /games/rocket-factory/?demo=4&near=1&turbo=10
// Finishes the last deliveries, watches a full launch, skips the replay and keeps building.
import { actions, eventually, extract } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

const seen = extract(({ window: w }) => {
  const m = ((w as any).__flow ||= { shows: 0, prev: '', orbit: false });
  const s = w.document.body?.dataset.screen ?? '';
  if (s === 'launch' && m.prev !== 'launch') m.shows++;
  if (s === 'launch' && w.document.getElementById('caption')?.className === 'final') m.orbit = true;
  m.prev = s;
  return { shows: m.shows, orbit: m.orbit };
});

export const finish_and_fly = actions(() => {
  const u = ui.current, b = u.b, n = seen.current.shows;
  if (u.screen === 'launch') return [n > 1 ? b.skip || 'Wait' : 'Wait'];
  if (u.screen === 'results') return [(n > 1 ? b.keep : b.replay) || 'Wait'];
  if (u.screen === 'play' && u.ready && !n) return [b.launch || 'Wait'];
  return ['Wait'];
});
export const reaches_orbit_unskipped = eventually(() => seen.current.orbit).within(90, 'seconds');
export const rocket_becomes_ready = eventually(() => ui.current.ready === 1 || ui.current.screen === 'launch').within(60, 'seconds');
export const launch_sequence_plays = eventually(() => ui.current.screen === 'launch' || ui.current.screen === 'results').within(75, 'seconds');
export const mission_report_shows = eventually(() => ui.current.screen === 'results' && ui.current.stats === 4).within(100, 'seconds');
export const free_play_continues = eventually(() => ui.current.screen === 'play' && ui.current.launches === 1 && ui.current.phase === 5).within(112, 'seconds');
