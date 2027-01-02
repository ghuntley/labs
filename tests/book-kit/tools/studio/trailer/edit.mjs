// Assembles rendered chunks, cards and the mix into the finished file.
import fs from 'node:fs';
import path from 'node:path';
import { mkdir, exists, readJSON, writeJSON, log, hash, ffmpeg, fail, fmtBytes, copyAtomic, WORK } from '../lib/util.mjs';
import { mapLimit } from '../lib/image.mjs';
import { overlaps } from './timeline.mjs';
import { shotJobs, chunksOf, cover, cuesOf, profile } from './render.mjs';
import { placeVoices, asList } from './project.mjs';
import { CardPress } from './cards.mjs';
import { mixdown } from './mix.mjs';

const COLOR = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
const XFADE = { dissolve: 'fade', whip: 'slideleft', wipe: 'smoothleft', zoom: 'zoomin', blur: 'hblur' };
const stamp = f => { const s = fs.statSync(f); return `${f}:${s.size}:${Math.round(s.mtimeMs)}`; };
const f3 = v => +v.toFixed(4);

// grade: { exposure (stops), lift (gamma > 1 brightens), contrast, saturation, warmth, vignette } or a number for lift.
export function gradeFilter(g) {
  if (!g) return [];
  if (typeof g === 'number') g = { lift: g };
  if (typeof g === 'string') g = GRADES[g] || fail(`unknown grade "${g}" (${Object.keys(GRADES).join(', ')})`);
  const out = [], ex = 2 ** ((g.exposure || 0) / 2.2), gamma = g.lift || g.gamma || 1, con = g.contrast || 1, sat = (g.saturation ?? 1) * (gamma > 1 ? 1 + (gamma - 1) * 0.5 : 1), black = g.black || 0;
  if (ex !== 1 || gamma !== 1 || con !== 1 || sat !== 1 || black) {
    const y = `clip(16+219*clip((pow(clip((val-16)/219*${f3(ex)},0,1),${f3(1 / gamma)})-${black})/${f3(1 - black)}*${con}+${f3(0.5 - con / 2)},0,1),16,235)`;
    const c = `clip(128+(val-128)*${f3(sat)},16,240)`;
    out.push(`lutyuv=y='${y}':u='${c}':v='${c}'`);
  }
  if (g.warmth) out.push(`colorbalance=rm=${f3(g.warmth * 0.1)}:bm=${f3(-g.warmth * 0.1)}:rh=${f3(g.warmth * 0.06)}:bh=${f3(-g.warmth * 0.06)}`);
  if (g.vignette) out.push(`vignette=angle=${f3(0.3 + g.vignette * 0.5)}`);
  return out;
}
export const GRADES = { none: {}, punch: { contrast: 1.08, saturation: 1.1 }, film: { contrast: 1.06, saturation: 0.92, vignette: 0.3 }, lift: { lift: 1.25 }, warm: { warmth: 0.6 }, cool: { warmth: -0.6 }, mono: { saturation: 0, contrast: 1.1 } };

// Where the frames for each shot come from.
export async function sources(P, prof, { fallback = false, anyRev = false } = {}) {
  const jobs = await shotJobs(P, prof, { anyRev });
  const map = new Map();
  for (const j of jobs) {
    let chunks = chunksOf(j.dir), dir = j.dir, stale = false;
    if (!cover(j.range, chunks) && (anyRev || fallback)) {
      // Newest render of the same shot under another key.
      const base = path.dirname(j.dir);
      const alts = exists(base) ? fs.readdirSync(base).filter(d => d.slice(0, d.lastIndexOf('-')) === j.id && d !== path.basename(j.dir)).map(d => path.join(base, d)).sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs) : [];
      const alt = alts.find(d => cover(j.range, chunksOf(d)));
      if (alt) { chunks = chunksOf(alt); dir = alt; stale = true; }
    }
    map.set(j.id, { job: j, chunks, dir, stale, ok: !!cover(j.range, chunks) });
  }
  return map;
}

