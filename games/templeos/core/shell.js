// The command line: HolyC plus the system calls that reach the rest of the temple.
import { HolyC, js, num, HCError } from './holyc.js';
import { DC } from './dc.js';
import { FILES } from './data/files.js';
import { PROGRAMS, byId, bySource } from './catalog.js';
import { docForFile, docById, DOCS } from './docs.js';
import { DEMOS, INDEX } from './demos.js';
import { HYMNS } from './data/hymns.js';
import { Oracle, VOCAB } from './oracle.js';
import { esc } from './doldoc.js';

// ---------------------------------------------------------------- the file tree
export const DIRS = Object.keys(FILES).sort();
const ALL = new Set(['', 'Home']); for (const d of DIRS) { const p = d.split('/'); for (let i = 1; i <= p.length; i++) if (d) ALL.add(p.slice(0, i).join('/')); }
export const isDir = d => ALL.has(d);
export const subdirs = d => [...ALL].filter(x => x && x !== d && (d ? x.startsWith(d + '/') && !x.slice(d.length + 1).includes('/') : !x.includes('/'))).sort();
export const filesIn = d => FILES[d] || [];
export const join = (d, f) => (d ? d + '/' + f : f);
export function resolve(cwd, p) {
  p = String(p).trim(); let parts = cwd ? cwd.split('/') : [];
  if (/^(::|[A-Z]:)?\//.test(p) || p === '::') { parts = []; p = p.replace(/^(::|[A-Z]:)?\/?/, ''); } else if (p[0] === '~') { parts = ['Home']; p = p.slice(1); }
  for (const s of p.split('/')) { if (!s || s === '.') continue; if (s === '..') parts.pop(); else parts.push(s); }
  return parts.join('/');
}
export function findFile(path) {
  const i = path.lastIndexOf('/'), d = i < 0 ? '' : path.slice(0, i), f = path.slice(i + 1).replace(/\.Z$/, '');
  const e = filesIn(d).find(e => e[0] === f || e[0].replace(/\.\w+$/, '') === f); return e ? { path: join(d, e[0]), dir: d, e } : null;
}
const ABOUT = { Kernel: 'tasks', Compiler: 'compiler', 'Kernel/Mem': 'memory', 'Kernel/BlkDev': 'redsea', 'Adam/DolDoc': 'doldoc', 'Adam/Gr': 'graphics', 'Adam/God': 'charter', 'Adam/Snd': 'sound', 'Adam/AutoComplete': 'editor', 'Adam/Ctrls': 'graphics', 'Adam/ABlkDev': 'redsea', 'Adam/Opt/Boot': 'boot', '0000Boot': 'boot', 'Kernel/SerialDev': 'input', 'Demo/Asm': 'asm', 'Demo/Dsk': 'files', 'Demo/DolDoc': 'doldoc', 'Demo/MultiCore': 'multicore', 'Demo/Snd': 'sound', 'Demo/InFile': 'input', 'Demo/Graphics': 'graphics', Downloads: 'files', Linux: 'files', Adam: 'tasks', Demo: 'glossary', 'Demo/Lectures': 'compiler', Misc: 'features', 'Apps': 'boot' };
const ROOT = { HomeKeyPlugIns: 'tips', HomeLocalize: 'cmdline', HomeSys: 'boot', HomeWrappers: 'cmdline', MakeHome: 'boot', Once: 'boot', PersonalNotes: 'editor', ReadMe: 'welcome', StartOS: 'boot' };
const TOPIC = [[/^(Kernel|Adam)\/(KMath|AMath$|StrA|StrB|StrPrint|StrScan|KDefine|ADefine|FunSeg)/, 'print'], [/^(Kernel|Adam)\/(KDbg|ADbg|EdLite)/, 'debug'], [/^(Kernel|Adam)\/(KHash|AHash|MultiProc|CPURep)/, 'multicore'],
  [/^Kernel\/(KDate)/, 'time'], [/^Kernel\/(KeyDev)/, 'input'], [/^Kernel\/(KStart|KLoad|KCfg)/, 'boot'], [/^Kernel\/(Compress|BlkDev\/Dsk(Str|Find|Copy|Dir))/, 'files'], [/^Kernel\/(Display|FontStd)/, 'graphics'], [/^Kernel\/(KExcept|KDataTypes)/, 'holyc'],
  [/^Adam\/(ASnd)/, 'sound'], [/^Adam\/(AMathODE)/, 'ode'], [/^Adam\/(AMem)/, 'memory'], [/^Adam\/(AMouse|InFile|Menu)/, 'input'], [/^Compiler\/(Asm|UAsm|OpCodes)/, 'asm'], [/^Adam\/Opt\/Utils\/(Profiler|HeapLog)/, 'debug'], [/^Adam\/Opt\/Utils\/(MemRep)/, 'memory'], [/^Adam\/Opt\/Utils/, 'files'], [/^Misc\/(OSInstall|DoDistro)/, 'features']];
const demoFor = rel => DEMOS.find(d => d.src.includes(rel));
/** What a file in the tree opens. */
export function target(path) {
  const dir = path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '', name = path.slice(path.lastIndexOf('/') + 1).replace(/\.\w+$/, '');
  const g = bySource(path); if (g) return { id: g.id, label: `Run ${g.title}` };
  if (dir === 'Doc') { const d = docForFile(name); if (d) return { id: 'library', arg: d.id, label: `Read "${d.title}"` }; }
  if (path.startsWith('Demo/')) { const d = demoFor(path.slice(5).replace(/\.\w+$/, '')); if (d) return { id: 'demos', arg: d.id, label: `Open demo "${d.title}"` }; }
  if (dir === 'Apps/Psalmody/Examples') return { id: 'jukebox', arg: name, label: HYMNS.some(h => h[0] === name) ? `Play "${name}"` : 'Open the JukeBox' };
  if (dir === 'Apps/Psalmody' && name.startsWith('Juke')) return { id: 'jukebox', label: 'Open the JukeBox' };
  if (dir.startsWith('Apps/Psalmody')) return { id: 'psalmody', label: 'Open Psalmody' };
  if (dir === 'Adam/God') return { id: 'oracle', label: 'Consult the oracle' };
  if (path === 'Linux/GodPassage') return { id: 'oracle', arg: 'passage', label: 'Draw a passage' };
  if (/^Linux\/(GodWords|gw)/.test(path)) return { id: 'oracle', arg: 'words', label: 'Draw words' };
  if (/TOSTheme/.test(path)) return { id: 'jukebox', arg: 'theme', label: 'Play "TOSTheme"' };
  if (path === 'Demo/Snd/WaterFowl.HC') return { id: 'jukebox', arg: 'waterfowl', label: 'Play "To a Waterfowl"' };
  if (path === 'Demo/Graphics/Elephant.HC') return { id: 'jukebox', arg: 'elephant', label: 'Play "Elephant"' };
  if (path === 'Misc/Bible.TXT') return { id: 'oracle', arg: 'passage', label: 'Draw a passage' };
  if (path === 'PersonalMenu.DD') return { id: 'menu', label: 'Open the personal menu' };
  if (dir === 'Misc/Tour') return { id: 'library', arg: 'welcome', label: 'Read "Welcome"' };
  if (name === 'HelloWorld' || name === 'Training') return { id: 'library', arg: 'holyc', label: 'Read "HolyC"' };
  const a = (!dir && ROOT[name]) || TOPIC.find(t => t[0].test(path))?.[1] || ABOUT[dir] || ABOUT[dir.split('/')[0]]; return a ? { id: 'library', arg: a, label: `Read "${docById(a).title}"`, about: true } : null;
}
export function noteFor(path) {
  if (path.startsWith('Demo/')) { const rel = path.slice(5).replace(/\.\w+$/, ''); const d = demoFor(rel); if (d) return d.about; const i = INDEX.find(([s]) => s.split(' ').some(k => rel === k || rel.startsWith(k + '/'))); if (i) return i[1]; }
  const g = bySource(path); if (g) return g.blurb; return '';
}

// ---------------------------------------------------------------- lessons
export const LESSONS = [
  ['Print a greeting', '"Hello World\\n";', r => /hello|welcome|hi\b/i.test(r.out)],
  ['Work out 2 to the 16th power', '2`16;', r => r.val?.f === 65536 || r.val?.i === 65536 || /65536|65,536/.test(r.out)],
  ['List a directory', 'Dir;', r => r.used.has('Dir')],
  ['Define and call a function', 'I64 Sq(I64 n){return n*n;} Sq(12);', r => r.fns > 0 && /\w+\s*\([^)]*\)\s*\{/.test(r.src)],
  ['Loop over a chained comparison', 'for(I64 i=0;i<20;i+=5) if(5<=i<15) "%d ",i;', r => /\b(for|while)\b/.test(r.src) && r.out.length > 0],
  ['Ask the oracle for a word', 'GodWord;', r => r.used.has('GodWord')],
  ['Play a tune', 'Play("5eCDEFGAB");', r => r.used.has('Play')],
  ['Draw on the screen', 'CDC *dc=DCAlias; dc->color=RED; for(I64 i=0;i<480;i+=20) GrLine(dc,i,0,0,480-i);', r => r.used.has('draw')],
  ['Catch an exception', "try throw('Oops'); catch PutExcept;", r => /Except:/.test(r.out)],
  ['Change directory', 'Cd("::/Demo/Games");', r => r.used.has('Cd')],
];

const quote = s => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
const macro = (run, label = run) => `$MA,"${quote(label)}",LM="${quote(run)}"$`;

const HELP = `$PURPLE$Commands$FG$  (no arguments, no parentheses)
Dir;  Cd("::/Demo");  Type("file");  #include "Games/Talons"
GodWord;  GodBiblePassage;  GodSong;  GodDoodle;
Play("5qCDE");  Beep;  Snd(60);  Man("HolyC");
Ed;  FileMgr;  JukeBox;  Psalmody;  AfterEgypt;  Menu;
Who;  TaskRep;  MemRep;  WallPaper;  Reboot;  DocClear;
Lessons;  Run("talons");  Cls;
Graphics: CDC *dc=DCAlias; dc->color=RED; GrLine(dc,0,0,640,480);
<F7> word  <SHIFT-F7> passage  <F6> song  <SHIFT-F6> doodle
<F1> help  <CTRL-m> menu  <CTRL-ALT-c> or <ESC> break
`;

export class Shell {
  /** io: {print(doldoc), clear(), open(id,arg), draw(dc), snd(ona), doodle(), word(indices)} */
  constructor(io = {}, seed = 1) {
    const self0 = this; this.host = io; io = this.io = new Proxy({}, { get: (_, k) => self0.host[k] }); this.cwd = 'Home'; this.oracle = new Oracle(seed); this.used = new Set(); this.dc = null; this.user = Object.create(null); this.hist = [];
    const P = s => this.out(s), U = (name, f) => (...a) => { this.used.add(name); return f(...a); };
    const open = (id, arg) => U(id, () => { io.open?.(id, arg); });
    const lib = {
      Help: () => P(HELP), Dir: U('Dir', m => this.dir(m ? js(m) : '')), Cd: U('Cd', p => this.cd(p ? js(p) : '~')),
      Type: f => this.type(js(f)), Ed: f => (f && findFile(resolve(this.cwd, js(f))) ? this.type(js(f)) : io.open?.('editor')), Plain: f => this.type(js(f)),
      FileMgr: open('files'), Man: s => this.man(s ? js(s) : ''), DocHelp: open('library', 'welcome'),
      GodWord: U('GodWord', (n = 1) => { const ws = []; for (let i = 0; i < Math.min(50, Math.max(1, num(n))); i++) { const k = num(n) <= 1 && io.voiced ? this.oracle.spokenIndex() : this.oracle.wordIndex(); ws.push(k); } P(`$GREEN$God says... $RED$${ws.map(k => VOCAB[k]).join(' ')}$FG$\n`); io.word?.(ws); }),
      GodBiblePassage: U('GodWord', () => { const [r, t] = this.oracle.passage(); io.passage?.(t); P(`$RED$${r}$FG$\n${esc(t)}\n`); }),
      JukeBox: open('jukebox'), Psalmody: open('psalmody'), AfterEgypt: open('egypt'), Menu: open('menu'), PersonalMenu: open('menu'), Demos: open('demos'),
      GodDoodle: U('GodWord', () => io.doodle?.()),
      Run: s => this.runProg(js(s)), Cls: () => { this.dc = null; io.draw?.(null); io.clear?.(); },
      Who: () => { const f = Object.keys(this.hc.fns); P(`$PURPLE$Symbols$FG$\n${f.join(' ') || '(no functions of your own yet)'}\n${[...this.hc.g.keys()].filter(k => !/^[A-Z_0-9]+$/.test(k)).join(' ')}\n`); },
      TaskRep: () => P('$PURPLE$CPU00$FG$\n  Adam\n    Seth\n    Window Mgr\n    Terminal\n    AutoComplete\n'),
      MemRep: () => P('Code heap  0x0012A400 used\nData heap  0x00F3C000 used\nRAM        512 MB, identity mapped\n'),
      WallPaper: () => P('The wallpaper is drawn by Adam behind every window.\n'),
      Reboot: () => { this.cwd = 'Home'; this.hc = this.make(); this.dc = null; io.draw?.(null); io.clear?.(); this.boot(); },
      Lessons: () => P(LESSONS.map((l, i) => `${i + 1}. ${l[0]}\n   $MA,"${l[1].replace(/\\/g, '\\\\').replace(/"/g, '\\"')}",LM="${l[1].replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"$\n`).join('')),
      Prof: () => P('Profiler started.\n'), ProfRep: () => P(`${this.hc.steps} steps in the last command.\n`),
      DrvRep: () => P("C:/ RedSea\nT:/ ISO9660 (TempleOS)\n"), AutoComplete: () => 0, Date: () => P(new Date().toDateString() + '\n'), Now: () => 0,
    };
    const self = this;
    lib.GodSong = function* () { self.used.add('GodWord'); self.used.add('Play'); const s = self.oracle.song(); self.out(`$GREEN$${s}$FG$\n`); yield { play: s, words: [], tempo: 2.5 }; };
    lib.GodTalk = (n = 20) => lib.GodWord(n);
    for (const p of PROGRAMS) if (p.mod) { const n = p.src.split('/').pop().replace(/\.\w+$/, '').replace(/\W/g, ''); lib[n] ||= open(p.id); }
    this.lib = lib; this.hc = this.make();
  }
  make() {
    const hc = new HolyC({ print: s => this.out(s), snd: o => this.io.snd?.(o), clear: () => this.io.clear?.(), yieldOften: !this.io.virtual, virtual: !!this.io.virtual, limit: 3e6,
      dc: () => { this.used.add('draw'); if (!this.dc) { this.dc = new DC(640, 480, 15); this.dc.width = 640; this.dc.height = 480; } this.io.draw?.(this.dc); return this.dc; },
      include: f => this.include(f), lib: this.lib });
    const play = hc.lib.Play, self = this; hc.lib.Play = function* (...a) { self.used.add('Play'); yield* play(...a); };
    return hc;
  }
  out(s) { this.buf = (this.buf || '') + s; if (this.buf.length > 100000) throw new HCError('Too much output'); this.io.print?.(s); }
  get prompt() { return `T:/${this.cwd}>`; }
  boot() { this.out(`$PURPLE$TempleOS V5.03$FG$  A tribute in the browser\nType $MA,"Help;",LM="Help;"$ or $MA,"Lessons;",LM="Lessons;"$ or try ${macro('"Hello World\\n";')} $MA,"GodWord;",LM="GodWord;"$ $MA,"Dir(\\"::/\\");",LM="Dir(\\"::/\\");"$\n\n`); }
  dir(m) {
    let d = m ? resolve(this.cwd, m) : this.cwd, mask = null;
    if (!isDir(d)) { const i = d.lastIndexOf('/'), pat = d.slice(i + 1); d = i < 0 ? '' : d.slice(0, i); if (!isDir(d)) { this.out('$RED$File not found.$FG$\n'); return 0; } mask = new RegExp('^' + pat.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.') + '$', 'i'); }
    let s = `Directory of T:/${d}\n$MA,"..",LM="Cd(\\"::/${d}/..\\");Dir;"$\n`;
    if (!mask) for (const x of subdirs(d)) s += `$MA,"${x.split('/').pop()}/",LM="Cd(\\"::/${x}\\");Dir;"$\n`;
    const fs = [...filesIn(d), ...Object.keys(this.user).filter(k => k.startsWith(d + '/') && d === 'Home').map(k => [k.slice(5), this.user[k].length])];
    for (const [f, size] of fs) if (!mask || mask.test(f)) s += `${size.toString(16).toUpperCase().padStart(8, '0')} $MA,"${f}",LM="Type(\\"::/${join(d, f)}\\");"$\n`;
    this.out(s); return fs.length;
  }
  cd(p) { const d = resolve(this.cwd, p); if (!isDir(d)) { this.used.delete('Cd'); this.out(`$RED$File not found: ${esc(p)}$FG$\n`); return 0; } this.cwd = d; return 1; }
  type(f) {
    const path = resolve(this.cwd, f); if (this.user[path] !== undefined) return this.out(esc(this.user[path]) + '\n');
    if (isDir(path) && path) return this.dir('::/' + path);
    const F = findFile(path); if (!F) { if (bySource(path)) return this.include(f); return this.out(`$RED$File not found: ${esc(f)}$FG$\n`); }
    const [n, size, lines, topic, syms] = F.e, t = target(F.path), note = noteFor(F.path);
    this.out(`$PURPLE$::/${F.path}$FG$  ${size} bytes, ${lines} lines\n${topic ? esc(topic) + '\n' : ''}${note ? esc(note) + '\n' : ''}${syms ? '$GREEN$' + esc(syms) + '$FG$\n' : ''}${t ? macro(`#include "::/${F.path}"`, t.label) + '\n' : ''}`);
  }
  include(f) {
    const path = resolve(this.cwd, f);
    if (this.user[path] !== undefined) { this.pending = this.user[path]; return; }
    const F = findFile(path), t = F ? target(F.path) : bySource(path) ? { id: bySource(path).id } : /AfterEgypt/i.test(path) ? { id: 'egypt' } : null;
    if (t) { this.out(`Loading ${F ? F.path : path}...\n`); this.io.open?.(t.id, t.arg); } else this.out(`$RED$${F ? 'That file has nothing to run here.' : 'File not found: ' + esc(f)}$FG$\n`);
  }
  man(s) { const k = s.toLowerCase(), d = docById(k) || docForFile(s) || DOCS.find(d => d.title.toLowerCase().includes(k)) || DOCS.find(d => d.body.toLowerCase().includes(k)); if (d) this.io.open?.('library', d.id); else this.out(`No help for ${esc(s)}.\n`); }
  runProg(s) { const k = s.toLowerCase().replace(/\W/g, ''), p = byId[k] || PROGRAMS.find(p => p.title.toLowerCase().replace(/\W/g, '') === k); if (p) this.io.open?.(p.id); else this.out(`Unknown program. Try: ${PROGRAMS.slice(7, 15).map(p => p.id).join(' ')}\n`); }

  /** Run one entry. Yields like HolyC.run and returns a report. */
  *run(src) {
    this.buf = ''; this.used = new Set(); const t0 = Date.now(), c0 = this.hc.clock; let val, err = null;
    if (src.trim() && this.hist[this.hist.length - 1] !== src) { this.hist.push(src); if (this.hist.length > 50) this.hist.shift(); }
    let code = src.trim();
    if (/^(help|\?|ls|dir|cls|clear)$/i.test(code)) code = { help: 'Help;', '?': 'Help;', ls: 'Dir;', dir: 'Dir;', cls: 'Cls;', clear: 'Cls;' }[code.toLowerCase()];
    else if (/^cd\s+\S+$/i.test(code) && !code.includes('(')) code = `Cd("${code.split(/\s+/)[1].replace(/;$/, '')}");`;
    else if (code && !/[;{}]$/.test(code) && !code.startsWith('#') && !code.includes('//')) code += ';';
    try {
      val = yield* this.hc.run(code);
      if (this.pending) { const p = this.pending; this.pending = null; val = yield* this.hc.run(p); }
    } catch (e) { err = e instanceof HCError || e?.message ? e.message + (e.line && code.includes('\n') ? ` (line ${e.line})` : '') : String(e); this.pending = null; }
    const out = this.buf;
    if (err) this.io.print?.(`$RED$ERROR: ${esc(err)}$FG$\n`);
    else {
      const dt = ((Date.now() - t0) / 1000 + this.hc.clock - c0).toFixed(6);
      let a = ''; if (val?.i !== undefined && !Number.isFinite(val.i)) a = `ans=${val.i}`; else if (val?.i !== undefined) a = `ans=0x${(val.i < 0 ? BigInt.asUintN(64, BigInt(Math.trunc(val.i))) : BigInt(Math.trunc(val.i) || 0)).toString(16).toUpperCase()}=${val.i}`; else if (val?.f !== undefined) a = `ans=${+val.f.toPrecision(7)}`;
      this.io.print?.(`${out && !out.endsWith('\n') ? '\n' : ''}$PURPLE$${dt}s$FG$ ${a}\n`);
    }
    const r = { src: code, out, val, err, used: this.used, fns: Object.keys(this.hc.fns).length };
    r.lessons = err ? [] : LESSONS.map((l, i) => (l[2](r) ? i : -1)).filter(i => i >= 0); return r;
  }
  exec(src, inputs = []) { const it = this.run(src); let r = it.next(); while (!r.done) r = it.next(r.value.input ? inputs.shift() ?? '' : undefined); return r.value; }
  complete(prefix) {
    if (prefix.length < 2) return [];
    const names = [...Object.keys(this.hc.fns), ...Object.keys(this.hc.lib), ...this.hc.g.keys()];
    return [...new Set(names.filter(n => n.startsWith(prefix) && n !== prefix))].sort((a, b) => a.length - b.length).slice(0, 6);
  }
}
