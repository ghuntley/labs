import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null | undefined) => {
    if (!n || !n.getClientRects().length || (n as HTMLButtonElement).disabled) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return n.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { fingerprint: getFingerprint(n), point } } : null;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const count = (s: string) => d.querySelectorAll(s).length;
  const links = d.querySelectorAll('a[href="/games/overcooked-duo/"]');
  const ids = ['play', 'local', 'online', 'levels', 'hats', 'cook', 'quickJoin', 'host', 'cancelLobby', 'next', 'again', 'home', 'pause', 'resume', 'restart', 'quit', 'settings', 'help', 'mute', 'pauseSettings', 'pauseHelp'];
  const open = Array.from(d.querySelectorAll('dialog[open]')).pop();
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button')).filter(b => b.getClientRects().length);
  const stage = el('game');
  const g = (w as any).oc, K = g?.K;
  const screen = ds.screen ?? '';
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Overclocked Kitchen'),
    entry: click(links[0]), hasLink: links.length > 0,
    failed: screen === 'error',
    ready: w.location.pathname === '/games/overcooked-duo/' && !!screen && screen !== 'loading' && screen !== 'error',
    screen, mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '', held: ds.held ?? '', partner: ds.partner ?? '',
    score: num('score'), level: num('level'), orders: num('orders'), served: num('served'), rating: num('rating'),
    x: num('x'), z: num('z'), me: num('me'), chef: num('chef'), peers: num('peers'), left: num('left'),
    stars: num('stars'), shifts: num('shifts'), dashes: num('dashes'),
    t: K ? K.t : 0, hosted: !!g?.net?.mirror,
    tally: K ? K.stats.base + K.stats.tips - K.stats.lost : 0,
    platesOk: !K || K.plateCount() === K.plates,
    inside: !K || K.chefs.every((c: any) => c.x >= 0 && c.z >= 0 && c.x <= K.w && c.z <= K.h && (c.fall > 0 || !K.solid(K.tileAt(c.x, c.z)))),
    drivers: g ? g.ctrl.filter(Boolean).length : 0,
    panels: ['title', 'result'].filter(shown).join(','),
    modal: open?.id ?? '',
    won: !el('result')?.classList.contains('lost'),
    shownTotal: Number(el('resTotal')?.dataset.v ?? -1),
    rows: count('#resTally div'), duo: count('#resDuo div'),
    nextShown: shown('next'),
    recipes: count('#briefMenuList .recipe'),
    levels: count('#levelList .level'),
    hats: count('#hatList [aria-pressed="true"]'),
    chefs: count('.chef[aria-pressed="true"]'), partners: count('#title [data-partner][aria-pressed="true"]'),
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    pauseShown: shown('pause'),
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    elon: click(d.querySelector('.chef[data-chef="1"]')),
    swap: click(d.querySelector('#title [data-partner="swap"]')),
    level: click(d.querySelector('#levelList .level:not(:disabled)')),
    done: click(open?.querySelector('[data-close], #labs-close')),
  };
});
