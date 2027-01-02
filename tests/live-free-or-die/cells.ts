import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect(), point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/live-free-or-die/');
  const links = d.querySelectorAll('a[href="/games/live-free-or-die/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  let acts: any[] = [];
  if (here) {
    for (const id of ['play', 'chapters', 'free', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'tochapters', 'journal2', 'fgo', 'fskip', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'autobtn', 'skipgame', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="2"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.woods = click(d.querySelector('#scenelist [data-scene="woods"]'));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.tab = click(d.querySelector('#tabs [aria-selected="false"]'));
    acts = [...d.querySelectorAll('#actions button')].map(click).filter(Boolean).slice(0, 6);
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, .card button, #talkbar button, #actions button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  // words of play that stray into the middle of the screen
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && shown('hud') && !shown('result') && !shown('brief') ? ['tl', 'banner', 'hint', 'caption', 'feed', 'bark', 'said', 'talkbar', 'party'].filter(id => {
    const e = el(id); if (!e || !e.getClientRects().length || !e.textContent || e.closest('#side')) return false;
    const r = e.getBoundingClientRect(), x = (r.left + r.right) / 2 / W, y = (r.top + r.bottom) / 2 / H;
    return r.width > 0 && r.height > 0 && x > 0.3 && x < 0.7 && y > 0.34 && y < 0.66;
  }).length : 0;
  return {
    centred,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Live Free or Die'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.state !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), brief: shown('brief'), talk: shown('talk'), side: shown('side'), touch: shown('touch'),
    inMission: !!el('hud')?.classList.contains('playing'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, acts, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    scene: n('scene'), mode: h.mode ?? '', phase: h.phase ?? '', state: h.state ?? '', progress: n('progress'), peers: n('peers'),
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), kicker: text('rkicker'),
    garbled: here && /NaN|undefined|\[object/.test(['tl', 'side', 'result', 'brief'].map(text).join(' ')),
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
