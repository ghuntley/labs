// Two cast figures in conversation, driven by anim and face together.
// ?scene=./face-talk.js[&cast=base_m,base_f][&manifest=...][&pack=/lib/face/demo.bin][&reel=/lib/face/talk/reel.json][&stance=friendly][&view=two|cuts|close][&seat]
// Reel items take turns between the two speakers unless an item names `who` (0 or 1). `listen` cuts to the listener after that many seconds.
import { install } from '../runtime/face/index.js';
import { install as installCast } from '../runtime/cast/index.js';
import { install as installAnim } from '../runtime/anim/index.js';
import { stage, chair } from './anim-stage.js';
import { portraitLight } from './face-light.js';

const LINES = [
  { text: "You're late. I was starting to think you wouldn't come.", mood: 'wry' },
  { text: 'Of course I came! Did you really think I would miss this?', mood: 'joy' },
  { text: 'Well... there is something I have to tell you. They sold the house.', mood: 'sad' },
  { text: 'No. That cannot be right. Who told you that?', mood: 'shocked' },
];

export default async (engine, params, { THREE }) => {
  const light = params.get('light') === 'stage' ? null : portraitLight(engine, THREE, { ground: true });
  if (light) light.set(params.get('light') || 'neutral', new THREE.Vector3(0, 1.5, 0), 1.4); else stage(engine);
  const ids = (params.get('cast') || 'base_m,base_f').split(',');
  const cast = await installCast(engine, { manifest: params.get('manifest') || '/lib/cast/cast/cast.bin', auto: false });
  await cast.load(ids);
  const anim = await installAnim(engine, { packs: [params.get('clips') || 'anim/clips.bin'] });
  const face = await install(engine, params.get('pack') ? { packs: params.get('pack') } : {});
  let reel = params.get('reel') ? await (await fetch(params.get('reel'))).json() : null;
  if (!reel) {
    let at = 0.5; reel = { items: [] };
    LINES.forEach((l, i) => { const track = face.fromText(l.text, { id: 'l' + i, mood: l.mood }); reel.items.push({ id: track.id, at, dur: track.dur, opts: { track } }); at += track.dur + 0.5; });
    reel.dur = at;
  }
  reel.items.forEach((it, i) => { it.who ??= i % 2; });

  const figs = [0, 1].map(i => { const f = cast.create(ids[i % ids.length], { lod: 0, manual: true }); engine.scene.add(f.root); return f; });
  const seat = params.has('seat');
  figs.forEach((f, i) => {
    const s = i ? 1 : -1; f.root.position.set(s * 0.65, 0, 0); f.root.rotation.y = -s * (Math.PI / 2 - 0.45);
    if (seat) { const c = chair(); c.position.copy(f.root.position); c.rotation.y = f.root.rotation.y; engine.scene.add(c); }
  });
  const cam = engine.camera; cam.near = 0.05; cam.fov = 30; cam.updateProjectionMatrix();
  const view = params.get('view') || 'cuts';
  let P, A, talk, n = 0, clock = 0, shot = -1;

  function aim(k) {
    if (k === shot) return; shot = k; engine.cut?.();
    const E = P.map(p => p.eyePos());
    if (k < 0) { const h = (E[0].y + E[1].y) / 2; cam.position.set(0, h, 2.6); cam.lookAt(0, h - 0.25, 0); return; }
    const e = E[k], s = k ? 1 : -1, d = view === 'close' ? 0.85 : 1.3;
    // from beside the other speaker, a little toward the front
    cam.position.set(e.x - s * d * 0.72, e.y + (E[1 - k].y - e.y) * 0.3, e.z + d * 0.7); cam.lookAt(e.x, e.y - d * 0.07, e.z);
  }
  function begin() {
    P?.forEach(p => p.dispose());
    A = figs.map((f, i) => { const a = anim.animator(f, { seed: 'talk' + i, fidget: false, lod: 0 }); if (seat) a.play('sit', { shift: false }); return a; });
    P = figs.map((f, i) => face.performer(f, { seed: 'talk' + i }));
    talk = face.conversation({ members: { 0: P[0], 1: P[1] }, stance: params.get('stance') || 'neutral' });
    P[0].lookAt(P[1]); P[1].lookAt(P[0]);
    for (let i = 0; i < 2; i++) { A[i].reset(); P[i].reset(); figs[i].update(0); }
    for (let i = 0; i < 20; i++) for (const f of figs) f.update(1 / 30);
    n = 0; clock = 0; shot = -2; aim(-1);
  }
  function step(t, dt) {
    const i = reel.items.findIndex(it => t >= it.at && t < it.at + it.dur + 0.05), it = reel.items[i];
    if (it) { talk.sync(String(it.who), it.id, t - it.at, it.opts); if (view !== 'two') aim(view === 'cuts' && i % 3 === 0 ? -1 : it.listen !== undefined && t - it.at > it.listen ? 1 - it.who : it.who); }
    else talk.sync(null);
    for (const f of figs) f.update(dt);
  }
  begin();
  const demo = {
    face, figs, get performers() { return P; },
    shots: () => reel.items.map((_, i) => String(i)),
    async shot(name) { const it = reel.items[+name] || reel.items[0]; demo.seekTo(name.includes('.') ? +name : it.at + it.dur * 0.5, 1 / 30); },
    seekTo(t, dt) { begin(); for (const end = Math.round(t / dt); n < end; n++) step(n * dt, dt); },
    frame(dt, want = true) { step(n++ * dt, dt); return want ? demo.grab() : null; },
    grab() { engine.render(0); return engine.impl.capture ? engine.impl.capture('image/jpeg', { settle: 1 }) : engine.renderer.domElement.toDataURL('image/jpeg', 0.92); },
    update(dt) { if (!params.has('fixed')) { clock += dt; if (clock > reel.dur + 1) begin(); step(clock, dt); } },
  };
  return demo;
};
