// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import { blankInput } from '../core/game.js';
import { shiftChapter } from '../core/shift.js';
import { rng, lerp, smooth } from '../core/util.js';
import { lipsAt } from '../core/lips.js';
import { F } from '../core/feel.js';

// A camera move. Either { pos, at, to, at2 } or an orbit { on, a, d, h, ly } where numbers may be [from, to].
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (dt, g) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : smooth(u);
    const L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const mix = (a, b) => a.map((v, i) => lerp(v, b[i], e));
    if (o.pos) return { pos: mix(o.pos, o.to || o.pos), at: mix(o.at, o.at2 || o.at), fov: L('fov', 45), ap: o.ap ?? 0.2, roll: L('roll', 0), subject: o.subject, light: o.light };
    const w = g.where(o.on || 'me');
    if (base === null) base = o.abs ? 0 : o.yaw ?? w.yaw;
    anchor = anchor && o.damp ? anchor.map((v, i) => v + (w.p[i] - v) * (1 - Math.exp(-o.damp * dt))) : w.p.slice();
    const a = (o.follow ? w.yaw : base) + L('a', 0), d = L('d', 5), side = L('side', 0);
    const pos = [anchor[0] + Math.sin(a) * d + Math.cos(a) * side, anchor[1] + L('h', 1.5), anchor[2] + Math.cos(a) * d - Math.sin(a) * side];
    const at = o.look ? (Array.isArray(o.look) ? o.look : g.aim(o.look)) : [anchor[0] + Math.cos(a) * side * 0.5, anchor[1] + L('ly', 1.3), anchor[2] - Math.sin(a) * side * 0.5];
    return { pos, at, fov: L('fov', 45), ap: o.ap ?? 0.3, roll: L('roll', 0), subject: o.subject ?? (o.look ? undefined : o.on || 'me'), light: o.light };
  };
}

