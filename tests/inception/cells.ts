import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/inception/');
  const links = d.querySelectorAll('a[href="/games/inception/"]');
  const body = d.body?.dataset ?? {};
  const h = (here && el('hud')?.dataset) || ({} as DOMStringMap);
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'solo', 'settings', 'help', 'totempick', 'pause', 'resume', 'restart', 'help2', 'settings2', 'quit', 'again', 'next', 'home', 'o-hints', 'prompt']) clicks[id] = click(el(id));
    d.querySelectorAll('#roles .pick').forEach((b, i) => { clicks['role' + i] = click(b); });
    d.querySelectorAll('#contracts .pick').forEach((b, i) => { clicks['job' + i] = click(b); });
  }
  const checked = (id: string) => [...(el(id)?.children ?? [])].map((b, i) => (b.getAttribute('aria-checked') === 'true' ? i : -1)).filter(i => i >= 0);
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .dlg .icon, .pick, .chip, #prompt')].filter(b => {
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const rows = [...(el('stack')?.children ?? [])];
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Three Levels Down'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.score !== undefined,
    panels: ['title', 'pausemenu', 'results'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '',
    close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks,
    small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: body.quality ?? '',
    scene: h.scene === undefined ? -1 : n('scene'),
    loading: shown('loading'),
    tiers: el('o-quality')?.children.length ?? 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    roles: checked('roles'), jobs: checked('contracts'),
    lockedJobs: el('contracts')?.querySelectorAll('[aria-disabled=true]').length ?? 0,
    jobLocked: !!el('contracts')?.querySelector('[aria-checked=true][aria-disabled=true]'),
    score: n('score'),
    shownScore: Number(text('score').replaceAll(',', '')),
    hp: n('hp'), maxhp: n('maxhp'), hpText: text('hptext'),
    lvl: n('lvl'), front: n('front'), phase: n('phase'), dil: n('dil'),
    whispers: n('whispers'), sed: n('sed'), sus: n('sus'), g: n('g'), rolled: n('rolled'),
    state: h.state ?? '', goal: h.goal ?? '',
    x: n('x'), y: n('y'), role: n('role'), roleName: text('rolename'),
    crew: n('crew'), shared: h.shared === '1', kills: n('kills'), boss: n('boss'), kick: n('kick'),
    rows: rows.length,
    open: rows.filter(r => !r.classList.contains('locked')).length,
    at: rows.findIndex(r => r.classList.contains('here')),
    marks: el('stack')?.querySelectorAll('.crew i').length ?? 0,
    bossBar: shown('boss'), kickUi: shown('kickui'),
    online: h.online === '1',
    net: text('net'),
    final: Number(el('results')?.dataset.score ?? 0),
    won: el('results')?.dataset.won === '1',
    stats: el('rstats')?.children.length ?? 0,
    rank: text('rrank'),
    runs: Number(body.runs ?? 0),
  };
});
