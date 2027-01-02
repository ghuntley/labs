import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('.chap[data-ch="28"]')?.scrollIntoView({ block: 'center' });
});

// Run against ?quick=1: finish the prologue with its drive, jump to chapter 28
// for two ciphers, then join the Golgotha Dig.
export const read_two_chapters_then_dig = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog) return [u.chapter28 || (u.dialog === 'dlg-chapters' ? reveal() : u.close || 'Wait')];
  if (u.screen === 'title') return [(u.runs ? c.dig : c.play) || 'Wait'];
  if (u.screen === 'paused') return [c.resume || 'Wait'];
  if (u.card && u.cardKind === 'chapter') return [(u.ch === 0 ? c.cchapters : c.cquit) || 'Wait'];
  return ['Wait'];
});
export const joins_the_live_society = eventually(() => ui.current.net.startsWith('Live')).within(30, 'seconds');
export const reads_the_first_passage = eventually(() => ui.current.talk && ui.current.ch === 0).within(30, 'seconds');
export const wins_the_drive = eventually(() => ui.current.won.includes('drive')).within(50, 'seconds');
export const finishes_the_prologue = eventually(() => ui.current.cleared >= 1).within(60, 'seconds');
export const jumps_to_another_chapter = eventually(() => ui.current.ch === 28).within(70, 'seconds');
export const breaks_the_ciphers = eventually(() => ui.current.won.includes('desk') && ui.current.cleared >= 2).within(95, 'seconds');
export const earns_in_the_dig = eventually(() => ui.current.mode === 'dig' && ui.current.score > 0).within(115, 'seconds');
