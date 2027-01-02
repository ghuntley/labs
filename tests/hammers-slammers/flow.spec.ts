import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?quick=1: take a contract and fight one month, choose The Kanturk War,
// make its choice and finish it, then carry on into the next chapter and leave.
const reveal = registerCustomAction('revealChapter', async d => {
  d.querySelector('#chlist [data-ch="30"]')?.scrollIntoView({ block: 'center' });
});
export const contract_then_chapter = actions(() => {
  const u = ui.current, c = u.clicks;
  if (!u.ready || u.loading) return ['Wait'];
  if (u.dialog === 'dlg-con') return [(u.runs === 0 ? c.congo || c.offer : u.close) || 'Wait'];
  if (u.dialog) return [c.ch30 || (u.dialog === 'dlg-ch' ? reveal() : u.close) || 'Wait'];
  if (u.screen === 'title') return [(u.runs === 0 ? c.contracts : u.runs === 1 ? c.chapters : undefined) || 'Wait'];
  if (u.screen === 'paused') return [c.quit || 'Wait'];
  if (u.screen === 'result') return [(u.runs === 1 ? c.resq : c.resgo) || 'Wait'];
  if (u.mode === 'choice') return [c.option || 'Wait'];
  if (u.ch === 31 && u.mode === 'fight') return [c.pausebtn || 'Wait'];
  return ['Wait'];
});
export const contract_month_is_fought = eventually(() => ui.current.screen === 'result' && ui.current.runs === 1 && ui.current.mode === 'contract').within(45, 'seconds');
export const chosen_chapter_offers_its_choice = eventually(() => ui.current.ch === 30 && (ui.current.mode === 'choice' || ui.current.mode === 'fight')).within(60, 'seconds');
export const chapter_is_finished = eventually(() => ui.current.screen === 'result' && ui.current.ch === 30 && ui.current.resk === 'Mission complete').within(95, 'seconds');
export const next_chapter_follows = eventually(() => ui.current.ch === 31 && ui.current.mode === 'fight').within(110, 'seconds');
export const returns_to_the_menu = eventually(() => ui.current.runs === 2 && ui.current.screen === 'title').within(118, 'seconds');
