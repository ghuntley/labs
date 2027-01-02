// Checks the sound in a real browser: every file decodes, the offline mixer the trailer uses works,
// and the live mixer follows the score, intensity, rhythm games, ambience and voices.
//   CHROME=... NODE_PATH=... node tests/trainspotting/audio/browser.mjs
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { serve } from '../serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright-core');
const server = await serve(0), base = `http://localhost:${server.address().port}/games/trainspotting/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-angle=swiftshader'] });
const errors = [];
try {
  const p = await browser.newPage({ viewport: { width: 640, height: 360 } });
  p.setDefaultTimeout(90000);
  p.on('pageerror', e => errors.push(e.message));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  p.on('response', r => { if (r.status() >= 400 && /assets\/(music|sfx|voice)\//.test(r.url())) errors.push(`${r.status()} ${r.url()}`); });

  // ---- offline, as the trailer mixer does it
  await p.goto(base + 'js/audio/voiced.js');
  const off = await p.evaluate(async () => {
    const { Synth } = await import('/games/trainspotting/js/audio/synth.js');
    const { TRACKS, LAYERS, SAMPLES, LOOPS, CUTS } = await import('/games/trainspotting/js/audio/tracks.js');
    const { VOICED } = await import('/games/trainspotting/js/audio/voiced.js');
    const { parsePack } = await import('/games/trainspotting/js/audio/voice.js');
    const get = async f => (await fetch('/games/trainspotting/assets/' + f)).arrayBuffer();
    const dec = new OfflineAudioContext(2, 1, 48000), bad = [], peak = (b, a = 0, z = b.length) => { const d = b.getChannelData(0); let m = 0; for (let i = a; i < Math.min(z, d.length); i++) m = Math.max(m, Math.abs(d[i])); return m; };
    const bufs = {};
    for (const n of SAMPLES) {
      const b = bufs[n] = await dec.decodeAudioData(await get(`sfx/${n}.mp3`));
      for (const [at, len] of CUTS[n]) { if (at + len > b.duration + 0.08) bad.push(`${n} cut past end`); if (peak(b, Math.floor(at * 48000), Math.floor((at + len) * 48000)) < 0.02) bad.push(`${n} silent`); }
    }
    { // short effects must start on time
      const d = bufs.count.getChannelData(0), on = d.findIndex(v => Math.abs(v) > 0.02) / 48000 - CUTS.count[0][0];
      if (on < -0.002 || on > 0.015) bad.push(`effects start ${on}s off`);
    }
    const loops = [...Object.entries(TRACKS).map(([n, l]) => [`music/${n}.mp3`, l]), ...Object.keys(LAYERS).map(n => [`music/${n}-hi.mp3`, TRACKS[n]]), ...Object.entries(LOOPS).map(([n, l]) => [`sfx/amb-${n}.mp3`, l])];
    for (const [f, l] of loops) { const b = await dec.decodeAudioData(await get(f)); if (b.duration < l + 0.9 || b.duration > l + 1.2) bad.push(`${f} is ${b.duration}s for ${l}`); if (peak(b) < 0.02) bad.push(`${f} silent`); }
    const c = new OfflineAudioContext(2, 48000 * 3, 48000), s = new Synth(c, c.destination);
    for (const n of ['punch', 'step', 'good']) s.samples[n] = bufs[n];
    s.play('punch', 0.5, 1, 1); s.play('step', 1.2, 0.8, 1.1); s.play('good', 1.6); s.play('missing', 2.5, 1, 1);
    const o = await c.startRendering();
    let voiced = 0;
    for (const ch of VOICED) {
      const pk = parsePack(await get(`voice/${ch}.bin`)), keys = Object.keys(pk.index); voiced += keys.length;
      for (const k of keys.filter((_, i) => i % 15 === 0)) {
        const e = pk.index[k], b = await dec.decodeAudioData(pk.buf.slice(pk.base + e[0], pk.base + e[0] + e[1]));
        if (Math.abs(b.duration - e[2] / 100) > 0.2) bad.push(`${ch}/${k} lasts ${b.duration}, index says ${e[2] / 100}`);
        if (peak(b) < 0.05) bad.push(`${ch}/${k} silent`);
      }
    }
    return { bad, before: peak(o, 0, 23000), after: peak(o, 24000, 48000), voiced };
  });
  assert.deepEqual(off.bad, []); assert.ok(off.before < 1e-4 && off.after > 0.05, JSON.stringify(off));
  console.log(`offline: every file decodes and mixes; ${off.voiced} voiced lines`);

  // ---- live
  await p.goto(base + '?debug&q=min&game=dance');
  await p.waitForFunction(() => window.TS?.game?.game);
  await p.mouse.click(320, 180); await p.keyboard.press('Shift');
  await p.waitForFunction(() => TS.sound.c?.state === 'running');
  const r = await p.evaluate(async () => {
    const S = TS.sound, g = TS.game, sleep = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 300 && !f(); i++) await sleep(50); return !!f(); };
    const an = S.c.createAnalyser(); S.under.connect(an); const buf = new Float32Array(2048);
    const loud = async () => { let m = 0; for (let i = 0; i < 10; i++) { await sleep(60); an.getFloatTimeDomainData(buf); m = Math.max(m, Math.sqrt(buf.reduce((a, v) => a + v * v, 0) / buf.length)); } return m; };
    const out = {};
    out.bed = await until(() => S.air?.n === 'club');
    out.loaded = await until(() => S.syn.samples.stamp && S.syn.samples.ui);
    g.music('club'); out.music = await until(() => S.cur?.n === 'club');
    out.level = await loud();
    g.intensity = 1; const tick = g.game.tick; g.game.tick = function (dt, i) { tick.call(this, dt, i); g.intensity = 1; };
    out.layer = await until(() => S.cur.up && S.cur.hg.gain.value > 0.05);
    // A stand-in rhythm game on a steady clock, since this browser may draw too slowly to keep time.
    const t0 = S.c.currentTime, fake = { name: 'dance', spb: 0.5, list: [{ t: 1.37 }], o: {}, get t() { return S.c.currentTime - t0; } };
    const lock = S.lock; S.lock = () => lock.call(S, fake, g);
    for (let i = 0; i < 40; i++) { S.lock(); await sleep(30); }
    const lag = Math.min(S.c.outputLatency || S.c.baseLatency || 0, 0.1), ph = ((S.pos() - lag - (fake.t - fake.list[0].t)) % 0.5 + 0.5) % 0.5;
    out.drift = Math.min(ph, 0.5 - ph); out.rate = S.cur.s.playbackRate.value; S.lock = lock;
    S.setDuck(true); await sleep(700); out.ducked = S.under.gain.value; S.setDuck(false); await sleep(2500); out.open = S.under.gain.value;
    g.game.tick = function (dt, i) { tick.call(this, dt, i); g.intensity = 0.1; };
    out.calm = await until(() => !S.cur.up && S.tone.frequency.value < 8000);
    S.play('punch'); g.amb('quiet'); out.quiet = await until(() => !S.air);
    g.music('grief'); out.swap = await until(() => S.cur?.n === 'grief');
    g.music(null); out.stop = await until(() => !S.cur);
    return out;
  });
  console.log('live:', JSON.stringify(r));
  for (const k of ['bed', 'loaded', 'music', 'layer', 'calm', 'quiet', 'swap', 'stop']) assert.ok(r[k], k);
  assert.ok(r.level > 0.005, 'music is audible'); assert.ok(r.drift < 0.08, 'music keeps the beat'); assert.ok(r.ducked < r.open * 0.6, 'music ducks');

  // ---- voices in the game
  const voiced = await p.evaluate(async () => (await import('/games/trainspotting/js/audio/voiced.js')).VOICED);
  if (voiced.length) {
    const v = await p.evaluate(async id => {
      const V = TS.voices, S = TS.sound; await V.load(id, 20); const I = V.pack.index, key = Object.keys(I).find(k => I[k][2] > 250);
      await V.say({ key, vo: false }); await new Promise(r => setTimeout(r, 300));
      const a = { playing: !!V.cur, duck: S.duck, t: V.time }; V.pause(); const b = !V.cur && !!V.held; V.resume(); await new Promise(r => setTimeout(r, 200));
      const c = !!V.cur; V.stop(); const stopped = !V.cur && !S.duck;
      await V.say({ key, vo: true }, I[key][2] / 100 - 0.3); await new Promise(r => setTimeout(r, 500));
      const bridged = !V.cur && S.duck; await new Promise(r => setTimeout(r, 900));
      return { ...a, held: b, resumed: c, stopped, bridged, released: !S.duck };
    }, voiced[0]);
    assert.ok(v.playing && v.duck && v.t > 0 && v.held && v.resumed && v.stopped && v.bridged && v.released, JSON.stringify(v)); console.log('voice: plays, ducks, pauses and resumes');
  }
  // ---- phones
  await p.goto(base + '?debug&lean&q=min&game=pool');
  await p.waitForFunction(() => window.TS?.game?.game);
  await p.mouse.click(320, 180); await p.keyboard.press('Shift');
  await p.waitForFunction(() => TS.sound.c?.state === 'running');
  const lean = await p.evaluate(async () => {
    const S = TS.sound, g = TS.game, sleep = ms => new Promise(r => setTimeout(r, ms)), until = async f => { for (let i = 0; i < 300 && !f(); i++) await sleep(50); return !!f(); };
    const out = { on: !!S.shelf };
    out.core = await until(() => S.syn.samples.ui && S.syn.samples.freeze);
    out.ahead = await until(() => S.syn.samples.clack); // named by the game being played
    out.lazy = !S.syn.samples.vcr;
    const heard = [], play = S.syn.play.bind(S.syn); S.syn.play = (n, ...a) => { heard.push(n); return play(n, ...a); };
    S.play('vcr'); out.demand = await until(() => heard.includes('vcr'));
    for (const n of ['chase', 'club', 'rave']) { g.music(n); await until(() => S.cur?.n === n); }
    for (const n of ['rain', 'park']) { g.amb(n); await until(() => S.air?.n === n); }
    const files = Object.keys(S.bufs); out.tracks = files.filter(f => f.startsWith('music/')).length; out.beds = files.filter(f => f.startsWith('sfx/amb-')).length;
    let bytes = 0; for (const b of [...Object.values(S.syn.samples), ...await Promise.all(Object.values(S.bufs))]) if (b) bytes += b.length * b.numberOfChannels * 4;
    out.mb = Math.round(bytes / 1e6); return out;
  });
  console.log('lean:', JSON.stringify(lean));
  for (const k of ['on', 'core', 'ahead', 'lazy', 'demand']) assert.ok(lean[k], k);
  assert.ok(lean.tracks <= 4 && lean.beds <= 1 && lean.mb < 90, JSON.stringify(lean));

  assert.deepEqual(errors, []);
  console.log('sound OK');
} finally { await browser.close(); server.close(); }
