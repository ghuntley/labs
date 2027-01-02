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
  const here = w.location.pathname.startsWith('/games/shrek/'), links = d.querySelectorAll('a[href="/games/shrek/"]');
  const b = ((here && d.body?.dataset) || {}) as DOMStringMap, dialog = here ? d.querySelector('dialog[open]') : null;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'online', 'pausebtn', 'resume', 'restart', 'skipscene', 'restartch', 'quit', 'rnext', 'ralt', 'rquit', 'o-muted', 'o-assist']) clicks[id] = click(el(id));
    for (const id of ['book', 'modes', 'opts', 'help']) clicks[id] = click([...d.querySelectorAll(`[data-open=${id}]`)].find(n => n.getClientRects().length));
    clicks.chapter = click(d.querySelector('[data-ch=mob]')); clicks.scenes = click(d.querySelector('.cell .more')); clicks.scene = click(d.querySelector('.scenes button'));
    clicks.arena = click(d.querySelector('[data-who=donkey]')); clicks.choice = click(d.querySelector('#choice button'));
  }
  const canvas = el('scene') as HTMLCanvasElement | null, val = (id: string) => (el(id) as HTMLInputElement | null)?.value ?? null;
  let saved: any = null; try { saved = JSON.parse(w.localStorage.getItem('labs.shrek.auto-v1') || 'null')?.data ?? null; } catch {}
  return {
    here, listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Shrek'), hasLink: links.length === 1, entry: click(links[0]),
    screen: b.screen ?? '', ready: here && !!b.screen && !['boot', 'loading', 'error'].includes(b.screen), loading: shown('loading'),
    panels: ['menu', 'paused', 'result'].filter(shown), hud: shown('hud'), dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')), clicks,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0, locked: !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    small: here ? [...d.querySelectorAll<HTMLElement>('.screen button, #tr button, #choice button, dialog[id^=d-] button')].filter(n => { const r = n.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43); }).length : 0,
    chapters: d.querySelectorAll('#book .chap').length, scenes: d.querySelectorAll('#book .scenes button').length, heroes: d.querySelectorAll('#modes [data-who]').length,
    state: b.state ?? '', ch: b.ch ?? '', scene: Number(b.scene ?? 0), runs: Number(b.runs ?? 0), net: b.net ?? '',
    score: Number(text('score') || 0), hp: parseFloat(el('hp')?.style.width || '0'), vitals: shown('vitals'),
    sub: shown('sub'), line: el('sub')?.lastElementChild?.textContent ?? '', choices: d.querySelectorAll('#choice button').length, choosing: shown('choice'),
    centred: here ? [...d.querySelectorAll<HTMLElement>('#tl > *, #tc > *, #tr > *, #bc > :not(#choice)')].filter(e => {
      if (!e.getClientRects().length || !e.textContent) return false;
      const r = e.getBoundingClientRect(), x = (r.left + r.width / 2) / w.innerWidth, y = (r.top + r.height / 2) / w.innerHeight;
      return r.height > 0 && x > 0.35 && x < 0.65 && y > 0.38 && y < 0.62;
    }).length : 0,
    kind: el('result')?.dataset.kind ?? '', kicker: text('rk'), stars: text('rstars'), stats: el('rstats')?.children.length ?? 0,
    label: text('playl'), voice: val('o-voice'), shake: val('o-shake'), tier: val('o-tier'), online: el('online')?.getAttribute('aria-pressed') ?? '',
    saving: !/[?&](quick|auto)/.test(w.location.search), saved: saved ? { ch: saved.ch, sc: saved.sc, any: saved.ch > 0 || saved.sc > 0 || /[1-3]/.test(saved.stars) } : null,
  };
});
