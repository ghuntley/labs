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
  const here = w.location.pathname.startsWith('/games/feed/');
  const links = d.querySelectorAll('a[href="/games/feed/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'rush', 'chapgo', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'tochapters', 'journal2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'insight', 'autobtn', 'prompt', 'o-muted', 'ehome', 'rite', 'siftkeep', 'siftskip', 'dance']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="2"]'));
    clicks.other = click(d.querySelector('[data-ch="6"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.first = click(d.querySelector('[data-scene="2.1"]'));
    clicks.flight = click(d.querySelector('[data-scene="6.2"]'));
    clicks.buy = click(d.querySelector('#ads .ad:not([hidden]) .yes'));
    clicks.dismiss = click(d.querySelector('#ads .ad:not([hidden]) .no'));
    clicks.choice = click(d.querySelector('#choices button:not(:disabled)'));
    clicks.target = click(d.querySelector('#targets button'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, #talkbar button, #siftrow button')].filter(x => {
    const r = x.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Words floating in the middle of play. Answers docked along an edge are exempt.
  const W = w.innerWidth, H = w.innerHeight;
  const astray = here && b.mode ? ['tl', 'targets', 'vitals', 'banner', 'warn', 'prompt', 'bark', 'hint', 'feed', 'rite', 'sift', 'ads', 'profile', 'party', 'judge', 'talktext'].filter(id => {
    const e = el(id); if (!e || !e.textContent || e.closest('#talk.choosing') || (id === 'judge' && !e.classList.contains('on'))) return false;
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) return false;
    const x = (r.left + r.width / 2) / W, y = (r.top + r.height / 2) / H;
    return x > 0.3 && x < 0.7 && y > 0.34 && y < 0.66;
  }).join() : '';
  return {
    astray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Feed'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: b.screen ?? '',
    ready: here && !!b.screen && b.screen !== 'loading' && b.screen !== 'error',
    playing: !!b.mode,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    toast: shown('toast'), hud: shown('hud'), result: shown('result'), talk: shown('talk'), rite: shown('rite'), sift: shown('sift'), dance: shown('dance'), ads: shown('ads'), profile: shown('profile'), vitals: shown('vitals'), goalbox: shown('goalbox'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    scene: b.scene ?? '', mode: b.mode ?? '', progress: n('progress'), peers: n('peers'), mark: b.mark ?? '',
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    play: text('playlabel'), banner: text('bkicker'),
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    riteLabel: text('ritelabel'), pips: text('ritepips'), siftHead: text('sifthead'), siftYes: text('siftyes'), siftNo: text('siftno'), siftCount: text('siftcount'),
    feed: b.feed ?? '', credit: n('credit'), hype: n('hype'), aware: n('aware'), cards: n('cards'), cardText: d.querySelector('#ads .ad p')?.textContent ?? '', siftText: text('sifttext'),
    runs: n('runs'), cleared: n('cleared'),
  };
});
