import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
    return undefined;
  };
  const here = w.location.pathname === '/games/golem-duel/';
  const links = d.querySelectorAll('a[href="/games/golem-duel/"]');
  const ds = d.body?.dataset ?? {};
  const hs = el('hud')?.dataset ?? {};
  const ids = ['play', 'practice', 'open-settings', 'close-settings', 'btn-pause', 'resume', 'restart', 'quit', 'again', 'to-menu', 'pause-settings', 'labs-open', 'labs-close'];
  const clicks: Record<string, any> = {};
  if (here) for (const id of ids) clicks[id] = click(el(id));
  const canvas = el('game') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.actions button, #btn-pause, #close-settings')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Golem Duel'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    failed: here && ds.screen === 'error',
    ready: here && !!ds.view,
    screen: ds.screen ?? '',
    panels: ['menu', 'pause', 'result'].filter(shown),
    hud: shown('hud'),
    settings: shown('settings'),
    dialog: !!d.querySelector('dialog[open]'),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    runs: Number(ds.runs ?? 0),
    pips: Number(hs.pips ?? 4),
    lit: el('pips')?.querySelectorAll('i:not(.off)').length ?? 4,
    health: Number(hs.health ?? 1500),
    bar: Number(el('bar')?.getAttribute('aria-valuenow') ?? 100),
    phase: Number(hs.phase ?? 1),
    clock: text('clock'),
    live: el('rivals')?.dataset.status ?? '',
    rivals: el('rival-list')?.children.length ?? 0,
    outcome: el('result')?.dataset.outcome ?? '',
    title: text('result-title'),
    lesson: text('lesson'),
    rank: text('rank'),
  };
});
