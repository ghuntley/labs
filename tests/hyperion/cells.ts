import { extract } from '@antithesishq/bombadil';
import { getFingerprint } from '@antithesishq/bombadil/browser';

export const ui = extract(({ document: d, window: w }) => {
  const el = (id: string) => d.getElementById(id);
  const shown = (id: string) => !!el(id) && !el(id)!.hidden;
  const text = (id: string) => el(id)?.textContent ?? '';
  const click = (node?: Element | null) => {
    if (!node || !node.getClientRects().length || (node as HTMLButtonElement).disabled) return undefined;
    const r = node.getBoundingClientRect(), point = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    return node.contains(d.elementFromPoint(point.x, point.y)) ? { Click: { point, fingerprint: getFingerprint(node) } } : undefined;
  };
  const here = w.location.pathname.startsWith('/games/hyperion/');
  const links = d.querySelectorAll('a[href="/games/hyperion/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const n = (k: string) => Number(h[k] ?? 0);
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'm-live', 'm-solo', 'journal', 'settings', 'help', 'back', 'pause', 'resume', 'restart', 'skipscene', 'quit', 'tochapters', 'journal2', 'rgo', 'ralt', 'rquit', 'next', 'skiptalk', 'more', 'autotalk', 'o-subs', 'o-auto', 'prompt', 'o-muted', 'ehome']) clicks[id] = click(el(id));
    clicks.chapter = click(d.querySelector('[data-ch="keats"]'));
    clicks.scene = click(d.querySelector('#scenelist button'));
    clicks.priest = click(d.querySelector('[data-ch="priest"]'));
    clicks.oleg = click(d.querySelector('[data-scene="oleg"]'));
    clicks.fight = click(d.querySelector('[data-scene="ciceros"]'));
    clicks.choice = click(d.querySelector('#choices button:not(:disabled)'));
    clicks.hear = click(d.querySelector('.hear'));
  }
  const dialog = d.querySelector('dialog[open]'), canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, #journalbtn, .close, #result button, #talkbar button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // words drawn over the middle of the view while playing
  let middle = 0;
  if (here && shown('hud') && !shown('result')) {
    const W = w.innerWidth, H = w.innerHeight, clip = el('talkbody')?.getBoundingClientRect();
    for (const id of ['tl', 'vitals', 'boss', 'warn', 'banner', 'judge', 'tr', 'bark', 'hint', 'prompt', 'talkline', 'choices', 'talkdetail', 'talkbar']) {
      const node = el(id); if (!node || !node.textContent?.trim() || !node.getClientRects().length) continue;
      const r = node.getBoundingClientRect(), cut = clip && node.parentElement?.id === 'talkbody';
      const top = cut ? Math.max(r.top, clip!.top) : r.top, bottom = cut ? Math.min(r.bottom, clip!.bottom) : r.bottom;
      if (bottom > top && bottom > H * 0.42 && top < H * 0.58 && r.right > W * 0.3 && r.left < W * 0.7) middle++;
    }
  }
  return {
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Hyperion'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    playing: h.state !== undefined,
    panels: ['title', 'select', 'pausemenu', 'ending'].filter(shown),
    hud: shown('hud'), result: shown('result'), talk: shown('talk'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small, middle,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    quality: canvas?.dataset.quality ?? '', fx: (canvas?.dataset.fx ?? '').split(' ').filter(Boolean),
    mood: canvas?.dataset.mood ?? '', face: canvas?.dataset.face ? Number(canvas.dataset.face) : -1,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: el('chaplist')?.children.length ?? 0, picked: d.querySelectorAll('#chaplist [aria-current="true"]').length, scenes: el('scenelist')?.children.length ?? 0,
    company: d.querySelectorAll('.seg [aria-checked="true"]').length,
    score: n('score'), shownScore: Number(text('score').replaceAll(',', '')), hp: n('hp'), shownHp: Number(text('hpv')),
    scene: n('scene'), mode: h.mode ?? '', state: h.state ?? '', progress: n('progress'), peers: n('peers'),
    name: text('scenename'), goal: text('goal'), net: text('net'), line: text('talktext'), choices: el('choices')?.children.length ?? 0,
    final: Number(el('result')?.dataset.score ?? 0), won: el('result')?.dataset.won === '1',
    voice: h.voice ?? 'off', clip: h.clip ?? '', subs: h.subs ?? '1', who: text('talkwho'), asking: h.asking === '1',
    hushed: !!el('talk')?.classList.contains('hush'), volume: Number((el('o-voice') as HTMLInputElement | null)?.value ?? 1),
    runs: Number(body.runs ?? 0), cleared: Number(body.cleared ?? 0),
  };
});
