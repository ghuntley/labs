// Adapters over the real actor code of the games, for the bridge demo and tools/anim/import.mjs.
// Each returns { actor, root, clips: { name: { dur, loop, speed, hit } }, pose(name, t), drive(dt, s) }.
// drive state: { x, z, yaw, speed, move: 'idle'|'walk'|'run'|'talk'|'fight'|'strike'|'kneel'|'lie'|'cheer', t }

const G = slug => {
  // some games fetch assets relative to the page
  if (typeof document !== 'undefined') { const b = document.querySelector('base') || document.head.appendChild(document.createElement('base')); b.href = `/games/${slug}/`; }
  return `/games/${slug}/js/`;
};

// The 26/27-bone library shared by several games: q per frame and bone, h in hip heights.
function libClips(LIB, hip, nb = LIB.NB || (LIB.names || LIB.bones).length) {
  const clips = {};
  for (const k in LIB.clips) { const c = LIB.clips[k]; clips[k] = { dur: c.d, loop: !!c.l, speed: c.v ? c.v * hip : 0, hit: c.h ?? c.hit ?? null }; }
  const at = (k, t) => {
    const c = LIB.clips[k], i = Math.max(0, Math.min(c.n - 1, Math.round((t / c.d) * (c.n - 1))));
    return { q: LIB.q.subarray((c.o + i) * nb * 4, (c.o + i + 1) * nb * 4), h: LIB.h.subarray((c.o + i) * 3, (c.o + i) * 3 + 3) };
  };
  return { clips, at, nb };
}
function apply(bones, f, hip, z0 = 0) {
  for (let i = 0; i < f.q.length / 4; i++) bones[i].quaternion.fromArray(f.q, i * 4).normalize();
  bones[0].position.set(f.h[0] * hip, f.h[1] * hip, f.h[2] * hip + z0);
}
const place = (root, s) => { root.position.set(s.x || 0, 0, s.z || 0); root.rotation.y = s.yaw || 0; };

