import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const text = (id: string) => el(id)?.textContent?.trim() ?? '';
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const click = (n: Element | null | undefined) => {
    if (!n || !n.getClientRects().length || n.matches(':disabled')) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!n.contains(d.elementFromPoint(point.x, point.y))) return null;
    return { Click: { fingerprint: getFingerprint(n), point } };
  };
  const links = d.querySelectorAll<HTMLAnchorElement>('a[href="/games/event-horizon-golf/"]');
  links[0]?.scrollIntoView({ block: 'center' });
  const ds = d.body?.dataset ?? ({} as DOMStringMap);
  const canvas = el('scene') as HTMLCanvasElement | null;
  const game = w.location.pathname === '/games/event-horizon-golf/';
  const ids = ['playTour', 'playLive', 'playFriends', 'openCourse', 'openHelp', 'openSettings', 'muteTitle', 'btnHint', 'btnView',
    'btnPause', 'btnSwing', 'btnClub', 'btnNext', 'btnRetry', 'btnAgain', 'btnHome', 'btnResume', 'btnRestart', 'btnConcede',
    'btnPSettings', 'btnQuit', 'tLeave', 'btnEmote'];
  const targets = [...d.querySelectorAll<HTMLElement>('#title .btn, #tools .btn, #nudge .btn')].filter(b => b.getClientRects().length);
  const value = (id: string) => Number((el(id) as HTMLInputElement | null)?.value ?? 0);
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Event Horizon Golf'),
    entry: click(links[0]),
    ready: game && !!ds.screen && ds.screen !== 'boot',
    screen: ds.screen ?? '', phase: ds.phase ?? '', mode: ds.mode ?? '', modal: ds.modal ?? '',
    hole: Number(ds.hole ?? 0), strokes: Number(ds.strokes ?? 0), cap: Number(ds.cap ?? 0), card: Number(ds.card ?? 0),
    shownStrokes: Number(text('hStrokes')),
    aimed: ds.aim === 'set',
    power: shown('aimInfo') ? parseInt(text('powerText'), 10) : 0,
    live: Number(ds.live ?? 0),
    rows: d.querySelectorAll('#board li').length,
    fading: !!el('fade')?.classList.contains('on'),
    open: ['title', 'hud', 'holeDone', 'final', 'pause'].filter(shown),
    flightPad: shown('flightPad'), side: shown('side'), tally: shown('tally'),
    points: Number(el('dPoints')?.dataset.v ?? 0),
    tourPoints: Number(el('fPoints')?.dataset.v ?? 0),
    cardCells: d.querySelectorAll('#dCard tr.me i').length,
    finalCells: d.querySelectorAll('#fCard tr.me i').length,
    shards: d.querySelectorAll('#motes svg.on').length,
    effects: [value('sShake'), value('sFlash')],
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    tappable: targets.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    width: w.innerWidth, height: w.innerHeight,
    close: click(ds.modal ? el(ds.modal)?.querySelector('[data-close]') : null),
    firstHole: click(d.querySelector('.holeCard')),
    clicks: Object.fromEntries(ids.map(id => [id, click(el(id))])),
  };
});
