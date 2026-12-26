import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const key = (code: number) => ({ PressKey: { code } });
export const ui = extract(({ document: d, window: w }) => {
  const el = (s: string) => d.querySelector<HTMLElement>(s);
  const text = (s: string) => el(s)?.textContent ?? '';
  const click = (s: string) => {
    const b = el(s);
    if (!b?.getClientRects().length) return;
    const r = b.getBoundingClientRect();
    const point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (b.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(b) } };
  };
  const state = d.body?.dataset.state;
  const ready = !!state && state !== 'boot';
  const reduced = !!d.body?.classList.contains('reduced');
  const surfaces = Array.from(d.querySelectorAll<HTMLElement>('#game, [data-act], [data-item]'));
  const active = Array.from(d.querySelectorAll<HTMLElement>('[data-act].active'), b => b.dataset.act);
  const controls = Array.from(d.querySelectorAll<HTMLInputElement>('[data-reduce]'));
  const bars = Array.from(d.querySelectorAll<HTMLElement>('.bar i'), b => parseFloat(b.style.width || '100'));
  return {
    ready, state, reduced, active, bars, paused: !!el('#pause')?.getClientRects().length,
    modal: !!el('dialog[open]'), warning: text('#callout.show'), timer: Number(text('#timer')),
    start: click('#start'), reduce: click('#pause [data-reduce]'), again: click('#again'),
    result: text('#result h2'), report: text('#result p'),
    rush: !!el('[data-item="vegemite"]:enabled'),
    locked: el('meta[name=viewport]')?.getAttribute('content') === 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      surfaces.length === 12 && surfaces.every(n => w.getComputedStyle(n).touchAction === 'none') &&
      ['#start', '#pause-btn', '#resume'].every(s => el(s) && w.getComputedStyle(el(s)!).touchAction === 'manipulation'),
    motion: controls.length === 2 && controls.every(c => c.checked === reduced) &&
      (!reduced || (el('#flash')?.style.opacity === '0' && w.getComputedStyle(el('#flash')!).display === 'none')),
  };
});
