// Plays chapters headlessly and records the cues the game's stage would send.
//   node tests/dark-city/audio/playthrough.mjs [chapter ...]      summary of what the game asks for
//   OUT=dir node tests/dark-city/audio/playthrough.mjs midnight   also saves <dir>/<chapter>.json for mix()
import fs from 'node:fs';
import { Game, botInput } from '../../../games/dark-city/js/core/game.js';
import { sets, story } from '../../../games/dark-city/js/story/content.js';
import { lines } from '../../../games/dark-city/js/story/index.js';
import { Rig } from '../../../games/dark-city/js/view/camera.js';
import { createAudio } from '../../../games/dark-city/js/audio/index.js';

export const chapters = Object.keys(story);

// Mirrors Stage.handle and Stage.sound in js/view/stage.js.
export function record(id, { limit = 900, scene = 0, beat = 0, A = createAudio({ capture: true }), onEvent } = {}) {
  const g = new Game({ sets, lines });
  g.start(story[id], { scene, beat });
  const rig = new Rig(), dt = 1 / 30, scenes = [];
  let loops = {}, music, amb, muf, voice, t = 0, n = g.sceneN;
  const loop = (l, v) => { if (v > 0.03) { loops[l] ||= A.loop(l, { vol: 0, power: v }); loops[l].set({ vol: Math.min(1, v * 1.4) * 0.8, power: v }); } else if (loops[l]) { loops[l].stop(); delete loops[l]; } };
  const enter = () => { scenes.push({ t, id: g.scene.id }); voice = g.city && !g.kit.interior ? A.city(g.city, { vol: 0.8 }) : null; };
  enter();
  while (!g.ended && t < limit) {
    const inp = botInput(g); inp.next = false; inp.skip = false; if (g.choice && g.beatT < 1.5) inp.pick = -1;
    g.update(dt, inp); t += dt;
    let ev = g.events; g.events = [];
    if (g.sceneN !== n) { n = g.sceneN; ev = ev.filter(e => e.type === 'loop'); for (const l of Object.values(loops)) l.stop(); loops = {}; voice?.stop(); enter(); }
    for (const e of ev) {
      if (e.type === 'sfx') { A.sfx(e.id, { pos: e.pos || undefined, vol: e.vol ?? 1, rate: e.rate || 1 }); onEvent?.(e, g, rig); }
      else if (e.type === 'loop') { if (e.on) loops[e.id] ||= A.loop(e.id, { vol: 0.6, power: 0.3 }); else { loops[e.id]?.stop(); delete loops[e.id]; } }
    }
    rig.update(g, dt, null, 1.78);
    if (g.music !== music) { music = g.music; A.music(g.music || 'silence', { fade: 2 }); }
    if (g.amb !== amb) { amb = g.amb; A.ambience(g.amb || 'silence', { fade: 1.5 }); A.reverb(g.kit.def.reverb || 'auto'); }
    const heat = Math.max(g.intensity, g.city ? g.city.activity * 0.6 : 0); A.intensity(heat > 0.05 ? heat : null);
    A.duck(g.line ? 1 : 0);
    A.listener(rig.pos, [rig.at[0] - rig.pos[0], rig.at[1] - rig.pos[1], rig.at[2] - rig.pos[2]]);
    const clashing = g.tuner.beam?.kind === 'clash';
    loop('tuneHum', g.gift === 'tune' && !clashing ? g.tuner.strain : 0); loop('clash', clashing ? 0.8 : 0);
    if (!voice) loop('machine', g.city ? g.city.activity * 0.7 : 0);
    if (loops.engine && g.task?.th) loops.engine.set({ power: Math.min(1, Math.max(0.1, Math.abs(g.task.v || 0) / 20)) });
    const m = g.post.blur > 0.4 || g.slow > 0 ? 0.6 : 0; if (m !== muf) { muf = m; A.muffle(m, 0.3); }
    A.update(dt);
  }
  return { cues: A.cues(), t, scenes, ok: g.ended };
}

if (process.argv[1]?.endsWith('playthrough.mjs')) {
  const ids = process.argv.slice(2).length ? process.argv.slice(2) : chapters;
  const A = createAudio(), sfx = {}, music = {}, amb = {}, missing = new Set(), verb = {};
  let talk = 0, total = 0; const heat = [0, 0, 0, 0];
  for (const id of ids) {
    const R = record(id, { onEvent: (e, g, rig) => {
      const s = sfx[e.id] ||= { n: 0, d: [], vol: 0, rate: 0, gap: 1e9, last: -1e9 };
      s.n++; s.vol += e.vol ?? 1; if (e.rate) s.rate = Math.max(s.rate, e.rate);
      if (e.pos) s.d.push(Math.hypot(e.pos[0] - rig.pos[0], e.pos[1] - rig.pos[1], e.pos[2] - rig.pos[2]));
      if (!A.has(e.id)) missing.add(e.id);
    } });
    const st = { music: null, ambience: null, duck: 0, intensity: 0 }; let last = 0;
    const adv = t => { const d = t - last; last = t; music[st.music] = (music[st.music] || 0) + d; amb[st.ambience] = (amb[st.ambience] || 0) + d; talk += st.duck * d; heat[Math.min(3, Math.floor((st.intensity || 0) * 4))] += d; };
    for (const c of R.cues) {
      if (c.type in st) { adv(c.t); st[c.type] = c.id; if ((c.type === 'music' || c.type === 'ambience') && c.id !== 'silence' && !A.has(c.id)) missing.add(c.id); }
      if (c.type === 'reverb') verb[`${st.ambience}/${c.id}`] = (verb[`${st.ambience}/${c.id}`] || 0) + 1;
      if (c.type === 'sfx' && sfx[c.id]) { const s = sfx[c.id]; if (c.t - s.last >= 0) s.gap = Math.min(s.gap, c.t - s.last); s.last = c.t; }
    }
    adv(R.t); total += R.t; for (const s of Object.values(sfx)) s.last = -1e9;
    console.log(`${R.ok ? 'ok ' : 'CUT'} ${id} ${R.t.toFixed(0)}s ${R.cues.length} cues`);
    if (process.env.OUT) { fs.mkdirSync(process.env.OUT, { recursive: true }); fs.writeFileSync(`${process.env.OUT}/${id}.json`, JSON.stringify(R)); }
  }
  const pct = (a, p) => (a.length ? a.sort((x, y) => x - y)[Math.floor((a.length - 1) * p)].toFixed(0) : '-');
  const tab = o => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v.toFixed(0)}`).join(', ');
  console.log(`\n${(total / 60).toFixed(0)} min, speech ${(100 * talk / total).toFixed(0)}%, intensity quarters ${heat.map(h => (100 * h / total).toFixed(0) + '%').join(' ')}`);
  console.log('music s:', tab(music)); console.log('ambience s:', tab(amb)); console.log('reverb:', tab(verb));
  for (const [k, s] of Object.entries(sfx).sort((a, b) => b[1].n - a[1].n)) console.log(`${k.padEnd(14)} ${String(s.n).padStart(5)}  vol ${(s.vol / s.n).toFixed(2)}  dist ${pct(s.d, 0.5)}/${pct(s.d, 0.95)}/${pct(s.d, 1)}m  gap ${s.gap < 1e8 ? s.gap.toFixed(2) : '-'}${s.rate ? ' rate<=' + s.rate.toFixed(2) : ''}`);
  console.log('missing:', [...missing].join(' ') || 'none');
  if (missing.size) process.exitCode = 1;
}
