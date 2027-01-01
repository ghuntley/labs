import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (node?: HTMLElement | null) => {
    if (!node?.getClientRects().length || node.matches(':disabled')) return;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
  };
  const num = (id: string) => Number((el(id)?.textContent || '0').replace(/[^0-9.-]/g, ''));
  const links = d.querySelectorAll<HTMLElement>('a[href="/games/swoopy/"]');
  links[0]?.scrollIntoView({ block: 'center' });
  const ds = d.body?.dataset ?? {};
  const hud = el('hud')?.dataset ?? {};
  const canvas = el('scene') as HTMLCanvasElement | null;
  const buttons = [...d.querySelectorAll<HTMLElement>('#app button')].filter(b => b.getClientRects().length);
  const rows = [...d.querySelectorAll('#board li')].map(li => Number((li.lastElementChild?.textContent || '0').replace(/,/g, '')));
  const [m, s] = (el('clockT')?.textContent || '0:00').split(':').map(Number);
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' || (links.length === 1 && links[0].textContent === 'Swoopy Boi'),
    entry: click(links[0]),
    screen: ds.screen || '',
    mode: ds.mode || '',
    state: hud.state || '',
    run: Number(hud.run || 0),
    live: Number(hud.live || 0),
    panels: ['title', 'hud', 'paused', 'result', 'lobby'].filter(shown),
    dialog: !!d.querySelector('dialog[open]'),
    score: Number(el('score')?.dataset.v || 0),
    shownScore: num('score'),
    total: Number(el('total')?.dataset.v || 0),
    lives: Number(el('lives')?.dataset.n || 0),
    feathers: el('lives')?.children.length || 0,
    drops: num('dropN'),
    clock: m * 60 + s,
    rows,
    mine: d.querySelectorAll('#board li.me').length,
    final: d.querySelectorAll('#final li').length,
    stats: d.querySelectorAll('#stats div').length,
    pops: el('pops')?.children.length || 0,
    boostReady: !!el('boost')?.classList.contains('ready'),
    boostOn: !!el('boost') && !(el('boost') as HTMLButtonElement).disabled,
    locked: !!canvas && canvas.width > 0 && w.getComputedStyle(canvas).touchAction === 'none',
    targets: buttons.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    fits: buttons.every(b => { const r = b.getBoundingClientRect(); return r.left >= -2 && r.right <= w.innerWidth + 2; }),
    width: w.innerWidth,
    close: click(d.querySelector<HTMLElement>('dialog[open] [data-close]')),
    clicks: Object.fromEntries(
      ['play', 'race', 'mates', 'nest', 'help', 'settings', 'mute', 'pause', 'resume', 'restart', 'quit', 'again', 'home', 'drop', 'boost', 'lobbyBack', 'surface'].map(id => [id, click(el(id))])
    ),
  };
});
