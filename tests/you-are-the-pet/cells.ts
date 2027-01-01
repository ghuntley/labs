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
  const links = d.querySelectorAll('a[href="/games/you-are-the-pet/"]');
  const ids = ['play', 'resumeRun', 'party', 'closet', 'help', 'go', 'retry', 'giveUp', 'again', 'endParty', 'home', 'next', 'leave', 'pause', 'resume', 'restart', 'quit', 'settings', 'mute', 'pauseHelp', 'pauseSettings', 'skipLesson'];
  const open = d.querySelector('dialog[open]');
  const stage = el('game');
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button.round')).filter(b => b.getClientRects().length);
  const pet = (w as any).pet;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Raise Your Human'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready: w.location.pathname === '/games/you-are-the-pet/' && !!ds.screen,
    screen: ds.screen ?? '', mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '', owner: ds.owner ?? '', lesson: ds.lesson ?? '',
    inWorld: ds.score !== undefined,
    score: num('score'), hearts: num('hearts'), tummy: num('tummy'), fun: num('fun'), zaps: num('zaps'), x: num('x'), y: num('y'), width: num('w'),
    day: num('day'), muts: num('muts'), beeps: num('beeps'), clock: num('clock'), best: num('best'), runs: num('runs'), wins: num('wins'),
    peers: num('peers'), pets: num('pets'),
    panels: ['title', 'card', 'evolve', 'over', 'ending', 'podium'].filter(shown).join(','),
    modal: open?.id ?? '',
    pauseShown: shown('pause'),
    choices: d.querySelectorAll('#choices button').length,
    choice: click(d.querySelector('#choices button')),
    goals: d.querySelectorAll('#cardGoals li').length,
    final: Number(el('finalScore')?.dataset.v ?? -1),
    rows: d.querySelectorAll('#standings li').length,
    worn: d.querySelectorAll('#skins [aria-pressed="true"]').length,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    piloted: !!pet?.piloted, retries: pet?.run?.retries ?? 0,
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    done: click(open?.querySelector('[data-close], #labs-close')),
  };
});
