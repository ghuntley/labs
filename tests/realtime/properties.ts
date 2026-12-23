import { always } from "@antithesishq/bombadil";
import { dash } from "./cells.ts";

export const bounded_steps_and_levels = always(() => {
  const { level, steps, state } = dash.current;
  return !state || (Number.isInteger(level) && level >= 1 && level <= 5 && Number.isInteger(steps) && steps >= 0 && steps <= 100);
});
export const distinct_seats_and_no_solo_start = always(() => {
  const { lobby, canStart } = dash.current;
  return (!canStart || lobby.length >= 2) && lobby.length <= 4 && new Set(lobby.map(m => m.id)).size === lobby.length;
});
export const sorted_unique_rows_and_consistent_own_rank = always(() => {
  const { rows, rank, player } = dash.current;
  return new Set(rows.map(r => r.id)).size === rows.length && rows.every((r, i) =>
    Number(r.rank) === i + 1 && (!i || Number(r.score) <= Number(rows[i - 1].score)) &&
    (r.id === player) === (i + 1 === rank));
});
export const one_finish_per_run = always(() => {
  const { state, results, resultCount } = dash.current;
  return (!state || results === (state === "results")) && (!results || resultCount === "1");
});
export const conflict_shows_both_copies = always(() => {
  const { save, state, conflict, choices } = dash.current;
  return save !== "conflict" || state !== "menu" || (conflict && choices.includes("Here:") && choices.includes("Cloud:"));
});
