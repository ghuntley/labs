// Replays a stretch of a chapter through the real mixer offline and writes the result, for judging the mix.
//   node tests/the-matrix/audio/replay.mjs <chapter> [--from 30] [--sec 40] [--out /tmp/replay] [--stems] [--set musicGain=1.2,...]
// --stems also renders voice, music and effects on their own. Needs playwright-core and Chrome.
import { createRequire } from 'node:module';
import { mkdirSync, writeFileSync } from 'node:fs';
import { serve } from '../tools/serve.mjs';
import { autoplay } from '../../../games/the-matrix/core/headless.js';
import { Game } from '../../../games/the-matrix/core/game.js';
import { reverbFor } from '../../../games/the-matrix/audio/space.js';

const req = createRequire(import.meta.url);
let pw; for (const p of [process.env.PW, 'playwright-core', 'playwright', '/tmp/pw/node_modules/playwright-core'].filter(Boolean)) { try { pw = req(p); break; } catch {} }
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; };
const ch = process.argv[2], from = +arg('from', 0), sec = +arg('sec', 40), out = arg('out', '/tmp/replay');
const tune = Object.fromEntries(arg('set', '').split(',').filter(Boolean).map(s => s.split('=')).map(([k, v]) => [k, +v]));

// ---- record what the chapter asks for
const log = [], ev = Game.prototype.event;
const state = { music: 'none', level: 0.5, amb: 'none' };
Game.prototype.event = function (type, d = {}) {
  const t = this.realTime - from;
  if (t < 0) {
    if (type === 'music') { state.music = d.id; if (d.level != null) state.level = d.level; }
    if (type === 'intensity') state.level = d.level;
    if (type === 'ambience') state.amb = d.id;
  } else if (t < sec) {
    if (type === 'sfx') log.push({ t, type, name: d.name, o: { vol: d.o?.vol, rate: d.o?.rate, pos: d.o?.pos && [...d.o.pos], surface: d.o?.surface } });
    else if (type === 'music' || type === 'ambience' || type === 'intensity') log.push({ t, type, id: d.id, level: d.level, fade: d.fade });
    else if (type === 'line') log.push({ t, type, id: d.line.id, chapter: d.chapter, radio: d.line.radio, pos: d.line.actorRef && [...d.line.actorRef.pos] });
    else if ((type === 'lineEnd' || type === 'lineStop')) log.push({ t, type, id: d.line?.id });
  }
  return ev.call(this, type, d);
};
let n = 0, first = null;
const STOP = {};
try {
  await autoplay(ch, { each: g => {
    const t = g.realTime - from;
    if (t >= sec) throw STOP;
    if (t < -0.1 || n++ % 3) return;
    const c = { t: Math.max(0, t), type: 'tick', pos: [...g.cam.pos], fwd: [...g.cam.forward], scale: g.scale, rev: reverbFor(g.setDef, g.ambId, g.lookId), pl: g.player && [...g.player.pos], sp: g.player?.speed || 0, follow: g.cam.mode === 'follow' && !g.cine,
      mat: g.player && g.world?.ground?.(g.player.pos[0], g.player.pos[1] + 0.2, g.player.pos[2])?.mat };
    if (t < 0) first = c; else log.push(c);
  } });
} catch (e) { if (e !== STOP) throw e; }
log.sort((a, b) => a.t - b.t);

