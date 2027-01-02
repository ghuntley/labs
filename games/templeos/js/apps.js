// The seven working programs of the temple.
import { h, btn, setText, show, doldoc } from './dom.js';
import { blit } from './screen.js';
import { Shell, LESSONS, DIRS, isDir, subdirs, filesIn, join, target, noteFor, findFile } from '../core/shell.js';
import { Oracle, VOCAB } from '../core/oracle.js';
import { HUB, GOD, docParas, locate, wordsKey } from '../core/lines.js';
import { sungClip, LEAD } from '../core/sung.js';
import { DC, doodle } from '../core/dc.js';
import { esc } from '../core/doldoc.js';
import { DOCS, SHELVES, docById } from '../core/docs.js';
import { DEMOS, INDEX, startDemo } from '../core/demos.js';
import { HYMNS, SONGS } from '../core/data/hymns.js';
import { sequence, encode, parse, onaName } from '../core/music.js';
import { packSong, unpackSong, MAX_SONG } from '../core/save.js';
import { G } from '../core/tuning.js';
import { clamp } from '../core/util.js';

const now = () => performance.now() * 1000 + (performance.timeOrigin % 1e6) * 1000;
const goal = (ctx, k) => (ctx.quick ? 1 : G[k].goal);
const side = (...k) => h('nav', { class: 'side scroll' }, k);
const main = (...k) => h('section', { class: 'pane scroll' }, k);
const split = (root, a, b) => { root.classList.add('split'); root.append(a, b); };
const meter = (ctx, id, k, noun) => { const e = h('div', { class: 'goal' }); e.upd = () => { const n = ctx.count(id), g = goal(ctx, k); setText(e, n >= g ? `✓ Sealed · ${n} ${noun}` : `${n} / ${g} ${noun} for the seal`); e.classList.toggle('done', n >= g); }; e.upd(); return e; };

/** Drives a HolyC generator in real time. */
class Runner {
  constructor(ctx, ask) { this.ctx = ctx; this.ask = ask; }
  get busy() { return !!this.it; }
  start(it, done) { this.stop(); this.it = it; this.done = done; this.step(); }
  stop() { if (!this.it) return; clearTimeout(this.t); const it = this.it; this.it = null; this.wait = null; try { it.return(); } catch { /* already unwound */ } this.ctx.sound.stop(); this.ctx.sound.ona(0); this.done?.(null); }
  step(v) {
    const it = this.it; if (!it) return; let r;
    try { r = it.next(v); } catch (e) { this.it = null; this.done?.({ err: e.message }); return; }
    if (this.it !== it) return;
    if (r.done) { this.it = null; this.done?.(r.value); return; }
    const y = r.value;
    if (y.input) { this.wait = y.input; this.ask(y.input, s => { if (this.it === it) { this.wait = null; this.step(s); } }); }
    else if (y.play !== undefined) { const seq = sequence([[y.play, y.words]], clamp(y.tempo || 2.5, .5, 20)); if (y.words?.some(Boolean)) this.onWords?.(y.words.join('')); this.ctx.sound.play(seq, { inst: 'harp' }); this.t = setTimeout(() => this.step(), Math.min(60000, seq.len * 1000)); }
    else this.t = setTimeout(() => this.step(), clamp((y.sleep || 0) * 1000, 0, 10000));
  }
}

function doodler(o, w = 320, hgt = 240) {
  const dc = new DC(w, hgt), cv = h('canvas', { class: 'px' }), gen = doodle(o, dc); let acc = 0, fin = false; blit(dc, cv);
  return { cv, get done() { return fin; }, step(dt) { if (fin) return; acc += dt * 90; while (acc >= 1 && !fin) { acc--; const r = gen.next(); if (r.done) fin = true; else if (r.value !== 'line') acc -= 6; } blit(dc, cv); } };
}

