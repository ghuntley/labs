// Run from /index.html. Follow the Last Light link with the keyboard.
import { actions, extract } from "@antithesishq/bombadil";
export * from "./index.properties.ts";
export * from "./properties.ts";

const key = extract(({ document: d }) => {
  if (d.querySelector("h1")?.textContent !== "labs-ghuntley-com") return 0;
  return d.activeElement?.getAttribute("href") === "/plt/last-light/" ? 13 : 9;
});
export const open_last_light = actions(() =>
  key.current ? [{ PressKey: { code: key.current } }] : ["Wait"]);