// ---- render
const srv = await serve(0), base = `http://127.0.0.1:${srv.address().port}/games/the-matrix/`;
const browser = await pw.chromium.launch({ executablePath: process.env.CHROME || '/usr/local/bin/google-chrome', args: ['--no-sandbox'] });
try {
  const p = await browser.newPage();
  p.on('console', m => { if (/audio|rror/.test(m.text())) console.log(m.text()); });
  await p.route(base + 'audio/blank', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await p.goto(base + 'audio/blank');
  mkdirSync(out, { recursive: true });
  const stems = process.argv.includes('--stems') ? ['mix', 'voice', 'music', 'sfx'] : ['mix'];
  for (const stem of stems) {
    const b64 = await p.evaluate(async ({ ch, log, sec, state, first, stem, tune }) => {
      const { createAudio, BANK, MIX } = await import('./index.js');
      const { wasmCodec } = await import('./codec.js');
      Object.assign(MIX, tune);
      const codec = window.codec ||= await wasmCodec(await (await fetch('../assets/audio/opus.wasm')).arrayBuffer());
      const SR = 44100, c = new OfflineAudioContext(2, Math.ceil(SR * sec), SR);
      const g = { chapter: { id: ch }, actors: new Map(), emitters: new Map(), state: 'play', cam: { mode: 'follow' }, player: null, setDef: {} };
      const A = createAudio({ codec, game: () => g });
      A.attach(c, c.destination);
      if (stem !== 'mix') A.setVolumes({ voice: stem === 'voice' ? 1 : 0, music: stem === 'music' ? 0.6 : 0, sfx: stem === 'sfx' ? 0.85 : 0 });
      await A.loadChapter(ch);
      // warm every file this stretch needs
      for (const e of [{ type: 'music', id: state.music }, { type: 'ambience', id: state.amb }, ...log]) {
        if (e.type === 'music' && BANK.music[e.id]) A.music(e.id); if (e.type === 'ambience' && BANK.amb[e.id]) A.ambience(e.id);
        if (e.type === 'music' || e.type === 'ambience') await new Promise(r => setTimeout(r, 30));
      }
      A.stopAll();
      const hero = { pos: [0, 0, 0], speed: 0, mode: 'ground', visible: true, alive: true };
      const tick = (e, dt) => {
        A.reverb({ preset: e.rev.name, wet: e.rev.wet });
        if (e.pl) { hero.pos = e.pl; hero.speed = e.sp; hero.surface = e.mat; g.player = hero; g.actors.set('p', hero); }
        g.cam.mode = e.follow ? 'follow' : 'shot'; g.scaleTarget = e.scale;
        A.update(dt, { pos: e.pos, fwd: e.fwd }, { scale: e.scale, g });
      };
      if (first) tick(first, 0);
      A.music(state.music, { level: state.level, fade: 0.05 }); A.ambience(state.amb, { fade: 0.05 });
      await new Promise(r => setTimeout(r, 50));
      let i = 0, line = null; const lines = {};
      const run = async until => {
        let wait = false;
        for (; i < log.length && log[i].t <= until; i++) {
          const e = log[i];
          if (line) line.t = e.t - line.at;
          if (e.type === 'tick') tick(e, 0.1);
          else if (e.type === 'sfx') A.sfx(e.name, e.o);
          else if (e.type === 'music') { A.music(e.id, e); wait = true; }
          else if (e.type === 'ambience') { A.ambience(e.id, e); wait = true; }
          else if (e.type === 'intensity') A.intensity(e.level);
          else if (e.type === 'line') { const l = lines[e.id] = { id: e.id, t: 0, at: e.t, radio: e.radio, chapter: e.chapter, pos: e.pos, actorRef: e.pos && { pos: e.pos } }; if (e.chapter !== 'barks') line = l; A.say(e.chapter, l); }
          else if (e.type === 'lineEnd' || e.type === 'lineStop') { const l = lines[e.id]; if (l) { l.t = e.t - l.at; A.stopVoice(l); if (l === line) line = null; } else if (!e.id) { A.stopVoice(); line = null; } }
        }
        if (wait) await new Promise(r => setTimeout(r, 5));
      };
      await run(0);
      for (let k = 1; k * 0.05 < sec - 0.1; k++) c.suspend(k * 0.05).then(async () => { await run(k * 0.05); c.resume(); });
      const b = await c.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), pcm = new Int16Array(L.length * 2);
      for (let j = 0; j < L.length; j++) { pcm[2 * j] = Math.max(-1, Math.min(1, L[j])) * 32767; pcm[2 * j + 1] = Math.max(-1, Math.min(1, R[j])) * 32767; }
      const u = new Uint8Array(pcm.buffer); let s = ''; for (let j = 0; j < u.length; j += 32768) s += String.fromCharCode.apply(null, u.subarray(j, j + 32768));
      return btoa(s);
    }, { ch, log, sec, state, first, stem, tune });
    const d = Buffer.from(b64, 'base64'), h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
    h.writeUInt32LE(44100, 24); h.writeUInt32LE(44100 * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
    const f = `${out}/${ch}-${from}-${stem}.wav`; writeFileSync(f, Buffer.concat([h, d])); console.log(f);
  }
} finally { await browser.close(); srv.close(); }
