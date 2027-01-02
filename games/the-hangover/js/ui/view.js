// Mirrors the simulation into the 3D scene.
import * as THREE from '../../vendor/three.js';
import { createRenderer } from '../render/index.js';
import { createPeople } from '../people/index.js';
import { createProps } from '../props/index.js';
import { createPlayView } from '../play/view.js';
import { createBake } from '../bake/index.js';
import { subjectOf } from '../core/subject.js';
import { speakLips } from '../core/lips.js';
import { assets } from './assets.js';
import { MODELS } from '../core/registry.js';
import { INDEX } from './index-data.js';

export async function createView(canvas, o = {}) {
  const R = await createRenderer(canvas, { ...o, assets });
  const [people, props, bake] = await Promise.all([createPeople(R), createProps(R), createBake(R)]);
  const world = new THREE.Group(); world.name = 'live'; R.scene.add(world);
  const figs = new Map(), objs = new Map(), loops = new Map(), factories = {};
  let hooks = [], cuts = -1, grey = null;

  const V = {
    R, THREE, assets, people, props, bake, figs, subject: null, objs, root: world, place: null, g: null, faults: [], loads: 0,
    get q() { return R.q; },
    // A shared model registered by any act: models[name] = () => import(...).then(m => m.make)
    async model(name, p = {}) {
      if (!MODELS[name]) return null;
      factories[name] ||= await MODELS[name]();
      return factories[name](V, p);
    },
    item: id => props.item(id) || V.place?.api.item?.(id) || null,
    // Screen position of a world point in 0..1, or null behind the camera.
    project(p) { const v = new THREE.Vector3(p[0], p[1], p[2]).project(R.camera); return v.z > 1 || v.z < -1 ? null : [v.x * 0.5 + 0.5, 0.5 - v.y * 0.5]; },
  };
  const safe = (what, fn) => { try { return fn(); } catch (e) { if (!V.faults.includes(what)) { V.faults.push(what); console.error(what, e); } } };
  V.play = await createPlayView(V);

  V.prepare = async ch => {
    const seen = INDEX[ch.id] || {}, cast = [...new Set([...(ch.cast || []), ...(seen.cast || [])])];
    await Promise.all([people.load(cast, ch.clips || []), props.load([...new Set([...(ch.props || []), ...(seen.props || []), ...cast])]), R.loadSurfaces(ch.surfaces || [])]);
  };

  function greybox(def, root) {
    grey ||= { floor: new THREE.MeshStandardMaterial({ color: 0x777068, roughness: 0.9 }), wall: new THREE.MeshStandardMaterial({ color: 0xa39a8c, roughness: 0.9 }) };
    const b = def.bounds;
    if (def.floor !== null) { const f = new THREE.Mesh(new THREE.PlaneGeometry(b[3] - b[0], b[5] - b[2]), grey.floor); f.rotation.x = -Math.PI / 2; f.position.set((b[0] + b[3]) / 2, def.floor || 0, (b[2] + b[5]) / 2); f.receiveShadow = true; root.add(f); }
    for (const s of def.solids || []) {
      if (s.ghost) continue; let m;
      if (s.post) { const [x, y, z, r, h] = s.post; m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), grey.wall); m.position.set(x, y + h / 2, z); }
      else { const [x, y, z, sx, sy, sz] = s.box || s.ramp; m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), grey.wall); m.position.set(x, s.ramp ? y + sy / 2 : y, z); m.rotation.y = s.turn || 0; }
      m.castShadow = m.receiveShadow = true; root.add(m);
    }
  }
  function unload() {
    for (const f of figs.values()) { safe('figure', () => f.fig.dispose()); f.fig.root.removeFromParent(); } figs.clear();
    for (const b of objs.values()) dropObj(b); objs.clear();
    for (const l of loops.values()) l.stop(); loops.clear();
    if (V.place) { safe('dispose', () => V.place.api.dispose?.()); R.clear(V.place.root); V.place = null; }
  }
  // One place at a time, even when a game is dropped halfway through loading.
  let queue = Promise.resolve();
  const inTurn = fn => (queue = queue.catch(() => {}).then(fn));
  V.unload = () => inTurn(() => { unload(); R.trim(); people.trim(); props.trim(); bake.trim(); });
  V.load = (g, def) => inTurn(() => (g.state === 'idle' ? undefined : load(g, def)));

  async function load(g, def) {
    V.g = g; unload();
    if (V.loads++ > 0) { R.trim(); props.trim(); }
    const root = new THREE.Group(); root.name = def.id; root.userData.indoor = !!def.indoor;
    R.begin(def, root); R.setLook(g.lookId, g.lookOver, 0);
    let api = {};
    try {
      if (def.view) { const mod = await def.view(); api = (await mod.build({ V, R, THREE, root, def, variant: def.variant, g, q: R.q, assets, people, props })) || {}; }
      else greybox(def, root);
    } catch (e) { console.error(e); V.faults.push(`place ${def.id}: ${e.message}`); greybox(def, root); }
    V.place = { root, api, def };
    for (const t of g.things.values()) await bind(t);
    props.setPlace(def, g);
    try { await bake.prepare(def, root, g); } catch (e) { console.error(e); V.faults.push(`bake ${def.id}: ${e.message}`); }
    await R.end(def, root);
    R.setLook(g.lookId, g.lookOver, 0);
  }

  async function bind(t) {
    const api = V.place?.api || {}; let b = { t, obj: null };
    objs.set(t, b);
    let obj = api.things?.[t.id] || api.thing?.(t) || V.place?.root.getObjectByName('thing_' + t.id);
    if (!obj && MODELS[t.model]) obj = await V.model(t.model, { ...t.def, thing: t });
    if (!obj && t.def.glb) obj = await R.model(t.def.glb);
    if (obj) { b.obj = obj; b.own = !obj.parent; if (b.own) world.add(obj); obj.userData.setup?.(t); }
    else {
      b.h = props.create(t);
      if (b.h) { b.obj = b.h.root; world.add(b.obj); }
      else if (!api.bare && t.model !== 'none') {
        const m = new THREE.Mesh(new THREE.BoxGeometry(...t.size), new THREE.MeshStandardMaterial({ color: 0x8c7a66 })); m.position.y = t.size[1] / 2;
        b.obj = new THREE.Group(); b.obj.add(m); b.own = true; world.add(b.obj);
      }
    }
    if (t.gone) { dropObj(b); objs.delete(t); }
  }
  // Hand a thing over to loose physics: it tumbles, or breaks apart with `smash`.
  V.knock = (t, vel, o = {}) => {
    const b = objs.get(t); if (!b?.obj || b.loose || !props.debris) return;
    b.loose = true;
    if (o.smash && props.shatter) { props.shatter(b.obj, { vel, stuff: o.stuff || 'wood', life: 6 }); b.smashed = true; }
    else b.body = props.debris(b.obj, { vel, spin: o.spin, stuff: o.stuff || 'plastic', bounce: 0.45 });
  };
  function dropObj(b) { b.body?.remove?.(true); if (b.h) b.h.dispose(); else if (b.own && b.obj) { b.obj.userData.dispose?.(); b.obj.removeFromParent(); } }

  function figure(a) {
    let f = figs.get(a);
    if (f && f.look !== a.look && !f.fig.wear) { f.fig.dispose(); figs.delete(a); f = null; }
    if (!f) { const fig = a.creature ? props.creature(a) : people.create(a); f = { fig, held: {}, look: a.look, jumps: a.jumps }; world.add(fig.root); figs.set(a, f); }
    if (f.look !== a.look) { f.fig.wear(a.look); f.look = a.look; }
    return f;
  }

  function handle(e, g) {
    const api = V.place?.api || {};
    switch (e.type) {
      case 'clear': for (const h of hooks) safe('hook', () => h.end?.()); hooks = []; props.clear(); V.play.clear(); break;
      case 'look': R.setLook(e.id, e.over, e.sec); api.look?.(e.id, e.over); break;
      case 'effect': if (!api.effect?.(e.name, e.o)) props.burst(e.name, e.o); break;
      case 'loop': if (!e.o.audio) loops.set(e.id, props.loop(e.name, e.o)); break;
      case 'loopSet': loops.get(e.id)?.set(e.o); break;
      case 'loopStop': loops.get(e.id)?.stop(); loops.delete(e.id); break;
      case 'cue': api.cues?.[e.name]?.(e.arg, V); break;
      case 'view': { const r = e.fn(V, g); if (r) hooks.push(typeof r === 'function' ? { update: r } : r); break; }
    }
    api.event?.(e, g); V.play.event(e, g);
  }

  // What a figure can ask about its surroundings.
  const ctx = {
    g: null, camera: R.camera, ground: (x, y, z) => V.g.world.ground(x, y, z)?.y ?? y,
    subject: null, cut: false, view: V,
    fig: a => figs.get(a)?.fig || null,          // another actor's figure
    obj: t => objs.get(t)?.obj || null,          // the object drawn for a thing
    thing: t => objs.get(t)?.h || null,          // its props handle, for vehicles and shared models
    get set() { return V.place?.root || null; }, // the static place
    get line() { return V.g.line; },             // whoever is speaking now
  };
  V.frame = (g, events, dt, rdt = dt) => {
    V.g = ctx.g = g;
    for (const e of events) safe('event ' + e.type, () => handle(e, g));
    // camera
    const c = g.cam, cam = R.camera, k = R.settings.shake ?? 1, m = R.settings.motion ?? 1;
    cam.position.set(c.pos[0] + c.jolt[0] * k * m, c.pos[1] + c.jolt[1] * k * m, c.pos[2]);
    cam.lookAt(c.look[0], c.look[1], c.look[2]); cam.rotateZ(c.roll + c.jolt[2] * k);
    // keep enough width on tall screens
    const fov = cam.aspect < 1.2 ? Math.min(c.mode === 'chase' ? 80 : 75, c.fov * (1 + (1.2 - cam.aspect) * 0.75)) : c.fov;
    if (Math.abs(cam.fov - fov) > 1e-3) { cam.fov = fov; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const cut = c.cuts !== cuts; cuts = c.cuts;
    if (g.line) safe('lips', () => speakLips(g.line, g.lipSource));
    ctx.subject = V.subject = safe('subject', () => subjectOf(g)) || null; ctx.cut = cut;

    for (const [t, b] of objs) if (t.gone || g.things.get(t.id) !== t) { dropObj(b); objs.delete(t); }
    for (const t of g.things.values()) {
      const b = objs.get(t); if (!b) { if (V.place) bind(t).catch(e => console.error(e)); continue; }
      if (!b.obj) continue;
      b.obj.visible = t.visible && !b.smashed;
      if (b.loose) continue;
      if (!b.obj.userData.fixed) { b.obj.position.set(t.pos[0], t.pos[1], t.pos[2]); b.obj.rotation.set(t.pitch, t.heading, t.roll, 'YXZ'); }
      safe('thing ' + t.model, () => { b.h?.update(dt, t); b.obj.userData.update?.(dt, t); V.place?.api.onThing?.(t, b.obj, dt); });
    }
    const seen = new Set();
    const draw = a => {
      seen.add(a); const f = safe('create ' + a.who, () => figure(a)); if (!f) return;
      const r = f.fig.root; r.visible = a.visible && (!a.ride?.socket || a.ride.host.visible) && !(a === g.me && c.mode === 'chase' && c.cur < 0.6 && !c.subject);
      const pin = a.ride?.socket && figs.get(a.ride.host)?.fig;
      if (pin) { const s = pin.socket(a.ride.socket); if (r.parent !== s) s.add(r); r.position.set(0, 0, 0); r.rotation.set(0, a.ride.turn || 0, 0); }
      else { if (r.parent !== world) world.add(r); r.position.set(a.pos[0], a.pos[1], a.pos[2]); r.rotation.set(a.pitch, a.heading, a.roll, 'YXZ'); }
      for (const s of new Set([...Object.keys(f.held), ...Object.keys(a.hands)])) {
        if (f.held[s]?.id === a.hands[s]) continue;
        f.held[s]?.obj?.removeFromParent(); delete f.held[s];
        if (a.hands[s]) { const obj = V.item(a.hands[s]); f.held[s] = { id: a.hands[s], obj }; if (obj) (f.fig.attach ? f.fig.attach(s, obj) : f.fig.socket(s).add(obj)); }
      }
      if (f.jumps !== a.jumps) { f.jumps = a.jumps; f.fig.reset?.(); }
      if (r.visible) safe('animate', () => f.fig.update(dt, a, ctx));
    };
    for (const a of g.actors.values()) if (!a.ride?.socket) draw(a);
    for (const a of g.actors.values()) if (a.ride?.socket) draw(a);
    for (const a of g.guests.values()) draw(a);
    for (const [a, f] of figs) if (!seen.has(a)) { safe('figure', () => f.fig.dispose()); f.fig.root.removeFromParent(); figs.delete(a); }

    safe('place update', () => V.place?.api.update?.(dt, g, rdt));
    for (const h of hooks) safe('hook', () => h.update?.(dt, g));
    safe('play view', () => V.play.update(g, dt));
    safe('effects', () => props.update(dt, cam, g));
    if (V.skipDraw && (!cut || V.skipDraw === 'all')) { if (cut) cuts = -1; return; }
    R.render({ dt: rdt, simDt: dt, time: g.clock, fx: g.fx, focus: c.focus, blur: c.blur, cut, g, figs, subject: V.subject, still: !!V.still });
  };
  return V;
}
