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
  const here = w.location.pathname.startsWith('/games/cryptonomicon/');
  const links = d.querySelectorAll('a[href="/games/cryptonomicon/"]');
  const body = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'chapters', 'dig', 'ops', 'settings', 'help', 'pause', 'resume', 'retry', 'skipm', 'restart', 'quit', 'settings2', 'o-muted', 'guide', 'prompt', 'tnext', 'tback', 'treplay', 'tlisten', 'listen', 'tpeek', 'o-subs', 'cgo', 'cnext', 'cretry', 'cskip', 'cchapters', 'cquit', 'dhint', 'dskip', 'dpause', 'journalbtn', 'net']) clicks[id] = click(el(id));
  const some = (sel: string) => (here ? [...d.querySelectorAll(sel)].map(click).filter(Boolean).slice(0, 8) : []);
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #talk footer button, #desk footer button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const card = el('card');
  // text that has strayed into the middle of the view or off its edge
  const W = w.innerWidth, H = w.innerHeight, astray: string[] = [];
  if (here) for (const id of ['tl', 'banner', 'toasts', 'tc', 'tr', 'bl', 'br', 'tip', 'subs', 'prompt', 'guide', 'puzzle', 'talk']) {
    const r = el(id)?.getBoundingClientRect(); if (!r || r.width < 2 || r.height < 2) continue;
    if ((r.left < W / 2 && r.right > W / 2 && r.top < H / 2 && r.bottom > H / 2) || r.left < -12 || r.top < -12 || r.right > W + 12 || r.bottom > H + 12) astray.push(id);
  }
  const panel = shown('card') ? card?.firstElementChild?.getBoundingClientRect() : null;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Cryptonomicon'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: body.screen ?? '', mode: body.mode ?? '', view: body.view ?? '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'), talk: shown('talk'), desk: shown('desk'), card: shown('card'), touch: shown('touch'),
    cardKind: card?.dataset.kind ?? '', stars: Number(card?.dataset.stars ?? -1), cardScore: Number(card?.dataset.score ?? 0), cardButtons: el('cbtns')?.children.length ?? 0,
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, astray, markers: text('tags') + text('waypoint'),
    docked: !panel || Math.min(panel.left, H - panel.bottom) < 100,
    kit: here ? ['kreload', 'kwind', 'kping'].filter(id => el(id)?.getClientRects().length) : [],
    chapters: some('.chap'), chapter28: click(d.querySelector('.chap[data-ch="28"]')), chapterCount: d.querySelectorAll('#chlist .chap').length,
    filters: some('.filters button'), pressed: dialog ? dialog.querySelectorAll('.filters [aria-pressed="true"]').length : 0,
    deskButtons: some('#dbody button'), choices: some('#tchoices button'),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '', shaders: canvas?.dataset.shaders ?? '', passes: canvas?.dataset.passes ?? '',
    dof: here && el('o-dof') ? Number((el('o-dof') as HTMLInputElement).value) : 1,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    seen: h.score !== undefined, inChapter: !!h.ch, ch: n('ch'), step: n('step'), steps: n('steps'),
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    active: h.prog !== undefined, prog: n('prog'), hp: h.hp === undefined ? -1 : n('hp'), status: h.status ?? '', kind: h.kind ?? '',
    peers: n('peers'), near: n('near'), intel: n('intel'), banked: n('banked'), mouths: n('mouths'), lost: n('lost'), fov: n('fov'),
    talkStep: Number(el('talk')?.dataset.step ?? -1), talkTitle: text('ttitle'), talkPage: text('tpage'),
    voice: body.voice ?? '', heard: Number(body.heard ?? 0), subs: !!el('subs')?.classList.contains('on'), subsText: text('subs'),
    lines: here ? el('ttext')?.querySelectorAll('.ln').length ?? 0 : 0, nowLines: here ? el('ttext')?.querySelectorAll('.ln.now').length ?? 0 : 0,
    speaker: text('twho'), nowWho: here ? el('ttext')?.querySelector('.ln.now')?.getAttribute('data-who') ?? '' : '',
    nowName: here ? el('ttext')?.querySelector('.ln.now b')?.textContent ?? '' : '',
    listening: el('tlisten')?.getAttribute('aria-pressed') === 'true', hush: !!el('talk')?.classList.contains('hush'),
    lineClicks: some('#ttext .ln'), journalPlay: some('#jbody .jplay'),
    deskTitle: text('dtitle'), deskKids: el('dbody')?.children.length ?? 0,
    title: text('chtitle'), objective: text('objective'), net: text('net'),
    savedCh: Number((body.saved ?? '0:0').split(':')[0]), savedStep: Number((body.saved ?? '0:0').split(':')[1]), play: text('play'),
    runs: Number(body.runs ?? 0), wins: Number(body.wins ?? 0), won: body.won ?? '', cleared: Number(body.cleared ?? 0),
  };
});
