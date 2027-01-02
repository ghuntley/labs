// Scripted animation demo: locomotion, a conversation and a sword exchange.
// harness/index.html?scene=./anim.js[&part=loco|talk|fight|crowd][&cast=base_m,base_f]
import { install } from '../runtime/anim/index.js';
import { body, useCast } from './anim-body.js';
import { stage, prop, chair } from './anim-stage.js';

export const PARTS = { loco: 9, talk: 10, fight: 9, crowd: 5 };

export default async (engine, P, { THREE }) => {
  const st = stage(engine);
  const anim = await install(engine, { packs: [P.get('pack') || 'anim/clips.bin'] });
  let ids = ['m1', 'f1', 'm2', 'c1'];
  if (P.get('cast')) { ids = P.get('cast').split(','); await useCast(engine, ids); }
  const figs = [];
  for (const [i, id] of ids.entries()) { const f = await body(id); engine.scene.add(f.root); f.a = anim.animator(f, { seed: 'demo' + i, fidget: false, lod: 0 }); figs.push(f); }
  const [A, Bf, C, D] = [figs[0], figs[1] || figs[0], figs[2] || figs[0], figs[3]];
  const seat = chair(); engine.scene.add(seat);
  const cam = engine.camera; cam.fov = 38; cam.near = 0.1; cam.updateProjectionMatrix();
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // a low step to show foot placement
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 1.2), new THREE.MeshStandardMaterial({ color: 0x77716a, roughness: 0.8 }));
  step.castShadow = step.receiveShadow = true; engine.scene.add(step);

  const order = P.get('part') ? P.get('part').split(',') : ['loco', 'talk', 'fight'];
  let part = -1, t = 0, cues = [], tick = null, crowd = null, label = '', dropped = null;

  const put = (f, x, z, yaw = 0) => {
    const a = f.a; a.stop(0); a.hold(null); a.lookAt(null); a.aim(null); a.reach('auto', null, { fade: 0 }); a.reach('L', null, { fade: 0 }); a.reach('R', null, { fade: 0 });
    a.play(null, { shift: false }); a.move(0); a.setGround(null); a.setGait(null); f.intent = {}; f.look = null;
    f.root.position.set(x, 0, z); f.root.rotation.set(0, yaw, 0); f.root.visible = true; a.reset();
  };
  const at = (time, fn) => cues.push([time, fn]);
  const look = (pos, tgt) => { cam.position.copy(pos); cam.lookAt(tgt); st.follow(V(tgt.x, 0, tgt.z)); };
  const walk = (f, dt) => { const a = f.a, v = a.speedT, d = a.dirT + f.root.rotation.y; f.root.position.x += Math.sin(d) * v * dt; f.root.position.z += Math.cos(d) * v * dt; };
  const ramp = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

  const scenes = {
    loco() {
      label = 'locomotion';
      const speed = t => (t < 0.4 ? 0 : t < 2.4 ? 1.4 * ramp(t, 0.4, 0.9) : t < 5.2 ? 1.4 + 3.2 * ramp(t, 2.4, 3.4) : 4.6 * (1 - ramp(t, 5.2, 6.4)));
      const kid = t => speed(t);
      const dist = f => { let d = 0; for (let x = 0; x < 9; x += 0.01) d += f(x) * 0.01; return d; };
      put(A, 0, -dist(speed), 0); put(Bf, -1.5, 0.8, 0);
      if (D) put(D, 1.1, -1.5 - dist(kid), 0);
      // stand astride the edge of the step
      step.visible = true; step.position.set(-2.1, 0.08, 0.8);
      Bf.a.setGround((x, z) => (Math.abs(x - step.position.x) < 0.6 && Math.abs(z - step.position.z) < 0.6 ? 0.16 : 0)); Bf.a.reset();
      Bf.root.rotation.y = 2.2; Bf.a.reset();
      Bf.a.lookAt(A);
      at(3.6, () => Bf.a.act('wave')); at(5.0, () => A.a.lookAt(Bf));
      at(7.0, () => A.a.face(Bf)); at(7.2, () => Bf.a.face(A));
      tick = (dt, t) => {
        A.a.move(speed(t)); walk(A, dt);
        if (D) { D.a.move(kid(t)); walk(D, dt); }
        const z = A.root.position.z;
        const e = ramp(t, 5, 7.5); look(V(4.6 - t * 0.15, 1.5, z + 1.6 + e * 2.4), V(0.3 - e * 1.0, 0.9, z - 0.7));
      };
    },
    talk() {
      label = 'conversation';
      put(A, -0.75, 0, 1.05); put(Bf, 0.75, 0, -1.05); put(C, 0.1, -1.5, 0);
      seat.visible = true; seat.position.set(0.1, 0, -1.5); C.a.play('sit', { shift: false });
      A.a.lookAt(Bf); Bf.a.lookAt(A); C.a.lookAt(A);
      const say = (f, mood, e = 0.6) => { for (const o of [A, Bf, C]) Object.assign(o.intent, { speaking: o === f, listening: o !== f }); Object.assign(f.intent, { mood, moodK: 0.8, energy: e }); for (const o of [A, Bf, C]) if (o !== f) o.a.lookAt(f); f.a.lookAt(f === A ? Bf : A); };
      let gid = 0; const g = (f, name) => { f.intent.gesture = { name, id: ++gid, k: 1 }; };
      A.intent.beatId = Bf.intent.beatId = 0;
      say(A, 'warm', 0.6); Bf.intent.mood = 'warm';
      at(1.0, () => g(A, 'explain')); at(2.2, () => g(Bf, 'nod'));
      at(3.0, () => { say(Bf, 'amused', 0.7); g(Bf, 'shrug'); });
      at(5.2, () => { say(A, 'angry', 0.9); Bf.intent.mood = 'afraid'; g(A, 'point'); });
      at(7.4, () => { say(Bf, 'sad', 0.4); A.intent.mood = 'neutral'; g(C, 'think'); });
      let nb = 0;
      tick = (dt, t) => {
        if (t > nb) { nb = t + 0.7; for (const f of [A, Bf]) if (f.intent.speaking) { f.intent.beat = 0.8; f.intent.beatId++; } }
        look(V(-0.8 + t * 0.16, 1.45, 3.7), V(0, 1.05, -0.3));
      };
    },
    fight() {
      label = 'sword exchange';
      put(A, -0.95, 0, Math.PI / 2); put(C, 0.95, 0, -Math.PI / 2);
      A.a.hold(prop('sword'), { kind: 'sword' }); C.a.hold(prop('sword'), { kind: 'sword' });
      A.a.lookAt(C); C.a.lookAt(A);
      const mid = V(0, 1, 0); let orbit = 0; const flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 2.2, Math.PI / 2, 'YZX'));
      // keep the pair at fighting distance between exchanges
      const dirOf = (x, y) => V().subVectors(y.root.position, x.root.position).normalize();
      const strike = (time, x, y, clip, answer, hitAt = 0.4) => {
        at(time - 0.0, () => {
          x.a.act(clip, { hitAt, target: y, onHit: (e, h) => {
            x.a.freeze(0.07); y.a.freeze(0.07);
            const d = dirOf(x, y);
            if (answer === 'block') { y.a.flinch(d, 0.35); h.deflect(); }
            else if (answer) { y.a.act(answer); y.a.flinch(d, 0.6); if (answer === 'die_back') { dropped = y.a.drop('R'); dropped.userData.v = 0; } }
          } });
        });
        if (answer === 'block') at(time + hitAt - 0.2, () => y.a.act('sword_block', { target: x }));
        if (answer === null) at(time + hitAt - 0.25, () => y.a.act('dodge_l', { dur: 0.6, travel: 1.0 }));
      };
      strike(1.0, A, C, 'sword_attack', 'block');
      strike(2.2, C, A, 'sword_attack_2', 'block');
      strike(3.4, A, C, 'sword_thrust', null);
      strike(4.7, C, A, 'sword_attack', 'hit_front');
      strike(6.0, A, C, 'sword_heavy', 'die_back', 0.6);
      tick = (dt, t) => {
        const d = A.root.position.distanceTo(C.root.position);
        for (const [x, y] of [[A, C], [C, A]]) {
          if (x.a.state.act || t > 6.5) { x.a.move(0); continue; }
          const v = dirOf(x, y), want = Math.atan2(v.x, v.z); let da = Math.atan2(Math.sin(want - x.root.rotation.y), Math.cos(want - x.root.rotation.y));
          x.root.rotation.y += da * Math.min(1, dt * 12);
          x.a.move(d > 2.0 ? 1.0 : d < 1.7 ? 0.8 : 0, d < 1.7 ? Math.PI : 0); walk(x, dt);
        }
        if (dropped && dropped.position.y > 0.03) { dropped.userData.v += 9.8 * dt; dropped.position.y = Math.max(0.03, dropped.position.y - dropped.userData.v * dt); dropped.quaternion.slerp(flat, Math.min(1, dt * 10)); }
        mid.lerpVectors(A.root.position, C.root.position, 0.5); mid.y = 1.0;
        if (t < 6.6) { const v = dirOf(A, C); orbit += (-Math.atan2(v.z, v.x) - orbit) * Math.min(1, dt * 2.5); } const a = orbit + 0.3 - t * 0.06; look(V(mid.x + Math.sin(a) * 4.6, 1.6, mid.z + Math.cos(a) * 4.6), mid);
      };
    },
    crowd() {
      label = 'crowd';
      if (!crowd) {
        const src = A.mesh || A.meshes?.[0];
        if (!src) { tick = () => {}; return; }
        const bake = anim.bakeCrowd(['walk', 'idle', 'talk', 'clap'], { joints: A.joints });
        crowd = anim.crowd(bake, { geometry: src.geometry, material: src.material, count: 120 });
        engine.scene.add(crowd.object);
        const r = i => { const x = Math.sin(i * 127.1 + 3.7) * 43758.5453; return x - Math.floor(x); };
        crowd.list = Array.from({ length: crowd.count }, (_, i) => {
          const walking = i % 2 === 0, lane = i % 4 < 2 ? 1 : -1;
          return walking ? { x: (lane * 1.6) + (r(i) - 0.5) * 2.4, z: r(i + 50) * 24 - 16, yaw: lane > 0 ? 0 : Math.PI, c: 'walk', k: 0.9 + r(i + 9) * 0.2 }
            : { x: (i % 4 < 2 ? 1 : -1) * (3.8 + r(i) * 4), z: r(i + 50) * 16 - 12, yaw: r(i + 7) * 6.28, c: ['idle', 'talk', 'clap'][i % 3], k: 1 };
        });
        crowd.list.forEach((c, i) => { const g = 0.6 + r(i + 3) * 0.5; crowd.set(i, { pos: [c.x, 0, c.z], yaw: c.yaw, clip: c.c, phase: r(i + 1), speed: c.k, scale: 0.93 + r(i + 5) * 0.12, tint: [g, g * (0.85 + r(i + 2) * 0.2), g * (0.8 + r(i + 4) * 0.3)] }); });
      }
      crowd.object.visible = true;
      tick = (dt, t) => {
        crowd.list.forEach((c, i) => { if (c.c !== 'walk') return; const v = crowd.bake.clips.walk.speed * c.k; c.z += Math.cos(c.yaw) * v * dt; crowd.set(i, { pos: [c.x, 0, c.z] }); });
        look(V(2.5 - t * 0.3, 3.4, 10), V(0, 0.8, -3));
      };
    },
  };

  function enter(i) {
    part = i; t = 0; cues = []; dropped?.removeFromParent(); dropped = null;
    for (const f of figs) f.root.visible = false;
    seat.visible = step.visible = false; if (crowd) crowd.object.visible = false;
    scenes[order[i]](); cues.sort((a, b) => a[0] - b[0]);
  }
  function update(dt) {
    if (part < 0 || t >= PARTS[order[part]]) enter((part + 1) % order.length);
    t += dt;
    while (cues.length && cues[0][0] <= t) cues.shift()[1]();
    tick(dt, t);
    for (const f of figs) if (f.root.visible) f.update(dt);
  }
  const total = order.reduce((s, k) => s + PARTS[k], 0);
  return {
    update, total, anim, figs, get label() { return label; },
    // advance without drawing
    skip(sec, dt = 1 / 30) { for (let i = 0; i < Math.round(sec / dt); i++) { update(dt); engine.update(dt); } },
    shot(name) { const [p, s] = name.split(':'); const i = order.indexOf(p); if (i >= 0) { enter(i); this.skip(+s || 1); } },
  };
}
