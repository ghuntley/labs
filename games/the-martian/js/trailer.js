// Deterministic capture hook, loaded only with ?trailer=1. The caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { BEATS, beatById, createSim, Auto, isAction } from '../core/game.js';
import { emptyInput } from '../core/sim.js';
import { rng, lerp, smooth, wrapAngle } from '../core/util.js';
import { makeSynth } from './synth.js';
import { Sound } from './audio.js';
import { $, speaker } from './ui.js';
import { partsOf } from '../core/voice.js';
import { LOOKS } from './gfx/sky.js';

export function installTrailer({ view, hud, G, makePanel, prefs, input, whereOf, K }) {
  let sim = null, auto = null, panel = null, clock = 0, cues = [], showHud = false;
  const style = document.createElement('style'); style.textContent = '#hud, #hud *, #hud::before{transition:none!important;animation:none!important} #zr,#hint{display:none!important}'; document.head.append(style);
  view.resize(innerWidth, innerHeight, 1);
  const ear = { play: (name, v = 1, k = 0) => cues.push({ t: clock, name, v, k }), duck() {} };
  const V = (a) => new THREE.Vector3(...a);
  const subject = () => { const st = view.stage; return st.car ? st.car.position.clone() : st.hero ? st.hero.root.position.clone() : st.npc ? st.npc.root.position.clone() : view.focus.clone(); };
  const heading = () => (sim.v?.yaw ?? sim.p?.yaw ?? 0);

  // cam: {from:[x,y,z], to:[x,y,z], at, at2, fov, fov2, dur, rel, dof} ; rel offsets follow the subject in its heading frame.
  function camera(c) {
    view.cineDof = c?.dof ?? null;
    if (!c) { view.cine = null; view.snap = true; return; }
    if (typeof c === 'function') { view.cine = c; return; }
    let yaw0 = null, sm = null;
    view.cine = (cam, dt) => {
      const u = smooth(0, 1, clock / (c.dur || 4)) * (c.ease ?? 1) + Math.min(1, Math.max(0, clock / (c.dur || 4))) * (1 - (c.ease ?? 1));
      const L = (a, b) => V(a).lerp(V(b || a), u);
      let pos = L(c.from, c.to), at = L(c.at || [0, 1, 0], c.at2);
      if (c.rel) {
        const s = subject(); if (yaw0 === null || c.turn) yaw0 = yaw0 === null ? heading() : yaw0 + (heading() - yaw0) * Math.min(1, dt * 2);
        sm = sm && c.lag ? sm.lerp(s, 1 - Math.exp(-c.lag * dt)) : s;
        const Y = new THREE.Vector3(0, 1, 0); pos.applyAxisAngle(Y, yaw0).add(sm); at.applyAxisAngle(Y, yaw0).add(sm);
      }
      if (c.track) at = subject().add(L(c.at || [0, 1, 0], c.at2));
      if (sim.S.terrain && !c.free) pos.y = Math.max(pos.y, sim.S.ground(pos.x, pos.z) + 0.4);
      cam.position.copy(pos); cam.up.set(0, 1, 0); cam.lookAt(at); if (c.roll) cam.rotateZ(c.roll);
      cam.fov = lerp(c.fov || 45, c.fov2 || c.fov || 45, u); cam.updateProjectionMatrix();
      view.focus.copy(at);
    };
  }
  function tick(dt, draw) {
    const n = Math.max(1, Math.round(dt * 60));
    for (let i = 0; i < n; i++) {
      let I = api.idle ? emptyInput() : auto.play(sim, dt / n);
      if (api.script) I = api.script(sim, I, clock) || I;
      sim.step(dt / n, I);
    }
    for (const e of sim.events.splice(0)) {
      view.handle(e); panel?.on(e); Sound.prototype.handle.call(ear, e, sim);
      if (showHud && !api.mute && (e.type === 'taskDone' || e.type === 'gate')) hud.sub(e.item.text, speaker(partsOf(e.item)[0][0]) || e.item.label);
    }
    clock += dt; api.each?.(sim, clock, dt);
    if (showHud) {
      panel?.update(dt); hud.update(dt, 0);
      $('objbar').style.setProperty('--v', sim.progress);
      const b = sim.beat;
      if (b.kind === 'field') { hud.obj(sim.item.label); if (sim.o2Max) hud.gauge('o2', 'Suit O₂', sim.o2 / sim.o2Max, Math.ceil((sim.o2 / sim.o2Max) * 100) + '%'); hud.prompt(sim.prompt, K('act'), sim.work); const g = sim.target(), far = g && !g.remote && sim.dist > sim.reach; hud.mark('goal', far ? view.project(g.x, sim.S.ground(g.x, g.z) + 2, g.z) : null); hud.compass(far ? wrapAngle(Math.atan2(g.x - sim.p.x, g.z - sim.p.z) - view.orbit.yaw) : null, `${Math.round(sim.dist)} m`); }
      if (b.kind === 'drive') { const it = b.items[Math.min(sim.i, b.items.length - 1)]; hud.obj(`${it.label} (${Math.min(sim.i + 1, b.items.length)}/${b.items.length})`); hud.gauge('bat', 'Battery', sim.battery, Math.ceil(sim.battery * 100) + '%'); hud.gauge('km', 'Distance', sim.progress, `${sim.km.toFixed(0)}/${b.km} km`); $('gauges').lastChild.firstChild.textContent = `${Math.round(Math.abs(sim.v.speed) * 3.6)} km/h`; hud.mark('goal', view.project(sim.gate.x, sim.S.ground(sim.gate.x, sim.gate.z) + 12, sim.gate.z)); hud.compass(wrapAngle(Math.atan2(sim.gate.x - sim.v.x, sim.gate.z - sim.v.z) - view.orbit.yaw), `${Math.round(sim.dist)} m`); }
      if (b.mode === 'eva') { hud.obj(sim.crawl ? 'Reach Airlock 2' : sim.canGrab ? 'Grab hold!' : 'Close on the MAV and match its speed'); hud.prompt(sim.prompt, K('act'), 0); }
      if (b.mode === 'dock') hud.obj(`Dock under ${sim.maxClose.toFixed(1)} m/s, within ${sim.tol.toFixed(1)} m`);
      if (b.mode === 'ascend') hud.obj(sim.countdown > 0 ? 'Stand by for ignition' : 'Hold the ascent corridor');
      if (b.kind === 'proc') hud.obj(b.mode === 'pulse' ? `${b.labels[0]} in time` : `Keep ${b.labels[b.mode === 'twin' ? 2 : 1].toLowerCase()} in the band`);
    }
    const R = view.R, real = R.render; if (!draw) R.render = () => {};
    view.render(dt); R.render = real;
  }
  const api = {
    view, hud, G, THREE, BEATS, LOOKS, emptyInput, script: null, each: null, idle: false,
    get sim() { return sim; }, get clock() { return clock; },
    async setup({ beat, seed = 1, skip = 0, warm = 0.5, hud: h = false, cam = null, look, st, pace = 0.5, over = {}, prep, idle = false } = {}) {
      Math.random = rng(seed);
      const b = { ...(typeof beat === 'number' ? BEATS[beat] : beatById(beat)), ...(look ? { look } : {}), ...(st ? { st } : {}), ...over };
      sim = createSim(b, { seed }); auto = new Auto(pace); Object.assign(api, { script: null, each: null, idle });
      hud.reset(); $('feed').replaceChildren(); showHud = h; $('hud').hidden = !h; view.hideMarks = !h; view.time = 10;
      await view.show(sim); view.fade = 0;
      panel = null;
      if (h) { hud.layout.set({ touch: false, kind: isAction(b) ? b.kind : b.kind === 'talk' && b.look !== 'chat' ? 'talk' : 'dock', pads: false }); document.body.dataset.kind = b.kind; $('where').textContent = whereOf(b); $('btitle').textContent = b.title; $('res').replaceChildren(); panel = makePanel(sim, { prefs: { ...prefs, instant: true }, input, key: K, present: (w) => !!view.stage.cast[w] }); view.frame = hud.layout.measure(); view.frameK = null; }
      for (let i = 0; i < Math.round(skip * 60); i++) { sim.step(1 / 60, auto.play(sim, 1 / 60)); for (const e of sim.events.splice(0)) { view.handle(e); panel?.on(e); } }
      view.reveal = null; view.trauma = 0; view.flash = 0; hud.queue = []; hud.subT = 0; $('sub').classList.remove('on');
      if (sim.p?.yaw !== undefined && b.kind === 'field') view.orbit.yaw = sim.p.yaw; if (b.kind === 'drive') view.orbit.yaw = sim.v.yaw;
      await prep?.(sim, api);
      camera(cam); view.snap = true; clock = -warm;
      for (let i = 0; i < Math.round(warm * 30); i++) tick(1 / 30, false);
      clock = 0; cues = [];
      await new Promise((r) => setTimeout(r, 50));
      return api.state();
    },
    camera,
    // Moves a character's mouth along a loudness envelope sampled at 50 Hz.
    speak(who, env, from = clock, gest) { view.speak(who ? { who, gest, level: () => env[Math.floor((clock - from) * 50)] || 0 } : null); },
    subtitle(text, who, d = 3) { hud.voiceSub(text, speaker(who), d); },
    step(dt = 1 / 60, speed = 1) { tick(dt * speed, true); return api.state(); },
    skip(sec) { for (let i = 0; i < Math.round(sec * 30); i++) tick(1 / 30, false); return api.state(); },
    state: () => ({ beat: sim.beat.id, t: +sim.t.toFixed(3), progress: +sim.progress.toFixed(4), done: sim.done, failed: sim.failed, cam: view.cam.position.toArray().map((v) => +v.toFixed(3)) }),
    cues: () => cues,
    // Render a list of cues to 16-bit stereo PCM (base64) for offline mixing.
    async sfx(list, dur, beds = []) {
      const ctx = new OfflineAudioContext(2, Math.ceil(dur * 48000), 48000), out = ctx.createGain(); out.gain.value = 0.9; out.connect(ctx.destination);
      const syn = makeSynth(ctx, out);
      for (const c of list) syn.play(c.name, Math.max(0, c.t), c.v ?? 1, c.k || 0);
      for (const b of beds) { const l = syn.loop(b.type || 'lowpass', b.f || 400, b.q || 0.7); l.g.setValueAtTime(0, b.t); l.g.linearRampToValueAtTime(b.v, b.t + 0.3); l.g.setValueAtTime(b.v, b.t + b.d - 0.3); l.g.linearRampToValueAtTime(0, b.t + b.d); if (b.to) { l.f.setValueAtTime(b.f, b.t); l.f.linearRampToValueAtTime(b.to, b.t + b.d); } }
      const buf = await ctx.startRendering(), L = buf.getChannelData(0), R = buf.getChannelData(1), pcm = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
      const u8 = new Uint8Array(pcm.buffer); let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(s);
    },
  };
  window.__TRAILER__ = api;
}
