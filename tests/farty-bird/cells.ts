import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null) => {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return n.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { fingerprint: getFingerprint(n), point } } : null;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/farty-bird/"]');
  const game = w.location.pathname === '/games/farty-bird/';
  const ids = ['play', 'battle', 'wardrobe', 'again', 'overBattle', 'home', 'pause', 'resume', 'restart', 'quit', 'settings', 'help', 'mute', 'skip', 'leave', 'pauseSettings'];
  const open = d.querySelector('dialog[open]');
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button')).filter(b => b.getClientRects().length);
  const stage = el('game');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Farty Bird'),
    entry: click(links[0] ?? null),
    ready: game && !!ds.screen,
    screen: ds.screen ?? '', mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '',
    score: num('score'), gates: num('gates'), gas: num('gas'), toots: num('toots'), mult: num('mult'),
    alive: ds.alive === '1', rip: ds.rip === '1', y: num('y'), best: num('best'), runs: num('runs'),
    peers: num('peers'), flock: num('flock'),
    panels: ['title', 'over', 'podium'].filter(shown).join(','),
    modal: open?.id ?? '',
    final: Number(el('finalScore')?.dataset.v ?? -1),
    finalBest: Number((el('finalBest')?.textContent ?? '').replace(/\D/g, '')),
    goals: d.querySelectorAll('#goals li').length,
    rows: d.querySelectorAll('#standings li').length,
    picked: d.querySelectorAll('#birdList [aria-pressed="true"]').length + d.querySelectorAll('#hatList [aria-pressed="true"]').length,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.length >= 2 && bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    pauseShown: shown('pause'),
    width: w.innerWidth,
    piloted: !!(w as any).farty?.world?.__pilot,
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    done: click(open?.querySelector('[data-close], #labs-close') ?? null),
    stage: click(stage),
    online: !!el('labs-open'),
  };
});