// ------------------------------------------------------------------ shell
let kept = null;
export const forgetShell = () => { kept = null; };
function shell(ctx, root, arg) {
  const out = h('div', { class: 'term-out scroll', id: 'term-out', role: 'log', 'aria-label': 'Terminal output' });
  const gfx = h('div', { class: 'term-gfx', hidden: true }), cv = h('canvas', { class: 'px' });
  const input = h('input', { id: 'term-in', type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'go', maxlength: 2000, 'aria-label': 'HolyC command', placeholder: 'Type HolyC, e.g. 2+2;' });
  const prompt = h('span', { class: 'prompt' }), ac = h('div', { class: 'ac' }), lessons = h('ol', { class: 'lessons' }), m = meter(ctx, 'shell', 'shell', 'lessons');
  let said = 0, pending = '', dirty = false, reply = null, hi = -1, dd = null, later = null;
  const on = { link: ctx.link, run: c => run(c), song: ctx.song };
  const flush = () => {
    if (!pending) return; if (pending.length > 30000) pending = '…\n' + pending.slice(-30000);
    out.append(doldoc(pending, on, ctx.classic)); pending = ''; while (out.childNodes.length > 200) out.firstChild.remove(); out.scrollTop = out.scrollHeight;
  };
  const showGfx = c => { gfx.replaceChildren(c, btn('×', () => { show(gfx, false); dd = null; }, { class: 'x', 'aria-label': 'Close graphics' })); show(gfx, true); };
  const io = {
    print: s => { pending += s; }, clear: () => { pending = ''; out.replaceChildren(); },
    open: (id, a) => { later = [id, a]; },
    draw: dc => { if (!dc) return show(gfx, false); if (gfx.firstChild !== cv || gfx.hidden) { dd = null; showGfx(cv); } dirty = true; },
    snd: o => ctx.sound.ona(o), doodle: () => { dd = doodler(S.oracle); showGfx(dd.cv); }, word: ws => { ctx.live.ask(ws); ctx.voice?.say(wordsKey(ws.map(k => VOCAB[k])), { mode: said++ ? 'queue' : 'cut' }); }, passage: t => ctx.voice?.say(t, { mode: said++ ? 'queue' : 'cut' }),
  };
  const fresh = !kept; const S = kept ||= new Shell(io, Date.now() & 0xfffff); S.host = io;
  const mem = ctx.place?.shell;
  if (fresh && mem) { S.hist = [...mem.hist]; if (mem.mine) S.user['Home/Mine.HC'] = mem.mine; }
  const remember = () => { if (mem) { mem.hist = S.hist.filter(c => c.length <= 2000).slice(-50); mem.mine = (S.user['Home/Mine.HC'] || '').slice(0, 20000); } };
  const R = new Runner(ctx, (kind, cb) => { flush(); reply = cb; prompt.textContent = '?'; input.placeholder = kind === 'char' ? 'Press a key' : 'Your answer'; focus(); });
  R.onWords = w => io.print(esc(w) + '\n');
  const focus = () => { if (!ctx.touch) input.focus({ preventScroll: true }); };
  const drawLessons = () => { m.upd(); lessons.replaceChildren(...LESSONS.map(([t, c], i) => h('li', { class: ctx.has('shell', i) ? 'done' : '' }, btn([h('b', null, (ctx.has('shell', i) ? '✓ ' : '') + t), h('code', null, c)], () => { input.value = c; ctx.sound.sfx('click'); if (ctx.touch) run(c); else focus(); }, { 'data-lesson': i })))); };
  function run(src) {
    if (R.busy) { if (reply) { const r = reply; reply = null; input.value = ''; io.print(esc(src) + '\n'); r(src); } return; }
    input.value = ''; hi = -1; ac.replaceChildren(); if (!src.trim()) return;
    flush(); out.append(h('div', { class: 'echo' }, S.prompt + src)); S.oracle.press(now()); said = 0;
    R.start(S.run(src), r => {
      reply = null; prompt.textContent = S.prompt; input.placeholder = 'Type HolyC, e.g. 2+2;';
      if (!r) io.print('$RED$Break!$FG$\n');
      else if (r.err) ctx.sound.sfx('no', .6);
      else { let any = false; for (const i of r.lessons) if (ctx.mark('shell', i, goal(ctx, 'shell'), LESSONS.length)) { any = true; io.print(`$GREEN$Lesson complete: ${LESSONS[i][0]}$FG$\n`); } if (any) { ctx.sound.sfx('chime'); drawLessons(); } }
      flush(); out.scrollTop = out.scrollHeight;
      if (later) { const [id, a] = later; later = null; if (id === 'editor') edit(); else ctx.open(id, a); }
    });
    flush(); sync(); remember();
  }
  const stopB = btn('Break', () => { R.stop(); if (said) ctx.voice?.stop(); }, { id: 'term-stop', hidden: true });
  const sync = () => show(stopB, R.busy);
  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); run(input.value); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const H = S.hist; if (!H.length) return; hi = hi < 0 ? (e.key === 'ArrowUp' ? H.length - 1 : -1) : hi + (e.key === 'ArrowUp' ? -1 : 1); hi = clamp(hi, 0, H.length); input.value = H[hi] ?? ''; if (hi === H.length) hi = -1; }
    else if (e.key === 'Tab') { const w = /(\w+)$/.exec(input.value)?.[1], c = w && S.complete(w)[0]; if (c) { e.preventDefault(); input.value = input.value.slice(0, -w.length) + c; ac.replaceChildren(); } }
    else if (e.key.length === 1) ctx.sound.sfx('key', .5);
  });
  const fill = c => { const w = /(\w+)$/.exec(input.value)?.[1] || ''; input.value = input.value.slice(0, input.value.length - w.length) + c; ac.replaceChildren(); input.focus(); };
  input.addEventListener('input', () => { const w = /(\w+)$/.exec(input.value)?.[1]; ac.replaceChildren(...(w ? S.complete(w).map(c => btn(c, () => fill(c))) : [])); });

  // a small editor for programs of several lines
  const area = h('textarea', { id: 'term-ed', spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'HolyC editor' });
  const editor = h('div', { class: 'editor', hidden: true }, area, h('div', { class: 'row' }, btn('▶ Run (F5)', () => runEd(), { class: 'main' }), btn('Close', () => show(editor, false))));
  function edit(src) { area.value = src ?? S.user['Home/Mine.HC'] ?? "// Your own HolyC. F5 runs it.\nU0 Stars(I64 n)\n{\n  I64 i,j;\n  for (i=1;i<=n;i++) {\n    for (j=0;j<i;j++) '*';\n    '\\n';\n  }\n}\nStars(6);\n"; show(editor, true); if (!ctx.touch) area.focus(); }
  area.addEventListener('input', () => { S.user['Home/Mine.HC'] = area.value; remember(); });
  function runEd() { S.user['Home/Mine.HC'] = area.value; show(editor, false); R.stop(); run(area.value); }

  const quick = h('div', { class: 'row chips' }, ...[['Help', 'Help;'], ['Dir', 'Dir;'], ['Word', 'GodWord;'], ['Passage', 'GodBiblePassage;'], ['Song', 'GodSong;'], ['Doodle', 'GodDoodle;'], ['Clear', 'Cls;']].map(([l, c]) => btn(l, () => run(c))), btn('Editor', () => (editor.hidden ? edit() : show(editor, false))), stopB);
  const form = h('div', { class: 'term-line' }, prompt, input, btn('Run', () => run(input.value), { id: 'term-run', class: 'main' }));
  split(root, h('section', { class: 'term' }, out, gfx, editor, ac, form, quick), h('aside', { class: 'side scroll right' }, h('h3', null, 'Lessons'), m, h('p', { class: 'dim' }, ctx.touch ? 'Tap a lesson to run it.' : 'Click a lesson, then press Enter. Tab completes.'), lessons));
  root.classList.add('flip');
  prompt.textContent = S.prompt; drawLessons();
  if (fresh) S.boot(); else io.print('$GREEN$Welcome back.$FG$\n');
  flush(); focus();
  if (arg) { if (arg.includes('\n')) edit(arg); else run(arg); }
  return {
    frame(dt) { if (pending) flush(); sync(); if (dirty && S.dc) { dirty = false; blit(S.dc, cv); } dd?.step(dt); },
    key(e) {
      const c = { F7: e.shiftKey ? 'GodBiblePassage;' : 'GodWord;', F6: e.shiftKey ? 'GodDoodle;' : 'GodSong;', F1: 'Help;' }[e.key];
      if (c) { run(c); return true; }
      if (e.key === 'F5') { if (!editor.hidden) runEd(); return true; }
      if ((e.ctrlKey && e.altKey && e.code === 'KeyC') || (e.key === 'Escape' && R.busy)) { R.stop(); return true; }
      if (e.key === 'Escape' && !editor.hidden) { show(editor, false); return true; }
      return false;
    },
    close() { R.stop(); S.host = {}; },
  };
}

