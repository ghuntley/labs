// Drives the mixer in a real browser and measures what comes out of each bus.
// node tests/shrek/audio/browser.mjs [--all] [--phone]     --all decodes every shipped clip
import assert from 'node:assert/strict';
import { serve } from '../tools/serve.mjs';
import { launch } from '../tools/browser.mjs';

const port = 8471, all = process.argv.includes('--all'), phone = process.argv.includes('--phone');
const server = await serve(port), browser = await launch({ args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(), errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (/audio:|Error/.test(m.text())) errors.push(m.text()); });
await page.route('**/blank', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><title>audio</title>' }));
await page.goto(`http://127.0.0.1:${port}/blank`);

const out = await page.evaluate(async ({ all, phone }) => {
  const { createAudio } = await import('/games/shrek/audio/index.js'), F = await import('/games/shrek/audio/manifest.js'), M = { voice: F.VOICE, packs: F.PACKS, cues: F.CUES };
  const { readPack, clipBytes, lips } = await import('/games/shrek/audio/pack.js'), V = await import('/games/shrek/engine/vocab.js');
  const wait = ms => new Promise(r => setTimeout(r, ms)), R = {}, log = [];
  const ctx = new AudioContext(); await ctx.resume();
  const A = createAudio({ phone }); A.attach(ctx, ctx.destination); A.volumes({ master: 0.9, music: 0.6, sfx: 0.85, voice: 1 });
  const B = A.debug().buses, meters = {};
  const meter = (name, node) => { const sp = ctx.createChannelSplitter(2), an = [0, 1].map(i => { const a = ctx.createAnalyser(); a.fftSize = 2048; sp.connect(a, i); return a; }); node.connect(sp); meters[name] = an; };
  for (const k of ['voice', 'music', 'sfx', 'ui', 'amb', 'verb', 'lim']) meter(k, B[k]);
  const buf = new Float32Array(2048);
  const rms = a => { a.getFloatTimeDomainData(buf); let s = 0; for (const v of buf) s += v * v; return Math.sqrt(s / buf.length); };
  const hear = async (name, ms = 500) => { let l = 0, r = 0; for (let t = 0; t < ms; t += 25) { await wait(25); l = Math.max(l, rms(meters[name][0])); r = Math.max(r, rms(meters[name][1])); } return { l, r, m: Math.max(l, r) }; };
  const until = async (f, ms = 8000) => { for (let t = 0; t < ms; t += 50) { if (f()) return true; await wait(50); } return false; };
  const ok = (name, cond, info = '') => { log.push(`${cond ? 'ok  ' : 'FAIL'} ${name} ${info}`); };
  const get = p => fetch('/games/shrek/assets/audio/' + p).then(r => r.arrayBuffer());

  const actor = (who, pos) => ({ id: who, who, info: V.CAST[who], h: V.CAST[who].h, size: 1, pace: 1, pos, visible: true, mode: 'walk', grounded: true, stance: 'idle', surface: 'stone', warps: 0, data: {} });
  const me = actor('fiona', [0, 0, 0]);
  const g = { chapter: { id: 'trial' }, gen: 1, state: 'play', actors: new Map([[me.id, me]]), guests: new Map(), emitters: new Map(), player: me, world: { water: [] }, set: { env: { reverb: 'cathedral' } }, ambId: 'none', musicId: 'none', control: 'walk' };
  let walk = 0; const line = { cur: null };
  const loop = setInterval(() => { me.pos[2] += walk * 0.02; if (line.cur) line.cur.t += 0.02; A.update(0.02, { pos: [0, 2, 4], fwd: [0, 0, -1] }, { g, speed: 1 }); }, 20);

  // music
  const cues = Object.keys(M.cues), layered = cues.find(c => M.cues[c].layer), first = layered || cues[0];
  if (first) {
    A.music(first, { energy: 0.2, fade: 0.1 }); ok('music starts', await until(() => A.debug().music === first));
    const h = await hear('music', 1200); ok('music is audible', h.m > 0.005, h.m.toFixed(3));
    if (layered) { const lo = A.debug().layer; A.energy(1); ok('energy raises the layer', await until(() => A.debug().layer > 0.8, 6000), `${lo} -> ${A.debug().layer.toFixed(2)}`); }
    const other = cues.find(c => c !== first);
    if (other) { A.music(other, { fade: 0.3 }); ok('music crossfades', await until(() => A.debug().music === other)); }
    A.pause(true); await wait(600); ok('pause lowers music', A.debug().duck < 0); A.pause(false); await wait(300); ok('resume restores music', A.debug().duck === 0);
  }

  // effects
  if (M.packs.sfx) {
    await A.load('trial'); await wait(300);
    ok('reverb follows the set', A.debug().space.kind === 'cathedral');
    A.sound('punch', { pos: [4, 1, 0] }); const [r, v] = await Promise.all([hear('sfx', 400), hear('verb', 400)]);
    ok('effect is audible', r.m > 0.01, r.m.toFixed(3)); ok('effect pans right', r.r > r.l * 1.3, `${r.l.toFixed(3)} ${r.r.toFixed(3)}`); ok('reverb answers under the dry sound', v.m > 0.0005 && v.m < r.m, v.m.toFixed(4));
    A.sound('ui_ok'); ok('interface sound', (await hear('ui', 300)).m > 0.005);
    let n = A.debug().played; walk = 2; await wait(2000); walk = 0; ok('footsteps follow movement', A.debug().played - n >= 3, `${A.debug().played - n}`);
    me.pos = [0, 0, 0]; me.warps++; await wait(100);
    g.emitters.set(1, { id: 1, name: 'campfire', o: { pos: [2, 0, 0] } }); ok('emitters sound', await until(() => A.debug().loops.includes('emit1')));
    g.emitters.clear(); ok('emitters stop', await until(() => !A.debug().loops.length));
    A.sound('loop_fire', { loop: true, key: 'k' }); ok('loop starts', A.debug().loops.includes('k')); A.sound('loop_fire', { stop: 'k' }); ok('loop stops', !A.debug().loops.length);
    for (const s of V.SFX) { A.sound(s, { vol: 0.2 }); await wait(8); }
    ok('voice limit holds', A.debug().voices <= (phone ? A.tune.maxVoicesPhone : A.tune.maxVoices), `${A.debug().voices}`);
    await wait(500); ok('no effect is missing', !A.debug().missing.length, A.debug().missing.join(' '));
    A.sound('roar'); await wait(100); ok('a roar ducks the music', A.debug().duck < 0);
    g.ambId = 'forest_day'; A.ambience('forest_day'); ok('ambience starts', await until(() => A.debug().amb === 'forest_day'));
    ok('ambience is audible', (await hear('amb', 2500)).m > 0.001);
    ok('cache stays bounded', A.debug().cacheMb <= (phone ? A.tune.sfxCacheMbPhone : A.tune.sfxCacheMb) + 2, A.debug().cacheMb.toFixed(1));
    const L = A.locate('sound', 'punch'); ok('locate finds effects', L && L.dur > 0);
  }

  // speech
  const chs = Object.keys(M.voice).filter(c => c !== 'barks');
  if (chs.length) {
    const ch = chs[0], pk = readPack(await get(`voice/${ch}.mp3`)), ids = Object.keys(pk.index.clips).filter(i => pk.index.clips[i][2] > 2.5);
    g.chapter = { id: ch }; await A.load(ch); await A.load('barks');
    const id = ids[0]; ok('line length', A.length(ch, id) === pk.index.clips[id][2]);
    {   // the loudness track must sit on the sound this browser decodes
      const dec = new OfflineAudioContext(1, 1, 24000), score = new Array(9).fill(0);
      for (const k of ids.slice(0, 12)) {
        const c = pk.index.clips[k], x = (await dec.decodeAudioData(clipBytes(pk, c))).getChannelData(0), L = lips(c).speech.loud;
        const e = Array.from(L, (_, i) => { let s = 0; for (let n = Math.max(0, i * 960 - 480); n < Math.min(x.length, i * 960 + 480); n++) s += x[n] * x[n]; return Math.max(-50, 10 * Math.log10(s / 960 + 1e-10)); });
        for (let d = -4; d <= 4; d++) {
          let sa = 0, sb = 0, ab = 0, aa = 0, bb = 0, n = 0;
          for (let i = 4; i < L.length - 4; i++) { const a = L[i], b = e[i + d]; sa += a; sb += b; ab += a * b; aa += a * a; bb += b * b; n++; }
          score[d + 4] += (ab - sa * sb / n) / Math.sqrt((aa - sa * sa / n) * (bb - sb * sb / n) + 1e-9);
        }
      }
      const lag = (score.indexOf(Math.max(...score)) - 4) * 40; ok('speech tracks sit on the decoded sound', lag === 0, `${lag} ms`);
    }
    const L1 = line.cur = { id, t: 0, dur: A.length(ch, id), by: me }; A.say(ch, L1);
    let open = 0; const seen = new Set(); const iv = setInterval(() => { open = Math.max(open, A.mouth(L1)); seen.add(L1.viseme); }, 20);
    const h = await hear('voice', 1500); clearInterval(iv);
    ok('speech is audible', h.m > 0.02, h.m.toFixed(3)); ok('mouth moves', open > 0.4 && seen.size > 2, [...seen].join(''));
    const sp = A.speech(L1); ok('speech track follows playback', sp?.segs.length && L1.heard > 1 && L1.heard < 2.5, `${L1.heard?.toFixed(2)}`);
    if (first) ok('speech ducks music', A.debug().duck === A.tune.duckMusicDb, `${A.debug().duck}`);
    if (M.voice.barks) {
      const bk = readPack(await get('voice/barks.mp3')), bid = Object.keys(bk.index.clips)[0];
      A.say('barks', { id: bid, t: 0, dur: 1, bark: true }); ok('a bark yields to the story', A.debug().talking.join() === id);
      A.pause(true); await wait(300); ok('pause silences speech', (await hear('voice', 200)).m < 0.002); A.pause(false); ok('resume continues speech', (await hear('voice', 500)).m > 0.01);
      A.hush(L1); line.cur = null; await wait(400); ok('hush ends speech', !A.debug().talking.length && (await hear('voice', 200)).m < 0.002);
      const L2 = { id: bid, t: 0, dur: A.length('barks', bid), bark: true, chapter: 'barks' }; A.say('barks', L2);
      ok('bark plays', (await hear('voice', 500)).m > 0.005); ok('bark ducks lightly', A.debug().duck === A.tune.duckBarkDb, `${A.debug().duck}`); A.hush(L2);
    } else { A.hush(L1); line.cur = null; }
    const L3 = line.cur = { id: ids[1] || id, t: 0, dur: 3 }; A.say(ch, L3); await wait(300); A.hush(); line.cur = null; await wait(300);
    ok('hush() clears everything', !A.debug().talking.length);
    A.unload(ch); ok('unload frees the chapter', !A.debug().packs.includes(ch));
  }
  // consecutive sung lines keep time with each other
  if (chs.length) {
    const pk = readPack(await get(`voice/${chs[0]}.mp3`)), c = Object.values(pk.index.clips).find(c => c[2] > 2.5);
    const clip = new Uint8Array(clipBytes(pk, c)), e = [0, clip.length, 1.2, 0, c[4], c[5], c[6], 1, '', [120, 0.1, 1.8]];
    const j = new TextEncoder().encode(JSON.stringify({ ch: 'song', clips: { a: e, b: e } })), out = new Uint8Array(clip.length + j.length + 8);
    out.set(clip); out.set(j, clip.length); new DataView(out.buffer).setUint32(out.length - 8, j.length, true); out.set([83, 72, 82, 75], out.length - 4);
    const S = createAudio({ phone, manifest: { voice: { song: 1 }, packs: {}, cues: {} }, fetch: async () => out.buffer.slice(0) }); S.attach(ctx, ctx.destination);
    await S.load('song'); await wait(300);
    const l1 = { id: 'a', t: 0, dur: 1.2 }, l2 = { id: 'b', t: 0, dur: 1.2 };
    S.say('song', l1); await wait(100); const t1 = S.debug().chain; ok('a song ducks the score deeply', S.debug().duck === S.tune.duckSungDb);
    await wait(1200); l1.t = 1.2; S.hush(l1); await wait(200); S.say('song', l2);
    const t2 = S.debug().chain; ok('the next sung line follows on the beat', t1 && Math.abs(t2 - t1 - 1.7) < 0.01, `${(t2 - t1).toFixed(3)}`);
    S.dispose();
  }
  clearInterval(loop); A.stopAll(); await wait(1200);
  const end = await hear('lim', 300); ok('stopAll silences the mix', end.m < 0.003, end.m.toFixed(4));

  // every clip decodes to the length it claims
  if (all) {
    const dec = new OfflineAudioContext(1, 1, 24000); let n = 0; const bad = [];
    const check = async (name, b, min) => { try { const d = await dec.decodeAudioData(b); n++; if (d.duration < min - 0.05) bad.push(`${name} ${d.duration.toFixed(2)}<${min}`); } catch (e) { bad.push(`${name} ${e.message}`); } };
    for (const ch in M.voice) { const pk = readPack(await get(`voice/${ch}.mp3`)); for (const [id, c] of Object.entries(pk.index.clips)) await check(`${ch}/${id}`, clipBytes(pk, c), c[2]); }
    if (M.packs.sfx) { const pk = readPack(await get('sfx.mp3')); for (const [id, l] of Object.entries(pk.index.clips)) for (const c of l) await check(id, clipBytes(pk, c), c[2] + (c[4] || 0)); }
    if (M.packs.amb) { const pk = readPack(await get('amb.mp3')); for (const [id, c] of Object.entries(pk.index.clips)) await check(id, clipBytes(pk, c), c[2] + c[4]); }
    for (const [id, c] of Object.entries(M.cues)) { await check(id, await get(`music/${id}.mp3`), c.len + c.pad); if (c.layer) await check(id + '.hi', await get(`music/${id}.hi.mp3`), c.len + c.pad); }
    ok(`decoded ${n} clips`, !bad.length, bad.slice(0, 10).join('; '));
  }
  A.dispose(); R.log = log; return R;
}, { all, phone });

console.log(out.log.join('\n'));
await browser.close(); server.close();
assert.deepEqual(errors, []);
assert.deepEqual(out.log.filter(l => l.startsWith('FAIL')), []);
