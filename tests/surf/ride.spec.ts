// Bombadil: full rides of games/surf, start to results (see AGENTS.md).
// No default action generators: start the demo from the keyboard, then steer
// (and occasionally pause/resume) until the results screen, then go again.
// Run against /games/surf/?demo=8 so each ride is short.

import { actions } from "@antithesishq/bombadil";
import { state, focused, buttons } from "./cells.ts";
export * from "./properties.ts";


const TAB = 9, ENTER = 13, LEFT = 37, RIGHT = 39;

export const ride = actions(() => {
  switch (state.current) {
    case "menu":
      return focused.current === "demo" ? [{ PressKey: { code: ENTER } }] : [{ PressKey: { code: TAB } }];
    case "results":
      return focused.current === "again" ? [{ PressKey: { code: ENTER } }] : [{ PressKey: { code: TAB } }];
    case "countdown":
    case "ride":
      return [
        { PressKey: { code: LEFT } }, { PressKey: { code: RIGHT } },
        { PressKey: { code: LEFT } }, { PressKey: { code: RIGHT } },
        "Wait", "Wait", "Wait",
        buttons.current.pause,
      ];
    case "paused":
      return [buttons.current.motion, buttons.current.resume, "Wait"];
    default:
      return ["Wait"];
  }
});
