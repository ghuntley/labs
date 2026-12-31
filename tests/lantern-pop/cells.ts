import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent ?? '';
  const read = (s: string | null) => Number((s ?? '').replaceAll(',', ''));
  const click = (node?: HTMLElement | null, fx = 0.5, fy = 0.5) => {
    if (!node?.getClientRects().length || node.matches(':disabled')) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width * fx, y: r.top + r.height * fy };
    if (node.contains(d.elementFromPoint(point.x, point.y)))
      return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/lantern-pop/"]');
  const ds = d.body?.dataset ?? {},
    board = el('play') as HTMLCanvasElement;
  const rows = Array.from(d.querySelectorAll('#roster .member'));
  const team = rows.reduce(
    (sum, n) => sum + read(n.querySelector('b')?.textContent ?? ''),
    Number(el('roster')?.dataset.away ?? 0)
  );
  const buttons = [...d.querySelectorAll<HTMLElement>('nav button,#party,#track')].filter(
    b => b.getClientRects().length
  );
  return {
    listed:
      !['/', '/games/'].includes(w.location.pathname) ||
      (links.length === 1 && links[0].textContent === 'Lantern Pop'),
    entry: click(links[0]),
    width: w.innerWidth,
    screen: ds.screen,
    ready: ds.ready === 'true',
    live: ds.live === 'true',
    shots: Number(ds.shots),
    stage: read(text('stageNo')),
    lives: Number(el('lives')?.dataset.count),
    score: read(text('score')),
    hearts: d.querySelectorAll('#lives svg:not(.empty)').length,
    current: Number(ds.current),
    next: Number(ds.next),
    players: Number(ds.players),
    active: rows.filter(n => n.hasAttribute('aria-current')).length,
    team,
    rows: rows.length,
    locked: !!board && board.width > 0 && w.getComputedStyle(board).touchAction === 'none',
    targets: buttons.length >= 3 && buttons.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    reduced: ds.reduced === 'true',
    effects: ['shake', 'flash'].map(id => Number((el(id) as HTMLInputElement)?.value)),
    angle: Number(ds.angle),
    menu: !!d.querySelector('dialog[open]'),
    over: !!el('over')?.getClientRects().length,
    shoot: click(el('game'), 0.5, 0.44),
    bank: click(el('game'), 0.07, 0.64),
    clicks: Object.fromEntries(
      ['settings', 'reduced', 'back', 'retry', 'party', 'mute'].map(id => [id, click(el(id))])
    ),
  };
});
