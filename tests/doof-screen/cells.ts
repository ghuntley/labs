import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const node = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!node(id)?.getClientRects().length;
  const text = (id: string) => node(id)?.textContent?.trim() ?? '';
  const number = (id: string) => Number(text(id).replace(/[, +%×]/g, ''));
  const touch = (id: string) => !!node(id) && w.getComputedStyle(node(id)!).touchAction;
  const path = w.location.pathname;
  const screen = path === '/games/doof-screen/' && d.body?.dataset.screen;
  const buttons = Array.from(d.querySelectorAll<HTMLButtonElement>('#game button[id]')).filter(b => visible(b.id));
  const controls = ['left','right','m0','m1','m2','m3'];
  const pressed = (id: string) => node(id)?.getAttribute('aria-pressed') === 'true';
  const motion = d.body?.dataset.motion;
  const badge = visible('next') ? node('next') : null;
  const warning = visible('warning') ? node('warning') : null;
  return {
    screen, listed: !['/', '/games/'].includes(path) || d.querySelectorAll('a[href="/games/doof-screen/"]').length === 1,
    visible: ['title','guide','offline','hud','paused','result','shed'].filter(visible).join(','),
    zoom: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene',...controls].every(id => touch(id) === 'none') && touch('play') === 'manipulation',
    sized: buttons.every(b => b.getBoundingClientRect().width >= 48 && b.getBoundingClientRect().height >= 48),
    dialog: !!d.querySelector('dialog[open]'), boards: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), o => o.value),
    charge: number('charge'), score: number('score'), streak: number('streak'), mates: number('mates'),
    hearts: d.querySelectorAll('#health svg:not(.lost)').length, multi: number('multi'),
    target: Number(node('cue')?.dataset.target), call: text('call'), hint: text('instruction'), clock: text('clock'),
    motion, motionButtons: ['motion','guideMotion'].every(id =>
      pressed(id) === (motion === 'on') && text(id) === `Motion ${motion}` && touch(id) === 'manipulation'),
    pulse: node('cue')?.style.getPropertyValue('--pulse'), held: controls.some(id => node(id)?.dataset.held === 'true'),
    preview: badge?.parentElement?.id, badge: badge?.textContent, finalBeat: !!d.querySelector('#beats i:last-child.lit'),
    activePad: d.querySelector('#deck .target')?.id, force: text('force'), lean: warning?.dataset.lean,
    warning: !!warning, danger: node('level')?.classList.contains('danger'),
    live: controls.slice(2).filter(pressed).join(','), tilt: parseFloat(node('needle')?.style.left ?? ''),
    best: number('best'), total: number('total'), longest: number('longest'), reason: node('result')?.dataset.reason,
    credits: number('credits'), earned: number('earned'), levels: Array.from(d.querySelectorAll<HTMLElement>('.part'), b => Number(b.dataset.level)),
    clicks: Object.fromEntries(buttons.flatMap(b => {
      const r = b.getBoundingClientRect(), point = { x: r.x + r.width/2, y: r.y + r.height/2 };
      if (b.disabled || !b.contains(d.elementFromPoint(point.x,point.y))) return [];
      return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
    })),
  };
});
