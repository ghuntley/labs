// Plays every chapter headlessly along many paths and gathers what was said and staged.
import { Script, autopilot, record } from '../../games/electric-sheep/core/script.js';
import * as G from '../../games/electric-sheep/core/rpg.js';
import { autoplay } from '../../games/electric-sheep/core/vk.js';
import { rng } from '../../games/electric-sheep/core/rng.js';
import { CHAPTERS } from '../../games/electric-sheep/story/index.js';
import { CASES } from '../../games/electric-sheep/story/cases.js';
import { CODEX } from '../../games/electric-sheep/story/codex.js';
import { voiceOf } from '../../games/electric-sheep/story/cast.js';
import { caseLines, clipId, plain, spans, HAGGLE, asked, cardLines, chapterCard, packFor } from '../../games/electric-sheep/core/voice.js';
import { BANK } from '../../games/electric-sheep/core/bank.js';
import { COVER, LIES, OPENERS, WEDGE_VOICES, CRUEL } from '../../games/electric-sheep/core/suspects.js';

export const FLAGS = ['iran_asked', 'dial594', 'dial104', 'sat_iran', 'told_barbour', 'barbour_kind', 'realname', 'rach_soft', 'owl_eye', 'heard_it', 'called_rach', 'rach_sorry',
  'left_marg', 'isi_poise', 'rach_asked', 'saw_polokov', 'luba_doubt', 'saw_garland', 'told_resch', 'book', 'kept_book', 'protect', 'talk_out', 'trust_rach', 'doubt_rach',
  'pact', 'intel', 'isi_name', 'isi_sorry', 'freed_hedy'];

export async function play(n, { sheet = G.sheetFor(n), policy, trace, replay, ahead, io = {} } = {}) {
  const ch = CHAPTERS[n - 1];
  const g = new Script(sheet, Object.assign(autopilot(policy, trace), io), { cases: CASES, codex: CODEX, chapter: n, who: ch.who, replay, ahead });
  await ch.run(g);
  return g;
}

// Least-tried-first exploration of one chapter.
export async function explore(n, runs, trace) {
  const tried = new Map(), R = rng(n * 77);
  const least = (key, opts) => {
    let best = opts[0], bc = Infinity;
    for (const o of opts) { const c = (tried.get(key + '|' + o) || 0) + R() * 0.5; if (c < bc) { bc = c; best = o; } }
    tried.set(key + '|' + best, (tried.get(key + '|' + best) || 0) + 1); return best;
  };
  const out = [];
  for (let i = 0; i < runs; i++) {
    const sheet = G.sheetFor(n);
    if (i > 0) {
      sheet.st = sheet.st.map(() => (i % 3 === 0 ? 1 : 8));
      sheet.flags = i === 1 ? FLAGS.slice() : i === 2 ? [] : FLAGS.filter(() => R() < 0.5);
      sheet.emp = [0, 12, -12, 6, -6, 3, -3][i % 7];
      if (i % 4 === 1) for (const a of G.ANIMALS) G.grant(sheet, a.id);
      if (i % 5 === 4) sheet.cash = 0;
    }
    const seen = new Map();
    const policy = i === 0 ? undefined : (k, d) => {
      if (k === 'choose') { const ok = d.opts.filter(o => !o.locked); const key = (d.prompt || '') + ok.map(o => o.t).join(); const t = least(key, ok.map(o => o.t)); return ok.find(o => o.t === t).v; }
      if (k === 'explore') { const fresh = d.spots.filter(s => !s.seen && !s.exit); const c = (seen.get(d.goal) || 0); seen.set(d.goal, c + 1); if (i % 6 === 5 && c > 0) { if (d.leave) return -1; const x = d.spots.find(s => s.exit); if (x) return x.v; } if (i % 7 === 6 && c === 1 && d.spots.some(s => s.seen)) return d.spots.find(s => s.seen).v; return fresh.length ? fresh[0].v : undefined; }
      if (k === 'interview') { autoplay(d.iv); d.iv.over = null; return record(d.iv, d.iv.judge(least('iv' + d.iv.s.id, ['human', 'android']))); }
      if (k === 'haggle' && i % 2) return { deal: false, price: 0 };
    };
    out.push(await play(n, { sheet, policy, trace: (k, ...a) => trace?.(n, k, ...a) }));
  }
  return out;
}

// Every line that needs a recording, with the chapter packs it belongs to.
export async function gather(runs = 40, extra = []) {
  const lines = new Map();
  const add = (pack, who, raw, face, kind = 'say') => {
    const text = plain(raw); if (!/[a-z]/i.test(text)) return;
    const voice = voiceOf(who), id = clipId(voice, text);
    if (!lines.has(id)) lines.set(id, { id, voice, text, kind, spans: spans(raw, face), packs: [] });
    const l = lines.get(id); if (!l.packs.includes(pack)) l.packs.push(pack);
  };
  for (let n = 1; n <= CHAPTERS.length; n++) {
    const pack = packFor(n), who = CHAPTERS[n - 1].who;
    add(pack, 'narrator', chapterCard(n, CHAPTERS[n - 1].title), undefined, 'narr');
    await exploreAll(n, runs, (k, a, b, c, d) => {
      if (k === 'card') for (const t of cardLines(a, b, d)) add(pack, 'narrator', t, undefined, 'narr');
      if (k === 'search') for (const t of a.found || []) add(pack, who, t, 'wary', 'think');
      if (k === 'line') add(pack, a.voice, a.raw, a.face, a.kind || 'say');
      if (k === 'interview') for (const [w, t, f] of caseLines(a.s)) add(pack, w, t, f, 'vk');
      if (k === 'fly') for (const t of a.chatter || []) add(pack, who, t, undefined, 'think');
      if (k === 'climb') for (const t of a.words || []) add(pack, who, t, undefined, 'think');
      if (k === 'haggle') for (const t of [a.open || HAGGLE.open, a.low || HAGGLE.insulted, a.mid || HAGGLE.counter, HAGGLE.poor, a.last || HAGGLE.final]) add(pack, a.who, t);
    });
  }
  for (const e of extra) add(...e);
  return [...lines.values()];
}

// Everything said at the checkpoint: the examiner's questions, then each traveller voice.
export function wedgeLines() {
  const out = [], ask = q => out.push(['wedge', 'deckard', asked(q), undefined, 'vk']);
  BANK.forEach(ask); COVER.forEach(c => ask({ cat: 'probe', text: c[1] }));
  const openers = ['tired', 'plead', 'cold', 'plead', 'cold'];
  for (const v of WEDGE_VOICES) {
    const say = (t, f) => out.push(['w_' + v, v, t, f, 'vk']);
    for (const q of BANK) { say(q.h, q.hf); say(q.a, q.cat === 'animal' ? 'flat' : q.af); }
    COVER.forEach(c => say(c[2], 'nervous')); LIES.forEach(t => say(t, 'cold'));
    OPENERS.forEach((t, i) => say(t, openers[i])); say(CRUEL, 'smug');
  }
  return out;
}

export async function exploreAll(n, runs, trace) {
  const orig = Script.prototype.decide;
  Script.prototype.decide = function (fn, ...a) { trace(fn, ...a); return orig.call(this, fn, ...a); };
  try { return await explore(n, runs, (_, k, ...a) => trace(k, ...a)); } finally { Script.prototype.decide = orig; }
}
