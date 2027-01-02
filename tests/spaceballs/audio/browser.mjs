// Exercises the sound engine in Chrome: decoding, offline rendering, loop seams, crossfades, layers, voice caps and the live band.
// node tests/spaceballs/audio/browser.mjs [--all]
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const srv = await serve(0), b = await launch(), errors = [];
try {
  const p = await b.newPage();
  p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.route('**/favicon.ico', r => r.fulfill({ status: 204 }));
  await p.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/js/audio/ids.js`);
  const r = await p.evaluate(async all => {
    const A = await import('/games/spaceballs/js/audio/index.js'), B = await import('/games/spaceballs/js/audio/bank.js');
    const rms = (buf, a = 0, z = buf.duration) => { const d = buf.getChannelData(0), i0 = Math.floor(a * buf.sampleRate), i1 = Math.min(d.length, Math.floor(z * buf.sampleRate)); let s = 0, pk = 0; for (let i = i0; i < i1; i++) { s += d[i] * d[i]; pk = Math.max(pk, Math.abs(d[i])); } return { rms: Math.sqrt(s / Math.max(1, i1 - i0)), pk }; };
    const out = { levels: {}, quiet: [] };
    const names = Object.keys(B.FX_BANK), some = all ? names : ['laser', 'explode', 'laugh', 'boing', 'sting', 'click', 'coin', 'sadTrombone'];
    for (let i = 0; i < some.length; i += 8) {
      const grp = some.slice(i, i + 8), buf = await A.renderOffline(grp.map((n, k) => ({ t: k * 5 + 0.5, sfx: n })), grp.length * 5 + 0.5, 22050);
      grp.forEach((n, k) => { const L = rms(buf, k * 5 + 0.5, k * 5 + 5.5); out.levels[n] = +L.pk.toFixed(2); if (L.pk < 0.02) out.quiet.push(n); });
    }
    const mus = all ? Object.keys(B.MUSIC_BANK) : ['theme', 'action', 'romance'];
    out.music = {};
    for (const m of mus) {
      const M = B.MUSIC_BANK[m], buf = await A.renderOffline([{ t: 0, music: m, at: M.len - 1.5 }], 3, 22050);
      const a = rms(buf, 0.5, 1.5), z = rms(buf, 1.5, 2.5), seam = rms(buf, 1.48, 1.52);
      out.music[m] = [+a.rms.toFixed(3), +z.rms.toFixed(3)]; if (a.rms < 0.003 || z.rms < 0.003 || seam.rms < 0.0005) out.quiet.push('music ' + m);
    }
    const calm = await A.renderOffline([{ t: 0, music: 'action' }], 4, 22050), hot = await A.renderOffline([{ t: 0, music: 'action' }, { t: 0.01, heat: 1 }], 4, 22050);
    out.heat = [rms(calm, 2, 4).rms, rms(hot, 2, 4).rms];
    for (const a of all ? Object.keys(B.AMB_BANK) : ['space', 'diner']) { const L = rms(await A.renderOffline([{ t: 0, amb: a }], 2, 22050), 0.5, 2); out.levels['amb ' + a] = +L.rms.toFixed(4); if (L.rms < 0.001) out.quiet.push('amb ' + a); }
    for (const l of all ? Object.keys(B.LOOP_BANK) : ['engine', 'hum']) { const buf = await A.renderOffline([{ t: 0, loop: l, id: 1, vol: 1 }, { t: 3.5, loop: l, id: 1, stop: true }], 4.5, 22050); const on = rms(buf, 2.5, 3.5), off = rms(buf, 4.2, 4.5); if (on.rms < 0.002 || off.rms > 0.002) out.quiet.push(`loop ${l} ${on.rms} ${off.rms}`); }
    out.grooves = {};
    for (const k of Object.keys((await import('/games/spaceballs/js/audio/band.js')).GROOVES)) { const L = rms(await A.renderOffline([{ t: 0, groove: k, bpm: 110, dur: 4 }], 4, 22050)); out.grooves[k] = +L.rms.toFixed(3); if (L.rms < 0.005) out.quiet.push('groove ' + k); }
    const pan = await A.renderOffline([{ t: 0, sfx: 'beep', pan: 1 }], 0.5, 22050); let R = 0; for (const v of pan.getChannelData(1)) R = Math.max(R, Math.abs(v)); out.pan = [rms(pan).pk, R];

    // live
    const c = new AudioContext(); await c.resume(); const bus = () => { const g = c.createGain(); g.connect(c.destination); return g; };
    const S = new A.Sound(c, { music: bus(), sfx: bus(), amb: bus() }), wait = ms => new Promise(r => setTimeout(r, ms));
    const until = async (f, ms = 8000) => { for (let t = 0; t < ms && !f(); t += 50) await wait(50); return !!f(); };
    await S.load('arrival');
    S.music('wedding'); out.live1 = await until(() => S.cur?.id === 'wedding');
    await wait(600); S.music('none', { now: true, fade: 0.05 }); out.cut = !S.cur; await wait(200);
    S.music('wedding', { now: true, fade: 0.05 }); await until(() => S.cur); out.resumed = S.posOf(S.cur, c.currentTime);
    S.music('action'); S.intensity(1); out.layer = await until(() => S.cur?.id === 'action' && S.cur.hot);
    S.ambience('bridge'); out.amb = await until(() => S.ambCur);
    await Promise.all(names.slice(0, 60).map(n => S.warm(n, 1)));
    for (const n of names.slice(0, 60)) S.sfx(n, { vol: 0.5, pan: 0.3, dist: 20 });
    out.voices = S.voices.length; out.max = S.maxVoices;
    S.sfx('noSuchSound');
    const hs = Array.from({ length: 9 }, () => S.loop('engine', { vol: 0.3 })); out.loops = S.held.size; hs[8].set(0.5, 1.2); hs.forEach(h => h.stop()); out.loopsLeft = S.held.size;
    const s = { kind: 'rhythm', groove: 'vaudeville', beat: 0.5, spb: 0.25, t: 0, t0: 0.2, end: 6, notes: [] }, g = { activity: { s } };
    S.event({ type: 'play', on: true, id: 'rhythm' }, g); out.band = await until(() => s.backing);
    let played = 0; const note = S.note.bind(S); S.note = (...a) => { played++; note(...a); };
    for (let i = 0; i < 40; i++) { s.t += 0.03; S.update(0.03, g); await wait(30); }
    out.played = played; S.event({ type: 'play', on: false, id: 'rhythm' }, g); out.bandOff = !s.backing && !S.groove;
    S.music('funk'); await until(() => S.cur?.id === 'funk'); S.intensity(1); await S.warmBand(); played = 0;
    for (let i = 0; i < 20; i++) { S.update(0.03, { activity: null }); await wait(30); } out.drive = played;
    S.pause(true); S.pause(false); S.stop(); out.stopped = !S.cur && !S.ambCur;
    for (const m of ['theme', 'mob', 'sad', 'shop', 'duel', 'chase']) { S.music(m, { fade: 0.05 }); await until(() => S.cur?.id === m); }
    out.kept = S.tracks.size; out.clipMB = S.clipBytes / 1048576;
    await c.close(); return out;
  }, process.argv.includes('--all'));
  console.log(JSON.stringify(r));
  assert.deepEqual(r.quiet, []); assert.deepEqual(errors, []);
  assert.ok(r.heat[1] > r.heat[0] * 1.05, 'intensity adds a layer'); assert.ok(r.pan[1] > r.pan[0] * 2, 'pan');
  for (const k of ['live1', 'cut', 'layer', 'amb', 'band', 'bandOff', 'stopped']) assert.ok(r[k], k);
  assert.ok(r.resumed > 0.5); assert.ok(r.voices <= r.max); assert.ok(r.loops <= 6 && r.loopsLeft === 0); assert.ok(r.played > 5 && r.drive > 0); assert.ok(r.kept <= 5);
  // inside the game
  const q = await b.newPage({ viewport: { width: 640, height: 360 } });
  q.on('pageerror', e => errors.push(e.message)); q.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await q.route(/\/(sdk|realtime)\//, r => r.abort());
  await q.goto(`http://127.0.0.1:${srv.address().port}/games/spaceballs/?q=min`);
  await q.waitForSelector('body[data-screen=menu]', { state: 'attached', timeout: 60000 });
  await q.keyboard.press('ShiftLeft'); await q.mouse.click(5, 5);
  const until = f => q.waitForFunction(f, null, { timeout: 30000 });
  await until(() => __SB__.mix.sound?.cur?.id === 'theme');
  await q.evaluate(() => { __SB__.launch('breakout', 0); });
  await until(() => __SB__.mix.sound.cur && __SB__.mix.sound.cur.id === __SB__.g?.music_ && __SB__.mix.sound.ambCur);
  await q.evaluate(() => { __SB__.pause(true); }); assert.ok(await q.evaluate(() => __SB__.mix.sound.paused));
  await q.evaluate(() => { __SB__.pause(false); });
  await q.evaluate(async () => { const { demoChapter } = await import('/games/spaceballs/js/play/demo.js'); __SB__.launch('dev', 0, 0, { chapter: demoChapter('rhythm'), auto: true }); });
  await until(() => __SB__.g?.activity?.s.backing && __SB__.mix.sound.groove.i > 8);
  const drift = await q.evaluate(() => { const S = __SB__.mix.sound, Q = S.groove; return Math.abs(S.c.currentTime - (Q.s.t - Q.s.t0) - Q.zero); });
  assert.ok(drift < 0.2, `band drift ${drift}`);
  await until(() => !__SB__.g?.activity && !__SB__.mix.sound.groove);
  assert.deepEqual(errors, []);
  console.log('audio OK');
} finally { await b.close(); srv.close(); }
