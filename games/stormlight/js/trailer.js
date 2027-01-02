// Deterministic capture: open ?trailer=1 and drive window.__TRAILER__.
import { Mission } from '../core/mission.js';
import { Arena } from '../core/arena.js';
import { botInput, botUi, fightInput } from '../core/bot.js';
import { noInput } from '../core/sim.js';
import { makeLayout } from '../core/layout.js';
import { settle } from '../core/site.js';
import { newSave } from '../core/rpg.js';
import { rng } from '../core/util.js';
import { cueFor, renderOffline } from './audio.js';
import { Body } from './view.js';
import { preloadCreatures } from './creatures.js';
import { preloadHeroes } from './chars.js';
import { lookFor, foeLook, lookCtx } from '../core/looks.js';
import { url } from './assets.js';
import { decodeClip } from './voice.js';
import { lineKey, parseVoices } from '../core/script.js';
import { envelope, ENV_RATE } from '../core/mood.js';
import { perform } from '../core/visemes.js';

await Promise.all([preloadCreatures(), preloadHeroes()]);

export function install(app) {
  const v = app.view, g = app.gfx; let clock = 0, log = [], script = [], camFn = null, drive = null, hud = false, auto = true, extras = [], hold = false, said = null;
  const advance = (dt, rate = 1, draw = true) => {
    while (script.length && script[0].t <= clock + 1e-6) script.shift().fn(api);
    if (said) {
      const i = Math.floor((clock - said.t) * ENV_RATE), E = said.env, on = i >= 0 && i < E.lv.length;
      if (i >= 0) Object.assign(v, { voiceWho: said.who, mood: said.mood, line: said.text || '', voiceDone: !on, miming: false, lips: on ? [E.lv[i], E.tn[i]] : [0, 0.5], voiceLevel: on ? E.lv[i] : 0, speech: on && said.track ? { who: said.who, text: said.text, t: clock - said.t, track: said.track } : null });
    }
    const m = app.m, sdt = dt * rate;
    if (m) {
      const n = Math.max(1, Math.round(sdt * 60));
      for (let i = 0; i < n && sdt > 0; i++) {
        if (m.ui && !hold) botUi(m);
        const inp = drive ? drive(api, noInput()) : !auto ? noInput() : m.isArena ? fightInput(m.w, noInput(), (m.mem ||= {})) : botInput(m);
        m.step(sdt / n, inp);
        for (const e of m.events) { v.event(e); if (hud) app.hud.event(e); const c = cueFor(e, m.w.p); log.push({ t: clock, type: e.type, s: c?.[0], g: c?.[1], p: c?.[2] || 1 }); }
        m.events.length = 0;
      }
    }
    for (const b of extras) { b.tick?.(sdt, clock); b.update(sdt, g.cam); b.cr?.update(sdt, b.speed || 0, b.windup || 0, false); }
    if (camFn) { const r = camFn(clock, api); g.cam.position.set(...r.pos); g.cam.lookAt(...r.look); if (r.roll) g.cam.rotateZ(r.roll); if (g.cam.fov !== (r.fov || 50)) { g.cam.fov = r.fov || 50; g.cam.updateProjectionMatrix(); } if (!m) v.cam.focus.set(...r.look); }
    v.frame(sdt, draw);
    if (hud && m) { const keep = said && { voiceWho: v.voiceWho, mood: v.mood, voiceDone: v.voiceDone, miming: v.miming, lips: v.lips, voiceLevel: v.voiceLevel, speech: v.speech }; app.hud.update(dt); if (keep) Object.assign(v, keep); for (const a of document.getAnimations()) { if (a.__t === undefined) { a.__t = 0; a.pause(); } else a.__t += dt * 1000; a.currentTime = a.__t; } }
    clock += dt;
  };
  const reset = (seed = 1) => { said = null; clock = 0; log = []; script = []; camFn = null; drive = null; auto = true; hold = false; v.fixedCam = null; v.time = 10; Math.random = rng(seed); extras.forEach(b => b.dispose()); extras = []; app.hud.unmount(); hud = false; app.m = v.m = null; v.clearActors(); v.cam.trauma = 0; v.cam.orbit = 0; v.cam.idle = 9; v.hurt = v.flashV = v.boltV = 0; g.grade.desat = g.grade.glow = 0; };
  const api = {
    app, view: v, gfx: g,
    get m() { return app.m; }, get p() { return app.m.w.p; },
    /** Stage a beat of a chapter. `edit` may adjust a copy of the chapter first, and `layout` the ground it stands on. */
    async chapter(id, beat = 0, o = {}) {
      reset(o.seed); const ch = structuredClone(await app.chapter(app.C.at[id])); o.edit?.(ch);
      const m = app.m = new Mission(ch, app.C, newSave(), { arc: 'all', from: beat }); m.w.god = o.god ?? true; hold = !!o.hold; auto = o.auto ?? true;
      o.layout?.(m.w.L); v.attach(m); v.fighting = undefined; v.compName = null; await v.load(m.w.L, o.mood || m.mood); if (o.mood) m.mood = o.mood;
      m.events = []; if (o.hud) { hud = true; app.prefs.textSpeed = 3; app.prefs.hints = false; app.hud.mount(m); }
      advance(1 / 60, 1, false); return api.state();
    },
    async arena(hero = 'kaladin', o = {}) { reset(o.seed); const m = app.m = new Arena(app.C, newSave(), hero); m.w.god = true; v.attach(m); await v.load(m.w.L, o.mood || m.mood); m.events = []; if (o.hud) { hud = true; app.prefs.hints = false; app.hud.mount(m); } return api.state(); },
    async scene(env, mood = 'day', seed = 0, site = {}, layout) { reset(seed + 1); const L = settle(makeLayout(env, seed), site); layout?.(L); await v.load(L, mood); },
    extra(name, x, z, { yaw = 0, anim = 'idle', foe, at = 300, ideal = 2, fight = false, look, y = 0, low = false, weapon } = {}) {
      const ctx = lookCtx(app.C, at, { ideal, fight }), b = new Body(foe ? foeLook(foe, name, ctx) : lookFor(name, look, '', ctx), { env: v.W.L.env, low, weapon });
      b.root.position.set(x, y + b.hover, z); b.root.rotation.y = yaw; b.fig?.play(anim, 0); v.layer.add(b.root); extras.push(b); return b;
    },
    state() { const m = app.m; if (!m) return { t: clock }; const p = m.w.p; return { t: clock, phase: m.phase, beat: m.i, type: m.beat?.type, ui: m.ui?.kind, env: m.env, mood: m.mood, p: [p.x, p.y, p.z], yaw: p.yaw, foes: m.w.foes.map(f => [f.x, f.y, f.z, f.kind]) }; },
    camera(fn) { camFn = fn; v.fixedCam = fn ? t => fn(clock, api) : null; },
    drive(fn) { drive = fn; }, hold(on) { hold = on; }, auto(on) { auto = on; },
    at(t, fn) { script.push({ t, fn }); script.sort((a, b) => a.t - b.t); },
    skip(sec, dt = 1 / 30) { for (let t = 0; t < sec - 1e-6; t += dt) advance(dt, 1, false); log = []; return api.state(); },
    until(fn, max = 60, dt = 1 / 30) { for (let t = 0; t < max; t += dt) { if (fn(api)) { log = []; return true; } advance(dt, 1, false); } log = []; return false; },
    step(dt = 1 / 60, rate = 1, draw = true) { advance(dt, rate, draw); return clock; },
    zero() { clock = 0; },
    /** Fetches a recorded line. Returns { dur, mood, env }. */
    async voice(id, who, text) {
      const P = parseVoices(await (await fetch(url(`voice/${id}.slv`))).arrayBuffer()), c = P.clips.get(lineKey(who, text)); if (!c) throw new Error(`No recording of "${text}"`);
      const b = await decodeClip(new OfflineAudioContext(1, 24000, 24000), c, P); return { key: c.key, who, dur: b.duration, mood: c.mood, env: envelope(b.getChannelData(0), b.sampleRate), text, track: perform(text, b.getChannelData(0), b.sampleRate) };
    },
    /** Lets a character's face follow a recorded line from time `t`. */
    say(line, t = clock) { said = { ...line, t }; },
    events() { const l = log; log = []; return l; },
    audio: (cues, dur) => renderOffline(cues, dur),
  };
  window.__TRAILER__ = api;
}
