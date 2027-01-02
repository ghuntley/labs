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
  const here = w.location.pathname.startsWith('/games/blindsight/');
  const links = d.querySelectorAll('a[href="/games/blindsight/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'tochapters', 'journal2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'autobtn', 'prompt', 'skipgame', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="3"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.wave = click(d.querySelector('[data-scene="wave1"]'));
    clicks.answer = click(d.querySelector('#answers button:not(:disabled)'));
    clicks.choice = click(d.querySelector('#choices button:not(:disabled)'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, #talkbar button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // words of play that stray into the middle of the screen
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && shown('hud') && !shown('result') ? ['tl', 'banner', 'hint', 'caption', 'feed', 'vitals', 'map', 'warn', 'word', 'bark', 'prompt', 'work', 'meterbox', 'said', 'talkbar', 'score', 'party'].filter(id => {
    const e = el(id); if (!e || !e.getClientRects().length) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left < W * 0.64 && r.right > W * 0.36 && r.top < H * 0.64 && r.bottom > H * 0.36;
  }).length : 0;
  return {
    centred,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Blindsight'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.state !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), talk: shown('talk'), stage: shown('stage'), quiz: shown('quiz'), answers: el('answers')?.children.length ?? 0, gauges: el('gauges')?.children.length ?? 0, ctl: h.ctl ?? '',
    crew: (h.crew ?? '60,60,60').split(',').map(Number),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '', relief: Number(canvas?.dataset.relief ?? -1), light: canvas?.dataset.light ?? '', backend: canvas?.dataset.backend ?? '', three: Number(canvas?.dataset.three ?? 0), faults: Number(canvas?.dataset.faults ?? 0),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')), lives: n('lives'), phase: h.phase ?? '',
    scene: n('scene'), mode: h.mode ?? '', state: h.state ?? '', progress: n('progress'), peers: n('peers'),
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
