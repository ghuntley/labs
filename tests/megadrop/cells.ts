import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const game = extract(({ document: d, window: w }) => {
  const id = (name: string) => d.getElementById(name);
  const shown = (name: string) => !!id(name)?.getClientRects().length;
  const text = (name: string) => id(name)?.textContent?.trim().toLowerCase() ?? '';
  const num = (name: string) => Number(text(name).replace(/[^0-9.-]/g, ''));
  const controls = Array.from(d.querySelectorAll<HTMLElement>('button[id]:enabled,#steer,#motion')).filter(b => shown(b.id));
  const gear = id('gear')?.style;
  const canvas = d.querySelector<HTMLCanvasElement>('#scene');
  const here = w.location.pathname.startsWith('/games/megadrop/');
  const active = here && canvas?.dataset.ready === 'true';
  const gl = active && canvas?.getContext('webgl2');
  const action = (name: string) => id(name) && w.getComputedStyle(id(name)!).touchAction;
  const modal = id('sheet')?.getAttribute('open') != null;
  const row = d.querySelector('a[href="/games/megadrop/"]');
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (!!row && !row.parentElement?.previousElementSibling &&
      d.querySelectorAll('a[href="/games/megadrop/"]').length === 1 && row.textContent === 'MEGA DROP'),
    active, here, failed: here && shown('error'), phase: d.body?.dataset.phase, mode: d.body?.dataset.camera,
    ready: shown('launch'), riding: shown('guide'), menu: modal ? id('sheet')?.dataset.view : '',
    modalCount: ['manual', 'tiers', 'boards', 'result', 'paused'].filter(shown).length,
    motionControl: shown('motion'), reduced: d.body?.classList.contains('reduced'), lines: shown('lines'),
    systemReduced: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    motionChecked: d.querySelector<HTMLInputElement>('#reduceMotion')?.checked,
    lean: Number(gear?.getPropertyValue('--lean')), idleBob: Number(gear?.getPropertyValue('--bob')),
    roll: Number(gear?.getPropertyValue('--roll')), gear: shown('gear'),
    surface: !!(gl && canvas && !gl.isContextLost() && gl.drawingBufferWidth === canvas.width && gl.drawingBufferHeight === canvas.height && canvas.height * canvas.width > 0),
    zoom: d.querySelector('meta[name=viewport]')?.getAttribute('content') === 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'steer', 'flip', 'trick', 'tuck', 'pump'].every(name => action(name) === 'none') && action('drop') === 'manipulation',
    sized: controls.every(b => { const box = b.getBoundingClientRect(); return box.width >= 43.99 && box.height >= 43.99; }),
    height: num('height'), score: num('score'), speed: num('speed'), live: text('live'), rivals: Number(canvas?.dataset.rivals),
    frame: Number(d.body?.dataset.frame), ball: Number(d.body?.dataset.ball), gutter: d.body?.dataset.gutter === 'true',
    standing: d.querySelectorAll('#rack i:not(.down)').length, rack: d.querySelectorAll('#rack i').length,
    boxes: d.querySelectorAll('#frames > div').length, best: num('stat'), marks: Array.from(d.querySelectorAll('#frames b'), b => b.textContent),
    total: Number(d.querySelector('#frames > div:last-child strong')?.textContent), recap: text('recap') === text('frames'),
    aim: shown('line'), objective: text('objective'), turn: text('turn'),
    prompt: text('tip'), cue: text('callout'), pump: shown('pumpMeter'), stats: text('stats'), final: num('final'),
    clicks: Object.fromEntries(controls.flatMap(b => {
      const rect = b.getBoundingClientRect(), point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
      return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
    })),
  };
});
