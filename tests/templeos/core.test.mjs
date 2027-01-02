import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { HolyC, HCError } from '../../games/templeos/core/holyc.js';
import { tokens, layout, plain, esc } from '../../games/templeos/core/doldoc.js';
import { Oracle, VOCAB, PASSAGES, wordAt } from '../../games/templeos/core/oracle.js';
import { DC, doodle, font, CGA } from '../../games/templeos/core/dc.js';
import { parse, sequence, encode, harmony, ona2freq, freq2ona } from '../../games/templeos/core/music.js';
import { Shell, LESSONS, DIRS, filesIn, join, target, noteFor, findFile, resolve, isDir, subdirs } from '../../games/templeos/core/shell.js';
import { DOCS, SHELVES, docById } from '../../games/templeos/core/docs.js';
import { DEMOS, INDEX, startDemo } from '../../games/templeos/core/demos.js';
import { HYMNS, SONGS } from '../../games/templeos/core/data/hymns.js';
import { VERSES, COMICS, QUIZ } from '../../games/templeos/core/data/words.js';
import { PROGRAMS, byId } from '../../games/templeos/core/catalog.js';
import * as S from '../../games/templeos/core/save.js';
import { arrange } from '../../games/templeos/js/synth.js';

const hc = () => new HolyC({ virtual: true });
const val = s => { const v = hc().exec(s).val; return v.i ?? v.f ?? v.s; };
const out = (s, i) => hc().exec(s, i).out;
const flat = k => k.flatMap(r => (r.kids ? [r, ...flat(r.kids)] : [r]));

// ---------------------------------------------------------------- HolyC
test('HolyC arithmetic follows its own precedence', () => {
  assert.equal(val('2+3*4;'), 14);
  assert.equal(val('2`10;'), 1024);
  assert.equal(val('1<<2+1;'), 5); // shifts bind tightest
  assert.equal(val('1+2|4;'), 7); // bitwise above addition
  assert.equal(val('7/2;'), 3); assert.equal(val('7/2.0;'), 3.5);
  assert.equal(val('1<5<10;'), 1); assert.equal(val('1<50<10;'), 0);
  assert.equal(val('1^^0;'), 1);
  assert.equal(val("'AB'+0;"), 0x4241);
  assert.equal(val('U8 c=300; c;'), 44);
  assert.equal(val('300(U8);'), 44);
});
test('HolyC state persists between lines', () => {
  const h = hc(); h.exec('I64 n=6;'); h.exec('n*7;'); assert.equal(h.exec('ans+1;').val.i, 43);
});
test('HolyC prints bare strings and characters', () => {
  assert.equal(out('"Hello World\\n";'), 'Hello World\n');
  assert.equal(out('"%d|%5.2f|%s|%c|%X|%,d|%3hc",42,3.14159,"hi",\'A\',255,1234567,\'=\';'), '42| 3.14|hi|A|FF|1,234,567|===');
  assert.equal(out("'Hi';"), 'Hi');
});
test('HolyC functions, defaults, varargs and recursion', () => {
  assert.equal(val('I64 F(I64 n){if(n<2)return n;return F(n-1)+F(n-2);} F(15);'), 610);
  assert.equal(val('I64 T(I64 a=1,I64 b=2){return a*10+b;} T(,3);'), 13);
  assert.equal(val('I64 T(){return 9;} T;'), 9);
  assert.equal(val('I64 V(...){I64 i,s=0;for(i=0;i<argc;i++)s+=argv[i];return s;} V(1,2,3);'), 6);
  assert.equal(val('U0 Inc(I64 *p){*p+=1;} I64 x=1; Inc(&x); x;'), 2);
});
test('HolyC control flow, switches and exceptions', () => {
  assert.equal(val('I64 i=0; do i++; while(i<3); while(i<5)i++; i;'), 5);
  assert.equal(out('U0 S(I64 i=2){switch(i){case: "a";case: "b";case 2...4:"c";break;default:"d";}} S;S(0);S(9);'), 'cabcd');
  assert.equal(out('U0 S(I64 i){switch(i){case 0:"a";break;start:"[";case 1:"b";break;case 2:"c";break;end:"]";}} S(0);S(2);'), 'a[c]');
  assert.match(out("try throw('Oops'); catch PutExcept;"), /Except:Oops/);
  assert.equal(hc().exec('GetI64("n? ")*2;', ['21']).val.i, 42);
});
test('HolyC classes, arrays and macros', () => {
  assert.equal(val('class P{I64 x;F64 y;}; class Q:P{I64 z;}; Q q; q.x=2;q.z=3;q.x+q.z;'), 5);
  assert.equal(val('#define N 5\nI64 a[N]={1,2,3};a[2]+N;'), 8);
  assert.equal(val('I64 a[2][3]; a[1][2]=5; a[1][2];'), 5);
  assert.equal(val('U8 *s="abc";StrLen(s);'), 3);
  assert.equal(val('/* a /* nested */ b */ 5;'), 5);
});
test('HolyC suspends for sleep, music and input', () => {
  const it = hc().run('Sleep(500); Play("CDE"); GetStr;');
  assert.equal(it.next().value.sleep, .5); assert.equal(it.next().value.play, 'CDE'); assert.equal(it.next().value.input, 'str'); assert.ok(it.next('x').done);
});
test('HolyC errors are reported and runaway code is stopped', () => {
  for (const s of ['1?2:3;', "throw('Bad');", 'U0 R(){R;} R;', '1/0;', '"abc', 'I64 a[100000][100000];', 'nope;', 'constructor;', 'toString(1);', 'Fs->__proto__=1;', 'while(1)continue;', '{'])
    assert.throws(() => hc().exec(s), HCError, s);
  assert.throws(() => new HolyC({ limit: 1000 }).exec('while(1);'), /too long/);
  assert.equal(out('"%99999999d",1;').length, 1000);
  assert.ok(out('PutChars(1e300);').length <= 8);
  const dc = new DC(64, 48); new HolyC({ dc: () => dc }).exec('CDC *dc=DCAlias; dc->color=RED; GrLine(dc,0,0,60,0);'); assert.equal(dc.peek(10, 0), 4);
});

