// Cast bench. ?set=demo&mods=cast&scene=./cast.js[&who=a,b][&spot=shotName][&at=x,y,z,yaw][&studio=1]
// Shot names: <who>.<view>[.<clip>][.<mood>][.<t>]   e.g. tantivy.face, bloat.body.sit, osbie.talk.talk.joy.1.2
// views: face, front, side, back, eyes, mouth, bust, talk, body, full, hand. `row` shows everyone in `who`.
// `crowd.<kind>` shows a crowd.
import * as THREE from '/games/gravitys-rainbow/js/gfx/three.js';
import * as TUNE from '/games/gravitys-rainbow/js/cast/tuning.js';

const q = new URLSearchParams(location.search);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function studio(E) {
  const root = new THREE.Group();
  const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48), new THREE.MeshStandardNodeMaterial({ color: 0x4a4744, roughness: 0.85 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; root.add(floor);
  root.add(new THREE.HemisphereLight(0xd8e0f0, 0x50443a, 1.1));
  const L = new THREE.DirectionalLight(0xfff0e0, 2.6); L.position.set(2.2, 3.4, 2.6);
  if (E.q.shadow) { L.castShadow = true; L.shadow.mapSize.setScalar(2048); Object.assign(L.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 12 }); L.shadow.bias = -0.0004; L.shadow.normalBias = 0.01; L.shadow.radius = 3; }
  L.target.position.set(0, 1, 0); root.add(L, L.target);
  const rim = new THREE.DirectionalLight(0xc8d8ff, 1.2); rim.position.set(-2.5, 2.5, -2.5); root.add(rim);
  const set = { id: 'studio', root, meta: {}, layout: { marks: {} }, shots: {}, look: { background: [0.12, 0.12, 0.13] }, tags: {}, world: null, figures: new Set(), show() {}, update() {}, event() {}, dispose() { root.removeFromParent(); },
    attach(o) { o.traverse(m => { if (m.isMesh) { m.castShadow = !!E.q.shadow && !m.material.transparent; m.receiveShadow = true; } }); const u = () => {}; u.detach = () => {}; return u; } };
  E.useSet(set); return set;
}

// view: [angle, distance, fov, aim below the head, or absolute height]
const VIEWS = {
  face: [0.45, 1.1, 20, 0.03], front: [0, 1.1, 20, 0.03], side: [1.5, 1.1, 20, 0.03], back: [2.6, 1.2, 22, 0.03],
  eyes: [0.2, 0.6, 9, -0.01], mouth: [0.25, 0.6, 10, 0.075],
  bust: [0.4, 1.8, 28, 0.22], talk: [0.35, 1.7, 28, 0.12], wide: [0.35, 2.4, 34, 0.2],
  body: [0.45, 4.2, 30, 0, 0.92], full: [0, 4.2, 30, 0, 0.92], rear: [2.7, 4.2, 30, 0, 0.92], flank: [1.57, 4.2, 30, 0, 0.92],
  hand: [0.6, 0.7, 22, 0],
};

