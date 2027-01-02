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
  const some = (sel: string, n = 8) => (here ? [...d.querySelectorAll(sel)].map(click).filter(Boolean).slice(0, n) : []);
  const here = w.location.pathname.startsWith('/games/templeos/');
  const links = d.querySelectorAll('a[href="/games/templeos/"]');
  const body: DOMStringMap = (here && d.body?.dataset) || {};
  const h: DOMStringMap = (here && el('hud')?.dataset) || {};
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['continue', 'play', 'solo', 'browse', 'settings', 'help', 'b-net', 'b-classic', 'b-menu', 'b-pause', 'tour', 'prompt', 'app-menu', 'app-close', 'resume', 'restart', 'p-menu', 'leave', 'settings2', 'help2', 'quit',
      'r-next', 'r-again', 'r-assist', 'r-home', 'r-menu', 'l-close', 'm-close', 'offer', 'term-run', 'okay', 'next-doc', 'plain', 'listen', 'o-subs', 'next-demo', 'jb-play', 'jb-next', 'jb-sing', 'ps-play', 'ps-inspire', 'fopen', 'o-muted']) clicks[id] = click(el(id));
    clicks.lesson = click(d.querySelector('[data-lesson="0"]'));
    clicks.dir = click(d.querySelector('[data-dir]'));
    clicks.words = click(d.querySelector('[data-ask=words]'));
    clicks.praise = click(d.querySelector('[data-r="9"]'));
  }
  const canvas = here ? (el('scene') as HTMLCanvasElement | null) : null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #tools button, #app header button, #l-close, #simui button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const res = el('result')?.dataset ?? {};
  let stray = '';
  if (here && (body.screen === 'hub' || body.screen === 'play') && body.loading === '0') {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['banner', 'card', 'hint', 'prompt', 'subs', 'legend', 'tour']) {
      const e = el(id); if (!e || !e.getClientRects().length || (id === 'banner' && !e.classList.contains('on'))) continue;
      const r = e.getBoundingClientRect(); if (r.left < W * .58 && r.right > W * .42 && r.top < H * .58 && r.bottom > H * .42) stray = id;
    }
    for (const l of d.querySelectorAll('#labels .lb:not([hidden])')) if (/[A-Za-z0-9]/.test(l.textContent ?? '')) stray = 'label ' + l.textContent;
  }
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'TempleOS: The Third Temple'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: body.screen ?? '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu', 'result', 'app'].filter(shown),
    hud: shown('hud'), overlay: body.overlay ?? '', launcher: shown('launcher'), modal: shown('modal'),
    dialog: !!d.querySelector('dialog[open]'), close: click(el('labs-close')),
    clicks, small, stray,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    gfx: { tier: canvas?.dataset.tier ?? '', lit: canvas?.dataset.lit ?? '', relief: canvas?.dataset.relief ?? '', clutter: Number(canvas?.dataset.clutter ?? 0), decals: Number(canvas?.dataset.decals ?? 0), theme: canvas?.dataset.theme ?? '', fx: canvas?.dataset.fx ?? '', dof: Number(canvas?.dataset.dof ?? 1) },
    locked: !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    app: body.app ?? '', prog: body.prog ?? '', appTitle: text('app-title'), appKids: el('app-body')?.children.length ?? 0, title: text('title-now'),
    seals: Number(body.seals ?? 0), points: Number(body.points ?? 0), shownSeals: text('seals'), runs: Number(body.runs ?? 0), peers: Number(body.peers ?? 0),
    net: text('net'), tour: text('tour'), classic: !!d.body?.classList.contains('classic'),
    live: h.score !== undefined, score: Number(h.score ?? 0), state: h.state ?? '', progress: Number(h.progress ?? 0), hp: Number(h.hp ?? 0), maxhp: Number(h.maxhp ?? 0),
    garbage: here && /\bNaN\b|\bundefined\b|\[object/.test(['stats', 'where', 'simui', 'r-why', 'r-note', 'r-score', 'record', 'l-info', 'roster'].map(text).join(' ')),
    won: res.won === '1', final: Number(res.score ?? 0), stars: d.querySelectorAll('#r-stars i.on').length,
    tiles: d.querySelectorAll('#l-grid .tile').length, cats: d.querySelectorAll('#l-cats .on').length,
    filtered: !!(el('l-find') as HTMLInputElement | null)?.value || !d.querySelector('#l-cats [data-cat=all].on'),
    out: here ? text('term-out').slice(-400) : '', typed: (el('term-in') as HTMLInputElement | null)?.value ?? '',
    answer: el('answer')?.dataset.kind ?? '', doc: el('doc')?.dataset.doc ?? '', hymn: (d.querySelector('.roll') as HTMLElement | null)?.dataset.hymn ?? '',
    notes: text('ps-code'),
    sung: (d.querySelector('.roll') as HTMLElement | null)?.dataset.sung ?? '', singing: el('jb-sing')?.getAttribute('aria-pressed') ?? '',
    lit: here ? d.querySelectorAll('#answer .words span.now').length : 0, reward: here ? d.querySelector('.reward')?.textContent ?? '' : '',
    voice: body.voice ?? '', subs: shown('subs'), subText: text('subs'), listen: text('listen'), carry: shown('continue') ? text('continue') : '',
    tileClicks: some('#l-grid .tile'), catClicks: some('#l-cats button', 10), appClicks: some('#app-body button:not(.dd-link)', 24), simClicks: some('#simui button'), rosterClicks: some('#roster button'),
  };
});
