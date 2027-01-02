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
  const here = w.location.pathname.startsWith('/games/snow-crash/');
  const links = d.querySelectorAll('a[href="/games/snow-crash/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'race', 'chapters', 'online', 'library', 'settings', 'help', 'pause', 'resume', 'restart', 'skipbeat', 'quit', 'dgo', 'dalt', 'dquit', 'settings2', 'o-muted', 'o-after', 'skip', 'auto']) clicks[id] = click(el(id));
  if (here) { clicks.chapter11 = click(d.querySelector('#chlist [data-ch="11"]')); clicks.chapter3 = click(d.querySelector('#chlist [data-ch="3"]')); clicks.choice = click(d.querySelector('#choices button')); clicks.line = click(el('line')); clicks.hear = click(d.querySelector('#liblist .hear')); }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .close, #debrief button, #talkbar button, #chlist button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Snow Crash'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    playing: h.mode !== undefined,
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'), debrief: shown('debrief'), talk: shown('talk'), puzzle: shown('puzzle'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chlist [data-ch]').length,
    mode: h.mode ?? '', state: h.state ?? '', ch: n('ch'), beat: n('beat'), hp: n('hp'), prog: n('prog'), phase: n('phase'),
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    meters: [...d.querySelectorAll('#meters b')].map(b => Number(b.textContent)),
    rows: el('roster')?.children.length ?? 0, mine: d.querySelectorAll('#roster li.me').length,
    chap: text('chap'), objective: text('objective'), net: text('net'), line: text('text'),
    final: Number(el('debrief')?.dataset.score ?? 0), won: el('debrief')?.dataset.won === '1', stats: el('dstats')?.children.length ?? 0,
    kicker: text('dkicker'), runs: Number(body.runs ?? 0),
    coda: h.coda === '1', roam: h.roam === '1', voiced: h.heard !== undefined, voice: h.voice ?? '', heard: n('heard'), skip: text('skip'),
    auto: el('auto')?.getAttribute('aria-pressed') === 'true', sub: !!el('sub')?.classList.contains('on'), card: !!el('card')?.classList.contains('on'),
    centred: here ? [...d.querySelectorAll<HTMLElement>('.dock > :not(#puzzle):not(#feed), #talk > *')].filter(e => {
      if (!e.getClientRects().length) return false;
      const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2 / w.innerWidth, y = (r.top + r.bottom) / 2 / w.innerHeight;
      return r.height > 0 && x > 0.35 && x < 0.65 && y > 0.35 && y < 0.65;
    }).length + (text('marks') ? 1 : 0) : 0,
    label: text('playlbl'), at: el('play')?.dataset.at ?? '', info: text('info'), saving: !/[?&](quick|autoplay)/.test(w.location.search),
    mark: (() => { try { const m = JSON.parse(w.localStorage.getItem('snow-crash.mark-v1') || 'null'); return m ? { at: `${m.ch}.${m.b}`, i: Number(m.spot?.i ?? 0) } : null; } catch { return null; } })(),
    volume: (el('o-voice') as HTMLInputElement | null)?.value ?? null,
    // farthest any visible sword streak strays from its blade, when the debug handle is there
    stray: (((w as any).SC?.view?.fx?.trails || []) as any[]).reduce((m, t) => !t.mesh.visible ? m : Math.max(m, t.pts.length > 1 && t.last && t.pos.every(Number.isFinite) ? t.pts[0].b.distanceTo(t.last.b) : 99), 0),
    dof: (el('o-dof') as HTMLInputElement | null)?.value ?? null, quality: canvas?.dataset.quality ?? '',
  };
});