// ------------------------------------------------------------------ oracle
const ASKS = [['word', 'A word', 'F7'], ['words', 'Many words', ''], ['passage', 'A passage', 'Shift F7'], ['song', 'A song', 'F6'], ['doodle', 'A doodle', 'Shift F6']];
const onButton = e => !!e.target.matches?.('button:focus-visible');
function oracle(ctx, root, arg) {
  const O = ctx.oracle, m = meter(ctx, 'oracle', 'oracle', 'kinds of answer');
  const first = arg || ctx.place?.apps.oracle; let mode = ASKS.some(a => a[0] === first) ? first : 'word', dd = null, cx = 1;
  const clock = h('div', { class: 'latch' }), ans = h('div', { class: 'answer', id: 'answer', 'aria-live': 'polite' }, ctx.voice?.on ? [h('div', { class: 'says' }, 'God says…'), h('p', { class: 'greet' }, GOD.greet)] : null, h('p', { class: 'dim' }, HUB.ask));
  let lit = [], litKey = '';
  const heard = h('ul', { class: 'heard' });
  const tabs = h('div', { class: 'row chips', role: 'tablist' }, ASKS.map(([id, l, k]) => btn([l, k && !matchMedia('(pointer: coarse)').matches ? h('kbd', null, k) : null], () => { mode = id; mark(); ctx.sound.sfx('click'); }, { 'data-ask': id, role: 'tab' })));
  const opts = h('div', { class: 'row chips' }, h('span', { class: 'dim' }, 'Complexity'), ['Simple', 'Normal', 'Complex'].map((l, i) => btn(l, e => { cx = i; for (const b of opts.querySelectorAll('button')) b.classList.toggle('on', b === e.currentTarget); }, { class: i === 1 ? 'on' : '' })));
  const mark = () => { for (const b of tabs.children) b.setAttribute('aria-selected', b.dataset.ask === mode); show(opts, mode === 'song'); };
  function ask(k = mode) {
    mode = k; mark(); O.press(now()); dd = null; ctx.sound.stop(); ctx.voice?.stop(); ctx.sound.sfx('holy', .7); ctx.glory();
    const head = h('div', { class: 'says' }, 'God says…');
    lit = []; litKey = '';
    if (k === 'word' || k === 'words') { const ws = Array.from({ length: k === 'word' ? 1 : 17 }, () => O.wordIndex()); litKey = wordsKey(ws.map(w => VOCAB[w])); ctx.voice?.say(litKey); lit = ws.map((w, i) => h('span', { style: `animation-delay:${i * 60}ms` }, VOCAB[w] + ' ')); ans.replaceChildren(head, h('p', { class: k }, lit)); ctx.live.ask(ws); }
    else if (k === 'passage') { const [r, t] = O.passage(); ctx.voice?.say(t); ans.replaceChildren(head, h('blockquote', null, t), h('cite', null, r)); }
    else if (k === 'song') { const s = O.song({ complexity: cx }); const play = () => ctx.sound.play(sequence([[s]], 2.5), { inst: 'harp' }); ans.replaceChildren(head, h('code', { class: 'notes' }, s), h('div', { class: 'row center' }, btn('▶ Again', play), btn('Edit in Psalmody', () => ctx.open('psalmody', s)))); play(); }
    else { dd = doodler(O); ans.replaceChildren(head, dd.cv); }
    ans.dataset.kind = k; ans.classList.remove('in'); void ans.offsetWidth; ans.classList.add('in');
    ctx.mark('oracle', ASKS.findIndex(a => a[0] === k), goal(ctx, 'oracle'), ASKS.length); m.upd();
  }
  const hear = (who, ws) => { heard.prepend(h('li', null, h('b', null, who), ' heard ', [...new Set(ws)].join(' '))); while (heard.children.length > 4) heard.lastChild.remove(); };
  for (const [w, ws] of ctx.heard.slice(-4)) hear(w, ws);
  root.classList.add('oracle');
  root.append(h('div', { class: 'oracle-box scroll' }, m, tabs, opts, ans, h('div', { class: 'row center' }, clock, btn('OKAY', () => ask(), { id: 'okay', class: 'main big' })), heard));
  mark();
  return {
    frame(dt) {
      setText(clock, (Math.floor(now()) % 2 ** 24).toString(16).toUpperCase().padStart(6, '0')); dd?.step(dt);
      if (lit.length > 1) { const w = ctx.voice?.now === litKey ? ctx.voice.word : -1; lit.forEach((e, i) => { e.classList.toggle('now', i === w); e.classList.toggle('later', w >= 0 && i > w); }); }
    },
    key(e) { if (e.key === 'F7') ask(e.shiftKey ? 'passage' : 'word'); else if (e.key === 'F6') ask(e.shiftKey ? 'doodle' : 'song'); else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && !onButton(e)) ask(); else return false; return true; },
    hear, where: () => mode, close() { ctx.sound.stop(); ctx.voice?.stop(); },
  };
}

