// Bombadil extractor cells shared by properties.ts and the specs' action
// generators. Not re-exported from a spec (specs export only properties
// and action generators).
import { extract } from "@antithesishq/bombadil";
import { getFingerprint } from "@antithesishq/bombadil/browser";

export const state = extract((s) => s.document.body.dataset.state ?? "");
export const focused = extract((s) => s.document.activeElement?.id ?? "");

export const buttons = extract(({ document: d }) => {
  const click = (id: string) => {
    const el = d.getElementById(id);
    if (!el || !el.getClientRects().length) return "Wait";
    const r = el.getBoundingClientRect();
    const point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return el.contains(d.elementFromPoint(point.x, point.y))
      ? { Click: { point, fingerprint: getFingerprint(el) } } : "Wait";
  };
  return { pause: click("pause-btn"), motion: click("motion-pause"), resume: click("resume") };
});
