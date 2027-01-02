// A loaded trailer: description, checkout, work folder, audio bank and timeline.
import fs from 'node:fs';
import path from 'node:path';
import { WORK, mkdir, exists, fail, loadModule, findRepo, resolveRoot, gitInfo, hash, parseSize, readJSON, writeJSON, log } from '../lib/util.mjs';
import { resolveTarget } from '../lib/shots.mjs';
import { openStage, Session } from '../lib/session.mjs';
import { normGfx } from '../lib/capture.mjs';
import { AudioBank, envelope, seconds, rawBuf, SR } from '../lib/audio.mjs';
import { plan, PlanError } from './timeline.mjs';
import { spokenPart } from '../shared/audio.mjs';

export const asList = v => (v === undefined || v === null || v === false ? [] : Array.isArray(v) ? v : [v]);

export async function openProject(file, o = {}) {
  if (!file) fail('name a trailer file (studio trailer init <slug> writes one)');
  file = path.resolve(file);
  let doc = await loadModule(file);
  if (typeof doc === 'function') doc = await doc(o);
  const repo = o.root ? path.resolve(o.root) : findRepo();
  const T = await resolveTarget(file, repo, { adapter: o.adapter, game: o.game });
  const R = resolveRoot({ root: o.root, rev: o.rev || doc.rev, baseline: o.baseline }, T.slug);
  if (!T.meta.path && !exists(path.join(R.root, 'games', T.slug))) fail(`games/${T.slug} not found in ${R.root}`);
  const git = gitInfo(R.root, T.slug);
  const dir = path.dirname(file), name = path.basename(file).replace(/\.\w+$/, '');
  const work = mkdir(path.resolve(o.work || doc.work || path.join(WORK, 'trailer', name === 'trailer' ? T.slug : `${T.slug}-${name}`)));
  const gfx = normGfx(o.gfx || doc.gfx);
  const adapterHash = T.adapter ? hash(...fs.readdirSync(path.dirname(T.adapter)).filter(f => /\.m?js$/.test(f) && (f === path.basename(T.adapter) || (!/shots|test|trailer|spec|loop|capture/.test(f) && fs.readFileSync(path.join(path.dirname(T.adapter), path.basename(T.adapter)), 'utf8').includes(f.replace(/\.m?js$/, ''))))).map(f => fs.readFileSync(path.join(path.dirname(T.adapter), f)))) : 'generic';

  let stage = null, audioSession = null;
  const P = {
    file, dir, doc, slug: T.slug, adapter: T.adapter, meta: T.meta, root: R.root, repo: R.repo, baseline: R.baseline, git, work, gfx, adapterHash, o,
    title: doc.title || T.meta.title || T.slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
    tier: o.tier || doc.tier || 'high', size: parseSize(o.size || doc.size, [1920, 1080]),
    async stage(extra = {}) {
      if (Object.keys(extra).length) return openStage({ root: R.root, slug: T.slug, adapter: T.adapter, meta: T.meta, gfx, gl: o.gl, baseline: R.baseline, commit: git.commit, timeout: o.timeout || 900, verbose: o.verbose, query: o.query, ...extra });
      return (stage ||= await P.stage({ timeout: o.timeout || 900 }));
    },
    session() { return (audioSession ||= (async () => { const st = await P.stage(); return new Session(st, { tier: 'min', w: 320, h: 180, mode: 'audio', query: st.query('min', { demo: doc.demo, query: doc.query }) }).open(); })()); },
    path: f => path.join(work, f),
    // Finds a media file named in the description.
    find(f) {
      for (const c of path.isAbsolute(f) ? [f] : [path.resolve(dir, f), path.join(R.root, 'games', T.slug, f), path.join(R.root, f), path.join(work, f)]) if (exists(c)) return c;
      return fail(`file not found: ${f}`);
    },
    async close() { if (audioSession) await (await audioSession.catch(() => null))?.close(); audioSession = null; await stage?.close(); stage = null; },
    async releaseAudio() { if (audioSession) await (await audioSession.catch(() => null))?.close(); audioSession = null; },
  };
  const bank = (P.bank = new AudioBank({ root: R.root, repo: R.repo, slug: T.slug, dirs: [dir], manifest: doc.voices, session: () => P.session() }));
  cacheBank(bank, path.join(work, 'audio'), hash(git.stamp, adapterHash));

  // Tempo may come from the music.
  let bpm = o.bpm || (typeof doc.bpm === 'number' ? doc.bpm : undefined);
  const first = asList(doc.music)[0];
  if (!bpm && first && (doc.bpm === 'auto' || doc.bpm === undefined)) {
    const m = typeof first === 'string' ? { track: first } : first;
    bpm = m.bpm;
    if (!bpm && (m.track || m.id) && !m.file) {
      const t = (await bank.tracks().catch(() => [])).find(t => t.id === (m.track || m.id));
      bpm = t?.bpm;
    }
    if (!bpm && doc.bpm === 'auto') {
      const { detectTempo } = await import('./mix.mjs');
      const a = await bank.music(m.file ? m : m.track || m.id, 32);
      bpm = a.meta?.bpm || Math.round(detectTempo(a.pcm).bpm * 2) / 2;
      log(`tempo ${bpm} bpm from ${m.file || m.track || m.id}`);
    }
  }
  P.bpm = bpm || 120;
  P.plan = (extra = {}) => { try { return (P.tl = plan(doc, { bpm: P.bpm, fps: o.fps, duration: o.duration, fit: o.fit, ...extra })); } catch (e) { if (e instanceof PlanError) fail(e.message); throw e; } };
  return P;
}