// ---------------------------------------------------------------- DolDoc
test('DolDoc parses styles, links, macros and trees', () => {
  assert.equal(plain('cost $$5 $RED$now$FG$'), 'cost $5 now');
  assert.equal(plain(esc('$RED$')), '$RED$');
  const r = layout('$RED$hot$FG$ $LK,"Go",A="D:x"$ $MA,"Run",LM="Dir;"$ $TR,"Tree"$\n$ID,2$inside$ID,-2$\nafter');
  assert.equal(r[0].fg, 4); assert.equal(r[1].fg, 1);
  assert.equal(r.find(q => q.k === 'link').href, 'D:x'); assert.equal(r.find(q => q.k === 'macro').run, 'Dir;');
  const t = r.find(q => q.k === 'tree'); assert.match(t.kids[0].s, /inside/); assert.match(r.at(-1).s, /after/);
  assert.equal(tokens('$NOPE$ $open').map(t => t.s).join(''), '$NOPE$ $open');
});

// ---------------------------------------------------------------- oracle
test('the oracle turns key timing into words, passages and songs', () => {
  const a = new Oracle(1), b = new Oracle(2); a.press(123456); b.press(123456);
  assert.equal(a.word(), b.word(), 'the same instant gives the same word');
  const o = new Oracle(3); o.hex('F0'); assert.equal(o.bits(8), 0xf0);
  assert.ok(VOCAB.length > 1000 && VOCAB.every(w => /^[a-z]+$/.test(w)));
  assert.equal(wordAt(VOCAB.length), VOCAB[0]);
  for (const [ref, text] of PASSAGES) assert.ok(/\d+:\d+$/.test(ref) && text.length > 20);
  for (const complexity of [0, 1, 2]) { const n = parse(o.song({ complexity })); assert.ok(n.length >= 32); assert.ok(Math.abs(n.reduce((s, q) => s + q.beats, 0) - 32) < 1e-6); }
});
test('the 16-colour canvas and the doodle', () => {
  assert.equal(font.length, 2048); assert.equal(CGA.length, 16);
  const dc = new DC(80, 60); dc.color = 1; dc.border(10, 10, 30, 30); dc.color = 2; assert.equal(dc.flood(20, 20), 19 * 19); assert.equal(dc.peek(5, 5), 15);
  dc.line(0, 0, 1e12, 5); dc.circle(NaN, 1, 5); dc.print(0, 0, 'Hi');
  const d = new DC(160, 120); let n = 0; for (const _ of doodle(new Oracle(4), d)) n++;
  assert.ok(n > 80 && new Set(d.px).size > 1 && d.px.every(v => v < 16));
});

