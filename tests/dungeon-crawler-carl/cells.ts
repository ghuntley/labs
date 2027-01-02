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
  const here = w.location.pathname.startsWith('/games/dungeon-crawler-carl/');
  const links = d.querySelectorAll('a[href="/games/dungeon-crawler-carl/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'chapters', 'settings', 'help', 'btn-pause', 'btn-menu', 'btn-gift', 'resume', 'restart', 'quit', 'skipstep', 'settings2', 'o-muted', 'o-auto', 'talkbox', 'skip', 'auto', 'openbox', 'openall', 'crafthit', 'menuclose', 'retry', 'deadquit', 'next', 'endquit', 'prompt', 'unlockall']) clicks[id] = click(el(id));
  const some = (sel: string) => here ? [...d.querySelectorAll(sel)].slice(0, 6).map(click).filter(Boolean) : [];
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, .sq, .close, #talkctl button, #choices button, #tabs button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // words in the middle of the gameplay screen, outside the full-screen menu
  let midText = '';
  const hud = here && shown('hud') && body.screen === 'play' && ['play', 'talk'].includes(body.mode ?? '') ? el('hud') : null;
  if (hud) {
    const W = w.innerWidth, H = w.innerHeight;
    for (const part of d.querySelectorAll<HTMLElement>('#top, #bc, #intro, #talkbox, #plates, #marker')) {
      const R = part.getBoundingClientRect();
      if (part.id !== 'plates' && (!R.height || R.bottom < H * 0.38 || R.top > H * 0.62)) continue;
      const walk = d.createTreeWalker(part, 4);
      for (let t = walk.nextNode(); t && !midText; t = walk.nextNode()) {
        const e = t.parentElement;
        if (!e || !t.textContent?.trim() || !e.getClientRects().length || w.getComputedStyle(e).visibility === 'hidden' || +w.getComputedStyle(e).opacity === 0) continue;
        const range = d.createRange(); range.selectNodeContents(t);
        for (const q of range.getClientRects()) if (q.width && q.right > W * 0.3 && q.left < W * 0.7 && q.bottom > H * 0.38 && q.top < H * 0.62) { midText = (e.closest('[id]')?.id ?? '') + ': ' + t.textContent.slice(0, 40); break; }
      }
    }
  }
  const tb = here && shown('talk') ? el('talkbox')!.getBoundingClientRect() : null;
  return {
    here, midText, talkLow: !tb || tb.height === 0 || (w.innerHeight - tb.bottom < 60 && tb.bottom <= w.innerHeight + 1),
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Dungeon Crawler Carl'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '', mode: here ? body.mode ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu'].filter(shown),
    open: ['talk', 'ask', 'boxes', 'craft', 'cmenu', 'dead', 'end'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, choices: some('#choices button'), tabs: some('#tabs button'), items: some('#menubody button'), chapters: some('.chs button'),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    picked: d.querySelectorAll('#diffs [aria-checked="true"]').length + d.querySelectorAll('#modes [aria-checked="true"]').length,
    ch: n('ch'), beat: n('beat'), hp: n('hp'), max: n('max'), mana: n('mana'), maxmana: n('maxmana'), lvl: n('lvl'), score: n('score'), gold: n('gold'), kills: n('kills'),
    hype: n('hype'), foes: n('foes'), kind: h.kind ?? '', peers: n('peers'), slots: n('slots'),
    shownHp: text('hpbar'), shownLvl: text('lvl'), shownSlots: el('hotbar')?.children.length ?? 0, roster: el('roster')?.children.length ?? 0,
    line: text('talktext'), goal: text('goaltext'), goalShown: shown('goal'), choiceN: el('choices')?.children.length ?? 0,
    tab: el('menubody')?.dataset.tab ?? '', tabsOn: d.querySelectorAll('#tabs [aria-selected="true"]').length,
    net: text('net'), final: Number(el('end')?.dataset.score ?? 0), endCh: Number(el('end')?.dataset.ch ?? 0), stats: el('endstats')?.children.length ?? 0,
    savedCh: Number((body.saved ?? '').split('.')[0] || 0), savedBeat: Number((body.saved ?? '').split('.')[1] || 0),
    playLabel: text('playlabel'), playSub: text('playsub'),
    runs: Number(body.runs ?? 0), seen: (body.seen ?? '').split(' '),
  };
});
