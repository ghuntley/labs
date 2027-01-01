import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const num = (id: string) => Number(el(id)?.textContent ?? 0);
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
    return undefined;
  };
  const here = w.location.pathname.startsWith('/games/hands-on/');
  const links = d.querySelectorAll('a[href="/games/hands-on/"]');
  const screen = here ? d.body?.dataset.screen ?? '' : '';
  const ready = here && ['title', 'play', 'paused', 'results'].includes(screen);
  const ds = el('hud')?.dataset ?? {};
  const ids = ['play', 'free', 'open-help', 'open-settings', 'open-board', 'pause', 'resume', 'restart', 'to-free', 'quit', 'again', 'res-free', 'res-home',
    'slow', 'mute', 'net', 'close', 'back', 'go-settings', 'go-help', 'act', 'down', 'use-pad', 'use-mug', 'use-ball', 'use-drawer', 'use-lamp', 'use-wave', 'use-cheer'];
  const clicks: Record<string, any> = {};
  if (ready) for (const id of ids) clicks[id] = click(el(id));
  const menu = el('menu') as HTMLDialogElement | null;
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = ready ? [...d.querySelectorAll<HTMLElement>('#title button, #hud button, #results button, dialog[open] button')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 40 || r.width < 40); // allow for press and entrance scaling
  }).length : 0;
  const count = (id: string) => el(id)?.children.length ?? 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Hands On'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready, screen,
    panel: ['loading', 'error', 'title', 'hud', 'results'].filter(shown).join(','),
    wantPanel: screen === 'play' || screen === 'paused' ? 'hud' : screen,
    menu: !!menu?.open,
    panes: menu?.open ? [...menu.querySelectorAll<HTMLElement>('[data-pane]')].filter(p => !p.hidden).length : 0,
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    mode: ds.mode ?? '',
    score: Number(ds.score ?? 0),
    shownScore: here ? num('score') : 0,
    goals: Number(ds.goals ?? 0),
    goal: ds.goal ?? '',
    title: el('goal-title')?.textContent ?? '',
    pips: count('pips'),
    pipsDone: d.querySelectorAll('#pips li.done').length,
    holding: ds.holding ?? '',
    phase: ds.phase ?? '',
    isReady: ds.ready === '1',
    actions: el('actions')?.dataset.mode ?? 'none',
    wantActions: ds.phase === 'lower' || !ds.holding ? 'none' : ds.holding,
    coffee: Number(ds.coffee ?? 0),
    ball: ds.ball ?? '',
    catches: Number(ds.catches ?? 0),
    rings: Number(ds.rings ?? 0),
    sips: Number(ds.sips ?? 0),
    lamp: ds.lamp === '1',
    drawer: ds.drawer === '1',
    online: ds.online === '1',
    peers: Number(ds.peers ?? 0),
    seated: Number(ds.seated ?? 0),
    tags: count('tags'),
    slow: ds.slow === '1',
    slowPressed: el('slow')?.getAttribute('aria-pressed') === 'true',
    toasts: count('toasts'),
    pops: count('pops'),
    final: here ? num('res-score') : 0,
    stats: count('res-stats'),
    runs: Number(d.body?.dataset.runs ?? 0),
  };
});
