import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const num = (id: string) => Number(text(id).replaceAll(',', ''));
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/html-fishgame/');
  const links = d.querySelectorAll('a[href="/games/html-fishgame/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'settings', 'help', 'pause', 'logbtn', 'resume', 'openlog', 'openmap', 'unstuck', 'quit', 'again', 'home', 'logclose', 'tab-fish', 'tab-map', 'tab-stats', 'tab-tackle', 'tab-guns', 'buy-bait', 'shopclose', 'prompt', 'o-hints']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #hudbtns button, .x, .tabs button, .buy, .chip, #prompt')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'html_fishgame'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.coins !== undefined,
    panels: ['title', 'shop', 'log', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    coins: n('coins'), shownCoins: num('coins'), score: n('score'),
    hp: n('hp'), maxhp: n('maxhp'), hpText: num('hptext'),
    held: h.held ?? '', gun: n('gun'), ammo: n('ammo'), mag: n('mag'), line: h.line ?? '',
    reel: shown('reelbox'), cast: shown('castbox'),
    x: n('x'), z: n('z'),
    catches: n('catches'), kills: n('kills'), casts: n('casts'), bought: n('bought'), foes: n('foes'), stage: n('stage'),
    boss: h.boss ?? '', bossBar: shown('boss'), down: h.down === '1', downed: shown('downed'),
    allies: n('allies'), rows: el('crew')?.children.length ?? 0,
    online: h.online === '1', net: text('net'),
    shopCoins: Number(el('shop')?.dataset.coins ?? 0), shopShown: num('shopcoins'), shopItems: el('shoplist')?.children.length ?? 0,
    shopTab: el('shop')?.dataset.tab ?? '', shopBought: Number(el('shop')?.dataset.bought ?? 0),
    final: Number(el('results')?.dataset.score ?? 0),
    won: el('results')?.dataset.won === '1',
    stats: el('rstats')?.children.length ?? 0,
    rank: text('rrank'),
    runs: Number(body.runs ?? 0),
  };
});
