import { actions } from "@antithesishq/bombadil";
import { dash, step } from "./cells.ts";
export * from "@antithesishq/bombadil/browser/defaults";
export * from "./properties.ts";

// Defaults explore sync, profile, period, room and reset controls.
export const alternate = actions(() => dash.current.state === "running" ? step() : ["Wait"]);
