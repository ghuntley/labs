import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (n?: Element | null) => !!n && n.getClientRects().length > 0;
  const at = (node: Element, x: number, y: number) => ({ Click: { point: { x, y }, fingerprint: getFingerprint(node as HTMLElement) } });
  const click = (node?: Element | null) => {
    if (!node || !shown(node)) return undefined;
    const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return node.contains(d.elementFromPoint(x, y)) ? at(node, x, y) : undefined;
  };
  const ds = d.body?.dataset ?? {};
  const links = d.querySelectorAll('a[href="/games/monkey-island/"]');
  if (['/', '/games/'].includes(w.location.pathname)) links[0]?.scrollIntoView({ block: 'center' });
  const canvas = el('stage') as HTMLCanvasElement | null;
  const items = Array.from(d.querySelectorAll<HTMLElement>('#items .item'));
  const choices = Array.from(d.querySelectorAll<HTMLElement>('#choice-list .choice'));
  const spots: Record<string, [number, number]> = ds.spots ? JSON.parse(ds.spots) : {};
  const sheet = d.querySelector<HTMLElement>('#modal:not([hidden]) .sheet, #choices:not([hidden]), #ending:not([hidden]) .sheet');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'The Jinx of Gibber Isle'),
    entry: click(links[0]),
    screen: w.location.pathname === '/games/monkey-island/' && ds.screen && ds.screen !== 'loading' ? ds.screen : '',
    room: ds.room ?? '', busy: ds.busy === 'true', choosing: ds.choosing ?? '', modal: ds.modal ?? '', duel: ds.duel ?? '', arena: ds.arena === 'on',
    live: ds.live === 'true', line: ds.line ?? '', answer: ds.answer ?? '', flags: (ds.flags ?? '').split(' '),
    progress: Number(ds.progress ?? 0), goals: Number(ds.goals ?? 0), count: Number(ds.items ?? 0), runs: Number(ds.runs ?? 0), score: Number(ds.score || 0),
    goalText: el('goal-count')?.textContent ?? '', sentence: el('sentence-text')?.textContent ?? '',
    title: shown(el('title')), hud: shown(el('hud')), end: shown(el('ending')),
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    fits: !sheet || (sheet.offsetWidth <= w.innerWidth + 1 && sheet.offsetHeight <= w.innerHeight + 1 && sheet.offsetTop >= -1 && sheet.offsetTop + sheet.offsetHeight <= w.innerHeight + 1),
    calm: !!(el('s-calm') as HTMLInputElement | null)?.checked,
    still: ['s-shake', 's-flash'].every(id => { const i = el(id) as HTMLInputElement | null; return !i || (i.disabled && i.value === '0'); }),
    items: items.map(i => i.dataset.item!),
    held: items.filter(i => i.getAttribute('aria-pressed') === 'true').map(i => i.dataset.item!),
    item: Object.fromEntries(items.map(i => [i.dataset.item, click(i)])),
    options: choices.map(c => c.dataset.id!),
    option: Object.fromEntries(choices.map(c => [c.dataset.id, click(c)])),
    spot: Object.fromEntries(Object.entries(spots).map(([id, [x, y]]) => [id, at(canvas!, x, y)])),
    scene: canvas ? [[0.2, 0.6], [0.4, 0.7], [0.55, 0.65], [0.7, 0.7], [0.85, 0.6], [0.5, 0.82]].map(([u, v]) => at(canvas, w.innerWidth * u, w.innerHeight * v)) : [],
    clicks: Object.fromEntries(['play', 'continue', 'confirm-new', 'skip', 'again', 'to-title', 'm-close', 'm-resume', 'm-quit', 'b-menu', 'b-hint', 'hint-more', 'hint-ok', 'b-map', 'b-crew', 'b-goals', 'b-look', 'b-reveal', 't-settings', 's-calm'].map(id => [id, click(el(id))])),
  };
});
