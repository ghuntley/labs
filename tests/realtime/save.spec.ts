import { actions, always } from "@antithesishq/bombadil";
import { dash, focus, key, step } from "./cells.ts";
export * from "./properties.ts";

export const durable_reloads = always(() => {
  const d = dash.current;
  if (!d.save) return true;
  if (d.stage === "reload") return d.durable === "true" && d.level === 2;
  if (d.stage === "pending") return d.level === 3 && d.save === "pending";
  if (d.stage === "saveDone") return d.level === 1 && d.save === "synced";
  return true;
});
export const no_silent_merge_or_private_leak = always(() => {
  const d = dash.current;
  return d.stage !== "failed" && (d.stage !== "resolve" || (d.level === 4 &&
    (d.save !== "conflict" || d.choices.includes("Cloud: reset"))));
});
export const disconnected_edit_is_pending = always(() => {
  const d = dash.current;
  return !((d.stage === "cut" && d.level === 3) || (d.stage === "cutAgain" && d.level === 4)) || d.save === "pending";
});
export const advance = actions(() => {
  const d = dash.current;
  if (!d.ready || !d.save || d.stage === "saveDone") return ["Wait"];
  if (d.state === "running") return step();
  if (d.results) return focus("again");
  if (d.state !== "menu") return ["Wait"];
  const environment = [key(88)];
  switch (d.stage) {
    case "save": return d.level === 1 ? focus("solo") : environment;
    case "reload":
      if (d.save === "synced") return environment;
      if (d.enabled !== "true") return focus(d.consent ? "enable" : "sync");
      break;
    case "cut": case "cutAgain": return d.save === "pending" ? environment : focus("solo");
    case "pending": return environment;
    case "restored": if (d.save === "synced") return environment; break;
    case "resolve":
      if (d.save === "conflict") return focus("local");
      if (d.save === "synced") return environment;
      break;
    case "reset":
      if (d.level === 4) return focus(d.confirming ? "erase" : "reset");
      if (d.save === "synced") return environment;
  }
  return ["Wait"];
});
