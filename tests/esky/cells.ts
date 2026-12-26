import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const yard = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const number = (id: string) => Number(text(id).replace(/,/g, ''));
  const game = el('game'), motion = d.body?.dataset.motion;
  const ready = game && motion && w.location.pathname === '/games/esky/';
  const actions = Array.from(d.querySelectorAll<HTMLButtonElement>('#sheet button[data-type], #sheet button[data-act="up"]'));
  const buttons = Array.from(d.querySelectorAll<HTMLButtonElement>('#menu button, #paused button, #hud button, #again'));
  const point = { x: w.innerWidth / 2, y: w.innerHeight / 2 };
  const send = el('send') as HTMLButtonElement;
  return {
    screen: ready && d.body.dataset.state, motion,
    lives: number('lives'), cash: number('cash'), score: number('score'), result: number('res-score'),
    fast: el('speed')?.classList.contains('on'), wave: Number(text('wave').split(' ')[1] ?? 0),
    gate: send?.dataset.gate, locked: send?.disabled, label: text('send'),
    sheet: visible('sheet'), preview: !!d.querySelector('#sheet:not([hidden]) .preview'), plan: text('plan'),
    priced: actions.every(b => b.classList.contains('poor') === (number('cash') < Number(b.textContent?.match(/\$(\d+)/)?.[1]))),
    motionMatches: [...d.querySelectorAll('.motion')].length === 2 &&
      [...d.querySelectorAll('.motion')].every(b => b.getAttribute('aria-pressed') === String(motion === 'reduced')),
    zoomLocked: ready && d.querySelector('meta[name="viewport"]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      w.getComputedStyle(game!).touchAction === 'none' && w.getComputedStyle(el('play')!).touchAction === 'manipulation',
    grass: ready && d.elementFromPoint(point.x, point.y) === game ? { Click: { fingerprint: getFingerprint(game!), point } } : null,
    focused: (d.activeElement as HTMLElement)?.dataset.type,
    click: Object.fromEntries(buttons.flatMap(b => {
      const r = b.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (b.disabled || !r.width || !b.contains(d.elementFromPoint(point.x, point.y))) return [];
      const name = b.id || b.dataset.type || b.dataset.act || b.className;
      return [[name, { Click: { fingerprint: getFingerprint(b), point } }]];
    })),
  };
});
