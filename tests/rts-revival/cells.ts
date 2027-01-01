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
  const here = w.location.pathname.startsWith('/games/rts-revival/');
  const links = d.querySelectorAll('a[href="/games/rts-revival/"]');
  const screen = d.body?.dataset.screen ?? '';
  const h: DOMStringMap = (here && el('hud')?.dataset) || {};
  const n = (k: string) => Number(h[k] ?? 0);
  const ids = ['play', 'fac-0', 'fac-1', 'fac-2', 'm-ladder', 'rung-0', 'm-settings', 'm-help', 'm-quick', 'm-private', 'pv-join', 'l-cancel', 'l-ai', 'panel-close',
    'resume', 'p-quit', 'p-restart', 'p-settings', 'r-again', 'r-menu', 's-menu', 's-steward', 's-speed', 'c-army', 'c-home', 'c-attack', 'c-retreat', 'c-hold', 'c-stop',
    'b-1', 'b-2', 'b-3', 'b-4', 'b-5', 't-1', 't-2', 't-3', 't-4', 't-5', 'p-0', 'p-1', 'p-2', 'p-3', 'u-0', 'u-1', 'm-ok', 'm-no', 'doc-0', 'doc-1', 'offer-t', 'g-skip', 'g-find'];
  const b: Record<string, any> = {};
  if (here) for (const id of ids) b[id] = click(el(id));
  const canvas = here ? (el('scene') as HTMLCanvasElement | null) : null;
  const probe = (w as any).crownProbe;
  const info = here && probe?.info ? probe.info() : null;
  const onMap = (p?: { x: number; z: number }) => (p ? click(el('minimap'), p.x / 96, p.z / 96) : undefined);
  const field = (fx: number, fy: number) => click(canvas, fx, fy);
  const hud = here && shown('hud') ? el('hud')! : null;
  const outside = hud ? ['res', 's-menu', 'minimap', 'dock', 'powers'].filter((id) => {
    const r = el(id)?.getBoundingClientRect();
    return r && r.width > 0 && (r.left < -1 || r.top < -1 || r.right > w.innerWidth + 1 || r.bottom > w.innerHeight + 1);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Crownswell'),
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
    factions: here ? d.querySelectorAll('.fac[aria-checked="true"]').length : 0,
    gold: n('gold'), aether: n('aether'), supply: n('supply'), cap: n('cap'), sel: n('sel'), army: n('army'), t: n('t'), blds: n('blds'),
    cmds: n('cmds'), queued: n('queued'), spires: n('spires'), dom: n('dom'), roads: n('roads'), docs: n('docs'), up: n('up'), barracks: n('ready'), steward: n('steward'),
    over: h.over === '1', mode: h.mode ?? '', step: h.step ?? '',
    modebar: shown('modebar'), selPanel: shown('sel'), offer: shown('offer'),
    supplyText: text('r-supply'),
    garbage: !!hud && /NaN|undefined/.test(hud.textContent ?? ''),
    outside,
    outcome: here ? d.querySelector('#r-body h1')?.textContent ?? '' : '',
    score: here ? Number(text('r-score').replace(/,/g, '')) : 0,
    rows: here ? d.querySelectorAll('.stats tbody tr').length : 0,
    foe: onMap(info?.foe), centre: onMap({ x: 48, z: 48 }),
    ground: field(0.5, 0.5) || field(0.45, 0.45) || field(0.55, 0.4),
    width: w.innerWidth, height: w.innerHeight,
  };
});
