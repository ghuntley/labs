import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return null;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : null;
  };
  const here = w.location.pathname.startsWith('/games/oauth2/');
  const links = d.querySelectorAll('a[href="/games/oauth2/"]');
  const b: DOMStringMap = (here && d.body?.dataset) || {};
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'rush', 'shifts', 'guide', 'hats', 'settings', 'go', 'b-back', 'pause', 'resume', 'restart', 'quit', 'p-guide', 'p-settings', 'again', 'next', 'home']) clicks[id] = click(el(id));
  const dialog = here ? d.querySelector('dialog[open]') : null;
  const canvas = here ? (el('scene') as HTMLCanvasElement | null) : null;
  const res = el('results');
  const small = here ? [...d.querySelectorAll<HTMLElement>('.screen:not([hidden]) button, #pause:not([hidden]), dialog.dlg[open] .close')].filter(x => {
    const r = x.getBoundingClientRect();
    return r.width > 0 && x.offsetHeight < 43;
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Grand Redirect'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: b.screen ?? '',
    ready: here && !!b.screen && b.screen !== 'loading',
    panels: here ? ['title', 'brief', 'pausemenu', 'results'].filter(shown).join(',') : '',
    pause: here && shown('pause'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    secrets: here ? d.querySelectorAll('#game input, input[type=password]:not(#labs-code), input[autocomplete*=password], input[type=email]').length : 0,
    mode: b.mode ?? '', phase: b.phase ?? '', shift: b.shift ?? '', net: b.net ?? '', todo: b.todo ?? '',
    score: n('score'), jobs: n('jobs'), goal: n('goal'), left: n('left'), runs: n('runs'), stars: n('stars'), best: n('best'),
    valets: n('valets'), peers: n('peers'), offer: n('offer'), picked: n('picked'), x: n('x'), y: n('y'),
    final: Number(res?.dataset.score ?? 0), won: res?.dataset.won === '1', earned: Number(res?.dataset.stars ?? 0),
    lit: d.querySelectorAll('#r-stars .on').length, cells: el('r-stats')?.children.length ?? 0, rows: el('r-board')?.children.length ?? 0,
    next: here && shown('next'),
    title: el('b-title')?.textContent ?? '',
  };
});
