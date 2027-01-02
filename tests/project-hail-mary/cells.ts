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
  const all = (sel: string) => [...d.querySelectorAll(sel)].map(click).filter(Boolean);
  const count = (sel: string) => d.querySelectorAll(sel).length;
  const here = w.location.pathname.startsWith('/games/project-hail-mary/');
  const links = d.querySelectorAll('a[href="/games/project-hail-mary/"]');
  const body = (d.body?.dataset ?? {}) as DOMStringMap;
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'live', 'free', 'chapters', 'codex', 'help', 'settings', 'go', 'alt1', 'alt2', 'back', 'skip', 'autoplay', 'replay', 's-log', 's-codex', 'talk', 'pause', 'pause2', 'resume', 'restart', 'skipit', 'quit', 'p-settings', 'p-help', 'hint', 'rules', 'call', 'role0', 'role1', 'reveal', 'o-hints', 'o-captions', 'resume-free']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]') as HTMLElement | null;
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('#menu button, #menu2 button, #sheet .actions button, #s-tools button, #choices button, #h-tr button, #h-ctl button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 32 || r.width < 32);
  }).length : 0;
  const card = d.querySelector('#sheet .card')?.getBoundingClientRect();
  // Text over the scene keeps to the edges: nothing in the central fifth.
  const W = w.innerWidth, H = w.innerHeight;
  const layer = here && !body.sheet && !body.loading ? (body.screen === 'play' ? el('hud') : body.screen === 'story' ? el('story') : null) : null;
  let middle = 0, stray = 0;
  if (layer) for (const box of layer.querySelectorAll<HTMLElement>('#h-left, #h-right, #h-feed, #h-side, #h-bot, #talk, #choices, #s-top')) {
    if (!box.getClientRects().length) continue;
    for (const t of [box, ...box.querySelectorAll<HTMLElement>('*')]) {
      const words = [...t.childNodes].filter(c => c.nodeType === 3 && /[\p{L}\p{N}]/u.test(c.textContent ?? ''));
      for (const c of words) {
        const g = d.createRange(); g.selectNodeContents(c);
        const r = g.getBoundingClientRect(); if (!r.width || !r.height) continue;
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        if (x > W * 0.4 && x < W * 0.6 && y > H * 0.42 && y < H * 0.58) middle++;
      }
    }
  }
  if (layer) for (const b of layer.querySelectorAll('button')) {
    const r = b.getBoundingClientRect(); if (r.width && (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2)) stray++;
  }
  const score = /^(\d+) pts · (\d+)\/(\d+)$/.exec(text('score'));
  const tier = (k?: string) => ['min', 'low', 'medium', 'high', 'ultra'].indexOf(k ?? '');
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Project Hail Mary'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    mode: body.mode ?? '', sheet: body.sheet ?? '', sheetShown: shown('sheet'),
    title: d.querySelector('#sheet h2')?.textContent ?? '', card: text('sheet'),
    fits: !card || (card.left >= -1 && card.right <= W + 1 && card.top >= -1 && card.bottom <= H + 1),
    panels: ['title', 'story', 'hud'].filter(shown),
    dialog: dialog ? dialog.dataset.kind || dialog.id : '', close: click(dialog?.querySelector('#dlg-close, #labs-close')),
    clicks, small, middle, stray,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    tier: tier(canvas?.dataset.quality), relief: tier(canvas?.dataset.relief),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    ch: body.ch ?? '', beat: Number(body.beat ?? 0), talk: body.talk ?? '', line: text('text'), voice: body.voice ?? '', set: body.set ?? '',
    choices: count('#choices button'), pick: all('#choices button'),
    tiles: all('#sheet [data-p]'), tabs: all('#sheet [data-tab], dialog [data-tab]'),
    tab1: click(d.querySelector('#sheet [data-tab="1"]')), vocab: click(d.querySelector('#sheet [data-p="vocab"]')),
    chapters: all('dialog [data-ch]'), chapterCount: count('dialog [data-ch]'),
    acts: all('#h-ctl button, #calls button'),
    kind: h.kind ?? '', stage: n('stage'), me: n('me'), over: h.over ?? '', turn: h.turn ?? '', check: h.check ?? '', checking: shown('h-check'),
    prog: n('prog'), of: n('of'), moves: n('n'), mounted: h.n !== undefined,
    name: text('h-title'), goal: d.querySelector('#h-goal .g span')?.textContent ?? '',
    seats: count('#h-crew .seat'), mine: count('#h-crew .seat.me'),
    pips: count('#h-tl .pips i'), now: count('#h-tl .pips i.now'),
    ctl: count('#h-ctl > *'),
    pad: count('#h-ctl .pad button'), keys: count('#h-ctl .keys .key'), opts: count('#h-ctl .opt'), answers: count('#h-ctl .talk button:not(#again)'), dials: count('#h-ctl .dial'), gauges: count('#h-ctl .gauge'),
    engines: count('#h-ctl .eng'), tanks: count('#h-ctl .tank'), tended: count('#h-ctl .tank.tended'), beats: count('#h-ctl .beats i'),
    net: body.net ?? '', pill: (el('net') as HTMLElement | null)?.dataset.s ?? '',
    solved: Number(body.solved ?? 0), score: score ? Number(score[1]) : -1, shift: score ? Number(score[2]) : -1, shifts: score ? Number(score[3]) : -1,
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0), record: text('record'), play: text('play'),
  };
});
