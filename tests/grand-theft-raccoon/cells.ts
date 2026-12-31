import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const visible = (id: string) => !!el(id)?.getClientRects().length;
  const click = (e: HTMLElement | null) => {
    if (!e) return;
    const r = e.getBoundingClientRect(),
      point = { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    if (e.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(e) } };
  };
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/grand-theft-raccoon/"]');
  const canvas = el('scene') as HTMLCanvasElement | null,
    ready = canvas?.dataset.engine === 'webgl2';
  const gl = ready && canvas?.getContext('webgl2');
  const hud = el('hud')?.dataset;
  const buttons = ['play', 'settings', 'pause', 'resume', 'set-crew', 'set-glow', 'home', 'ride', 'jump', 'grab', 'honk'];
  const pads = ['stick', 'jump', 'grab', 'ride', 'honk'].filter(visible).map((id) => el(id)!);
  return {
    listed:
      !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Grand Theft Raccoon'),
    entry: click(links[0]),
    ready,
    error: visible('error'),
    screen: d.body?.dataset.screen,
    view: ['title', 'hud'].filter(visible).join(),
    modal: !!d.querySelector('dialog[open]'),
    graphics: !!gl && !gl.isContextLost() && gl.drawingBufferWidth > 0 && gl.drawingBufferHeight > 0,
    locked:
      !!canvas &&
      w.getComputedStyle(canvas).touchAction === 'none' &&
      d.querySelector('meta[name=viewport]')?.getAttribute('content')?.includes('user-scalable=no'),
    pads: pads.every((e) => {
      const r = e.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && w.getComputedStyle(e).touchAction === 'none';
    }),
    held: !!d.querySelector('[data-game-controls] [aria-pressed=true]'),
    buttons: Object.fromEntries(buttons.map((id) => [id, click(el(id))])),
    glow: el('set-glow')?.getAttribute('aria-pressed'),
    joining: el('set-crew')?.getAttribute('aria-pressed'),
    level: +(hud?.heat || 0),
    marks: d.querySelectorAll('#heat .lit').length,
    stage: +(hud?.stage || 0),
    cash: +(hud?.cash || 0),
    snacks: +(hud?.snacks || 0),
    hot: +(hud?.hot || 0),
    ride: +(hud?.ride || 0),
    lives: +(hud?.lives || 0),
    combo: +(hud?.combo || 0),
    crew: +(hud?.crew || 0),
    chunks: +(hud?.chunks || 0),
    tips: +(hud?.tips || 0),
    hops: +(hud?.hops || 0),
    horns: +(hud?.horns || 0),
    rides: +(hud?.rides || 0),
    task: el('task')?.textContent,
    location: el('location')?.textContent,
  };
});
