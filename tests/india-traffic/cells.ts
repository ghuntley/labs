import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!node.contains(d.elementFromPoint(point.x, point.y))) return undefined;
    return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const links = d.querySelectorAll('a[href="/games/india-traffic/"]');
  const ds = d.body?.dataset ?? ({} as DOMStringMap);
  const n = (k: string) => Number(ds[k] ?? 0);
  const canvas = el('scene') as HTMLCanvasElement | null;
  const dialog = d.querySelector('dialog[open]');
  const ids = ['play', 'tHelp', 'tSettings', 'tOnline', 'close', 'quit', 'btnPause', 'btnRadio', 'btnSound', 'btnShout', 'mapBtn', 'prompt' ];
  const buttons = Array.from(d.querySelectorAll('#title button, #topbar button, #panel header button, #panel .btn')) as HTMLElement[];
  const text = (id: string) => el(id)?.textContent ?? '';
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Horn OK Please'),
    entry: click(links[0]),
    seek: links[0] && links[0].getBoundingClientRect().bottom > w.innerHeight
      ? { ScrollDown: { origin: { x: w.innerWidth / 2, y: w.innerHeight / 2 }, distance: 400 } } : undefined,
    ready: ds.ready === '1',
    failed: ds.screen === 'error',
    screen: ds.screen ?? '',
    views: ['title', 'hud'].filter(shown).join() + (dialog ? ',panel' : ''),
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    tappable: buttons.filter(b => b.getClientRects().length).every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    mode: ds.mode ?? '',
    cash: n('cash'), stars: n('stars'), x: n('x'), z: n('z'), hp: n('hp'), speed: n('speed'),
    peers: n('peers'), honks: n('honks'), cars: n('cars'), done: n('done'), runs: n('runs'), perks: n('perks'), station: n('station'),
    job: ds.job ?? '', ctx: ds.ctx ?? '', down: ds.down ?? '', net: ds.net ?? '',
    tab: dialog ? d.querySelector('#tabs [aria-selected="true"]')?.getAttribute('data-tab') ?? 'menu' : '',
    cashText: text('cash'),
    objective: text('objTitle'),
    play: text('play'),
    cards: d.querySelectorAll('#panelBody .card').length,
    starsDrawn: d.querySelectorAll('#stars svg').length,
    panelText: text('panelBody').slice(0, 4000),
    visited: d.querySelectorAll('#tabs button').length > 0,
    buttons: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    garage: click(d.querySelector('[data-tab="garage"]')),
    jobs: click(d.querySelector('[data-tab="jobs"]')),
    buy: click(d.querySelector('#panelBody .card .btn.go')),
  };
});
