import { always } from "@antithesishq/bombadil";
import { ui } from "./cells.ts";

export const panels_follow_play_and_pause = always(() => {
  const u = ui.current;
  return !u.ready || (u.panels === (u.mode === "play" ? "" : u.mode) &&
    u.hud === (u.mode === "play" || u.mode === "paused"));
});
export const no_stuck_control_outside_play = always(() => ui.current.mode === "play" || !ui.current.held);
export const no_zoom_or_clipped_controls = always(() => !ui.current.ready || (ui.current.locked && ui.current.fits));
export const menu_and_pause_agree_on_motion = always(() => !ui.current.ready || ui.current.consistent);
export const valid_haul_clock_and_honk_recovery = always(() => {
  const u = ui.current;
  return !u.hud || (u.timer >= 0 && u.timer <= 70 && u.score >= 0 && u.best >= u.score &&
    (!u.honk || /^Honk [123]s$/.test(u.honk)) && (!u.carry || /\([1-4]\/4\)$/.test(u.carry)));
});
