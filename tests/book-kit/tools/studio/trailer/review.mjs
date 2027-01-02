// Sheets for judging a trailer: preview strips and cut sheets.
import fs from 'node:fs';
import path from 'node:path';
import { esc, mkdir, ffmpeg, WORK, hash } from '../lib/util.mjs';
import { Press, page, img, REVIEW_CSS } from '../lib/sheet.mjs';

const CSS = REVIEW_CSS + `
.strip{margin:0 0 18px}.strip .cap{margin:0 0 6px}.strip .cap small{color:#8d9099;font-weight:400;margin-left:10px}
.cells{display:grid;gap:6px}.cells .cell{aspect-ratio:16/9}.cells b{position:absolute;left:6px;bottom:5px;font:600 13px monospace;background:#000a;padding:1px 5px;border-radius:3px}
.err{color:#ff8a80;font-size:15px;margin-top:4px}.ev{color:#9aa0aa;font-size:13px;margin-top:4px}`;

const evLine = ev => { const seen = {}; for (const e of ev || []) (seen[e.e] ||= []).push(e.t); return Object.entries(seen).slice(0, 14).map(([k, t]) => `${k} ${t.slice(0, 4).map(x => x.toFixed(2)).join(' ')}${t.length > 4 ? ` +${t.length - 4}` : ''}`).join(' · '); };

export async function previewSheet(rows, out, { title, subtitle, cols = 5, per = 10 } = {}) {
  const press = new Press(), files = [], width = Math.max(1600, cols * 400);
  try {
    for (let i = 0; i < rows.length; i += per) {
      const part = rows.slice(i, i + per);
      const body = `<header><h1>${esc(title)}</h1><p>${esc(subtitle || '')}</p></header>` + part.map(r => `<section class="strip"><div class="cap">${esc(r.id)}<small>${esc([r.sh?.scene, r.sh?.label || r.sh?.note].filter(x => x !== undefined && typeof x !== 'object').join(' · '))}</small></div>${r.failed ? `<div class="err">${esc(r.failed)}</div>` : `<div class="cells" style="grid-template-columns:repeat(${cols},1fr)">${r.files.map((f, k) => `<div class="cell">${img(path.join(r.dir, f))}<b>${(r.picks[k] / r.fps).toFixed(2)}s</b></div>`).join('')}</div>`}${[...(r.warnings || []), ...(r.errors || [])].map(w => `<div class="err">${esc(w)}</div>`).join('')}${r.events?.length ? `<div class="ev">${esc(evLine(r.events))}</div>` : ''}</section>`).join('');
      const f = i ? out.replace(/\.jpg$/, `-${i / per + 1}.jpg`) : out;
      await press.render(page(CSS, body, width), f, { width, quality: 85, maxBytes: 8e6 });
      files.push(f); console.error(f);
    }
  } finally { await press.close(); }
  return files;
}

// Pulls chosen frames out of a video as JPEGs.
export async function grabFrames(video, frames, dir, width = 480) {
  mkdir(dir);
  const list = [...new Set(frames)].sort((a, b) => a - b), map = new Map();
  for (let i = 0; i < list.length; i += 60) {
    const part = list.slice(i, i + 60);
    await ffmpeg(['-i', video, '-vf', `select='${part.map(f => `eq(n\\,${f})`).join('+')}',scale=${width}:-2`, '-fps_mode', 'passthrough', '-q:v', '3', path.join(dir, `g${i}-%03d.jpg`)]);
    part.forEach((f, k) => map.set(f, path.join(dir, `g${i}-${String(k + 1).padStart(3, '0')}.jpg`)));
  }
  return map;
}

// First, middle and last frame of every cut, with the words spoken over it.
export async function cutSheet(video, cuts, voices, out, { title = 'Cuts', fps = 60, subtitle = '' } = {}) {
  const dir = path.join(WORK, 'tmp', 'cuts-' + hash(video, Date.now()));
  const pick = c => [c.f0 + Math.min(c.n - 1, Math.round(fps * 0.1)), c.f0 + (c.n >> 1), c.f0 + Math.max(0, c.n - 1 - Math.round(fps * 0.1))];
  try {
    const m = await grabFrames(video, cuts.flatMap(pick), dir, 400);
    const said = c => (voices || []).filter(v => v.t < c.t + c.dur && v.t + v.dur > c.t).map(v => `“${v.text}”`).join(' ');
    const css = CSS + `.cuts{display:grid;grid-template-columns:1fr 1fr;gap:14px 24px}.cuts .cells{grid-template-columns:repeat(3,1fr)}`;
    const body = `<header><h1>${esc(title)}</h1><p>${esc(subtitle)}</p></header><div class="cuts">${cuts.map((c, i) => `<section><div class="cap" style="font-size:16px;margin:0 0 4px">${i + 1}. ${esc(c.name)}<small style="color:#8d9099;margin-left:8px">${c.t.toFixed(2)}s · ${c.dur.toFixed(2)}s${c.tr && c.tr !== 'cut' ? ' · ' + esc(c.tr) : ''}</small></div><div class="cells">${pick(c).map(f => `<div class="cell">${img(m.get(f))}</div>`).join('')}</div>${said(c) ? `<div class="ev">${esc(said(c).slice(0, 220))}</div>` : ''}</section>`).join('')}</div>`;
    const press = new Press();
    try { await press.render(page(css, body, 2400), out, { width: 2400, quality: 85, maxBytes: 8e6 }); } finally { await press.close(); }
    return out;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
