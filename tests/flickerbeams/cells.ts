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
  const here = w.location.pathname.startsWith('/games/flickerbeams/');
  const links = d.querySelectorAll('a[href="/games/flickerbeams/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'settings', 'help', 'skip', 'pause', 'mapbtn', 'resume', 'openchart', 'unstuck', 'quit', 'again', 'home', 'chartclose', 'tab-map', 'tab-forge', 'tab-mem', 'talknext', 'o-hints']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #hudbtns button, .dlg .x, .tabs button, #skip')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Princess Flickerbeams'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.score !== undefined,
    panels: ['title', 'cards', 'pausemenu', 'chart', 'talk', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    score: n('score'),
    shownScore: Number(text('score').replaceAll(',', '')),
    hp: n('hp'), maxhp: n('maxhp'),
    pips: el('hp')?.children.length ?? 0,
    lit: el('hp')?.querySelectorAll('i:not(.off)').length ?? 0,
    kits: n('kits'), maxkits: n('maxkits'),
    ammo: n('ammo'), maxammo: n('maxammo'),
    fil: n('fil'), shownFil: Number(text('fil')),
    region: n('region'), state: h.state ?? '',
    x: n('x'), z: n('z'),
    kills: n('kills'), dashes: n('dashes'), slashes: n('slashes'),
    bosses: n('bosses'), boss: h.boss ?? '', bossBar: shown('boss'), enc: n('enc'),
    allies: n('allies'), rows: el('allies')?.children.length ?? 0,
    online: h.online === '1',
    net: text('net'),
    downed: shown('downed'),
    final: Number(el('results')?.dataset.score ?? 0),
    won: el('results')?.dataset.won === '1',
    stats: el('rstats')?.children.length ?? 0,
    rank: text('rrank'),
    runs: Number(body.runs ?? 0),
  };
});
