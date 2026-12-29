import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const link = d.querySelector('a[href="/games/one-more-hug/"]');
  const click = (n: Element | null) => {
    if (!n) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!r.width || !n.contains(d.elementFromPoint(point.x, point.y))) return null;
    return { Click: { fingerprint: getFingerprint(n), point } };
  };
  const game = w.location.pathname === '/games/one-more-hug/';
  const ready = game && d.readyState === 'complete';
  const pad = el('pad');
  const screen = d.body?.dataset.screen ?? '';
  const canvas = d.querySelector<HTMLCanvasElement>('#scene');
  const modal = Array.from(d.querySelectorAll('dialog[open]')).map(n => n.id);
  return {
    ready, screen, modal, entry: click(link),
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (link?.textContent === 'One More Hug' && d.querySelectorAll('a[href="/games/one-more-hug/"]').length === 1),
    view: ['title', 'hud', 'result'].filter(shown).join(','),
    canvas: !!canvas?.width && !!canvas.height && canvas.width <= w.innerWidth * 2 && canvas.height <= w.innerHeight * 2,
    locked: !!pad && w.getComputedStyle(pad).touchAction === 'none' && w.getComputedStyle(pad).userSelect === 'none' &&
      d.documentElement.scrollWidth === w.innerWidth && d.documentElement.scrollHeight === w.innerHeight,
    play: click(el('play')), retry: click(el('retry')), pad: click(pad), pause: click(el('pause')),
    onBeat: pad?.classList.contains('on-beat'), cue: pad?.dataset.cue, held: pad?.getAttribute('aria-pressed') === 'true',
    prompt: text('prompt'), live: text('live'), peers: el('peers')?.childElementCount ?? 0,
    stars: Number(text('stars')), total: parseInt(text('total')), perfect: parseInt(text('perfect')),
    reduced: d.querySelector<HTMLInputElement>('#reduced')?.checked,
    effectsOff: ['shake', 'flash'].every(id => d.querySelector<HTMLInputElement>('#' + id)?.disabled),
  };
});
