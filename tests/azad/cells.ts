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
  const here = w.location.pathname.startsWith('/games/azad/');
  const links = d.querySelectorAll('a[href="/games/azad/"]');
  const body = d.body?.dataset ?? ({} as DOMStringMap);
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const l = ((here && el('lesser')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['m-continue', 'm-story', 'm-free', 'm-live', 'm-puzzles', 'm-lesser', 'm-learn', 'm-codex', 'm-settings', 'back', 'f-go', 'go', 'brief-menu', 'brief-rules',
      'r-next', 'r-again', 'r-menu', 'r-setup', 'p-resume', 'p-restart', 'p-skip', 'p-concede', 'p-quit', 'p-codex', 'p-settings',
      'b-menu', 'b-view', 'b-next', 'b-undo', 'b-hint', 'b-threat', 'b-pact', 'b-end', 'b-fast', 'p-strike', 'p-spare', 'p-play', 'p-close',
      't-next', 't-skip', 't-auto', 't-menu', 't-ask', 'l-begin', 'l-done', 'l-skip', 'l-menu', 'l-again', 'l-help', 'lv-host', 'lb-leave']) clicks[id] = click(el(id));
    clicks.ch0 = click(d.querySelector('[data-ch="ten"]'));
    clicks.ch2 = click(d.querySelector('[data-ch="services"]'));
    clicks.pz = click(d.querySelector('[data-pz="p2"]'));
    clicks.lg = click(d.querySelector('[data-lg="dice"]'));
    clicks.move = click(d.querySelector('#l-body button:not(:disabled), #l-body .hx.can'));
    clicks.card = click(d.querySelector('#hand button'));
    clicks.tab = click(d.querySelector('[data-tab="pieces"]'));
    clicks.opt = click(d.querySelector('#s-subs [data-v="false"], #f-n [data-v="3"]'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #tools button, #acts button, #talkbar button, .sheet .btns button, .row')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  // Text whose box reaches into the middle of the gameplay screen (see layout.mjs).
  const stray: string[] = [];
  if (here && (body.screen === 'play' || body.screen === 'scene')) {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['head', 'goal', 'scores', 'net', 'banner', 'feed', 'offer', 'bark', 'tip', 'hand', 'panel', 'orders', 'sub', 'caption']) {
      const e = el(id); if (!e || !e.getClientRects().length || !e.textContent?.trim()) continue;
      const r = e.getBoundingClientRect();
      if (r.width && r.height && r.left < W * 0.7 && r.right > W * 0.3 && r.top < H * 0.6 && r.bottom > H * 0.4) stray.push(id);
    }
  }
  const res = el('result')?.dataset;
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Azad'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    busy: body.busy === '1',
    sheet: el('screen')?.firstElementChild?.id ?? '',
    hud: here && shown('hud'), talk: here && shown('talk'), lesser: here && shown('lesser'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('#labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    rows: d.querySelectorAll('#screen .list .row').length,
    live: h.state !== undefined, mode: h.mode ?? '', state: h.state ?? '', turn: h.turn ?? '', view: h.view ?? '',
    round: n('round'), rounds: n('rounds'), ord: n('ord'), cur: n('cur'), me: n('me'), score: n('score'), sel: n('sel'), aim: n('aim'), pieces: n('pieces'), hand: n('hand'),
    wrecks: Number(canvas?.dataset.wrecks ?? 0), fallen: Number(canvas?.dataset.fallen ?? 0),
    lesson: h.lesson === undefined ? -1 : n('lesson'),
    cards: d.querySelectorAll('#hand .card').length, pips: d.querySelectorAll('#pips i.on').length,
    panel: shown('panel') ? el('panel')!.dataset.kind ?? '' : '',
    goal: text('goal'), line: text('line'), asking: !!el('t-ask'),
    game: l.game ?? '', lstate: l.state ?? '', lturn: l.turn ?? '', lres: Number(l.res ?? 0),
    won: res?.won ?? '', final: Number(res?.score ?? 0), results: Number(body.results ?? 0), last: body.last ?? '', seen: (body.seen ?? '').split(' '), step: body.step ?? '',
    voiceVol: el('s-voice') ? Number((el('s-voice') as HTMLInputElement).value) : -1,
    run: (() => { try { const s = JSON.parse(w.localStorage.getItem('azad.run-v1') || 'null'); return s ? { kind: s.kind, ch: s.ch ?? 0, step: s.step ?? 0, round: s.s?.round ?? 0 } : null; } catch { return { kind: 'bad', ch: -1, step: -1, round: -1 }; } })(),
  };
});
