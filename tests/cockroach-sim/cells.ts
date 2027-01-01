import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/cockroach-sim/');
  const links = d.querySelectorAll('a[href="/games/cockroach-sim/"]');
  const ds = d.body?.dataset ?? ({} as DOMStringMap);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'solo', 'open-help', 'open-settings', 'pause', 'resume', 'restart', 'quit', 'again', 'to-title', 'mute', 'cam']) clicks[id] = click(el(id));
    clicks.molt = click(d.querySelector('#choices button'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('view') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.actions button, .stack button, .btns button, #choices button')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const [stock, goal] = (el('stock')?.textContent ?? '0 / 0').split('/').map(Number);
  const g = (w as any).__underfoot?.game;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Underfoot'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    ready: here && ds.ready === 'true',
    fatal: shown('fatal'),
    screen: ds.screen ?? '',
    panels: ['title', 'paused', 'over', 'molt'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close]')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    live: ds.live === 'true',
    score: Number(ds.score ?? 0),
    shell: Number(ds.shell ?? 0),
    plates: el('shells')?.children.length ?? 0,
    intact: el('shells')?.querySelectorAll('svg:not(.lost)').length ?? 0,
    carry: Number(ds.carry ?? 0),
    pips: el('carry-pips')?.children.length ?? 0,
    filled: el('carry-pips')?.querySelectorAll('.on').length ?? 0,
    stock, goal,
    stage: Number(ds.stage ?? 0),
    phase: ds.phase ?? '',
    choices: el('choices')?.children.length ?? 0,
    final: Number(el('final')?.dataset.v ?? 0),
    result: ds.result ?? '',
    stats: el('stats')?.children.length ?? 0,
    runs: Number(ds.runs ?? 0),
    inBounds: !g || (Math.abs(g.p.x) <= 111 && Math.abs(g.p.z) <= 111 && g.p.y >= 0 && g.p.y <= 80),
  };
});
