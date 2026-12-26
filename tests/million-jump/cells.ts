import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const text = (id: string) => el(id)?.textContent?.trim().toLowerCase() || '';
  const path = w.location.pathname;
  const canvas = d.querySelector<HTMLCanvasElement>('#scene');
  const ready = canvas?.dataset.engine === 'webgl2';
  const gl = ready && canvas?.getContext('webgl2');
  const mode = d.body?.dataset.screen || '';
  const style = d.querySelectorAll<HTMLElement>('#styles [aria-pressed="true"]');
  const targets = Array.from(d.querySelectorAll<HTMLElement>('#game button[id],#stick,#labs-close')).filter(b =>
    shown(b.id),
  );
  const touch = (id: string) => {
    const b = el(id);
    return b && w.getComputedStyle(b).touchAction;
  };
  return {
    listed: !['/', '/games/'].includes(path) || d.querySelectorAll('a[href="/games/million-jump/"]').length === 1,
    here: path.startsWith('/games/million-jump/'),
    ready,
    mode,
    effects: d.body?.dataset.effects,
    fxButton: shown('effects'),
    fxPressed: el('effects')?.getAttribute('aria-pressed'),
    reduced: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    ok: !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0,
    view: ['title', 'hud', 'paused', 'result'].filter(shown).join(),
    locked:
      d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
        'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'stick', 'ollie'].every(id => touch(id) === 'none') &&
      touch('play') === 'manipulation' && touch('effects') === 'manipulation',
    sized: targets.every(b => {
      const box = b.getBoundingClientRect();
      return box.width >= 44 && box.height >= 44;
    }),
    style: style.length === 1 ? style[0].id : '',
    styles: d.querySelectorAll('#styles button').length,
    run: Number(el('hud')?.dataset.run || '0'),
    phase: el('hud')?.dataset.state,
    score: Number(text('count')),
    ticks: d.querySelectorAll('#ticks .lit').length,
    chain: d.querySelectorAll('#ticks .chain').length,
    call: el('feedback')?.dataset.call,
    grade: text('grade'),
    streak: text('streak'),
    boost: el('speed')?.classList.contains('boost'),
    quick: shown('quick'),
    time: Number(text('timer')),
    charge: parseFloat(el('drive')?.style.getPropertyValue('--charge') || '0'),
    drive: shown('drive'),
    held: el('ollie')?.getAttribute('aria-pressed') === 'true',
    result: text('verdict'),
    finish: text('finish'),
    hint: text('hint'),
    cue: text('cue'),
    tip: text('tip'),
    hot: el('meter')?.classList.contains('hot'),
    marker: parseFloat(el('needle')?.style.left || ''),
    start: parseFloat(el('zone')?.style.left || ''),
    end: 100 - parseFloat(el('zone')?.style.right || ''),
    live: text('live'),
    board: d.querySelector<HTMLOptionElement>('#labs-category option')?.value,
    modal: !!d.querySelector('dialog[open]'),
    clicks: Object.fromEntries(
      targets.flatMap(b => {
        const r = b.getBoundingClientRect(),
          point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
        if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
        return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
      }),
    ),
  };
});
