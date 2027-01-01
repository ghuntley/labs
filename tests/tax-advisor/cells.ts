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
  const game = w.location.pathname === '/games/tax-advisor/';
  const ready = game && d.readyState === 'complete';
  const link = d.querySelector('a[href="/games/tax-advisor/"]');
  const screen = d.body?.dataset.screen ?? '';
  return {
    ready, screen,
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (link?.textContent === 'Hold the File' && d.querySelectorAll('a[href="/games/tax-advisor/"]').length === 1),
    entry: click(link),
    play: click(el('play')), catchBtn: click(el('catch')), clearBtn: click(el('clear')),
    check: click(el('check')), pause: click(el('pause')), resume: click(el('resume')),
    again: click(el('again')), help: click(el('help-open')),
    score: Number(text('score') || text('final-score') || 0),
    health: Number((el('health') as HTMLElement | null)?.dataset.health ?? text('final-health') ?? 3),
    combo: Number(text('combo') || 0),
    claim: text('claim'),
    note: text('note'),
    live: text('live'),
    disclaimer: d.body?.innerText.includes('not tax advice') || d.body?.innerText.includes('not professional tax advice'),
    pad: !!el('controls') && w.getComputedStyle(el('controls')!).touchAction === 'none',
  };
});
