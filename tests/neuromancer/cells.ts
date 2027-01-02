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
  const here = w.location.pathname.startsWith('/games/neuromancer/');
  const links = d.querySelectorAll('a[href="/games/neuromancer/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'raid', 'archive', 'settings', 'help', 'pause', 'resume', 'skipg', 'skipg2', 'restart', 'log', 'quit', 'go', 'endq', 'retry', 'next', 'settings2', 'o-muted', 'o-subtitles', 'autov', 'again', 'prompt']) clicks[id] = click(el(id));
    clicks.option = click(d.querySelector('#opts-c button'));
    clicks.ch0 = click(d.querySelector('#chlist [data-ch="0"]'));
    clicks.ch5 = click(d.querySelector('#chlist [data-ch="5"]'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .close, .over button, #chlist button, #opts-c button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  // Text whose box reaches into the middle of the gameplay screen (see layout.mjs).
  const stray: string[] = [];
  const hudEl = here ? el('hud') : null;
  if (hudEl && !hudEl.hidden && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['chap', 'goal', 'far', 'bl', 'card', 'optic', 'toast', 'net', 'score', 'linkbox', 'crew', 'feed', 'hint', 'caption', 'sub', 'prompt', 'talk', 'choice', 'task']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent?.trim()) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && r.left < W * 0.7 && r.right > W * 0.3 && r.top < H * 0.6 && r.bottom > H * 0.4) stray.push(id);
    }
    for (const e of d.querySelectorAll('.over:not([hidden]) .panel')) { const r = e.getBoundingClientRect(); if (r.height && r.top < H * 0.6) stray.push('panel'); }
    if (el('marks')?.textContent?.trim()) stray.push('marks');
  }
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Neuromancer'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chlist button').length,
    live: h.score !== undefined, mode: h.mode ?? '', goalKind: h.goal ?? '',
    ch: n('ch'), sc: n('sc'), score: n('score'), hp: n('hp'), en: n('en'),
    shownScore: Number(text('score').replaceAll(',', '')), shownHp: Number(text('hpv')),
    overlays: ['talk', 'choice', 'task', 'failed', 'endc'].filter(shown),
    hpShown: shown('g-hp'), barShown: shown('goalbar'), prompt: shown('prompt'),
    options: d.querySelectorAll('#opts-c button').length,
    world: h.world ?? '', want: h.want ?? '', tris: n('tris'), tex: n('tex'), cast: n('cast'), sane: n('sane'), track: n('track'), shot: n('shot'), follow: n('follow'), cues: n('cues'), crowd: n('crowd'), tier: canvas?.dataset.quality ?? '',
    voice: h.voice ?? '', voiced: n('voiced'), vpack: h.vpack ?? '',
    subHidden: !!el('talk')?.classList.contains('mute'),
    voiceVol: el('o-voice') ? Number((el('o-voice') as HTMLInputElement).value) : -1,
    line: text('line'), goal: text('goal'), chap: text('chap'), net: text('net'),
    crew: el('crew')?.children.length ?? 0,
    final: Number(el('endc')?.dataset.score ?? 0), endk: text('endk'),
    runs: Number(body.runs ?? 0), playLabel: text('playt'),
    mark: (() => { try { const s = JSON.parse(w.localStorage.getItem('neuromancer.mark-v1') || 'null'); return s ? [s.ch, s.sc, s.step, s.sub] : null; } catch { return null; } })(),
  };
});
