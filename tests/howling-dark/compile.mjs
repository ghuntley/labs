// Compiles tests/howling-dark/story/*.txt into games/howling-dark/js/story.js
// and a flat list of directed lines for the voice pipeline. See story/FORMAT.md.
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const EMOTIONS = ("calm think warm tender happy joke wry sly proud mock scorn angry shout command firm cold menace " +
  "sad grief bitter tired relief fear nervous tense dread urgent plead surprise awe curious doubt whisper pain flat").split(" ");
export const VERBS = "talk here go follow search ask deduce debate quiz fight duel boss doom sneak escape survive defend focus struggle steady puzzle chase collect".split(" ");
export const PUZZLES = ["druaja", "chart", "cipher", "glyph"];
export const MODS = "soft loud slow fast hush".split(" ");
export const VIRTUES = ["mercy", "guile", "valor"];
export const GUISES = ["off", "holo", "ghost"];
export const CUES = "kneel sit lie fall rise stand cheer guard aim draw sheathe shrug nod shake wave drink reach stagger enter leave".split(" ");
export const FX = "flash red shake boom thunder dread dark light chime alarm clash shot rumble fade".split(" ");
export const EVENTS = "pause hesitates sighs laughs chuckles gasps scoffs sobs groans coughs exhales".split(" ");
export const PROPS = "memory book letter holo console crate relic sword cup candle plant body mask stone terminal sketch".split(" ");
const ITEMS = new Set(["search", "ask", "debate", "quiz", "deduce"]);

export const voiceId = (who, emo, text, d = "") => createHash("sha1").update(`${who}|${emo}|${text}${d ? "|" + d : ""}`).digest("hex").slice(0, 10);
const die = (ctx, m) => { throw new Error(`${ctx}: ${m}`); };
const range = (s) => { const [a, b = a] = String(s).split("-").map(Number); return [a, b]; };

// Strip performance markup for the subtitle.
export const plain = (t) => t.replace(/\[[^\]]*\]\s*/g, "").replace(/<\/?(whisper|emphasis|slow)>/g, "").replace(/\s+/g, " ").trim();

