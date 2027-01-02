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
  const here = w.location.pathname.startsWith('/games/big-lebowski/');
  const links = d.querySelectorAll('a[href="/games/big-lebowski/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  let crowded = '', small = '';
  if (here) {
    for (const id of ['play', 'chapters', 'league', 'm-live', 'm-solo', 'settings', 'help', 'back', 'pause', 'skip', 'resume', 'restart', 'skipstep', 'quit', 'tochapters', 'log', 'settings2', 'rgo', 'ralt', 'rquit', 'prompt', 'docclose', 'cue', 'o-muted', 'ehome', 'eleague']) clicks[id] = click(el(id));
    for (const i of [0, 1, 2, 3, 22]) clicks['ch' + i] = click(d.querySelector(`[data-ch="${i}"]`));
    clicks.scene = click(d.querySelector('[data-sc="0"]'));
    clicks.choice = click(d.querySelector('#choicelist button'));
    clicks.choice2 = click(d.querySelector('#choicelist button:last-child'));
    for (const e of d.querySelectorAll<HTMLElement>('.menu button, #pause, #skip, .close, #choicelist button, #modes button, #back, #aid')) {
      const r = e.getBoundingClientRect(); if (r.width > 0 && (r.height < 40 || r.width < 40)) { small = e.id || e.textContent || '?'; break; }
    }
    // Words drawn across the middle of the picture.
    if (shown('hud') && !shown('result') && b.screen === 'play') {
      const W = w.innerWidth, H = w.innerHeight;
      const ids = ['chapter', 'goal', 'count', 'timer', 'speed', 'meterlabel', 'hint', 'caption', 'prompt', 'line', 'who', 'choicelist', 'cardtitle', 'cardsub', 'feed', 'tracklabel', 'net'];
      if (el('banner')?.classList.contains('on')) ids.push('btitle', 'bsub');
      for (const id of ids) {
        const e = el(id); if (!e || !e.getClientRects().length || !e.textContent) continue;
        const g = d.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect();
        if (r.width && r.height && r.right > W * 0.4 && r.left < W * 0.6 && r.bottom > H * 0.42 && r.top < H * 0.58) { crowded = id; break; }
      }
    }
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  return {
    crowded, small,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Big Lebowski'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: b.screen ?? '',
    ready: !!b.screen && b.screen !== 'loading' && b.screen !== 'error',
    loading: shown('loading') && !el('loading')!.classList.contains('done'),
    playing: b.mode !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), subs: shown('subs'), card: shown('card'), doc: shown('doc'), cue: shown('cue'), asking: shown('choices'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chaplist [data-ch]').length,
    company: d.querySelectorAll('#modes [aria-checked="true"]').length,
    score: n('score'), ch: n('chap'), scene: n('scene'), mellow: n('mellow'), mode: b.mode ?? '', ctl: b.ctl ?? '', game: b.game ?? '', peers: n('peers'),
    name: text('chapter'), net: text('net'), line: text('line'), choices: el('choicelist')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    runs: n('runs'), cleared: n('cleared'), lens: n('lens'), cam: n('cam'),
  };
});