// Keeps decoded game audio on disk so re-editing needs no browser.
function cacheBank(bank, dir, stamp) {
  const wrap = (name, keyOf) => {
    const orig = bank[name].bind(bank);
    bank[name] = async (...a) => {
      const k = path.join(dir, `${name}-${hash(stamp, keyOf(...a))}`);
      const meta = readJSON(k + '.json', null);
      if (meta) {
        if (meta.none) return meta.value;
        const b = fs.readFileSync(k + '.f32'); const pcm = new Float32Array(b.length / 4); new Uint8Array(pcm.buffer).set(b);
        return name === 'sfx' ? pcm : { pcm, meta: meta.meta };
      }
      const r = await orig(...a);
      mkdir(dir);
      if (r === null || r === undefined) { writeJSON(k + '.json', { none: true, value: null }); return r; }
      const pcm = name === 'sfx' ? r : r.pcm;
      fs.writeFileSync(k + '.f32', rawBuf(pcm)); writeJSON(k + '.json', { meta: r.meta || {} });
      return r;
    };
  };
  const memo = name => { const orig = bank[name].bind(bank); bank[name] = async () => { const k = path.join(dir, `${name}-${stamp}.json`); const c = readJSON(k, null); if (c) return c; const v = await orig(); writeJSON(k, v); return v; }; };
  const direct = q => q && typeof q === 'object' && (q.file || q.url || q.audio);
  const stampOf = q => { if (!direct(q)) return q; const f = q.file || q.url || q.audio; try { const st = fs.statSync(path.resolve(bank.dirs[0] || '.', f)); return [q, st.size, st.mtimeMs]; } catch { return q; } };
  wrap('voice', q => (typeof q === 'object' ? stampOf({ id: q.id, line: q.line, text: q.text, speaker: q.speaker, file: q.file, offset: q.offset, duration: q.duration, byteOffset: q.byteOffset, byteLength: q.byteLength }) : q));
  wrap('music', (q, sec) => [typeof q === 'object' ? stampOf({ track: q.track, id: q.id, name: q.name, file: q.file, offset: q.offset, duration: q.duration }) : q, sec]);
  wrap('sfx', (c, sec) => [c, sec]);
  if (!bank.manifest) { memo('lines'); }
  memo('tracks'); memo('has');
}

// ------------------------------------------------------------------ voice placement
export const voiceQuery = v => (typeof v === 'string' ? v : v.file ? v : v.id !== undefined || v.line !== undefined ? (v.speaker ? { id: v.id, line: v.line, speaker: v.speaker } : v.id ?? v.line) : { text: v.text, speaker: v.speaker });

