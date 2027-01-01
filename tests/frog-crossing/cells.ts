import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null) => {
    if (!n) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!r.width || !n.contains(d.elementFromPoint(point.x, point.y))) return null;
    return { Click: { fingerprint: getFingerprint(n), point } };
  };
  const links = d.querySelectorAll<HTMLAnchorElement>('a[href="/games/frog-crossing/"]');
  links[0]?.scrollIntoView({ block: 'center' });
  const canvas = d.querySelector<HTMLCanvasElement>('#stage');
  const game = w.location.pathname === '/games/frog-crossing/';
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Leapfrog Rally'),
    entry: click(links[0]),
    ready: game && d.readyState === 'complete' && !!canvas?.width,
    screen: d.body?.dataset.screen ?? '',
    play: click(el('play')), again: click(el('again')), pause: click(el('pause')), resume: click(el('resume')),
    help: click(el('help')), settings: click(el('settings')), sound: click(el('sound')),
    score: Number(text('score')), lives: (text('lives').match(/♥/g) || []).length,
    live: text('live'), biome: text('biome'),
    title: shown('title'), result: shown('result'),
    locked: !!canvas && w.getComputedStyle(canvas).touchAction === 'none',
    reduced: d.querySelector<HTMLInputElement>('#reduced')?.checked,
    effectsOff: ['shake', 'flash'].every(id => (d.querySelector<HTMLInputElement>('#' + id)?.disabled)),
  };
});
