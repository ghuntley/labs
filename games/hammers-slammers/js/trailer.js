// Deterministic capture hook, loaded only with ?trailer=1. The caller advances every frame.
import * as THREE from './gfx/three.js';
import { G } from './gfx/shade.js';
import { CHAPTERS, BARKS } from '../core/story.js';
import { missionFor } from '../core/missions.js';
import { Sim } from '../core/sim.js';
import { Bot } from '../core/bot.js';
import { Operation, LocalHub } from '../core/op.js';
import { T } from '../core/tuning.js';
import { linesOf } from '../core/voicekey.js';
import { rng, clamp, damp, lerp, wrap, yawTo, fwdX, fwdZ } from '../core/util.js';
import * as synth from './synth.js';
import { cuesFor, spatialize } from './cues.js';
import { fetchPack, decode } from './voice.js';
import { PEER_COLORS } from './live.js';

const $ = id => document.getElementById(id);
const KEYS = { fire: 'LMB', alt: 'RMB', jink: 'Space', sweep: 'Q', arty: 'E' };

export async function installTrailer({ R, view, hud, prefs }) {
  await Promise.all(['40px Stencil', '500 20px Barlow', '700 20px Barlow'].map(f => document.fonts.load(f).catch(() => {})));
  R.fixed = 1; R.resize(innerWidth, innerHeight); hud.resize(innerWidth, innerHeight);
  document.head.append(Object.assign(document.createElement('style'), { textContent: '#hud,#hud *{transition:none!important;animation:none!important} #pausebtn,#netbox{display:none!important}' }));
  prefs.subtitles = true;
  let sim = null, bot = null, op = null, hub = null, log = [], clock = 0, acc = 0, showHud = false, quiet = false;
  const aim = { x: 0, y: 0, z: 0 }, draw = R.render.bind(R);
  const packs = new Map(), pack = id => { if (!packs.has(id)) packs.set(id, fetchPack(id)); return packs.get(id); };
  const find = (id, text) => { const L = id === 'barks' ? Object.values(BARKS).flat() : linesOf(CHAPTERS.find(c => c.id === id)); const l = L.find(q => q.x.includes(text)); if (!l) throw new Error(`no line "${text}" in ${id}`); return l; };

  const tick = (dt, fx = true) => {
    const out = [];
    if (api.drive !== false) bot.update(dt);
    api.script?.(sim.input, clock, api);
    if (op) { op.sync(hub.step(dt, op.report()), 1, hub.now); op.update(dt); op.events.length = 0; } else sim.update(dt);
    const I = sim.input, P = sim.player, C = view.cam;
    Object.assign(aim, I.aim, { target: I.target });
    C.yaw = wrap(C.yaw + wrap(yawTo(I.aim.x - P.x, I.aim.z - P.z) - C.yaw) * Math.min(1, dt * 4));
    C.pitch = damp(C.pitch, clamp(Math.atan2(I.aim.y - P.y - 8, Math.hypot(I.aim.x - P.x, I.aim.z - P.z) + 20) * 0.8 - 0.04, -0.3, 0.6), 3, dt);
    for (const e of sim.events) {
      out.push(e);
      if (fx || e.t === 'kill' || e.t === 'smash' || e.t === 'abandoned') view.event(e);
      if (quiet) continue;
      if (showHud) hud.event(e, sim);
      const c = R.cam.position, d = R.cam.getWorldDirection(new THREE.Vector3()), ear = { x: c.x, z: c.z, yaw: yawTo(d.x, d.z) };
      for (const [name, g, at, rate] of cuesFor(e, sim)) { const [k, pan] = spatialize(at || (e.u?.isPlayer || e.t === 'jink' ? P : null), ear); if (g * k > 0.03) log.push({ t: clock, name, g: g * Math.max(k, at ? 0 : 0.6), pan, rate }); }
    }
    sim.events.length = 0;
    api.each?.(api, dt, clock);
    return out;
  };
  const blind = fn => { R.render = (dt) => { G.uTime.value += dt; R.flashes = R.flashes.filter(f => (f.life -= dt) > 0); }; try { return fn(); } finally { R.render = draw; } };

  async function stage(o, make) {
    Math.random = rng(o.seed ?? 7); view.clear(); op = hub = null; log = []; clock = 0; acc = 0; G.uTime.value = 10;
    Object.assign(api, { script: null, each: null, drive: true });
    Object.assign(view, { time: 0, st: 0, glare: 0, hurt: 0 }); Object.assign(view.cam, { custom: null, mode: 'chase', zoom: 1, aimZoom: 0, kick: 0, fov: T.camFovDeg, back: undefined });
    showHud = !!o.hud; view.hideMarks = !showHud; $('hud').hidden = !showHud;
    const title = make(); bot = new Bot(sim, { seed: o.seed ?? 7, ...(o.bot || {}) });
    await view.load(sim); hud.setup(sim, KEYS, title);
    o.prep?.(api);
    quiet = true; for (let i = 0; i < Math.round((o.at || 0) * 60); i++) tick(T.stepSec, false);
    if (o.until) for (let i = 0, n = o.nth || 1; i < 60 * 90; i++) { if (tick(T.stepSec, false).some(e => o.until(e, sim)) && --n <= 0) break; }
    const P = sim.player; view.snap(); view.cam.yaw = yawTo(sim.input.aim.x - P.x, sim.input.aim.z - P.z);
    api.script = o.script || null; api.each = o.each || null; api.camera(o.cam || null);
    o.ready?.(api);
    const warm = o.warm ?? 1; clock = -warm; api.skip(warm); quiet = false; log = []; clock = 0; acc = 0;
    return api.state();
  }

  const api = {
    R, view, hud, THREE, T, CHAPTERS, BARKS, synth, Sim,
    get sim() { return sim; }, get bot() { return bot; }, get op() { return op; }, get clock() { return clock; },
    // A campaign battle: id of the chapter, phase index, seconds to run ahead.
    scene(o = {}) {
      return stage(o, () => {
        const i = Math.max(0, CHAPTERS.findIndex(c => c.id === (o.id || 'pohwiel'))), m = { ...missionFor(i), ...(o.mission || {}) };
        sim = new Sim(m, { phase: o.phase || 0, god: true, seed: o.seed ?? m.seed, artyReady: !!o.arty });
        if (!o.arty) sim.player.artyCd = 1e9;
        return `${i + 1}/33 · ${CHAPTERS[i].world}`;
      });
    },
    coop(o = {}) {
      return stage(o, () => {
        hub = new LocalHub(o.seed ?? 7); op = new Operation({ god: true, seed: o.seed ?? 7 }); sim = op.sim; op.setBots(2);
        ['#5ad1ff', '#ff8ad8', '#ffe066'].slice(0, o.crew ?? 3).forEach((c, i) => { const b = sim.spawn(i === 1 ? 'car' : 'tank', 0, op.c.x + 30 - i * 30, op.c.z + 45); b.ally = true; b.ai.mode = 'follow'; b.ai.slot = [(i - 1) * 26, -14 - i * 6]; b.color = c; b.hp = b.maxHp = 3000; op.bots.push(b); });
        op.bots.forEach((b, i) => { b.color ||= PEER_COLORS[i + 3]; });
        return 'Joint operation';
      });
    },
    // cam: fn(camera, clock, api), or { orbit: [a0, a1], dist: [d0, d1], h: [h0, h1], look, fov, sec, on }
    camera(c) {
      if (!c) { view.cam.custom = null; return; }
      if (typeof c === 'function') { view.cam.custom = cam => { c(cam, clock, api); cam.updateProjectionMatrix(); }; return; }
      let base = null, sm = null;
      view.cam.custom = (cam, dt) => {
        const u = (typeof c.on === 'function' ? c.on(api) : c.on) || sim.player;
        base ??= c.abs ?? u.yaw;
        const e = clamp(clock / (c.sec || 3), -0.5, 1.5), v = (q, d) => (q === undefined ? d : Array.isArray(q) ? lerp(q[0], q[1], e) : q);
        if (!sm) sm = { x: u.x, y: u.y, z: u.z }; const f = c.follow ?? 6; sm.x = damp(sm.x, u.x, f, dt); sm.y = damp(sm.y, u.y, f * 0.6, dt); sm.z = damp(sm.z, u.z, f, dt);
        const a = base + v(c.orbit, 0.5), d = v(c.dist, 20), x = sm.x + fwdX(a) * d, z = sm.z + fwdZ(a) * d;
        cam.position.set(x, Math.max(sm.y + v(c.h, 4), sim.world.surf(x, z) + 1.2), z);
        const L = c.look || [0, 3, 0], ahead = v(c.ahead, 0);
        cam.lookAt(sm.x + L[0] + fwdX(base) * ahead, sm.y + L[1], sm.z + L[2] + fwdZ(base) * ahead);
        if (c.roll) cam.rotateZ(v(c.roll, 0));
        cam.fov = v(c.fov, 45); cam.updateProjectionMatrix();
      };
    },
    async line(id, text, show = false) { const l = find(id, text), c = (await pack(id)).clips.get(l.k); if (show) hud.sub(l); return { id, who: l.n, text: l.x, sec: c?.sec || 0 }; },
    step(dt = 1 / 60, speed = 1, render = true) {
      const sdt = dt * speed, out = [], h = Math.min(T.stepSec, sdt);
      acc += sdt; while (h > 0 && acc >= h - 1e-9) { out.push(...tick(h)); acc -= h; }
      if (render) view.frame(sdt, dt); else blind(() => view.frame(sdt, dt));
      if (showHud) { const p = view.project(aim.x, aim.y, aim.z, {}); aim.sx = p.x; aim.sy = p.y; if (op) hud.scoreOverride = op.score; hud.rt = 0; hud.update(dt, sim, view, aim); }
      clock += dt; return out;
    },
    skip(sec, speed = 1) { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60, speed, false); },
    cues: () => log,
    state: () => ({ clock, id: sim?.m.id, phase: sim?.phase, k: sim?.st?.k, p: sim && [sim.player.x, sim.player.y, sim.player.z], foes: sim?.foesLeft().length }),
    // Mix effects, music layers and voices offline. Returns base64 16-bit stereo PCM.
    // music: [[t, calm, drive, fury]], cues: [{t,name,g,pan,rate}], voices: [{t,id,text,gain,from,len}], loops: [{name,g,from,to,rate}]
    async audio({ sec = 30, rate = 48000, music = [], cues = [], voices = [], loops = [], sfx = 0.7, score = 0.6, voice = 1.3, offset = 0 } = {}) {
      const ctx = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), cache = {};
      const B = (key, make) => { if (!cache[key]) { const d = make(), b = ctx.createBuffer(1, d.length, synth.SR); b.getChannelData(0).set(d); cache[key] = b; } return cache[key]; };
      const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.connect(ctx.destination);
      const bus = (v, to = comp) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
      const fxB = bus(sfx), muB = bus(score), voB = bus(voice, ctx.destination);
      ['calm', 'drive', 'fury'].forEach((n, i) => { if (!music.length) return; const s = ctx.createBufferSource(), g = bus(0, muB); s.buffer = B(n, () => synth.makeLayer(n)); s.loop = true; s.connect(g); g.gain.setValueAtTime(music[0][i + 1], 0); for (const m of music) g.gain.linearRampToValueAtTime(m[i + 1], m[0]); s.start(0, offset % s.buffer.duration); });
      for (const l of loops) { const s = ctx.createBufferSource(), g = bus(0, fxB); s.buffer = B('l' + l.name, () => synth.makeLoop(l.name)); s.loop = true; s.playbackRate.value = l.rate || 1; s.connect(g); const a = l.from || 0, b = l.to ?? sec; g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(l.g, a + 0.1); g.gain.setValueAtTime(l.g, b - 0.1); g.gain.linearRampToValueAtTime(0, b); s.start(a); s.stop(b + 0.05); }
      const last = {}; let n = 0;
      for (const c of [...cues].sort((a, b) => a.t - b.t)) {
        if (c.t < 0 || c.t >= sec || c.t - (last[c.name] ?? -9) < 0.06) continue; last[c.name] = c.t;
        const v = n++ % (synth.VARIANTS[c.name] || 1), s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner();
        s.buffer = B(c.name + v, () => synth.makeSfx(c.name, v)); s.playbackRate.value = c.rate || 1; g.gain.value = c.g ?? 1; p.pan.value = c.pan || 0; s.connect(g); g.connect(p); p.connect(fxB); s.start(c.t);
      }
      for (const v of voices) {
        const buf = await decode(ctx, (await pack(v.id)).bytes(find(v.id, v.text).k)), s = ctx.createBufferSource(), g = bus(v.gain ?? 1, voB), from = v.from || 0, len = Math.min(v.len || 99, buf.duration - from);
        s.buffer = buf; s.connect(g); g.gain.setValueAtTime(v.gain ?? 1, v.t + Math.max(0, len - 0.08)); g.gain.linearRampToValueAtTime(0, v.t + len); s.start(v.t, from, len);
        for (const [b, full, k] of [[muB, score, 0.5], [fxB, sfx, 0.55]]) { b.gain.setTargetAtTime(full * k, Math.max(0, v.t - 0.12), 0.05); b.gain.setTargetAtTime(full, v.t + len, 0.2); }
      }
      const out = await ctx.startRendering(), L = out.getChannelData(0), Rr = out.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = clamp(L[i], -1, 1) * 32767; o[i * 2 + 1] = clamp(Rr[i], -1, 1) * 32767; }
      const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 16384) s += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(s);
    },
  };
  window.__TRAILER__ = api;
}
