import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const byId = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!byId(id)?.getClientRects().length;
  const text = (id: string) => byId(id)?.textContent ?? '';
  const points = (id: string) => Number(text(id).replaceAll(',', ''));
  const click = (el?: Element | null) => {
    if (!el) return;
    const r = el.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (r.width && el.contains(d.elementFromPoint(point.x, point.y))) return { Click: { fingerprint: getFingerprint(el), point } };
  };
  const surface = byId('game');
  const labels = Array.from(d.querySelectorAll<HTMLElement>('#calls span'));
  const pads = !surface || !visible('calls') ? [] : labels.map(label => {
    const r = label.getBoundingClientRect();
    const point = { x: r.x + r.width / 2, y: w.innerHeight * 0.8 };
    if (d.elementFromPoint(point.x, point.y) === surface) return { Click: { fingerprint: getFingerprint(surface), point } };
  });
  return {
    state: d.body?.dataset.state, fx: d.body?.dataset.effects,
    fxPressed: byId('motion')?.getAttribute('aria-pressed'), fxText: text('motion'),
    locked: surface?.hasAttribute('data-game-controls') && w.getComputedStyle(surface).touchAction === 'none',
    panel: ['menu', 'paused', 'results'].filter(visible).join(''), hud: visible('hud'),
    dialog: visible('labs-panel'), song: text('song-name'), score: points('score'), combo: points('combo'),
    pads, progress: parseFloat(d.querySelector<HTMLElement>('#progress i')?.style.width ?? '0'),
    calls: labels.map(s => ({ grade: s.dataset.grade, text: s.textContent })),
    result: text('res-title'), resultPoints: points('res-score'),
    first: click(d.querySelector('#songs button')), motion: click(byId('motion')),
    pause: click(byId('pause-btn')), resume: click(byId('resume')), again: click(byId('again')),
  };
});
