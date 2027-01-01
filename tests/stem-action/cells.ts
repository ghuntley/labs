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
  const here = w.location.pathname.startsWith('/games/stem-action/');
  const links = d.querySelectorAll('a[href="/games/stem-action/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'squadbtn', 'mapbtn', 'bookbtn', 'garagebtn', 'helpbtn', 'setbtn', 'br-go', 'br-code', 'br-back', 'btn-pause', 'btn-code', 'resume', 'restart', 'quit', 'p-code',
    'next', 'again', 'home', 'ed-run', 'ed-cancel', 'ed-undo', 'ed-clear', 'ed-tab-text', 'ed-tab-blocks', 'pw1', 'pw2', 'pwdash']) clicks[id] = click(el(id));
  const all = (s: string) => (here ? [...d.querySelectorAll(s)].map(click).filter(Boolean) : []);
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #hud .icon, .dlg .close')].filter(b => {
    return b.offsetWidth > 0 && (b.offsetHeight < 44 || b.offsetWidth < 44);
  }).length : 0;
  const res = el('results')?.dataset ?? {};
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Eureka Rush'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    panels: ['title', 'brief', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close, #ed-cancel')),
    clicks, small,
    rounds: all('.round'), blocks: all('.blk'), chips: all('#ed-templates .chip'), stages: all('#map button'), perks: all('#perkrow button'),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    live: h.score !== undefined,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')),
    hp: n('hp'), shownHp: Number(text('hpv')),
    stage: n('stage'), stageName: text('stagename'), wave: n('wave'), phase: h.phase ?? '',
    foes: n('foes'), solves: n('solves'), squad: n('squad'), rows: el('squad')?.children.length ?? 0,
    online: h.online === '1', net: text('net'), mult: n('mult'), shownMult: text('mult'),
    x: n('x'), z: n('z'), lock: n('lock') === 1, codeRuns: n('runs'), dashes: n('dashes'),
    answers: here ? [...d.querySelectorAll('.round')].map(b => b.textContent ?? '') : [],
    target: text('tval'),
    codeMsg: text('ed-msg'), codeBad: el('ed-msg')?.className === 'bad', runOff: !!(el('ed-run') as HTMLButtonElement | null)?.disabled,
    count: text('ed-count'),
    final: Number(res.score ?? 0), won: res.won === '1', stars: Number(res.stars ?? 0), lit: d.querySelectorAll('#rstars .on').length,
    goalsMet: d.querySelectorAll('#rgoals .got').length, stats: el('rstats')?.children.length ?? 0,
    runs: Number(body.runs ?? 0), edited: body.edited === body.runs,
  };
});
