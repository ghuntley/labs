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
  const here = w.location.pathname.startsWith('/games/howling-dark/');
  const links = d.querySelectorAll('a[href="/games/howling-dark/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'tochapters', 'journal2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'auto', 'prompt', 'o-muted', 'o-subs', 'ehome', 'sheet', 'sheet2', 'sheetbtn', 'rsheet', 'arena', 'insight']) clicks[id] = click(el(id));
    clicks.act = click(d.querySelector('[data-part="1"]'));
    clicks.chapter = click(d.querySelector('#scenelist button'));
    clicks.fight = click(d.querySelector('[data-ch="5"]'));
    clicks.listen = click(d.querySelector('.entry button'));
    clicks.choice = click(d.querySelector('#choices button:not(:disabled)'));
    clicks.learn = click(d.querySelector('.talent.can'));
    clicks.art = click(d.querySelector('.art[aria-pressed="false"]'));
    clicks.cell = click(d.querySelector('#board .can, #board .clue:not(:disabled), #board .ringctl button'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, #sheetbtn, .close, #result button, #talkbar button, #boardfoot button, .talent, .art')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // HUD text whose middle falls in the central third of the view.
  const centred = here && shown('hud') && !shown('result') ? ['goal', 'goalcount', 'warn', 'judge', 'banner', 'bark', 'prompt', 'hint', 'feed', 'vitals', 'boss', 'talkbox'].find(id => {
    const e = el(id); if (!e || !e.getClientRects().length || !e.textContent) return false;
    if (['warn', 'judge', 'banner', 'bark'].includes(id) && !e.classList.contains('on')) return false;
    const r = e.getBoundingClientRect(), x = (r.left + r.width / 2) / w.innerWidth, y = (r.top + r.height / 2) / w.innerHeight;
    return r.height > 0 && x > 0.36 && x < 0.64 && y > 0.4 && y < 0.6;
  }) ?? '' : '';
  return {
    centred, resolve: n('resolve'), solved: h.solved ?? '', board: shown('board'), cells: d.querySelectorAll('#board [data-cell]').length,
    rank: Number(d.querySelector('.rankno')?.textContent ?? 0), learned: d.querySelectorAll('.talent.have').length, arts: d.querySelectorAll('.art[aria-pressed="true"]').length,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Howling Dark'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.state !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), talk: shown('talk'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')), hp: n('hp'), shownHp: Number(text('hpv')),
    chapter: n('chapter'), step: n('step'), asking: n('asking') === 1, auto: el('auto')?.getAttribute('aria-pressed') ?? '', mode: h.mode ?? '', state: h.state ?? '', progress: n('progress'), peers: n('peers'),
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