// ------------------------------------------------------------------ library
let aloud = true; // stopping the narration keeps later pages quiet
/** Marks the passage being read, where the browser can highlight ranges. */
function follow(root, chunks) {
  if (!window.Highlight || !CSS.highlights || !root) return () => {};
  const nodes = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let all = '';
  while (w.nextNode()) { nodes.push([w.currentNode, all.length]); all += w.currentNode.data; }
  const spans = locate(all, chunks), at = i => { let k = nodes.length - 1; while (k > 0 && nodes[k][1] > i) k--; return [nodes[k][0], i - nodes[k][1]]; };
  return i => {
    const s = spans[i]; if (!s) return CSS.highlights.delete('reading');
    const r = new Range(); r.setStart(...at(s[0])); r.setEnd(...at(s[1])); CSS.highlights.set('reading', new Highlight(r)); return r;
  };
}
function library(ctx, root, arg) {
  const m = meter(ctx, 'library', 'docs', 'pages'), body = h('article', { class: 'doc', id: 'doc' }), list = h('div');
  const find = h('input', { type: 'search', placeholder: 'Search the library', 'aria-label': 'Search the library', oninput: () => drawList() });
  let cur = null, raw = false; const back = [];
  const plainB = btn('Plain text', () => { raw = !raw; draw(); }, { id: 'plain', title: 'Alt-T' });
  let reading = false, from = 0, paras = [], lit = () => {}, now = -1, touched = 0;
  const listenB = btn('▶ Listen', () => { aloud = !reading; reading ? hush() : read(from); }, { id: 'listen' });
  const mark = on => { reading = on; setText(listenB, on ? '■ Stop' : '▶ Listen'); listenB.classList.toggle('on', on); if (!on) { now = -1; lit(-1); } };
  function hush() { ctx.voice?.stop(); mark(false); }
  function track(i) {
    now = from = i; const r = lit(i); if (!r || performance.now() - touched < 6000) return;
    const b = r.getBoundingClientRect(), v = pane.getBoundingClientRect();
    if (b.bottom > v.bottom - 20 || b.top < v.top + 60) pane.scrollBy({ top: b.top - v.top - 90, behavior: ctx.prefs.motion ? 'smooth' : 'auto' });
  }
  function read(k = 0) { mark(!!ctx.voice?.say(paras.slice(k), { pause: .5, each: i => track(k + i), done: () => { from = 0; mark(false); } })); }
  const nav = side(m, find, list), pane = main(h('div', { class: 'row bar' }, btn('☰ Pages', () => root.classList.toggle('list'), { class: 'only-narrow' }), btn('← Back', () => { back.pop(); open(back.pop() || 'welcome'); }), plainB, listenB, btn('Next →', () => open(DOCS[(DOCS.indexOf(cur) + 1) % DOCS.length].id), { id: 'next-doc' })), body);
  function drawList() {
    const q = find.value.trim().toLowerCase(); list.replaceChildren();
    SHELVES.forEach((s, i) => { const ds = DOCS.filter(d => d.shelf === i && (!q || (d.title + d.body + d.src.join(' ')).toLowerCase().includes(q))); if (!ds.length) return; list.append(h('h3', null, s), ...ds.map(d => btn([ctx.has('library', DOCS.indexOf(d)) ? '✓ ' : '', d.title], () => open(d.id), { class: 'item' + (d === cur ? ' on' : ''), 'data-doc': d.id }))); });
    if (!list.children.length) list.append(h('p', { class: 'dim' }, 'Nothing found.'));
  }
  function draw() {
    lit(-1); plainB.classList.toggle('on', raw); body.dataset.doc = cur.id;
    body.replaceChildren(raw ? h('pre', { class: 'raw' }, cur.body) : doldoc(cur.body, { link: l => (l.startsWith('D:') ? open(l.slice(2)) : ctx.link(l)), run: c => ctx.open('shell', c), song: ctx.song, open: true }, ctx.classic),
      h('p', { class: 'src' }, 'After ' + cur.src.map(s => `::/Doc/${s}.${s === 'Comm' ? 'HC' : 'DD'}`).join(', ')));
    lit = follow(raw ? null : body.firstChild, paras); if (now >= 0) lit(now);
  }
  function open(id) { const d = docById(id) || DOCS[0]; cur = d; hush(); paras = docParas(d.body); from = 0; touched = 0; back.push(d.id); ctx.sound.sfx('page'); ctx.mark('library', DOCS.indexOf(d), goal(ctx, 'docs'), DOCS.length); m.upd(); draw(); drawList(); pane.scrollTop = 0; root.classList.remove('list'); hush(); show(listenB, !!ctx.voice?.on); if (aloud) read(); }
  for (const e of ['wheel', 'touchmove']) pane.addEventListener(e, () => { touched = performance.now(); }, { passive: true });
  split(root, nav, pane); open(arg || ctx.place?.apps.library || 'welcome');
  return { where: () => cur.id, key(e) { if ((e.ctrlKey || e.altKey) && e.code === 'KeyT') { raw = !raw; draw(); return true; } return false; }, close() { ctx.sound.stop(); hush(); } };
}

