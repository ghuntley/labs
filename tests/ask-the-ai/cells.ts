import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const at = (n: Element, x: number, y: number) => ({ Click: { fingerprint: getFingerprint(n), point: { x, y } } });
  const click = (n: Element | null | undefined) => {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return n.contains(d.elementFromPoint(x, y)) ? at(n, x, y) : null;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/ask-the-ai/"]');
  const ids = ['play', 'live', 'episodes', 'files', 'next', 'home', 'pause', 'resume', 'restart', 'quit', 'settings', 'help', 'mute', 'skip', 'leave', 'pauseSettings', 'pauseHelp', 'endNext'];
  const open = d.querySelector('dialog[open]');
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button')).filter(b => b.getClientRects().length);
  const stage = el('game'), cv = el('view');
  const g = (w as any).gq;
  const pads = (g?.view.buttons ?? []).filter((b: any) => !b.back);
  const inside = pads.every((b: any) => b.x + b.w / 2 > 0 && b.x + b.w / 2 < w.innerWidth && b.y + b.h / 2 > 0 && b.y + b.h / 2 < w.innerHeight);
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Great Question!'),
    entry: click(links[0]), hasLink: links.length > 0,
    ready: w.location.pathname === '/games/ask-the-ai/' && !!ds.screen,
    screen: ds.screen ?? '', mode: ds.mode ?? '', net: ds.net ?? '', phase: ds.phase ?? '', ex: ds.ex ?? '',
    hp: num('hp'), air: num('air'), score: num('score'), streak: num('streak'), hits: num('hits'), misses: num('misses'), heat: num('heat'),
    round: num('round'), perks: num('perks'), total: num('total'), crew: num('crew'), peers: num('peers'),
    cleared: num('cleared'), rounds: num('rounds'), shows: num('shows'), endings: num('endings'), clips: num('clips'),
    t: g?.d ? g.d.t : 0, hosted: !!g?.press?.hosted,
    panels: ['title', 'result', 'perks', 'finale', 'ending', 'podium'].filter(shown).join(','),
    modal: open?.id ?? '',
    won: !el('result')?.classList.contains('lost'),
    shownTotal: Number(el('resTotal')?.dataset.v ?? -1),
    why: (el('resWhy')?.textContent ?? '').length,
    offers: d.querySelectorAll('#perkList .perk').length,
    asks: d.querySelectorAll('#askList button').length,
    rows: d.querySelectorAll('#standings li').length,
    picked: d.querySelectorAll('#fileBody .grid [aria-pressed="true"]').length,
    grid: !!d.querySelector('#fileBody .grid'),
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    inside, pauseShown: shown('pause'), online: !!el('labs-open'),
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    pad: cv && pads.length ? pads.map((b: any) => at(cv, b.x + b.w / 2, b.y + b.h / 2)) : [],
    perk: click(d.querySelector('#perkList .perk')),
    ask: click(d.querySelector('#askList button')),
    done: click(open?.querySelector('[data-close], #labs-close')),
  };
});
