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
  const here = w.location.pathname.startsWith('/games/rendezvous-with-rama/');
  const links = d.querySelectorAll('a[href="/games/rendezvous-with-rama/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'survey', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'chapgo', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'tochapters', 'journal2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'prompt', 'o-muted', 'o-subs', 'ehome']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="8"]'));
    clicks.other = click(d.querySelector('[data-ch="6"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.choice = click(d.querySelector('#choices button:not(:disabled)'));
    clicks.card = click(d.querySelector('#cards button'));
    clicks.listen = click(d.querySelector('#rnotes .listen, #jbody .listen'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, .listen, #talkbar button, #choices button, #cards button, #chapgo')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // Text over play belongs on the edges of the screen.
  const W = w.innerWidth, H = w.innerHeight;
  const central = here ? ['obj', 'banner', 'warn', 'hint', 'prompt', 'tr', 'meters', 'talkmain', 'talkbar'].filter(id => {
    const e = el(id); if (!e || !e.textContent) return false;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.left < W * 0.66 && r.right > W * 0.34 && r.top < H * 0.62 && r.bottom > H * 0.38;
  }).join() : '';
  let saved: any = null;
  try { saved = here ? JSON.parse(w.localStorage.getItem('rendezvous-with-rama.bookmark-v1') || 'null') : null; } catch { saved = { i: -1 }; }
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Rendezvous with Rama'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.state !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), talk: shown('talk'), rig: shown('rig'), prompt: shown('prompt'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, central,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '',
    comfort: ['shake', 'flash', 'motion', 'dof'].map(k => Number((el('o-' + k) as HTMLInputElement | null)?.value ?? 0)),
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chaplist [data-ch]').length, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    beat: n('beat'), mode: h.mode ?? '', state: h.state ?? '', progress: n('progress'), peers: n('peers'), asking: n('asking') === 1,
    name: text('scenename'), chosen: text('chaptitle'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    gauges: [...d.querySelectorAll('#meters b')].map(b => b.textContent).join(' '),
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
    saved: saved ? Number(saved.i) : -2,
  };
});
