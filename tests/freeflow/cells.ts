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
  const here = w.location.pathname.startsWith('/games/freeflow/');
  const links = d.querySelectorAll('a[href="/games/freeflow/"]');
  const screen = d.body?.dataset.screen ?? '';
  const h: DOMStringMap = (here && el('hud')?.dataset) || {};
  const n = (k: string) => Number(h[k] ?? 0);
  const ids = ['play', 'mode-duel', 'mode-ginyu', 'mode-juniors', 'mode-survival', 'mode-training', 'mode-live-duel', 'mode-live-coop', 'hero-0', 'hero-1', 'hero-2', 'lv-0', 'lv-1', 'lv-2',
    'm-help', 'm-settings', 'm-packs', 'panel-close', 'h-menu', 'resume', 'p-restart', 'p-skip', 'p-help', 'p-settings', 'p-tune', 'p-quit', 'r-again', 'r-retry', 'r-next', 'r-menu', 'pk-guide', 'doc-back'];
  const b: Record<string, any> = {};
  if (here) for (const id of ids) b[id] = click(el(id));
  const canvas = here ? (el('scene') as HTMLCanvasElement | null) : null;
  const hud = here && shown('hud');
  const outside = hud ? ['h-me', 'h-menu', 'h-tally', 'h-acts'].filter((id) => {
    const r = el(id)?.getBoundingClientRect();
    return r && r.width > 0 && (r.left < -1 || r.top < -1 || r.right > w.innerWidth + 1 || r.bottom > w.innerHeight + 1);
  }).length : 0;
  const checked = (id: string) => (here ? d.querySelectorAll(`#${id} [aria-checked="true"]`).length : 0);
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Freeflow'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen,
    ready: here && ['title', 'play', 'pause', 'results'].includes(screen),
    title: shown('title'), hud, pause: shown('pause'), results: shown('results'), panel: shown('panel'), touch: shown('touch'),
    dialog: !!d.querySelector('dialog[open]'),
    close: click(el('labs-close')),
    b,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    modes: checked('modes'), heroes: checked('heroes'), levels: checked('levels'),
    picked: here ? (d.querySelector('#modes [aria-checked="true"] b')?.textContent ?? '') : '',
    pickName: text('pick-name'),
    fresh: hud && h.t !== undefined,
    hp: n('hp'), maxhp: n('maxhp'), ki: n('ki'), maxki: n('maxki'), meter: n('meter'), combo: n('combo'), best: n('best'), score: n('score'),
    foes: n('foes'), stage: n('stage'), state: n('state'), t: n('t'), r: n('r'), bound: n('bound'), kos: n('kos'), dealt: n('dealt'), humans: n('humans'),
    beat: n('beat'), pair: n('pair'), grabs: n('grabs'), vaults: n('vaults'), beats: n('beats'), downs: n('downs'), cam: n('cam'), fly: h.fly === '1',
    heavy: here ? (d.querySelector('#h-acts [data-a=heavy]')?.lastChild?.textContent ?? '') : '',
    over: h.over === '1', mode: h.run ?? '', net: h.net ?? '',
    name: text('h-name'),
    garbage: here && /NaN|undefined|\[object/.test((el('hud')?.textContent ?? '') + (el('title')?.textContent ?? '') + (el('r-body')?.textContent ?? '')),
    outside,
    outcome: here ? d.querySelector('#r-body h1')?.textContent ?? '' : '',
    total: here ? Number(el('r-score')?.dataset.v ?? -1) : 0,
    cells: here ? d.querySelectorAll('#r-body .cells div').length : 0,
    field: click(canvas, 0.5, 0.5),
  };
});
