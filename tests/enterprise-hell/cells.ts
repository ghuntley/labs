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
  const links = d.querySelectorAll('a[href="/games/enterprise-hell/"]');
  const ids = ['play', 'continue', 'howBtn', 'setBtn', 'begin', 'setupBack', 'clockIn', 'nextDay', 'nightQuit', 'again', 'toTitle', 'pauseBtn', 'mapBtn', 'goal', 'resume', 'quit', 'sheetClose', 'cupBtn'];
  const g = (w as any).eh, s = g?.w?.s;
  const opts = Array.from(d.querySelectorAll('#dlg .opt'));
  const stage = el('game');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Circle Back'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready: w.location.pathname === '/games/enterprise-hell/' && !!ds.screen,
    screen: ds.screen ?? '', panel: ds.panel ?? '', dialog: ds.dialog ?? '', mode: ds.mode ?? '', net: ds.net ?? '',
    inRun: ds.score !== undefined,
    score: num('score'), day: num('day'), rank: num('rank'), tasks: num('tasks'), peers: num('peers'), floor: num('floor'), x: num('x'),
    shipped: num('shipped'), promos: num('promos'), clock: num('clock'), energy: num('energy'), standing: num('standing'), best: num('best'), runs: num('runs'),
    attended: s?.stats.attended ?? 0, piloted: !!g?.bot, seen: g?.seenPanels ?? 0,
    read: !!s && (s.tasks.some((t: any) => t.needs.some((n: any) => n.read && (n.lead >= 0 || n.got))) || s.stats.shipped > 0 || !!g?.bot), walking: !!(g?.w?.auto || g?.w?.travel),
    visible: ['title', 'setup', 'card', 'hud'].filter(shown).join(','),
    modal: shown('modal'), sheet: shown('panel'), dock: shown('dock'),
    options: opts.length, enabled: opts.filter(o => !o.classList.contains('off')).length,
    opt: click(opts.find(o => o.classList.contains('hot') && !o.classList.contains('off')) ?? opts.find(o => !o.classList.contains('off'))),
    lastOpt: click(opts[opts.length - 1]),
    picked: d.querySelectorAll('#starts .pick.on').length + d.querySelectorAll('#depts .pick.on').length,
    start3: click(d.querySelector('[data-start="3"]')), dept2: click(d.querySelector('[data-dept="2"]')),
    nav: ['cal', 'time', 'people', 'office'].map(k => click(d.querySelector(`[data-panel="${k}"]`))),
    stance: click(d.querySelectorAll('.stances button')[2]),
    sheetFill: el('sheetBody')?.children.length ?? 0,
    final: Number(el('finalScore')?.dataset.v ?? -1),
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: Array.from(d.querySelectorAll<HTMLElement>('#nav button')).every(b => !b.offsetWidth || (b.offsetWidth >= 44 && b.offsetHeight >= 44)),
    online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
  };
});
