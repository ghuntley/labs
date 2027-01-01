import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const click = (node?: HTMLElement | null, fx = 0.5, fy = 0.5) => {
    if (!node?.getClientRects().length || node.matches(':disabled')) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width * fx, y: r.top + r.height * fy };
    if (node.contains(d.elementFromPoint(point.x, point.y)))
      return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/fire-season/"]');
  const ds = d.body?.dataset ?? {};
  const canvas = el('map') as HTMLCanvasElement;
  const buttons = [...d.querySelectorAll<HTMLElement>('#tools button, #sys button, #play, #retry')].filter(
    b => b.getClientRects().length
  );
  return {
    listed:
      !['/', '/games/'].includes(w.location.pathname) ||
      (links.length === 1 && links[0].textContent === 'Total Fire Ban'),
    entry: click(links[0]),
    width: w.innerWidth,
    screen: ds.screen,
    ready: ds.ready === 'true',
    live: ds.live === 'true',
    phase: ds.phase,
    budget: Number(ds.budget),
    score: Number(ds.score),
    fire: Number(ds.fire),
    day: Number(ds.day),
    players: Number(ds.players),
    hr: ds.hr === 'true',
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    targets: !buttons.length || buttons.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    menu: !!d.querySelector('dialog[open]'),
    over: !!el('over')?.getClientRects().length,
    title: ds.screen === 'title',
    map: click(el('map'), 0.42, 0.48),
    hrChoice: click(d.querySelector('#hrChoices button')),
    clicks: Object.fromEntries(
      ['play', 'season', 'lease', 'retry', 'settings', 'back', 'pause', 'mute'].map(id => [id, click(el(id))])
    ),
    breakTool: click(d.querySelector('[data-tool="break"]')),
  };
});
