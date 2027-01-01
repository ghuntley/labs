import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const click = (node?: HTMLElement | null) => {
    if (!node?.getClientRects().length || (node as HTMLButtonElement).disabled) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5 };
    if (node.contains(d.elementFromPoint(point.x, point.y)))
      return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/atomic-bomberman/"]');
  const ds = d.body?.dataset ?? {};
  const canvas = el('view') as HTMLCanvasElement | null;
  return {
    listed:
      !['/', '/games/'].includes(w.location.pathname) ||
      (links.length === 1 && links[0].textContent === 'Atomic Bomberman'),
    entry: click(links[0]),
    screen: ds.screen,
    ready: ds.ready === 'true',
    live: ds.live === 'true',
    alive: Number(ds.alive ?? 0),
    round: Number(ds.round ?? 0),
    players: Number(ds.players ?? 0),
    wins: Number(ds.wins ?? 0),
    kills: Number(ds.kills ?? 0),
    phase: ds.phase,
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    title: click(el('solo')),
    quick: click(el('quick')),
    settings: click(el('settings')),
    back: click(el('backopts')),
    again: click(el('again')),
    menu: !!d.querySelector('.panel:not([hidden])'),
  };
});
