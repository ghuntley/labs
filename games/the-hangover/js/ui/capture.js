// Deterministic capture for ?trailer=1 and the screenshot tools. No audio, storage or network.
import { createView } from './view.js';
import { openSession, present } from './session.js';
import { tick } from '../core/game.js';
import { PLACES, loadChapter } from '../core/registry.js';
import { Hud } from './hud.js';
import { Controls } from './controls.js';
import { sample } from '../play/samples.js';
import { createSound } from '../sound/index.js';

// A throwaway chapter for looking at a place, a cast or a set piece.
export function sandbox(q) {
  const place = q.get('place') || 'yard', cast = (q.get('cast') || 'phil,stu,alan').split(',').filter(Boolean), props = (q.get('props') || '').split(',').filter(Boolean);
  const game = q.get('game'), spec = q.get('spec') ? JSON.parse(q.get('spec')) : {};
  return {
    id: 'sandbox', test: true, lines: {}, places: [place], cast, props,
    scenes: [{ id: 'look', title: place, place, with: { variant: q.get('variant') || '', look: q.get('look') || undefined }, async run(g) {
      const def = g.placeDef, at = g.where(q.get('at') || (def.marks?.start ? 'start' : Object.keys(def.marks || { x: 1 })[0]));
      const me = cast.length ? g.lead(cast[0], [...at.pos, at.heading || 0]) : null;
      cast.slice(1).forEach((c, i) => { const a = g.add(c.split(':')[0] + (cast.indexOf(c) < i || c.split(':')[0] === me.id ? i : ''), c, [...g.world.free(me.at((i % 2 ? -1 : 1) * (1.1 + (i >> 1)), 0, 1.5 + (i >> 1)))]); a.turn(me, true); });
      props.forEach((p, i) => { const o = g.where(def.marks?.car && !i ? 'car' : me ? me.at(3 + i * 3, 0, 5) : [i * 3, 0, 0]); if (['tiger', 'chicken', 'baby'].includes(p)) g.add(p, p, me ? me.at(-1.5 - i, 0, 3) : [0, 0, 0]); else g.thing(i ? p : 'car', { model: p, at: [...o.pos, o.heading ?? 0] }); });
      if (q.get('pose')) for (const a of g.actors.values()) a.setPose(q.get('pose'));
      if (game) { if (game === 'drive' || game === 'ride' || game === 'push') { const car = g.things.get('car') || g.car('car', 'classic', 'start'); if (me && game !== 'push') car.seat(me, 0); spec.car = 'car'; } for (;;) await g.play(game, { ...(me ? sample(g, game) : {}), ...spec }); }
      await g.until(() => false);
    } }],
  };
}

export async function bootCapture(q) {
  const canvas = document.getElementById('game');
  const view = await createView(canvas, { tier: q.get('q') || 'high', capture: true, pixelRatio: devicePixelRatio, settings: { shake: 1, flash: 1, motion: 1, dof: 1 } });
  view.R.resize(innerWidth, innerHeight);
  const controls = new Controls(document.getElementById('surface'), document.getElementById('pad'));
  const hud = new Hud(controls); hud.artUrl = view.assets.url;
  let g = null, camLock = null, log = [];
  const lips = createSound({ assets: view.assets }); // timing and mouth shapes only
  const api = {
    view, sound: lips, get g() { return g; }, PLACES, loadChapter,
    async open(id, o = {}) {
      g?.stop(); hud.reset();
      if (o.hud !== undefined) api.hud(o.hud);
      const ev = e => { if (/line|sound|music|ambience|effect|scene|shake|loop|energy|cut|game|piece|feat|clue/.test(e.type)) log.push({ type: e.type, t: g.clock, name: e.name || e.id || e.line?.id || e.kind, on: e.on, chapter: e.chapter, text: e.line?.text, who: e.line?.who, sec: e.line?.sec, phone: e.line?.phone, radio: e.line?.radio, v: e.v, energy: e.energy, o: e.o && { vol: e.o.vol, rate: e.o.rate, audio: e.o.audio, id: e.id } }); };
      g = await openSession(view, null, id, { auto: true, lips, ...o, onEvent: ev });
      g.artUrl = view.assets.url; controls.attach(g); if (o.touch) { controls.device = g.input.device = 'touch'; }
      await api.settle(); return api.state();
    },
    sandbox: (params, o) => api.open(sandbox(new URLSearchParams(params)), o),
    hud(on) { hud.show(on); document.getElementById('bars').style.display = on ? '' : 'none'; api.showHud = on; },
    async settle() { for (let i = 0; i < 4; i++) { if (g.loading) await g.loading; await tick(); } await view.people.ready?.(); await view.R.ready?.(); },
    // Advance without drawing.
    async skipTo(sec, until) { const end = g.clock + sec; while (g.clock < end && g.state === 'play') { if (g.loading) await api.settle(); g.step(1 / 30); await tick(); for (const e of g.drain()) if (/^(clear|look|loop|loopSet|loopStop|cue|view)$/.test(e.type)) (g.pendingView ||= []).push(e); if (until?.(g)) break; } return api.state(); },
    // Let animation catch up after a skip, without drawing.
    async warm(sec = 0.6) { view.skipDraw = 'all'; try { for (let i = 0; i < Math.ceil(sec * 30); i++) await api.step(1 / 30); } finally { view.skipDraw = false; } return api.state(); },
    async step(dt = 1 / 60, n = 1) {
      for (let i = 0; i < n; i++) {
        if (g.loading) await api.settle();
        api.direct?.(g, dt);
        if (!api.frozen) { g.step(dt); await tick(); }
        if (g.loading) await api.settle();
        if (camLock) { Object.assign(g.cam, typeof camLock === 'function' ? camLock(g) : camLock); g.cam.roam = false; }
        present(view, null, g, dt);
      }
      if (api.showHud) hud.update(g, view);
      return api.state();
    },
    // Draw the held moment until temporal effects have settled.
    async still(n = 4) {
      const was = api.frozen, R = view.R; api.frozen = true; view.still = true;
      try {
        if (R.grab) { await api.step(1 / 30); await R.grab(); }
        else await api.step(1 / 30, Math.max(n, R.settleFrames || 0));
      } finally { api.frozen = was; view.still = false; }
      return api.state();
    },
    // camera([x,y,z], [x,y,z], fov) holds a fixed view; camera(fn) or camera(null).
    camera(pos, look, fov = 45, blur = 0) { camLock = !pos ? null : typeof pos === 'function' ? pos : { pos, look, fov, roll: 0, blur, focus: Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]), jolt: [0, 0, 0] }; if (g) g.cam.cuts++; },
    events() { const l = log; log = []; return l; },
    state: () => g && ({ chapter: g.chapter.id, scene: g.scene?.id, index: g.index, state: g.state, t: +g.clock.toFixed(2), place: g.placeId, goal: g.ui.goal, game: g.ui.game?.kind || null, line: g.line?.id || null, cine: g.cine, warnings: g.warnings, faults: view.faults, error: g.error ? String(g.error.stack || g.error) : g.why || null, stats: view.R.stats() }),
  };
  api.hud(q.has('hud'));
  window.__capture = api;
  if (q.get('ch')) await api.open(q.get('ch'), { scene: +(q.get('scene') || 0) });
  else if (q.get('place') || q.get('game')) await api.open(sandbox(q));
  api.ready = true;
}
