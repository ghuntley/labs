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

import { quote } from "./cells.ts";
export const quote_matches_independent_fixture = always(() => {
  const q = quote.current;
  if (!q) return true;
  const i = q.selected.indexOf("true");
  const one = "tea × 1|300|300|Match";
  const two = i === 0 ? one : i === 3 ? "tea × 2|600|600|Match" : "tea × 2|600|300|Wrong";
  const expected = i < 2 ? ["mug × 1|800|800|Match",one,"bag × 3|300|300|Match",two] : [one,two];
  return q.selected.filter(x => x === "true").length === 1 &&
    q.rows.join(",") === expected.join(",") &&
    q.key?.includes("quantity") === (i === 3) &&
    q.summary === "18 of 81 pairs failed with the mutation. 0 failed after the repair.";
});
