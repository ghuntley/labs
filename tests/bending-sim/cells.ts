import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const num = (s: string) => Number(s.replaceAll(',', ''));
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/bending-sim/');
  const links = d.querySelectorAll('a[href="/games/bending-sim/"]');
  const s = (here && d.body?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(s[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'coop', 'valleys', 'sandbox', 'help', 'settings', 'mute', 'selectBack', 'next', 'again', 'home', 'resume', 'restart', 'pauseHelp', 'pauseSettings', 'quit',
    'bZoomIn', 'bZoomOut', 'bFast', 'bPing', 'bCodex', 'bMute', 'bPause', 'bAscend', 'guideSkip', 'o-hints', 'o-captions']) clicks[id] = click(el(id));
  const all = (q: string) => (here ? [...d.querySelectorAll(q)] : []);
  const dialogs = all('dialog[open]');
  const top = dialogs.find(x => x.id !== 'pauseMenu') ?? dialogs[0];
  const canvas = el('view') as HTMLCanvasElement | null;
  const visible = all('.menu button, #tools button, .tech, #bAscend, #sandboxBar button, dialog [data-close], .tabs button, #guideSkip').map(b => b.getBoundingClientRect()).filter(r => r.width > 0);
  const hudBoxes = all('#tools button, .tech, #bAscend, #sandboxBar button').map(b => b.getBoundingClientRect()).filter(r => r.width > 0);
  const pressed = all('.tech[aria-pressed=true]');
  const words = here ? ['hud', 'title', 'select', 'result'].filter(shown).map(text).join(' ') : '';
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Fourfold'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: s.screen ?? '',
    ready: here && !!s.screen && s.screen !== 'unsupported',
    panels: ['title', 'select', 'result'].filter(id => here && shown(id)),
    hud: here && shown('hud'),
    dialog: top?.id ?? '',
    paused: !!(el('pauseMenu') as HTMLDialogElement | null)?.open,
    close: click(top?.querySelector('[data-close], #labs-close')),
    tabs: all('#helpMenu[open] [data-tab]').map(click).filter(Boolean),
    entries: all('#helpMenu[open] .entry').length,
    clicks,
    techs: all('.tech').map(click).filter(Boolean),
    techCount: all('.tech').length,
    chosen: pressed.map(b => b.id.slice(5)),
    levels: all('.level').length,
    openLevels: all('.level:not(:disabled)').length,
    level: click(here ? d.querySelector('.level:not(:disabled)') : null),
    sand: all('#sandboxBar button').map(click).filter(Boolean),
    sandShown: here && shown('sandboxBar'),
    small: visible.filter(r => r.height < 43.5 || r.width < 43.5).length,
    outside: hudBoxes.filter(r => r.left < -1 || r.top < -1 || r.right > w.innerWidth + 1 || r.bottom > w.innerHeight + 1).length,
    garbage: /undefined|NaN|\[object/.test(words),
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    vw: w.innerWidth, vh: w.innerHeight,
    mode: s.mode ?? '',
    stars: n('stars'), codex: n('codex'), runs: n('runs'), wins: n('wins'),
    hp: n('hp'), maxhp: n('maxhp'), chi: n('chi'), score: n('score'), units: n('units'), wave: n('wave'),
    forges: n('forges'), lvl: n('level'), tech: s.tech ?? '', kills: n('kills'), seen: n('seen'),
    over: s.over ?? '', net: s.net ?? '', peers: n('peers'), strokes: n('strokes'), auto: s.auto === '1', live: s.live === '1',
    pips: el('forgePips')?.children.length ?? 0,
    rows: el('allies')?.children.length ?? 0,
    netShown: here && shown('net'),
    fastShown: here && shown('bFast'),
    chiText: text('chiText'),
    shownScore: num(text('scoreText')),
    guide: here && shown('guide'),
    resTitle: text('resTitle'),
    lost: !!el('result')?.classList.contains('lost'),
    final: Number(el('resScore')?.querySelector('b')?.dataset.v ?? -1),
    stats: el('resStats')?.children.length ?? 0,
    resStars: all('#resStars svg:not(.off)').length,
    resAllies: el('resAllies')?.children.length ?? 0,
    canNext: shown('next'), canAgain: shown('again'),
  };
});
