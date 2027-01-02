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
  const here = w.location.pathname.startsWith('/games/dark-city/');
  const links = d.querySelectorAll('a[href="/games/dark-city/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'shift', 'm-live', 'm-solo', 'book', 'settings', 'help', 'back', 'pause', 'bookbtn', 'resume', 'restart', 'skipstep', 'quit', 'tochapters', 'book2', 'settings2', 'rgo', 'rquit', 'next', 'skip', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    for (const i of [0, 1, 2, 3, 4]) clicks['ch' + i] = click(d.querySelector(`#chaplist [data-ch="${i}"]`));
    clicks.choice = click(d.querySelector('#opts-list button'));
    clicks.choice2 = click(d.querySelector('#opts-list button:last-child'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #bookbtn, [data-close], #talkbar button, #opts-list button')].filter(e => {
    const r = e.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).map(e => e.id || e.textContent || '').join(',') : '';
  let crowded = '';
  if (here && shown('hud') && b.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['where', 'goal', 'meter', 'clue', 'caption', 'prompt', 'hint', 'line', 'who', 'choice', 'talkbar', 'failed', 'feed', 'net']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent) continue;
      let r: DOMRect = e.getBoundingClientRect();
      if (['line', 'who', 'caption', 'hint', 'goal', 'where'].includes(id)) { const g = d.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); }
      if (r.width && r.height && r.right > W * 0.38 && r.left < W * 0.62 && r.bottom > H * 0.4 && r.top < H * 0.6) { crowded = id; break; }
    }
  }
  return {
    crowded, small,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Dark City'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? b.screen ?? '' : '',
    ready: here && !!b.screen && b.screen !== 'loading' && b.screen !== 'error',
    loading: shown('loading') && !el('loading')!.classList.contains('done'),
    panels: ['title', 'select', 'pausemenu', 'ending', 'result'].filter(shown),
    hud: shown('hud'), subs: shown('subs'), choice: shown('choice'), meter: shown('meter'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chaplist [data-ch]').length,
    company: d.querySelectorAll('#modes [aria-checked="true"]').length,
    ch: b.ch ?? '', score: n('score'), scene: n('scene'), beat: n('beat'), task: b.task ?? '', mode: b.mode ?? '', peers: n('peers'),
    where: text('where'), goal: text('goal'), net: text('net'), line: text('line'), choices: el('opts-list')?.children.length ?? 0,
    label: text('mlabel'), final: Number(el('result')?.dataset.score ?? 0),
    runs: n('runs'), cleared: n('cleared'),
  };
});
