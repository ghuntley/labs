import { actions, always, extract } from "@antithesishq/bombadil";
export * from "./properties.ts";

const scene = extract(s => s.document.querySelector("#title")?.textContent ?? "");
const keys: Record<string, number> = {
  "Saltwind Quay": 50, "The wreck": 49, "Ashore": 49, "Lantern room": 50,
};
export const follow_rescue_route = actions(() => {
  const code = keys[scene.current];
  return code ? [{ PressKey: { code } }] : ["Wait"];
});
export const rescue_stays_on_route = always(() =>
  !scene.current || !!keys[scene.current] || scene.current === "First light");
