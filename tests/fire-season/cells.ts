import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const ds = d.body?.dataset ?? {};
  const n = (k: string) => Number(ds[k] ?? 0);
  const hit = (node: Element | null | undefined, x: number, y: number) =>
    node && node.contains(d.elementFromPoint(x, y)) ? { Click: { point: { x, y }, fingerprint: getFingerprint(node) } } : undefined;
  const click = (node: Element | null | undefined) => {
    if (!node?.getClientRects().length) return undefined;
    const r = node.getBoundingClientRect();
    return hit(node, r.left + r.width / 2, r.top + r.height / 2);
  };
  const q = (s: string) => click(d.querySelector(s));
  const links = d.querySelectorAll('a[href="/games/fire-season/"]');
  const view = el('view') as HTMLCanvasElement | null;
  const app = (w as any).__tfb;
  const g = app?.game;
  const onMap = (x: number, y: number) => { if (!app || ds.screen !== 'play') return undefined; const [sx, sy] = app.view.toScreen(x, y); return hit(view, sx, sy); };
  const trail = g?.map.trails[0];
  const fire = g?.phase === 'fire' ? g.liveIncidents()[0] : undefined;
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const small = [...d.querySelectorAll<HTMLElement>('#tools button, #topBtns button, #tabs button, #b-go, #title .titleMenu > button, #diffs button')]
    .filter(b => b.getClientRects().length && (b.offsetHeight < 44 || b.offsetWidth < 44)).map(b => b.id || b.className);
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Total Fire Ban'),
    entry: click(links[0]),
    ready: ds.ready === '1',
    screen: ds.screen ?? '',
    phase: ds.phase ?? '',
    modal: ds.modal ?? '',
    tool: ds.tool ?? '',
    live: ds.live === 'true',
    cash: n('cash'), score: n('score'), day: n('day'), homes: n('homes'), fleet: n('fleet'), fires: n('fires'),
    peers: n('peers'), breaks: n('breaks'), hr: n('hr'), alert: n('alert'), busy: n('busy'), bust: n('bust'),
    graded: g ? g.stats.trails : 0, burns: g ? g.stats.burns : 0, busts: g ? g.stats.busts : 0, chases: g ? g.stats.chases : 0,
    crewOk: !g || g.crew.every((v: any) => v.morale >= 0 && v.morale <= 100 && v.fatigue >= 0 && v.fatigue <= 100),
    runs: Number(d.body?.dataset.runs ?? 0),
    locked: !!view && view.width > 0 && w.getComputedStyle(view).touchAction === 'none',
    small,
    hud: shown('hud'), title: shown('title'), card: shown('modal'), passed: shown('passed'),
    overflow: d.documentElement.scrollWidth > w.innerWidth + 1,
    c: {
      play: click(el('b-play')), go: click(el('b-go')), goNow: click(el('b-goNow')), ok: click(el('b-ok')), next: click(el('b-next')),
      again: click(el('b-again')), opt: q('.opt:not(.off)'), resume: click(el('b-resume')), after: click(el('b-after')), alert: click(el('alert')),
      air: click(el('tab-air')), crew: click(el('tab-crew')), plan: click(el('tab-plan')), mates: click(el('tab-mates')),
      lease: click(el('lease-duster')), brk: click(el('tool-break')), trail: click(el('tool-trail')), burn: click(el('tool-burn')),
      drop: click(el('tool-air')), trucks: click(el('tool-crew')), menu: click(el('b-menu')), ff: click(el('b-ff')),
      job: q('.job'),
    },
    map: {
      brk: onMap(26, 19), burn: onMap(30, 36), mid: onMap(34, 30),
      trail: trail ? onMap(trail.x, trail.y) : undefined,
      fire: fire ? onMap(fire.mx, fire.my) : undefined,
    },
  };
});
