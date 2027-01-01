import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null, fx = 0.5, fy = 0.5) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width * fx, y: r.top + r.height * fy };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
    return undefined;
  };
  const here = w.location.pathname.startsWith('/games/chess-dota/');
  const links = d.querySelectorAll('a[href="/games/chess-dota/"]');
  const screen = d.body?.dataset.screen ?? '';
  const h: DOMStringMap = (here && el('hud')?.dataset) || {};
  const n = (k: string) => Number(h[k] ?? 0);
  const ids = ['play', 'hero-0', 'hero-1', 'hero-2', 'hero-3', 'hero-4', 'hero-5', 'rung-0', 'rung-1', 'rung-5', 'm-ladder', 'go-0', 'go-1', 'op-0', 'op-1', 'op-3', 'm-live', 'live-coop', 'live-vs', 'm-private', 'pv-create', 'pv-join',
    'm-settings', 'm-help', 'panel-close', 'l-cancel', 'l-ai', 'resume', 'p-quit', 'p-restart', 'p-settings', 'p-help', 'p-side', 'r-again', 'r-menu',
    'ab-0', 'ab-1', 'ab-2', 'ab-3', 'ab-4', 'quick', 'shopbtn', 'shop-x', 'buy', 'sell', 'buy-boots', 'buy-salve', 'buy-blade', 'it-0', 'recall', 'tal-0', 'tal-1',
    'h-menu', 'h-scores', 'h-ping', 'ping-1', 'ping-0', 'h-center', 'guide-x', 'scores', 'lost-solo', 'lost-menu'];
  const b: Record<string, any> = {};
  if (here) for (const id of ids) b[id] = click(el(id));
  const canvas = here ? (el('scene') as HTMLCanvasElement | null) : null;
  const field = (fx: number, fy: number) => click(canvas, fx, fy);
  const hud = here && shown('hud') ? el('hud')! : null;
  const outside = hud ? ['top', 'clk-a', 'clk-b', 'h-menu', 'minimap', 'dock', 'ab-0', 'ab-4', 'shopbtn'].filter((id) => {
    const r = el(id)?.getBoundingClientRect();
    return r && r.width > 0 && (r.left < -1 || r.top < -1 || r.right > w.innerWidth + 1 || r.bottom > w.innerHeight + 1);
  }).length : 0;
  const probe = (w as any).gambitProbe;
  const foe = hud && probe?.foes ? probe.foes().find((f: any) => f.sx > 40 && f.sy > 80 && f.sx < w.innerWidth - 40 && f.sy < w.innerHeight - 200) : null;
  const ready = (i: number) => { const a = el('ab-' + i); return !!a && !/cool|locked|nomana/.test(a.className); };
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Gambitfall'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen,
    ready: here && ['title', 'play', 'pause', 'results', 'lobby'].includes(screen),
    title: shown('title'), hud: !!hud, pause: shown('pause'), results: shown('results'), lobby: shown('lobby'), panel: shown('panel'),
    dialog: !!d.querySelector('dialog[open]'),
    close: click(el('labs-close')),
    b,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    picks: here ? d.querySelectorAll('.pick[aria-checked="true"]').length : 0,
    levels: here ? d.querySelectorAll('#title .rung[aria-checked="true"]').length : 0,
    rung: here ? Number(el('title')?.dataset.rung ?? 0) : 0, sel: here ? Number(el('title')?.dataset.stage ?? 0) : 0,
    lockedRungs: here ? d.querySelectorAll('#title .rung.locked').length : 0,
    ca: n('ca'), cb: n('cb'), cap: n('cap'), stage: n('stage'), banked: n('banked'), tempo: n('tempo'),
    faceA: text('clock-a'), faceB: text('clock-b'),
    unlock: text('r-unlock'), ladderBlock: here && !!el('r-lad'),
    t: n('t'), hp: n('hp'), maxhp: n('maxhp'), mana: n('mana'), gold: n('gold'), lvl: n('lvl'), items: n('items'), charges: n('charges'),
    moves: n('moves'), casts: n('casts'), gambits: n('gambits'), buys: n('buys'), attacks: n('attacks'), kills: n('kills'),
    humans: n('humans'), hero: n('hero'), team: n('team'), talents: n('talents'), x: n('x'), z: n('z'),
    dead: h.dead === '1', over: h.over === '1', online: h.online === '1',
    shop: shown('shop'), scores: shown('scores'), death: shown('death'), finale: shown('finale'), talentsOpen: shown('talents'),
    can: [0, 1, 2, 3, 4].map(ready),
    slots: here ? d.querySelectorAll('#items .it.full').length : 0,
    lvlText: text('lvl'), scoreSum: Number(text('sc-a')) + Number(text('sc-b')),
    chips: here ? d.querySelectorAll('.chip').length : 0,
    garbage: !!hud && /NaN|undefined|\[object/.test(hud.textContent ?? ''),
    outside,
    outcome: here ? d.querySelector('#r-body h1')?.textContent ?? '' : '',
    score: here ? Number(text('r-score').replace(/,/g, '')) : 0,
    rows: here ? d.querySelectorAll('#r-body tbody tr').length : 0,
    ground: field(0.5, 0.3) || field(0.4, 0.4) || field(0.6, 0.45) || field(0.3, 0.5),
    side: field(0.62, 0.42) || field(0.38, 0.42),
    foe: foe ? field(foe.sx / w.innerWidth, foe.sy / w.innerHeight) : undefined,
    map: click(el('minimap'), 0.5, 0.4),
    width: w.innerWidth, height: w.innerHeight,
  };
});
