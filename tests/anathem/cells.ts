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
  const here = w.location.pathname.startsWith('/games/anathem/');
  const links = d.querySelectorAll('a[href="/games/anathem/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'arena', 'chapters', 'codex', 'settings', 'help', 'pause', 'resume', 'restart', 'skip', 'quit', 'next', 'rnext', 'qnext', 'dnext', 'dretry', 'dquit', 'settings2', 'o-muted', 'o-subs', 'b-voice', 'side-rhetor', 'side-incanter', 'side-any', 'offline', 'pick-rhetor', 'pick-incanter', 'b-journal', 'prompt', 'pw0']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .close, #card .row button, #qopts button, #rnext, #qnext, #b-voice')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Words keep to the edges. On small screens the clear centre is that of the view a docked panel leaves open.
  const astray: string[] = [];
  if (here && shown('hud')) {
    const W = w.innerWidth, H = w.innerHeight, lay = body.lay, dock = el('dock')!;
    let cw = W, ch = H, c0 = 0;
    if (el('hud')!.classList.contains('docked') && lay !== 'wide') for (const c of [...dock.children] as HTMLElement[]) {
      if (!c.offsetHeight) continue; const r = c.getBoundingClientRect(); if (lay === 'tall') ch = Math.min(ch, r.top); else cw = Math.min(cw, r.left);
    }
    if (ch < H) { c0 = el('tr')!.getBoundingClientRect().bottom; ch -= c0; }
    for (const id of ['tl', 'versus', 'feed', 'banner', 'toast', 'alert', 'hint', 'prompt', 'subs', 'powers', 'vlor', 'card', 'reader', 'ask', 'prail', 'pfoot']) {
      const e = id === 'subs' ? el(id)!.firstElementChild as HTMLElement : el(id)!;
      if (!e.offsetWidth || !e.offsetHeight || w.getComputedStyle(e).visibility === 'hidden') continue;
      const r = e.getBoundingClientRect();
      if (Math.min(r.right, cw * 0.6) - Math.max(r.left, cw * 0.4) > 4 && Math.min(r.bottom, c0 + ch * 0.6) - Math.max(r.top, c0 + ch * 0.4) > 4) astray.push(id);
    }
  }
  const num = (id: string) => Number(text(id).replaceAll(',', ''));
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Anathem'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'), dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    tab: click(d.querySelector('#tabs [aria-selected="false"]')), chapter: click(d.querySelector('#chlist button[data-ch="14"]')),
    chapters: d.querySelectorAll('#chlist button').length,
    option: click(d.querySelector('#qopts button:not(:disabled)')),
    clicks, small, astray: astray.join(' '), lay: body.lay ?? '',
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '',
    lens: (() => { const s = el('o-dof') as HTMLInputElement | null; return !s ? -1 : s.nextElementSibling?.textContent === Math.round(Number(s.value) * 100) + '%' ? Number(s.value) : 9; })(),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    playing: h.ph !== undefined, mode: h.mode ?? '', ph: h.ph ?? '', ch: n('ch'), score: n('score'), read: n('read'), n: n('n'), reading: n('reading') === 1,
    f: n('f'), ins: n('ins'), pips: d.querySelectorAll('#insight i.on').length, powers: el('pbtns')?.children.length ?? 0,
    shownScore: num('score'), live: n('live') === 1, players: n('players'), rows: el('roster')?.children.length ?? 0, answered: n('shown') === 1,
    card: shown('card'), reader: shown('reader'), ask: shown('ask'), board: shown('board'), why: shown('qwhy'),
    options: [...d.querySelectorAll('#qopts button')].filter(b => b.textContent!.length > 1).length, correct: d.querySelectorAll('#qopts .ok').length,
    rtext: text('rtext'), title: text('ctitle'), objective: text('objective'), net: text('net'),
    result: h.result === undefined ? -1 : n('result'), grade: Number(el('card')?.dataset.grade ?? 0),
    voice: body.voice ?? '', voiced: Number(body.voiced ?? 0), subs: shown('subs'), subtext: text('subtext'), lit: d.querySelectorAll('.seg.lit, #ask.lit').length,
    subsInside: !shown('subs') || (() => { const r = el('subs')!.firstElementChild!.getBoundingClientRect(); return r.left >= -1 && r.right <= w.innerWidth + 1 && r.top >= -1 && r.bottom <= w.innerHeight + 1; })(),
    saved: body.saved ?? '', auto: /quick|autoplay/.test(w.location.search),
    offline: el('offline')?.getAttribute('aria-pressed') === 'true', runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0), play: text('play'),
  };
});