function tagged(s, ctx) {
  const m = /^\{([a-z]+)([123]?)((?:\s+[a-z]+)*)(?::\s*([^}]*))?\}\s*(.*)$/.exec(s || "");
  if (!m) die(ctx, `missing emotion in "${s}"`);
  if (m[1] !== "act" && !EMOTIONS.includes(m[1])) die(ctx, `unknown emotion ${m[1]}`);
  const mods = m[3].trim().split(/\s+/).filter(Boolean);
  for (const x of mods) if (!MODS.includes(x)) die(ctx, `unknown modifier ${x}`);
  const note = (m[4] || "").trim();
  if (/[\[\]<>|"{}]/.test(note)) die(ctx, `bad character in direction "${note}"`);
  const d = [[m[2], ...mods].filter(Boolean).join(" "), note].filter(Boolean).join(": ");
  return [m[1], m[5].trim(), d];
}
function spoken(who, emo, raw, d = "", ctx = "", guise, pick) {
  if (emo === "act") die(ctx, "{act} is only for choices");
  for (const [, ev] of raw.matchAll(/\[([^\]]*)\]/g)) if (!EVENTS.includes(ev)) die(ctx, `unknown vocal event [${ev}]`);
  if (/[<>{}]/.test(raw.replace(/<\/?(whisper|emphasis|slow)>/g, ""))) die(ctx, `stray bracket in "${raw}"`);
  if (raw.includes("|")) die(ctx, `stray | in "${raw}"`);
  const t = plain(raw);
  if (!t) die(ctx, "empty line");
  const say = (pick && [...raw.matchAll(/"([^"]+)"/g)].map((m) => m[1]).join(" ")) || raw;
  return { w: who, e: emo, t, v: voiceId(who, emo, say, d), ...(say !== t ? { say } : {}), ...(d ? { d } : {}), ...(guise ? { as: guise } : {}) };
}
function line(s, ctx) {
  if (s.startsWith("~")) { const [e, t, d] = tagged(s.slice(1).trim(), ctx); return spoken("narr", e, t, d, ctx); }
  const m = /^([a-z]+)(?:\/(\w+))?: (.*)$/.exec(s);
  if (!m) die(ctx, `cannot parse "${s}"`);
  if (m[2] && !GUISES.includes(m[2])) die(ctx, `unknown guise ${m[2]}`);
  const [e, t, d] = tagged(m[3], ctx);
  return spoken(m[1], e, t, d, ctx, m[2]);
}
function cue(s, ctx) {
  const [a, b] = s.split(/\s+/);
  if (a === "fx") { if (!FX.includes(b)) die(ctx, `unknown effect ${b}`); return { fx: b }; }
  if (!CUES.includes(b)) die(ctx, `unknown cue ${b}`);
  return { cue: b, who: a };
}
const beat = (s, ctx) => (s.startsWith("$ ") ? cue(s.slice(2).trim(), ctx) : line(s, ctx));
function choice(s, ctx, hero) {
  const [e, t, d] = tagged(s, ctx);
  return e === "act" ? { t } : spoken(hero, e, t, d, ctx, null, true);
}

export function parse(text, file = "?", chapters = []) {
  let ch, st, env, place, party = [], play = "hadrian", post, sub = null, menu = null;
  text.split("\n").forEach((raw, i) => {
    const l = raw.trim(), ctx = `${file}:${i + 1}`;
    if (!l || l.startsWith("//")) return;
    const p = l.split("|").map((x) => x.trim());
    const body = l.slice(2).trim();
    if (l.startsWith("# ")) {
      ch = { n: +p[0].slice(2), title: p[1], pages: range(p[2]), sum: "", steps: [], lore: [], notes: [] };
      chapters.push(ch); st = null; party = []; play = "hadrian"; sub = menu = null; return;
    }
    if (!ch) die(ctx, "text before a chapter");
    if (l.startsWith(": ")) { ch.sum = body; return; }
    if (l.startsWith("^ ")) { const [e, t, d] = tagged(body, ctx); ch.open = spoken("narr", e, t, d, ctx); return; }
    if (l.startsWith("% ")) { ch.notes.push(body); return; }
    if (l.startsWith("@ ")) { env = p[0].slice(2).trim(); place = p[1]; if (!place) die(ctx, "place needs a name"); return; }
    if (l.startsWith("! ")) { play = body; return; }
    if (l.startsWith("= ")) { const [e, t, d] = tagged(p[1], ctx); ch.lore.push({ h: p[0].slice(2).trim(), ...spoken("narr", e, t, d, ctx), ...(st ? { s: ch.steps.length - 1 } : {}) }); return; }
    if (l.startsWith("_ ")) {
      const k = p[0].slice(2).trim(), [e, t, d] = tagged(p[1], ctx);
      if (k !== "none" && !VIRTUES.includes(k)) die(ctx, "bad epilogue");
      (ch.end ||= {})[k] = spoken("narr", e, t, d, ctx); return;
    }
    if (l.startsWith("+ ") && p.length === 1 && /^([a-z]+ ?)+$/.test(body) && !(st?.k === "quiz" && st.items.length && !post && !st.items.at(-1).c.some((o) => o.ok))) { party = body === "none" ? [] : body.split(/\s+/); return; }
    if (l.startsWith("> ")) {
      const [k, ...a] = p[0].slice(2).trim().split(/\s+/);
      if (!VERBS.includes(k)) die(ctx, `unknown verb ${k}`);
      if (k === "puzzle" && !PUZZLES.includes(a[0])) die(ctx, `unknown puzzle ${a[0]}`);
      if (!p[1] || !/^\d+(-\d+)?$/.test(p[2] || "")) die(ctx, "step needs '> verb | objective | pages'");
      st = { k, a, o: p[1], pg: range(p[2]), env, at: place, party: [...party], pre: [], post: [] };
      if (play !== "hadrian") st.play = play;
      if (ITEMS.has(k)) st.items = [];
      ch.steps.push(st); post = false; sub = menu = null; return;
    }
    if (!st) die(ctx, "text before the first step");
    if (l === ">>") { post = true; sub = menu = null; return; }
    if (l === ".") { sub = null; menu = null; return; }
    const seq = post ? st.post : st.pre;
    if (l.startsWith("& ")) {
      if (["here", "deduce", "debate", "quiz"].includes(st.k)) die(ctx, `no banter in ${st.k}`);
      (st.mid ||= []).push(line(body, ctx)); return;
    }
    if (l.startsWith("? ")) {
      if (sub) die(ctx, "choice inside a branch; close it with '.'");
      const [e, t, d] = body.startsWith("{") ? tagged(body, ctx) : [null];
      menu = e ? { q: plain(t), ...spoken("narr", e, t, d, ctx), c: [] } : { q: body, c: [] };
      seq.push(menu); return;
    }
    if (l.startsWith("* ")) {
      const [g, need] = p[0].slice(2).trim().split(/\s+/);
      if (!VIRTUES.includes(g) || !menu) die(ctx, "bad choice");
      const c = { g, ...(need ? { need: +need } : {}), ...choice(p[1], ctx, play), more: p[2] ? [beat(p[2], ctx)] : [] };
      menu.c.push(c); sub = c.more; return;
    }
    if (l.startsWith("Q ")) {
      if (st.k !== "quiz") die(ctx, "Q outside a quiz");
      const [e, t, d] = body.startsWith("{") ? tagged(body, ctx) : ["curious", body, ""];
      st.items.push({ ...spoken(st.a[0], e, t, d, ctx), c: [] }); sub = null; return;
    }
    if (/^[+-] /.test(l)) {
      const ok = l[0] === "+", head = p[0].slice(2).trim();
      if (!ITEMS.has(st.k) || post) die(ctx, "stray item");
      if (st.k === "quiz") { const q = st.items.at(-1); if (!q) die(ctx, "answer before a question"); q.c.push({ ok, t: head }); return; }
      const more = p[1] ? [beat(p[1], ctx)] : [];
      let c;
      if (st.k === "debate") c = { ok, ...choice(head, ctx, play), more };
      else if (st.k === "deduce") c = { ok, pair: head.split(/\s*\+\s*/), more };
      else {
        const m = /^(.*?)\s*(?:\[(\w+)\])?$/.exec(head);
        if (m[2] && !PROPS.includes(m[2])) die(ctx, `unknown prop ${m[2]}`);
        c = { h: m[1], ...(m[2] ? { prop: m[2] } : {}), more };
      }
      st.items.push(c); sub = more; menu = null; return;
    }
    (sub || seq).push(beat(l, ctx));
  });
  return chapters;
}

export function compile(dir = join(here, "story")) {
  const chapters = [];
  for (const f of readdirSync(dir).filter((f) => f.endsWith(".txt")).sort()) parse(readFileSync(join(dir, f), "utf8"), f, chapters);
  return chapters;
}

export function lines(ch) {
  const out = [];
  const add = (x, kind) => { if (x?.v) out.push({ v: x.v, w: x.w, e: x.e, t: x.say || x.t, kind, ...(x.d ? { d: x.d } : {}), ...(x.as ? { as: x.as } : {}) }); };
  const walk = (seq, kind = "line") => { for (const x of seq || []) { if (x.q !== undefined) { add(x, "prompt"); for (const c of x.c) { add(c, "choice"); walk(c.more); } } else add(x, kind); } };
  add(ch.open, "open");
  for (const s of ch.steps) {
    walk(s.pre); walk(s.mid, "banter");
    for (const it of s.items || []) { add(it, s.k); walk(it.more, s.k === "search" || s.k === "ask" ? s.k : "line"); }
    walk(s.post);
  }
  for (const x of ch.lore) add(x, "lore");
  for (const x of Object.values(ch.end || {})) add(x, "end");
  return out;
}

export function source(chapters = compile()) {
  const idxFile = join(here, "voice/index.json");
  const idx = existsSync(idxFile) ? JSON.parse(readFileSync(idxFile, "utf8")) : {};
  const strip = (o) => JSON.parse(JSON.stringify(o, (k, v) => (k === "say" || k === "notes" || k === "d" ? undefined : v)));
  const data = chapters.map((c) => ({ ...strip(c), vo: idx[c.n] || null }));
  return `// Generated by tests/howling-dark/compile.mjs\nexport const STORY = ${JSON.stringify(data)};\n`;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const chapters = compile();
  const root = join(here, "../../games/howling-dark");
  mkdirSync(join(root, "js"), { recursive: true });
  writeFileSync(join(root, "js/story.js"), source(chapters));
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(chapters.map((c) => ({ n: c.n, lines: lines(c) }))));
  const all = chapters.flatMap(lines);
  console.log(`${chapters.length} chapters, ${chapters.reduce((n, c) => n + c.steps.length, 0)} steps, ${all.length} voiced lines, ${all.reduce((n, l) => n + plain(l.t).split(/\s+/).length, 0)} words`);
}
