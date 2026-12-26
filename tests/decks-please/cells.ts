import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const here = w.location.pathname.startsWith('/games/decks-please/');
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id)?.getClientRects().length;
  const text = (selector: string) => d.querySelector(selector)?.textContent?.trim() ?? '';
  const state = el('game')?.dataset;
  const controls = Array.from(d.querySelectorAll<HTMLButtonElement>('#game button:enabled')).filter(b => b.getClientRects().length);
  const clicks = Object.fromEntries(controls.flatMap(b => {
    const r = b.getBoundingClientRect();
    const point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    if (!b.contains(d.elementFromPoint(point.x, point.y))) return [];
    const key = b.id || b.dataset.field || (b.dataset.doc ? `doc${b.dataset.doc}` : `${b.closest('article')?.id}${b.dataset.page}`);
    return [[key, { Click: { fingerprint: getFingerprint(b), point } }]];
  }));
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || d.querySelectorAll('a[href="/games/decks-please/"]').length === 1,
    screen: here && state?.screen, views: ['title', 'desk', 'ledger'].filter(shown).join(','),
    dialog: !!d.querySelector('dialog[open]'),
    reduced: !!el('game')?.classList.contains('still'),
    motionPressed: el('motion')?.getAttribute('aria-pressed') === 'true',
    animating: Array.from(d.querySelectorAll('#game .leaf, .impression, .ink, .slip, .sheet'))
      .some(node => w.getComputedStyle(node).animationName !== 'none'),
    locked: d.querySelector('meta[name=viewport]')?.getAttribute('content') ===
      'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover' &&
      Array.from(d.querySelectorAll('canvas')).every(c => w.getComputedStyle(c).touchAction === 'none'),
    targets: controls.every(b => {
      const r = b.getBoundingClientRect();
      return r.width >= 44 && r.height >= 44 && w.getComputedStyle(b).touchAction === 'manipulation';
    }),
    clicks, week: Number(state?.week), endless: state?.endless === 'true', count: Number(state?.count),
    reviewed: Number(state?.reviewed), correct: Number(state?.correct), wired: Number(state?.wired),
    citations: Number(state?.citations), net: Number(state?.net), streak: Number(state?.streak),
    inspecting: state?.inspect, picked: Number(state?.picked), interrogated: Number(state?.interrogated),
    deck: text('#deck h2'), pitch: text('#pitch'), reply: text('#response'), tip: text('#status'),
    docs: ['deck', 'dossier', 'memo'].filter(shown),
    selected: d.querySelectorAll('#documents [aria-pressed=true]').length,
    pages: d.querySelectorAll('#papers .tabs [aria-pressed=true]').length,
    deckPage: text('#deck [data-page][aria-pressed=true]'),
    pinnedOverview: !!d.querySelector('#deck [data-page="0"][data-pinned]'),
    pinnedDocs: d.querySelectorAll('#documents [data-pinned]').length,
    pinnedPages: d.querySelectorAll('#papers [data-pinned]').length,
    memoRules: d.querySelectorAll('#memo .clause').length,
    hasChecks: !!d.querySelector('[data-field=diligence]'),
    mark: text('#decision .ink'), slip: text('#decision .slip'), citation: !!d.querySelector('#decision .citation'),
    payout: text('#decision .slip strong'), stamped: shown('decision'), tools: shown('tools'), next: shown('next'),
    statement: text('#statement'), total: text('#statement .net strong'), advance: text('#advance'),
    categories: Array.from(d.querySelectorAll<HTMLOptionElement>('#labs-category option'), o => o.value),
  };
});
