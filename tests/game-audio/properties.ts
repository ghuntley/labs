import { always } from '@antithesishq/bombadil';
import { ui } from './cells.ts';

export const sound_controls_reachable_and_in_sync = always(() => {
  const u = ui.current;
  return !u.ready || (u.labelled && u.synced && (u.modal || (!!u.toggle && (!u.lantern || !!u.track))));
});
export const silent_river_has_no_playback_indicator = always(() => {
  const u = ui.current;
  return !u.playing || (u.music && !u.muted);
});
