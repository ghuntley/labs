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
  const here = w.location.pathname.startsWith('/games/afterburner/');
  const links = d.querySelectorAll('a[href="/games/afterburner/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'solo', 'hangar', 'settings', 'help', 'pause', 'resume', 'restart', 'quit', 'again', 'continue', 'home', 'o-autoFire']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .dlg .close')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Burn Vector'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    flying: h.score !== undefined,
    panels: ['title', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    score: n('score'),
    shownScore: Number(text('score').replaceAll(',', '')),
    armor: n('armor'),
    shownArmor: Number(text('armorv')),
    lives: n('lives'),
    icons: el('lives')?.children.length ?? 0,
    missiles: n('missiles'),
    ammo: text('ammov'),
    locks: n('locks'),
    stage: n('stage'),
    stageName: text('stagename'),
    phase: h.phase ?? '',
    kills: n('kills'),
    shots: n('shots'),
    rolls: n('rolls'),
    squad: n('squad'),
    rows: el('squad')?.children.length ?? 0,
    online: h.online === '1',
    net: text('net'),
    x: n('x'), y: n('y'),
    final: Number(el('results')?.dataset.score ?? 0),
    stats: el('rstats')?.children.length ?? 0,
    rank: text('rrank'),
    runs: Number(body.runs ?? 0),
  };
});
