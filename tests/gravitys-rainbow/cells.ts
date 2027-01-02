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
  const here = w.location.pathname.startsWith('/games/gravitys-rainbow/');
  const links = d.querySelectorAll('a[href="/games/gravitys-rainbow/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'coop', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'skiptask', 'quit', 'tochapters', 'journal2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'autobtn', 'p-act', 'p-alt', 'p-dash', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="3"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.last = click(d.querySelector('[data-scene="1-2"]'));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.clue = click(d.querySelector('#clues button:not(:disabled)'));
    clicks.lane = click(d.querySelector('#lanes button'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, #talkbar button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // words of play that stray into the middle of the screen
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && shown('hud') && !shown('result') ? ['tl', 'banner', 'hint', 'caption', 'note', 'feed', 'word', 'bark', 'prompts', 'hist', 'clues', 'meterbox', 'said', 'choices', 'talkbar', 'score', 'party'].filter(id => {
    const e = el(id); if (!e || !e.getClientRects().length || w.getComputedStyle(e).opacity === '0') return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left < W * 0.64 && r.right > W * 0.36 && r.top < H * 0.64 && r.bottom > H * 0.36;
  }).length : 0;
  return {
    centred,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === "Gravity's Rainbow"),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.mode !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), talk: shown('talk'), lanes: shown('lanes'), clues: shown('clues'), needle: shown('needle'), meter: shown('meterbox'),
    prompts: ['p-act', 'p-alt', 'p-dash'].filter(shown).length,
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chaplist button').length, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    shownScore: Number(text('score').replaceAll(',', '')),
    scene: body.scene ?? '', mode: h.mode ?? '', task: h.task ?? '', set: h.set ?? '', points: n('points'), peers: n('peers'),
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1', kind: el('result')?.dataset.kind ?? '',
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