// ---------------------------------------------------------------- music
test('Play() notation', () => {
  assert.equal(ona2freq(60), 440); assert.equal(freq2ona(440), 60);
  assert.deepEqual(parse('4qA5Ce.DsR').map(n => [n.ona, n.beats]), [[60, 1], [63, 1], [65, .75], [0, .25]]);
  const notes = [{ ona: 51, beats: 1 }, { ona: 60, beats: .5 }, { ona: 0, beats: .25 }, { ona: 70, beats: 2 }, { ona: 62, beats: 1 }];
  assert.deepEqual(parse(encode(notes)).map(n => ({ ona: n.ona, beats: n.beats })), notes);
  assert.deepEqual(S.unpackSong(S.packSong(notes)), notes);
});
test('every hymn and game tune parses and arranges', () => {
  assert.ok(HYMNS.length > 80 && HYMNS.length <= S.TRACKS.jukebox);
  assert.equal(new Set(HYMNS.map(h => h[0])).size, HYMNS.length);
  for (const [name, rating, cat, tempo, parts] of HYMNS) {
    assert.ok(rating >= 0 && rating <= 10 && ['has words', 'has graphics', 'no nothing', 'special'].includes(cat), `${name} ${cat}`);
    const q = sequence(parts, tempo); assert.ok(q.len > 1 && q.notes.some(n => n.ona), name);
    for (const n of q.notes) { assert.ok(n.ona === 0 || (n.ona > 20 && n.ona < 110), name); assert.ok(!/\$[A-Z]/.test(n.word), name); }
    assert.ok(harmony(q).length > 0);
  }
  for (const [k, [t, s]] of Object.entries(SONGS)) assert.ok(arrange(sequence([[s]], t), { drums: 1 }).length > 4, k);
});

// ---------------------------------------------------------------- shell and files
test('every shell lesson passes and every command works', () => {
  const opened = []; const s = new Shell({ virtual: true, open: (i, a) => opened.push([i, a]) });
  LESSONS.forEach((l, i) => { const r = s.exec(l[1]); assert.equal(r.err, null, l[1]); assert.ok(r.lessons.includes(i), l[0]); });
  assert.ok(!s.exec('1+1;').lessons.includes(3), 'an old function does not count again');
  for (const c of ['Help;', 'Lessons;', 'Who;', 'TaskRep;', 'MemRep;', 'GodSong;', 'GodBiblePassage;', 'GodDoodle;', 'Beep;', 'Cls;', 'help', 'ls', 'cd /Doc', 'Type("Charter");', '#include "Charter"', 'Man("redsea");', 'Run("varoom");', 'Talons;', 'Ed;', 'Reboot;']) assert.equal(s.exec(c).err, null, c);
  assert.deepEqual(opened.map(o => o[0]), ['library', 'library', 'varoom', 'talons', 'editor']);
  assert.equal(s.cwd, 'Home'); assert.ok(s.exec('foo;').err); assert.equal(s.exec('ToI64(1e999);').err, null);
  assert.ok(s.complete('God').includes('GodWord'));
  assert.equal(resolve('Demo/Games', '../Snd'), 'Demo/Snd'); assert.equal(resolve('Demo', '~/x'), 'Home/x');
});
test('links and macros in the shell and the library lead somewhere', () => {
  let o = ''; const s = new Shell({ virtual: true, print: t => o += t }); s.boot(); s.exec('Lessons;'); s.exec('Dir("::/");'); s.exec('Type("::/Demo/Games/Talons");');
  const all = [...flat(layout(o)), ...DOCS.flatMap(d => flat(layout(d.body)))];
  for (const r of all) {
    if (r.run) assert.equal(new Shell({ virtual: true }).exec(r.run).err, null, r.run);
    if (r.href) { const [k, v] = [r.href[0], r.href.slice(2)]; assert.ok(k === 'D' ? docById(v) : k === 'G' ? byId[v] : k === 'R', r.href); }
    if (r.notes) assert.ok(parse(r.notes).length);
  }
});
test('the whole source tree is indexed and mapped', () => {
  let n = 0;
  for (const d of DIRS) {
    assert.ok(isDir(d)); if (d) assert.ok(subdirs(d.split('/').slice(0, -1).join('/')).includes(d));
    for (const f of filesIn(d)) {
      const p = join(d, f[0]), t = target(p); n++;
      assert.ok(t, p); assert.ok(t.id === 'menu' || byId[t.id], p);
      if (t.id === 'library') assert.ok(docById(t.arg), p);
      if (d === 'Doc') assert.ok(!t.about, `${p} has its own page`);
      if (d.startsWith('Demo')) assert.ok(noteFor(p), `${p} is described`);
    }
  }
  assert.ok(n > 600 && DIRS.length <= S.TRACKS.files);
  for (const p of PROGRAMS) if (p.id !== 'egypt') assert.ok(isDir(p.src) || findFile(p.src), p.src);
});

