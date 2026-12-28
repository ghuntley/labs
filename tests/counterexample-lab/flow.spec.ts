// Use --height 7300 to bring all groups into view.
import { actions } from "@antithesishq/bombadil";
import { next } from "./cells.ts";
export * from "./properties.ts";
export const cycle = actions(() => [next.current]);