export const HOSTS = {
  async 'red-rising'(who = 'cassius') {
    const M = await import(G('red-rising') + 'gfx/actors.js'), K = await import(G('red-rising') + 'gfx/kit.js');
    const def = await M.loadBody(who), a = new M.Figure(def); a.t = 0; a.phase = 0;
    const L = libClips(M.LIB, def.leg);
    const sword = K.instance(await K.model('sword'));
    a.attach('handR', sword, -0.08, -0.02, 0.02); sword.rotation.x = Math.PI / 2;
    return { actor: a, root: a.root, clips: L.clips, prop: sword, pose: (n, t) => apply(a.bones, L.at(n, t), def.leg, def.J[2]),
      drive(dt, s) {
        place(a.root, s); sword.visible = s.move === 'fight' || s.move === 'strike';
        const o = { speed: s.speed || 0 };
        if (s.move === 'talk') Object.assign(o, { talk: true, emo: 'fierce' });
        if (s.move === 'fight') o.combat = true;
        if (s.move === 'strike') Object.assign(o, { act: 'strike', actT: s.t, combat: true });
        if (s.move === 'kneel') o.pose = 'kneel';
        if (s.move === 'lie') o.pose = 'lie';
        if (s.move === 'cheer') Object.assign(o, { pose: 'chop' });
        a.update(dt, o);
      } };
  },
  async 'wrinkle-in-time'(who = 'father') {
    const M = await import(G('wrinkle-in-time') + 'gfx/actors.js'), A = await import(G('wrinkle-in-time') + 'anim.js');
    const lib = await M.loadClips(), def = await M.loadBody(who), a = new M.Figure(def, { seed: 0.5 });
    const gait = { walk: 1.45, march: 1.4, jog: 3.6, run: 6.2 }, clips = {}, P = new A.Pose();
    for (const k in lib.clips) clips[k] = { dur: lib.clips[k].dur, loop: !!lib.clips[k].loop, speed: (gait[k] || 0) * a.hip, hit: null };
    return { actor: a, root: a.root, clips,
      pose(n, t) { lib.sample(n, t, P); apply(a.map, { q: P.q, h: P.root }, a.hip, def.J[2]); },
      drive(dt, s) {
        place(a.root, s);
        const pose = { kneel: 'bow', lie: 'lie', cheer: 'cheer', fight: 'brace', strike: 'pull' }[s.move];
        a.update(dt, { speed: s.speed || 0, talk: s.move === 'talk', pose });
      } };
  },
  async 'howling-dark'(who = 'hadrian') { return upperHost('howling-dark', who, { kneel: 'kneel', cheer: 'hail' }); },
  async antimemetics(who = 'adam') { return upperHost('antimemetics', who, { lie: 'lie', cheer: 'puppet' }); },
  async recursion(who = 'barry') {
    const M = await import(G('recursion') + 'gfx/actors.js');
    await M.loadClips(); const def = await M.loadBody(who), a = new M.Figure(def); a.t = 0; a.phase = 0;
    const L = libClips(M.LIB, def.leg);
    return { actor: a, root: a.root, clips: L.clips, pose: (n, t) => apply(a.bones, L.at(n, t), def.leg, def.J[2]),
      drive(dt, s) {
        a.update(dt, { x: s.x || 0, z: s.z || 0, yaw: s.yaw || 0, speed: s.speed || 0, talk: s.move === 'talk',
          pose: { kneel: 'crouch', lie: 'lie', cheer: 'float' }[s.move], phone: s.move === 'fight', st: s.move === 'strike' ? 'hurt' : 'move', stT: s.t });
      } };
  },
  async 'the-martian'(who = 'watney') {
    const M = await import(G('the-martian') + 'gfx/actor.js');
    const R = await M.loadRig(), a = await M.Actor.create(who), clips = {};
    for (const k in R.clips) { const c = R.clips[k]; clips[k] = { dur: c.dur, loop: c.loop ?? true, speed: c.speed ? c.speed * (a.B.leg / c.leg) : 0, hit: null }; }
    const pick = re => Object.keys(clips).map(k => k.replace(/^[mf]_/, '')).find(k => re.test(k)) || 'idle';
    const names = { kneel: pick(/kneel|crouch|work|sit/), lie: pick(/lie|sleep/), cheer: pick(/cheer|wave|shrug/), fight: pick(/work|type/), strike: pick(/pick|reach|interact/), talk: pick(/talk/) };
    return { actor: a, root: a.root, clips, plain: true,
      pose(n, t) { const c = R.clips[n]; a.sample({ c, t: Math.min(t, (c.n - 1) / c.fps) }, a.pose, a.bones[0].position); for (let i = 0; i < a.nb; i++) a.bones[i].quaternion.fromArray(a.pose, i * 4); },
      drive(dt, s) { place(a.root, s); if (names[s.move]) { a.play(names[s.move], 0.2, 0); a.rate = 1; } else a.loco(s.speed || 0); a.talk = s.move === 'talk'; a.update(dt); } };
  },
  async 'children-of-men'(who = 'carl') {
    const M = await import(G('children-of-men') + 'gfx/actor.js'), S = await import(G('children-of-men') + 'gfx/assets.js');
    const a = await M.makeActor(who), an = await S.pack('anims.bin'), clips = {}, nt = an.tracks.length;
    for (const k in an.clips) { const c = an.clips[k]; clips[k] = { dur: (c.loop ? c.n : Math.max(1, c.n - 1)) / c.fps, loop: !!c.loop, speed: (c.speed || 0) * a.hip, hit: null }; }
    return { actor: a, root: a.root, clips, plain: true,
      pose(n, t) {
        const c = an.clips[n], f = c.s + Math.max(0, Math.min(c.n - 1, Math.round(t * c.fps)));
        for (let i = 0; i < nt; i++) { const o = (f * nt + i) * 4, r = an.v.rot; a.bones[i].quaternion.set(r[o] / 32767, r[o + 1] / 32767, r[o + 2] / 32767, r[o + 3] / 32767).normalize(); }
        a.bones[0].position.set(an.v.root[f * 3] / 8000 * a.hip, an.v.root[f * 3 + 1] / 8000 * a.hip, an.v.root[f * 3 + 2] / 8000 * a.hip);
      },
      drive(dt, s) {
        place(a.root, s);
        const n = { talk: 'talk', kneel: 'pray', lie: 'lie', cheer: 'raise', fight: 'aim', strike: 'throw' }[s.move];
        if (n) a.play(n, 0.2); else { a.move(0.2); a.speed = s.speed || 0; }
        a.update(dt);
      } };
  },
  async eisenhorn(who = 'm1') {
    const M = await import(G('eisenhorn') + 'gfx/actor.js');
    await M.loadLib(); const look = { body: who, weapon: 'sword' }, a = new M.Actor(look, await M.loadLook(look)); a.t = 0; a.phase = 0;
    const L = libClips(M.LIB, a.leg);
    return { actor: a, root: a.root, clips: L.clips, prop: a.held.main?.mesh,
      pose(n, t) { const f = L.at(n, t); a.cur.q.set(f.q); a.cur.h.set(f.h); a.solve(0, {}); if (a.held.main) a.held.main.mesh.visible = false; },
      drive(dt, s) {
        a.update(dt, { x: s.x || 0, z: s.z || 0, yaw: s.yaw || 0, speed: s.speed || 0, talk: s.move === 'talk', combat: s.move === 'fight' || s.move === 'strike',
          st: { kneel: 'kneel', lie: 'dead', cheer: 'channel', strike: 'strike' }[s.move] || 'move', stT: s.t || 0, act: 0 });
      } };
  },
};

async function upperHost(slug, who, poses) {
  const M = await import(G(slug) + 'gfx/actors.js');
  const def = await M.loadBody(who), a = new M.Actor(who, { seed: 0.5 });
  const L = libClips(M.LIB, def.leg), names = Object.keys(L.clips);
  const strike = names.find(n => L.clips[n].hit) || names.find(n => !L.clips[n].loop);
  const by = { kneel: names.find(n => /kneel|crouch/.test(n)), lie: names.find(n => /death|die|knock/.test(n)), fight: names.find(n => /guard|sword|aim|combat/.test(n)), cheer: names.find(n => /cheer|wave|cast|shrug/.test(n)), strike };
  let last = '';
  return { actor: a, root: a.root, clips: L.clips, pose: (n, t) => apply(a.bones, L.at(n, t), def.leg),
    drive(dt, s) {
      place(a.root, s); a.speed = s.speed || 0; a.talkT = s.move === 'talk' ? 1 : 0;
      if (s.move !== last) { last = s.move; a.stop(); a.setPose(poses[s.move] || null); if (!poses[s.move] && by[s.move]) a.play(by[s.move], { hold: true }); }
      a.update(dt);
    } };
}
