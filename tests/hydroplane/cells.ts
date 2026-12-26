import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const num = (id: string) => Number(text(id).replace(/[^0-9.-]/g, ''));
  const pressed = (id: string) => el(id)?.getAttribute('aria-pressed') === 'true';
  const style = (id: string) => el(id) && w.getComputedStyle(el(id)!);
  const here = w.location.pathname.startsWith('/games/hydroplane/');
  const screen = here && d.body?.dataset.screen;
  const buttons = Array.from(d.querySelectorAll<HTMLButtonElement>('#game button[id]:enabled')).filter(b => shown(b.id));
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) ||
      d.querySelectorAll('a[href="/games/hydroplane/"]').length === 1 && !!d.querySelector('ul li:first-child a[href="/games/hydroplane/"]'),
    screen, visible: ['title', 'hud', 'result', 'paused'].filter(shown).join(','),
    panel: !!d.querySelector('dialog[open]'), career: pressed('career'), showdown: pressed('showdown'),
    categories: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), opt => opt.value),
    cash: num('cash'), stage: text('stage'), car: text('vehicle'), locked: shown('locked'), play: text('play'),
    busy: el('play')?.getAttribute('aria-busy') === 'true',
    ready: el('scene')?.dataset.engine === 'three' && Number(el('scene')?.getAttribute('width')) > 0 &&
      Number(el('scene')?.getAttribute('height')) > 0,
    notice: shown('notice') && text('notice'), drive: shown('drive'), stamp: shown('stamp') && text('stamp'),
    driver: text('carName'), held: ['gas','boost','left','right','up','down'].filter(pressed),
    guide: shown('guide'), reduced: d.body?.dataset.motion === 'reduced',
    systemReduced: w.matchMedia('(prefers-reduced-motion: reduce)').matches,
    motion: pressed('motion'), pauseMotion: pressed('pauseMotion'), stampAnimation: style('stamp')?.animationName,
    distance: num('distance'), remaining: num('remaining'), speed: num('speed'), angle: num('angle'),
    boost: Number(el('fuel')?.firstElementChild?.getAttribute('style')?.match(/scaleX\((.+?)\)/)?.[1] ?? 1),
    marks: shown('card') ? text('card') : '', verdict: text('verdict'), metres: num('metres'),
    wreck: num('wreck'), score: num('points'), earnings: text('earnings'),
    zoom: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'left', 'right', 'gas', 'boost', 'up', 'down'].every(id => style(id)?.touchAction === 'none') &&
      style('play')?.touchAction === 'manipulation',
    sized: buttons.every(b => b.getBoundingClientRect().width >= 48 && b.getBoundingClientRect().height >= 48),
    clicks: Object.fromEntries(buttons.flatMap(b => {
      const r = b.getBoundingClientRect(), point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
      if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
      return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
    })),
  };
});
