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
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/xwing/');
  const links = d.querySelectorAll('a[href="/games/xwing/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'settings', 'help', 'pause', 'resume', 'restart', 'quit', 'dgo', 'dquit', 'settings2', 'o-muted']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #sectors button, .close, #debrief button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'X-Wing Squadron'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    flying: h.score !== undefined,
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'), debrief: shown('debrief'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    picked: d.querySelectorAll('#sectors [aria-checked="true"]').length,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    hull: n('hull'), shownHull: Number(text('hullv')), shield: n('shield'), shownShield: Number(text('shieldv')),
    torps: n('torps'), pips: d.querySelectorAll('#torps i.on').length,
    lives: n('lives'), stage: n('stage'), st: n('st'), ph: n('ph'), kills: n('kills'), squad: n('squad'), mates: n('mates'),
    rows: el('squad')?.children.length ?? 0, alive: n('alive') === 1, y: n('y'), foes: n('foes'),
    sector: text('sector'), objective: text('objective'), net: text('net'),
    final: Number(el('debrief')?.dataset.score ?? 0), won: el('debrief')?.dataset.won === '1', stats: el('dstats')?.children.length ?? 0,
    runs: Number(body.runs ?? 0),
  };
});
