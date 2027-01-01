import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const ds = d.body?.dataset ?? {};
  const n = (k: string) => Number(ds[k] || 0);
  const shown = (e: Element | null) => !!e && e.getClientRects().length > 0;
  const click = (node: Element | null | undefined) => {
    if (!node || !shown(node)) return undefined;
    const r = node.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return node.contains(d.elementFromPoint(x, y)) ? { Click: { point: { x, y }, fingerprint: getFingerprint(node) } } : undefined;
  };
  const q = (s: string) => { for (const e of d.querySelectorAll(s)) { const c = click(e); if (c) return c; } return undefined; };
  const all = (s: string) => [...d.querySelectorAll(s)].map(click).filter(Boolean).slice(0, 12);
  const links = d.querySelectorAll('a[href="/games/music-tycoon/"]');
  const view = el('view') as HTMLCanvasElement | null;
  const app = (w as any).__ct, g = ds.screen === 'play' ? app?.game : null, s = g?.s;
  const small = [...d.querySelectorAll<HTMLElement>('#dock button, .speed button, .sys button, #title .btn, #card .cf .btn, #tabs button')]
    .filter(b => shown(b) && (b.offsetHeight < 44 || b.offsetWidth < 44)).map(b => b.id || b.className);
  const card = el('card'), cr = card && shown(card) ? card.getBoundingClientRect() : null;
  const on = ':not([aria-disabled="true"])';
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Chart Toppers'),
    hasLink: links.length > 0,
    entry: click(links[0]),
    ready: ds.ready === '1', screen: ds.screen ?? '', modal: ds.modal ?? '', job: ds.job ?? '', stage: ds.stage ?? '',
    live: ds.live === 'true', cash: n('cash'), fans: n('fans'), muse: n('muse'), tick: n('tick'), tier: n('tier'), crew: n('crew'),
    releases: n('releases'), lab: n('lab'), tech: n('tech'), peers: n('peers'), over: n('over'), runs: n('runs'), speed: n('speed'),
    gigs: s?.stats.gigs ?? 0, hypes: s?.stats.hypes ?? 0, sideOpen: !!d.body?.classList.contains('sideOpen'),
    sane: !s || ([s.cash, s.fans, s.muse, s.hype].every(Number.isFinite) && s.hype >= 0 && s.hype <= 100 && s.crew.length <= [1, 2, 4, 6][s.tier] &&
      s.crew.every((m: any) => m.en >= 0 && m.en <= 100 && m.st.every((v: number) => v >= 0 && v <= 250)) && s.songs.every((x: any) => x.score >= 10 && x.score <= 100 && x.sold >= 0 && x.left >= -1)),
    jobSane: !s?.job || (g.progress >= 0 && g.progress <= 1.001 && (s.job.kind !== 'rec' || (s.job.flub >= 0 && s.job.soul >= 0 && s.job.sl.every((v: number) => v >= 0 && v <= 10)))),
    locked: !!view && view.width > 0 && w.getComputedStyle(view).touchAction === 'none',
    small, hud: shown(el('hud')), title: shown(el('title')), card: shown(el('modal')),
    cardFits: !cr || (cr.left >= -1 && cr.top >= -1 && cr.right <= w.innerWidth + 1 && cr.bottom <= w.innerHeight + 1),
    overflow: d.documentElement.scrollWidth > w.innerWidth + 1,
    reviews: d.querySelectorAll('.rev').length,
    text: /NaN|undefined|\[object/.test((el('hud')?.innerText ?? '') + (card?.innerText ?? '')),
    c: {
      start: click(el('b-new')), cont: click(el('b-continue')), begin: click(el('b-begin')), look: click(el('b-look')),
      compose: click(el('d-compose')), research: click(el('d-research')), work: click(el('d-work')), band: click(el('d-band')),
      studio: click(el('d-studio')), records: click(el('d-records')), side: click(el('d-side')), sideClose: click(el('b-sideClose')),
      record: click(el('b-record')), go: click(el('b-go')), done: click(el('b-done')), ok: click(el('b-ok')), again: click(el('b-again')),
      opt: q('.opt' + on), learn: q('#r-tech-0' + on) || q('[data-act="research"]' + on), gig: click(el('gig-0')), move: click(el('b-move')),
      search: click(el('search-0')), hire: click(el('hire-0')), hype: q('.hypeB[data-act]' + on), close: q('#card [data-act="close"]'),
      resume: click(el('b-resume')), rescue: click(el('b-rescue')), menu: click(el('b-menu')), yes: click(el('b-yes')), flow: click(el('b-flow')),
      genre: click(el('g-1')), theme: click(el('t-4')),
    },
    picks: all('#card .pick' + on), buttons: all('#card .cb .btn' + on + ', #card .filters button, #card .rec'),
  };
});
