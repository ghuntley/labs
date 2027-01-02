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
  const here = w.location.pathname.startsWith('/games/children-of-time/');
  const links = d.querySelectorAll('a[href="/games/children-of-time/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'solo', 'chapters', 'codex', 'settings', 'help', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'next', 'skip', 'rgo', 'ralt', 'rquit', 'hint', 'o-muted', 'o-subs', 'o-flow', 'replay', 'flow', 'card']) clicks[id] = click(el(id));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.chapter = click([...d.querySelectorAll('.chap')].find(c => click(c)));
  }
  let kept: any = null;
  try { const all = here ? JSON.parse(w.localStorage.getItem('children-of-time.place-v1') ?? '{}') : {}; kept = Object.values(all).find((m: any) => m.ci === n('ch')) ?? null; } catch { kept = { bad: true }; }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #talk button, #result button, [data-close]')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Text that has strayed into the middle of the view (see edges.mjs).
  let stray = 0;
  if (here && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['tl', 'boss', 'banner', 'tr', 'prompt', 'bark', 'keys', 'tags', 'line', 'who', 'cardbox']) {
      const e = el(id); if (!e || !e.textContent || !e.getClientRects().length) continue;
      if ((id === 'banner' || id === 'bark') && !e.classList.contains('on')) continue;
      if ((id === 'line' || id === 'who') && el('choices')!.children.length) continue;
      if (w.getComputedStyle(e).visibility === 'hidden') continue;
      const range = d.createRange(); range.selectNodeContents(e);
      for (const r of range.getClientRects()) {
        const x = (r.left + r.right) / 2 / W, y = (r.top + r.bottom) / 2 / H;
        if (r.width > 0 && x > 0.3 && x < 0.7 && y > 0.3 && y < 0.7) { stray++; break; }
      }
    }
  }
  const drawn: Record<string, number> = {};
  for (const kv of (canvas?.dataset.drawn ?? '').split(' ').filter(Boolean)) { const [k, v] = kv.split(':'); drawn[k] = Number(v); }
  return {
    here, stray,
    quality: canvas?.dataset.quality ?? '', shaderError: !!canvas?.dataset.shaderError, census: canvas?.dataset.drawn ? drawn : null,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Children of Time'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '', phase: body.phase ?? '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu', 'result'].filter(shown),
    hud: shown('hud'), talk: shown('talk'), puzzle: shown('puzzle'), card: shown('card'), touch: shown('touch'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    chapters: d.querySelectorAll('.chap').length,
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    ch: n('ch'), beat: n('beat'), mode: h.mode ?? '', state: h.state ?? '', prog: n('prog'), peers: n('peers'),
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    hp: n('hp'), shownHp: Number(text('hpv')),
    where: text('where'), objective: text('objective'), net: text('net'), line: text('line'),
    choices: el('choices')?.children.length ?? 0, next: shown('next'),
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1', rtitle: text('rtitle'),
    voice: h.voice ?? '', voiced: n('voiced'),
    runs: Number(body.runs ?? 0), record: text('record'), play: text('play'), place: shown('place') ? text('place') : '',
    kept: kept ? (kept.bad ? 'bad' : `${kept.beat}:${kept.stage}`) : '',
  };
});
