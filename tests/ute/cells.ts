import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const on = (action: string) => !!d.querySelector(`#touch [data-act="${action}"].on`);
  const bar = (id: string) => parseFloat(d.querySelector<HTMLElement>(`#${id} i`)?.style.width || '100');
  const motion = d.querySelectorAll<HTMLInputElement>('[data-reduce-motion]');
  const canvas = el('game') as HTMLCanvasElement;
  const flash = el('flash');
  const buttons = d.querySelectorAll<HTMLElement>('#play, #pause-btn, #resume, #quit, [data-reduce-motion]');
  const clicks = Object.fromEntries(Array.from(buttons).flatMap(b => {
    const r = b.getBoundingClientRect();
    const point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (!r.width || !b.contains(d.elementFromPoint(point.x, point.y))) return [];
    return [[b.id || 'pausedMotion', { Click: { point, fingerprint: getFingerprint(b) } }]];
  }));
  return {
    ready: !!canvas?.dataset.engine && !!el('mute')?.textContent,
    state: d.body?.dataset.state,
    shown: ['menu', 'hud', 'paused', 'over'].filter(visible).join(),
    locked: !!canvas && !!el('wheel') && w.getComputedStyle(canvas).touchAction === 'none' &&
      w.getComputedStyle(el('wheel')!).touchAction === 'none' && !!el('touch')?.hasAttribute('data-game-controls'),
    held: !!d.querySelector('#touch .on') || !!el('wheel')?.style.getPropertyValue('--k'),
    gas: on('gas'), brake: on('brake'), horn: on('horn'),
    speed: Number(el('speed')?.textContent), fuel: bar('fuel'), hp: bar('hp'),
    reduced: !!motion[0]?.checked, samePreference: motion.length === 2 && motion[0].checked === motion[1].checked,
    systemReduced: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    flashing: !!flash && Number(w.getComputedStyle(flash).opacity) > 0,
    modal: !!d.querySelector('dialog[open]'), clicks,
  };
});
