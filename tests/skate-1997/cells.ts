import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const num = (s: string) => Number(s.replace(/[^0-9.-]/g, ''));
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/skate-1997/');
  const links = d.querySelectorAll('a[href="/games/skate-1997/"]');
  const body = d.body?.dataset ?? ({} as DOMStringMap);
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'session', 'shopbtn', 'helpbtn', 'setbtn', 'pause', 'resume', 'quit', 'p-retry', 'p-quitm', 'p-map', 'p-log', 'p-shop', 'p-stuck', 'again', 'continue', 'home', 'skip', 'joinbtn', 'radiobtn', 'mapwrap']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button:not(.labs-open), #topbtns button, .dlg .close')].filter(b => {
    return b.offsetParent !== null && b.offsetHeight > 0 && b.offsetHeight < 44;
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === "Six O'Clock Menace"),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    live: h.score !== undefined,
    panels: ['title', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'), cine: shown('cine'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    item: click(d.querySelectorAll('#shopgrid .item')[1]),
    equipped: d.querySelectorAll('#shopgrid .item.on').length,
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    score: n('score'), shownScore: num(text('score')), cash: n('cash'), heat: n('heat'), hp: n('hp'), fizz: n('fizz'),
    stars: d.querySelectorAll('#stars i.on').length,
    mode: h.mode ?? '', x: n('x'), z: n('z'), speed: n('speed'), tricks: n('tricks'),
    mission: h.mission ?? '', step: n('step'), done: n('done'), event: h.event ?? '',
    online: h.online === '1', net: text('nettext'), obj: text('objtext'),
    session: !shown('cash'),
    final: Number(el('results')?.dataset.score || 0), stats: (el('rstats')?.children.length ?? 0) / 2,
    runs: Number(body.runs ?? 0),
  };
});
