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
  const here = w.location.pathname.startsWith('/games/the-martian/');
  const links = d.querySelectorAll('a[href="/games/the-martian/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'chapters', 'settings', 'help', 'pause', 'resume', 'restart', 'skip', 'quit', 'settings2', 'logbtn', 'go-card', 'alt-card', 'next', 'go', 'nettoggle', 'aid', 'o-muted', 'o-dof', 'replay', 'o-autoNext', 'o-subs', 'log2']) clicks[id] = click(el(id));
  const any = (sel: string) => (here ? [...d.querySelectorAll(sel)].slice(0, 12).map(click).filter(Boolean) : []);
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #logbtn, .close, #card button, .pane footer button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const o2 = d.querySelector('[data-g="o2"] b, [data-g="bat"] b');
  // HUD text must stay out of the middle of the view; docked panels must hug an edge.
  const W = w.innerWidth, H = w.innerHeight;
  const rects = (sel: string) => (here ? [...d.querySelectorAll(sel)] : []).filter(e => e.getClientRects().length && w.getComputedStyle(e).visibility !== 'hidden').map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
  const centred = rects('#tl, #tr, #compass, #gauges, .tele, #warn, #caption, #hint, #sub > span, #prompt, .inst, .talk, #feed, #near')
    .filter(r => r.left < W * 0.6 && r.right > W * 0.4 && r.top < H * 0.6 && r.bottom > H * 0.4).length;
  const adrift = rects('.pane, #card:not([hidden]) .cardin').filter(r => !((Math.min(r.left, W - r.right) < W * 0.08 && r.width < W * 0.72) || (H - r.bottom < H * 0.08 && r.height < H * 0.82))).length;
  const labelled = here ? [...d.querySelectorAll('.mark, .pin')].filter(e => (e.textContent ?? '').trim()).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Martian'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'), card: shown('card'), cardKind: el('card')?.className ?? '', cardTitle: d.querySelector('#card h2')?.textContent ?? '',
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, choices: any('#panel [data-pick], #panel [data-opt], #panel .hintb'), chapters: any('#chlist .ch'),
    chapterCount: d.querySelectorAll('#chlist .ch').length,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '', dof: Number((el('o-dof') as HTMLInputElement | null)?.value ?? 1),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    phase: h.phase ?? '', kind: h.kind ?? '', beat: h.beat ?? '', idx: n('idx'), ch: n('ch'), score: n('score'), prog: n('prog'), cleared: n('cleared'),
    shownScore: Number(text('score').replaceAll(',', '')), title: text('btitle'), where: text('where'), net: text('net'),
    gauge: o2 ? parseInt(o2.textContent ?? '0', 10) : 0, panes: d.querySelectorAll('#hud .wid').length, centred, adrift, labelled,
    runs: Number(body.runs ?? 0),
    voice: h.voice ?? '', speaker: h.speaker ?? '', saying: here ? d.querySelectorAll('[data-v].saying').length : 0,
    sayingIds: here ? [...d.querySelectorAll<HTMLElement>('[data-v].saying')].map(e => e.dataset.v ?? '') : [],
    sub: here && el('sub')?.classList.contains('on') ? text('sub') : '', subVoiced: here && !!el('sub')?.classList.contains('voiced'),
    line: here ? el('next')?.dataset.v ?? d.querySelector<HTMLElement>('.talk .q')?.dataset.v ?? '' : '',
    entries: any('#card .entry.hear, #logbody .entry.hear'),
  };
});
