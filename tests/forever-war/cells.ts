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
  const here = w.location.pathname.startsWith('/games/forever-war/');
  const links = d.querySelectorAll('a[href="/games/forever-war/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'journal', 'settings', 'help', 'selback', 'pause', 'journalbtn', 'resume', 'restart', 'skipobj', 'quit', 'settings2', 'retry', 'deadskip', 'deadquit',
      'dgo', 'dquit', 'djournal', 'next', 'skiptalk', 'knext', 'replay', 'autotalk', 'tact', 'cmdfire', 'cmdint', 'cmdshield', 'o-muted', 'o-autoTalk', 'online']) clicks[id] = click(el(id));
    clicks.choice = click(d.querySelector('#choices button'));
    clicks.taskkey = click(d.querySelector('#tbody button:not(:disabled)'));
    clicks.chapter = click(d.querySelector('#chlist [data-ch="contact"]'));
    clicks.first = click(d.querySelector('#chlist button'));
    clicks.listen = click(d.querySelector('#jbody .listen'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #hud button, #talk button, #card button, #task button, #cmd button, .close, #debrief button, #chlist button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // text of the HUD and dialogue that strays into the middle of the picture
  let stray = '';
  if (here && body.screen === 'play' && shown('hud')) {
    const W = w.innerWidth, H = w.innerHeight;
    for (const id of ['banner', 'tl', 'transit', 'clocks', 'boss', 'warn', 'tr', 'feed', 'bl', 'br', 'prompt', 'radio', 'hint', 'talk']) {
      const e = el(id); if (!e || e.hidden || !e.getClientRects().length) continue;
      const r = e.getBoundingClientRect();
      if (id === 'talk') { if (H - r.bottom > 60) stray = id; continue; }
      if (r.width && r.left < W * 0.68 && r.right > W * 0.32 && r.top < H * 0.64 && r.bottom > H * 0.36) stray = id;
    }
  }
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Forever War'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '', state: here ? body.state ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'select', 'pausemenu', 'dead', 'debrief'].filter(shown),
    layers: ['talk', 'card', 'task', 'cmd'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chlist button').length, current: d.querySelectorAll('#chlist .cur').length,
    ci: n('ci'), beat: n('beat'), year: n('year'), shownYear: Number(text('c-year')), age: Number(text('c-age')), done: n('done'),
    chname: text('chname'), objective: text('objective'),
    hasHp: h.hp !== undefined, hp: n('hp'), shownHp: Number(text('hpv')),
    net: text('net'), peers: Number(el('net')?.dataset.peers ?? 0), rows: el('roster')?.children.length ?? 0,
    line: text('line'), choices: el('choices')?.children.length ?? 0, talkrow: shown('talkrow'),
    voiced: el('talk')?.dataset.voiced === '1', replay: shown('replay'), auto: shown('autotalk'),
    autoOk: text('autotalk') === (el('autotalk')?.getAttribute('aria-pressed') === 'true' ? 'Auto on' : 'Auto off'),
    card: text('ktitle'), task: text('ttitle'), taskBody: el('tbody')?.children.length ?? 0,
    transit: shown('transit'), radio: el('radio')?.children.length ?? 0, feed: el('feed')?.children.length ?? 0,
    final: Number(el('debrief')?.dataset.score ?? 0), finalCi: Number(el('debrief')?.dataset.ci ?? -1),
    shownFinal: Number(text('dscore').replaceAll(',', '')), stats: el('dstats')?.children.length ?? 0,
    runs: Number(body.runs ?? 0),
  };
});
