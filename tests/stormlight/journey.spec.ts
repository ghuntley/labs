import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=full&bot=1&voice=1&ch=wok-003: the scripted player walks
// Shallan's road and then a string of full-length objectives borrowed from
// other chapters, so that each kind of journey is played in one run.
const tour = registerCustomAction('tourObjectives', async (_d, w) => {
  const s = (w as any).stormlight, m = s.m; if (s.touring) return; s.touring = true;
  const picks: [string, number][] = [['wor-i9', 5], ['wok-036', 2], ['ob-113', 1], ['wok-023', 2], ['wok-001', 1], ['ob-048', 0], ['wor-056', 5]];
  const more: any[] = [];
  for (const [id, k] of picks) {
    const ch = await s.chapter(s.C.at[id]), b = ch.beats[k];
    for (const c of ch.cast) m.cast[c.name] ||= c;
    more.push({ ...b, n: k, pov: b.pov || ch.pov, env: b.env || ch.env, mood: b.mood || ch.mood, lines: [], after: [] });
  }
  m.beats.splice(3, m.beats.length, ...more);
  delete _d.getElementById('hud')!.dataset.ch; // stale until the next frame reports the new list
  s.hud.mount(m); while (m.i < 2) m.skip();
  // more to say than the walk allows, however slowly it is walked
  for (let i = 0; i < 12; i++) for (const [w, t] of m.beat.lines) s.hud.sub(w, t, 0, true);
});

export const tour_the_road = actions(() => {
  const u = ui.current;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.screen === 'intro') return [u.clicks['i-go'] || 'Wait'];
  if (u.screen === 'play' && u.live && u.beats === 5) return [tour()];
  return ['Wait'];
});
export const narration_is_carried_over = eventually(() => ui.current.carried > 0).within(60, 'seconds');
export const reaches_an_escape = eventually(() => ui.current.beat >= 3 && ui.current.beats === 10).within(60, 'seconds');
export const reaches_a_chase = eventually(() => ui.current.beat >= 5).within(110, 'seconds');
