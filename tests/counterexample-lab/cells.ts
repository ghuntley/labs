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
  const buttons = Array.from(d.querySelectorAll("#trials button, #cases button, .filters button"));
  const pressed = (i: number) => buttons[i]?.getAttribute("aria-pressed") === "true";
  // Exercise every observation, then restore the initial inputs and repeat.
  const i = pressed(9) ? (!pressed(4) ? 4 : !pressed(1) ? 1 : 7)
    : pressed(8) ? 9 : pressed(6) ? 8 : pressed(5) ? 6
    : pressed(1) ? 2 : pressed(2) ? 3 : pressed(3) ? 0 : 5;
  const el = buttons[i];
  if (!el) return "Wait";
  const r = el.getBoundingClientRect();
  const point = {x:r.x+r.width/2, y:r.y+r.height/2};
  return el.contains(d.elementFromPoint(point.x,point.y))
    ? {Click:{point, fingerprint:getFingerprint(el)}} : "Wait";
});

export const quote = extract(({document: d}) => {
  if (!d.querySelector("#trials")) return null;
  return {
    selected: Array.from(d.querySelectorAll("#trials button")).map(b => b.getAttribute("aria-pressed")),
    rows: Array.from(d.querySelectorAll("#quotes tr"), tr => Array.from(tr.querySelectorAll("td"), td => td.textContent).join("|")),
    summary: d.querySelector("#counts")?.textContent,
    key: d.querySelector("#key")?.textContent,
  };
});
