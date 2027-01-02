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
  const here = w.location.pathname.startsWith('/games/house-of-leaves/');
  const links = d.querySelectorAll('a[href="/games/house-of-leaves/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'solo', 'contents', 'journalbtn', 'settings', 'help', 'pause', 'jbtn', 'resume', 'restart', 'skipscene', 'contents2', 'journal2', 'help2', 'settings2', 'quit', 'next', 'home', 'o-hints', 'o-dof', 'prompt', 'skip', 'tocgo', 'tocgo2', 'tocresume']) clicks[id] = click(el(id));
    clicks.perk = click(d.querySelector('.perk'));
    clicks.pick = click(d.querySelector('#choiceopts button'));
    clicks.hear = click(d.querySelector('.hear'));
    clicks.row = click(d.querySelector('.tocrow[data-c="6"]'));
    clicks.row2 = click(d.querySelector('.tocrow[data-c="3"]'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #jbtn, .dlg .icon, .chip, #prompt, .tocrow, .hear, #choiceopts button')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // written words inside the middle of the view
  let middle = 0;
  const dock = here && body.screen === 'play' ? el('dock') : null;
  if (dock) {
    const W = w.innerWidth, H = w.innerHeight, walk = d.createTreeWalker(dock, 4), range = d.createRange();
    while (walk.nextNode()) {
      const t = walk.currentNode, host = t.parentElement;
      if (!t.textContent?.trim() || !host || host.closest('[hidden]')) continue;
      if (host.closest('#tl, #bl') && /staged|aiming/.test(el('hud')!.className)) continue;
      if (host.closest('#lc') && /aiming/.test(el('hud')!.className)) continue;
      range.selectNodeContents(t); const r = range.getBoundingClientRect();
      if (r.width && r.right > W * 0.3 && r.left < W * 0.7 && r.bottom > H * 0.33 && r.top < H * 0.67) middle++;
    }
  }
  const tally = /(\d+)\/(\d+)/.exec(text('pagetally'));
  const vol = el('o-voice') as HTMLInputElement | null, dof = el('o-dof') as HTMLInputElement | null;
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'House of Leaves'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    quick: w.location.search.includes('quick'),
    playing: h.score !== undefined,
    panels: ['title', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    small, middle,
    marks: text('marks') + text('guide') + text('finder'),
    piece: h.piece ?? '', met: h.met ?? '',
    gauge: shown('gauge'), rhythm: shown('rhythm'), finder: shown('finder'),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: body.quality ?? '',
    tiers: el('o-quality')?.children.length ?? 0,
    volume: vol ? Number(vol.value) : -1,
    dof: dof ? Number(dof.value) : -1,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    rows: d.querySelectorAll('.tocrow').length,
    current: d.querySelectorAll('.tocrow[aria-current=true]').length,
    scenes: d.querySelectorAll('.scenes button').length,
    hearing: d.querySelectorAll('.hear[aria-pressed=true]').length,
    scene: h.scene ?? '', ch: n('ch'), step: n('step'), st: h.st ?? '',
    hp: n('hp'), maxhp: n('maxhp'), flares: n('flares'), charge: n('charge'),
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    pages: tally ? +tally[1] : 0, ofPages: tally ? +tally[2] : 0,
    who: text('whoname'), goal: text('goaltext'),
    voice: h.voice ?? '', said: h.said ?? '', heard: Number(body.heard ?? 0),
    line: shown('line'), lineText: el('line')?.lastElementChild?.textContent ?? '',
    card: shown('pagecard'), choice: shown('choice'), opts: el('choiceopts')?.children.length ?? 0,
    peers: n('peers'), online: h.online === '1', net: text('net'),
    final: Number(el('results')?.dataset.score ?? 0), finalCh: Number(el('results')?.dataset.ch ?? -1),
    stats: el('rstats')?.children.length ?? 0,
    perks: el('perks')?.children.length ?? 0,
    taken: d.querySelectorAll('.perk[aria-pressed=true]').length,
    runs: Number(body.runs ?? 0),
  };
});
