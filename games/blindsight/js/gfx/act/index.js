// Performance: motion, lip sync, facial acting, staging and conversation cameras.
// Owned by `act`. See tests/blindsight/CONTRACT.md.
import * as THREE from '../three.js';
import { addSystem, guard } from '../core/hub.js';
import { pack, release } from '../assets.js';
import { dist2, wrap } from '../../util.js';
import { CREATURE } from '../../cast.js';
import { A } from './tuning.js';
import { Library } from './clips.js';
import { Speech } from './speech.js';
import { Actor } from './actor.js';
import { Director } from './director.js';
import { Probe } from './probe.js';
import { registerLegacy } from './legacy.js';

// Circumstances of particular scenes.
const SCENE = {
  crypt: { '*': { cold: true }, bates: { cold: true, play: true } },
  galley: { bates: { play: true } },
  checkup: { ike: { work: true } },
  night: { robert: { work: true } },
  pidgin: { robert: { work: true } },
};
// Scenes in which nobody has leisure for idle business.
const ALARM = new Set(['yard', 'first', 'sixth', 'nexus', 'chase', 'hunted', 'seizure', 'boarded', 'crippled']);
const LOUD = new Set(['boom', 'slam', 'thud', 'alarm', 'zap', 'stab', 'static']);
const STARTLE = new Set(['jolt', 'reveal', 'flash', 'swarm', 'laser', 'zap', 'ghost']);

