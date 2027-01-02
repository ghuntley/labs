import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

// Run against ?debug&q=min&auto=0: play each of the seven set pieces to its end.
// Moves that take timing or patience are hurried along; the rest are real clicks.
const open = registerCustomAction('open', async (_d, w: any, n: number) => {
  const id = ['plan', 'logic', 'balance', 'curse', 'gold', 'record', 'embargo'][n], F = w.FND;
  const is = (b: any) => b.task?.kind === 'play' && b.task.args[0] === id, ch = F.book.chapters.find((c: any) => c.beats.some(is));
  F.T.trialEndSec = 0.3; F.T.balanceLullSec = 0.3;
  F.play(ch.i, ch.beats.findIndex(is)); F.story.endCard();
  w.sessionStorage.setItem('fnd-laps', String(n + 1));
});
const hurry = registerCustomAction('hurry', async (_d, w: any) => { const U = w.FND.story.trial; if (U.on) U.autoplay(8); });

export const play_every_set_piece = actions(() => {
  const u = ui.current, c = u.clicks, go = (a: any) => [a || 'Wait'];
  if (!u.ready) return ['Wait'];
  if (u.dialog) return go(u.close);
  if (u.paused) return go(c.resume);
  if (u.screen === 'title') return [open(0)];
  if (u.piece) {
    if (u.taskState === 'done') return go(c.taskdo);
    if (u.phase === 'won') return ['Wait'];
    if (u.move) return [u.move];
    if (['logic', 'balance', 'record'].includes(u.piece)) return ['Wait'];
    return [hurry()];
  }
  if (u.task === 'done') return u.laps < 7 ? [open(u.laps)] : ['Wait'];
  return go(c.taskgo || u.choices[0]);
});
export const charts_the_plan = eventually(() => ui.current.piece === 'plan' && ui.current.taskState === 'done').within(30, 'seconds');
export const prunes_the_treaty = eventually(() => ui.current.piece === 'logic' && ui.current.taskState === 'done').within(45, 'seconds');
export const balances_the_kingdoms = eventually(() => ui.current.piece === 'balance' && ui.current.taskState === 'done').within(65, 'seconds');
export const curses_the_flagship = eventually(() => ui.current.piece === 'curse' && ui.current.taskState === 'done').within(80, 'seconds');
export const turns_iron_to_gold = eventually(() => ui.current.piece === 'gold' && ui.current.stage === 'dio' && ui.current.taskState === 'done').within(95, 'seconds');
export const finds_the_mark = eventually(() => ui.current.piece === 'record' && ui.current.stage === 'dio' && ui.current.taskState === 'done').within(105, 'seconds');
export const holds_the_embargo = eventually(() => ui.current.laps === 7 && ui.current.task === 'done' && ui.current.view === 'scene' && ui.current.canGo).within(115, 'seconds');