// Every spoken line with its place on the timeline: [{ t, from, dur, pcm, meta, spec, sync }].
export async function placeVoices(P) {
  if (P._voices) return P._voices;
  const { doc, tl } = P, out = [];
  const add = async (v, t, extra = {}) => {
    if (typeof v === 'string') v = { line: v };
    const a = await P.bank.voice(voiceQuery(v));
    const len = seconds(a.pcm), from = v.from ? tl.clock.span(v.from) : 0;
    let dur = Math.min(len - from, v.dur !== undefined ? tl.clock.span(v.dur) : v.to !== undefined ? tl.clock.span(v.to) - from : Infinity);
    if (!(dur > 0)) fail(`voice "${a.meta.text || a.meta.id}" is trimmed to nothing`);
    const item = { t, from, dur, pcm: a.pcm.subarray(Math.round(from * SR) * 2, Math.round((from + dur) * SR) * 2), meta: { ...a.meta, text: v.caption || spokenPart(a.meta.text, from, from + dur, len) }, spec: v, ...extra };
    out.push(item); return item;
  };
  // Lines attached to shots travel with them.
  for (const sh of tl.shots.values()) for (const v0 of asList(sh.say)) {
    const v = typeof v0 === 'string' ? { line: v0 } : v0, at = tl.clock.span(v.t ?? v.at ?? 0);
    const cut = tl.cuts.find(c => c.shot === sh.id && at >= c.in - 1e-6 && at < c.in + c.dur * c.rate) || tl.cuts.find(c => c.shot === sh.id);
    const item = await add(v, cut ? cut.t + (at - cut.in) / cut.rate : null, { shot: sh.id, local: at, sync: v.sync !== false });
    if (!cut) item.silent = true;
  }
  let prev = null;
  for (const v0 of asList(doc.voice || doc.lines)) {
    const v = typeof v0 === 'string' ? { line: v0 } : v0;
    let t;
    if (v.t !== undefined || v.at !== undefined) t = tl.clock.at(v.t ?? v.at);
    else if (v.end !== undefined) { const a = await P.bank.voice(voiceQuery(v)); t = tl.clock.at(v.end) - Math.min(seconds(a.pcm) - (v.from || 0), v.dur !== undefined ? tl.clock.span(v.dur) : Infinity); }
    else t = prev ? prev.t + prev.dur + tl.clock.span(v.gap ?? 0.25) : 0.5;
    prev = await add(v, t, { sync: !!v.sync });
  }
  // Lines the game spoke during a cut, when asked for.
  for (const c of tl.cuts) {
    if (c.kind !== 'shot' || !(c.gameVoice ?? doc.gameVoice)) continue;
    for (const q of P.cuesOf?.(c.shot) || []) {
      if (q.voice === undefined || q.t < c.in - 0.05 || q.t >= c.in + c.dur * c.rate) continue;
      try { await add({ id: String(q.voice) }, c.t + Math.max(0, q.t - c.in) / c.rate, { game: true }); } catch (e) { log(`  skipped game voice ${q.voice}: ${e.message}`); }
    }
  }
  out.sort((a, b) => (a.t ?? 1e9) - (b.t ?? 1e9));
  return (P._voices = out);
}

// Lip-sync actions for one shot.
export function syncActions(P, sh, voices) {
  const acts = [];
  const { tl } = P;
  const mk = (v, local) => {
    const env = envelope(v.pcm), m = v.meta;
    const args = { id: m.id ?? v.spec.id ?? v.spec.line, line: m.id ?? v.spec.line, text: m.text, speaker: m.speaker, direction: m.direction, duration: +v.dur.toFixed(3), env, who: v.spec.who ?? (typeof v.spec.sync === 'string' ? v.spec.sync : undefined), delay: +Math.max(0, local).toFixed(3) };
    if (local < 0) args.env = env.slice(Math.round(-local * 50));
    for (const k of Object.keys(args)) if (args[k] === undefined) delete args[k];
    return { t: 0, do: 'say', args };
  };
  for (const v of voices) {
    if (!v.sync) continue;
    if (v.shot) { if (v.shot === sh.id) acts.push(mk(v, v.local)); continue; }
    const c = tl.cuts.find(c => c.shot === sh.id && v.t < c.t + c.dur && v.t + v.dur > c.t);
    if (c) acts.push(mk(v, c.in + (v.t - c.t) * c.rate));
  }
  return acts;
}

