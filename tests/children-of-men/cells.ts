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
  const here = w.location.pathname.startsWith('/games/children-of-men/');
  const links = d.querySelectorAll('a[href="/games/children-of-men/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'run', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipstep', 'quit', 'tochapters', 'journal2', 'settings2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'prompt', 'docclose', 'card', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    clicks.ch3 = click(d.querySelector('[data-ch="2"]'));
    clicks.ch5 = click(d.querySelector('[data-ch="4"]'));
    clicks.ch12 = click(d.querySelector('[data-ch="11"]'));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.choice2 = click(d.querySelector('#choices button:last-child'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, #talkbar button, #choices button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Words drawn across the middle of the picture.
  let crowded = '';
  if (here && shown('hud')) {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['chapter', 'goal', 'count', 'timer', 'meter', 'alert', 'btitle', 'bsub', 'hint', 'caption', 'over', 'prompt', 'game-act', 'dash', 'line', 'who', 'choices', 'talkbar', 'cardtitle', 'cardtext', 'docbox', 'feed']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent) continue;
      let r: DOMRect = e.getBoundingClientRect();
      if (id === 'line' || id === 'who') { const g = d.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); }
      if (r.width && r.height && r.right > W * 0.38 && r.left < W * 0.62 && r.bottom > H * 0.4 && r.top < H * 0.6) { crowded = id; break; }
    }
  }
  return {
    crowded,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Children of Men'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: shown('loading') && !el('loading')!.classList.contains('done'),
    playing: h.state !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), talk: shown('talk'), card: shown('card'), doc: shown('doc'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chaplist [data-ch]').length,
    company: d.querySelectorAll('#modes [aria-checked="true"]').length,
    score: n('score'), scene: n('scene'), step: n('step'), state: h.state ?? '', peers: n('peers'), got: n('done'),
    name: text('chapter'), goal: text('goal'), net: text('net'), line: text('line'), choices: el('choices')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
