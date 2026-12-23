import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const launcher_only_outside_gameplay = always(() => {
  const u = ui.current;
  return !['play', 'fight', 'playing', 'paused', 'fabrication', 'countdown', 'ride', 'pad', 'flight'].includes(u.state) ||
    !(u.panel || u.menu || u.results);
});
export const drawer_has_one_view_and_finger_sized_buttons = always(() => {
  const u = ui.current;
  return (!u.panel || u.board !== u.progress) && u.targets;
});
export const rank_and_sorted_top_ten_agree = always(() => {
  const { rows, rank, board, period } = ui.current;
  return !board || (['all-time', 'weekly', 'daily'].includes(period!) && rows.length <= 10 &&
    new Set(rows.map(r => r.player)).size === rows.length && rows.every((r, i) =>
      Number(r.rank) === i + 1 && Number(r.score) >= 0 && (i === 0 || Number(r.score) <= Number(rows[i - 1].score)) &&
      (r.mine === 'true') === (i + 1 === rank)));
});
export const progress_states_and_conflict_choices = always(() => {
  const u = ui.current;
  return !u.progress || (['local', 'pending', 'synced', 'conflict', 'blocked'].includes(u.save) &&
    (u.save === 'conflict' ? u.conflict && u.local.startsWith('Local: ') && u.remote.startsWith('Cloud: ') : !u.conflict));
});
export const destination_and_retention_before_opt_in = always(() => {
  const u = ui.current;
  return u.confirm !== 'Enable sync' || (u.destination.includes('Guest-') && u.info.includes('expire'));
});
export const rollback_keys_intact_and_consent_respected = always(() => !ui.current.broken);
