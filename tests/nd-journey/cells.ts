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
  const links = d.querySelectorAll('a[href="/games/nd-journey/"]');
  const ids = ['play', 'race', 'legsBtn', 'endless', 'help', 'settings', 'who', 'pause', 'resume', 'restart', 'unstick', 'quit', 'pauseHelp', 'pauseSettings', 'next', 'again', 'home', 'bRip', 'bPlus', 'bMinus'];
  const open = Array.from(d.querySelectorAll('dialog[open]')).pop();
  const stage = el('game'), canvas = el('view') as HTMLCanvasElement | null;
  const axes = Array.from(d.querySelectorAll<HTMLElement>('#axes .axis'));
  const controls = ['bRip', 'bPlus', 'bMinus', 'pause'].map(el).filter(b => b && b.getClientRects().length) as HTMLElement[];
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Higher Dimensions'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: ds.screen ?? '',
    ready: w.location.pathname === '/games/nd-journey/' && !!ds.screen && ds.screen !== 'loading' && ds.screen !== 'error',
    inRun: ds.mode !== undefined,
    mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '', focus: ds.focus ?? '', result: ds.result ?? '',
    coords: ds.h ? ds.h.split(',').length : 0,
    dims: num('dims'), leg: num('leg'), lift: num('lift'), score: num('score'), snacks: num('snacks'), donuts: num('donuts'), prog: num('prog'),
    shifts: num('shifts'), rips: num('rips'), time: num('time'), peers: num('peers'), racers: num('racers'), round: num('round'), done: num('done'),
    x: num('x'), y: num('y'), stars: num('stars'), runs: num('runs'), unlocked: num('unlocked'), best: num('best'), charging: num('charging'),
    panels: ['title', 'hud', 'results'].filter(shown).join(','),
    modal: open?.id ?? '',
    shownDims: Number(el('dimN')?.textContent ?? 0),
    rows: axes.length, picked: axes.filter(a => a.getAttribute('aria-pressed') === 'true').map(a => a.querySelector('b')?.textContent).join(''),
    final: Number(el('rScore')?.dataset.v ?? -1),
    goals: d.querySelectorAll('#goals li').length, goalsMet: d.querySelectorAll('#goals li.ok').length,
    legs: d.querySelectorAll('#legList .leg').length, openLegs: d.querySelectorAll('#legList .leg:not([disabled])').length,
    crew: d.querySelectorAll('#crew .mate').length,
    standings: shown('standings') ? d.querySelectorAll('#standings li').length : -1,
    record: el('record')?.textContent ?? '',
    drawn: !!canvas && canvas.width > 50 && canvas.height > 50,
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    small: controls.filter(b => b.offsetWidth < 44 || b.offsetHeight < 44).length,
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    axis: click(axes[axes.length - 1]),
    close: click(open?.querySelector('[data-close], #labs-close')),
  };
});
