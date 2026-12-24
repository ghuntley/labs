import { actions, always, eventually } from '@antithesishq/bombadil';
import { ui } from './cells.ts';
export * from './properties.ts';

// Real, visible buttons only. Catch the chip founders, deliberately finance a
// loser round, then look up the FBI and rescue the week on the last check.
export const audit_week_51 = actions(() => {
  const u = ui.current;
  const click = (id: string) => [u.clicks[id] ?? 'Wait'];
  if (u.dialog) return click('close');
  if (u.screen === 'title') return click('play');
  if (u.week !== 51) return ['Wait'];
  if (u.screen === 'verdict') return click('next');
  if (u.screen === 'ledger') return click('advance');
  if (u.screen !== 'review') return ['Wait'];
  if (u.reviewed === 0) {
    if (u.interrogated) return click('pass');
    if (u.inspecting !== 'search') return click('inspect');
    if (!u.picked) return click('stage');
    return click(u.docs.includes('memo') ? 'r1' : 'doc2');
  }
  if (u.reviewed === 1) return click('wire');
  if (!u.docs.includes('dossier')) return click('doc1');
  return click(u.hasChecks ? 'wire' : 'dossier2');
});
export const founders_give_evidence = eventually(() => ui.current.pitch.includes('26 chips')).within(20, 'seconds');
export const loser_round_prints_a_citation = eventually(() => ui.current.citation && ui.current.slip.includes('loser round')).within(30, 'seconds');
export const bureau_wins_the_check = eventually(() => ui.current.reply === 'If they’re in, I’m in.').within(40, 'seconds');
export const end_of_week_is_reached = eventually(() => ui.current.screen === 'ledger').within(50, 'seconds');
export const week_51_is_reconciled_in_full = always(() => {
  const u = ui.current;
  return u.screen !== 'ledger' || (u.citations === 1 && u.wired === 2 && u.net === 500 && u.advance === 'Next week');
});
export const new_memo_arrives = eventually(() => ui.current.week === 52 && ui.current.memoRules === 2 && ui.current.reviewed === 0).within(60, 'seconds');
