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
  const here = w.location.pathname.startsWith('/games/hammers-slammers/');
  const links = d.querySelectorAll('a[href="/games/hammers-slammers/"]');
  const body = ((here && d.body?.dataset) || {}) as DOMStringMap;
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'contracts', 'coop', 'codex', 'settings', 'pausebtn', 'storypause', 'autob', 'skipb', 'nextb', 'resume', 'restart', 'skipf', 'codex2', 'settings2', 'quit', 'resgo', 'resalt', 'resq', 'congo', 'o-subtitles', 'o-hints']) clicks[id] = click(el(id));
    clicks.option = click(d.querySelector('#opts button'));
    clicks.option2 = click(d.querySelector('#opts button:nth-child(2)'));
    clicks.offer = click(d.querySelector('.offers button'));
    clicks.tab = click(d.querySelector('#tabs button:nth-child(3)'));
    clicks.ch0 = click(d.querySelector('#chlist [data-ch="0"]'));
    clicks.ch30 = click(d.querySelector('#chlist [data-ch="30"]'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pausebtn, .icon, #result button, #chlist button, #opts button, #conbody button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 42 || r.width < 42);
  }).length : 0;
  // Text whose box reaches into the middle of the gameplay screen (see layout.mjs).
  const stray: string[] = [];
  if (here && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight, range = d.createRange();
    for (const root of [el('hud'), el('story')]) {
      if (!root || root.hidden) continue;
      const walk = d.createTreeWalker(root, 4);
      for (let n = walk.nextNode(); n; n = walk.nextNode()) {
        const e = n.parentElement; if (!n.textContent?.trim() || !e || !e.getClientRects().length) continue;
        range.selectNodeContents(n); const r = range.getBoundingClientRect();
        if (!(r.width && r.height && r.left < W * 0.7 && r.right > W * 0.3 && r.top < H * 0.6 && r.bottom > H * 0.4)) continue;
        let vis = true;
        for (let a: HTMLElement | null = e; a && a !== root; a = a.parentElement) { const s = w.getComputedStyle(a); if (s.visibility === 'hidden' || +s.opacity < 0.05) { vis = false; break; } }
        if (vis) stray.push(e.closest('[id]')?.id || '');
      }
    }
  }
  let save: any = null;
  try { save = JSON.parse(w.localStorage.getItem('labs.hammers-slammers.auto-v1') || 'null')?.data ?? null; } catch { /* none */ }
  return {
    here, stray,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === "Hammer's Slammers"),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: body.screen ?? '',
    ready: !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu', 'result'].filter(shown),
    hud: shown('hud'), story: shown('story'), touch: shown('touch'),
    overlays: ['talk', 'choice'].filter(shown),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chlist button').length,
    offers: d.querySelectorAll('.offers button').length, sides: d.querySelectorAll('#conbody .side').length,
    mode: body.mode ?? '', ch: Number(body.ch ?? -1), step: Number(body.step ?? 0), runs: Number(body.runs ?? 0),
    score: Number(h.score ?? 0), hp: Number(h.hp ?? 100), goalKind: h.goal ?? '',
    shownScore: Number(text('score').replaceAll(',', '')), shownHp: parseInt(text('hullv'), 10),
    goal: text('goal'), chap: text('chap'), line: text('line'), who: text('who'), ask: text('ask'),
    options: d.querySelectorAll('#opts button').length, feed: el('feed')?.children.length ?? 0,
    voice: body.voice ?? 'idle', voiced: Number(body.voiced ?? 0), vpack: body.vpack ?? 'none',
    voiceVol: el('o-voice') ? Number((el('o-voice') as HTMLInputElement).value) : -1,
    resk: text('resk'), rest: text('rest'), resgo: text('resgo'), stats: el('ress')?.children.length ?? 0,
    lost: !!el('result')?.classList.contains('lost'),
    playLabel: text('playt'), skipShown: shown('skipf'),
    save: save ? { ch: save.ch, step: save.step, line: save.line, pts: save.pts } : null,
  };
});
