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
  const all = (sel: string) => [...d.querySelectorAll(sel)].map(click).filter(Boolean);
  const here = w.location.pathname.startsWith('/games/foundation/');
  const links = d.querySelectorAll('a[href="/games/foundation/"]');
  const body = d.body?.dataset ?? {};
  const ds = (id: string) => ((here && el(id)?.dataset) || {}) as DOMStringMap;
  const h = ds('hud'), s = ds('story'), r = ds('rad');
  const clicks: Record<string, any> = {};
  if (here) for (const id of ['chronicle', 'live', 'solo', 'parts', 'codex', 'settings', 'help', 'menu', 'smenu', 'resume', 'quit', 'restart', 'pparts', 'pagain', 'partgo', 'partnew', 'v-map', 'v-rad', 'find', 'home', 'zin', 'zout', 'sclose', 'visit', 'leaveorbit', 'land', 'lzin', 'lzout', 'whatif', 'undo', 'crhide', 'crshow', 'crfore', 'enext', 'eon', 'equit', 'next', 'taskgo', 'taskdo', 'tbegin', 'tmain', 'ttoggle', 'taid', 'thold', 'taskhint', 'taskskip', 'taskback', 'guessgo', 'smap', 'srad', 'dnext', 'dgal', 'dagain', 'dquit', 'enact', 'reproject', 'fold', 'vmute', 'vreplay', 'vauto', 'o-auto', 'holdmap', 'o-muted']) clicks[id] = click(el(id));
  const dialog = d.querySelector('dialog[open]');
  const canvas = el('scene') as HTMLCanvasElement | null;
  const small = here ? [...d.querySelectorAll<HTMLElement>('.menu button, #top button, #stop button, #tools button, #orbitbar button, #acts button, #choices button, #next, #vctl button, #task button, #crisis button, .close')].filter(b => {
    const q = b.getBoundingClientRect(); return q.width > 0 && (q.height < 43 || q.width < 43);
  }).map(b => b.id || b.textContent || '?') : [];
  // Panels and captions intruding on the middle of the screen.
  const W = w.innerWidth, H = w.innerHeight;
  const middle = here ? ['realm', 'seats', 'feed', 'crisis', 'ending', 'cardin', 'page', 'task', 'done', 'modes', 'camctl', 'sector', 'orbitbar', 'series', 'readout', 'radpanel', 'banner', 'toast', 'hint', 'subs', 'undo', 'crshow'].filter(id => {
    const e = el(id); if (!e || e.classList.contains('wait')) return false;
    const q = e.getBoundingClientRect();
    return q.width > 0 && q.height > 0 && q.left < W * 0.53 && q.right > W * 0.47 && q.top < H * 0.53 && q.bottom > H * 0.47;
  }) : [];
  const stage = here ? (w as any).FND?.stage : null, goal = stage?.site?.goal;
  const k = ds('task'), trial = here ? (w as any).FND?.story?.trial : null, t = trial?.t;
  const spot = (x: number, y: number) => ({ Click: { point: { x, y }, fingerprint: getFingerprint(el('field')!) } });
  // The next good move of a set piece, as a player would make it.
  let move: any;
  if (t && !t.won && !trial.loading) {
    const F = trial.F, K = trial.V.track(F);
    if (trial.id === 'logic') move = click(d.querySelector(`.clause[data-i="${[0, 2, 3, 5, 7].find(i => !t.cut[i])}"]`));
    else if (trial.id === 'balance') move = t.best() >= 0 ? click(d.querySelector(`.realm[data-i="${t.best()}"]`)) : undefined;
    else if (trial.id === 'record') move = !t.phase ? (Math.abs(t.pos - 0.68) < 0.02 ? click(el('tmain')) : spot(K.x + K.w * 0.68, K.y)) : t.near()?.id === 'hand' ? click(el('tmain')) : spot(F.x + t.clues[0].x * F.w, F.y + t.clues[0].y * F.h);
    else if (trial.id === 'gold') move = t.on ? undefined : click(el('ttoggle'));
    else move = click(el('tbegin'));
  }
  return {
    here, middle, move,
    piece: body.piece ?? '', field: shown('field'), controls: shown('trial'), prog: Number(k.prog ?? 0), phase: k.phase ?? '', pieceLive: k.live === '1',
    pieceDue: here ? (w as any).FND?.chron?.task?.piece ?? '' : '', moves: all('#trial button'),
    fieldLocked: !here || !el('field') || w.getComputedStyle(el('field')!).touchAction === 'none',
    ground: body.ground ?? '', landLabel: text('land'), landCam: shown('landcam'), orbitbar: shown('orbitbar'), backdrop: body.stage ?? '',
    stage: stage?.view ?? '', siteCam: goal ? [goal.yaw, goal.pitch, goal.dist] : [0, 0, 30], siteOf: stage?.site?.cur?.P.d.seed ?? 0, loading: stage?.loading ?? 0,
    listed: !['/', '/games/'].includes(w.location.pathname) || (links.length === 1 && links[0].textContent === 'Foundation'),
    hasLink: links.length === 1, entry: click(links[0]),
    screen: here ? body.screen ?? '' : '', view: body.view ?? '', paused: body.paused === '1',
    ready: here && !!body.screen && body.screen !== 'loading' && body.screen !== 'error',
    title: shown('title'), hud: shown('hud'), story: shown('story'), menu: shown('pausemenu'),
    dialog: dialog?.id ?? '', close: click(dialog?.querySelector('[data-close], #labs-close')),
    clicks, small,
    drawn: !!canvas && canvas.width > 0 && canvas.height > 0,
    locked: !here || !canvas || w.getComputedStyle(canvas).touchAction === 'none',
    voice: body.voice ?? '', subs: shown('subs'), subText: text('subt'), lit: d.querySelectorAll('#pagebody .seg.on').length,
    runs: Number(body.runs ?? 0), net: text('net'),
    year: Number(h.year ?? 0), shownYear: parseInt(text('year'), 10) || 0, ins: Number(h.ins ?? 0), shownIns: Number(text('insv')), found: Number(h.found ?? 0),
    seats: Number(h.seats ?? 0), rows: el('seatlist')?.children.length ?? 0, humans: Number(h.humans ?? 0), crisis: Number(h.crisis ?? -1), speed: Number(h.speed ?? 0),
    over: h.over === '1', doc: Number(h.doc ?? 0), score: Number(h.score ?? 0), sel: Number(h.sel ?? -1), live: h.live === '1',
    sector: shown('sector'), sname: text('sname'), crisisBox: shown('crisis'), crisisBtn: shown('crshow'), ending: shown('ending'), final: Number(el('ending')?.dataset.score ?? 0),
    rad: shown('rad'), tools: shown('tools'), projRuns: Number(r.runs ?? 0), projFinal: r.final === '1', alt: r.alt === '1', median: text('median'),
    ch: Number(s.ch ?? 0), beat: Number(s.beat ?? 0), page: Number(s.page ?? 0), canGo: s.ready === '1', task: s.task ?? '', chOver: s.over === '1', pts: Number(s.pts ?? 0),
    meters: (s.m ?? '0').split(',').map(Number), next: shown('next'), done: shown('done'), taskBox: shown('task'), taskState: el('task')?.dataset.state ?? '', lines: el('lines')?.children.length ?? 0,
    choices: all('#choices button[data-i]'), details: all('#details button'), acts: all('#acts button[aria-disabled="false"]'), want: click(d.querySelector('#acts button.want')),
    votes: all('#cropts button'), speeds: all('#speeds button'), modes: all('#modes button'), docs: all('#doctrines button'), series: all('#series button'), whatifs: all('#whatifs button'),
    forecasts: all('#forecasts button'), gates: all('.clist button:not(.past)'), tabs: all('#parttabs button'), chaps: all('.chap'),
    sig: s.sig ?? '', left: here ? w.sessionStorage.getItem('fnd-left') ?? '' : '', laps: here ? Number(w.sessionStorage.getItem('fnd-laps') ?? 0) : 0,
    saved: here && !(w as any).FND?.quick && (w as any).FND?.saved ? (w as any).FND.saved().j.join('|') : '', label: text('chlabel'), solo: text('sololabel'), card: shown('card') && !el('card')!.classList.contains('out'), seen: d.querySelectorAll('#details .seen').length,
  };
});
