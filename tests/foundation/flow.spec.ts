import { actions, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: join the live Convocation and leave; play the first
// chapter of the Chronicle; then guide a solo Galaxy: intervene, foresee a crisis
// in the projection, settle it there and reach the Second Empire.
export const play_every_mode = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.paused) return go(c.quit);
  if (u.screen === 'title') return go(u.runs === 0 ? c.live : u.runs === 1 ? c.chronicle : c.solo);
  if (u.screen === 'chronicle') {
    if (u.done) return go(c.dquit);
    if (u.view !== 'scene') return go(c.taskdo || c.taskskip);
    if (u.beat === 0 && !u.voice) return ['Wait'];
    return go(c.next || c.taskgo || c.guessgo || u.choices[0]);
  }
  if (u.runs === 1) return go(u.live && u.year > 0 && c.menu);
  if (u.ending) return ['Wait'];
  if (u.crisisBox) return go(c.crfore);
  if (u.view === 'radiant') {
    if (u.crisis >= 0) return go(u.alt && c.enact);
    return go(c['v-map']);
  }
  if (u.year < 50 && u.ins >= 55) return go(u.sel < 0 ? c.find : u.acts[0]);
  return ['Wait'];
});
export const joins_the_live_convocation = eventually(() => ui.current.live && ui.current.net.startsWith('Live')).within(30, 'seconds');
export const the_narrator_opens_the_chronicle = eventually(() => ui.current.voice.startsWith('c00.') && ui.current.lit === 1).within(45, 'seconds');
export const finishes_the_first_chapter = eventually(() => ui.current.done && ui.current.ch === 0 && ui.current.pts > 0).within(60, 'seconds');
export const faces_a_seldon_crisis = eventually(() => ui.current.crisisBox && ui.current.crisis === 0).within(80, 'seconds');
export const compares_a_what_if = eventually(() => ui.current.view === 'radiant' && ui.current.alt).within(95, 'seconds');
export const founds_the_second_empire = eventually(() => ui.current.ending && ui.current.final > 0).within(115, 'seconds');
