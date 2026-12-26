import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const entry = extract(({ document }) => {
  const a = document.querySelector('a[href="/games/arch-600/"]');
  if (!a) return null;
  const r = a.getBoundingClientRect();
  return { Click: { fingerprint: getFingerprint(a), point: { x: r.x + r.width / 2, y: r.y + r.height / 2 } } };
});

export const ui = extract(({ document: d, window: w }) => {
  const here = w.location.pathname.startsWith('/games/arch-600/');
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const canvas = d.querySelector<HTMLCanvasElement>('#scene');
  const rendered = !!canvas?.dataset.engine;
  const gl = rendered && canvas?.getContext('webgl2');
  const hud = el('hud')?.dataset;
  const buttons = Array.from(d.querySelectorAll<HTMLElement>('#game button:enabled')).filter(n => n.getClientRects().length);
  const pads = ['q', 'w', 'o', 'p'];
  const motion = [...pads, 'look'];
  const [minutes, seconds] = text('timer').split(':').map(Number);
  const instruments = ['prompt', 'swing', 'call', 'labels', 'combo', 'gust'];
  const inView = (id: string) => {
    const r = el(id)?.getBoundingClientRect();
    return !!r && r.left >= 0 && r.top >= 0 && r.right <= (w.visualViewport?.width ?? w.innerWidth) &&
      r.bottom <= (w.visualViewport?.height ?? w.innerHeight);
  };
  const clicks = Object.fromEntries(buttons.flatMap(n => {
    const rect = n.getBoundingClientRect(), point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    if (!n.contains(d.elementFromPoint(point.x, point.y))) return [];
    return [[n.id || 'close', { Click: { fingerprint: getFingerprint(n), point } }]];
  }));
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (d.querySelectorAll('a[href="/games/arch-600/"]').length === 1 &&
      !!d.querySelector('a[href="/games/arch-600/"]')?.parentElement?.textContent?.includes('600 monkey bars') &&
      !!d.querySelector('a[href="/games/arch-600/"]')?.parentElement?.textContent?.includes('QWOP')),
    screen: here && d.body?.dataset.screen,
    view: ['title', 'hud', 'paused', 'result'].filter(id => here && shown(id)).join(','),
    modal: d.querySelector('dialog[open]')?.id, clicks, error: shown('error'), rendered,
    valid: !!gl && !gl.isContextLost() && gl.drawingBufferWidth === canvas?.width && gl.drawingBufferHeight === canvas?.height &&
      canvas.width > 0 && canvas.height > 0 && canvas.width <= 2 * canvas.clientWidth && canvas.height <= 2 * canvas.clientHeight,
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') === 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', ...motion].every(id => el(id) && w.getComputedStyle(el(id)!).touchAction === 'none' &&
        w.getComputedStyle(el(id)!).userSelect === 'none') && d.documentElement.scrollWidth === w.innerWidth &&
      !!el('play') && w.getComputedStyle(el('play')!).touchAction === 'manipulation',
    sized: buttons.every(b => { const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44; }),
    accessible: [...motion, 'camera', 'pause'].every(id => !!clicks[id] && inView(id)),
    passThrough: instruments.every(id => el(id) && w.getComputedStyle(el(id)!).pointerEvents === 'none'),
    controls: shown('controls') || shown('swing'), ready: hud?.ready === 'true', hanging: hud?.hanging === 'true',
    limbControls: Array.from(d.querySelectorAll('#controls button'), b => b.id).join(',') === motion.join(',') &&
      pads.every((id, i) => el(id)?.classList.contains('pad') && text(id) === ['QL Arm', 'WR Arm', 'OL Leg', 'PR Leg'][i]) &&
      !d.querySelector('.pad :not(b), #hud[data-left], #hud[data-right]'),
    reduced: d.body?.dataset.motion === 'reduced', systemReduce: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    forceReduce: el('motion')?.getAttribute('aria-pressed') === 'true', motion: text('motion'),
    still: !el('hud')?.getAnimations({ subtree: true }).length,
    drop: Number(hud?.drop), wipeout: text('runInfo').startsWith('Wipeout'),
    forward: !el('swing')?.classList.contains('back'),
    prompt: text('prompt'), power: text('power'), lit: pads.filter(k => el(k)?.classList.contains('next')).join(''),
    keys: pads.filter(k => el(k)?.classList.contains('down')).join(''),
    marked: motion.every(k =>
      (el(k)?.getAttribute('aria-pressed') === 'true') === el(k)?.classList.contains('down')),
    held: motion.some(k => el(k)?.classList.contains('down')),
    marker: parseFloat(el('needle')?.style.left ?? ''), zone: parseFloat(el('zone')?.style.left ?? ''),
    width: parseFloat(el('zone')?.style.width ?? ''),
    perfect: hud?.perfect === 'true', sweetVisible: shown('sweet'),
    sweet: parseFloat(el('sweet')?.style.left ?? ''), sweetWidth: parseFloat(el('sweet')?.style.width ?? ''),
    safety: shown('safety') ? text('safety') : '', roped: hud?.roped === 'true', started: text('timer') !== '0:00.00',
    bar: Number(text('bar')), phase: text('phase'), combo: shown('combo') ? text('combo') : '',
    route: parseFloat(el('marker')?.style.left ?? ''), camera: hud?.camera, state: hud?.state, next: hud?.next,
    elapsedSec: minutes * 60 + seconds,
    live: text('online'), rank: Number(text('position').split('/')[0]), count: Number(text('position').split('/')[1]),
    result: text('finish'), record: shown('personal') && /best/i.test(text('personal')), receipt: text('receipt'), publish: el('publish')?.getAttribute('aria-pressed') === 'true',
    far: el('far')?.getAttribute('aria-pressed') === 'true', speed: el('fast')?.getAttribute('aria-pressed') === 'true',
    rows: text('rows'), saved: text('status').startsWith('Your rank:'),
  };
});
