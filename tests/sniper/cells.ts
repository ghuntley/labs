import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const here = w.location.pathname.startsWith('/games/sniper/');
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => here && !!el(id)?.getClientRects().length;
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const n = (id: string) => Number(text(id).replace(/[^0-9.-]/g, ''));
  const action = (id: string) => {
    const node = el(id);
    return node && w.getComputedStyle(node).touchAction;
  };
  const controls = Array.from(d.querySelectorAll<HTMLButtonElement>('button[id]:enabled')).filter((b) => shown(b.id));
  const views = ['title', 'hud', 'cinema', 'dead', 'paused'].filter(shown);
  return {
    here,
    view: views.join(','),
    screen: here && d.body?.dataset.screen,
    listed:
      !['/', '/games/'].includes(w.location.pathname) || d.querySelectorAll('a[href="/games/sniper/"]').length === 1,
    play: text('play').toUpperCase(),
    primary: d.querySelectorAll('#title .primary').length,
    legacy: !!d.querySelector('#room,#solo,#multi,#lobby,#join,#code,#invite'),
    busy: el('play')?.getAttribute('aria-busy') === 'true',
    inert: el('title')?.hasAttribute('inert'),
    panel: shown('labs-panel'),
    guide: shown('guide'),
    reduced: d.body?.classList.contains('reduced'),
    motionPressed: el('motion')?.getAttribute('aria-pressed'),
    motionLabel: el('motion')?.querySelector('b')?.textContent,
    notice: shown('notice') ? text('notice') : '',
    boards: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), (o) => o.value),
    live: text('live').toUpperCase(),
    online: el('live')?.classList.contains('online'),
    guard: text('guard'),
    crouch: el('crouch')?.getAttribute('aria-pressed') === 'true',
    score: n('score'),
    streak: n('streak'),
    hp: n('hp'),
    ammo: n('ammo'),
    bolt: text('bolt'),
    range: n('range'),
    zoom: n('zoomText'),
    optic: shown('optic'),
    scope: el('scope')?.getAttribute('aria-pressed') === 'true',
    rendered: !!el('scene')?.dataset.engine,
    replay: !!el('replay') && !el('replay')?.hasAttribute('disabled'),
    deathReplay: !!el('deadReplay') && !el('deadReplay')?.hasAttribute('disabled'),
    film: text('film'),
    impact: text('impact'),
    banner: shown('banner'),
    best: n('best'),
    locked:
      d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
        'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'stick', 'scope', 'fire', 'focus', 'zoom', 'crouch'].every((id) => action(id) === 'none') &&
      action('play') === 'manipulation',
    sized: controls.every((b) => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44;
    }),
    clicks: Object.fromEntries(
      controls.flatMap((b) => {
        const rect = b.getBoundingClientRect(),
          point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
        return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
      })
    ),
  };
});