export async function install(hub, reg) {
  let lib = null, loading = null, probe = null, probeFor = null;
  const actors = new Set();
  const view = () => hub.view;
  const ctx = {
    get lib() { return lib; },
    speech: new Speech(pack, release),
    off: hub.params.has('nodirect'),
    probe() {
      const v = view(); if (!v?.sc?.root) return null;
      if (probeFor !== v.sc.root) { probeFor = v.sc.root; probe = new Probe(v.sc.root, v.L); }
      return probe;
    },
    root: () => view()?.root,
    groundAt: (x, z) => view().L.ground(x, z),
    voiced: S => view()?.voice?.line === S.line,
    // the recording has ended or has not begun
    muted: (S, s) => s.mouth === 0 && view() && !view().voice && !hub.fixed,
    // whoever looks at Siri looks into the lens
    viewer: () => { const v = view(); return v && !v.cine && v.g ? v.R.cam.position : null; },
    sceneFor: (a, s) => { const g = view()?.g, sc = g && s.actor && SCENE[g.scene.id]; return sc ? sc[a.person] || sc['*'] || null : null; },
    alarm(a) {
      const v = view(), g = v?.g; if (!g) return 0;
      if (ALARM.has(g.scene.id) || v.L.lookName === 'alarm' || g.o?.hurt) return 1;
      return g.game && (g.game.kind === 'guard' || g.game.kind === 'blind' || (g.game.kind === 'dive' && v.L.float)) ? 0.8 : 0;
    },
    idleGaze(a, s) {
      const v = view(), g = v?.g; if (!g || g.talk || g.game || a.scene?.work) return null;
      const d = dist2(s.actor, g.p); if (d > 6) return null;
      const rel = Math.abs(wrap(Math.atan2(g.p.x - s.actor.x, g.p.z - s.actor.z) - s.actor.yaw));
      // people notice Siri approaching, and now and then look away again
      if (rel > 1.9 || (d > 2.5 && Math.sin(a.t * 0.4 + a.ns) < -0.3)) return null;
      return v.R.cam.position;
    },
    tableAt(a, s) {
      const v = view(), P = ctx.probe(); if (!v || !P || a.b.root.parent !== v.root) return null;
      const r = a.b.root, sc = a.b.scale || 1, seat = s.seat ?? 0.46, yaw = r.rotation.y, fx = Math.sin(yaw), fz = Math.cos(yaw);
      for (let d = 0.25; d <= A.tableReachM; d += 0.05) {
        const x = r.position.x + fx * d, z = r.position.z + fz * d, y = P.below(x, r.position.y + seat + 0.6, z, 0.6);
        if (y === null) continue;
        const h = y - r.position.y - seat;
        if (h < 0.12 || h > 0.45) continue;
        const y2 = P.below(x + fx * 0.15, r.position.y + seat + 0.6, z + fz * 0.15, 0.6);
        if (y2 === null || Math.abs(y2 - y) > 0.06) continue;
        return d > 0.62 ? null : { y: (y2 - r.position.y) / sc, d: d / sc };
      }
      return null;
    },
    reachFor(a, s) {
      const g = view()?.g; if (!g || !s.actor) return null;
      let best = null, bd = 2.2;
      for (const o of g.actors) { if (o === s.actor || o === g.p || o.hidden || CREATURE.has(o.model)) continue; const d = dist2(o, s.actor); if (d < bd) { bd = d; best = o; } }
      if (!best) return null;
      const f = view().figs.get(best.id); if (!f?.bone) return null;
      const l = (f.bone('faL') || f.bone('foreArmL'))?.getWorldPosition(_v), r = (f.bone('faR') || f.bone('foreArmR'))?.getWorldPosition(_w);
      if (!l || !r) return null;
      const me = a.b.root.position; return l.distanceTo(me) < r.distanceTo(me) ? l : r;
    },
  };
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  const director = new Director(ctx);
  const load = () => (loading ||= pack('act/motion.bin').then(pk => { lib = new Library(pk); return lib; }).catch(e => { loading = null; console.error('[act] motion', e); return null; }));

  function attach(body, o = {}) {
    if (!lib || hub.level === 0) return false;
    const a = guard('act.attach', () => new Actor(body, o, ctx)); if (!a) return false;
    actors.add(a); body.actor = a; body.trackEyes = true;
    let dead = false;
    body.on('anim', (dt, b, s) => {
      if (dead) return;
      try { a.update(dt, s); } catch (e) { dead = true; guard('act.update', () => { throw e; }); b.trackEyes = false; }
    });
    body.on('face', () => {}); // tells cast that the face is driven here
    body.onAct = c => a.act(c);
    const prev = body.onDispose; body.onDispose = () => { a.dispose(); actors.delete(a); prev?.(); };
    return true;
  }

  if (!hub.params.has('nolegacy')) registerLegacy(reg);

  addSystem({
    async preload(g) {
      if (hub.level === 0) return;
      const humans = g.scene.cast.some(c => !CREATURE.has(c.model)) || g.homeL.crowd.length;
      await Promise.all([humans || g.scene.opt?.holo ? load() : null, ctx.speech.use(g.scene.ch?.n)]);
    },
    setup(v) { director.reset(); director.shown = null; if (probeFor !== v.sc.root) { probe = null; probeFor = null; } },
    teardown() { director.reset(); },
    clear() { probe = null; probeFor = null; },
    update(dt, t, v, g) {
      director.tick(v, g);
      for (const f of v.figs.values()) if (f.actor && f.blob && f.actor.offset.lengthSq() > 0) { f.blob.position.x += f.actor.offset.x; f.blob.position.z += f.actor.offset.z; }
    },
    event(v, g, e) {
      const of = id => v.figs.get(id)?.actor;
      if (e.type === 'sfx') {
        if (e.n === 'bounce') of('bates')?.bounce(5);
        else if (e.n === 'catch') { of('sarasti')?.act('catch'); for (const a of actors) if (a.person !== 'sarasti') a.startle(0.5); }
        else if (LOUD.has(e.n)) for (const a of actors) a.startle(e.n === 'static' ? 0.3 : e.n === 'thud' ? 0.5 : 0.8);
      } else if (e.type === 'fx' && STARTLE.has(e.n)) for (const a of actors) a.startle(0.7);
      else if (e.type === 'act' && e.clip === 'punch') for (const a of actors) if (a.person === 'kpag') { a.startle(1); }
    },
  });

  return {
    load: () => load(), attach, direct: (v, g, gaze, pos, dt) => director.direct(v, g, gaze, pos, dt),
    speech: ctx.speech, actors, director, ctx, tuning: A, get lib() { return lib; },
  };
}