// ---------------------------------------------------------------- library and demos
test('library pages are well formed', () => {
  assert.ok(DOCS.length <= S.TRACKS.library && new Set(DOCS.map(d => d.id)).size === DOCS.length);
  for (const d of DOCS) {
    assert.ok(SHELVES[d.shelf] && d.body.length > 100);
    for (const f of d.src) assert.ok(findFile(`Doc/${f}`), f);
    for (const t of tokens(d.body)) if (t.t === 'text') assert.ok(!/\$[A-Z]{2}/.test(t.s), `${d.id}: broken markup`);
  }
});
test('every demo runs', () => {
  assert.ok(DEMOS.length <= S.TRACKS.demos && new Set(DEMOS.map(d => d.id)).size === DEMOS.length);
  for (const k of [...DEMOS.flatMap(d => d.src), ...INDEX.flatMap(i => i[0].split(' '))].filter(Boolean)) assert.ok(findFile('Demo/' + k) || isDir('Demo/' + k), k);
  for (const d of DEMOS) {
    if (d.kind === 'live') {
      const s = startDemo(d, 1);
      for (let i = 0; i < 90; i++) { if (i === 30) Object.assign(s.ptr, { x: 120, y: 100, down: true, click: true, on: true }); s.t += 1 / 30; s.ptr.x += 1; s.step(s.t, 1 / 30, s.ptr); s.ptr.click = false; }
      s.step.input?.('x*x/4'); s.step.input?.(')('); s.step(s.t, 1 / 30, s.ptr);
      assert.ok(new Set(s.dc.px).size > 1, `${d.id} draws something`);
    } else { const r = new Shell({ virtual: true }).exec(d.prog, ['Ann', '15', 'y']); assert.equal(r.err, null, d.id); }
  }
});

// ---------------------------------------------------------------- saves
test('progress is recorded compactly and only grows', () => {
  const d = S.blank(); assert.ok(S.validSave(d)); assert.equal(S.nextTour(d)[0], 'shell');
  assert.ok(S.visit(d, 'shell')); assert.ok(!S.visit(d, 'shell')); assert.equal(S.points(d), 10);
  assert.ok(S.award(d, 'shell', 2, 500).first); assert.equal(S.points(d), 160);
  assert.deepEqual(S.award(d, 'shell', 1, 100), { first: false, better: false, best: false }); assert.equal(S.stars(d, 'shell'), 2); assert.equal(d.b[0], 500);
  assert.ok(S.award(d, 'shell', 3, 900).better);
  assert.ok(S.mark(d, 'jukebox', 90)); assert.ok(!S.mark(d, 'jukebox', 90)); assert.ok(!S.mark(d, 'jukebox', 96)); assert.equal(S.count(d, 'jukebox'), 1);
  assert.equal(S.nextTour(d)[0], 'oracle');
  for (const p of PROGRAMS) S.award(d, p.id, 3, 1e12);
  for (const k in S.TRACKS) for (let i = 0; i < S.TRACKS[k]; i++) S.mark(d, k, i);
  d.song = S.packSong(Array(100).fill({ ona: 60, beats: 1 })); d.runs = d.gifts = 1e7;
  assert.equal(S.points(d), S.MAX_POINTS); assert.equal(S.nextTour(d), null); assert.ok(S.validSave(d));
  assert.ok(JSON.stringify(d).length < 1500);
  for (const bad of [null, {}, { ...d, x: 1 }, { ...d, s: '9'.repeat(50) }, { ...d, b: [1] }, { ...d, song: 'z' }, { ...d, k: { ...d.k, egypt: 'fff' } }]) assert.ok(!S.validSave(bad));
});

// ---------------------------------------------------------------- content
test('scripture, comics and quiz entries are complete', () => {
  for (const [ref, text] of Object.values(VERSES)) assert.ok(ref && text.length > 20);
  for (const [, lines] of COMICS) assert.ok(lines.length && lines.every(([w, t]) => (w === '|' ? !t : (w === 'm' || w === 'g') && t && !t.includes('$'))));
  assert.ok(QUIZ.length > 100 && QUIZ.every(q => q[0] && q[2].length > 15));
});
test('abusive language from the sources stays out', () => {
  // spelled in pieces so the list itself reads less bluntly
  const banned = new RegExp('\\b(' + ['nig+[ae]r', 'n[e]gro', 'f[a]gg?ot', 'k[i]ke', 'ret[a]rd(ed|s)?', 'sch[i]zo\\w*', 'f[u]ck\\w*', 'sh[i]t', 'b[i]tch', 'c[u]nt', 'wh[o]re', 'n[a]zi', 'h[i]tler', 'su[i]cide'].join('|') + ')\\b', 'i');
  const root = new URL('../../games/templeos/', import.meta.url);
  const walk = d => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(d + e.name + '/') : [d + e.name]));
  for (const f of ['index.html', ...walk('core/'), ...walk('js/')]) { const m = banned.exec(readFileSync(new URL(f, root), 'utf8')); assert.ok(!m, `${f}: ${m?.[0]}`); }
});
