import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const num = (id: string) => Number(text(id).replace(/[^0-9.-]/g, ''));
  const bar = (id: string) => Number(el(id)?.style.getPropertyValue('--v') || 0);
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/integral-trees/');
  const links = d.querySelectorAll('a[href="/games/integral-trees/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'skirmish', 'journal', 'settings', 'help', 'pause', 'resume', 'retry', 'skipbeat', 'switch', 'quit', 'rgo', 'rquit', 'golive', 'gosolo', 'settings2', 'o-muted', 'o-subs']) clicks[id] = click(el(id));
    clicks.back = click(d.querySelector('.sheet:not([hidden]) [data-back]'));
    clicks.ch0 = click(d.querySelector('#chlist [data-ch="0"]'));
    clicks.ch1 = click(d.querySelector('#chlist [data-ch="1"]'));
    clicks.ch6 = click(d.querySelector('#chlist [data-ch="6"]'));
    clicks.arena = click(d.querySelector('#arenas [data-v="1"]'));
    clicks.order = click(d.querySelector('#pcalls button'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .close, .ch, .cards button, .sheet footer button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  // Text whose box reaches into the middle of the gameplay screen (see layout.mjs).
  const stray: string[] = [];
  const hudEl = here ? el('hud') : null;
  if (hudEl && !hudEl.hidden && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['kicker', 'goal', 'meta', 'feed', 'boss', 'scorebar', 'banner', 'score', 'kills', 'bl', 'arms', 'hint', 'meter', 'prompt', 'sub']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent?.trim() || (id === 'banner' && !e.classList.contains('on'))) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && r.left < W * 0.7 && r.right > W * 0.3 && r.top < H * 0.6 && r.bottom > H * 0.4) stray.push(id);
    }
  }
  let save: any = null;
  try { save = JSON.parse(w.localStorage.getItem('labs.integral-trees.auto-v1') || 'null')?.data ?? null; } catch { /* none */ }
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Integral Trees'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '', mode: body.mode ?? '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'chaptermenu', 'warmenu', 'journalmenu', 'pausemenu', 'result'].filter(shown),
    hud: shown('hud'), touch: shown('touch'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chlist button').length,
    entries: d.querySelectorAll('#jlist .entry').length,
    picked: ['arenas', 'classes', 'sides', 'levels'].map(id => d.querySelectorAll(`#${id} [aria-pressed=true]`).length),
    live: h.score !== undefined,
    ch: Number(h.ch ?? -2), beat: Number(h.beat ?? 0), score: Number(h.score ?? 0), state: h.state ?? '', task: h.task ?? '', voice: h.voice ?? '', riders: Number(h.riders ?? 0),
    shownScore: num('score'), hp: num('hpv'), bars: ['hpbar', 'hplag', 'enbar', 'bossbar', 'meterbar'].map(bar),
    goal: text('goal'), kicker: text('kicker'), count: text('count'),
    sub: !!el('sub')?.classList.contains('on'), line: text('line'),
    scorebar: shown('scorebar'), boss: shown('boss'), net: shown('net') ? text('net') : '',
    s0: num('s0'), s1: num('s1'), clock: text('clock'),
    arms: el('arms')?.children.length ?? 0, armed: d.querySelectorAll('#arms .on').length,
    storyOpts: shown('storyopts'), warOpts: shown('waropts'), board: d.querySelectorAll('#board tr').length,
    voiceVol: el('o-voice') ? Number((el('o-voice') as HTMLInputElement).value) : -1,
    relief: !!(el('o-relief') && el('o-dof') && el('o-quality')),
    final: Number(el('result')?.dataset.score ?? 0), rkicker: text('rkicker'), rgo: text('rgolabel'),
    runs: Number(body.runs ?? 0), playLabel: text('playlabel'),
    save: save ? { ch: save.ch, beat: save.beat, done: save.done } : null,
  };
});
