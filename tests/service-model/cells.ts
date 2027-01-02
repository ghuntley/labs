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
  const here = w.location.pathname.startsWith('/games/service-model/');
  const links = d.querySelectorAll('a[href="/games/service-model/"]');
  const body = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'mode', 'archive', 'help', 'settings', 'credits', 'pause', 'logbtn', 'resume', 'restart', 'quit', 'settings2', 'help2', 'log2', 'next', 'again', 'home', 'skip', 'prompt', 'unlock', 'set-muted', 'set-assist']) clicks[id] = click(el(id));
    clicks.opt = click(d.querySelector('#opts button:not(:disabled)'));
    clicks.first = click(d.querySelector('.ch[data-ch="c1"]'));
    clicks.fourth = click(d.querySelector('.ch[data-ch="c4"]'));
    clicks.sub = shown('sub') ? click(el('sub')) : undefined;
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #logbtn, .dlg [data-close], #skip, #opts button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // words drawn over the middle of the picture
  let central = 0;
  const hud = here ? el('hud') : null;
  if (hud && !hud.hidden && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight, walk = d.createTreeWalker(hud, 4), range = d.createRange();
    for (let t = walk.nextNode(); t; t = walk.nextNode()) {
      const host = t.parentElement;
      if (!host || !t.textContent?.trim() || !host.getClientRects().length || w.getComputedStyle(host).visibility === 'hidden') continue;
      range.selectNodeContents(t);
      for (const q of range.getClientRects()) if (q.width && q.right > W * 0.36 && q.left < W * 0.64 && q.bottom > H * 0.37 && q.top < H * 0.63) { central++; break; }
    }
  }
  return {
    here, central,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Service Model'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: body.screen ?? '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    panels: ['title', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    live: el('mode')?.getAttribute('aria-pressed') === 'true',
    summary: el('chapters')?.lastElementChild?.textContent ?? '',
    chapters: d.querySelectorAll('.ch').length, open: d.querySelectorAll('.ch:not(:disabled)').length,
    graded: d.querySelectorAll('.ch[aria-label*="grade"]').length,
    playing: h.score !== undefined,
    ch: n('ch'), step: n('step'), steps: n('steps'), score: n('score'), hp: n('hp'), mode: h.mode ?? '', recs: n('recs'), tasks: n('tasks'),
    shownScore: Number(text('score').replaceAll(',', '')), shownRecs: text('recs'),
    sub: shown('sub'), line: text('line'), ask: shown('ask'), question: el('askq')?.lastElementChild?.textContent ?? '',
    opts: d.querySelectorAll('#opts button:not(:disabled)').length, chore: shown('chore'), down: shown('down'), prompt: shown('prompt'),
    goal: text('goaltext'),
    net: text('net'), netState: el('net')?.dataset.s ?? '', aid: Number(el('rota')?.dataset.aid ?? 0),
    others: Number(el('rota')?.dataset.n ?? 0), rows: el('roster')?.children.length ?? 0,
    final: Number(el('results')?.dataset.score ?? 0), finished: Number(el('results')?.dataset.chapter ?? -1),
    grade: text('rgrade'), stats: el('rstats')?.children.length ?? 0,
    runs: Number(body.runs ?? 0),
  };
});
