import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const both_indexes_list_the_game_once = always(() => ui.current.listed);
export const only_one_surface = always(() => {
  const u = ui.current;
  return !u.screen || u.views === (['review', 'verdict'].includes(u.screen) ? 'desk' : u.screen);
});
export const zoom_locked_and_controls_touch_sized = always(() => !ui.current.screen || ui.current.locked && ui.current.targets);
export const reduced_motion_stops_all_paper_and_stamp_motion = always(() => {
  const u = ui.current;
  return !u.screen || (u.reduced === u.motionPressed && (!u.reduced || !u.animating));
});
export const both_modes_available_immediately = always(() => {
  const u = ui.current;
  return u.screen !== 'title' || u.dialog || !!(u.clicks.play && u.clicks.endless);
});
export const balanced_books = always(() => {
  const u = ui.current;
  return !u.screen || u.screen === 'title' || (u.week >= 51 && u.week <= 55 && u.count === u.week - 48 &&
    u.reviewed >= 0 && u.reviewed <= u.count && u.wired >= 0 && u.wired <= u.reviewed &&
    u.correct >= 0 && u.citations >= 0 && u.correct + u.citations === u.reviewed && u.streak >= 0 &&
    u.net % 250 === 0 && u.net >= -750 * u.reviewed - 250 && u.net <= 20000);
});
export const review_always_has_paperwork_and_two_possible_verdicts = always(() => {
  const u = ui.current;
  if (u.screen !== 'review') return true;
  return !u.stamped && u.tools && !u.next && u.reviewed < u.count && !!u.pitch && !!u.reply && !!u.deck &&
    [1, 3].includes(u.docs.length) && u.selected === 1 && u.pages === (u.week === 51 ? 2 : 3) &&
    [2, 3].includes(u.memoRules) && (u.dialog || !!(u.clicks.pass && u.clicks.wire && u.clicks.inspect));
});
export const two_pieces_of_evidence_to_interrogate = always(() => {
  const u = ui.current;
  if (u.screen !== 'review') return true;
  return (u.inspecting === 'found' ? u.picked === 2 && /Discrepancy|FBI verified/.test(u.tip) :
    u.inspecting === 'search' ? [0, 1].includes(u.picked) : u.picked === 0) && u.interrogated >= 0 && u.interrogated <= 12;
});
export const evidence_has_a_way_back_even_when_the_field_is_hidden = always(() => {
  const u = ui.current;
  if (u.screen !== 'review') return true;
  return u.picked === 0 ? !u.pinnedDocs && !u.pinnedPages :
    u.pinnedDocs > 0 && u.pinnedDocs <= u.picked && u.pinnedPages <= u.picked &&
    (u.week === 51 || u.pinnedPages >= u.pinnedDocs);
});
export const verdict_shows_the_final_amount_without_waiting_for_print = always(() => {
  const u = ui.current;
  return u.screen !== 'verdict' || (!!u.payout && u.tip.includes(u.payout) && u.tip.startsWith(u.citation ? 'Citation' : 'Correct'));
});
export const ink_is_final_and_citations_are_fined = always(() => {
  const u = ui.current;
  if (u.screen !== 'verdict') return true;
  return u.stamped && !u.tools && u.next && u.reviewed > 0 && /Wired|Passed/.test(u.mark) &&
    (u.citation ? u.citations > 0 && u.slip.includes('$750') : u.slip.includes('receipt'));
});
export const ledger_reconciles_and_never_advances_a_failed_week = always(() => {
  const u = ui.current;
  if (u.screen !== 'ledger') return true;
  const amount = Number(u.total.replace(/[$,]/g, '').replace('−', '-'));
  return u.count === u.reviewed && u.net === amount && u.statement.includes(`Citation fines (${u.citations})`) &&
    u.advance === (u.endless ? 'Next batch' : u.correct * 2 <= u.count ? 'Retry week' : u.week === 55 ? 'Endless Deal Flow' : 'Next week');
});
export const leaderboard_periods_do_not_mix_weeks_or_endless = always(() => {
  const u = ui.current;
  return !u.screen || !u.categories.length || u.categories.join() === 'week-51-v1,week-52-v1,week-53-v1,week-54-v1,week-55-v1,streak-v1';
});
