// Drives generation for the entries in perf/.
//   node gen/run.mjs queue [filter] [--again]     queue jobs for entries without a kept take
//   node gen/run.mjs pick [filter] [--again]      keep the best sample of each finished entry
//   node gen/run.mjs take name=job.sample ...     keep a chosen sample (take jab=1.2, or jab=P_pool.3 from a pool)
//   node gen/run.mjs pool file.txt                queue free takes: lines of name|frames|samples|prompt|prompt...
//   node gen/run.mjs prune                        drop takes nothing uses
//   node gen/run.mjs list [filter]                show candidates and their scores
import '../lib/all.mjs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { PERF, jobsFor, guideFor, fitness, say } from '../lib/perform.mjs';
import { enqueue, jobOf, samples, keepTakes, hasTake, toBin, pruneTakes } from '../lib/store.mjs';

const [cmd, ...rest] = process.argv.slice(2);
const again = rest.includes('--again'), args = rest.filter(a => !a.startsWith('--'));
const re = new RegExp(args[0] || '.');
const names = Object.keys(PERF).filter(n => PERF[n].gen && !PERF[n].off && re.test(n));
const hash = ({ job, seq }) => createHash('md5').update(JSON.stringify(job)).update(seq ? toBin(seq) : '').digest('hex').slice(0, 10);

function candidates(n) {
  const G = guideFor(n), E = PERF[n], out = [];
  for (const J of jobsFor(n)) {
    const job = jobOf(J.job.name); if (!job || job.hash !== hash(J)) continue;
    const spec = [].concat(E.gen)[+job.name.split('~')[1]];
    samples(job.name).forEach((s, i) => {
      const raw = job.score?.[i] ?? 0.5;
      let f = fitness(G, s, { ...job, w: spec.w }, raw) + (spec.bias || 0);
      const sc = spec.score || E.score; if (sc) { const c = s.clone(); if (job.dy) c.shift(0, -job.dy, 0); f += sc(c, G, job); }
      out.push({ job, i, s, f, raw });
    });
  }
  return out.sort((a, b) => b.f - a.f);
}
function keep(c) {
  const { keys, ee, part, path, turn, height, score, hash: h, pri, ...job } = c.job;
  const prompt = [].concat(job.prompt)[c.i % [].concat(job.prompt).length];
  let s = c.s;
  // keep only what is used, with a little margin
  if (job.win) {
    const a = Math.max(0, Math.floor((job.win[0] - 0.1) * 30) / 30), b = Math.min(s.dur, job.win[1] + 0.1);
    if (a > 0 || b < s.dur) { s = s.cut(a, b); const sh = v => Math.round((v - a) * 1000) / 1000; job.win = job.win.map(sh); job.at = job.at.map(sh); job.tm = job.tm.map(([x, y]) => [x, sh(y)]); }
  }
  return { seq: s, job: { ...job, prompt, pick: c.i, score: c.raw } };
}

if (cmd === 'queue') {
  let k = 0;
  for (const n of names) {
    if (hasTake(n) && !again) continue;
    for (const J of jobsFor(n)) { const h = hash(J); if (jobOf(J.job.name)?.hash === h) continue; enqueue({ ...J.job, hash: h }, J.seq); k++; }
  }
  console.log(k, 'jobs queued');
} else if (cmd === 'pick') {
  const picks = {};
  for (const n of names) {
    if (hasTake(n) && !again) continue;
    const c = candidates(n); if (!c.length) continue;
    picks[n] = keep(c[0]);
    console.log(n.padEnd(22), `${c[0].job.name.split('~')[1]}.${c[0].i}`, c[0].f.toFixed(2), 'tmr', c[0].raw.toFixed(2), '|', c.slice(1, 4).map(x => `${x.job.name.split('~')[1]}.${x.i}:${x.f.toFixed(2)}`).join(' '));
  }
  if (Object.keys(picks).length) keepTakes(picks);
} else if (cmd === 'take') {
  const picks = {};
  for (const a of args) {
    const [n, w] = a.split('='), dot = w.lastIndexOf('.'), j = w.slice(0, dot), i = +w.slice(dot + 1);
    let c;
    if (/^\d+$/.test(j)) c = candidates(n).find(c => c.job.name === `${n}~${j}` && c.i === i);
    else { const job = jobOf(j); if (job) c = { job, i, s: samples(j)[i], raw: job.score?.[i] ?? 0.5 }; }
    if (!c) throw new Error('no ' + a); picks[n] = keep(c);
  }
  keepTakes(picks);
} else if (cmd === 'pool') {
  for (const l of readFileSync(args[0], 'utf8').split('\n')) {
    if (!l.trim() || l[0] === '#') continue;
    const [name, fr, n, ...p] = l.split('|'), job = { name: 'P_' + name, prompt: say(p), frames: +fr, samples: +n, free: 1 };
    if (!jobOf(job.name) || again) enqueue(job);
  }
} else if (cmd === 'prune') {
  const want = new Set(Object.entries(PERF).filter(([, E]) => !E.cap && !E.make).map(([n, E]) => E.take || n));
  console.log(pruneTakes(want), 'takes dropped');
} else if (cmd === 'list') {
  for (const n of names) console.log(n.padEnd(22), candidates(n).slice(0, 6).map(x => `${x.job.name.split('~')[1]}.${x.i}:${x.f.toFixed(2)}/${x.raw.toFixed(2)}`).join(' '));
}
