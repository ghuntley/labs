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
  const here = w.location.pathname.startsWith('/games/electric-sheep/');
  const links = d.querySelectorAll('a[href="/games/electric-sheep/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['play', 'chapters', 'wedge', 'settings', 'help', 'pause', 'resume', 'restart', 'quit', 'file', 'file2', 'settings2', 'o-muted', 'o-auto', 'auto', 'skip', 'backlog', 'line', 'docok', 'leave', 'trial-skip', 'v-human', 'v-android', 'vk-hurry']) clicks[id] = click(el(id));
  const some = (sel: string, max = 4) => (here ? [...d.querySelectorAll(sel)].map(click).filter(Boolean).slice(0, max) : []);
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #file, .close, #vk-verdict button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  const vk = el('vk')?.dataset ?? {};
  // Text of the HUD, prompts and subtitles whose middle falls in the middle of the screen.
  const W = w.innerWidth, H = w.innerHeight;
  const centred = here && body.screen === 'play' ? [...d.querySelectorAll<HTMLElement>('#chap, #goal, #purse, #peers li, #hint, .toast, #caption, #speaker, #text, #prompt, #opts button, #spotlist button, #vk-q, #vk-a, #vk-tell, #vk-name, #trial-title, #trial-info, #trial-call, #trial-allies, #callname, #tc-title, #tc-sub')].filter(e => {
    if (!e.textContent?.trim() || !e.getClientRects().length || w.getComputedStyle(e).visibility === 'hidden') return false;
    const g = d.createRange(); g.selectNodeContents(e); const r = g.getBoundingClientRect();
    const clip = e.closest('.scroll')?.getBoundingClientRect();
    if (!r.width || clip && (r.top > clip.bottom || r.bottom < clip.top)) return false;
    const x = (r.left + r.width / 2) / W, y = (r.top + r.height / 2) / H;
    return x > 0.4 && x < 0.6 && y > 0.4 && y < 0.6;
  }).map(e => e.id || e.className) : [];
  return {
    here,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Electric Sheep'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '', mode: here ? body.mode ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    panels: ['title', 'pausemenu'].filter(shown),
    hud: shown('hud'),
    open: ['talk', 'choices', 'explore', 'vk', 'trial', 'sheetcard', 'titlecard'].filter(shown),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, centred, layout: body.layout ?? '',
    opts: some('#opts button:not(:disabled)'), spots: some('#spotlist button'), qs: some('#vk-qs button:not(:disabled)'), marks: some('#vk-marks button:not(:disabled)'),
    dodges: some('#vk-dodge button:not(:disabled)'), panel: some('#trial-panel button:not(:disabled)'), tabs: some('#tabs button', 5),
    ch3: here ? click(d.querySelector('#chlist [data-ch="3"]')) : undefined, chs: some('#chlist button', 6),
    chapters: el('chlist')?.children.length ?? 0,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    cash: n('cash'), xp: n('xp'), level: n('level'), emp: n('emp'), chapter: n('chapter'), pts: n('pts'),
    shownCash: text('cash'), chap: text('chap'), net: text('net'),
    line: el('text')?.getAttribute('aria-label') ?? '', speaker: text('speaker'),
    spoken: [el('text')?.getAttribute('aria-label'), text('vk-q'), text('vk-a'), text('caption'), text('trial-panel')].join(' '),
    nOpts: d.querySelectorAll('#opts button:not(:disabled)').length,
    phase: vk.phase ?? '', live: vk.live === '1', pat: Number(text('vk-pat') || 0), log: el('vk-log')?.children.length ?? 0,
    verdict: !!el('v-human') && !(el('v-human') as HTMLButtonElement).disabled, peers: el('vk-peers')?.children.length ?? 0,
    runs: Number(body.runs ?? 0), done: Number(body.done ?? 0), voiced: Number(body.voiced ?? 0),
  };
});
