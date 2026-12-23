import { always, extract } from "@antithesishq/bombadil";

const scene = extract(({ document: d }) => {
  const text = (id: string) => d.querySelector(id)?.textContent ?? "";
  return {
    ready: !!text("#title"),
    title: text("#title"),
    active: text("#history .active"),
    choices: d.querySelectorAll("#choices button").length,
    result: text("#op").startsWith("Pure"),
    code: text("#listing"),
    tab: text('#tabs [aria-pressed="true"]'),
    nodes: parseInt(text("#size"), 10) || 0,
  };
});
export const checkpoint_matches_scene = always(() =>
  !scene.current.ready || scene.current.active.startsWith(scene.current.title));
export const choices_or_restart = always(() => {
  const s = scene.current;
  return !s.ready || (s.result ? s.choices === 1 : s.choices >= 1 && s.choices <= 3);
});
export const live_code_matches_tree = always(() => {
  const s = scene.current;
  return !s.ready || (s.nodes > 0 && s.code.includes("△") &&
    (s.tab !== "Tree" || s.code.split("△").length - 1 === s.nodes));
});
