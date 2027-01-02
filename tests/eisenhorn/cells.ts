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
  const here = w.location.pathname.startsWith('/games/eisenhorn/');
  const links = d.querySelectorAll('a[href="/games/eisenhorn/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'purge', 'codex', 'settings', 'help', 'pause', 'resume', 'restart', 'skipbeat', 'quit', 'settings2', 'cgo', 'cagain', 'sgo', 'squit', 'next', 'skip', 'replay', 'autovoice', 'pgo', 'pfocus', 'prompt', 'leave', 'o-hints', 'o-subtitles']) clicks[id] = click(el(id));
    clicks.opt = click(d.querySelector('#panel .opt-b:not(:disabled)'));
    clicks.opt2 = click(d.querySelectorAll('#panel .opt-b:not(:disabled)')[1]);
    clicks.perk = click(d.querySelector('#sperks button'));
    clicks.chapter = click(d.querySelectorAll('#chlist button')[1]);
    clicks.tab = click(d.querySelectorAll('#tabs button')[2]);
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .close, .talkbar button, #panel button, #cgo')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Text over the middle of the view, or spilling off screen.
  const W = w.innerWidth, H = w.innerHeight;
  const stray: string[] = [];
  if (here && body.screen === 'play') for (const id of ['tl', 'tr', 'stance', 'peers', 'resolve', 'toasts', 'boss', 'banner', 'callout', 'caption', 'hint', 'prompt', 'leave', 'vitals', 'talk']) {
    const e = el(id); if (!e || !e.getClientRects().length || e.style.visibility === 'hidden') continue;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.left < -2 || r.right > W + 2 || r.top < -2 || r.bottom > H + 2) stray.push(id + ' off screen');
    if (r.left < W * 0.6 && r.right > W * 0.4 && r.top < H * 0.6 && r.bottom > H * 0.4) stray.push(id + ' mid-screen');
  }
  for (const id of ['panel', 'rite']) {
    const e = el(id); if (!here || !e || e.hidden || !e.getClientRects().length) continue;
    const r = e.getBoundingClientRect();
    if (W - r.right > 40 && H - r.bottom > 40 && r.top > 140) stray.push(id + ' not docked');
    if (r.left < W * 0.45 && r.top < H * 0.4 && r.right > W * 0.55 && r.width > W * 0.6 && r.height > H * 0.6) stray.push(id + ' covers the view');
  }
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Eisenhorn'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu', 'card', 'summary'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    tier: canvas?.dataset.quality ?? '', effects: canvas?.dataset.effects ?? '', shaderErrors: Number(canvas?.dataset.shaderErrors ?? 0),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    phase: body.phase ?? '', ui: h.ui ?? '', step: h.step ?? '', type: h.type ?? '', mode: h.mode ?? '',
    boxes: ['talk', 'panel', 'rite'].filter(shown),
    line: text('line'), options: d.querySelectorAll('#panel .opt-b').length, solved: d.querySelectorAll('#panel .opt-b.right').length,
    meters: [...d.querySelectorAll('#panel .vrow output')].map(o => Number(o.textContent)),
    ch: n('ch'), beat: n('beat'), score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    rad: n('rad'), stance: text('stancename'),
    live: h.hp !== undefined, hp: n('hp'), max: n('max'), shownHp: Number(text('hpv')), foes: n('foes'), found: n('found'),
    place: text('place'), goal: text('goal'), chapter: text('chapter'), net: text('net'), peers: n('peers'),
    voice: body.voice ?? '', voiced: Number(body.voiced ?? 0), replay: shown('replay'),
    nosubs: !!el('talk')?.classList.contains('nosubs'),
    kind: el('summary')?.dataset.kind ?? '', final: Number(el('summary')?.dataset.score ?? 0), stats: el('sstats')?.children.length ?? 0,
    perks: d.querySelectorAll('#sperks button').length, title: text('stitle'),
    runs: Number(body.runs ?? 0),
    at: h.at ?? '', savedAt: el('play')?.dataset.at ?? '', playLabel: text('play'), goLabel: text('cgo'),
    left: here ? JSON.parse(w.sessionStorage?.getItem('eh-left') || 'null') : null,
  };
});
