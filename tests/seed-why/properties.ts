import { always, extract } from "@antithesishq/bombadil";

const correct = extract(({document:d}) => {
  const mode = d.body?.dataset.mode;
  if (!mode) return true;
  const s = mode === "sydney" || mode === "both";
  const m = mode === "melbourne" || mode === "both";
  const status = (held:boolean) => held ? "Confirmed" : "Pending";
  return d.querySelectorAll("#choices [aria-pressed=true]").length === 1
    && d.querySelector("#choices [aria-pressed=true]")?.getAttribute("data-mode") === mode
    && d.querySelector("#sResult")?.textContent === status(s)
    && d.querySelector("#mResult")?.textContent === status(m)
    && d.querySelector("#decision")?.textContent?.includes(status(m))
    && d.querySelector("#verdict")?.textContent?.includes("Violation") === (s && m);
});
export const trace_matches_rights = always(() => !!correct.current);
