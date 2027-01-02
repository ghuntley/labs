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
  const here = w.location.pathname.startsWith('/games/shrek-2/');
  const links = d.querySelectorAll('a[href="/games/shrek-2/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'rumble', 'settings', 'help', 'pause', 'resume', 'restart', 'skipscene', 'recap', 'settings2', 'help2', 'quit', 'next', 'retry', 'again', 'easier', 'skipfail', 'tomenu', 'o-hints', 'o-subtitles']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelectorAll('#chlist .ch')[1]);
    clicks.more = click(d.querySelector('#chlist .more'));
    clicks.scene = click(d.querySelectorAll('#chlist [data-scene]')[1]);
    clicks.tab = click(d.querySelectorAll('#tabs button')[1]);
    clicks.stab = click(d.querySelectorAll('#stabs button')[1]);
    clicks.hero = click(d.querySelectorAll('#heroes button')[1]);
    clicks.prompt = click(d.querySelector('#hud .prompt'));
    clicks.choice = click(d.querySelector('#hud .choices button'));
    clicks.skip = click(d.querySelector('#hud .skip'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const W = w.innerWidth, H = w.innerHeight, stray: string[] = [];
  if (here && body.screen === 'play') for (const e of d.querySelectorAll('#hud .goal, #hud .vitals, #hud .tc>*, #hud .tally, #hud .party>*, #hud .bc>*, #hud .skip')) {
    const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
    if (r.left < -2 || r.right > W + 2 || r.top < -2 || r.bottom > H + 2) stray.push(e.className + ' off screen');
    if (r.left < W * 0.62 && r.right > W * 0.38 && r.top < H * 0.6 && r.bottom > H * 0.42) stray.push(e.className + ' mid-screen');
  }
  const sub = d.querySelector('#hud .sub') as HTMLElement | null, res = el('result')?.dataset ?? {};
  const small = here && body.screen !== 'play' && !dialog ? [...d.querySelectorAll('.screen:not([hidden]) .menu button')].filter(b => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height < 42; }).length : 0;
  return {
    here, stray, small,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Shrek 2'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    panels: ['title', 'pausemenu', 'result'].filter(shown),
    hud: shown('hud'), pause: shown('pause'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    ch: h.ch ?? '', scene: Number(h.scene ?? 0), score: Number(h.score ?? 0), mode: h.mode ?? '', state: h.state ?? '', net: h.net ?? '',
    shownScore: Number((d.querySelector('#hud .score')?.textContent ?? '').replaceAll(',', '') || 0),
    hp: h.hp ? Number(h.hp) : -1, at: h.at ?? '',
    sub: sub && !sub.hidden ? sub.textContent ?? '' : null,
    choices: d.querySelectorAll('#hud .choices button').length,
    savedAt: el('play')?.dataset.at ?? '', playLabel: text('play'),
    kind: res.kind ?? '', final: Number(res.score ?? 0), stars: Number(res.stars ?? 0), lit: d.querySelectorAll('#rstars i.on').length, title: text('rtitle'),
    actions: ['next', 'retry', 'again', 'easier', 'skipfail', 'tomenu'].filter(shown),
    chapters: d.querySelectorAll('#chlist li').length,
    left: here ? JSON.parse(w.sessionStorage?.getItem('s2-left') || 'null') : null,
  };
});
