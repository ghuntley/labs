import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (n: HTMLElement | null) => {
    if (!n) return;
    const box = n.getBoundingClientRect();
    const point = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
    if (n.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(n) } };
  };
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/chalk-walk/"]');
  const controls = Array.from(d.querySelectorAll<HTMLElement>('#tray button, #options button, #live'));
  const picks = d.querySelectorAll('#tray button[aria-pressed=true]');
  const width = w.innerWidth, height = w.innerHeight;
  const canvas = d.querySelector<HTMLCanvasElement>('#street');
  const path = d.querySelector<HTMLCanvasElement>('#paving');
  const area = path?.getBoundingClientRect();
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Chalk Walk'),
    entry: click(links[0]), screen: d.body?.dataset.screen, width, height,
    ready: !!canvas && !!path && !!area && path.width > 0 && path.height > 0 && area.top < 3 && area.bottom >= height - 3 &&
      canvas.width > 0 && canvas.getBoundingClientRect().height === height,
    locked: !!canvas && w.getComputedStyle(canvas).touchAction === 'none' &&
      controls.every(n => w.getComputedStyle(n).touchAction === (n.id.startsWith('chalk') ? 'none' : 'manipulation')),
    targets: controls.length === 10 && controls.every(n => n.offsetWidth >= 44 && n.offsetHeight >= 44),
    picks: picks.length, colour: picks[0]?.id, bricks: Number(text('bricks')), streak: Number(text('streak')),
    dialog: !!d.querySelector('#menu[open]'), record: text('record'), reduced: d.body?.dataset.reduced === 'true',
    system: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    effects: ['shake', 'flash'].map(id => Number((el(id) as HTMLInputElement)?.value)),
    walkers: !!el('walkers')?.getClientRects().length, live: text('seats'), rows: d.querySelectorAll('#roster li').length,
    shared: text('walkers').includes('same sidewalk'),
    cursors: Array.from(d.querySelectorAll<HTMLElement>('#neighbours span'), n => ({
      label: n.textContent ?? '', active: n.dataset.drawing, pointer: w.getComputedStyle(n).pointerEvents,
    })),
    clicks: Object.fromEntries(['street', 'chalk6', 'live', 'pause', 'reduced', 'restart', 'resume'].map(id => [id, click(el(id))])),
  };
});
