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
  const here = w.location.pathname.startsWith('/games/the-matrix/');
  const links = d.querySelectorAll('a[href="/games/the-matrix/"]');
  const body = d.body?.dataset ?? {};
  const h = ((here && el('hud')?.dataset) || {}) as DOMStringMap;
  const clicks: Record<string, any> = {};
  if (here) {
    for (const id of ['play', 'chapters', 'programs', 'online', 'settings', 'help', 'pause', 'resume', 'restart', 'restartch', 'skipbeat', 'quit', 'rnext', 'ralt', 'rquit', 'settings2', 'o-muted', 'qte']) clicks[id] = click(el(id));
    clicks.ch2 = click(d.querySelector('#chlist [data-ch="rooftops"]')); clicks.ch3 = click(d.querySelector('#chlist [data-ch="white-rabbit"]'));
    clicks.scenes = click(d.querySelector('#chlist [data-scenes="rooftops"]')); clicks.scene = click(d.querySelector('#chlist [data-scene="1"]'));
    clicks.spar = click(d.querySelector('[data-mode="spar"]')); clicks.siege = click(d.querySelector('[data-mode="siege"]'));
    clicks.ladder = click(d.querySelector('[data-mode="ladder"]'));
    clicks.choice = click(d.querySelector('#choices button'));
  }
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #pause, .close, #chlist button, #choices button, #modes button')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && (r.height < 43 || r.width < 43);
  }).length : 0;
  // HUD text that strays into the middle of the screen.
  const stray: string[] = [];
  if (here && shown('hud') && body.screen === 'play') {
    const W = w.innerWidth, H = w.innerHeight, tall = H > W * 1.05, short = !tall && H < 500;
    // Mirrors EDGE in games/the-matrix/core/layout.js, with a little slack for crowded moments.
    const [top, bot, side] = tall ? [0.36, 0.36, 0.1] : short ? [0.36, 0.38, 0.26] : [0.32, 0.34, 0.24];
    for (const id of ['objective', 'markinfo', 'timer', 'boss', 'banner', 'toast', 'hint', 'qte', 'prompt', 'caption', 'sub', 'vitals', 'ammo', 'score']) {
      const e = el(id); if (!e || !e.getClientRects().length) continue;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (cx > W * side && cx < W * (1 - side) && cy > H * top && cy < H * (1 - bot)) stray.push(id);
    }
  }
  // HUD controls that still take clicks through the pause menu.
  const through = here && shown('pausemenu') ? [...d.querySelectorAll('#hud button, #choices')].filter(b => {
    const r = b.getBoundingClientRect(); return r.width > 0 && !!el('hud')?.contains(d.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }).length : 0;
  const app: any = (w as any).__MX__;
  return {
    here, stray, through,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'The Matrix'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    loading: body.loading === '1',
    panels: ['title', 'pausemenu', 'result'].filter(shown),
    hud: shown('hud'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    chapters: d.querySelectorAll('#chlist [data-ch]').length, scenes: d.querySelectorAll('#chlist [data-scene]').length,
    state: body.state ?? '', ch: body.ch ?? '', beat: Number(body.beat ?? 0), runs: Number(body.runs ?? 0),
    err: !!app?.err,
    revision: app?.V ? Number(app.V.THREE.REVISION) : 0,
    faults: app?.V?.faults?.length ?? 0,
    plugged: !app?.V || !!(app.V.crowds && app.V.machines && app.V.groom && app.V.R.bake),
    hints: !app?.g?.cam || app.g.cam.mode !== 'follow' || (!app.g.cam.light && !app.g.cam.subject),
    hp: h.hp === undefined || h.hp === '' ? null : Number(h.hp),
    score: Number(h.score ?? 0), shownScore: Number(text('score').replaceAll(',', '')),
    sub: shown('sub'), subText: el('sub')?.lastElementChild?.textContent ?? '',
    choices: shown('choices') ? d.querySelectorAll('#choices button').length : -1,
    net: text('net'), where: text('where'),
    kind: el('result')?.dataset.kind ?? '', final: Number(el('result')?.dataset.score ?? 0), kicker: text('rkicker'),
    saved: app?.run?.kind === 'story' && app.saves && app.data ? { ch: app.data.ch, b: app.data.b, i: app.run.i } : null,
    resumeLbl: text('playlbl'), resumeSub: text('playsub'), savedBeat: app?.data?.b ?? 0,
    finite: !app?.g?.player || app.g.player.pos.every((v: number) => Number.isFinite(v)),
  };
});
