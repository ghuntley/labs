import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (n?: Element | null) => !!n && n.getClientRects().length > 0;
  const click = (node?: Element | null) => {
    if (!node || !shown(node) || node.matches(':disabled')) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  // Exploration can wander into other games; only judge this one.
  const ds: Record<string, string | undefined> = w.location.pathname.startsWith('/games/atomic-bomberman/') ? d.body?.dataset ?? {} : {};
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/atomic-bomberman/"]');
  const screens = ['title', 'setup', 'room', 'help', 'settings', 'pause', 'scores'].filter(id => shown(el(id)));
  const active = el(ds.screen ?? '');
  const buttons = active ? [...active.querySelectorAll<HTMLElement>('button')].filter(shown) : [];
  const cv = el('game');
  const ids = ['playBtn', 'quickBtn', 'setupBtn', 'roomBtn', 'helpBtn', 'settingsBtn', 'setupGo', 'setupBack', 'helpBack', 'setBack',
    'roomBack', 'joinBtn', 'pauseBtn', 'resumeBtn', 'restartBtn', 'quitBtn', 'pauseSet', 'nextBtn', 'scoreQuit', 'fastBtn', 'muteBtn'];
  const n = (k: string) => Number(ds[k] ?? NaN);
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Atomic Bomberman'),
    entry: click(links[0]),
    screen: ds.screen ?? '',
    screens,
    errors: n('errors'),
    phase: ds.phase ?? '',
    alive: n('alive'), players: n('players'), round: n('round'), bombs: n('bombs'),
    px: n('px'), py: n('py'), state: ds.state ?? '',
    net: ds.net ?? '',
    roster: d.querySelectorAll('#roster li').length,
    dead: d.querySelectorAll('#roster li.dead').length,
    hud: shown(el('hud')),
    clock: el('clock')?.textContent ?? '',
    scores: d.querySelectorAll('#scoreList li').length,
    next: el('nextBtn')?.textContent ?? '',
    roomErr: el('roomErr')?.textContent ?? '',
    sub: el('playSub')?.textContent ?? '',
    record: el('record')?.textContent ?? '',
    locked: !!cv && w.getComputedStyle(cv).touchAction === 'none',
    small: buttons.filter(b => b.offsetHeight < 40 || b.offsetWidth < 40).map(b => b.id || b.textContent).join(','),
    overflow: d.documentElement.scrollWidth > w.innerWidth + 1,
    quiet: d.querySelector('[data-key=captions]')?.getAttribute('aria-pressed') === 'false',
    fast: (el('fastBtn')?.textContent ?? '').startsWith('Normal'),
    bombers: Number(d.querySelector('#rules output')?.textContent ?? 0),
    arena: ds.arena ?? '',
    picked: d.querySelector('#arenaPick [aria-pressed=true]')?.textContent ?? '',
    clicks: {
      ...Object.fromEntries(ids.map(id => [id, click(el(id))])),
      captions: click(d.querySelector('[data-key=captions]')),
      fewer: click(d.querySelector('[aria-label="Decrease Bombers"]')),
      arena: click(d.querySelectorAll('#arenaPick button')[3]),
    } as Record<string, any>,
  };
});
