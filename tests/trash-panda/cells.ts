import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const text = (id: string) => el(id)?.textContent ?? '';
  const buttons = d.querySelectorAll<HTMLButtonElement>('#game button:enabled');
  const clicks = Object.fromEntries(Array.from(buttons).flatMap(b => {
    const r = b.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (!r.width || !b.contains(d.elementFromPoint(point.x, point.y))) return [];
    return [[b.dataset.action ?? b.id, { Click: { point, fingerprint: getFingerprint(b) } }]];
  }));
  const setting = d.querySelector<HTMLButtonElement>('[data-action="motion"]');
  const reduced = d.body?.classList.contains('reduced');
  const system = w.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const [load, capacity] = text('bag').split('/').map(Number);
  return {
    mode: d.body?.dataset.state, modal: !!d.querySelector('dialog[open]'), clicks, width: w.innerWidth,
    hud: visible('hud'), overlay: visible('overlay'),
    held: !!d.querySelector('#touch .held') || !!el('knob')?.style.transform,
    reduced, system, consistent: !!setting && setting.disabled === system &&
      setting.getAttribute('aria-pressed') === String(reduced) && setting.offsetHeight >= 44,
    cans: Number(text('tins')), buttonCans: Number(text('can-count')), load, capacity,
    dashCooling: el('dash')?.classList.contains('cool'), reachable: el('rummage')?.classList.contains('ready'),
    prying: text('hint').includes('Prying'), heading: text('heading'),
  };
});
export const key = (code: number) => ({ PressKey: { code } });
