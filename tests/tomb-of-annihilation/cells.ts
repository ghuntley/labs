import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect(), point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/tomb-of-annihilation/');
  const links = d.querySelectorAll('a[href="/games/tomb-of-annihilation/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'newgame', 'chapters', 'm-live', 'm-solo', 'settings', 'help', 'back', 'chapgo', 'cgo', 'cback', 'crandom', 'pause', 'resume', 'skipnow', 'quit', 'tochapters', 'cgo2', 'calt1', 'next', 'skiptalk', 'autobtn', 'prompt', 'target', 'leave', 'b-map', 'b-camp', 'b-party', 'sheetclose', 'travel', 'camptalk', 'f-end', 'f-auto', 'f-fast', 'p-hint', 'p-skip', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    const q: Record<string, string> = { chapter: '[data-ch="green"]', last: '[data-ch="tomb3"]', level6: '[data-site="level6"]', site: '#sitelist button', choice: '#choices button:not(:disabled)', tab: '[role=tab][aria-selected=false]', pick: '.pick [aria-checked=false]', dest: '[data-dest]', item: '#sheetbody button.item:not(:disabled)', cell: '#grid button:not(:disabled)', ab: '#kit button:not(.off)', mate: '[data-mate]' };
    for (const k in q) clicks[k] = click(d.querySelector(q[k]));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #tools button, .close, #card button, #talkbar button, #choices button, #cmdrow button')].filter(x => {
    const r = x.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // words of play that stray into the middle of the screen
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && shown('hud') && !shown('card') && !shown('sheet') && !shown('board') ? ['tl', 'banner', 'hint', 'trialhead', 'stores', 'party', 'company', 'bark', 'prompt', 'leave', 'meterbox', 'said', 'choices', 'talkbar', 'order', 'callout', 'warn', 'log', 'cmd'].filter(id => {
    const e = el(id); if (!e || !e.getClientRects().length) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left < W * 0.64 && r.right > W * 0.36 && r.top < H * 0.64 && r.bottom > H * 0.36;
  }).length : 0;
  return {
    centred, small, clicks,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Tomb of Annihilation'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: b.screen ?? '',
    ready: here && !!b.screen && b.screen !== 'loading' && b.screen !== 'error',
    panels: ['title', 'select', 'create', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), card: shown('card') ? el('card')!.dataset.kind ?? '' : '', talk: shown('talk'), fight: shown('fight'), board: shown('board'), sheet: shown('sheet'), head: shown('trialhead'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, sites: el('sitelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length, summary: text('csum'),
    mode: b.mode ?? '', site: b.site ?? '', lvl: n('lvl'), gold: n('gold'), day: n('day'), cubes: n('cubes'), peers: n('peers'), asking: b.asking === '1',
    name: text('place'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    runs: n('runs'), fights: n('fights'), trials: n('trials'), chose: n('choices'), won: b.won === '1',
  };
});
