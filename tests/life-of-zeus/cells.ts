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
  const links = d.querySelectorAll('a[href="/games/life-of-zeus/"]');
  const ids = ['play', 'resumeRun', 'coop', 'chapters', 'wardrobe', 'help', 'go', 'retry', 'overQuit', 'again', 'endCoop', 'home', 'next', 'leave', 'pause', 'resume', 'restart', 'quit', 'settings', 'mute', 'pauseHelp', 'pauseSettings'];
  const open = d.querySelector('dialog[open]');
  const stage = el('game');
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button.round')).filter(b => b.getClientRects().length);
  const z = (w as any).zeus;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Long Live Zeus'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready: w.location.pathname === '/games/life-of-zeus/' && !!ds.screen,
    screen: ds.screen ?? '', mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '', form: ds.form ?? '', state: ds.state ?? '', boss: ds.boss ?? '',
    inWorld: ds.score !== undefined, errors: num('errors'),
    score: num('score'), hp: num('hp'), maxHp: num('maxHp'), storm: num('storm'), x: num('x'), y: num('y'), foes: num('foes'),
    ch: num('ch'), boons: num('boons'), best: num('best'), runs: num('runs'), lives: num('lives'), reached: num('reached'),
    peers: num('peers'), gods: num('gods'), wave: num('wave'),
    panels: ['title', 'card', 'boon', 'over', 'ending', 'podium'].filter(shown).join(','),
    modal: open?.id ?? '',
    pauseShown: shown('pause'),
    choices: d.querySelectorAll('#choices button').length,
    choice: click(d.querySelector('#choices button')),
    cardTitle: el('cardTitle')?.textContent ?? '',
    why: el('overWhy')?.textContent ?? '',
    final: Number(el('finalScore')?.dataset.v ?? -1),
    rows: d.querySelectorAll('#standings li').length,
    worn: d.querySelectorAll('#mantles [aria-pressed="true"]').length + d.querySelectorAll('#gods [aria-pressed="true"]').length,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    piloted: !!z?.piloted, falls: z?.run?.stats.falls ?? 0, t: z?.world?.t ?? 0,
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    done: click(open?.querySelector('[data-close], #labs-close')),
  };
});
