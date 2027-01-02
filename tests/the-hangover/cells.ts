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
  const here = w.location.pathname.startsWith('/games/the-hangover/');
  const links = d.querySelectorAll('a[href="/games/the-hangover/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const c: Record<string, any> = {};
  let small = '', crowded = '';
  if (here) {
    for (const id of ['play', 'chapters', 'board', 'sides', 'settings', 'help', 'credits', 'modeOnline', 'modeSolo', 'back', 'startChapter', 'pauseBtn', 'boardBtn', 'resume', 'pauseBoard', 'retry', 'skipScene', 'pauseChapters', 'pauseSettings', 'quit', 'again', 'next', 'replay', 'home', 'prompt', 'skip', 'tab-sound', 'tab-picture', 'tab-keys', 'tab-photos', 'tab-said', 'set-easy', 'set-subs']) c[id] = click(el(id));
    c.ch1 = click(d.querySelector('.chap[data-i="0"]'));
    c.ch7 = click(d.querySelector('.chap[data-i="6"]'));
    c.ch4 = click(d.querySelector('.chap[data-i="3"]'));
    c.scene2 = click(d.querySelector('.scene[data-k="1"]'));
    c.side = click(d.querySelector('.side'));
    c.choice = click(d.querySelector('#menu .opt:not(:disabled)'));
    c.choice2 = click(d.querySelector('#menu .opt:last-child'));
    c.pal = click(d.querySelector('#party .pal:not(.me)'));
    for (const e of d.querySelectorAll<HTMLElement>('#screens .btn, #screens .seg button, #screens .tabs button, #corner button, #menu .opt')) {
      const r = e.getBoundingClientRect(); if (r.width > 0 && (r.height < 43 || r.width < 43)) { small = e.id || e.className; break; }
    }
    if (shown('hud') && b.screen === 'play') {
      const W = w.innerWidth, H = w.innerHeight;
      for (const id of ['goal', 'timer', 'meters', 'title', 'note', 'sub', 'hint', 'caption', 'prompt', 'cue', 'menu', 'card', 'pack', 'party']) {
        const e = el(id); if (!e || e.hidden || !e.textContent || !e.getClientRects().length) continue;
        const r = e.getBoundingClientRect();
        if (r.width && r.height && r.right > W * 0.38 && r.left < W * 0.62 && r.bottom > H * 0.42 && r.top < H * 0.58) { crowded = id; break; }
      }
    }
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('game') as HTMLCanvasElement | null;
  return {
    c, small, crowded,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Hangover'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: b.screen ?? '', menu: el('screens')?.dataset.name ?? '',
    ready: here && !!b.screen && !['boot', 'loading', 'error'].includes(b.screen),
    panels: el('screens')?.children.length ?? 0,
    hud: shown('hud'), loading: shown('loading'),
    dialog: !!dialog, close: click(dialog?.querySelector('#labs-close, [data-close]')),
    online: !!el('labs-open'),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('.chap').length, scenes: d.querySelectorAll('.scene').length,
    company: d.querySelectorAll('.seg [aria-pressed="true"]').length,
    done: n('done'), at: n('at'), photos: n('photos'), runs: n('runs'), net: b.net ?? '', peers: n('peers'), guests: n('guests'),
    chapter: b.chapter ?? '', scene: n('scene'), score: n('score'), state: b.state ?? '', clues: n('clues'), who: b.who ?? '', cine: b.cine === '1', game: b.game ?? '',
    sub: shown('sub') ? text('sub') : null, choices: shown('menu') ? d.querySelectorAll('#menu .opt').length : -1,
    prompt: shown('prompt') ? text('prompt') : null, cue: shown('cue'),
    final: Number(el('final')?.dataset.v ?? -1), play: text('play'), why: text('why'),
  };
});
