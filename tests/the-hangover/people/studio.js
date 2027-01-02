// A photo studio for the cast, loaded into the capture page by shoot.mjs.
const { Actor } = await import('/games/the-hangover/js/core/body.js');
const CLIPS = { ...(await import('/games/the-hangover/js/core/catalog.js')).CLIPS, ...(await import('/games/the-hangover/js/people/clips.js')).CLIP_INFO };

const LIPS = await import('/games/the-hangover/js/core/lips.js');
const { S: SHAPE } = await import('/games/the-hangover/js/people/face.js');
const c = window.__capture;
const context = () => { const g = c.g, V = c.view; return { g, camera: V.R.camera, ground: (x, y, z) => g.world.ground(x, y, z)?.y ?? y, fig: a => V.figs.get(a)?.fig, line: g.line, obj: () => null, thing: id => g.things.get(id) }; };
const studio = {
  def: { look: 'la_day', ground: 'hard', bounds: [-30, -1, -30, 30, 10, 30], solids: [], marks: { start: [0, 0, -20, 0] },
    env: { sun: { az: 150, el: 38, power: 3.2 }, hdri: 'clear', fog: false, dof: 0, vignette: 0.1, grain: 0, fringe: 0, autoExposure: 0.3 } },
  build({ R, THREE, root }) {
    const m = new THREE.MeshStandardMaterial({ color: 0x8d8780, roughness: 0.9 }); R.treat(m, { kind: 'none' });
    const f = new THREE.Mesh(new THREE.CircleGeometry(60, 48), m); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; root.add(f);
    const props = new THREE.Group(); root.add(props); window.__studio.props = props;
    return { update: dt => { for (const k of window.__studio.crowds || []) k.update(dt, c.g); } };
  },
};

// Named lighting for judging faces: `side` is one hard key from the side with little fill.
const LIGHTS = {
  side: { sun: { az: 105, el: 22, power: 3.4, soft: 0.3 }, ambient: 0.35, skyK: 0.25, autoExposure: 0.2, shadowRange: 3 },
  soft: { sun: { az: 140, el: 35, power: 2.6, soft: 1.5 }, ambient: 0.8, skyK: 0.4, autoExposure: 0.2, shadowRange: 3 },
};

