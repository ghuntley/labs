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
  const here = w.location.pathname.startsWith('/games/three-body-problem/');
  const links = d.querySelectorAll('a[href="/games/three-body-problem/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'skipbeat', 'quit', 'tochapters', 'journal2', 'rgo', 'rquit', 'next', 'skiptalk', 'prompt', 'qtebtn', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="spring"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.heli = click(d.querySelector('[data-scene="heli"]'));
    clicks.chapter2 = click(d.querySelector('[data-ch="redcoast1"]'));
    clicks.hall = click(d.querySelector('[data-scene="hallway"]'));
    clicks.chapter3 = click(d.querySelector('[data-ch="frontiers"]'));
    clicks.choice = click(d.querySelector('#choices button:not(:disabled)'));
    clicks.spot = click(d.querySelector('#spots button'));
    clicks.digit = click(d.querySelector('#keys [data-d="1"]'));
    clicks.tab = click(d.querySelector('[data-tab="picks"]'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, #talkbar button, #choices button, #spots button, #keys button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Words that have strayed into the middle of the picture.
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && body.screen === 'play' && !shown('result') ? ['count', 'goal', 'hint', 'toasttext', 'warn', 'btitle', 'prompttext', 'qteverb', 'ballabel', 'talkwho', 'talktext', 'askq', 'choices', 'spots', 'keys', 'codeout'].filter(id => {
    const e = el(id); if (!e || !e.textContent || !e.getClientRects().length) return false;
    if ((id === 'toasttext' && !el('toast')!.classList.contains('on')) || (id === 'warn' && !e.classList.contains('on')) || (id === 'btitle' && !el('banner')!.classList.contains('on'))) return false;
    const r = e.getBoundingClientRect(), x = (r.left + r.width / 2) / W, y = (r.top + r.height / 2) / H;
    return r.width > 0 && x > 0.3 && x < 0.7 && y > 0.35 && y < 0.6;
  }) : [];
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Three-Body Problem'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.mode !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), keypad: shown('keypad'), gauge: shown('balance'), tool: shown('qte'), count: shown('count') ? text('count') : null, result: shown('result'), talk: shown('talk'), ask: shown('ask'), objective: shown('objective'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, centred: centred.join(),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '', set: canvas?.dataset.set ?? '', speaker: canvas?.dataset.speaker ?? '',
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('#title .seg [aria-checked="true"]').length,
    credit: text('credit'),
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    scene: n('scene'), mode: h.mode ?? '', beat: h.beat ?? '', progress: n('progress'), peers: n('peers'), picks: n('picks'),
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), question: text('askq'), choices: el('choices')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), chapter: el('result')?.dataset.chapter ?? '', decided: d.querySelectorAll('#rpicks .entry').length,
    toast: here && el('toast')?.classList.contains('on') ? text('toasttext') : null,
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
