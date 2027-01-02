// What the camera sees on every line, without a screen.
//   node tests/spaceballs/tools/survey.mjs <chapter|act|all> [--json out.json] [--sum]
// Each scene is started cold, as capture starts it.
import './fresh.mjs';
import { writeFileSync } from 'node:fs';
import { autoplay } from '../../../games/spaceballs/js/core/run.js';
import { CHAPTERS, loadChapter, content } from '../../../games/spaceballs/js/core/content.js';
import { VOICE } from '../../../games/spaceballs/js/lines/voice.js';

export const setup = async id => {
  const { ch, lines } = await loadChapter(id);
  return { ch, o: { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, quick: false, auto: true, diff: 1, limit: 3000,
    durs: Object.fromEntries(['common', id].flatMap(k => Object.entries(VOICE[k]?.clips || {}).map(([q, e]) => [q, e[2]]))) } };
};
const r2 = v => Math.round(v * 100) / 100;

export function framing(g, a) {
  const C = g.cam, e = a.eye, d = Math.hypot(e.x - C.pos.x, e.y - C.pos.y, e.z - C.pos.z);
  const span = 2 * d * Math.tan(C.fov * Math.PI / 360); // metres of height in frame at the subject
  const q = C.project(e), to = Math.atan2(C.pos.x - a.x, C.pos.z - a.z) - a.yaw - (a.st.backwards ? Math.PI : 0);
  return { d: r2(d), span: r2(span / Math.max(0.6, a.h / 1.8)), x: r2(q.x), y: r2(q.y), off: r2(Math.abs(Math.atan2(Math.sin(to), Math.cos(to)))) };
}

export async function survey(id) {
  const { ch, o } = await setup(id), rows = [], events = [];
  for (let i = 0; i < ch.scenes.length; i++) {
    let pend = [], act = null, set = null; const fx = new Set(), acts = new Set();
    await autoplay(ch, { ...o, scene: i, stopAt: i, onEvent: (e, g) => {
      if (e.type === 'say') pend.push({ l: e.line, at: g.time + 0.5, t: g.t });
      if (e.type === 'fx' && !fx.has(e.name)) { fx.add(e.name); events.push({ ch: id, i, t: r2(g.t), fx: e.name, set: g.setId }); }
    }, input: g => {
      if (g.setId !== set) { set = g.setId; events.push({ ch: id, i, t: r2(g.t), stage: set, variant: g.set.variant }); }
      const k = g.activity?.def.id || null; if (k !== act) { act = k; if (k) events.push({ ch: id, i, t: r2(g.t), act: k, set: g.setId }); }
      for (const a of g.actors.values()) { const m = a.act?.name; if (m && !a.o.extra && !acts.has(m)) { acts.add(m); events.push({ ch: id, i, t: r2(g.t), do: m, who: a.id, set: g.setId }); } if (['carryPerson', 'kiss', 'hug', 'ride', 'carried'].includes(a.loop) && !acts.has(a.loop)) { acts.add(a.loop); events.push({ ch: id, i, t: r2(g.t), pose: a.loop, who: a.id, set: g.setId }); } }
      pend = pend.filter(p => {
        if (g.time < p.at && g.line === p.l) return true;
        const l = p.l, C = g.cam, s = C.s;
        rows.push({ ch: id, i, t: r2(p.t), id: l.L.id, who: l.who, mood: l.L.mood, k: l.L.k, beat: !!l.L.beat, dur: r2(l.dur), text: l.text, set: g.setId, cut: !!g.cutscene, act: g.activity?.def.id || '',
          feed: !!l.a?.feed, cam: s?.name ? '#' + s.name : s?.kind || (C.mode === 'shot' ? 'script' : C.mode), auto: !!s?.auto, fov: Math.round(C.fov), to: l.to?.id || l.to || '', loop: l.a?.loop || '', n: g.actors.size,
          ...(l.a && !l.a.feed ? framing(g, l.a) : {}) });
        return false;
      });
      return {};
    } });
  }
  return { rows, events };
}

if (process.argv[1]?.endsWith('survey.mjs')) {
  const av = process.argv.slice(2), w = av[0] || 'all', all = { rows: [], events: [] };
  for (const c of CHAPTERS.filter(c => w === 'all' || c.id === w || c.act === w)) { const r = await survey(c.id); all.rows.push(...r.rows); all.events.push(...r.events); }
  const j = av.indexOf('--json'); if (j > 0) writeFileSync(av[j + 1], JSON.stringify(all));
  const F = all.rows.filter(r => r.cut && r.span !== undefined);
  if (av.includes('--sum')) {
    const by = {}; for (const r of F) { const k = r.cam[0] === '#' ? '#set' : r.cam; (by[k] ||= []).push(r.span); }
    const med = l => l.slice().sort((a, b) => a - b)[l.length >> 1];
    console.log(`${F.length} lines in cutscenes; median height in frame ${med(F.map(r => r.span))} m; tighter than 0.8 m: ${Math.round(100 * F.filter(r => r.span < 0.8).length / F.length)}%; looser than 2 m: ${Math.round(100 * F.filter(r => r.span > 2).length / F.length)}%`);
    for (const [k, l] of Object.entries(by).sort((a, b) => b[1].length - a[1].length)) console.log(`  ${k.padEnd(10)} ${String(l.length).padStart(4)}  ${med(l)} m`);
  } else if (j < 0) for (const r of all.rows) console.log(`${r.ch}/${r.i} ${r.t.toFixed(0).padStart(3)} ${r.id.padEnd(14)} ${r.who.padEnd(9)} ${(r.mood + r.k).padEnd(10)} ${r.beat ? '*' : ' '} ${r.set.padEnd(9)} ${(r.cut ? r.cam : '(' + (r.act || 'walk') + ')').padEnd(10)} ${r.feed ? 'feed' : r.span !== undefined ? `${r.span}m off${r.off} x${r.x}` : '-'} ${r.loop} | ${r.text.slice(0, 60)}`);
  process.exit(0);
}