window.__studio = {
  async open(o = {}) {
    c.PLACES.studio = { ...studio.def, id: 'studio', env: { ...studio.def.env, ...(typeof o.env === 'string' ? LIGHTS[o.env] : o.env) }, view: async () => ({ build: studio.build }) };
    await c.sandbox({ place: 'studio', cast: 'phil', ...(o.look ? { look: o.look } : {}) });
    await c.step(1 / 30, 1);
    for (const a of [...c.g.actors.values()]) a.remove();
    c.g.me = null;
    await c.step(1 / 30, 1);
  },
  clear() { c.g.line = null; for (const a of [...c.g.actors.values()]) a.remove(); this.props?.clear(); for (const k of this.crowds || []) k.dispose(); this.crowds = []; },
  // k: { n, kind, area, y, seed, spots: [[x, y, z, heading, clip]] }
  async crowd(k) {
    const cr = c.view.people.crowd(k.n || k.spots.length, k); this.props.add(cr.root); this.crowds.push(cr);
    (k.spots || []).forEach(([x, y, z, h, clip], i) => {
      cr.set(i, [x, y, z], h, clip);
      if (/^sit/.test(clip)) this.box(x, y, z, 0.4, k.kind === 'casino' ? 0.6 : 0.45, 0.4, h);
    });
    await c.view.people.ready(); cr.update(0, c.g);
  },
  // s: { who, at, pose, act, t, face, marks, hold, seat, speed, gait, say, seed, gaze }
  add(s) {
    const g = c.g, id = s.id || 'a' + g.actors.size;
    const a = g.add(id, s.who || 'phil', s.at || [0, 0, 0, 0], { marks: s.marks, seat: s.seat, seed: s.seed ?? 3, gait: s.gait, hands: s.hands, hold: s.hold, data: s.wear ? { wear: s.wear } : undefined });
    a.fixed = !!s.fixed || s.seat != null || /^(sit|lie)/.test(s.pose || '');
    if (s.pose) a.pose = s.pose;
    if (s.face) a.emote(s.face, s.w ?? 1);
    if (s.gaze) a.gaze = s.gaze;
    if (s.reach) a.reach = s.reach;
    const sp = s.speed || 0;
    a.drive = (b, dt) => { b.speed = sp; if (s.travel) { b.pos[0] += Math.sin(b.heading) * sp * dt; b.pos[2] += Math.cos(b.heading) * sp * dt; } return true; };
    a.speed = sp;
    if (s.baby) { const b = g.add('baby', 'baby', a.pos); b.carriedBy(a); if (s.baby !== true) b.setPose(s.baby); if (s.bare) a.mark('carrier', 0); }
    if (s.say) a.line = { text: s.say, mood: s.mood || 'neutral', power: 2, t: 0, sec: 30, viseme: s.viseme };
    // vis: hold one viseme. speak: a line with an estimated track, caught at `at` seconds.
    if (s.vis || s.speak) {
      const text = s.speak || 'hello there', sec = s.sec || Math.max(1.5, text.length * 0.07), tr = LIPS.estimateTrack(text, sec);
      if (s.vis) { const i = LIPS.VISEMES.indexOf(s.vis); tr.segs = [{ t0: 0, t1: 99, i, v: s.vis }]; tr.env = new Float32Array(2500).fill(0.8); tr.beats = s.beat ? [{ t: 1, k: s.beat }] : []; tr.phrases = [{ t0: 0, t1: 99 }]; }
      a.line = { id: 'studio', text, mood: s.mood || 'neutral', power: s.power || 2, dir: s.dir || '', t: 0, sec: s.vis ? 99 : sec, body: a, lips: LIPS.lipsState(tr) };
      a._at = s.vis ? 1 : s.at ?? 0.5; a._hold = true; g.line = a.line;
    }
    if (s.grip) for (const [hand, o] of Object.entries(s.grip)) a.grip(hand, o.on, o);
    if (s.mouth != null) { a.line = { text: 'aaaa', mood: 'neutral', power: 2, t: 0, sec: 30, viseme: s.viseme || 'aa' }; g.host.mouth = () => s.mouth; } else if (!s.keepMouth) g.host.mouth = null;
    return a;
  },
  box(x, y, z, w, h, d, ry = 0) {
    const { THREE, R } = c.view; const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: 0x6a5a50, roughness: 0.8 }));
    m.position.set(x, y + h / 2, z); m.rotation.y = ry; m.castShadow = m.receiveShadow = true; this.props.add(m); return m;
  },
  // Advance the simulation and the figures without drawing.
  run(sec, dt = 1 / 30) {
    const g = c.g, V = c.view, ctx = context();
    for (let t = 0; t < sec - 1e-6; t += dt) {
      const held = [...g.actors.values()].filter(a => a._hold).map(a => [a, a.line]);
      g.step(dt);
      for (const [a, l] of held) { a.line = g.line = l; l.t = Math.max(0, a._at - (sec - t)); LIPS.sampleLips(l.lips.track, l.t, l.lips); }
      for (const a of g.actors.values()) if (a.line && !a._hold) a.line.t += dt;
      for (const [a, f] of V.figs) { f.fig.root.position.set(...a.pos); f.fig.root.rotation.y = a.heading; f.fig.update(dt, a, ctx); }
      for (const k of this.crowds || []) k.update(dt, g);
    }
  },
  async stage(list) {
    this.clear(); const g = c.g, V = c.view;
    await V.people.load(list.map(s => s.who || 'phil'));
    if (list.some(s => s.baby)) await V.props.load(['baby']);
    const actors = list.map(s => this.add(s));
    for (const [i, s] of list.entries()) {
      const a = actors[i], p = s.pose || '';
      if (s.prop !== false && (p.startsWith('sit') && p !== 'sit_floor')) this.box(a.pos[0], 0, a.pos[2] - 0.05, 0.45, a.seat ?? 0.45, 0.45, a.heading);
      if (s.prop !== false && /^sit_(table|eat)/.test(p)) { const e = s.edge ?? 0.4, top = (a.seat ?? 0.45) + 0.31; this.box(a.pos[0], top - 0.04, a.pos[2] + e + 0.35, 1.1, 0.04, 0.7, a.heading); }
      if (s.prop !== false && p.startsWith('lie') && (a.seat ?? 0.5) > 0.1) this.box(a.pos[0], 0, a.pos[2], 0.9, a.seat ?? 0.5, 2, a.heading);
    }
    await c.step(1 / 60, 1); await V.people.ready(); await c.step(1 / 60, 1);
    this.run(list[0]?.warm ?? 1.2);
    let wait = 0;
    list.forEach((s, i) => {
      const a = actors[i];
      if (s.act) { const info = CLIPS[s.act] || { sec: 1 }; a.play(s.act, { ...(s.o || {}) }); a.act.end = null; const t = s.t ?? (info.hit ?? info.sec * 0.5); a.act.t = 0; a._until = t; wait = Math.max(wait, t); }
    });
    if (wait) {
      for (const a of actors) if (a.act) { a.act.t = a._until - wait; }
      // run each to its moment
      const n = Math.ceil(wait * 30);
      for (let i = 0; i < n; i++) { for (const a of actors) if (a.act) { a.act.rate = a.act.t < 0 ? 0 : 1; if (a.act.t < 0) { a.act.t += 1 / 30; if (a.act.t >= 0) { a.act.t = 0; a.act.rate = 1; } } if (a.act.t + 1 / 30 >= a.act.sec) a.act.hold = true; } this.run(1 / 30); }
      for (const a of actors) if (a.act) a.act.rate = 0;
    }
    for (const [i, s] of list.entries()) if (s.freeze !== false && s.speed) { const f = V.figs.get(actors[i])?.fig; if (f?.anim) { f.anim.phase = s.phase ?? 0.15; } }
    // shape: { name: weight } holds raw facial shapes
    list.forEach((s, i) => {
      const f = V.figs.get(actors[i])?.fig; if (!f || !s.shape) return;
      const up = f.face.update.bind(f.face); f.face.update = (...q) => { const w = up(...q); w.fill(0); for (const k in s.shape) w[SHAPE[k]] = s.shape[k]; return w; };
    });
    this.actors = actors;
    return actors.length;
  },
  cam(spec, i = 0) {
    const set = (pos, look, fov) => { Object.assign(c.g.cam, { pos, look, fov, roll: 0, blur: 0, focus: Math.hypot(pos[0] - look[0], pos[1] - look[1], pos[2] - look[2]), jolt: [0, 0, 0], mode: 'shot' }); c.g.cam.cuts++; };
    if (Array.isArray(spec)) return set(spec.slice(0, 3), spec.slice(3, 6), spec[6] || 35);
    const a = this.actors[i], f = c.view.figs.get(a)?.fig; let eye = a.eye;
    if (f?.anim) { const r = f.anim.rig, F = f.anim.F, o = r.at([0, 0, 0], 5, ...F.eye); const s = Math.sin(a.heading), k = Math.cos(a.heading); eye = [a.pos[0] + o[0] * k + o[2] * s, a.pos[1] + o[1], a.pos[2] - o[0] * s + o[2] * k]; }
    const [kind, ang = '20', zoom = '1'] = String(spec || 'full').split(':'); const an = (a.heading || 0) + (+ang * Math.PI) / 180, z = +zoom;
    const V = { eyes: [0.75, 0, 8, eye], mouth: [0.75, -0.07, 9, eye], close: [1.1, -0.02, 15, eye], face: [0.75, -0.03, 24, eye], head: [1.1, -0.06, 26, eye], bust: [1.9, -0.25, 28, eye], full: [4.6, 0, 28, [a.pos[0], a.pos[1] + a.height * 0.5, a.pos[2]]], wide: [6.5, 0, 30, [a.pos[0], 0.8, a.pos[2]]], low: [4.2, 0, 30, [a.pos[0], 0.6, a.pos[2]]] }[kind];
    const [d, dy, fov, at] = V, up = kind === 'low' ? 1.6 : kind === 'full' || kind === 'wide' ? 0.3 : kind === 'eyes' || kind === 'mouth' ? 0 : 0.03;
    set([at[0] + Math.sin(an) * d * z, at[1] + dy + up, at[2] + Math.cos(an) * d * z], [at[0], at[1] + dy, at[2]], fov);
  },
  async draw(n = 2) {
    const cam = { ...c.g.cam };
    for (let i = 0; i < n; i++) { for (const k of ['pos', 'look', 'fov', 'roll', 'blur', 'focus', 'jolt']) c.g.cam[k] = cam[k]; c.view.frame(c.g, c.g.drain(), 0, 1 / 30); if (!i) { const V = c.view, ctx = context(); for (const [a, f] of V.figs) f.fig.update(0, a, ctx); } }
    return c.view.faults;
  },
  // Tiles several shots into one image.
  async sheet(shots, cols, w, h) {
    const rows = Math.ceil(shots.length / cols), cv = document.createElement('canvas'); cv.width = cols * w; cv.height = rows * h;
    const x = cv.getContext('2d'), src = document.getElementById('game'); let last = null;
    for (const [i, s] of shots.entries()) {
      const key = JSON.stringify([s.cast, s.crowd]);
      if ((s.cast || s.crowd) && key !== last) { await this.stage(s.cast || []); last = key; if (s.crowd) { await this.crowd(s.crowd); this.cam(s.cam); this.run(s.crowd.warm ?? 1); } }
      if (s.js) await new Function('S', 'g', 'V', s.js)(this, c.g, c.view);
      this.cam(s.cam, s.i || 0); await this.draw(s.n || (i ? 2 : 4));
      const X = (i % cols) * w, Y = Math.floor(i / cols) * h; x.drawImage(src, X, Y, w, h);
      const label = s.label ?? [s.cast?.[0]?.who, s.cast?.[0]?.act || s.cast?.[0]?.pose, s.cast?.[0]?.face, s.cast?.[0]?.t].filter(v => v != null).join(' ');
      x.font = 'bold 14px sans-serif'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(label).width + 10, 20); x.fillStyle = '#fff'; x.fillText(label, X + 5, Y + 15);
    }
    return { url: cv.toDataURL('image/jpeg', 0.9), faults: c.view.faults };
  },
};
