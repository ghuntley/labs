import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const num = (s: string | null | undefined) => Number((s ?? '').replace(/[^0-9.-]/g, ''));
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!node.contains(d.elementFromPoint(point.x, point.y))) return undefined;
    return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const links = d.querySelectorAll('a[href="/games/frog-crossing/"]');
  const ds = d.body?.dataset ?? ({} as DOMStringMap);
  const canvas = el('scene') as HTMLCanvasElement | null;
  const dialog = d.querySelector('dialog[open]');
  const ids = ['play', 'again', 'home', 'pause', 'resume', 'quit', 'mute', 'open-frogs', 'open-help', 'open-settings', 'p-settings', 'p-help', 'o-frogs'];
  const visibleButtons = ids.map(el).filter(b => b && b.getClientRects().length) as HTMLElement[];
  const hearts = Array.from(d.querySelectorAll('#hearts svg'));
  const breakdown = Array.from(d.querySelectorAll('#o-break dd')).reduce((s, n) => s + num(n.textContent), 0);
  const shake = el('s-shake') as HTMLInputElement | null;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Leapfrog Rally'),
    entry: click(links[0]),
    // The catalogue outgrows the window: scroll until the link shows.
    seek: links[0] && links[0].getBoundingClientRect().bottom > w.innerHeight
      ? { ScrollDown: { origin: { x: w.innerWidth / 2, y: w.innerHeight / 2 }, distance: 400 } } : undefined,
    ready: ds.ready === '1',
    failed: ds.screen === 'error',
    screen: ds.screen ?? '',
    width: w.innerWidth,
    views: ['title', 'hud', 'paused', 'over'].filter(shown).join(),
    dialog: dialog?.id ?? '',
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    tappable: visibleButtons.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    run: Number(ds.run ?? 0),
    rows: Number(ds.rows ?? 0),
    row: Number(ds.row ?? 0),
    x: Number(ds.x ?? 0),
    hearts: Number(ds.hearts ?? 0),
    heartsShown: hearts.filter(h => !h.classList.contains('lost')).length,
    heartsDrawn: Number(el('hearts')?.dataset.n ?? -1),
    score: Number(ds.score ?? 0),
    hops: Number(ds.hops ?? 0),
    leaps: Number(ds.leaps ?? 0),
    flies: Number(ds.flies ?? 0),
    pack: Number(ds.pack ?? 0),
    live: Number(ds.live ?? 0),
    state: ds.state ?? '',
    breakdown,
    missions: d.querySelectorAll(ds.screen === 'over' ? '#o-missions li' : '#t-missions li').length,
    best: num(el('t-best')?.textContent),
    muted: el('mute')?.getAttribute('aria-pressed') === 'true',
    calm: !!d.body?.classList.contains('calm'),
    shake: Number(shake?.value ?? 0),
    frog: el('myfrog')?.textContent ?? '',
    buttons: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    close: click(dialog?.querySelector('.close')),
    ember: click(d.querySelectorAll('#frog-grid .frogcard')[1]),
    reduce: click(el('s-reduced')),
  };
});
