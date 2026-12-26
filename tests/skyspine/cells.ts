import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const here = w.location.pathname.startsWith('/games/skyspine/');
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const text = (id: string) => el(id)?.textContent?.trim().toLowerCase() ?? '';
  const num = (id: string) => Number(text(id).replace(/[^0-9.-]/g, ''));
  const action = (id: string) => {
    const node = el(id);
    return node && w.getComputedStyle(node).touchAction;
  };
  const canvas = d.querySelector<HTMLCanvasElement>('#scene');
  const rendered = canvas?.dataset.engine === 'webgl2';
  const gl = rendered && canvas?.getContext('webgl2');
  const controls = Array.from(d.querySelectorAll<HTMLElement>('#game button[id]:enabled,#stick')).filter(b => shown(b.id));
  const ring = el('stick'), knob = el('knob'), callout = el('callout');
  const pad = Array.from(d.querySelectorAll<HTMLElement>('#stick,#drive button'));
  const boxes = pad.map(b => b.getBoundingClientRect());
  const stickOK = () => {
    if (!ring || !knob || ![ring, knob].every(n => w.getComputedStyle(n).borderRadius === '50%')) return false;
    if (!shown('stick')) return !ring.classList.contains('active') && !knob.style.transform;
    const a = ring.getBoundingClientRect(), b = knob.getBoundingClientRect();
    const offset = Math.hypot(b.x - a.x + (b.width - a.width) / 2, b.y - a.y + (b.height - a.height) / 2);
    return a.width === a.height && Math.abs(b.width - b.height) < 0.1 && b.width >= 44 && offset <= (a.width - b.width) / 2 + 1;
  };
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (d.querySelectorAll('a[href="/games/skyspine/"]').length === 1 &&
      !!d.querySelector('a[href="/games/skyspine/"]')?.parentElement?.textContent?.includes('endless alpine ridge')),
    screen: here && d.body?.dataset.screen,
    view: ['title', 'hud', 'paused', 'result'].filter(id => here && shown(id)).join(','),
    modal: !!d.querySelector('dialog[open]'),
    play: text('play'), busy: el('play')?.getAttribute('aria-busy') === 'true',
    error: shown('notice') && text('notice').includes('reload'),
    buttons: d.querySelectorAll('#title .primary').length,
    rendered,
    framebuffer: !!(gl && canvas && !gl.isContextLost() && gl.drawingBufferWidth === canvas.width &&
      gl.drawingBufferHeight === canvas.height && canvas.width * canvas.height > 0 && canvas.width * canvas.height <= 1224000),
    camera: el('hud')?.dataset.camera,
    motion: d.body?.dataset.motion,
    motionButtons: ['motion', 'pauseMotion'].map(id => el(id)?.getAttribute('aria-pressed')),
    streaks: shown('lines'), bankAnimation: callout && w.getComputedStyle(callout).animationName,
    live: text('live'), rank: num('rank'), field: num('field'), speed: num('speed'),
    meters: Number(el('meters')?.dataset.metres), distance: text('meters'), score: num('score'), drop: text('dropMetres'),
    split: parseFloat(el('distance')?.style.width || '0'), endless: d.querySelector('.facts')?.textContent?.includes('Endless ridge'),
    course: text('sector'), callout: text('callout'), dots: d.querySelectorAll('#dots b:not([hidden])').length,
    drive: pad.map(b => b.id).join(),
    retired: !!d.querySelector('#left,#right,#brake') || /brak|drift/i.test(text('game')),
    uniqueFlip: d.querySelectorAll('[id="flip"]').length === 1 && el('flip')?.tagName === 'BUTTON',
    circle: stickOK(),
    separated: boxes.every((a, i) => a.left >= 0 && a.right <= w.innerWidth && a.bottom <= w.innerHeight &&
      boxes.slice(i + 1).every(b => b.top >= a.bottom || b.bottom <= a.top || b.left >= a.right || b.right <= a.left)),
    touch: shown('drive'), charge: Number(el('hud')?.style.getPropertyValue('--charge')),
    airborne: el('trick')?.classList.contains('ready'), flipReady: el('flip')?.classList.contains('ready'),
    cue: text('cue'), landing: text('catch'), combo: shown('combo') ? text('value') : '',
    risk: el('callout')?.classList.contains('risk'),
    banked: el('callout')?.classList.contains('bank'),
    record: !!el('record') && !el('record')?.hidden && !!text('best'),
    total: text('total'), points: num('points'), peak: num('peakSpeed'), air: num('air'), place: text('place'),
    boards: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), o => o.value),
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'stick', 'tuck', 'flip', 'trick'].every(id => action(id) === 'none') && action('play') === 'manipulation',
    sized: controls.every(b => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44;
    }),
    clicks: Object.fromEntries(controls.flatMap(b => {
      const rect = b.getBoundingClientRect(), point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
      return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
    })),
  };
});
