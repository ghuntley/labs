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
  const here = w.location.pathname.startsWith('/games/recursion/');
  const links = d.querySelectorAll('a[href="/games/recursion/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'coop', 'settings', 'about', 'pauseb', 'resume', 'skipg', 'restart', 'recap', 'psettings', 'quit', 'next', 'again', 'home', 'close', 'skip', 'prompt', 'echob', 'nameb', 'o-muted', 'o-subtitles', 'o-assist']) clicks[id] = click(el(id));
    clicks.option = click(d.querySelector('#opts button:not(:disabled)'));
    clicks.todo = click(d.querySelector('#todo button'));
    clicks.ch1 = click(d.querySelector('[data-ch="1"]'));
    clicks.ch14 = click(d.querySelector('[data-ch="14"]'));
  }
  const canvas = el('view') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pauseb, #close, .chs button, #opts button, #skip, #side button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  // Text whose box reaches into the middle of the gameplay screen (see layout.mjs).
  const stray: string[] = [];
  const hudEl = here ? el('hud') : null;
  if (hudEl && !hudEl.hidden && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['where', 'card', 'goal', 'toast', 'score', 'net', 'linkbox', 'crew', 'hint', 'caption', 'sub', 'prompt', 'ask', 'gauge']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent?.trim()) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && w.getComputedStyle(e).visibility !== 'hidden' && r.left < W * 0.7 && r.right > W * 0.3 && r.top < H * 0.6 && r.bottom > H * 0.4) stray.push(id);
    }
  }
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Recursion'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu', 'result'].filter(shown),
    hud: shown('hud'),
    sheet: shown('sheet') ? el('sheet')!.dataset.sheet ?? '' : '',
    dialog: !!d.querySelector('dialog[open]'),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('.chs button').length,
    live: h.score !== undefined, mode: h.mode ?? '', kind: h.kind ?? '',
    ch: n('ch'), sc: n('sc'), step: n('step'), score: n('score'), prog: n('prog'), echo: n('echo'),
    shownScore: Number(text('score').replaceAll(',', '')),
    sub: shown('sub'), ask: shown('ask'), gauge: shown('gauge'), meter: shown('meter'), goalShown: shown('goal'), prompt: shown('prompt'), skip: shown('skip'), echoBtn: shown('echob'),
    options: d.querySelectorAll('#opts button').length,
    voice: h.voice ?? '', voiced: n('voiced'), vpack: h.vpack ?? '',
    subHidden: !!el('sub')?.classList.contains('mute'),
    voiceVol: el('o-voice') ? Number((el('o-voice') as HTMLInputElement).value) : -1,
    line: text('line'), goal: text('goalt'), chap: text('chap'), net: text('net'),
    crew: el('crew')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), resk: text('resk'),
    runs: Number(body.runs ?? 0), cases: Number(body.cases ?? 0), playLabel: text('playt'), chaps: text('chaps'),
    mark: (() => { try { const s = JSON.parse(w.localStorage.getItem('recursion.mark-v1') || 'null'); return s ? [s.ch, s.sc, s.step, s.sub, s.done] : null; } catch { return null; } })(),
  };
});
