import { always } from "@antithesishq/bombadil";
import { page } from "./cells.ts";

export const observation_matches_program = always(() => {
  const p = page.current;
  if (!p) return true;
  const i = p.input[0];
  return p.input.length === 1 &&
    p.result === ["Mismatch detected","Same result","Mismatch preserved"][i] &&
    p.code.includes(["echo(value","echo(paint","main(value"][i]);
});

export const defects_and_mutants_stay_distinct = always(() => {
  const p = page.current;
  if (!p) return true;
  const i = p.filter[0];
  return p.filter.length === 1 && p.links === [6,2,4][i] &&
    p.badges.length === p.links &&
    p.badges.filter(s => s === "Development defect").length === (i === 2 ? 0 : 2) &&
    p.badges.filter(s => s === "Deliberate mutation").length === (i === 1 ? 0 : 4);
});

import { reader } from "./cells.ts";
export const reader_matches_recorded_outcomes = always(() => {
  const r = reader.current;
  if (!r) return true;
  const i = r.selected.indexOf("true");
  return r.selected.filter(x => x === "true").length === 1 &&
    r.size === [57,130,58,59][i] + " bytes total" &&
    r.results.join("|") === (i === 0 ? "Accepted|Accepted|Accepted" :
      i === 2 ? "Refused|Refused|Refused" : "Refused|Accepted|Refused") &&
    (i !== 3 || r.hex === "09 0a");
});
