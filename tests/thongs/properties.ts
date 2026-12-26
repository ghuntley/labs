import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const stage_and_controls_agree = always(() => {
  const u = ui.current;
  return !u.fx || (u.locked && u.panel === (u.state === 'play' ? '' : u.state) &&
    u.hud === (u.state === 'play' || u.state === 'paused') && (u.state !== 'play' || !!u.song));
});
export const effects_switch_reports_the_actual_setting = always(() => {
  const u = ui.current;
  return !u.fx || (u.fxPressed === String(u.fx === 'on') && u.fxText === `Stage FX: ${u.fx}`);
});
export const only_play_has_lane_calls = always(() => {
  const u = ui.current;
  return !u.fx || u.calls.length === 4 && u.calls.every(c => !c.text || u.state === 'play');
});
export const every_call_explains_its_grade = always(() => ui.current.calls.every(({ grade, text }) => {
  if (!text) return true;
  if (grade === 'good') return /^GOOD\n(\d+) ms (early|late)$/.test(text) && Number.parseInt(text.slice(5)) >= 50 && Number.parseInt(text.slice(5)) <= 110;
  if (grade === 'stray') return ['OFF BEAT', 'EARLY', 'LATE'].includes(text);
  return { perfect: 'PERFECT', miss: 'MISS', held: 'HELD!', drop: 'DROPPED' }[grade!] === text;
}));
export const score_stays_publishable_and_freezes_at_results = always(() => {
  const u = ui.current;
  return Number.isSafeInteger(u.score) && u.score >= 0 && u.score <= 100000 &&
    Number.isInteger(u.combo) && u.combo >= 0 && (u.state !== 'results' || u.score === u.resultPoints);
});
