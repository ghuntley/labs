import { extract } from "@antithesishq/bombadil";
import { getFingerprint } from "@antithesishq/bombadil/browser";

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent ?? "";
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const mode = d.body?.dataset.state;
  const reduced = d.body?.dataset.reduced === "true";
  const buttons = Array.from(d.querySelectorAll<HTMLElement>("#touch button"));
  const rects = buttons.map(b => b.getBoundingClientRect()).filter(r => r.width);
  const clicks = Object.fromEntries(["play", "pause-btn", "pause-reduce", "resume", "again"].map(id => {
    const b = el(id);
    if (!b || !visible(id)) return [id, "Wait"];
    const r = b.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return [id, b.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(b) } } : "Wait"];
  }));
  return {
    mode, clicks, ready: d.body?.dataset.reduced !== undefined, reduced,
    consistent: Array.from(d.querySelectorAll<HTMLInputElement>(".motion input")).every(box => box.checked === reduced) &&
      (!w.matchMedia("(prefers-reduced-motion: reduce)").matches || reduced),
    panels: ["menu", "paused", "over"].filter(visible).join(), hud: visible("hud"),
    modal: !!d.querySelector("dialog[open]"), held: !!d.querySelector("#touch .on"),
    locked: d.querySelector("meta[name=viewport]")?.getAttribute("content") ===
      "width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" &&
      [el("game"), ...buttons].every(b => b && w.getComputedStyle(b).touchAction === "none") &&
      w.getComputedStyle(el("play")!).touchAction === "manipulation",
    fits: rects.every((r, i) => r.width >= 44 && r.height >= 44 && r.left >= 0 && r.right <= w.innerWidth &&
      r.bottom <= w.innerHeight && rects.slice(i + 1).every(s => r.right <= s.left)),
    timer: Number(text("timer")), score: Number(text("score")), best: Number(text("best")),
    honk: text("honk-state"), carry: text("carry"), lives: text("lives"), result: text("over-line"),
  };
});

export const key = (code: number) => ({ PressKey: { code } });
