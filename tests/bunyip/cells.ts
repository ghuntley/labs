import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const count = (id: string) => Number(el(id)?.textContent);
  const click = (selector: string) => {
    const b = d.querySelector<HTMLElement>(selector);
    if (!b?.getClientRects().length) return 'Wait';
    const r = b.getBoundingClientRect();
    return { Click: { fingerprint: getFingerprint(b), point: { x: r.x + r.width / 2, y: r.y + r.height / 2 } } };
  };
  const reduced = d.body?.dataset.reduced === 'true';
  const toggles = Array.from(d.querySelectorAll<HTMLInputElement>('.reduce-motion'));
  const [hp, max] = (el('hp-text')?.textContent ?? '').split('/').map(Number);
  return {
    ready: !!d.body?.dataset.reduced, mode: d.body?.dataset.state, panel: visible('labs-panel'),
    turn: Number(el('hud')?.dataset.turn ?? 0), hp, max, tea: count('tea-n'), rang: count('rang-n'), score: count('score'),
    aiming: el('rang')?.getAttribute('aria-pressed') === 'true', held: !!d.querySelector('#touch .on, #down.on'),
    reduced, synced: toggles.length === 2 && toggles.every(t => t.checked === reduced) &&
      (!w.matchMedia('(prefers-reduced-motion: reduce)').matches || reduced),
    zoomLocked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['game', 'rang', 'down'].every(id => w.getComputedStyle(el(id)!).touchAction === 'none') &&
      w.getComputedStyle(el('play')!).touchAction === 'manipulation',
    toggle: click('#paused .reduce-motion'), quit: click('#quit'),
  };
});

export const key = (code: number) => ({ PressKey: { code } });
