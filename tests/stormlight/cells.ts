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
  const here = w.location.pathname.startsWith('/games/stormlight/');
  const links = d.querySelectorAll('a[href="/games/stormlight/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['m-continue', 'm-play', 'm-chapters', 'm-arena', 'm-sheet', 'm-codex', 'm-help', 'm-settings', 's-go', 's-back', 's-chapters', 'h-kaladin', 'h-shallan', 'h-dalinar', 'c-go', 'c-back', 'b-ob', 'i-go', 'i-back',
    'h-pause', 'h-sheet', 'h-journal', 'h-aid', 'd-next', 'd-skip', 'd-again', 'd-auto', 'p-settings', 'tab-sound', 'tab-video', 'o-dof', 'o-subs', 'o-autoVoice', 'o-voiceChoices', 'opt0', 'opt1', 'g-press', 'p-resume', 'p-skip', 'p-quit', 'p-restart', 'p-sheet', 'f-retry', 'f-skip', 'f-quit', 'r-next', 'r-menu', 'r-sheet', 'panel-close', 'tab-talents', 'tab-gear', 'sp0', 'auto']) clicks[id] = click(el(id));
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #h-btns button, .stack button, .actions button, .opt, #d-foot button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Text over live play keeps to the edges of the screen.
  let stray = 0;
  if (here && body.screen === 'play') for (const e of d.querySelectorAll('.dock > *, #d-box')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height || w.getComputedStyle(e).visibility === 'hidden') continue;
    const W = w.innerWidth, H = w.innerHeight, cx = (r.left + r.right) / 2 / W, cy = (r.top + r.bottom) / 2 / H;
    if (e.id === 'd-box' ? (body.dock === 'side' ? r.left < W * 0.45 : r.top < H * 0.45) : cx > 0.3 && cx < 0.7 && cy > 0.38 && cy < 0.62) stray++;
  }
  const dialog = d.querySelector('dialog[open]');
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Stormlight'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1', errors: Number(body.errors ?? 0), runs: Number(body.runs ?? 0),
    screens: ['title', 'select', 'chapters', 'intro', 'pause', 'failed', 'results'].filter(shown),
    hud: shown('hud'), panel: shown('panel') ? el('panel')!.dataset.kind ?? '' : '',
    dialog: !!dialog, close: click(dialog?.querySelector('#labs-close')),
    clicks, small, stray, dock: body.dock ?? '',
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    picked: d.querySelectorAll('#s-list [aria-checked="true"]').length, heroes: el('s-list')?.children.length ?? 0, hero: text('s-name'),
    rows: d.querySelectorAll('#c-list .ch').length, intro: text('i-title'),
    live: h.ch !== undefined, ch: h.ch ?? '', beat: n('beat'), beats: n('beats'), type: h.type ?? '', phase: h.phase ?? '',
    hp: n('hp'), maxhp: n('maxhp'), light: n('light'), maxlight: n('maxlight'), x: n('x'), y: n('y'), z: n('z'), foes: n('foes'), lvl: n('lvl'),
    net: h.net ?? '', unity: n('unity'), wave: n('wave'), score: n('score'), done: n('done'),
    goal: text('h-goal'), pips: el('h-pips')?.children.length ?? 0,
    dlg: shown('dlg') ? el('dlg')!.dataset.kind ?? '' : '', line: text('d-text'), opts: d.querySelectorAll('#d-body .opt').length,
    voice: h.voice ?? '', spoken: n('spoken'), speaking: n('speaking') === 1, voiced: shown('dlg') && el('dlg')!.classList.contains('voiced'),
    replay: shown('dlg') && shown('d-again'), auto: shown('dlg') && shown('d-auto'), nosubs: el('dlg')?.classList.contains('nosubs') ?? false,
    carried: n('carried'), status: text('h-status'), focus: n('focus'), blur: n('blur'), lens: n('lens'), shaders: n('shaders'),
    result: shown('results') ? el('results')!.dataset.ch ?? '' : '', tally: d.querySelectorAll('.tally div').length,
  };
});