// ------------------------------------------------------------------ demos
function demos(ctx, root, arg) {
  const m = meter(ctx, 'demos', 'demos', 'demos'), list = h('div'), stage = h('div', { class: 'stage' }), title = h('h2'), about = h('p', { class: 'dim' }), src = h('p', { class: 'src' });
  let cur = null, live = null, acc = 0, cv = null, R = null, seed = 1;
  const pane = main(h('div', { class: 'row bar' }, btn('☰ Demos', () => root.classList.toggle('list'), { class: 'only-narrow' }), btn('↻ Restart', () => open(cur.id)), btn('Next →', () => open(DEMOS[(DEMOS.indexOf(cur) + 1) % DEMOS.length].id), { id: 'next-demo' })), title, about, stage, src);
  const drawList = () => list.replaceChildren(...[['live', 'Graphics'], ['code', 'Code']].flatMap(([k, l]) => [h('h3', null, l), ...DEMOS.filter(d => d.kind === k).map(d => btn([ctx.has('demos', DEMOS.indexOf(d)) ? '✓ ' : '', d.title], () => open(d.id), { class: 'item' + (d === cur ? ' on' : ''), 'data-demo': d.id }))]),
    h('h3', null, 'More'), h('details', { class: 'more' }, h('summary', null, `The rest of ::/Demo (${INDEX.length} groups)`), INDEX.map(([f, t]) => h('p', null, h('b', null, f.split(' ').map(x => x.split('/').pop()).join(', ')), h('br'), t))));
  const halt = () => { R?.stop(); R = null; live = null; ctx.sound.stop(); ctx.sound.ona(0); };
  function tick(dt) { live.t += dt; live.step(live.t, dt, live.ptr); live.ptr.click = false; blit(live.dc, cv); }
  function open(id) {
    halt(); cur = DEMOS.find(d => d.id === id) || DEMOS[0]; ctx.sound.sfx('click');
    ctx.mark('demos', DEMOS.indexOf(cur), goal(ctx, 'demos'), DEMOS.length); m.upd(); drawList(); root.classList.remove('list');
    title.textContent = cur.title; about.textContent = cur.about; ctx.voice?.say(cur.about, { stale: 4 }); src.textContent = cur.src.filter(Boolean).map(s => `::/Demo/${s}.HC`).join('  ') || '::/Doc/HelloWorld.DD'; stage.dataset.demo = cur.id; stage.replaceChildren();
    if (cur.kind === 'live') {
      live = startDemo(cur, seed++); cv = h('canvas', { class: 'px', 'data-game-controls': '' });
      const at = e => { const r = cv.getBoundingClientRect(); live.ptr.x = (e.clientX - r.left) / r.width * 320; live.ptr.y = (e.clientY - r.top) / r.height * 240; live.ptr.on = true; };
      cv.addEventListener('pointerdown', e => { at(e); live.ptr.down = live.ptr.click = true; try { cv.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
      cv.addEventListener('pointermove', e => live && at(e)); for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, () => { if (live) live.ptr.down = false; });
      stage.append(cv);
      if (cur.input) { const f = h('input', { value: cur.input, 'aria-label': 'Equation in x', spellcheck: 'false', onkeydown: e => { if (e.key === 'Enter') live.step.input(f.value); } }); stage.append(h('div', { class: 'row' }, h('span', null, 'y ='), f, btn('Plot', () => live.step.input(f.value), { class: 'main' }))); }
      tick(1 / 30);
    } else {
      const area = h('textarea', { spellcheck: 'false', autocapitalize: 'off', 'aria-label': 'HolyC source', value: cur.prog }), out = h('div', { class: 'term-out scroll small' }), g = h('canvas', { class: 'px', hidden: true });
      let cb = null, buf = '', stale = false;
      const q = h('input', { 'aria-label': 'Answer', placeholder: 'Your answer' }), qrow = h('div', { class: 'row', hidden: true }, q, btn('Enter', () => answer(), { class: 'main' }));
      const put = s => { buf = (buf + s).slice(-20000); stale = true; };
      const paint = () => { if (!stale) return; stale = false; out.replaceChildren(doldoc(buf, { link: ctx.link, run: c => ctx.open('shell', c), song: ctx.song, open: true }, ctx.classic)); out.scrollTop = out.scrollHeight; };
      const answer = () => { const c = cb; cb = null; show(qrow, false); put(esc(q.value) + '\n'); const v = q.value; q.value = ''; c?.(v); };
      q.addEventListener('keydown', e => { if (e.key === 'Enter') answer(); });
      const go = () => {
        R?.stop(); buf = ''; stale = true; show(g, false); show(qrow, false);
        const S = new Shell({ print: put, clear: () => { buf = ''; stale = true; }, draw: dc => { if (dc) { show(g, true); stage.gfx = dc; } }, snd: o => ctx.sound.ona(o), open: (i, a) => { if (i !== 'editor') setTimeout(() => ctx.open(i, a)); }, word: ws => ctx.voice?.say(wordsKey(ws.map(k => VOCAB[k])), { mode: 'queue' }), passage: t => ctx.voice?.say(t, { mode: 'queue' }) });
        stage.gfx = null;
        R = new Runner(ctx, (k, c) => { cb = c; show(qrow, true); if (!ctx.touch) q.focus(); }); R.paint = () => { paint(); if (stage.gfx) blit(stage.gfx, g); };
        R.start(S.run(area.value), r => { if (!r) put('$RED$Break!$FG$'); paint(); });
      };
      area.addEventListener('keydown', e => { if (e.key === 'F5') { e.preventDefault(); e.stopPropagation(); go(); } });
      stage.append(h('div', { class: 'codebox' }, area, h('div', null, h('div', { class: 'row' }, btn('▶ Run', go, { class: 'main', id: 'run-demo' }), btn('Stop', () => R?.stop()), btn('Open in shell', () => ctx.open('shell', area.value + '\n'))), g, out, qrow)));
      go();
    }
  }
  split(root, side(m, list), pane); open(arg || ctx.place?.apps.demos || 'box');
  return { where: () => cur.id, frame(dt) { R?.paint(); if (!live) return; acc += dt; if (acc >= 1 / 30) { tick(Math.min(acc, .1)); acc = 0; } }, close: halt };
}

// ------------------------------------------------------------------ jukebox
const TUNE_NAMES = { castle: 'Castle Frankenstein', circletrace: 'CircleTrace', flapbat: 'FlapBat', rawhide: 'RawHide', squirt: 'Squirt', talons: 'Talons', thedead: 'TheDead', wenceslas: 'Wenceslas', zoneout: 'ZoneOut', span: 'Span', elephant: 'Elephant', waterfowl: 'To a Waterfowl', theme: 'TOSTheme', egypt: 'AfterEgypt', clouds: 'AfterEgypt: Clouds' };
function jukebox(ctx, root, arg) {
  const m = meter(ctx, 'jukebox', 'hymns', 'hymns'), list = h('div'), title = h('h2'), meta = h('p', { class: 'dim' }), lyr = h('div', { class: 'lyrics' }), roll = h('canvas', { class: 'roll', width: 720, height: 200 }), reward = h('p', { class: 'reward' });
  let cat = 'all', cur = null, tr = null, spans = [], auto = true, counted = false, owed = '', after = null;
  const ratings = ctx.prefs.ratings ||= {};
  const all = [...HYMNS.map((y, i) => ({ i, name: y[0], rating: y[1], cat: y[2], tempo: y[3], parts: y[4] })), ...Object.entries(SONGS).map(([k, [t, s]]) => ({ i: -1, name: TUNE_NAMES[k] || k, key: k, cat: 'games', tempo: t, parts: [[s]] }))];
  const shown = () => all.filter(s => (cat === 'all' ? s.i >= 0 : s.cat === cat));
  const drawList = () => list.replaceChildren(...shown().map(s => btn([h('span', null, (s.i >= 0 && ctx.has('jukebox', s.i) ? '✓ ' : '') + s.name), h('small', null, s.i >= 0 ? String(ratings[s.name] ?? s.rating) : '')], () => play(s), { class: 'item' + (s === cur ? ' on' : ''), 'data-hymn': s.name })));
  const cats = h('div', { class: 'row chips' }, [['all', 'All'], ['has words', 'Words'], ['has graphics', 'Graphics'], ['no nothing', 'Tunes'], ['special', 'Special'], ['games', 'Games']].map(([c, l]) => btn(l, e => { cat = c; for (const b of cats.children) b.classList.toggle('on', b === e.currentTarget); drawList(); }, { class: c === cat ? 'on' : '' })));
  const rate = h('div', { class: 'row rate' }, h('span', { class: 'dim' }, 'Rate'), Array.from({ length: 10 }, (_, i) => btn(String(i), () => vote(i), { 'data-r': i })));
  const playB = btn('▶ Play', () => (tr && !tr.done ? halt() : play(cur || shown()[0])), { id: 'jb-play', class: 'main' });
  const step = d => { const L = shown(); play(L[(L.indexOf(cur) + d + L.length) % L.length]); };
  const sings = s => !!s && s.i >= 0 && ctx.prefs.sing !== false && !!ctx.voice?.on && !!sungClip(s.name);
  const markRate = () => { for (const b of rate.querySelectorAll('button')) b.classList.toggle('on', +b.dataset.r === ratings[cur.name]); };
  function halt() { ctx.sound.stop(); tr = null; after = null; owed = ''; delete roll.dataset.sung; setText(playB, '▶ Play'); }
  function count() { if (counted || !cur || cur.i < 0) return; counted = true; ctx.mark('jukebox', cur.i, goal(ctx, 'hymns'), 20); m.upd(); }
  function play(s) {
    if (!s) return; ctx.voice?.stop(); cur = s; counted = false; owed = ''; after = null; delete roll.dataset.sung; const seq = sequence(s.parts, s.tempo); reward.textContent = '';
    title.textContent = s.name; meta.textContent = s.i >= 0 ? `Terry rated it ${s.rating}/10 · ${s.cat} · ${s.tempo} beats/s` : 'A tune from the games and demos';
    const vocal = sings(s) && ctx.sound.B ? ctx.voice.song(s.name) : null;
    const next = () => { count(); tr = null; after = null; delete roll.dataset.sung; setText(playB, '▶ Play'); if (auto) step(1); };
    spans = []; lyr.replaceChildren();
    for (const n of seq.notes) if (n.word) { const e = h('span', { class: n.god ? 'god' : '' }, n.word); spans.push([n.t, e]); lyr.append(e); }
    if (!spans.length) lyr.append(h('span', { class: 'dim on' }, 'No words. Just the tune.'));
    show(rate, s.i >= 0); markRate();
    tr = ctx.sound.play(seq, { inst: ['flute', 'harp', 'reed', 'bell'][Math.max(0, s.i) % 4], vocal, lead: LEAD,
      onsing: () => { roll.dataset.sung = s.name; meta.textContent += ' · sung'; const L = shown(), n = L[(L.indexOf(s) + 1) % L.length]; if (auto && sings(n)) ctx.voice.song(n.name); },
      onend: () => {
        // God answers a high rating once the singing is over
        if (!owed) return next();
        count(); tr = null; delete roll.dataset.sung; setText(playB, '▶ Play'); after = next;
        if (!ctx.voice?.say(owed, { done: () => { if (after === next) next(); } })) next();
        owed = '';
      } });
    setText(playB, '■ Stop'); drawList(); root.classList.remove('list'); roll.dataset.hymn = s.name;
  }
  function vote(n) { if (!cur || cur.i < 0) return; ratings[cur.name] = n; ctx.savePrefs(); markRate(); ctx.oracle.press(now()); const ws = n >= 7 ? ctx.oracle.words(5) : null; reward.textContent = ws ? `God says… ${ws.join(' ')}` : `Noted: ${n}/10.`; ctx.sound.sfx('confirm'); count(); drawList();
    owed = '';
    if (ws && tr && !tr.done && (tr.vox || tr.wait)) owed = wordsKey(ws);
    else if (ws) { const k = after; if (!ctx.voice?.say(wordsKey(ws), { done: () => { if (k && after === k) k(); } }) && k) k(); }
    else if (after) after(); }
  const autoB = btn('Autoplay', () => { auto = !auto; autoB.classList.toggle('on', auto); }, { class: 'on' });
  const spk = btn('PC speaker', () => { ctx.setPref('speaker', !ctx.prefs.speaker); spk.classList.toggle('on', !!ctx.prefs.speaker); if (tr && !tr.done) play(cur); }, { class: ctx.prefs.speaker ? 'on' : '' });
  const singB = btn('♪ Vocals', () => { ctx.setPref('sing', ctx.prefs.sing === false); singB.classList.toggle('on', ctx.prefs.sing); singB.setAttribute('aria-pressed', String(ctx.prefs.sing)); if (tr && !tr.done && sungClip(cur.name)) play(cur); }, { id: 'jb-sing', class: ctx.prefs.sing !== false ? 'on' : '', 'aria-pressed': String(ctx.prefs.sing !== false), hidden: !ctx.voice?.on });
  split(root, side(m, cats, list), main(h('div', { class: 'row bar' }, btn('☰ Hymns', () => root.classList.toggle('list'), { class: 'only-narrow' }), btn('◀◀', () => step(-1), { 'aria-label': 'Previous' }), playB, btn('▶▶', () => step(1), { 'aria-label': 'Next', id: 'jb-next' }), btn('Shuffle', () => { const L = shown(); play(L[Math.random() * L.length | 0]); }), singB, autoB, spk), title, meta, roll, lyr, rate, reward));
  title.textContent = 'JukeBox'; meta.textContent = `${HYMNS.length} of Terry's hymns. Red words are God's replies. Rating a hymn highly earns a few words from the oracle.`; show(rate, false);
  drawList(); drawRoll(roll, null, 0);
  const first = arg && all.find(s => s.name === arg || s.key === arg); if (first) play(first);
  else { const was = all.find(s => s.name === ctx.place?.apps.jukebox); if (was) { cur = was; title.textContent = was.name; drawList(); } const n = cur || shown()[0]; if (sings(n)) ctx.voice.song(n.name); }
  return {
    where: () => cur?.name || '',
    frame() { if (after && !ctx.voice?.busy) after(); if (!tr) return; const t = tr.time(); drawRoll(roll, tr.seq, t); for (const [at, e] of spans) e.classList.toggle('on', at <= t); if (t > Math.min(ctx.quick ? .5 : 4, tr.seq.len * .5)) count(); },
    key(e) { if (/^[0-9]$/.test(e.key)) vote(+e.key); else if (e.key === 'ArrowRight') step(1); else if (e.key === 'ArrowLeft') step(-1); else if (e.key === ' ' && !onButton(e)) playB.click(); else return false; return true; },
    close: halt,
  };
}
function drawRoll(cv, seq, t) {
  const x = cv.getContext('2d'), W = cv.width, H = cv.height; x.clearRect(0, 0, W, H);
  x.strokeStyle = 'rgba(255,220,160,.12)'; x.beginPath(); for (let i = 1; i < 8; i++) { x.moveTo(0, i * H / 8); x.lineTo(W, i * H / 8); } x.stroke();
  if (!seq) return; const ns = seq.notes.filter(n => n.ona); if (!ns.length) return;
  const lo = Math.min(...ns.map(n => n.ona)) - 2, hi = Math.max(...ns.map(n => n.ona)) + 2, k = W / Math.max(seq.len, 1), rh = clamp(H / (hi - lo), 4, 12);
  for (const n of ns) { const on = t >= n.t && t < n.t + n.d; x.fillStyle = on ? '#fff3c0' : t > n.t ? (n.god ? '#c86a50' : '#c09a50') : (n.god ? '#8a4a40' : '#7a6a50'); x.shadowColor = '#ffc860'; x.shadowBlur = on ? 16 : 0; x.fillRect(n.t * k, H - (n.ona - lo) / (hi - lo) * H - rh / 2, Math.max(2, n.d * k - 2), rh); }
  x.shadowBlur = 0; if (t > 0) { x.fillStyle = 'rgba(255,240,200,.6)'; x.fillRect(t * k, 0, 2, H); }
}

// ------------------------------------------------------------------ psalmody
const snapLen = b => [.25, .5, 1, 2].reduce((a, c) => (Math.abs(c - b) < Math.abs(a - b) ? c : a));
const fromCode = s => parse(s).slice(0, MAX_SONG).map(n => ({ ona: n.ona ? clamp(n.ona, 39, 101) : 0, beats: snapLen(n.beats) }));
function psalmody(ctx, root, arg) {
  let notes = arg ? fromCode(arg) : unpackSong(ctx.save.song), len = 1, tempo = 2.5, tr = null, inst = 'harp';
  const m = h('div', { class: 'goal' }), roll = h('canvas', { class: 'roll', width: 720, height: 200 }), code = h('code', { class: 'notes', id: 'ps-code' });
  const seqOf = () => sequence([[encode(notes)]], tempo), need = ctx.quick ? 2 : G.psalmody.goal, played = () => notes.filter(q => q.ona).length;
  let ready = false;
  const upd = () => {
    if (ready) soon();
    const n = played(), done = ctx.sealed('psalmody'); setText(m, done ? `✓ Sealed · ${n} notes` : `${Math.min(n, need)} / ${need} notes, then press Play`); m.classList.toggle('done', done);
    code.textContent = notes.length ? `Play("${encode(notes)}");` : 'Play some notes to begin.'; drawRoll(roll, notes.length ? seqOf() : null, 0);
  };
  const keep = () => ctx.setSong(packSong(notes));
  let keepT = 0; const soon = () => { clearTimeout(keepT); keepT = setTimeout(keep, 800); };
  const add = ona => { if (ona) ctx.sound.note(ona, len / tempo, inst); if (notes.length >= MAX_SONG) return ctx.toast('That is as long as a hymn can be here.'); notes.push({ ona, beats: len }); upd(); };
  const playB = btn('▶ Play', () => {
    if (tr && !tr.done) { ctx.sound.stop(); tr = null; setText(playB, '▶ Play'); upd(); return; }
    if (!notes.length) { ctx.sound.sfx('no'); return; }
    ctx.voice?.stop(); keep(); const n = played();
    if (n >= need) ctx.seal('psalmody', n >= 32 ? 3 : n >= 16 ? 2 : 1, n * 20);
    tr = ctx.sound.play(seqOf(), { inst, onend: () => { tr = null; setText(playB, '▶ Play'); upd(); } }); setText(playB, '■ Stop'); upd();
  }, { id: 'ps-play', class: 'main' });
  const group = (items, get, set) => { const sync = () => { for (const b of g.children) b.classList.toggle('on', b.dataset.v === String(get())); }; const g = h('div', { class: 'row chips' }, items.map(([v, l]) => btn(l, () => { set(v); sync(); }, { 'data-v': v }))); sync(); return g; };
  const keys = h('div', { class: 'keys', 'data-game-controls': '' }), KEYS = 'awsedftgyhujkolp;', map = {}; let wi = 0;
  for (let o = 51; o <= 75; o++) {
    const nm = onaName(o), black = nm.length > 1, k = h('button', { type: 'button', class: black ? 'bk' : 'wk', 'aria-label': nm, 'data-ona': o, style: black ? `left:calc(${wi} * 100% / 15)` : '' }, black ? '' : nm);
    if (!black) wi++; if (KEYS[o - 51]) map[KEYS[o - 51]] = o;
    k.addEventListener('pointerdown', e => { e.preventDefault(); add(o); k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), 150); });
    k.addEventListener('click', e => { if (e.detail === 0) add(o); }); keys.append(k);
  }
  root.append(main(m, roll, h('div', { class: 'row' }, playB, btn('Rest', () => add(0)), btn('⌫ Undo', () => { notes.pop(); upd(); }), btn('Clear', () => { notes = []; upd(); }),
    btn('Inspire me', () => { ctx.oracle.press(now()); notes = fromCode(ctx.oracle.songStr() + ctx.oracle.songStr()); ctx.sound.sfx('holy', .5); upd(); }, { id: 'ps-inspire' })),
  keys,
  group([[.25, 'Sixteenth'], [.5, 'Eighth'], [1, 'Quarter'], [2, 'Half']], () => len, v => len = v),
  group([['harp', 'Harp'], ['flute', 'Flute'], ['bell', 'Bells'], ['reed', 'Reed'], ['brass', 'Brass']], () => inst, v => inst = v),
  h('label', { class: 'row' }, 'Tempo', h('input', { type: 'range', min: 1, max: 6, step: .25, value: tempo, oninput: e => { tempo = +e.target.value; } })),
  matchMedia('(pointer: coarse)').matches ? null : h('p', { class: 'dim' }, 'Keys A W S E D F T G Y H U J K play. Space rests, Backspace deletes, Enter plays.'), code));
  upd(); ready = true;
  return {
    flush: keep,
    frame() { if (tr && !tr.done) drawRoll(roll, tr.seq, tr.time()); },
    key(e) { if (e.ctrlKey || e.metaKey || e.altKey) return false; const o = map[e.key.toLowerCase()]; if (o) { if (!e.repeat) add(o); } else if (e.key === 'Backspace') { notes.pop(); upd(); } else if (e.key === ' ') add(0); else if (e.key === 'Enter') playB.click(); else return false; return true; },
    close() { clearTimeout(keepT); ctx.sound.stop(); if (notes.length) keep(); },
  };
}

