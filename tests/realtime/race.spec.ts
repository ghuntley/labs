import { actions, always } from "@antithesishq/bombadil";
import { dash, focus, key, step } from "./cells.ts";
export * from "./properties.ts";

export const real_peer_and_live_ranks = always(() => {
  const d = dash.current;
  return d.stage !== "reconnect" || (Number(d.peer) > 0 && d.rows.length >= 2 && d.rank > 0 && d.receipt === "Run recorded");
});
export const failed_api_still_finishes_solo = always(() => {
  const d = dash.current;
  return d.stage !== "raceDone" || (d.results && d.steps > 0 && d.receipt !== "Run recorded");
});
export const race = actions(() => {
  const d = dash.current;
  if (!d.ready || d.stage === "raceDone") return ["Wait"];
  if (d.state === "running") return step();
  if (d.state === "lobby" && d.canStart) return focus("start");
  if (d.stage === "race") {
    if (!d.publishing) return focus("publish");
    if (d.state === "menu" && d.live) return focus("create");
    if (d.results && d.rank && d.rows.length >= 2 && d.receipt === "Run recorded") return [key(88)];
  }
  if (d.stage === "reconnect" && d.live) return [key(88)];
  if (d.stage === "offline") {
    if (d.results && d.receipt === "Run recorded") return focus("again");
    if (d.state === "menu") return focus("solo");
    if (d.results && d.receipt === "Score unconfirmed") return [key(88)];
  }
  return ["Wait"];
});
