// Runs inside a ?trailer=1 page after stage.js. Each entry of motion.json becomes a strip of frames.
(() => {
  const { M, T, V, G, S } = window, THREE = M.THREE, imp = f => import(new URL(f, location.href).href);
  const out = [];
  const grab = (label = '') => { T.step(0); out.push([label, G.canvas.toDataURL('image/jpeg', 0.88).slice(23)]); };
  const sun = () => Math.atan2(G.lightDir.x, G.lightDir.z) - 0.7;
  let stage = null;

  /** A bare set with a live mission, so bodies move through the same code as in play. */
  async function arena(who, o = {}) {
    await T.chapter('wok-056', 6, { seed: 3, mood: 'day', layout: L => { L.solids = []; L.decor = []; } });
    await T.view.load(Object.assign(T.m.w.L, { env: 'plains' }), 'day');
    const m = T.m, w = m.w, p = w.p; T.hold(true); T.auto(false); m.step = () => {};
    w.actors = [p]; Object.assign(p, { x: 0, z: 0, y: 0, vx: 0, vz: 0, pov: who, yaw: 0, mode: 'ground', st: 'idle' });
    m.ui = null; m.phase = 'play'; m.g = {}; m.details = []; m.isArena = true; m.beats = [{ type: o.fight ? 'fight' : 'explore' }]; m.i = 0;
    V.clearActors(); V.fighting = undefined; T.step(1 / 30, 1, false);
    const b = V.bodies.get(p); if (o.weapon) b.arm(o.weapon);
    return (stage = { m, w, p, b });
  }
  const run = (sec, fn) => { const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) { fn?.(sec / n); T.step(sec / n, 1, false); } };

  async function speak(o, close) {
    const { m, p, b } = await arena(o.who);
    const cam = sun(); p.yaw = b.yaw = cam + (close ? 0.25 : 0.35);
    const line = await T.voice(o.id, o.who, o.text);
    m.phase = 'talk'; m.ui = { kind: 'lines', lines: [[o.who, o.text]], i: 0 };
    const d = close ? 0.62 : 2.6, y = close ? b.height * 0.9 : b.height * 0.7;
    S.cam([Math.sin(cam) * d, y, Math.cos(cam) * d], [0, y, 0], close ? 30 : 34, { dof: 0 });
    V.voiceDone = true; run(0.6); b.fig.wake(); b.fig.face.blink = 99;
    T.zero(); T.say({ ...line, text: o.text }, 0);
    run(o.t0);
    for (let i = 0; i < o.n; i++) { b.fig.face.blink = 99; grab(`${(o.t0 + i * o.dt).toFixed(2)}s ${b.fig.speech?.viseme || ''}`); run(o.dt); }
    V.voiceDone = false; V.voiceWho = null; V.line = ''; V.mood = 0; V.lips = null; V.speech = null;
  }

  const K = {
    lips: o => speak(o, true), act: o => speak(o, false),
    async gait(o) {
      const { p, b } = await arena(o.who); const cam = sun(), yaw = cam + o.yaw, dx = Math.sin(yaw), dz = Math.cos(yaw);
      p.yaw = b.yaw = yaw; p.x = -dx * o.speed; p.z = -dz * o.speed; p.vx = dx * o.speed; p.vz = dz * o.speed;
      T.camera(() => ({ pos: [p.x + Math.sin(cam) * 4.6, 1.1, p.z + Math.cos(cam) * 4.6], look: [p.x, 0.95, p.z], fov: 32, dof: 0 }));
      const go = dt => { p.x += p.vx * dt; p.z += p.vz * dt; };
      run(1, go);
      // how fast a planted foot slides
      let slide = 0, n = 0; const last = [new THREE.Vector3(), new THREE.Vector3()], q = new THREE.Vector3();
      for (let i = 0; i < 60; i++) {
        run(1 / 60, go); b.root.updateMatrixWorld(true);
        [17, 21].forEach((k, j) => { b.fig.bones[k].getWorldPosition(q); const g = b.fig.J[k][1] * (b.fig.look.scale || 1); if (i && q.y < g + 0.025 && last[j].y < g + 0.025) { slide += Math.hypot(q.x - last[j].x, q.z - last[j].z) * 60; n++; } last[j].copy(q); });
      }
      for (let i = 0; i < o.n; i++) { grab(`${b.fig.cur.name} x${b.fig.cur.speed.toFixed(2)}`); run(o.dt, go); }
      return { slide: +(slide / Math.max(1, n)).toFixed(2), planted: n };
    },
    async fight(o) {
      const { w, p, b } = await arena(o.who, { fight: true, weapon: o.weapon }); const cam = sun(); p.yaw = b.yaw = cam + 0.9;
      S.cam([Math.sin(cam) * 5.2, 1.4, Math.cos(cam) * 5.2], [0, 1.0, 0], 34, { dof: 0 }); run(0.6);
      const per = Math.floor(o.n / o.anims.length);
      for (const an of o.anims) {
        const heavy = an === 'heavy'; p.heavy = heavy; p.windup = heavy ? 0.26 : 0.08; p.dur = heavy ? 0.72 : 0.42; w.state(p, 'attack', an);
        const tick = dt => { p.stT += dt; if (p.st === 'attack' && p.stT > p.dur) w.state(p, 'idle'); };
        run(0.05, tick);
        for (let i = 0; i < per; i++) { grab(`${b.fig.cur.name} ${p.stT.toFixed(2)}`); run(o.dt, tick); }
      }
    },
    async talk(o) {
      await T.chapter(o.id, o.beat, { seed: 3 }); const m = T.m;
      T.until(() => m.phase === 'talk' || m.phase === 'play', 20); T.hold(true);
      const u = m.ui; if (u?.kind !== 'lines') throw new Error('no lines: ' + m.phase);
      const res = [];
      for (const i of o.lines) {
        u.i = Math.min(i, u.lines.length - 1); const [who, text] = u.lines[u.i];
        Object.assign(V, { line: text, mood: M.guessMood(text), miming: true, voiceDone: false });
        run(1.4); grab(`${i} ${who} ${V.cam.shot?.kind || ''}`); res.push(V.cam.shot?.kind || V.cam.shot?.key);
      }
      if (o.over) { const p = m.w.p; S.cam([p.x + 3, 7.5, p.z + 5], [p.x + Math.sin(p.yaw), 0.5, p.z + Math.cos(p.yaw)], 45, { dof: 0 }); run(0.1); grab('overhead'); T.camera(null); }
      Object.assign(V, { line: '', mood: 0, miming: false });
      return { shots: res.join(',') };
    },
  };
  window.MO = { async run([name, how, o]) { out.length = 0; const r = (await K[how](o)) || {}; return { r, frames: out.splice(0) }; } };
})();
