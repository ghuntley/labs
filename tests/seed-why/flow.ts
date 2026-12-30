import { actions, extract, eventually } from "@antithesishq/bombadil";
import { getFingerprint } from "@antithesishq/bombadil/browser";
export * from "./properties.ts";

const mode = extract(({document:d}) => d.body?.dataset.mode);
const click = extract(({document:d}) => {
  const choices = Array.from(d.querySelectorAll("#choices button"));
  const b = choices[(choices.findIndex(b => b.getAttribute("aria-pressed")==="true")+1)%4];
  if (!b) return "Wait";
  const r = b.getBoundingClientRect();
  const point = {x:r.x+r.width/2, y:r.y+r.height/2};
  return b.contains(d.elementFromPoint(point.x,point.y))
    ? {Click:{point,fingerprint:getFingerprint(b)}} : "Wait";
});
export const cycle_rights = actions(() => [click.current ?? "Wait"]);
export const reach_counterexample = eventually(() => mode.current === "both");