export async function edit(P, out, o = {}) {
  const tl = P.tl, fps = tl.fps, draft = !!o.draft;
  const prof = o.prof || profile(P, draft ? 'draft' : 'final', o.profOpts || {});
  const [W, H] = o.size || [prof.w, prof.h];
  const src = await sources(P, prof, { fallback: draft, anyRev: o.reuse });
  const missing = [...src.values()].filter(s => !s.ok).map(s => s.job.id);
  if (missing.length && !draft && !o.allowMissing) fail(`not rendered yet: ${missing.join(', ')}. Run "studio trailer render ${path.relative(process.cwd(), P.file)}"${o.reuse ? '' : ' (or --reuse to accept renders from an earlier commit)'}`);
  for (const s of src.values()) if (s.stale) log(`  ${s.job.id}: using an earlier render`);
  P.cuesOf = id => (src.get(id) ? cuesOf(src.get(id).dir) : null) || [];
  if (tl.cuts.some(c => c.gameVoice ?? P.doc.gameVoice)) P._voices = null;
  const work = mkdir(P.path(draft ? 'edit-draft' : 'edit'));

  const audio = o.audio === false ? null : await mixdown(P, { cuesOf: P.cuesOf, out: P.path('mix'), stems: o.stems });
  if (o.audioOnly) return { audio };
  const voices = await placeVoices(P);
  await P.releaseAudio();

  const inter = ['-c:v', 'libx264', '-preset', 'ultrafast', '-qp', draft ? '18' : '6', '-pix_fmt', 'yuv420p', '-g', String(fps), ...COLOR, '-an'];
  const fit = `scale=${W}:${H}:force_original_aspect_ratio=increase:flags=lanczos:in_color_matrix=bt709:out_color_matrix=bt709,crop=${W}:${H},setsar=1`;
  const cached = async (name, key, make) => { const f = path.join(work, `${name}-${hash(key, W, H, fps)}.mkv`); if (!exists(f)) { const tmp = f.replace('.mkv', `.${process.pid}.part.mkv`); await make(tmp); fs.renameSync(tmp, f); } return f; };

  // Overlays in timeline frames.
  const C = tl.clock, ovs = [];
  const addOv = (t, t0, dur) => { if (typeof t === 'string') t = { text: t }; const a = Math.round(t0 * fps), n = Math.round((t.dur !== undefined ? C.span(t.dur) : t.until !== undefined ? C.at(t.until) - t0 : dur) * fps); if (n > 1) ovs.push({ spec: t, a, n: Math.min(n, tl.total - a) }); };
  for (const c of tl.cuts) for (const t of asList(c.text)) { const d = typeof t === 'object' ? C.span(t.t ?? t.at ?? 0) : 0; addOv(t, c.t + d, c.dur - d); }
  for (const t of asList(P.doc.text || P.doc.titles)) addOv(t, C.at(t.t ?? t.at ?? 0), 2);
  if (P.doc.subtitles) for (const v of voices) if (!v.silent && v.meta.text && v.spec.sub !== false) {
    const parts = splitCaption(v.meta.text), total = parts.reduce((a, p) => a + p.length, 0); let t = v.t;
    for (const p of parts) { const d = (v.dur * p.length) / total; addOv({ ...(typeof P.doc.subtitles === 'object' ? P.doc.subtitles : {}), kind: 'sub', text: p, fadeIn: 0.08, fadeOut: 0.08 }, t, d); t += d; }
  }

  const press = new CardPress(P, { w: W, h: H, fps, dir: path.join(work, 'cards') });
  const frameOf = async (id, at = 0.5) => {
    const s = src.get(id); if (!s?.chunks.length) return null;
    const [a, b] = s.job.range, f = Math.round(a + (b - a - 1) * at), c = s.chunks.find(c => c.from <= f && c.to > f) || s.chunks[0];
    const file = path.join(work, 'cards', `bg-${hash(stamp(c.path), f)}.jpg`);
    if (!exists(file)) await ffmpeg(['-ss', String(Math.max(0, f - c.from) / fps), '-i', c.path, '-frames:v', '1', '-q:v', '3', '-update', '1', file]);
    return file;
  };
  const cardFiles = new Map();
  try {
    for (const ov of ovs) ov.file = await press.overlay(ov.spec, ov.n);
    for (const c of tl.cuts) if (c.kind === 'card') {
      let bg = c.card.bg, bgFile = null;
      if (bg === undefined && (c.card.kind === 'end' || c.card.kind === 'title')) bg = 'auto';
      if (bg === 'auto') { const near = [...tl.cuts.slice(0, c.i)].reverse().find(x => x.kind === 'shot') || tl.cuts.find(x => x.kind === 'shot'); bg = near?.shot; }
      if (bg) bgFile = tl.shots.has(bg) ? await frameOf(bg, c.card.bgAt ?? 0.8) : P.find(bg);
      const { flash, ...card } = c.card;
      cardFiles.set(c.i, await press.card(card, { n: c.pre + c.n + c.post, pre: c.pre, len: c.n, bgFile }));
    }
  } finally { await press.close(); }

  // One intermediate per cut, handles included.
  const segs = await mapLimit(tl.cuts, draft ? 4 : 2, async c => {
    const N = c.pre + c.n + c.post, next = tl.cuts[c.i + 1];
    let inputs = [], graph = '', key = [];
    if (c.kind === 'shot') {
      const s = src.get(c.shot), a = Math.max(0, c.srcIn - Math.ceil(c.pre * c.rate)), b = c.srcIn + Math.ceil((c.n + c.post) * c.rate);
      const parts = s && cover([a, b], s.chunks);
      if (!parts) { inputs = ['-f', 'lavfi', '-i', `color=c=0x301018:s=${W}x${H}:r=${fps}`]; graph = `[0:v]trim=end_frame=${N}`; key = ['missing', N]; }
      else {
        const labels = [];
        parts.forEach((p, i) => {
          inputs.push('-i', p.path); key.push(stamp(p.path), p.use);
          const s0 = Math.floor((p.use[0] - p.from) / p.every), s1 = Math.ceil((p.use[1] - p.from) / p.every);
          graph += `[${i}:v]trim=start_frame=${s0}:end_frame=${s1},setpts=PTS-STARTPTS${p.every > 1 ? `,fps=${fps}` : ''},tpad=stop_mode=clone:stop=${p.every + 2},trim=end_frame=${p.use[1] - p.use[0]}[p${i}];`;
          labels.push(`[p${i}]`);
        });
        graph += labels.length > 1 ? `${labels.join('')}concat=n=${labels.length}:v=1:a=0,` : `${labels[0]}`;
        graph += `setpts=(PTS-STARTPTS)/${c.rate}${c.rate !== 1 ? `,fps=${fps}` : ''}`;
        if (c.padIn) graph += `,tpad=start_mode=clone:start=${c.padIn}`;
      }
    } else if (c.kind === 'card') { const f = cardFiles.get(c.i); inputs = ['-i', f]; key = [f]; graph = '[0:v]setpts=PTS-STARTPTS'; }
    else if (c.kind === 'file') { const f = P.find(c.src); inputs = ['-ss', String(Math.max(0, c.in - (c.pre / fps) * c.rate)), '-i', f]; key = [stamp(f), c.in]; graph = `[0:v]setpts=(PTS-STARTPTS)/${c.rate},fps=${fps}`; }
    else if (c.kind === 'image') { const f = P.find(c.src); inputs = ['-loop', '1', '-framerate', String(fps), '-i', f]; key = [stamp(f)]; graph = `[0:v]scale=out_color_matrix=bt709:out_range=tv,format=yuv420p,trim=end_frame=${N}`; c.zoom ??= [1, 1.06]; }
    else { inputs = ['-f', 'lavfi', '-i', `color=c=${String(c.color).replace('#', '0x')}:s=${W}x${H}:r=${fps}`]; key = [c.color]; graph = `[0:v]trim=end_frame=${N}`; }

    const F = [`tpad=stop_mode=clone:stop=${N}`, `trim=end_frame=${N}`, 'setpts=PTS-STARTPTS'];
    if (c.hold) { const h = c.pre + Math.round(C.span(c.hold) * fps); F.push(`trim=end_frame=${h}`, `tpad=stop_mode=clone:stop=${N}`, `trim=end_frame=${N}`); }
    F.push(fit, 'format=yuv420p');
    if (c.zoom) {
      const [z0, z1] = Array.isArray(c.zoom) ? c.zoom : [1, c.zoom];
      // Supersample so slow pushes do not step.
      const ss = draft ? 1 : 2;
      F.push(`scale=${W * ss}:${H * ss}:flags=bicubic`, `zoompan=z='${z0}+(${z1 - z0})*on/${Math.max(1, N - 1)}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x${H}:fps=${fps}`, 'setsar=1');
    }
    if (c.flip) F.push('hflip');
    if (c.kind !== 'card' && c.kind !== 'color') F.push(...gradeFilter(P.doc.grade));
    F.push(...gradeFilter(c.grade));
    if (c.vf) F.push(c.vf);
    graph += ',' + F.join(',') + '[base]';

    // Overlays touching this segment.
    let cur = 'base', idx = inputs.filter(x => x === '-i').length;
    const s0 = c.f0 - c.pre;
    ovs.forEach((ov, k) => {
      if (ov.a >= s0 + N || ov.a + ov.n <= s0) return;
      inputs.push('-i', ov.file); key.push(ov.file, ov.a - s0);
      const off = ov.a - s0;
      graph += `;[${idx}:v]${off < 0 ? `trim=start_frame=${-off},` : ''}setpts=PTS-STARTPTS+${Math.max(0, off)}/${fps}/TB,scale=out_color_matrix=bt709:out_range=tv,format=yuva420p[o${k}];[${cur}][o${k}]overlay=eof_action=pass:format=yuv420[b${k}]`;
      cur = `b${k}`; idx++;
    });

    // Fades, dips and flashes.
    const E = [];
    const fin = (n, color = 'black', at = 0) => n > 0 && E.push(`fade=t=in:s=${at}:n=${n}:color=${color}`);
    const fout = (n, color = 'black') => n > 0 && E.push(`fade=t=out:s=${N - n}:n=${n}:color=${color}`);
    const dipCol = t => (t.color || (t.type === 'dipwhite' ? 'white' : 'black')).replace('#', '0x');
    if (c.tr.type === 'dip' || c.tr.type === 'dipwhite') fin(c.i ? c.tr.n - (c.tr.n >> 1) : c.tr.n, dipCol(c.tr));
    if (c.tr.type === 'flash') fin(c.tr.n, (c.tr.color || 'white').replace('#', '0x'));
    if (next && (next.tr.type === 'dip' || next.tr.type === 'dipwhite')) fout(next.tr.n >> 1, dipCol(next.tr));
    const fi = c.fadeIn ?? (c.i === 0 ? P.doc.fadeIn : undefined), fo = c.fadeOut ?? (!next && c.kind !== 'card' ? P.doc.fadeOut : undefined);
    if (fi) fin(Math.round(C.span(fi) * fps));
    if (fo) fout(Math.round(C.span(fo) * fps));
    if (c.flash) fin(Math.round(C.span(c.flash === true ? 0.25 : c.flash) * fps), 'white');
    graph += `;[${cur}]${[...E, 'format=yuv420p'].join(',')}[v]`;
    return cached(`seg`, [key, graph], tmp => ffmpeg([...inputs, '-filter_complex', graph, '-map', '[v]', '-frames:v', String(N), '-r', String(fps), ...inter, tmp]));
  });

  // Bodies and transitions, laid end to end.
  const pieces = [];
  tl.cuts.forEach((c, i) => {
    const next = tl.cuts[i + 1], head = c.pre || c.tr.b ? c.pre + (c.tr.b || 0) : 0, tail = next && overlaps(next.tr) ? next.tr.a + next.tr.b : 0;
    const N = c.pre + c.n + c.post;
    if (N - tail > head) pieces.push({ seg: segs[i], a: head, b: N - tail });
    if (tail) pieces.push({ x: [segs[i], segs[i + 1]], a: N - tail, n: tail, tr: next.tr });
  });
  const files = await mapLimit(pieces, draft ? 4 : 2, p => {
    if (p.seg) return cached('body', [p.seg, p.a, p.b], tmp => ffmpeg(['-i', p.seg, '-vf', `trim=start_frame=${p.a}:end_frame=${p.b},setpts=PTS-STARTPTS`, '-r', String(fps), ...inter, tmp]));
    let type = p.tr.xfade || XFADE[p.tr.type];
    if (p.tr.dir && /left$/.test(type)) type = type.replace('left', p.tr.dir);
    const d = p.n / fps, post = p.tr.type === 'whip' ? `,avgblur=sizeX=${Math.max(2, Math.round(W / 40))}:sizeY=1` : '';
    const g = `[0:v]trim=start_frame=${p.a}:end_frame=${p.a + p.n},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop=2,fps=${fps}[a];[1:v]trim=end_frame=${p.n + 2},setpts=PTS-STARTPTS,fps=${fps}[b];[a][b]xfade=transition=${type}:duration=${d}:offset=0${post},trim=end_frame=${p.n}[v]`;
    return cached('x', [p.x, g], tmp => ffmpeg(['-i', p.x[0], '-i', p.x[1], '-filter_complex', g, '-map', '[v]', '-frames:v', String(p.n), '-r', String(fps), ...inter, tmp]));
  });
  const list = path.join(work, 'list.txt');
  fs.writeFileSync(list, files.map(f => `file '${f.replace(/'/g, "'\\''")}'`).join('\n') + '\n');

  // Finishing.
  const V = [`setpts=N/(${fps}*TB)`];
  const bars = P.doc.letterbox ? Math.round((H - W / (P.doc.letterbox === true ? 2.39 : P.doc.letterbox)) / 4) * 2 : 0;
  if (bars > 0) V.push(`drawbox=x=0:y=0:w=${W}:h=${bars}:color=black:t=fill`, `drawbox=x=0:y=${H - bars}:w=${W}:h=${bars}:color=black:t=fill`);
  if (P.doc.grain && !draft) V.push(`noise=alls=${P.doc.grain === true ? 4 : P.doc.grain}:allf=t`);
  if (P.doc.vf) V.push(P.doc.vf);
  if (draft && o.burn !== false) {
    const font = ['/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf', '/usr/share/fonts/truetype/liberation/LiberationMono-Regular.ttf'].find(exists);
    if (font) {
      const sz = Math.max(11, Math.round(H / 24));
      V.push(`drawtext=fontfile=${font}:text='%{pts\\:hms}':x=6:y=6:fontsize=${sz}:fontcolor=white:box=1:boxcolor=black@0.5`);
      for (const c of tl.cuts) V.push(`drawtext=fontfile=${font}:text='${c.i + 1} ${String(c.name).replace(/[^\w .-]/g, '')}':x=w-tw-6:y=6:fontsize=${sz}:fontcolor=white:box=1:boxcolor=black@0.5:enable='between(n,${c.f0},${c.f0 + c.n - 1})'`);
    }
  }
  V.push('format=yuv420p');

  out = path.resolve(out || P.path(draft ? 'animatic.mp4' : `${P.slug}-trailer.mp4`));
  mkdir(path.dirname(out));
  const len = tl.total / fps, maxMB = o.maxMB || P.doc.maxMB || 85;
  // Leave headroom under the size limit.
  let cap = Math.min(40e6, Math.floor(((maxMB * 1e6 * 8) / len - 300e3) * 0.92));
  const tmp = path.join(work, 'out.mp4');
  const crf = o.crf ?? P.doc.crf ?? (draft ? 23 : 17), preset = o.preset || P.doc.preset || (draft ? 'veryfast' : 'slow');
  log(`encoding ${W}x${H} ${fps} fps, ${tl.total} frames (${preset}, crf ${crf})`);
  for (let i = 0; i < 3; i++) {
    await ffmpeg(['-f', 'concat', '-safe', '0', '-i', list, ...(audio ? ['-i', audio.m4a] : ['-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo']), '-map', '0:v', '-map', '1:a', '-vf', V.join(','),
      '-r', String(fps), '-fps_mode', 'cfr', '-frames:v', String(tl.total), '-c:v', 'libx264', '-profile:v', 'high', '-preset', preset, '-crf', String(crf), '-maxrate', String(cap), '-bufsize', String(Math.round(cap * 1.5)), '-g', String(fps), '-pix_fmt', 'yuv420p', ...COLOR,
      ...(audio ? ['-c:a', 'copy'] : ['-c:a', 'aac', '-b:a', '192k']), '-t', String(len), '-movflags', '+faststart', tmp]);
    const size = fs.statSync(tmp).size;
    if (size <= maxMB * 1e6) break;
    cap = Math.floor(cap * ((maxMB * 1e6) / size) * 0.93); log(`  ${fmtBytes(size)} is over ${maxMB} MB; retrying at ${(cap / 1e6).toFixed(1)} Mbit/s`);
  }
  copyAtomic(tmp, out); fs.rmSync(tmp, { force: true });

  const side = { file: out, game: P.slug, title: P.title, commit: P.git.commit, fps, size: [W, H], duration: len, bpm: C.bpm, draft, every: prof.every, tier: prof.tier,
    cuts: tl.cuts.map(c => ({ name: c.name, kind: c.kind, shot: c.shot, f0: c.f0, n: c.n, t: +c.t.toFixed(3), dur: +c.dur.toFixed(3), in: c.in, tr: c.tr.type, trDur: +(c.tr.n / fps).toFixed(3), fadeIn: c.fadeIn ?? (c.i === 0 ? P.doc.fadeIn : undefined), fadeOut: c.fadeOut, hold: c.hold, still: c.kind !== 'shot' || c.hold !== undefined || src.get(c.shot)?.job.def.speed === 0 || undefined })),
    spec: { ...(P.doc.size ? { w: P.size[0], h: P.size[1] } : {}), ...(P.doc.fps ? { fps: P.doc.fps } : {}), ...(P.doc.duration ? { duration: P.doc.duration } : {}), ...(P.doc.mix?.lufs ? { lufs: P.doc.mix.lufs } : {}) },
    voice: audio?.report.voice || [], mix: audio ? { lufs: audio.report.lufs, peak: audio.report.peak, warnings: audio.report.warnings, mute: (P.doc.mix?.mute || []).map(([a, b]) => [C.at(a), C.at(b)]) } : null, letterbox: bars || undefined };
  writeJSON(sidecar(out), side);
  // Drop intermediates this edit no longer uses.
  const keep = new Set([...segs, ...files]);
  for (const f of fs.readdirSync(work)) if (f.endsWith('.mkv') && !keep.has(path.join(work, f))) fs.rmSync(path.join(work, f), { force: true });
  log(`wrote ${out} (${fmtBytes(fs.statSync(out).size)})`);
  return { out, audio, side };
}
// Edit notes live beside scratch output, and out of the way for delivered files.
export const sidecar = out => (path.resolve(out).startsWith('/tmp/') ? path.resolve(out).replace(/\.mp4$/i, '') + '.edit.json' : path.join(WORK, 'edits', hash(path.resolve(out)) + '.json'));

export function splitCaption(text, max = 84) {
  text = String(text).replace(/\[[^\]]*\]|<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  if (text.length <= max) return [text];
  const words = text.split(' '), k = Math.ceil(text.length / max), per = text.length / k, out = []; let cur = '';
  for (const w of words) { if (cur && (cur.length + w.length > per * 1.15 || (cur.length > per * 0.6 && /[.!?;,]$/.test(cur))) && out.length < k - 1) { out.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; }
  out.push(cur); return out;
}
