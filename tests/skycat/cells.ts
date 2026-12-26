import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const text = (id: string) => el(id)?.textContent || '';
  const number = (id: string) => Number(text(id).replace(/\D/g, ''));
  const checked = (id: string) => (el(id) as HTMLInputElement)?.checked;
  const action = (id: string) => {
    const b = el(id);
    if (!b || !visible(id)) return 'Wait';
    const r = b.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    return b.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(b) } } : 'Wait';
  };
  const touch = ['stick-zone', 't-chute', 't-trick', 't-swat', 't-grab'];
  const state = d.body?.dataset.state;
  const ready = d.body?.dataset.reduced !== undefined;
  const reduced = d.body?.dataset.reduced === 'true';
  const gl = ready && (el('game') as HTMLCanvasElement)?.getContext('webgl2');
  return {
    state, ready, reduced, engine: !!gl && !gl.isContextLost(),
    view: ['menu', 'shop', 'pause', 'results'].filter(visible).join(),
    pad: visible('touch-ui'), held: !!d.querySelector('.tbtn.pressed') || !!el('stick-knob')?.style.transform,
    locked: d.querySelector('meta[name="viewport"]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['game', ...touch].every(id => el(id) && w.getComputedStyle(el(id)!).touchAction === 'none') &&
      ['btn-play', 'btn-pause', 'btn-mute', 'btn-resume'].every(id => el(id) && w.getComputedStyle(el(id)!).touchAction === 'manipulation'),
    reachable: touch.filter(visible).every(id => {
      const r = el(id)!.getBoundingClientRect();
      return r.left >= 0 && r.right <= w.innerWidth && r.bottom <= w.innerHeight && r.height >= 44 && r.width >= 44;
    }),
    comfort: checked('reduce-effects') === reduced && checked('p-reduce-effects') === reduced &&
      (!w.matchMedia('(prefers-reduced-motion: reduce)').matches || reduced) &&
      (!reduced || (!visible('fx-flash') && !visible('fx-cloud') && !visible('hitmarker'))),
    chute: el('t-chute')?.firstElementChild?.textContent, ramp: visible('ramp-prompt'),
    altitude: number('hud-alt'), score: number('hud-score'), shield: number('hud-shield'),
    chain: visible('combo-wrap') ? text('combo-chain') : '',
    result: number('r-score'), landed: !!el('r-breakdown')?.childElementCount,
    play: action('btn-play'), reduce: action('p-reduce-effects'), again: action('btn-again'),
    pull: action('t-chute'), trick: action('t-trick'), swat: action('t-swat'),
    pause: action('btn-pause'), resume: action('btn-resume'),
  };
});
