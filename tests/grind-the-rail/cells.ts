import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const number = (id: string) => parseInt(el(id)?.textContent?.replace(/[^0-9]/g, '') ?? '', 10);
  const game = el('game');
  const buttons = Array.from(d.querySelectorAll<HTMLButtonElement>('#game button[data-action]')).filter(
    b => b.getClientRects().length
  );
  const clicks = Object.fromEntries(buttons.flatMap(b => {
    const { x, y, width, height } = b.getBoundingClientRect();
    const point = { x: x + width / 2, y: y + height / 2 };
    if (b.disabled || !b.contains(d.elementFromPoint(point.x, point.y))) return [];
    return [[b.dataset.action, { Click: { fingerprint: getFingerprint(b), point } }]];
  }));
  return {
    ready: !!d.querySelector('h1 .logo'), screen: game?.dataset.screen, modal: !!d.querySelector('dialog[open]'),
    title: visible('title'), playing: visible('hud'), panel: visible('panel'),
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['world', 'action', 'hud'].every(id => el(id) && w.getComputedStyle(el(id)!).touchAction === 'none'),
    targets: buttons.every(b => b.offsetHeight >= 44 && b.offsetWidth >= 44 &&
      w.getComputedStyle(b).touchAction === (b.dataset.action === 'hold' ? 'none' : 'manipulation')),
    clicks, motion: visible('motion'), reduced: game?.dataset.reducedMotion,
    pressed: el('motion')?.getAttribute('aria-pressed'),
    runway: visible('guide') && el('guide')?.classList.contains('launch'),
    grinding: visible('guide') && visible('steer'), arrows: visible('steer'),
    on: d.querySelectorAll('#steer i.on').length, needle: parseFloat(el('needle')?.style.left ?? ''),
    cue: el('cue')?.dataset.label, prompt: el('prompt')?.dataset.label,
    speed: number('speed'), distance: number('distance'), length: number('total'), best: number('best'),
  };
});

export const key = (code: number) => ({ PressKey: { code } });
