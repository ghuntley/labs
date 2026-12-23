import { extract } from "@antithesishq/bombadil";

export const dash = extract(({ document: d }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent ?? "";
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const ids = (query: string) => Array.from(d.querySelectorAll<HTMLElement>(query), n => ({ ...n.dataset }));
  return {
    ...d.body?.dataset,
    focus: d.activeElement?.id,
    publishing: (el("publish") as HTMLInputElement)?.checked,
    ready: !!el("solo") && !(el("create") as HTMLButtonElement).disabled,
    level: Number(text("level")), steps: Number(text("steps")),
    consent: visible("enable"), confirming: visible("erase"), conflict: visible("conflict"), choices: text("choices"),
    lobby: ids("#members li"), canStart: visible("start") && !(el("start") as HTMLButtonElement).disabled,
    rows: ids("#rows li"), rank: Number(el("rank")?.dataset.place),
    live: text("feed") === "live", receipt: text("receipt"), results: visible("results"),
  };
});

export const key = (code: number) => ({ PressKey: { code } });
export const focus = (id: string) => [key(dash.current.focus !== id ? 9 : id === "publish" ? 32 : 13)];
export const step = () => [key(dash.current.steps % 2 === 0 ? 37 : 39)];
