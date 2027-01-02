// Runs the audio runtime in a browser: decodes every shipped file, measures the mix offline,
// then plays through the real game. Needs playwright-core (npm i --prefix /tmp/pw playwright-core).
//   node tests/the-matrix/audio/browser.mjs [--ch trace] [--webkit] [--phone]
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core', '/tmp/tools/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
if (!pw) { console.error('playwright-core missing: npm i --prefix /tmp/pw playwright-core'); process.exit(1); }
const arg = k => { const i = process.argv.indexOf('--' + k); return i < 0 ? null : process.argv[i + 1]; };
const ch = arg('ch') || 'trace';
const GL = existsSync('/usr/lib/x86_64-linux-gnu/libEGL_mesa.so.0') ? ['--use-gl=angle', '--use-angle=gl'] : ['--enable-unsafe-swiftshader'];
const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}/games/the-matrix/`;
const webkit = process.argv.includes('--webkit'), phone = process.argv.includes('--phone');
const browser = webkit ? await pw.webkit.launch() : await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox', ...GL, '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const errors = [];

try {
  // ---- every file decodes and every indexed clip holds sound
  const p = await browser.newPage();
  p.on('pageerror', e => errors.push(e.message));
  await p.route(base + 'audio/blank', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await p.goto(base + 'audio/blank');
  const res = await p.evaluate(async ch => {
    const { createAudio, BANK } = await import('./index.js');
    const { demux, wasmCodec, nativeCodec, RATE } = await import('./codec.js');
    const bytes = async f => (await fetch('../assets/audio/' + f)).arrayBuffer();
    const codec = await wasmCodec(await bytes('opus.wasm')), bad = [], levels = { voice: [], sfx: [], music: [], amb: [] };
    const get = async f => demux(await bytes(f));
    const rms = x => { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; return 10 * Math.log10(e / Math.max(1, x.length) + 1e-12); };
    const check = (kind, id, S, s, d, floor) => {
      if (s + d > S.length / RATE + 0.03) bad.push(`${id}: clip ends at ${s + d} past ${S.length / RATE}`);
      const l = rms(codec.slice(S, Math.round(s * RATE), Math.round(Math.min(d, 6) * RATE))[0]); levels[kind].push(l); if (l < floor) bad.push(`${id}: silent (${l.toFixed(0)} dB)`);
    };
    // The fallback decoder must agree with the bundled one.
    let fallback = null;
    if (BANK.voice[ch]) {
      const S = await get(`voice/${ch}.ogg`), a = codec.slice(S, RATE * 5, RATE * 2)[0], b = (await nativeCodec(new OfflineAudioContext(1, 1, RATE)).slice(S, RATE * 5, RATE * 2))[0];
      let best = -1; for (let k = -400; k <= 400; k += 1) { if (k % 8 && Math.abs(k) > 16 && Math.abs(Math.abs(k) - 312) > 8) continue; let xy = 0, xx = 0, yy = 0; for (let i = 1000; i < 40000; i += 3) { xy += a[i] * b[i + k]; xx += a[i] * a[i]; yy += b[i + k] * b[i + k]; } best = Math.max(best, xy / Math.sqrt(xx * yy + 1e-12)); }
      fallback = best;
    }
    // Streamed chunks must join without a click on the real audio clock.
    const { createStream } = await import('./stream.js');
    const joins = {};
    for (const rate of [48000, 44100]) {
      const tone = { cursor: (_, at) => { let p = at; return { close() {}, read(o, off, n) { for (let i = 0; i < n; i++) o[0][off + i] = 0.5 * Math.sin(2 * Math.PI * 441 * p++ / RATE); return n; } }; } };
      const c = new OfflineAudioContext(1, rate * 3, rate);
      createStream(c, tone, { ch: 1 }, { layers: [0], len: 2, dest: [c.destination], at: 0.0123, chunk: 0.37, ahead: 4 }).pump(true);
      const x = (await c.startRendering()).getChannelData(0), lim = 0.5 * 2 * Math.PI * 441 / rate; let w = 0;
      for (let i = rate / 2; i < rate * 2.8; i++) w = Math.max(w, Math.abs(x[i] - x[i - 1]));
      joins[rate] = +(w / lim).toFixed(2);
    }
    let line = null;
    for (const c in BANK.voice) {
      const [b, ix] = await Promise.all([get(`voice/${c}.ogg`), fetch(`../assets/audio/voice/${c}.json`).then(r => r.json())]);
      for (const [id, [s, d]] of Object.entries(ix.lines)) { check('voice', `${c}/${id}`, b, s, d, -45); if (c === ch && d > 3 && d < 6 && !line) line = id; }
    }
    const files = await Promise.all(BANK.files.map(get));
    for (const [n, vs] of Object.entries(BANK.sfx)) for (const [f, s, d] of vs) check('sfx', n, files[f], s, d, -60);
    for (const [n, m] of Object.entries(BANK.music)) { const b = await get(`music/${n}.ogg`); m.layers.forEach((s, i) => check('music', `${n}.${i}`, b, s, m.len, -50)); }
    for (const [n, m] of Object.entries(BANK.amb)) check('amb', n, await get(`amb/${n}.ogg`), m.off, m.len, -65);

    // Render four seconds of the real graph offline and measure it.
    async function mix(fn, sec = 4) {
      const c = new OfflineAudioContext(2, 44100 * sec, 44100), A = createAudio({ codec });
      A.attach(c, c.destination); await A.loadChapter(ch); await fn(A);
      await new Promise(r => setTimeout(r, 150));
      const b = await c.startRendering(), x = b.getChannelData(0), y = b.getChannelData(1);
      let e = 0, pk = 0, l = 0, r = 0, hi = 0, lo = 0, lp = 0;
      for (let i = 22050; i < x.length; i++) { e += (x[i] * x[i] + y[i] * y[i]) / 2; l += x[i] * x[i]; r += y[i] * y[i]; pk = Math.max(pk, Math.abs(x[i]), Math.abs(y[i])); hi += (x[i] - x[i - 1]) ** 2; lp += (x[i] - lp) * 0.03; lo += lp * lp; }
      const db = v => +(10 * Math.log10(v + 1e-12)).toFixed(1);
      return { db: db(e / (x.length - 22050)), peak: +pk.toFixed(2), bal: db(r / (l + 1e-12)), bright: db(hi / (l + 1e-12)), low: db(lo / (l + 1e-12)) };
    }
    const L = { pos: [0, 0, 0], fwd: [0, 0, 1] }, out = {};
    if (line) {
      out.voice = await mix(A => A.say(ch, { id: line, t: 0 }));
      out.radio = await mix(A => A.say(ch, { id: line, t: 0, radio: true }));
      out.muted = await mix(A => { A.setVolumes({ voice: 0 }); A.say(ch, { id: line, t: 0 }); });
    }
    for (const m of Object.keys(BANK.music).filter(m => /^(title|tension|action|mystery|club)$/.test(m))) out['music.' + m] = await mix(A => A.music(m, { level: 0.6, fade: 0.1 }));
    const m0 = BANK.music.tension ? 'tension' : Object.keys(BANK.music)[0];
    if (m0 && line) {
      out.musicAlone = await mix(A => A.music(m0, { level: 1, fade: 0.1 }));
      out.musicDucked = await mix(async A => { A.music(m0, { level: 1, fade: 0.1 }); A.say(ch, { id: line, t: 0 }); A.setVolumes({ voice: 0 }); });
    }
    const a0 = Object.keys(BANK.amb).find(a => a === 'rain') || Object.keys(BANK.amb)[0];
    if (a0) out['amb.' + a0] = await mix(A => A.ambience(a0, { fade: 0.1 }));
    const s0 = ['explosion', 'pistol'].find(s => BANK.sfx[s]);
    if (s0) {
      const fire = (pos, scale = 1) => mix(A => { A.update(0.1, L, { scale }); for (let i = 0; i < 10; i++) A.update(0.1, L, { scale }); A.sfx(s0, { pos, delay: 0.5, variant: 0 }); }, 2);
      out.sfx = await fire([0, 0, 3]); out.sfxFlat = await fire(undefined); out.sfxRight = await fire([-3, 0, 1]); out.sfxFar = await fire([0, 0, 150]); out.sfxSlow = await fire([0, 0, 3], 0.2);
    }
    // The same graph on the browser's own decoder, used where WebAssembly is unavailable.
    if (line && fallback > 0.9) {
      const c = new OfflineAudioContext(2, 44100 * 2, 44100), A = createAudio({ native: true });
      A.attach(c, c.destination); await A.loadChapter(ch); A.say(ch, { id: line, t: 0 });
      for (let i = 0; i < 100 && !A.state.speaking; i++) await new Promise(r => setTimeout(r, 30));
      out.native = { db: +rms((await c.startRendering()).getChannelData(0)).toFixed(1), peak: 0, bal: 0, bright: 0 };
    }
    const med = a => (a.length ? +a.sort((x, y) => x - y)[a.length >> 1].toFixed(1) : null);
    return { bad, fallback, joins, counts: Object.fromEntries(Object.entries(levels).map(([k, a]) => [k, [a.length, med(a)]])), out, line, music: Object.keys(BANK.music), amb: Object.keys(BANK.amb), sfx: Object.keys(BANK.sfx) };
  }, ch);
  console.log('decoded [clips, median dB]:', JSON.stringify(res.counts));
  for (const [k, v] of Object.entries(res.out)) console.log(`  ${k.padEnd(14)} ${String(v.db).padStart(6)} dB  peak ${v.peak}  bal ${v.bal}  bright ${v.bright}`);
  assert.deepEqual(res.bad, []);
  for (const [r, w] of Object.entries(res.joins)) assert.ok(w < 1.5, `click at chunk joins, ${r} Hz: ${w}`);
  if (res.fallback != null) assert.ok(res.fallback > 0.9, `fallback decoder correlation ${res.fallback}`);
  const o = res.out;
  if (o.voice) {
    assert.ok(o.voice.db > -35 && o.voice.peak <= 1.05, 'voice audible');
    assert.ok(Math.abs(o.radio.db - o.voice.db) < 8, 'phone voice stays near the level of plain voice');
    assert.ok(o.radio.low < o.voice.low - 3, 'phone filter thins the voice');
    assert.ok(o.muted.db < -80, 'voice slider mutes');
  }
  if (o.native) assert.ok(o.native.db > -40, 'fallback decoder plays');
  if (o.musicAlone) { assert.ok(o.musicAlone.db > -40 && o.musicAlone.db < o.voice.db + 3, 'music sits near or under the voice'); assert.ok(o.musicDucked.db < o.musicAlone.db - 4, 'music ducks'); }
  if (o.sfx) { assert.ok(Math.abs(o.sfxFlat.db - o.sfx.db) < 4, 'placed and unplaced sounds match'); assert.ok(o.sfxRight.bal > 3, 'pans right'); assert.ok(o.sfxFar.db < o.sfx.db - 6, 'fades with distance'); assert.ok(o.sfxSlow.bright < o.sfx.bright, 'slow motion muffles'); }
  await p.close();

  // ---- through the game
  const ctx = await browser.newContext(phone ? { ...pw.devices[webkit ? 'iPhone 13' : 'Pixel 7'] } : { viewport: { width: 800, height: 450 } }), g = await ctx.newPage();
  g.setDefaultTimeout(90000);
  g.on('pageerror', e => errors.push(e.message));
  g.on('console', m => { if ((m.type() === 'error' || /^audio:/.test(m.text())) && !/Failed to load resource|WebSocket/.test(m.text())) errors.push(m.text()); });
  await g.route(/\/(sdk|realtime)\//, r => r.abort());
  await g.goto(base + '?debug&q=min');
  await g.waitForSelector('body[data-screen=title]', { state: 'attached' });
  const press = s => (phone ? g.tap(s) : g.click(s));
  await press('#settings'); await g.fill('#o-voice', '0.8');
  await g.waitForFunction(() => __MX__.audio.state.ready && Math.abs(__MX__.audio.state.volumes.voice - 0.8) < 0.01);
  await press('#dlg-settings [data-close]');
  if (res.music.includes('title')) {
    await g.waitForFunction(() => __MX__.audio.state.playing === 'title');
    // Title music streams on with no update() calls.
    await g.waitForTimeout(5000);
    const lvl = await g.evaluate(async () => { const A = __MX__.audio, an = A.context.createAnalyser(); A.output.connect(an); await new Promise(r => setTimeout(r, 200)); const d = new Float32Array(an.fftSize); an.getFloatTimeDomainData(d); A.output.disconnect(an); return { rms: Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length), late: A.state.late }; });
    assert.ok(lvl.rms > 0.001, 'title music audible'); assert.equal(lvl.late, 0);
  }
  await press('#help'); await press('#credits summary');
  await g.waitForFunction(() => /Built with Fish Audio/.test(document.getElementById('creditlist').textContent));
  await press('#dlg-help [data-close]');
  await g.evaluate(ch => __MX__.play(ch, 0), ch);
  await g.waitForFunction(ch => __MX__.screen === 'play' && __MX__.g?.chapter?.id === ch && __MX__.g.realTime > 0.1 && !__MX__.g.loading, ch);
  await g.evaluate(() => __MX__.range(0));
  await g.waitForFunction(() => __MX__.g.player && !__MX__.g.loading && __MX__.g.setId === 'construct');

  if (res.line) {
    await g.evaluate(id => { const g = __MX__.g; g.lines[id] ||= { who: 'neo', text: 'Test line.', emo: 'calm', int: 0.5, dir: 'test' }; g.say(id, { wait: false, radio: false, actor: g.player.id }); }, res.line);
    await g.waitForFunction(id => __MX__.audio.state.speaking && __MX__.audio.state.line === id, res.line);
    const r = await g.evaluate(async id => { let m = 0; const vis = new Set(); for (let i = 0; i < 20; i++) { await new Promise(r => setTimeout(r, 50)); const g = __MX__.g; if (!g.line) break; m = Math.max(m, __MX__.audio.mouth(g.line)); vis.add(g.line.viseme); } return { m, vis: [...vis], dur: __MX__.g.line?.dur, want: __MX__.audio.voiceDur(__MX__.g.chapter.id, id), duck: __MX__.audio.state.duck }; }, res.line);
    assert.equal(r.dur, r.want, 'the game times the line by its recording'); assert.ok(r.m > 0.3, 'mouth moves'); assert.ok(r.vis.length > 1, 'visemes change'); assert.ok(r.duck < 0.7, 'ducking');
    if (phone) await g.tap('#pause'); else await g.keyboard.press('Escape');
    await g.waitForFunction(() => __MX__.audio.state.paused);
    await g.waitForTimeout(300); if (phone) await g.tap('#resume'); else await g.keyboard.press('Escape');
    await g.waitForFunction(() => !__MX__.audio.state.paused && __MX__.audio.state.speaking);
    await g.waitForFunction(() => !__MX__.audio.state.line, null, { timeout: 30000 });
  }
  if (res.sfx.length) {
    const n0 = await g.evaluate(() => __MX__.audio.state.played);
    await g.keyboard.down('KeyW'); await g.waitForFunction(n => __MX__.audio.state.played > n, n0, { timeout: 15000 }); await g.keyboard.up('KeyW');
    await g.evaluate(() => { __MX__.g.slowmo(0.2, 3); });
    await g.waitForFunction(() => __MX__.audio.state.slow > 0.5);
    await g.evaluate(() => __MX__.g.slowmo(1));
    await g.waitForFunction(() => __MX__.audio.state.slow === 0);
    await g.evaluate(list => list.forEach((n, i) => __MX__.g.sfx(n, { at: __MX__.g.player, vol: 0.2, delay: (i % 20) * 0.05 })), res.sfx);
    await g.waitForTimeout(1500);
    assert.ok(await g.evaluate(() => __MX__.audio.state.voices) <= 40, 'voice limit holds');
  }
  if (res.music.length > 1) {
    const m = res.music.includes('tension') ? 'tension' : res.music[1];
    await g.evaluate(m => __MX__.g.music(m, { level: 0, fade: 0.3 }), m);
    await g.waitForFunction(m => __MX__.audio.state.playing === m, m);
    await g.evaluate(() => __MX__.g.intensity(1)); await g.waitForFunction(() => __MX__.audio.state.level === 1);
  }
  if (res.amb.length) { await g.evaluate(a => __MX__.g.ambience(a), res.amb[0]); await g.waitForFunction(a => __MX__.audio.state.ambience === a, res.amb[0]); }
  const st = await g.evaluate(() => ({ ...__MX__.audio.state, faults: __MX__.V.faults }));
  assert.equal(st.errors, 0); assert.deepEqual(st.faults, []); assert.equal(st.codec, 'wasm'); assert.equal(st.mobile, phone);
  assert.ok(st.pcmMB.voice + st.pcmMB.sfx + st.pcmMB.stream < 60, 'decoded memory bounded');
  // An interruption: the context stops and the runtime brings it back.
  await g.evaluate(() => __MX__.audio.context.suspend());
  await g.waitForFunction(() => __MX__.audio.state.ctx === 'running' && __MX__.audio.state.resumes > 0, null, { timeout: 5000 });
  if (res.sfx.length && res.music.length > 20) assert.deepEqual(st.missing, []);
  await g.evaluate(() => __MX__.toTitle());
  await g.waitForFunction(() => __MX__.audio.state.ambience === 'none');
  await ctx.close();

  // ---- capture mode resolves clips without decoding
  const c = await browser.newPage(); c.on('pageerror', e => errors.push(e.message));
  await c.goto(base + '?trailer=1&q=min'); await c.waitForFunction(() => window.__TRAILER__?.ready, null, { timeout: 90000 });
  const cap = await c.evaluate(async ([ch, id]) => { await __TRAILER__.load(ch); await __TRAILER__.step(1 / 30, 10); const cues = __TRAILER__.cues(); return { v: id && __TRAILER__.locate('voice', id, ch), clips: await __TRAILER__.audio.mixdown([...cues, { t: 0, type: 'line', name: id, chapter: ch }], 10), loaded: __TRAILER__.audio.state.loaded }; }, [ch, res.line]);
  if (res.line) { assert.ok(cap.v?.dur > 0); assert.ok(cap.clips.some(k => k.kind === 'voice')); }
  assert.deepEqual(cap.loaded, []);
  assert.deepEqual(errors, []);
  console.log('browser audio OK', JSON.stringify({ reverb: st.reverb, played: st.played, missing: st.missing, pcmMB: st.pcmMB }));
} finally { await browser.close(); srv.close(); }
