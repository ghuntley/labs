import { actions, eventually } from "@antithesishq/bombadil";
import { key, ui } from "./cells.ts";
export * from "./properties.ts";

// Honk, pause during recovery, reduce motion, practise in the fig tree, let
// the full day expire, then retry. No test-only clock or access to game state.
export const finish_a_day = actions(() => {
  const u = ui.current;
  if (!u.ready || u.modal) return ["Wait"];
  if (u.mode === "menu") return [u.clicks.play];
  if (u.mode === "paused") return [u.reduced ? u.clicks.resume : u.clicks["pause-reduce"]];
  if (u.mode === "over") return [u.clicks.again];
  if (u.result) return ["Wait"];
  if (!u.reduced) return [u.honk ? u.clicks["pause-btn"] : key(75)];
  if (u.timer > 67) return [key(32), key(74), "Wait"];
  return ["Wait"];
});
export const pause_during_honk = eventually(() => ui.current.mode === "paused" && !!ui.current.honk).within(12, "seconds");
export const resumed_with_reduced_motion = eventually(() => {
  const u = ui.current;
  return u.mode === "play" && u.reduced && u.timer < 67 && !u.honk;
}).within(22, "seconds");
export const real_quota_expiry = eventually(() => ui.current.mode === "over" && !!ui.current.result).within(100, "seconds");
export const clean_retry = eventually(() => {
  const u = ui.current;
  return u.mode === "play" && !!u.result && u.timer === 70 && u.reduced && !u.honk && !u.held &&
    u.score === 0 && !u.carry && u.lives === "🪶🪶🪶";
}).within(108, "seconds");
