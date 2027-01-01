import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const num = (id: string) => Number(text(id).replace(/[,%]/g, ''));
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (node.contains(d.elementFromPoint(point.x, point.y))) return { Click: { point, fingerprint: getFingerprint(node) } };
    return undefined;
  };
  const here = w.location.pathname.startsWith('/games/earth/');
  const links = d.querySelectorAll('a[href="/games/earth/"]');
  const ds = d.body?.dataset ?? {};
  const ids = ['play', 'explore', 'title-atlas', 'act-main', 'act-alt', 'crew-btn', 'atlas-btn', 'atlas-close', 'sun-btn', 'sound', 'pause', 'resume', 'abandon', 'quit', 'again', 'stay', 'ping-btn', 'wave-btn', 'compass'];
  const clicks: Record<string, any> = {};
  if (here) for (const id of ids) clicks[id] = click(el(id));
  const items = here ? [...d.querySelectorAll('#atlas-list button')] : [];
  const fresh = items.find((b) => (b.querySelector('.mark') as HTMLElement | null)?.dataset.m === '0' && click(b));
  const small = here ? [...d.querySelectorAll<HTMLElement>('#game button')].filter((b) => {
    if (b.id === 'attrib' || b.classList.contains('labs-open')) return false;
    const r = b.getBoundingClientRect();
    return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  const canvas = el('stage') as HTMLCanvasElement | null;
  const pips = here ? [...(el('pips')?.children ?? [])] : [];
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Down to Earth'),
    hasLink: links.length === 1,
    entry: click(links[0]),
    screen: ds.screen ?? '',
    ready: here && ['title', 'play', 'paused'].includes(ds.screen ?? ''),
    mode: ds.mode ?? '',
    title: shown('title'), hud: shown('hud'), menu: shown('menu'), atlas: shown('atlas'), result: shown('result'),
    run: shown('m-run'), actions: shown('actions'),
    pops: ['crew', 'sun'].filter(shown).length,
    dialog: !!d.querySelector('dialog[open]'),
    close: click(el('labs-close')),
    clicks, small,
    fresh: click(fresh), items: items.length,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    live: ds.live === 'on',
    liveText: text('live'),
    alt: Number(ds.alt ?? 0),
    altText: text('alt'),
    score: here ? num('score') : 0,
    chain: here ? num('chain') : 0,
    gates: Number(ds.gates ?? 0),
    pips: pips.length,
    hit: pips.filter((p) => p.className === 'hit' || p.className === 'perfect').length,
    survey: here ? num('survey-pct') : 0,
    final: Number(el('result')?.dataset.score ?? 0),
    charted: Number(ds.charted ?? 0),
    runs: Number(ds.runs ?? 0),
    count: text('atlas-count'),
    primary: text('act-label'),
    uncharted: ds.uncharted === '1',
    width: w.innerWidth, height: w.innerHeight,
  };
});
