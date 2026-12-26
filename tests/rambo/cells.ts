import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const text = (id: string) => d.getElementById(id)?.textContent?.trim() ?? '';
  const touch = (id: string) => {
    const el = d.getElementById(id);
    return el && w.getComputedStyle(el).touchAction;
  };
  // Browser defaults may follow All games into another game with a #hud.
  const yard = w.location.pathname.startsWith('/games/rambo/');
  const shown = (id: string) => yard && !!d.getElementById(id)?.getClientRects().length;
  const number = (id: string) => Number((d.getElementById(id)?.textContent ?? '').replace(/,/g, ''));
  const buttons = Array.from(d.querySelectorAll<HTMLButtonElement>('button[id]:enabled')).filter(
    b => yard && b.getClientRects().length
  );
  return {
    screen: yard && d.body?.dataset.screen,
    play: shown('hud'),
    pause: shown('paused'),
    title: shown('title'),
    results: shown('results'),
    hp: number('hp'),
    weapon: text('weapon'),
    icons: ['lmg', 'pump', 'saw', 'teeth'].filter(shown).join(','),
    ammo: text('ammo'),
    capacity: text('mag'),
    counter: shown('capacity'),
    shield: shown('shield'),
    shieldText: text('shield').toUpperCase(),
    status: text('status'),
    score: number('score'),
    life: number('life'),
    high: number('high'),
    streak: number('streak'),
    result: number('r-score'),
    resultHigh: number('r-record'),
    kills: number('r-life'),
    record: number('r-best'),
    boost: d.getElementById('buff')?.textContent ?? '',
    primary: Array.from(d.querySelectorAll('#title button.primary'), b => b.textContent?.trim().toUpperCase()),
    playButton: shown('play'),
    starting: d.querySelector('button[aria-busy="true"]')?.id,
    inert: d.getElementById('menu')?.hasAttribute('inert'),
    again: text('again'),
    notice: shown('notice') ? text('notice') : '',
    passThrough: w.getComputedStyle(d.getElementById('notice') ?? d.documentElement).pointerEvents === 'none',
    rendered: !!d.getElementById('scene')?.dataset.engine && !!text('enemies'),
    legacy:
      !!d.querySelector('#solo, #multi, #rematch, #room, #lobby, #invite, #code, #join-form, #create, #join, #start') ||
      /play solo|multiplayer|invite code|create room|join room|start match|deathmatch/i.test(text('menu')),
    wave: text('wave'),
    enemies: text('enemies'),
    live: text('live').toUpperCase(),
    guide: shown('guide'),
    reduced: d.body?.dataset.reduced,
    reducePressed: d.getElementById('reduce')?.getAttribute('aria-pressed'),
    reduceLabel: text('reduce-state'),
    effectsVisible: shown('embers') || shown('hitmark'),
    controls: text('guide'),
    listing: d.querySelector('li > a[href="/games/rambo/"]')?.parentElement?.textContent,
    zoomLocked:
      d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
        'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      ['scene', 'stick', 'fire', 'puff', 'switch'].every(id => touch(id) === 'none') &&
      touch('play') === 'manipulation',
    panel: shown('labs-panel'),
    rankings: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), o => o.value),
    sized: buttons.every(b => {
      const rect = b.getBoundingClientRect();
      return rect.width >= 44 && rect.height >= 44;
    }),
    clicks: Object.fromEntries(
      buttons.flatMap(b => {
        const rect = b.getBoundingClientRect(),
          point = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
        if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
        return [[b.id, { Click: { fingerprint: getFingerprint(b), point } }]];
      })
    ),
  };
});
