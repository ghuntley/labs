import { actions, eventually } from '@antithesishq/bombadil';
import { registerCustomAction } from '@antithesishq/bombadil/browser';
import { ui } from './cells.ts';
export * from './properties.ts';

const correct = registerCustomAction('stampCorrect', async (_d, w) => {
  (w as unknown as { __HOLD__: { stampCorrect(): void } }).__HOLD__.stampCorrect();
});
const waitOpen = registerCustomAction('waitOpen', async (_d, w) => {
  const hold = (w as unknown as { __HOLD__: { state(): { phase: string } | null; step(s: number): void } }).__HOLD__;
  for (let i = 0; i < 90; i++) {
    const state = hold.state();
    if (!state || state.phase === 'open' || state.phase === 'done') break;
    hold.step(1 / 30);
  }
});

export const open_check_and_stamp_the_file = actions(() => {
  const u = ui.current;
  if (!u.ready) return ['Wait'];
  if (u.screen === 'title') return [u.play ?? 'Wait'];
  if (u.screen === 'result') return [u.again ?? 'Wait'];
  if (u.screen === 'play') return [waitOpen(null), u.check ?? 'Wait', correct(null), 'Wait'];
  return ['Wait'];
});
export const starts_a_desk = eventually(() => ui.current.screen === 'play' && ui.current.claim.length > 10).within(12, 'seconds');
export const scores_a_correct_stamp = eventually(() => ui.current.score >= 100).within(25, 'seconds');
export const finishes_or_marks_the_file = eventually(() => ui.current.screen === 'result' || ui.current.health < 3 || ui.current.score >= 400).within(90, 'seconds');
