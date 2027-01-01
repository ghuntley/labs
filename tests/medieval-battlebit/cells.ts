import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/medieval-battlebit/');
  const links = d.querySelectorAll('a[href="/games/medieval-battlebit/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'side', 'diff', 'settings', 'help', 'pause', 'resume', 'redeploy', 'quit', 'go', 'again', 'home', 'giveup', 'o-hints', 'classes-knight', 'classes-sapper', 'classes-ranger', 'classes2-warden']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #hudbtns button, .dlg .x, .classes button, #spawnlist button, #giveup')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  const checked = (id: string) => [...(el(id)?.querySelectorAll('[aria-checked=true]') ?? [])].map(b => (b as HTMLElement).dataset.cls).join();
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Bannerbreak'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.score !== undefined,
    panels: ['title', 'deploy', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    board: shown('board'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    pick: checked('classes'), pick2: checked('classes2'),
    spawns: el('spawnlist')?.children.length ?? 0,
    chosen: el('spawnlist')?.querySelectorAll('[aria-pressed=true]').length ?? 0,
    score: n('score'), kills: n('kills'),
    hp: n('hp'), maxhp: n('maxhp'),
    us: n('us'), them: n('them'), max: n('max'),
    shownUs: Number(text('tk-us')), shownThem: Number(text('tk-them')),
    flags: el('flags')?.children.length ?? 0,
    owned: n('owned'), ownedShown: el('flags')?.querySelectorAll('.own').length ?? 0,
    state: h.state ?? '', cls: h.cls ?? '', veh: h.veh ?? '',
    x: n('x'), z: n('z'), men: n('men'), throws: n('throws'), swings: n('swings'),
    mates: n('mates'), rows: el('squad')?.children.length ?? 0,
    humans: n('humans'),
    online: h.online === '1',
    net: text('net'),
    downed: shown('downed'),
    final: Number(el('results')?.dataset.score ?? 0),
    title: text('rtitle'),
    stats: el('rstats')?.children.length ?? 0,
    runs: Number(body.runs ?? 0),
  };
});
