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
  const levels = Array.from(d.querySelectorAll('#levels button'));
  const songs = Array.from(d.querySelectorAll<HTMLButtonElement>('#tracks button'));
  return {
    ready, screen, modal, entry: click(link),
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (link?.textContent === 'One More Hug' && d.querySelectorAll('a[href="/games/one-more-hug/"]').length === 1),
    view: ['title', 'hud', 'result'].filter(shown).join(','),
    canvas: !!canvas?.width && !!canvas.height && canvas.width <= w.innerWidth * 2 && canvas.height <= w.innerHeight * 2,
    locked: !!pad && w.getComputedStyle(pad).touchAction === 'none' && w.getComputedStyle(pad).userSelect === 'none' &&
      d.documentElement.scrollWidth === w.innerWidth && d.documentElement.scrollHeight === w.innerHeight,
    play: click(el('play')), retry: click(el('retry')), pad: click(pad), pause: click(el('pause')),
    next: click(el('next')), setlist: click(el('setlist')), choose: [...levels, ...songs.filter(s => !s.disabled)].map(click).filter(Boolean),
    levels: levels.map(n => n.textContent).join(','), selected: levels.filter(n => n.getAttribute('aria-pressed') === 'true').length,
    locks: songs.map(n => n.disabled ? 'L' : 'O').join(''), unlock: text('unlock'), difficulty: text('difficulty'),
    onBeat: pad?.classList.contains('on-beat'), cue: pad?.dataset.cue, held: pad?.getAttribute('aria-pressed') === 'true',
    prompt: text('prompt'), live: text('live'), peers: el('peers')?.childElementCount ?? 0,
    stars: Number(text('stars')), total: parseInt(text('total')), target: Number(text('target')), score: Number(text('score')),
    combo: Number(text('streak')), multiplier: Number(text('multiplier').slice(1)), accuracy: parseFloat(text('accuracy')),
    results: ['perfect', 'great', 'good', 'miss'].map(id => parseInt(text(id))), grade: text('grade'),
    maxCombo: Number(text('max-combo')), finalScore: Number(text('final-score')), finalAccuracy: parseFloat(text('final-accuracy')),
    reduced: d.querySelector<HTMLInputElement>('#reduced')?.checked,
    effectsOff: ['shake', 'flash'].every(id => d.querySelector<HTMLInputElement>('#' + id)?.disabled),
  };
});
