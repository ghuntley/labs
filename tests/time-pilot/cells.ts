import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const num = (id: string) => Number((el(id)?.textContent ?? '').replaceAll(',', ''));
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
    return undefined;
  };
  const here = w.location.pathname.startsWith('/games/time-pilot/');
  const links = d.querySelectorAll('a[href="/games/time-pilot/"]');
  const ds = d.body?.dataset ?? {};
  const ids = ['play', 'solo', 'open-help', 'open-settings', 'pause', 'resume', 'restart', 'quit', 'again', 'to-title', 'mute', 'pause-settings'];
  const clicks: Record<string, any> = {};
  if (here) for (const id of ids) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('sky') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, .hud-buttons button')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43.5 || r.width < 43.5);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Time Pilot'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready: here && ds.ready === 'true',
    screen: ds.screen ?? '',
    panels: ['title', 'paused', 'over'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close]')),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    live: ds.live === 'true',
    coop: ds.coop === 'true',
    score: Number(ds.score ?? 0),
    shownScore: here ? num('score') : 0,
    best: here ? num('best') : 0,
    lives: Number(ds.lives ?? 0),
    icons: el('lives')?.children.length ?? 0,
    era: Number(ds.era ?? 1910),
    eraText: here ? num('era') : 1910,
    phase: ds.phase ?? '',
    kills: Number(ds.kills ?? 0),
    peers: Number(ds.peers ?? 0),
    pilots: Number(ds.pilots ?? 1),
    roster: el('roster')?.children.length ?? 0,
    progress: Number(el('progress')?.getAttribute('aria-valuenow') ?? 0),
    final: Number(el('final')?.dataset.v ?? 0),
    runs: Number(ds.runs ?? 0),
    stats: el('stats')?.children.length ?? 0,
  };
});
