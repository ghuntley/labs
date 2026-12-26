import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const txt = (id: string) => el(id)?.textContent?.trim().toLowerCase() || '';
  const buttons = Array.from(d.querySelectorAll<HTMLElement>('#game button:enabled,#stick')).filter(n => shown(n.id));
  const settings = Array.from(d.querySelectorAll<HTMLInputElement>('.motion input'));
  const reduced = d.body?.dataset.motion === 'reduced';
  const surface = d.querySelector<HTMLCanvasElement>('#scene');
  const loaded = surface?.dataset.engine === 'webgl2';
  const gl = loaded && surface?.getContext('webgl2');
  const pad = Array.from(d.querySelectorAll<HTMLElement>('#stick,#drive button'));
  const boxes = pad.map(n => n.getBoundingClientRect());
  const ring = el('stick'), knob = el('knob');
  const circle = () => {
    if (!ring || !knob || ![knob, ring].every(n => w.getComputedStyle(n).borderRadius === '50%')) return false;
    if (!shown('stick')) return !knob.style.transform;
    const a = ring.getBoundingClientRect(), b = knob.getBoundingClientRect();
    return Math.abs(a.width - a.height) < .1 && b.width >= 44 && Math.hypot(b.x - a.x + (b.width - a.width) / 2,
      b.y - a.y + (b.height - a.height) / 2) <= (a.width - b.width) / 2 + 1;
  };
  const here = w.location.pathname.startsWith('/games/gapshift/');
  const hud = el('hud')?.dataset;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (d.querySelectorAll('a[href="/games/gapshift/"]').length === 1 &&
      d.querySelector('a[href="/games/skyspine/"]')?.parentElement?.previousElementSibling?.querySelector('a')?.textContent === 'Gapshift'),
    here, loaded, widthPx: w.innerWidth, frame: !!(gl && !gl.isContextLost() && surface && gl.drawingBufferWidth === surface.width &&
      gl.drawingBufferHeight === surface.height && surface.width * surface.height > 0), error: shown('notice'),
    screen: here && d.body?.dataset.screen, modal: !!d.querySelector('dialog[open]'),
    reduced, settingsMatch: settings.length === 2 && settings.every(n => n.checked === reduced &&
      (!shown(n.id) || (n.labels?.[0]?.getBoundingClientRect().height ?? 0) >= 44)),
    systemReduced: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    quiet: ['flash','wind'].every(id => Number(el(id)?.style.opacity) === 0) &&
      !!el('callout') && w.getComputedStyle(el('callout')!).animationName === 'none',
    view: ['title','hud','paused','result'].filter(shown).join(),
    pad: pad.map(n => n.id).join(), circle: circle(), touch: shown('stick'),
    separated: boxes.every((a,i) => a.left >= 0 && a.right <= w.innerWidth && a.bottom <= w.innerHeight &&
      boxes.slice(i+1).every(b => b.left >= a.right || b.right <= a.left || b.top >= a.bottom || b.bottom <= a.top)),
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      [surface, ...pad].every(n => n && w.getComputedStyle(n).touchAction === 'none') &&
      !!el('play') && w.getComputedStyle(el('play')!).touchAction === 'manipulation',
    brake: !!el('brake') || /brak/i.test(txt('game')),
    charge: Number(el('hud')?.style.getPropertyValue('--charge')), air: hud?.air === 'true', cleared: Number(hud?.cleared),
    ready: ['flip','trick'].filter(id => el(id)?.classList.contains('ready')).length,
    camera: hud?.camera, speed: Number(txt('speed')), meters: Number(el('meters')?.dataset.m),
    distance: txt('meters'), score: parseInt(txt('score').replaceAll(',', '')), live: txt('live'),
    crossing: txt('crossing'), width: parseFloat(txt('window')), bars: d.querySelectorAll('#track i').length,
    cue: txt('cue'), detail: txt('detail'), kind: el('callout')?.dataset.kind,
    green: el('track')?.classList.contains('open'), release: el('tuck')?.classList.contains('go'),
    line: parseFloat(el('align')?.querySelector('i')?.style.width || ''), reason: txt('reason'),
    result: txt('distance'), points: Number(txt('points').replaceAll(',', '')), gaps: Number(txt('gates')),
    note: txt('releaseNote'),
    clicks: Object.fromEntries([...buttons, ...settings.filter(n => shown(n.id) && !n.disabled)].flatMap(n => {
      const b = n.getBoundingClientRect(), point = {x:b.x + b.width / 2, y:b.y + b.height / 2};
      if (!n.contains(d.elementFromPoint(point.x, point.y))) return [];
      return [[n.id, { Click: { fingerprint: getFingerprint(n), point } }]];
    })),
    sized: buttons.every(n => {const box = n.getBoundingClientRect(); return box.width >= 44 && box.height >= 44; }),
  };
});
