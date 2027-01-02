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
  const here = w.location.pathname.startsWith('/games/trainspotting/');
  const links = d.querySelectorAll('a[href="/games/trainspotting/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'select', 'live', 'crew', 'settings', 'about', 'resume', 'restart', 'skipscene', 'pselect', 'psettings', 'prec', 'quit', 'endgo', 'endabout', 'pausebtn', 'skipbtn', 'aidbtn', 'rgo', 'ralt', 'rmenu']) clicks[id] = click(el(id));
    clicks.back = click(d.querySelector('.screen:not([hidden]) .back'));
    clicks.choice = click(d.querySelector('#opts button'));
    clicks.opt = click(d.querySelector('#optlist button'));
    clicks.scenes = click(d.querySelector('#chaplist .more'));
    clicks.scene2 = click(d.querySelectorAll('#infobody .scenes button')[1]);
  }
  const chaps = here ? [...d.querySelectorAll('#chaplist [data-ch]')] : [];
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.screen button, #buttons button, #result button, #opts button')].filter(e => e.offsetWidth > 0 && (e.offsetHeight < 43 || e.offsetWidth < 43)).length : 0;
  let crowded = '';
  if (here && shown('hud') && !shown('result')) {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['where', 'goal', 'count', 'clock', 'meters', 'net', 'score', 'sub', 'prompt', 'hint', 'widget', 'keys', 'card', 'choices']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent) continue;
      const g = d.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect();
      if (r.width && r.height && r.right > W * 0.4 && r.left < W * 0.6 && r.bottom > H * 0.42 && r.top < H * 0.58) { crowded = id; break; }
    }
  }
  return {
    crowded, small, clicks,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Trainspotting'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: b.screen ?? '',
    ready: here && !!b.screen && b.screen !== 'loading' && b.screen !== 'error',
    loading: shown('loading') && !el('loading')!.classList.contains('done'),
    panels: ['title', 'chapters', 'pausemenu', 'opts-screen', 'info', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), kind: el('result')?.dataset.kind ?? '',
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: chaps.length, chapClicks: chaps.slice(0, 8).map(click).filter(Boolean),
    mode: b.mode ?? '', game: b.kind ?? '', ch: n('ch'), scene: n('scene'), score: n('score'), peers: n('peers'), done: n('done'), runs: n('runs'), played: n('played'),
    live: b.live === '1', online: b.online === '1', crash: b.crash === '1', netState: b.net ?? '',
    net: text('net'), where: text('where'), sub: shown('sub') ? text('sub') : null, choosing: shown('choices'), choices: el('opts')?.children.length ?? 0,
    board: shown('score') ? text('score') : '', crew: el('crew')?.getAttribute('aria-pressed') ?? '', crewText: text('crew'), label: text('playlabel'),
    info: here && shown('info') ? text('infotitle') : '',
    roll: here && shown('ending') ? d.querySelectorAll('#roll dd').length : 0, scenes: here && shown('info') ? d.querySelectorAll('#infobody .scenes button').length : 0,
    kick: shown('result') ? text('rkick') : '',
    words: here && shown('hud') ? text('tl') + text('bottom') : '',
  };
});
