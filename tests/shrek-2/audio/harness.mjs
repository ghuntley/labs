// Runs inside the browser for browser.mjs: drives the runtime with a real Web Audio context and a real simulation.
import { createAudio } from '/games/shrek-2/audio/index.js';
import { LINES } from '/games/shrek-2/audio/lines.js';
import { CUES, SFX } from '/games/shrek-2/audio/cues.js';
import { MIX } from '/games/shrek-2/audio/tuning.js';
import { Game, flush } from '/games/shrek-2/core/game.js';
import { makeEnv } from '/games/shrek-2/core/autoplay.js';
import { loadChapter } from '/games/shrek-2/core/registry.js';

const sleep = ms => new Promise(r => setTimeout(r, ms));
const until = async (fn, ms = 8000, what = '') => { const t = performance.now(); while (!fn()) { if (performance.now() - t > ms) throw new Error('timed out waiting for ' + what); await sleep(20); } };
const ok = (c, m) => { if (!c) throw new Error(m); };

export async function run(ch = 'prologue') {
  const log = [], ctx = new AudioContext(), out = ctx.createGain(); out.connect(ctx.destination);
  const A = createAudio({}); A.volumes({ music: 0.7, sfx: 0.9, voice: 1 }); A.attach(ctx, out); await ctx.resume();
  const D = () => A.debug(), N = D().N;
  const meter = node => { const an = ctx.createAnalyser(); an.fftSize = 2048; node.connect(an); const b = new Float32Array(2048); return () => { an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); }; };
  const peakOf = async (m, ms = 600) => { let p = 0; for (let t = 0; t < ms; t += 30) { p = Math.max(p, m()); await sleep(30); } return p; };
  const M = { music: meter(N.musicVol), voice: meter(N.voiceVol), sfx: meter(N.sfxVol), all: meter(N.lim) };
  const step = async (name, fn) => { try { const r = await fn(); log.push(`ok   ${name}${r ? ' ' + r : ''}`); } catch (e) { log.push(`FAIL ${name}: ${e.message}`); } };
  const ids = Object.keys(LINES[ch]).sort((a, b) => LINES[ch][b][1] - LINES[ch][a][1]), bark = Object.keys(LINES.barks)[0];
  const line = (id, o = {}) => ({ id, t: 0, dur: A.duration(ch, id), task: {}, body: { pos: [2, 0, 5] }, ...o });
  const three = Object.keys(CUES).find(k => CUES[k].layers.length === 3) || Object.keys(CUES).find(k => CUES[k].layers.length > 1);

  await step('music plays', async () => {
    const t = performance.now(); A.music(three, { level: 0.4, fade: 0.1 }); await until(() => D().music.cur, 10000, 'music');
    const ms = performance.now() - t, v = await peakOf(M.music, 1500); ok(v > 0.005, 'silent ' + v); return `${three} in ${ms | 0} ms, rms ${v.toFixed(3)}`;
  });
  await step('intensity brings in the drive layer', async () => {
    const L = D().music.cur.layers.at(-1); ok(L.v === 0, 'drive already on'); A.intensity(1); ok(L.v === 1, 'drive not raised');
    await until(() => L.g.gain.value > 0.9, 5000, 'drive fade'); A.intensity(0.5);
  });
  await step('ambience plays', async () => { A.ambience('forest', { fade: 0.1 }); await until(() => D().amb?.s, 8000, 'ambience'); });
  await step('chapter voices load and play with ducking and lips', async () => {
    await A.load(ch); const L = line(ids[0]); A.say(ch, L); await until(() => D().voice?.s, 3000, 'voice');
    const v = await peakOf(M.voice, 800); ok(v > 0.02, 'silent ' + v);
    ok(N.music.gain.value < 0.6, 'music not ducked ' + N.music.gain.value);
    let open = 0; const P = { ...L }; for (let t = 0; t < L.dur; t += 0.05) { P.t = t; open = Math.max(open, A.mouth(P)); }
    ok(open > 0.4 && L.words?.length > 2, 'no lip sync');
    ok(L.beats?.length && L.visemes && P.stress >= 0, 'no blended lip sync');
    const ahead = A.lips(L, L.beats[0][0]); ok(ahead.stress > 0.1 && Object.values(ahead.visemes).some(w => w > 0.2), 'lips(line, t)');
    ok(A.bark(bark, { pos: [0, 0, 0] }) === false, 'bark talked over a story line'); ok(D().voice.line === L && !D().voice.cut, 'story line was cut');
    A.pause(true); ok(D().voice.held, 'pause did not hold'); await sleep(200); A.pause(false); ok(D().voice.s && !D().voice.held, 'did not resume');
    A.hush(L); ok(D().voice.cut, 'hush did not cut'); return `rms ${v.toFixed(3)}`;
  });
  await step('a story line cuts a bark', async () => {
    const who = { pos: [0, 0, 3], mouth: 0 }; ok(A.bark(bark, who), 'bark refused'); await until(() => D().bark?.s, 3000, 'bark');
    const B = D().bark, L = line(ids[1]); A.say(ch, L); ok(B.cut && !D().bark, 'bark survived'); A.hush(L);
  });
  await step('voice filters', async () => {
    for (const filter of ['mirror', 'intercom', 'magic', 'memory', 'muffled', 'far']) { const L = line(ids[0], { filter }); A.say(ch, L); await until(() => D().voice?.s, 3000, filter); ok(D().voice.f, filter); const v = await peakOf(M.voice, 500); ok(v > 0.005, filter + ' silent'); A.hush(L); }
  });
  await step('every sound plays', async () => {
    A.ambience('none', { fade: 0.05 }); let n = 0; const names = Object.keys(SFX);
    for (const s of names) { const before = D().stats.sounds; A.sound(s, { force: true }); await until(() => D().stats.sounds > before, 5000, s); n++; if (n % 20 === 0) await sleep(20); }
    ok(D().live <= MIX.maxVoices, 'too many voices'); A.stopAll(); await sleep(600); return `${n}`;
  });
  await step('sounds are placed in space', async () => {
    const g = { state: 'play', gen: 1, actors: new Map(), peers: new Map(), props: new Map(), emitters: new Map(), stageDef: { env: { reverb: 'hall' } }, body: () => null };
    A.update(0.016, { pos: [0, 0, 0], fwd: [0, 0, -1] }, { g, scale: 1 }); ok(D().room.kind === 'hall', 'room ' + D().room.kind);
    const sp = ctx.createChannelSplitter(2); N.sfxVol.connect(sp); const l = meter(sp), an = ctx.createAnalyser(), b = new Float32Array(2048); sp.connect(an, 1);
    const r = () => { an.getFloatTimeDomainData(b); let s = 0; for (const v of b) s += v * v; return Math.sqrt(s / b.length); };
    A.sound('applause', { pos: [8, 0, 0], force: true }); let L = 0, R = 0; for (let i = 0; i < 25; i++) { L = Math.max(L, l()); R = Math.max(R, r()); await sleep(30); }
    ok(R > L * 1.5, `left ${L} right ${R}`);
    const before = D().stats.sounds; A.sound('punch', { pos: [500, 0, 0] }); ok(D().stats.sounds === before, 'far sound played');
    A.sound('carriage_loop', { loop: true, key: 'cart', pos: [0, 0, -5] }); ok(D().loops.includes('cart')); A.sound('carriage_loop', { stop: 'cart' }); ok(!D().loops.includes('cart'));
    A.stopAll(); await sleep(500);
  });
  await step('volume sliders', async () => {
    A.music('title', { fade: 0.05 }); await until(() => D().music.cur, 10000, 'title'); // idle nodes are not processed
    const V = () => [N.musicVol, N.sfxVol, N.voiceVol].map(n => n.gain.value);
    try { A.volumes({ music: 0, sfx: 0, voice: 0 }); await until(() => V().every(v => v < 0.01), 3000, 'silence').catch(() => { throw new Error('not silent: ' + V()); }); }
    finally { A.volumes({ music: 0.7, sfx: 0.9, voice: 1 }); }
    await until(() => Math.abs(N.voiceVol.gain.value - MIX.voiceGain) < 0.02, 3000, 'volume back'); A.stopAll();
  });
  await step('rhythm sync', async () => {
    A.music('fiesta', { restart: true, sync: true, level: 0.8 }); await until(() => D().music.cur?.id === 'fiesta', 10000, 'fiesta');
    const c = D().music.cur; D().music.follow(0.5, 0.25 + D().music.pos(c)); await sleep(100);
    ok(D().music.cur.layers.length === c.q.layers.length, 'layers lost'); A.stopAll();
  });
  await step('a real chapter drives the runtime', async () => {
    const g = new Game(makeEnv({ voice: (c, l) => A.duration(c, l), mouth: l => A.mouth(l) }), { auto: true, seed: 1 });
    const s0 = { ...D().stats }; await A.load(ch); await g.start(await loadChapter(ch), 0);
    let mouth = 0, top = 0, stress = 0; const vis = new Set();
    for (let i = 0; i < 60 * 14; i++) {
      g.step(1 / 60); await flush();
      for (const e of g.drain()) {
        if (e.type === 'sound') A.sound(e.name, e.o); else if (e.type === 'music') A.music(e.id, e); else if (e.type === 'intensity') A.intensity(e.level);
        else if (e.type === 'ambience') A.ambience(e.id, e); else if (e.type === 'line') A.say(e.chapter, e.line); else if (e.type === 'lineEnd' || e.type === 'hush') A.hush(e.line);
      }
      A.update(1 / 60, { pos: g.cam.pos, fwd: g.cam.forward }, { scale: g.timeScale, g });
      if (g.line) { mouth = Math.max(mouth, A.mouth(g.line) || 0); vis.add(g.line.viseme); stress = Math.max(stress, g.line.stress || 0); }
      if (i % 6 === 0) { top = Math.max(top, M.all()); await sleep(100); }
    }
    const s = D().stats; ok(s.lines > s0.lines, 'no lines'); ok(mouth > 0.3, 'mouth shut'); ok(stress > 0.1, 'no stress'); ok(top > 0.02, 'silent mix');
    g.stop(); A.stopAll(); A.unload(ch);
    return `${s.lines - s0.lines} lines, ${s.sounds - s0.sounds} sounds, visemes ${[...vis].join('')}, mix rms ${top.toFixed(3)}`;
  });
  await step('footsteps follow a walking hero', async () => {
    const c = { id: 'walk', lines: {}, stages: ['meadow'], scenes: [{ id: 'w', stage: 'meadow', async run(g) { const h = g.hero('shrek', [0, 0, 0]); g.cam.follow({ blend: 0 }); await h.walk([0, 0, 8]); await g.wait(5); } }] };
    const g = new Game(makeEnv(), { seed: 1 }); await g.start(c, 0); const s0 = D().stats.steps;
    for (let i = 0; i < 240; i++) { g.step(1 / 60); await flush(); g.drain(); A.update(1 / 60, { pos: g.cam.pos, fwd: g.cam.forward }, { scale: 1, g }); if (i % 4 === 0) await sleep(50); }
    const n = D().stats.steps - s0; ok(n >= 3, `${n} steps (${g.error || g.warnings})`); A.stopAll(); return `${n} steps`;
  });
  await ctx.close();
  return log;
}
