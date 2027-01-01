import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (e: Element | null) => !!e && e.getClientRects().length > 0;
  const clickAt = (e: Element, x: number, y: number) => {
    const hit = d.elementFromPoint(x, y);
    if (hit && (e === hit || e.contains(hit))) return { Click: { point: { x, y }, fingerprint: getFingerprint(e as HTMLElement) } };
  };
  const click = (e: Element | null) => {
    if (!e || !shown(e) || (e as HTMLButtonElement).disabled) return;
    const r = e.getBoundingClientRect();
    return clickAt(e, r.x + r.width / 2, r.y + r.height / 2);
  };
  const links = d.querySelectorAll('a[href="/games/coal-mine/"]');
  links[0]?.scrollIntoView({ block: 'center' });
  const canvas = el('scene') as HTMLCanvasElement | null;
  const screen = d.body?.dataset.screen ?? '';
  const ds = { ...(el('hud')?.dataset ?? {}) } as Record<string, string>;
  const num = (k: string) => Number(ds[k] ?? 0);
  const ids = ['play', 'open-settings', 'open-help', 'pause', 'mute', 'crew-toggle', 'resume', 'clockoff', 'tab-shift', 'tab-settings', 'tab-help', 'tab-keys',
    'set-captions', 'set-hints', 'set-autoHold', 'pk-done', 'pk-rotl', 'pk-rotr', 'pk-flip', 'pk-fit', 'pk-undo', 'pk-drop', 'sheet-close', 'again', 'to-title'];
  const b: Record<string, any> = {};
  for (const id of ids) b[id] = click(el(id));

  // A few points on the packing board, and the lump in hand.
  const board: any[] = [];
  let held: any, turned = false, fits = false;
  const pk = el('pk-canvas');
  if (pk && shown(pk)) {
    const r = pk.getBoundingClientRect();
    for (const [fx, fy] of [[0.5, 0.7], [0.3, 0.5], [0.7, 0.4], [0.5, 0.3], [0.4, 0.8]]) { const c = clickAt(pk, r.x + r.width * fx, r.y + r.height * fy); if (c) board.push(c); }
    const ui = (w as any).coalDebug?.packui, h = ui?.held;
    if (h) {
      turned = h.o !== 0; fits = !!ui.target();
      const t = ui.target() || { x: h.fx, y: h.fy };
      // find a cell of the held lump
      for (let j = 0; j < 5 && !held; j++) for (let i = 0; i < 5 && !held; i++) {
        const cx = h.fx + i + 0.5, cy = h.fy + j + 0.5;
        if (ui.overHeld(cx, cy)) held = clickAt(pk, r.x + ui.m + (t.x + i + 0.5) * ui.cell, r.y + ui.m + (t.y + j + 0.5) * ui.cell);
      }
    }
  }
  const ground: any[] = [];
  if (screen === 'play' && canvas) for (const [fx, fy] of [[0.5, 0.45], [0.6, 0.4], [0.4, 0.5]]) { const c = clickAt(canvas, w.innerWidth * fx, w.innerHeight * fy); if (c) ground.push(c); }
  const words = screen === 'play' || screen === 'summary' || screen === 'paused'
    ? ['ledger', 'vitals', 'crewbox', 'prompt', 'hewbox', 'docket', 'toasts', 'sheet-body', 'menu-body', 'packui'].map((id) => (shown(el(id)) ? el(id)!.textContent : '')).join(' ') : '';
  const sheet = el('sheet');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Hard Graft'),
    entry: click(links[0] ?? null),
    screen, b, board, held, turned, fits, ground,
    practice: w.location.search.includes('pace=quick'),
    views: ['title', 'hud'].filter((id) => shown(el(id))).join(),
    mode: d.body?.dataset.mode ?? '',
    menu: !!(el('menu') as HTMLDialogElement | null)?.open,
    packing: shown(el('packui')),
    sheet: shown(sheet) ? sheet!.dataset.kind || '?' : '',
    locked: !!canvas && w.getComputedStyle(canvas).touchAction === 'none' && canvas.width > 0,
    garbled: /NaN|undefined|\[object/.test(words),
    mark: el('pk-mark')?.textContent ?? '',
    docket: shown(el('docket')),
    toasts: el('toasts')?.childElementCount ?? 0,
    tally: d.querySelectorAll('#sheet-body tr').length,
    stamp: d.querySelector('#sheet-body .stamp')?.textContent ?? '',
    hudMode: ds.mode ?? '', focus: ds.focus ?? '', phase: ds.phase ?? '', pilot: ds.pilot ?? '',
    scrip: num('scrip'), kg: num('kg'), wind: num('wind'), swings: num('swings'), breaks: num('breaks'), loads: num('loads'),
    items: num('items'), loose: num('loose'), used: num('used'), cells: num('cells'), mates: num('mates'), live: num('live'),
    x: num('x'), z: num('z'), walked: num('walked'), crewkg: num('crewkg'), drops: num('drops'), lean: num('lean'), rank: num('rank'),
  };
});