// ------------------------------------------------------------------ files
function files(ctx, root, arg) {
  let dir = '', sel = null; const tree = h('div'), info = h('div', { class: 'finfo', id: 'finfo' }), m = meter(ctx, 'files', 'files', 'folders'), path = h('div', { class: 'path' });
  const find = h('input', { type: 'search', placeholder: 'Find a file or function', 'aria-label': 'Find a file', oninput: () => draw() });
  const total = DIRS.reduce((a, d) => a + filesIn(d).length, 0);
  const row = (p, f) => { const t = target(p); return btn([h('span', null, (t && !t.about ? (t.id === 'library' ? '¶ ' : '▶ ') : '· ') + (find.value ? p : f[0])), h('small', null, f[1] > 9999 ? (f[1] / 1024 | 0) + 'K' : f[1])], () => pick(p), { class: 'item' + (p === sel ? ' on' : ''), 'data-file': p }); };
  function draw() {
    const q = find.value.trim().toLowerCase(); path.textContent = '::/' + dir;
    if (q) { const hits = []; for (const d of DIRS) for (const f of filesIn(d)) if (hits.length < 80 && (join(d, f[0]) + ' ' + (f[4] || '')).toLowerCase().includes(q)) hits.push(row(join(d, f[0]), f)); tree.replaceChildren(...(hits.length ? hits : [h('p', { class: 'dim' }, 'No files match.')])); return; }
    tree.replaceChildren(...(dir ? [btn('↰ ..', () => cd(dir.split('/').slice(0, -1).join('/')), { class: 'item dir' })] : []), ...subdirs(dir).filter(d => d !== 'Home').map(d => btn('▸ ' + d.split('/').pop() + '/', () => cd(d), { class: 'item dir', 'data-dir': d })), ...filesIn(dir).map(f => row(join(dir, f[0]), f)));
  }
  function cd(d) { dir = d; find.value = ''; ctx.sound.sfx('click'); const i = DIRS.indexOf(d); if (d && i >= 0) ctx.mark('files', i, goal(ctx, 'files'), 20); m.upd(); draw(); }
  function pick(p) {
    const F = findFile(p); if (!F) return; sel = p; const [n, size, lines, topic, syms] = F.e, t = target(p), note = noteFor(p); ctx.sound.sfx('page');
    for (const b of tree.children) b.classList.toggle('on', b.dataset.file === p);
    info.replaceChildren(...[h('h2', null, n), h('p', { class: 'src' }, `::/${p} · ${size.toLocaleString('en')} bytes · ${lines.toLocaleString('en')} lines`), topic ? h('p', null, topic) : null, note ? h('p', null, note) : null,
      t ? btn(t.label, () => ctx.open(t.id, t.arg), { class: 'main', id: 'fopen' }) : h('p', { class: 'dim' }, 'Part of the system start-up and home configuration.'),
      syms ? h('h3', null, 'Functions inside') : null, syms ? h('p', { class: 'syms' }, syms.split(' ').map(s => h('code', null, s))) : null].filter(Boolean));
    root.classList.remove('list');
  }
  info.append(h('h2', null, 'The source tree'), h('p', null, `${total} source files from TempleOS 5.03. ▶ marks a file you can run and ¶ one you can read.`), h('p', { class: 'dim' }, 'Kernel holds the core, Compiler the HolyC compiler, Adam the rest of the system, Apps the applications, Demo the examples and games, Doc the documentation.'));
  split(root, side(m, find, path, tree), main(h('div', { class: 'row bar' }, btn('☰ Files', () => root.classList.toggle('list'), { class: 'only-narrow' })), info));
  root.classList.add('list', 'files'); const was = ctx.place?.apps.files; if (!arg && was && isDir(was)) dir = was; draw(); if (arg) cd(arg);
  return { where: () => dir, close() {} };
}

export const APPS = { shell, oracle, library, demos, jukebox, psalmody, files };
export const newOracle = () => new Oracle(Date.now() & 0x7fffffff);