export default async H => {
  const E = H.engine, cast = E.services.cast;
  window.TUNE = TUNE;
  if (q.get('tune')) for (const kv of q.get('tune').split(',')) { const [k, v] = kv.split(':'); const [g, n] = k.split('.'); TUNE[g][n] = +v; }
  const set = H.set || (H.set = studio(E));
  for (const k in H.shots) delete H.shots[k];
  let at = V(0, 0, 0), yaw = 0;
  if (q.get('at')) { const a = q.get('at').split(',').map(Number); at.set(a[0], a[1], a[2]); yaw = a[3] || 0; }
  else if (q.get('mark') && set.layout?.marks?.[q.get('mark')]) { const a = set.layout.marks[q.get('mark')]; at.set(a[0], a[1], a[2]); yaw = a[3] || 0; }
  else if (Object.keys(set.shots || {}).length) {
    const s = set.shots[q.get('spot')] || Object.values(set.shots)[0], c = V(...s.pos), f = V(...s.at).sub(c).setY(0).normalize();
    at = c.clone().addScaledVector(f, +(q.get('ahead') || 2.6)).setY(0); yaw = Math.atan2(-f.x, -f.z) + +(q.get('turn') || 0);
  }
  const who = (q.get('who') || 'tantivy').split(',');
  const list = who[0] === 'all' ? cast.ids : who;
  let lines = [];
  try { lines = (await (await fetch('/tests/gravitys-rainbow/voice/lines.jsonl')).text()).trim().split('\n').map(l => JSON.parse(l)); } catch { /* text only */ }
  await cast.load(list);

  const actors = new Map(); let crowd = null, frozen = false;
  const get = async id => {
    const [name, seed] = id.split('_');
    if (!actors.has(id)) { await cast.load([name]); const a = cast.create(name, { seed: +(seed || 1), lod: q.has('lod') ? +q.get('lod') : undefined, color: q.get('color') ? +('0x' + q.get('color')) : undefined }); await a.loaded; actors.set(id, a.real || a); }
    return actors.get(id);
  };
  const cam = (pos, to, fov, ap = 0) => { E.camera.position.copy(pos); E.camera.fov = fov; E.camera.updateProjectionMatrix(); E.camera.lookAt(to); E.camera.updateMatrixWorld(); E.fx.focus.value = pos.distanceTo(to); E.fx.aperture.value = ap; if (E.post) E.post.reset = true; };
  const run = (a, sec) => { for (let i = 0; i < Math.round(sec * 30); i++) a.update(1 / 30); };
  const side = V(Math.cos(yaw), 0, -Math.sin(yaw)), fwd = V(Math.sin(yaw), 0, Math.cos(yaw));
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.45, 20), new THREE.MeshStandardNodeMaterial({ color: 0x4a3424, roughness: 0.6 })); seat.visible = false; E.scene.add(seat); set.attach(seat, { person: false });

  const clear = () => { for (const a of actors.values()) a.root.visible = false; if (crowd) { crowd.dispose(); crowd = null; } seat.visible = false; };

  async function shoot(name) {
    clear();
    const [id, view = 'face', clip = 'idle', mood = '', t1 = '', t2 = ''] = name.split('.');
    const t = t1 === '' ? null : +(t2 ? `${t1}.${t2}` : t1);
    if (id === 'crowd') {
      const n = +(clip === 'idle' ? 24 : clip), c = at.clone().addScaledVector(fwd, -6);
      const d = { kind: view, count: n, seed: 3, area: [c.x - 6, c.z - 6, c.x + 6, c.z + 6] };
      if (view === 'theatre') d.seats = Array.from({ length: n }, (_, i) => { const p = c.clone().addScaledVector(side, ((i % 8) - 3.5) * 0.6).addScaledVector(fwd, -Math.floor(i / 8) * 1.0); return [p.x, 0, p.z, yaw]; });
      if (view === 'line') {
        await cast.ctx.crowds.load(); const all = Object.keys(cast.ctx.crowds.D.v), from = +(mood || 0);
        crowd = { root: new THREE.Group(), list: [], update(dt) { for (const c of this.list) c.update(dt); }, dispose() { for (const c of this.list) c.dispose(); } };
        all.slice(from, from + 5).forEach((v, i) => { const p = c.clone().addScaledVector(side, (i - 2) * 0.9); crowd.list.push(cast.crowd({ kind: clip === 'idle' ? 'london' : clip, variants: [v], count: 1, seed: 5 + i, area: [p.x, p.z, p.x + 0.01, p.z + 0.01], stand: 1, face: [p.x + fwd.x * 5 + side.x * 2, p.z + fwd.z * 5 + side.z * 2] })); });
        for (let i = 0; i < 10; i++) crowd.update(1 / 30);
        cam(c.clone().addScaledVector(fwd, 5.5).setY(1.3), c.clone().setY(0.95), 30); frozen = true; return;
      }
      crowd = cast.crowd(d); if (!crowd.root.parent) E.scene.add(crowd.root); await crowd.ready;
      for (let i = 0; i < 60; i++) crowd.update(1 / 30);
      cam(c.clone().addScaledVector(fwd, mood ? +mood : 8).setY(1.7), c.clone().setY(1.1), 50); frozen = true; return;
    }
    if (id === 'row') {
      const n = list.length, gap = +(q.get('gap') || 0.85), [ang, , fov, drop, abs] = VIEWS[view] || VIEWS.body;
      const as = []; for (const w of list) as.push(await get(w));
      as.forEach((a, i) => { const p = at.clone().addScaledVector(side, (i - (n - 1) / 2) * gap); a.root.visible = true; a.play(clip, { fade: 0 }); a.place(p.x, p.y, p.z, yaw - ang * 0.6); a.snap?.(); run(a, t ?? 1); });
      const w = n * gap + 0.6, half = Math.tan(fov * Math.PI / 360) * E.camera.aspect, d = Math.max(w / 2 / half, abs ? 1.1 / Math.tan(fov * Math.PI / 360) : 1);
      const to = at.clone(); to.y += abs ?? 1.62 - drop; cam(to.clone().addScaledVector(fwd, d).setY(to.y + 0.05), to, fov); frozen = true; return;
    }
    const a = await get(id);
    a.root.visible = true; a.stop(); a.lookAt(null); a.move(0); a.mood(null); a.perf?.pose(null);
    a.clip = ''; a.fresh = true; a.place(at.x, at.y, at.z, yaw); a.play(clip, { fade: 0, loop: true }); a.snap?.();
    if (/sit/.test(clip)) { seat.visible = true; seat.position.copy(at).addScaledVector(fwd, -0.05).setY(at.y + 0.225); }
    const [ang, d, fov, drop, abs] = VIEWS[view] || VIEWS.face;
    const dir = V(Math.sin(yaw + ang), 0, Math.cos(yaw + ang));
    cam(at.clone().addScaledVector(dir, d).setY(at.y + 1.6), at.clone().setY(at.y + 1.6), fov);
    if (a.perf) { a.perf.nextBlink = 99; a.perf.blinkRate = 0; a.perf.blinkT = -1; }
    const speaking = clip === 'talk' || clip === 'sittalk' || clip === 'sing' || clip === 'argue' || q.has('say');
    if (mood && mood !== '-') a.perf?.setMood(mood, +(q.get('k') || 0.9), { snap: true });
    if (speaking) {
      const L = lines.find(l => l.speaker === id && (!mood || l.direction === mood) && l.duration > 3) || lines.find(l => l.speaker === id && l.duration > 3) || lines[0];
      a.say({ id: q.has('text') ? 'none' : L?.id, text: L?.text || 'Well, I suppose we had better get on with it.', mood: mood || L?.direction, duration: L?.duration || 4 });
    }
    if (!abs && !/look|read|smoke/.test(clip) && !q.has('nolook')) a.lookAt(E.camera.position.clone());
    run(a, t ?? (speaking ? 1.3 : 1.0));
    if (q.get('pose') && a.perf) { a.perf.pose(Object.fromEntries(q.get('pose').split(',').map(s => { const [k, v] = s.split(':'); return [k, +v]; }))); run(a, 0.1); }
    const frame = () => {
      let to;
      if (abs) to = at.clone().setY(at.y + abs * (/sit/.test(clip) ? 0.75 : 1));
      else if (view === 'hand') to = a.bones.middle1R.getWorldPosition(V(0, 0, 0));
      else { to = a.headPos(); to.y -= drop; }
      cam(to.clone().addScaledVector(dir, d).setY(to.y + (abs ? 0.3 : 0.02)), to, fov, +(q.get('ap') || 0));
    };
    frame(); run(a, 0.5 * (t == null ? 1 : 0)); frame();
    if (a.lightSnap !== undefined) a.lightSnap = true;
    frozen = !q.has('live');
    window.A = a;
  }

  const shots = {};
  const def = q.get('views') || 'face';
  for (const w of list) for (const v of def.split(',')) shots[`${w}.${v}`] = () => shoot(`${w}.${v}`);
  // any other name is built on demand
  const proxy = new Proxy(shots, { get: (o, k) => o[k] || (typeof k === 'string' && k.includes('.') ? () => shoot(k) : undefined) });
  H.shots = proxy;
  window.shoot = shoot;
  return { shots, update(dt) { if (frozen) return; for (const a of actors.values()) if (a.root.visible) a.update(dt); crowd?.update(dt); } };
};
