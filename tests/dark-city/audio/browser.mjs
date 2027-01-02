// node tests/dark-city/audio/browser.mjs [outDir]
// Renders checks through mix() in headless Chrome, then drives the live page.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { launch, serve, open } from '../tools/browser.mjs';

const out = process.argv[2] || '/tmp/dc-audio'; fs.mkdirSync(out, { recursive: true });
const s = await serve(), b = await launch();
let failed = 0;
const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) failed++; };
try {
  const p = await open(b, s.base + '/tests/dark-city/audio/dev.html');
  const warn = []; p.on('console', m => { if (m.type() === 'warning' || m.type() === 'error') warn.push(m.text()); });
  await p.waitForFunction(() => window.ready);

  const R = await p.evaluate(async () => {
    const { createAudio, CATALOG, toWav } = await import('/games/dark-city/js/audio/index.js');
    const { BANK } = await import('/games/dark-city/js/audio/bank.js');
    const { demoCues } = await import('./demo.mjs');
    const A = createAudio({ capture: true });
    const db = x => 10 * Math.log10(x + 1e-12);
    const rms = (b, t0 = 0, t1 = b.duration, ch = -1) => { let e = 0, n = 0; for (let c = 0; c < 2; c++) { if (ch >= 0 && c !== ch) continue; const d = b.getChannelData(c); for (let i = Math.floor(t0 * b.sampleRate); i < Math.min(d.length, t1 * b.sampleRate); i++) { e += d[i] * d[i]; n++; } } return db(e / Math.max(n, 1)); };
    const peak = b => { let m = 0; for (let c = 0; c < 2; c++) for (const v of b.getChannelData(c)) m = Math.max(m, Math.abs(v)); return m; };
    const hf = (b, t0, t1) => { const d = b.getChannelData(0); let e = 0, a = 0; for (let i = Math.floor(t0 * b.sampleRate) + 1; i < t1 * b.sampleRate; i++) { e += (d[i] - d[i - 1]) ** 2; a += d[i] ** 2; } return db(e / (a + 1e-12)); };
    const onset = b => { const d = b.getChannelData(0), m = peak(b); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > m * 0.1) return i / b.sampleRate; return -1; };
    const q = (t, type, id, o) => ({ t, type, id, o });
    const mix = (c, s, o) => A.mix(c, s, 32000, o);
    const r = {};
    const L = q(0, 'listener', [0, 0, 0], [0, 0, 1]);
    // facing +Z, the listener's left is +X
    let m = await mix([L, q(0.1, 'sfx', 'knock', { pos: [6, 0, 0] })], 1.5); r.left = rms(m, 0, 1.5, 0) - rms(m, 0, 1.5, 1);
    m = await mix([L, q(0.1, 'sfx', 'knock', { pos: [-6, 0, 0] })], 1.5); r.right = rms(m, 0, 1.5, 1) - rms(m, 0, 1.5, 0);
    const near = rms(await mix([L, q(0.1, 'sfx', 'knock', { pos: [0, 0, 4] })], 1.5)), far = rms(await mix([L, q(0.1, 'sfx', 'knock', { pos: [0, 0, 25] })], 1.5));
    r.falloff = near - far;
    r.onset = onset(await mix([q(0.5, 'sfx', 'gunshot')], 1.5)) - 0.5;
    r.lateStop = rms(await mix([q(0, 'sfx', 'step', { h: 1 }), q(1, 'stop', 1), q(1.2, 'sfx', 'rise', { h: 2, dur: 0.3 }), q(1.4, 'stop', 2, 1)], 3), 1.8, 3);
    // music and layers
    const mus = (k, extra = []) => mix([q(0, 'music', 'tension', { fade: 0.05, intensity: k }), ...extra], 6);
    const lo = await mus(0), hi = await mus(1); r.musicLo = rms(lo, 1, 6); r.musicHi = rms(hi, 1, 6);
    r.duck = r.musicHi - rms(await mus(1, [q(0, 'duck', 1)]), 1, 6);
    const rain = x => mix([q(0, 'loop', 'rain', { fade: 0.01 }), ...x], 3); r.muffle = hf(await rain([]), 1, 3) - hf(await rain([q(0, 'muffle', 1)]), 1, 3);
    r.vol0 = rms(await mus(1, [q(0, 'volumes', null, { music: 0 })]), 1.5, 6);
    m = await mus(1, [q(2, 'pause', true), q(4, 'pause', false)]); r.paused = rms(m, 2.6, 3.9); r.resumed = rms(m, 4.6, 6);
    m = await mix([q(0, 'music', 'chase', { fade: 0.05, intensity: 0 }), q(2, 'intensity', 1)], 7); r.rise = rms(m, 4.5, 7) - rms(m, 0.3, 2);
    m = await mix([q(0, 'music', 'noir', { fade: 0.05 }), q(2, 'music', 'sorrow', { fade: 1 }), q(4, 'music', 'silence', { fade: 0.5 })], 6); r.xfade = rms(m, 2.2, 2.8); r.after = rms(m, 5, 6);
    { const c = [q(0, 'music', 'chase', { fade: 0.05, intensity: 0 })]; for (let i = 0; i <= 60; i++) c.push(q(1 + i / 30, 'intensity', i / 60)); m = await mix(c, 7); r.stream = rms(m, 4.5, 7) - rms(m, 0.2, 1); }
    r.far = rms(await mix([L, q(0.1, 'sfx', 'tuneStart', { pos: [0, 0, 400] })], 1.5));
    m = await mix([q(0, 'music', 'tension', { fade: 0.05 }), q(1, 'ambience', 'street'), q(2, 'music', 'silence', { fade: 2 }), q(2, 'ambience', 'frozen', { fade: 1.5 })], 4); r.midnight = rms(m, 2.6, 4) - rms(m, 1, 2);
    m = await mix([q(0, 'music', 'club', { fade: 0.05 }), q(0.5, 'sfx', 'uiMove', { rate: 1.12, vol: 0.6 }), q(0.5, 'volumes', null, { music: 0 })], 2); r.beat = rms(m, 1, 1.6);
    r.radio = rms(await mix([q(0, 'sfx', 'radioOn', { vol: 0 }), q(0.1, 'ambience', 'club', { fade: 0.1 })], 3), 0.5, 3);
    // reverb tail
    const dry = await mix([q(0.1, 'sfx', 'knock')], 3), wet = await mix([q(0, 'reverb', 'bath', { fade: 0.01 }), q(0.1, 'sfx', 'knock')], 3);
    r.tail = rms(wet, 1.2, 2.5) - rms(dry, 1.2, 2.5); r.wetTail = rms(wet, 1.2, 2.5);
    // loops
    m = await mix([q(0, 'loop', 'tuneHum', { h: 1, power: 0 }), q(2, 'set', 1, { power: 1 }), q(4, 'stop', 1, 0.2)], 5.5);
    r.humUp = rms(m, 2.5, 4) - rms(m, 0.5, 2); r.humBright = hf(m, 2.5, 4) - hf(m, 0.5, 2); r.humOff = rms(m, 5, 5.5);
    // every loop, ambience and a spread of effects makes sound
    r.silent = []; r.levels = {};
    for (const id of CATALOG.loops) { const v = rms(await mix([q(0, 'loop', id, { fade: 0.01 })], 2.5), 0.2, 2.5); r.levels['loop:' + id] = v; if (v < -60) r.silent.push(id); }
    for (const id of CATALOG.ambience) { const v = rms(await mix([q(0, 'ambience', id, { fade: 0.05 })], 4), 0.5, 4); r.levels['amb:' + id] = v; if (v < -70) r.silent.push(id); }
    for (const id of CATALOG.music) { const v = rms(await mix([q(0, 'music', id, { fade: 0.05 })], 5), 0.5, 5); r.levels['music:' + id] = v; if (v < -50) r.silent.push(id); }
    // all effects, one per slot
    const ids = CATALOG.sfx;
    for (let i = 0; i < ids.length; i += 40) {
      const part = ids.slice(i, i + 40); const cues = [];
      part.forEach((id, j) => { cues.push(q(j * 1.0, 'sfx', id, { h: j + 1, variant: 0 })); cues.push(q(j * 1.0 + 0.9, 'stop', j + 1, 0.02)); });
      const mm = await mix(cues, part.length);
      part.forEach((id, j) => { const v = rms(mm, j, j + 0.9); r.levels['sfx:' + id] = v; if (v < -65) r.silent.push(id); });
    }
    // determinism and pre-roll
    const a1 = await mix(demoCues().slice(0, 12), 4), a2 = await mix(demoCues().slice(0, 12), 4);
    let diff = 0; const x = a1.getChannelData(0), y = a2.getChannelData(0); for (let i = 0; i < x.length; i++) diff = Math.max(diff, Math.abs(x[i] - y[i])); r.diff = diff;
    r.preroll = rms(await mix([q(0, 'music', 'title'), q(1, 'loop', 'rain', { h: 1 })], 3, { from: 10 }), 0.1, 3);
    // loop seam: play across the end of a cue
    const len = BANK.music.dread.f[0][1]; m = await mix([q(0, 'music', 'dread', { fade: 0.01, offset: len - 1.5 })], 3);
    { const d = m.getChannelData(0); let jump = 0, typ = 0; const c = Math.floor(1.5 * 32000); for (let i = c - 200; i < c + 200; i++) jump = Math.max(jump, Math.abs(d[i] - d[i - 1])); for (let i = 4000; i < c - 4000; i++) typ = Math.max(typ, Math.abs(d[i] - d[i - 1])); r.seam = jump / typ; r.seamLevel = rms(m, 1.6, 3); }
    const t0 = performance.now(); const demo = await A.mix(demoCues(), 30, 48000); r.mixMs = performance.now() - t0;
    r.demo = { ch: demo.numberOfChannels, len: demo.duration, peak: peak(demo), rms: rms(demo), frozen: rms(demo, 9.6, 10.4) };
    const w = toWav(demo); let bin = ''; for (let i = 0; i < w.length; i += 32768) bin += String.fromCharCode(...w.subarray(i, i + 32768)); r.wav = btoa(bin);
    return r;
  });
  fs.writeFileSync(out + '/demo.wav', Buffer.from(R.wav, 'base64')); delete R.wav;
  fs.writeFileSync(out + '/levels.json', JSON.stringify(R.levels, null, 1));
  const { levels, ...rest } = R; console.log(JSON.stringify(rest));
  ok(R.left > 6 && R.right > 6, 'positional panning');
  ok(R.falloff > 5, 'distance attenuation');
  ok(R.onset > -0.005 && R.onset < 0.03, 'effects start on time');
  ok(R.lateStop < -90, 'stopping a finished sound stays silent');
  ok(R.musicHi - R.musicLo > 1.5, 'intensity adds a layer');
  ok(R.rise > 1, 'intensity change is heard');
  ok(R.stream > 1, 'streamed intensity is followed');
  ok(R.duck > 4 && R.duck < 12, 'ducking');
  ok(R.muffle > 10, 'muffling');
  ok(R.far > -45, 'distant sounds stay audible');
  ok(R.midnight < -12, 'midnight cuts the music');
  ok(R.beat > -50, 'rhythm taps ring as notes');
  ok(R.radio > -45, 'wireless plays');
  ok(R.vol0 < -70, 'volume control');
  ok(R.paused < -70 && R.resumed > -45, 'pause and resume');
  ok(R.xfade > -45 && R.after < -70, 'crossfade and fade out');
  ok(R.tail > 20, 'reverb tail');
  ok(R.humUp > 2 && R.humBright > 2 && R.humOff < -70, 'loop power and stop');
  ok(!R.silent.length, 'everything sounds ' + R.silent.join(' '));
  ok(R.diff < 1e-3, 'mix is repeatable');
  ok(R.preroll > -45, 'state before the window carries in');
  ok(R.seam < 2 && R.seamLevel > -50, 'seamless loop');
  ok(R.demo.ch === 2 && Math.abs(R.demo.len - 30) < 0.01 && R.demo.peak <= 1 && R.demo.rms > -35, 'demo mix');

  // live
  await p.click('#start');
  await p.click('#music button:text-is("noir")'); await p.click('#ambience button:text-is("street")'); await p.click('#loops button:text-is("engine")');
  await p.waitForFunction(() => A.state().playing === 'noir', null, { timeout: 15000 });
  await p.click('#sfx button:text-is("doorSlam")');
  const live = () => p.evaluate(async () => { const d = new Float32Array(2048); let e = 0; for (let k = 0; k < 10; k++) { await new Promise(r => setTimeout(r, 60)); an.getFloatTimeDomainData(d); for (const v of d) e += v * v; } return 10 * Math.log10(e / 20480 + 1e-12); });
  await p.waitForTimeout(1500);
  const l1 = await live(); ok(l1 > -50, `live output ${l1.toFixed(1)} dB`);
  await p.click('#scenes button:text-is("Midnight")');
  await p.evaluate(async () => { const { City } = await import('/games/dark-city/js/core/city.js'); const c = new City({ grid: { cols: 3, rows: 3 } }); window.cv = A.city(c); c.list.slice(0, 4).forEach(b => c.to(b, { h: b.h + 20 }, 4)); window.ci = setInterval(() => c.update(0.03), 30); });
  await p.waitForTimeout(1500); const st = await p.evaluate(() => A.state()); ok(st.loops >= 2, `city voices ${st.loops}`);
  await p.click('#music button:text-is("sorrow")'); await p.click('#music button:text-is("club")'); await p.click('#music button:text-is("dawn")');
  await p.waitForFunction(() => A.state().playing === 'dawn', null, { timeout: 15000 }); ok(true, 'rapid cue changes settle on the last');
  await p.click('#pause'); await p.waitForTimeout(600); ok(await live() < -70, 'live pause'); await p.click('#pause'); await p.waitForTimeout(600); ok(await live() > -55, 'live resume');
  console.log(JSON.stringify(await p.evaluate(() => A.state())));
  await p.click('#stop'); await p.evaluate(() => clearInterval(ci)); await p.waitForTimeout(1500); ok(await live() < -60, 'stopAll silences');
  // state asked for before attach, on the phone tier
  const early = await p.evaluate(async () => {
    const { createAudio } = await import('/games/dark-city/js/audio/index.js');
    const B = createAudio({ quality: 'low' });
    await B.preload({ music: ['club'], sfx: ['gunshot'] });
    B.music('club'); B.ambience('club'); const h = B.loop('fire'); B.volumes({ music: 0.8 });
    B.attach(ctx, an);
    for (let i = 0; i < 100 && !B.state().playing; i++) await new Promise(r => setTimeout(r, 100));
    await B.preload({ sfx: 'all', loops: 'all' });
    const s = B.state(); h.stop(); const playing = h.playing; B.dispose();
    return { ...s, after: playing };
  });
  ok(early.playing === 'club' && early.ambience === 'club' && early.loops === 1 && !early.after, 'state before attach carries over');
  ok(early.memoryMB < 70, `phone memory ${early.memoryMB} MB`);
  await p.screenshot({ path: out + '/dev.png' });
  ok(!p.errors.length && !warn.length, 'no console errors ' + [...p.errors, ...warn].join(' | '));
} finally { await b.close(); s.stop(); }
assert.equal(failed, 0, `${failed} checks failed`);
