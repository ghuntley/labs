import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const num = (s: string) => Number(s.replaceAll(',', ''));
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/just-send-it/');
  const links = d.querySelectorAll('a[href="/games/just-send-it/"]');
  const b = (here && d.body?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'garage', 'settings', 'help', 'hero-card', 'mute', 'pause', 'resume', 'restart', 'p-help', 'p-settings', 'quit', 'again', 'home', 's-hints', 's-captions', 's-big']) clicks[id] = click(el(id));
  const open = [...d.querySelectorAll('dialog[open]')];
  const top = open.find(x => x.id !== 'd-pause') ?? open[0];
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('#game button, dialog button.btn, dialog .x')].filter(e => {
    if (e.id.startsWith('labs')) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && (r.height < 40 || r.width < 40);
  }).length : 0;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Just Send It!'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: b.screen ?? '',
    ready: here && b.ready === '1',
    racing: b.score !== undefined,
    panels: ['title', 'over'].filter(shown),
    hud: shown('hud'), pauseBtn: shown('pause'), touch: shown('touch'),
    dialogs: open.map(x => x.id),
    dialog: top?.id ?? '',
    close: click(top?.querySelector('[data-close], #labs-close')),
    skin: click(d.querySelector('#skins [data-skin="1"]')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    mode: b.mode ?? '', state: b.state ?? '', net: b.net ?? '', netText: text('net'), joined: b.joined === '1',
    score: n('score'), shownScore: num(text('score')),
    dist: n('dist'), leg: n('leg'), vibes: n('vibes'), sends: n('sends'), stalls: n('stalls'), presses: n('presses'),
    peers: n('peers'), field: n('field'), place: n('place'), x: n('x'), time: n('time'),
    rows: el('board')?.children.length ?? 0, mine: d.querySelectorAll('#board li.me').length,
    perks: el('h-perks')?.children.length ?? 0,
    mult: Number(text('mult').replace('×', '')),
    pops: el('pops')?.children.length ?? 0, feed: el('feed')?.children.length ?? 0,
    prompt: shown('prompt'),
    final: Number(el('r-score')?.dataset.v ?? 0), tally: num(text('r-score')),
    stats: el('r-stats')?.children.length ?? 0, table: el('r-table')?.children.length ?? 0,
    title: text('r-title'),
    runs: n('runs'), best: n('best'), races: n('races'), chosen: n('skin'),
    medals: text('garage-n'),
  };
});
