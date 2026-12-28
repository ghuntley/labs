import { extract } from "@antithesishq/bombadil";
import { getFingerprint } from "@antithesishq/bombadil/browser";

export const page = extract(({document: d}) => {
  if (!d.querySelector("#records")) return null;
  const selected = (group: string) => Array.from(d.querySelectorAll(group + " button"))
    .map((b,i) => b.getAttribute("aria-pressed") === "true" ? i : -1)
    .filter(i => i >= 0);
  return {
    input: selected("#cases"),
    filter: selected(".filters"),
    result: d.querySelector("#verdict")?.textContent,
    code: d.querySelector("#code")?.textContent ?? "",
    badges: Array.from(d.querySelectorAll("#records summary .badge"), e => e.textContent),
    links: d.querySelectorAll("#records a[href^='evidence/']").length,
  };
});

export const next = extract(({document: d}) => {
  const buttons = Array.from(d.querySelectorAll("#cases button, .filters button"));
  const active = buttons.findIndex(b => b.getAttribute("aria-pressed") === "true");
  const group = active === 2 ? buttons.slice(3) : buttons.slice(0,3);
  const index = group.findIndex(b => b.getAttribute("aria-pressed") === "true");
  const el = active === 0 && buttons[5]?.getAttribute("aria-pressed") === "true"
    ? buttons[3] : active === 2 && index === 2 ? buttons[0] : group[(index+1)%3];
  if (!el) return "Wait";
  const r = el.getBoundingClientRect();
  const point = {x:r.x+r.width/2, y:r.y+r.height/2};
  return el.contains(d.elementFromPoint(point.x,point.y))
    ? {Click:{point, fingerprint:getFingerprint(el)}} : "Wait";
});
