// Builds games/the-matrix/assets/anim/*.mxa and games/the-matrix/anim/clips.gen.js.
//   node build.mjs            build everything
//   node build.mjs jab,kick_  rebuild matching clips only (others come from the cache)
import { writeFileSync, readFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { serialize, deserialize } from 'node:v8';
import { DEFS, CLIPS } from './lib/registry.mjs';
import { encode } from './lib/encode.mjs';
import { weight } from './lib/weight.mjs';
import { feelFor } from './lib/feel.mjs';
import { Seq, Pose, SRC, pos, B, despike, clearFeet } from './lib/motion.mjs';
import { RATE } from './lib/key.mjs';

const here = import.meta.dirname, game = resolve(here, '../../../games/the-matrix');
const ORDER = ['loco', 'fight', 'strikes', 'react', 'pairs', 'stunts', 'guns', 'act', 'gesture'];
for (const f of ORDER) if (existsSync(join(here, 'clips', f + '.mjs'))) await import(`./clips/${f}.mjs`);

const cacheDir = join(SRC, 'built'); mkdirSync(cacheDir, { recursive: true });
const only = process.argv[2] ? process.argv[2].split(',') : null;
const want = n => !only || only.some(o => n === o || (o.endsWith('*') ? n.startsWith(o.slice(0, -1)) : DEFS[n].group === o));

const PACKS = { loco: 'core', fight: 'core', act: 'act', gesture: 'act', strikes: 'combat', react: 'combat', pairs: 'combat', stunts: 'combat', guns: 'combat' };
const r3 = v => Math.round(v * 1000) / 1000, r2 = v => Math.round(v * 100) / 100;

function save(n, r) { writeFileSync(join(cacheDir, n + '.bin'), serialize({ dur: r.seq.dur, loop: r.seq.loop, travel: r.seq.travel, src: r.seq.src, f: r.seq.f.map(p => [p.q, p.p, p.c]), info: r.info, meta: r.meta })); }
function load(n) {
  const f = join(cacheDir, n + '.bin'); if (!existsSync(f)) return null;
  const d = deserialize(readFileSync(f));
  return { seq: new Seq(d.f.map(([q, p, c]) => { const o = new Pose(); o.q.set(q); o.p.set(p); o.c.set(c); return o; }), d.dur, { loop: d.loop, travel: d.travel, src: d.src }), info: d.info, meta: d.meta };
}

const packs = {}, meta = {}, sources = {};
let built = 0;
for (const [n, d] of Object.entries(DEFS)) {
  let r = want(n) ? null : load(n);
  if (!r) {
    const m = structuredClone(d.m); m.info = {};
    let seq;
    RATE.min = PACKS[d.group] === 'combat' ? 60 : 0; // fast motion needs the samples
    try { seq = d.build(m); } catch (e) { console.error('FAILED', n); throw e; }
    if (Math.abs(seq.dur - m.dur) > 1e-3) { if (m.free) m.dur = r3(seq.dur); seq = seq.retime(m.dur, m.fps || Math.min(60, Math.max(15, Math.round(seq.fps)))); }
    seq.loop = !!m.loop;
    if (!seq.loop && !/spasm|electro|dodge/.test(n)) { const c = despike(seq, [...m.hits, ...(m.keep || [])]); if (c && process.env.VERBOSE) console.log('despiked', n, c); }
    const feel = seq.src === 'keyed' && !process.env.NOFEEL && feelFor(n, d.group, m);
    if (feel) weight(seq, feel);
    if (!seq.loop && m.seat === undefined && !/climb|vault|lie_down|bed_up|chair_up|emerge|hang/.test(n)) clearFeet(seq);
    if (seq.loop) seq.f[seq.n - 1] = seq.f[0].clone();
    for (const k of ['face', 'mask', 'add', 'seat', 'noik', 'air', 'gun', 'fade', 'fadeOut', 'end', 'start', 'kind', 'phys', 'keepHands', 'abs', 'full', 'lift', 'alt', 'holdAt', 'meet', 'flip', 'aimArm', 'turn', 'sip', 'up', 'dir', 'thud', 'whirl']) if (m[k] !== undefined) m.info[k] = m[k];
    if (m.hits.length) m.info.hits = m.hits;
    // where each blow lands, for the runtime to steer it onto its target: [limb, x, y, z]
    if (m.hits.length && m.limb && !m.pair && !/^(ground_pound|kick_door|throw)$/.test(n) && d.group !== 'gesture') {
      const LIMBS = ['handL', 'handR', 'footL', 'footR', 'foreArmL', 'foreArmR', 'shinL', 'shinR'];
      m.info.hit = m.hits.map((t, i) => {
        const p = seq.at(t);
        let l = m.limbs?.[i] || (i === 0 ? m.limb : null);
        if (!l) l = LIMBS.slice(0, 4).map(b => [b, pos(p, b)]).filter(([b, e]) => b[0] === 'h' || e[1] > 0.3).sort((a, b) => b[1][2] - a[1][2])[0][0];
        return [LIMBS.indexOf(l), ...pos(p, l).map(r2)];
      }).filter(h => h[0] >= 0);
      if (m.info.hit.length !== m.hits.length) delete m.info.hit;
    }
    if (m.pair) m.info.pair = m.pair.clip;
    if (m.pair) m.info.pd = m.pair.dist;
    if (m.hold) m.info.h = 1;
    if (seq.travel) m.info.tr = 1;
    r = { seq, info: m.info, meta: m }; save(n, r); built++;
  }
  const { seq, info, meta: m } = r;
  const out = { dur: r3(seq.dur), loop: !!m.loop, hold: !!m.hold, upper: !!m.upper, root: !!m.root, hits: m.hits.map(r3) };
  if (seq.travel) {
    const end = seq.travel[seq.n - 1], dist = Math.hypot(end[0], end[2]);
    if (dist > 0.02 || Math.abs(end[1]) > 0.02) {
      out.move = r2(dist); out.travel = end.map(r2);
      const K = 12; out.path = [];
      for (let k = 1; k <= K; k++) out.path.push(...seq.travelAt((seq.dur * k) / K).map(r2));
    }
  }
  if (out.move === undefined && m.root) out.move = 0;
  if (m.limb && out.hits.length) {
    const p = seq.at(out.hits[0]), e = pos(p, m.limb);
    out.limb = m.limb; out.reach = r2(e[2] + (m.limb.startsWith('hand') ? 0.08 : 0.1)); out.at = e.map(r2);
  }
  if (out.hits.length && !out.loop && m.cancel === undefined && /strikes|pairs/.test(d.group)) out.cancel = r2(Math.min(out.dur, out.hits[out.hits.length - 1] + Math.max(0.1, (out.dur - out.hits[out.hits.length - 1]) * 0.4)));
  for (const k of ['cancel', 'pair', 'speed', 'end', 'start', 'fade', 'fadeOut', 'events', 'reach', 'limb', 'kind', 'turn', 'pose', 'dir', 'throws']) if (m[k] !== undefined) out[k] = m[k];
  if (info.v) out.speed = r2(info.v);
  if (!m.hidden) meta[n] = out;
  sources[n] = seq.src;
  (packs[PACKS[d.group] || 'combat'] ||= {})[n] = { seq, info, tol: m.tol || (seq.loop && seq.dur > 2.5 ? 0.0016 : 0.001) };
}
mkdirSync(game + '/assets/anim', { recursive: true });
let total = 0;
for (const [k, clips] of Object.entries(packs)) {
  const b = encode(clips); writeFileSync(`${game}/assets/anim/${k}.mxa`, b); total += b.length;
  console.log(`${k}.mxa: ${Object.keys(clips).length} clips, ${(b.length / 1024).toFixed(0)} KB`);
}
const js = '// Generated by tests/the-matrix/anim/build.mjs. Do not edit.\nexport const PACKS = ' + JSON.stringify(Object.keys(packs)) + ';\nexport const META = {\n' +
  Object.entries(meta).map(([k, v]) => `  ${k}: ${JSON.stringify(v).replace(/"(\w+)":/g, '$1:').replace(/"/g, "'")},`).join('\n') + '\n};\n';
writeFileSync(game + '/anim/clips.gen.js', js);
writeFileSync(join(here, 'sources/used.json'), JSON.stringify(Object.fromEntries(Object.entries(sources).sort()), null, 0).replace(/,"/g, ',\n"') + '\n');
const missing = Object.keys(CLIPS).filter(n => !DEFS[n]);
console.log(`built ${built}, total ${(total / 1048576).toFixed(2)} MB, ${Object.keys(meta).length} listed clips, ${missing.length} missing`);
if (missing.length && process.env.VERBOSE) console.log(missing.join(' '));
