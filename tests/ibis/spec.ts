import { actions } from "@antithesishq/bombadil";
import { key, ui } from "./cells.ts";
export * from "@antithesishq/bombadil/browser/defaults";
export * from "./properties.ts";

export const explore_heist = actions(() => {
  const u = ui.current;
  if (!u.ready || u.modal) return ["Wait"];
  if (u.mode === "play") return ["Wait", ...[65, 68, 87, 32, 83, 74, 75, 80].map(key)];
  return [u.clicks[u.mode === "menu" ? "play" : u.mode === "paused" ? "resume" : "again"] ?? "Wait"];
});
