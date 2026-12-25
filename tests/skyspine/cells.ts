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
  const controls = Array.from(d.querySelectorAll<HTMLButtonElement>('#game button[id]:enabled')).filter(b => shown(b.id));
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
    live: text('live'), rank: num('rank'), field: num('field'), speed: num('speed'),
    meters: Number(el('meters')?.dataset.metres), distance: text('meters'), score: num('score'), drop: text('dropMetres'),
    split: parseFloat(el('distance')?.style.width || '0'), endless: d.querySelector('.facts')?.textContent?.includes('Endless ridge'),
    course: text('sector'), callout: text('callout'), dots: d.querySelectorAll('#dots b:not([hidden])').length,
    drive: Array.from(d.querySelectorAll('#drive button'), b => b.id).join(),
    touch: shown('drive'), charge: Number(el('hud')?.style.getPropertyValue('--charge')),
    airborne: el('trick')?.classList.contains('ready'), combo: shown('combo') ? text('combo') : '',
    banked: el('callout')?.classList.contains('bank'),
    record: !!el('record') && !el('record')?.hidden && !!text('best'),
    total: text('total'), points: num('points'), peak: num('peakSpeed'), air: num('air'), place: text('place'),
    boards: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), o => o.value),
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'left', 'right', 'tuck', 'brake', 'trick'].every(id => action(id) === 'none') && action('play') === 'manipulation',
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
