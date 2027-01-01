import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const click = (n: Element | null) => {
    if (!n || !n.getClientRects().length) return null;
    const r = n.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return n.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { fingerprint: getFingerprint(n), point } } : null;
  };
  const ds = d.body?.dataset ?? {};
  const num = (k: string) => Number(ds[k] ?? 0);
  const links = d.querySelectorAll('a[href="/games/violin-hero/"]');
  const game = w.location.pathname === '/games/violin-hero/';
  const ids = ['play', 'live', 'learn', 'roster', 'settings', 'setBack', 'go', 'again', 'nextSong', 'toSet', 'pause', 'resume', 'restart', 'swapStyle', 'quit', 'mute', 'startLesson', 'skipLesson', 'pauseSettings'];
  const open = Array.from(d.querySelectorAll('dialog[open]')).pop() ?? null;
  const bar = Array.from(d.querySelectorAll<HTMLElement>('#bar button')).filter(b => b.getClientRects().length);
  const stage = el('game');
  const B = (w as any).bow, run = B?.run;
  const all = (s: string) => Array.from(d.querySelectorAll(s)).map(click).filter(Boolean);
  const count = (s: string) => d.querySelectorAll(s).length;
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.readyState !== 'complete' ||
      (links.length === 1 && links[0].textContent === 'Bowstorm'),
    entry: click(links[0] ?? null), hasLink: links.length > 0,
    ready: game && !!ds.screen,
    screen: ds.screen ?? '', mode: ds.mode ?? '', net: ds.net ?? '', song: ds.song ?? '', level: ds.level ?? '',
    style: ds.style ?? '', bowing: ds.bowing ?? '', step: ds.step ?? '', loading: ds.loading === '1',
    score: num('score'), combo: num('combo'), hits: num('hits'), miss: num('miss'), judged: num('judged'), total: num('total'),
    crowd: num('crowd'), charge: num('charge'), mult: Number(ds.mult ?? 1), t: num('t'), cresc: ds.cresc === '1', held: num('held'),
    stars: num('stars'), plays: num('plays'), peers: num('peers'), mates: num('mates'), harmony: num('harmony'), round: num('round'),
    panels: ['title', 'setlist', 'loading', 'results'].filter(shown).join(','),
    modal: open?.id ?? '',
    final: Number(el('resScore')?.dataset.v ?? -1),
    finalStars: Number(el('resStars')?.dataset.n ?? -1),
    heading: el('resTitle')?.textContent ?? '',
    stats: count('#resStats div'),
    rows: shown('standings') ? count('#standings li') : 0,
    picked: count('#songs [aria-current="true"]') * 10 + count('#levels [aria-pressed="true"]'),
    roster: count('#rosterList [aria-pressed="true"]'),
    liveSet: el('go')?.textContent === 'Join the quartet',
    locked: !!stage && w.getComputedStyle(stage).touchAction === 'none' && w.getComputedStyle(stage).userSelect === 'none',
    targets: bar.length >= 1 && bar.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44),
    pauseShown: shown('pause'),
    width: w.innerWidth,
    piloted: !!run?.piloted, flag: run?.flag ?? 0, left: run ? run.sc.length - run.t : 0, first: B?.ens?.first ?? 0,
    c: Object.fromEntries(ids.map(id => [id, click(el(id))])),
    songs: all('#songs button'), levels: all('#levels button'), styles: all('#styles button'), looks: all('#rosterList button'),
    hard: click(d.querySelector('#levels [data-level="hard"]')),
    done: click(open?.querySelector('[data-close], #labs-close') ?? null),
    online: !!el('labs-open'),
  };
});
