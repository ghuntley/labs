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
  const here = w.location.pathname.startsWith('/games/spaceballs/');
  const links = d.querySelectorAll('a[href="/games/spaceballs/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(b[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['mContinue', 'mPlay', 'mScenes', 'mSettings', 'mHelp', 'mCredits', 'pResume', 'pRetry', 'pSkip', 'pSettings', 'pHelp', 'pQuit', 'rNext', 'rAgain', 'rMenu', 'pauseBtn', 'cheer', 'prompt', 'cue']) clicks[id] = click(el(id));
    clicks.back = click(d.querySelector('section:not([hidden]) .back'));
    clicks.gunners = click(d.querySelector('.chap[data-ch="gunners"]'));
    clicks.deal = click(d.querySelector('.chap[data-ch="deal"]'));
    clicks.beam = click(d.querySelector('.chap[data-ch="beam"]'));
    clicks.opening = el('sceneList')?.dataset.opening ? 'Wait' : undefined;
    clicks.first = click(d.querySelector('.subscenes button'));
    clicks.last = click(d.querySelector('.subscenes button:last-child'));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.key = click(d.querySelector('#panel .keys button'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const screen = b.screen ?? '';
  const small = here ? [...d.querySelectorAll<HTMLElement>('section:not([hidden]) nav button, .back, #hud:not([hidden]) .chip, #choices button')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height < 39; }).length : 0;
  let crowded = '';
  if (here && shown('hud')) {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['goal', 'count', 'timer', 'hint', 'prompt', 'cue', 'subs', 'choices', 'live', 'keys', 'judge', 'where']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent) continue;
      const g = d.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect();
      if (r.width && r.height && r.right > W * 0.4 && r.left < W * 0.6 && r.bottom > H * 0.42 && r.top < H * 0.58) { crowded = id; break; }
    }
  }
  const subs = !!el('subs')?.classList.contains('on');
  return {
    listed: here || links.length === 1, hasLink: links.length > 0, entry: click(links[0]),
    screen, ready: here && !!screen && screen !== 'boot' && screen !== 'error',
    panels: ['boot', 'menu', 'scenes', 'settings', 'help', 'credits', 'paused', 'loading', 'results'].filter(shown),
    hud: shown('hud'), dialog: !!dialog, close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, crowded,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('.chap').length, settings: d.querySelectorAll('#setList .set').length,
    state: b.state ?? '', ch: b.ch === undefined ? -1 : n('ch'), si: n('si'), score: n('score'), live: n('live'), errors: n('errors'), wrapped: n('wrapped'), final: n('final'),
    lens: b.lens ?? '', shot: b.shot ?? '', held: b.held ?? '',
    subs, line: text('subText'), choices: shown('choices') ? d.querySelectorAll('#choices button').length : 0, cue: shown('cue'), slate: shown('slate'),
    bucks: text('bucks'), title: text('rTitle'), stars: text('rStars'), loadMsg: text('lBlurb'), canContinue: shown('mContinue'),
  };
});
