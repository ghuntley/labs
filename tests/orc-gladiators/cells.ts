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
  const here = w.location.pathname.startsWith('/games/orc-gladiators/');
  const links = d.querySelectorAll('a[href="/games/orc-gladiators/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'solo', 'continue', 'settings', 'help', 'skin', 'cls-axe', 'cls-fang', 'cls-bow', 'cls-staff', 'pause', 'b-shop', 'b-talents', 'b-emote', 'resume', 'quit', 'again', 'restart', 'home',
      'ready', 'ready2', 'openshop', 'panelclose', 'tab-shop', 'tab-talents', 'tab-char', 'card0', 'card1', 'card2', 'slot0', 'slot1', 'slot7', 'o-hints']) clicks[id] = click(el(id));
    clicks.buy = click(d.querySelector('[data-do="buy:weapon:0"]'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #hudbtns button, .dlg .x, .tabs button, #prep button, .seg button')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Tusk & Chain'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.phase !== undefined,
    panels: ['title', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    picked: d.querySelectorAll('#classes [aria-checked="true"]').length,
    phase: h.phase ?? '', wave: n('wave'), level: n('level'), hp: n('hp'), maxhp: n('maxhp'), res: n('res'),
    gold: n('gold'), shownGold: Number(text('gold')), score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    foes: n('foes'), party: n('party'), rows: el('party')?.children.length ?? 0,
    target: n('target'), targetFrame: shown('tf'), boss: h.boss ?? '', bossBar: shown('boss'),
    x: n('x'), z: n('z'), casts: n('casts'), kills: n('kills'), boons: n('boons'), weapon: n('weapon'),
    dead: h.dead === '1', fallen: shown('fallen'),
    net: text('net'), live: !!el('net')?.classList.contains('live'),
    slots: el('bar')?.children.length ?? 0,
    lvl: Number(text('pf-lvl')),
    offer: shown('offer'), cards: el('cards')?.children.length ?? 0, prep: shown('prep'), panel: shown('panel'),
    final: Number(el('results')?.dataset.score ?? 0), won: el('results')?.dataset.won === '1', stats: el('rstats')?.children.length ?? 0,
    runs: Number(body.runs ?? 0),
  };
});
