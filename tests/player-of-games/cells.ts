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
  const here = w.location.pathname.startsWith('/games/player-of-games/');
  const links = d.querySelectorAll('a[href="/games/player-of-games/"]');
  const body = (d.body?.dataset ?? {}) as DOMStringMap;
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'cycle', 'live', 'free', 'chapters', 'career', 'codex', 'help', 'settings', 'go', 'alt1', 'alt2', 'skip', 'autoplay', 's-log', 'talk', 'pause', 'pause2', 'resume', 'quit', 'concede', 'p-settings', 'end', 'hint', 'confirm', 'undo', 'fast', 'o-auto', 'o-marks']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]') as HTMLElement | null;
  const canvas = el('scene') as HTMLCanvasElement | null;
  const bar = d.querySelector<HTMLElement>('#sheet .pbar')?.dataset;
  const small = here ? [...d.querySelectorAll<HTMLElement>('#menu button, #menu2 button, #sheet .actions button, #s-tools button, #choices button, #h-tr button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 40 || r.width < 40);
  }).length : 0;
  const card = d.querySelector('#sheet .card')?.getBoundingClientRect();
  // Text over the scene keeps to the edges: nothing in the central fifth, and no words pinned to the board.
  const W = w.innerWidth, H = w.innerHeight;
  const layer = here && !body.sheet && !body.loading ? (body.screen === 'play' ? el('hud') : body.screen === 'story' ? el('story') : null) : null;
  let middle = 0, stray = 0;
  if (layer) for (const n of layer.querySelectorAll<HTMLElement>('#h-tl, #h-tc, #h-seats, #h-say, #banner, #h-feed, #h-info, #h-bl, #h-tip, #h-bc, #h-br, #talk, #choices, #s-top')) {
    if (!n.getClientRects().length) continue;
    for (const t of [n, ...n.querySelectorAll<HTMLElement>('*')]) {
      if (![...t.childNodes].some(c => c.nodeType === 3 && /[\p{L}\p{N}]/u.test(c.textContent ?? ''))) continue;
      const r = t.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      if (x > W * 0.4 && x < W * 0.6 && y > H * 0.42 && y < H * 0.58) middle++;
    }
  }
  if (layer) for (const b of layer.querySelectorAll('button')) {
    const r = b.getBoundingClientRect(); if (r.width && (r.left < -2 || r.top < -2 || r.right > W + 2 || r.bottom > H + 2)) stray++;
  }
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Player of Games'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    mode: body.mode ?? '', sheet: body.sheet ?? '', sheetShown: shown('sheet'), won: el('sheet')?.dataset.won === '1',
    title: d.querySelector('#sheet h2')?.textContent ?? '',
    fits: !card || (card.left >= -1 && card.right <= w.innerWidth + 1 && card.top >= -1 && card.bottom <= w.innerHeight + 1),
    panels: ['title', 'story', 'hud'].filter(shown),
    dialog: dialog ? dialog.dataset.kind || dialog.id : '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, middle, stray, pinned: here ? /[\p{L}\p{N}]/u.test(text('pins')) : false,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    tier: ['min', 'low', 'medium', 'high', 'ultra'].indexOf(canvas?.dataset.quality ?? ''), relief: ['min', 'low', 'medium', 'high', 'ultra'].indexOf(canvas?.dataset.relief ?? ''),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    ch: body.ch ?? '', beat: Number(body.beat ?? 0), talk: body.talk ?? '', line: text('text'), voice: body.voice ?? '',
    choices: d.querySelectorAll('#choices button').length,
    pick: all('#choices button, #sheet [data-choice], #sheet [data-draft]'),
    prep: all('#sheet [data-prep]'), tiles: all('#sheet [data-game], #sheet [data-tac]'), tabs: all('#sheet [data-tab], dialog [data-tab]'),
    games: click(d.querySelector('#sheet [data-tab="games"]')), cups: click(d.querySelector('#sheet [data-game="elements"]')),
    chapters: all('dialog [data-ch]'), acts: all('#hud [data-act], #hand button'),
    days: Number(d.querySelector<HTMLElement>('#sheet .days')?.dataset.days ?? 0),
    bar: bar ? [Number(bar.focus), Number(bar.standing), Number(bar.insight)] : null,
    kind: h.kind ?? '', phase: h.phase ?? '', over: h.over === '1',
    round: n('round'), rounds: n('rounds'), turn: n('turn'), me: n('me'), orders: n('orders'), hand: n('hand'), pieces: n('pieces'), score: n('score'), players: n('players'),
    hp: n('hp'), ply: n('ply'), rows: d.querySelectorAll('#h-tc .prow').length, cards: d.querySelectorAll('#hand button').length,
    endOn: !!el('end') && !(el('end') as HTMLButtonElement).disabled,
    net: body.net ?? '', runs: Number(body.runs ?? 0), record: text('record'),
  };
});
