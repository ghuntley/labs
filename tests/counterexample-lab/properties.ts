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