export async function install({ R, stage, audio, voices, hud, SETS, STORY, Game, lines, botInput }) {
  const $ = id => document.getElementById(id);
  const style = document.createElement('style');
  style.textContent = '#hud,#hud *{transition:none!important;animation:none!important} #tr,#hint,#talkbar,#veil{display:none!important} #hud.subsonly>*:not(#dock),#hud.subsonly #dock>*:not(#subs){display:none!important}';
  document.head.append(style);
  R.resize(innerWidth, innerHeight); hud.resize();
  const decoder = new OfflineAudioContext(1, 1, 48000), clips = new Map(), mouth = {};
  let g = null, clock = 0, spoken = [], cur = null, quiet = false, showHud = false, t0 = 0, mute = false;

  const voice = {
    dur: l => l.dur || (voices.pack?.index[l.key]?.[2] || 0) / 100,
    say: l => { cur = { l, at: g ? g.time : 0 }; if (!quiet && !mute) spoken.push({ t: clock, key: l.key, id: l.id, text: l.text, ch: g?.chapter.id }); },
    stop: () => { cur = null; },
    clock: () => (cur ? g.time - cur.at : null),
    lips: () => { const c = cur && clips.get(cur.l.key); return c ? lipsAt(c.env, g.time - cur.at, mouth) : null; },
  };
  const input = () => {
    if (api.script) return { ...blankInput(), ...api.script(g, clock) };
    if (api.idle) return blankInput();
    const i = botInput(g); if (!api.hurry) i.next = false; i.skip = false;
    if (g.choice && g.beatT < 1) i.pick = -1;
    return i;
  };
  const tick = h => {
    if (g.leaving) return; // a shot never leaves its scene
    api.each?.(g, h, clock);
    g.update(h, input());
    const ev = g.events; g.events = [];
    for (const e of ev) if (!quiet || e.type === 'act' || e.type === 'loop') stage.handle(e);
  };

  const api = {
    R, stage, audio, hud, voices, shot, STORY, SETS, get game() { return g; },
    // o: { beat, to: kind or goal text, line, skip, cam, hud: true | 'subs', idle, seed, mute, pick, bars }
    async scene(ch, si = 0, o = {}) {
      Math.random = rng(o.seed || 7);
      Object.assign(api, { script: null, each: null, idle: !!o.idle });
      const chapter = typeof ch === 'object' ? ch : ch === 'shift' ? shiftChapter : STORY[ch]; // or a chapter made up on the spot
      if (typeof si === 'string') si = chapter.scenes.findIndex(s => s.id === si);
      let beat = o.beat || 0;
      if (o.to) { const B = chapter.scenes[si].beats; let i = B.findIndex((b, n) => n >= beat && b.k === o.to); if (i < 0) i = B.findIndex((b, n) => n >= beat && b.goal?.includes(o.to)); if (i < 0) throw new Error(`no beat ${o.to}`); beat = i; }
      audio.stopAll?.(0); stage.silence(); stage.time = 0; stage.warp = 0; stage.bars = 0; stage.flashK = 0; stage.hurtK = 0; stage.rig.override = null; stage.rig.t = 0; stage.rig.side = 1; stage.rig.talkN = 0; stage.rig.mode = 'follow'; stage.rig.key = ''; stage.rig.sceneN = undefined;
      clips.clear(); cur = null; spoken = []; clock = 0; mute = !!o.mute;
      if (STORY[chapter.id] || ch === 'shift') await voices.load(chapter.id, 30); else { voices.stop(); voices.pack = null; }
      g = new Game({ sets: SETS, lines, voice, seed: o.seed || 7, deft: true }); g.botPick = o.pick || 0;
      quiet = true; g.start(chapter, { scene: si, beat });
      if (o.line) for (let n = 0; n < 6000 && !g.leaving && !g.line?.l.text.includes(o.line); n++) { const i = botInput(g); if (g.line && !g.line.over) { g.line.t = g.line.dur; } g.update(1 / 30, i); g.events.length = 0; }
      for (let n = 0; n < (o.skip || 0) * 30; n++) tick(1 / 30);
      g.events.length = 0;
      if (voices.pack && !mute) { // mouth movement for whatever is said in the next few seconds
        const keys = new Set(g.line ? [g.line.l.key] : []);
        const probe = new Game({ sets: SETS, lines, voice: { dur: voice.dur, say: l => keys.add(l.key), stop() {} }, seed: o.seed || 7 });
        probe.start(chapter, { scene: si, beat: g.bi });
        for (let n = 0; n < 30 * 40 && !probe.leaving && keys.size < 12; n++) { const i = botInput(probe); i.next = false; probe.update(1 / 30, i); probe.events.length = 0; }
        if (g.line) for (const l of g.script[g.line.l.group] || []) keys.add(l.key);
        await api.prepare([...keys]);
      }
      audio.clearCues?.(); stage.muf = undefined;
      await stage.load(g);
      stage.fadeIn = 0; stage.noFade = o.fade !== true; stage.noBars = !o.bars;
      showHud = !!o.hud; $('hud').hidden = !showHud; $('hud').classList.toggle('subsonly', o.hud === 'subs'); hud.quiet = o.hud !== true; hud.reset();
      if (o.setup) await o.setup(g, api);
      if (o.cam) stage.rig.override = typeof o.cam === 'function' ? o.cam : shot(o.cam);
      quiet = false; t0 = api.audioT || 0; audio.intensity?.(g.intensity > 0.05 ? g.intensity : null);
      if (g.line && !mute) spoken.push({ t: -g.line.t, key: g.line.l.key, id: g.line.l.id, text: g.line.l.text, ch: chapter.id });
      return api.state();
    },
    async prepare(keys) { for (const k of keys) { const c = await voices.clip(k, decoder); if (c) clips.set(k, c); } },
    // Readies any line of any chapter, named 'chapter/group:n'. The returned function starts it, with lips moving.
    async line(ref, who) {
      const [ch, rest] = ref.split('/'), [grp, n = 1] = rest.split(':'), l = lines(ch)[grp]?.[n - 1];
      if (!l) throw new Error(`no line ${ref}`);
      const pk = await voices.fetch(ch), e = pk?.index[l.key];
      if (e) { const keep = voices.pack; voices.pack = pk; const c = voices.clip(l.key, decoder); voices.pack = keep; const got = await c; if (got) clips.set(l.key, got); }
      const L = { ...l, dur: e ? e[2] / 100 : 0 };
      return { dur: L.dur, key: l.key, text: l.text, who: l.who, say: () => { g.stopVoice(); const ln = g.startLine(L, true); if (who) ln.a = g.actor(who); return ln; } };
    },
    cam(o) { stage.rig.override = o ? (typeof o === 'function' ? o : shot(o)) : null; stage.rig.key = ''; },
    // Advances without drawing.
    skip(secs) { for (let n = 0; n < Math.round(secs * 60); n++) { tick(1 / 60); stage.rig.update(g, 1 / 60, null, innerWidth / innerHeight); } },
    step(dt = 1 / 60) {
      const n = Math.max(1, Math.round(dt * F.stepHz));
      for (let i = 0; i < n; i++) { tick(dt / n); clock += dt / n; }
      stage.frame(dt, null, innerWidth / innerHeight); api.audioT = (api.audioT || 0) + dt;
      if (showHud) hud.update(g, dt, 'keys', stage, []);
      return api.state();
    },
    state: () => ({ t: +clock.toFixed(4), ch: g.chapter.id, scene: g.si, beat: g.bi, task: g.task?.b.k || '', goal: g.goal, me: g.me ? g.me.p.map(v => +v.toFixed(3)) : null, line: g.line?.l.text || '', cam: stage.rig.pos.map(v => +v.toFixed(3)) }),
    cues: () => (audio.cues?.() || []).map(c => ({ ...c, t: +(c.t - t0).toFixed(3) })),
    spoken: () => spoken.slice(),
    // Raw MP3 bytes of a line, base64.
    async clip(ch, key) { const pk = await voices.fetch(ch), e = pk?.index[key]; if (!e) return null; return b64(new Uint8Array(pk.buf, pk.base + e[0], e[1])); },
    async mix(cues, secs, o) { const { toWav } = await import('../audio/index.js'); const buf = await audio.mix(cues, secs, 48000, o); return b64(new Uint8Array(await new Blob([toWav(buf)]).arrayBuffer())); },
    // Holds the world still and lets exposure and temporal accumulation converge, for a clean still.
    settle(n = R.settleFrames || 4) {
      const draw = R.render; let last = null;
      R.render = o => { last = o; }; try { stage.frame(1e-4, null, innerWidth / innerHeight); } finally { R.render = draw; }
      if (!last) return api.state();
      for (let i = 0; i < n; i++) draw({ ...last, cut: i === 0, dt: R.settleFrames ? 1 / 60 : 0.25, still: true });
      R.settle?.();
      return api.state();
    },
    // Advances the world without drawing.
    advance(secs, dt = 1 / 30) {
      const draw = R.render; R.render = () => {};
      try { for (let n = Math.round(secs / dt); n > 0 && !g.leaving; n--) api.step(dt); } finally { R.render = draw; }
      return api.state();
    },
    frame: (type = 'image/jpeg', q = 0.95) => $('scene').toDataURL(type, q),
  };
  window.__TRAILER__ = api;
  return api;
}
function b64(u8) { let s = ''; for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768)); return btoa(s); }
