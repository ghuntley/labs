// Studio adapter for Snow Crash. Runs inside the game page, over the ?trailer=1 hook.
// The same file drives the untouched baseline and the overhauled game, so it only
// touches parts of the view that both keep.

const arr = v => [v.x, v.y, v.z];
const parse = s => { const [ch, b = 0] = String(s).split('.').map(Number); return { ch, b }; };
const ID = /^(\d+)\.(\d+)\.(\d+)$/;
const BPM = { theme: 92, drive: 128, fight: 144, calm: 72, meta: 108, tense: 96, sea: 80 };
const STILL = ['talk', 'research', 'puzzle'];
const toLine = ([page, who, text]) => ({ page, who: who[0] === '~' ? '' : who, title: who[0] === '~' ? who.slice(1) : '', text });

export default function adapter(ctx) {
  let T, V, voice, cues, synth, rng, tmp, all = null;
  const packs = new Map();

  const headOf = a => {
    const b = a.bone?.('head'), p = a.root.getWorldPosition(tmp);
    if (!b) return [p.x, p.y + 1.6, p.z];
    a.root.updateMatrixWorld(true); b.getWorldPosition(tmp);
    const yaw = a.root.rotation.y, k = (a.def?.top || 1.75) / 1.75;
    return [tmp.x + Math.sin(yaw) * 0.07 * k, tmp.y + 0.09 * k, tmp.z + Math.cos(yaw) * 0.07 * k];
  };
  const person = (a, o = {}) => {
    const base = { id: a.who || a.name, name: a.names?.[0] || a.who || a.name, root: a.root, ...o };
    // A kit figure behind the actor: studio finds its eyes and facing itself.
    const fig = a.figure || a.fig || a.root.userData?.figure;
    if (fig?.stages) return { ...base, figure: fig };
    const yaw = o.yaw ?? a.root.rotation.y;
    return { pos: arr(a.root.getWorldPosition(tmp)), yaw, head: headOf(a), forward: [Math.sin(yaw), 0, Math.cos(yaw)], height: a.def?.top || 1.75, ...base };
  };
  const thing = (id, root, o = {}) => {
    const p = arr(root.getWorldPosition(tmp)), yaw = root.rotation.y, h = o.height || 1.4;
    return { id, name: id, pos: p, yaw, head: [p.x, p.y + h * 0.8, p.z], forward: [Math.sin(yaw), 0, Math.cos(yaw)], height: h, root, ...o };
  };

  // ---------------------------------------------------------------- voice
  const lines = () => all ||= T.C.CHAPTERS.flatMap(c => c.beats.flatMap((b, bi) => {
    const clips = voice.beatClips(c.n, bi) || [];
    return (b.lines || []).flatMap(([, who, text], i) => {
      const k = clips[i]; if (!k) return [];
      const card = who[0] === '~';
      return [{ id: `${c.n}.${bi}.${i}`, scene: `${c.n}.${bi}`, text, speaker: card ? 'Narrator' : who, narration: card, duration: k.dur,
        file: `assets/voice/${String(c.n).padStart(2, '0')}.bin`, byteOffset: k.at, byteLength: k.len }];
    });
  }));
  const key = q => (q && typeof q === 'object' ? q.id ?? q.line ?? q.text ?? q.speaker ?? q.who : q);
  const findLine = q => {
    const k = String(key(q)), L = lines(), here = T.game && `${T.game.ch}.${T.game.bi}`;
    const hit = f => L.find(l => l.scene === here && f(l)) || L.find(f);
    const l = L.find(l => l.id === k) || hit(l => l.speaker === k) || hit(l => l.text.includes(k));
    if (!l) throw new Error(`no voiced line "${k}"`);
    return l;
  };
  const pack = ch => { if (!packs.has(ch)) packs.set(ch, fetch(voice.packUrl(ch)).then(r => r.arrayBuffer())); return packs.get(ch); };
  // Envelope of a recorded line at 50 values a second, for mouths driven by loudness.
  async function envelope(ch, clip) {
    const buf = await pack(ch);
    const ac = new OfflineAudioContext(1, 24000, 24000), b = await ac.decodeAudioData(buf.slice(clip.at, clip.at + clip.len));
    const d = b.getChannelData(0), w = Math.floor(b.sampleRate / 50), e = new Float32Array(Math.ceil(d.length / w)); let top = 1e-4;
    for (let i = 0; i < e.length; i++) { let s = 0; for (let j = i * w, k = Math.min(d.length, j + w); j < k; j += 2) s += d[j] * d[j]; e[i] = Math.sqrt(s / (w / 2)); top = Math.max(top, e[i]); }
    return Array.from(e, v => Math.min(1, v / top * 1.3));
  }
  // line: an index in this scene, a speaker, an id "ch.b.i" or a piece of the text.
  async function say(line, { delay = 0, env, who, duration } = {}) {
    const g = T.game, k = key(line) ?? who;
    // Played scenes run without their lines, so read them from the story.
    const own = g.manualLines ? g.lines : (T.C.chapter(g.ch).beats[g.bi].lines || []).map(toLine);
    let ch = g.ch, b = g.bi, i = typeof k === 'number' ? k : own.findIndex(l => l.who === k);
    if (i < 0) {
      let m = ID.exec(String(k));
      if (!m) i = own.findIndex(l => l.text.includes(k));
      if (i < 0) { m ||= ID.exec(findLine(k).id); [ch, b, i] = m.slice(1).map(Number); }
    }
    const here = ch === g.ch && b === g.bi, clip = voice.beatClips(ch, b)?.[i];
    const l = here ? own[i] : toLine(T.C.chapter(ch).beats[b].lines[i]);
    if (!l) throw new Error(`no line "${k}" in ${g.ch}.${g.bi}`);
    let e = env?.length ? Array.from(env) : clip ? await envelope(ch, clip) : null;
    // A line already under way arrives with the start of its envelope cut off.
    const cut = e && duration && !(delay > 0) ? Math.max(0, duration - e.length / 50) : 0;
    if (!here) l.id = `${ch}.${b}.${i}`;
    const start = () => {
      if (here && g.manualLines && !g.topics) g.i = i;
      const kept = g.lines;
      if (!here || !g.manualLines) { g.lines = []; g.lines[i] = l; }
      try { T.say(i, e); g.narr.lead = cut > 0.05 ? -cut : 0; } finally { g.lines = kept; }
    };
    // Trailers announce every line of a shot up front, each with its delay.
    if (delay > 0) { later.push({ at: T.clock + delay, start }); later.sort((a, b) => a.at - b.at); } else start();
    return (e ? e.length / 50 : clip?.dur || 2) + Math.max(0, delay);
  }
  let later = [];
  const step = (dt, speed) => { while (later.length && later[0].at <= T.clock + 1e-6) later.shift().start(); return T.step(dt, speed); };
  const frame = kind => { const v = V.v; if (!v || !('kindShot' in v)) return; v.kindShot = kind; v.framed = v.speaker || v.people[0] || null; v.cut = true; v.shotT = 0; };
  const cruise = () => { T.script = (g, I) => { I.a = false; return I; }; };
  const boost = () => { const prev = T.script; T.game.boost = 1; T.script = (g, I, t) => { I = prev ? prev(g, I, t) || I : I; I.a = true; g.boost = 1; return I; }; };

  // Advances the world and its clock without drawing it.
  const dry = fn => {
    const R = V.R, r = R.render, own = Object.hasOwn(R, 'render');
    R.render = (dt = 0) => { if (R.advance) R.advance(dt); else if (ctx.engine) ctx.engine.update?.(dt); else R.time += dt; };
    try { return fn(); } finally { if (own) R.render = r; else delete R.render; }
  };
  let live = null; // the game's own camera while a shot camera overrides it

  return {
    slug: 'snow-crash', title: 'Snow Crash', query: 'trailer=1', tierParam: 'q', hook: '__TRAILER__', reuse: 24,
    async init() {
      T = ctx.T; V = T.view; tmp = new T.THREE.Vector3();
      const [a, b, c, d, u] = await Promise.all([ctx.import('core/voice.js'), ctx.import('js/voice.js'), ctx.import('js/cues.js'), ctx.import('js/synth.js'), ctx.import('core/util.js')]);
      rng = u.rng;
      voice = { ...a, ...b }; cues = c; synth = d;
    },
    engine: () => V.R.engine || V.engine || null,
    graphics: () => ({ host: V.R, renderer: V.R.r || V.R.engine?.renderer, scene: V.R.scene, camera: V.R.cam, canvas: V.R.canvas || document.getElementById('scene') }),
    resize(w, h) { if (V.resize) V.resize(w, h, 1); else V.R.resize(w, h, 1); },
    // One drawn frame is enough for the old renderer; the kit engine needs its history to settle.
    get settleFrames() { return ctx.engine ? undefined : 1; },

    // scene: "chapter.beat" with a 0-based beat. opts: skip, warm, seed, line (index, speaker or id),
    // frame ('wide'|'ots'|'close'), cruise, boost, lines, gap, prep.
    // The game keeps its own seed per scene unless opts.seed is given.
    async load(shot) {
      const { ch, b } = parse(shot.scene ?? '1.0'), o = shot.opts || {}, beat = T.C.chapter(ch)?.beats[b];
      if (!beat) throw new Error(`unknown scene ${shot.scene}`);
      const talk = ['talk', 'research'].includes(beat.mode); later = [];
      await T.setup({ ch, b, seed: o.seed ?? undefined, skip: o.skip || 0, warm: o.warm ?? Math.min(o.skip || 0, 1.5), hud: !!shot.hud, lines: !!o.lines, gap: o.gap ?? 1.5,
        prep: g => { if (talk) g.auto = false; if (o.prep) Object.assign(g, o.prep); },
        // Building a scene draws on Math.random by an amount that depends on what is cached.
        before: () => { Math.random = rng((o.seed ?? ch * 31 + b) + 11); } });
      // conversations hold the chosen line instead of running on
      if (talk && !o.lines) T.script = () => T.emptyInput();
      if (o.cruise) cruise();
      if (o.boost) boost();
      if (o.line !== undefined) await say(o.line);
      if (o.frame) frame(o.frame);
      return T.state();
    },
    step(dt, { speed = 1, draw = true } = {}) { return draw ? step(dt, speed) : dry(() => step(dt, speed)); },
    skip(sec) { dry(() => { for (let i = 0; i < Math.round(sec * 60); i++) step(1 / 60, 1); }); },
    camera(fn) {
      live = null;
      if (!fn) { V.cine = null; if (V.v) { V.v.snap = true; V.v.cut = true; } return true; }
      let first = true;
      V.cine = (v, dt) => {
        live = { pos: arr(v.camPos), look: arr(v.camLook), fov: v.fov, roll: v.roll * 180 / Math.PI, focus: v.camPos.distanceTo(v.camLook), dof: 0 };
        const c = fn(dt); if (!c) return;
        v.camPos.fromArray(c.pos); v.camLook.fromArray(c.look);
        if (c.fov) v.fov = c.fov;
        v.roll = (c.roll || 0) * Math.PI / 180;
        // The old lens focuses at the look point.
        if (c.focus && !ctx.engine) v.camLook.sub(v.camPos).setLength(c.focus).add(v.camPos);
        if (first) { v.lensCut = true; first = false; }
        if (v.g && !v.g.track) v.R.focus.set(v.camLook.x, 0, v.camLook.z);
      };
      return true;
    },
    gamePose: () => (V.cine && live) || ctx.pose(),
    nativeCamera(spec) { T.camera(spec); },
    actors() {
      const v = V.v, g = T.game, out = []; if (!v) return out;
      if (g.track) {
        const me = v.me, a = me.rig?.a || me.pilot;
        out.push(thing(g.craft, me.root, { hero: true, height: Math.max(1.2, g.me.h), ...(a ? { head: headOf(a) } : {}) }));
        if (a) out.push(person(a, { id: a.who, yaw: me.root.rotation.y }));
        if (v.rival) out.push(thing('rival', v.rival.root, { foe: true, height: 1.6 }));
        return out;
      }
      if (v.people) for (const p of v.people) out.push(person(p.a, { hero: p.i === 0, speaking: p === v.speaker }));
      else if (v.me) {
        const a = v.me.a || v.me;
        out.push(a.bone ? person(a, { hero: true, speaking: !!g.narr?.speaking && !!a.names?.includes(g.narr.cur?.who) }) : thing('fido', a.root, { hero: true, height: 1.2 }));
      }
      if (v.guide) out.push(person(v.guide));
      if (v.wait) out.push(person(v.wait));
      for (const it of v.items || []) if (it.a) out.push(person(it.a));
      if (v.foes) for (const [f, x] of v.foes) { const a = x.a || x; if (a.bone && f.st !== 'down') out.push(person(a, { foe: true })); }
      if (v.dog && v.dog !== v.me) out.push(thing('fido', v.dog.root, { height: 1.1 }));
      // Two foes of one kind need distinct ids for the camera to hold on to one.
      const seen = {}; for (const a of out) { const n = (seen[a.id] = (seen[a.id] || 0) + 1); if (n > 1) a.id = `${a.id}#${n}`; }
      return out;
    },
    clampCamera(from, to) { const p = new T.THREE.Vector3(...to); V.v?.clampCam?.(p, 0.3); return arr(p); },
    state: () => ({ ...T.state(), set: T.game.set, mood: V.S?.mood, lights: V.S?.k?.lights?.length, crowd: V.S?.crowd?.length }),
    async scenes() {
      // Lighting of each scene, from the inventory beside this file.
      const mood = new Map();
      try {
        const get = async f => (await fetch(new URL(`inventory/sets/${f}`, import.meta.url))).json();
        await Promise.all((await get('index.json')).map(async s => {
          if (s.use === 'route' && s.mood.includes(',')) for (const r of (await get(s.file)).rides) mood.set(r.id, { ...s, mood: r.mood });
          else for (const id of s.scenes) mood.set(id, s);
        }));
      } catch { /* tags are a convenience */ }
      return T.C.CHAPTERS.flatMap(c => c.beats.map((b, i) => {
        const id = `${c.n}.${i}`, m = mood.get(id) || {}, tags = [b.mode, b.set];
        if (m.indoor) tags.push('interior');
        if (m.metaverse) tags.push('meta', 'neon');
        if (/^(night|seanight|club|dim)$/.test(m.mood)) tags.push('night');
        if (/^(meta|void)$/.test(m.mood)) tags.push('space');
        return { id, label: `${id} ${c.title}: ${b.goal}`, group: b.set, scene: id, opts: { skip: STILL.includes(b.mode) ? 0 : 4 }, at: 0.5, tags };
      }));
    },
    actions: {
      frame: a => frame(a?.kind ?? a),
      cruise, boost,
    },
    say,
    cues: () => T.cues(),
    audio: {
      sfx(list, sec) {
        const SR = synth.SR, out = new Float32Array(Math.ceil(sec * SR) * 2), cache = {};
        for (const c of list) {
          const name = c.name ?? c.n, s = cache[name] ||= synth.SFX[name]?.(); if (!s) continue;
          const at = Math.floor(c.t * SR), rate = c.rate || 1, gain = c.gain ?? 1, pan = Math.max(-1, Math.min(1, c.pan || 0));
          const L = gain * Math.min(1, 1 - pan), R = gain * Math.min(1, 1 + pan);
          for (let i = Math.max(0, -at); (at + i) * 2 < out.length; i++) { const j = Math.floor(i * rate); if (j >= s.length) break; out[(at + i) * 2] += s[j] * L; out[(at + i) * 2 + 1] += s[j] * R; }
        }
        return { rate: SR, channels: 2, data: out };
      },
      music(name) {
        const id = BPM[name] ? name : cues.scoreFor(T.game), data = synth.music(id);
        return { rate: synth.SR, channels: 1, data, id, bpm: BPM[id], duration: data.length / synth.SR, loop: true };
      },
      voice: q => findLine(q),
      lines,
      // Every track loops over eight bars of four beats.
      tracks: () => synth.MUSIC.map(id => ({ id, bpm: BPM[id], duration: 1920 / BPM[id] })),
    },
  };
}
