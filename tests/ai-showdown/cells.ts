import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null | undefined) => {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return n.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { fingerprint: getFingerprint(n), point } } : null;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/ai-showdown/"]');
  const ids = ['play', 'coop', 'rounds', 'wardrobe', 'next', 'home', 'pause', 'resume', 'restart', 'quit', 'settings', 'help', 'mute', 'skip', 'leave', 'pauseSettings', 'pauseHelp'];
  const open = d.querySelector('dialog[open]');
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button')).filter(b => b.getClientRects().length);
  const stage = el('game');
  const g = (w as any).lc;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Ludicrous Compute'),
    entry: click(links[0]), hasLink: links.length > 0,
    ready: w.location.pathname === '/games/ai-showdown/' && !!ds.screen,
    screen: ds.screen ?? '', mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '',
    a: num('a'), b: num('b'), target: num('target'), load: num('load'), round: num('round'), x: num('x'), y: num('y'),
    crew: num('crew'), peers: num('peers'), perks: num('perks'), total: num('total'), boosts: num('boosts'),
    cleared: num('cleared'), rounds: num('rounds'), cups: num('cups'),
    t: g?.m ? g.m.t : 0, tries: g?.run?.tries ?? 0, hosted: !!g?.crew?.mirror,
    panels: ['title', 'result', 'perks', 'podium'].filter(shown).join(','),
    modal: open?.id ?? '',
    won: !el('result')?.classList.contains('lost'),
    shownTotal: Number(el('resTotal')?.dataset.v ?? -1),
    stats: d.querySelectorAll('#resStats div').length,
    offers: d.querySelectorAll('#perkList .perk').length,
    rows: d.querySelectorAll('#standings li').length,
    picked: d.querySelectorAll('#lookList [aria-pressed="true"]').length,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    pauseShown: shown('pause'),
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    perk: click(d.querySelector('#perkList .perk')),
    done: click(open?.querySelector('[data-close], #labs-close')),
  };
});
