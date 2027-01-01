// A game's module, called by the rules of ../CONTRACT.md. No page and no files in here: the start page, its workers
// and `orc play` in Node all use this one file.
const standard = () => 12;
import { playKey, readExtras, readWho } from './heard.js';
import { WASM_MEMORY_HIGH, memoryFix } from './memory.js';
// Golem Duel has nobody who talks: the voice bridge is left out.
const VOICES = { none: null, pretend: null };
class Talks { before() {} after() {} end() {} }

export const ABI = 1;
export const STEPS = 60;      // steps in a second of game time
export const MUST = ['orc_abi', 'orc_about', 'orc_new', 'orc_step', 'orc_draw', 'orc_commands', 'orc_clear', 'orc_numbers', 'orc_camera', 'orc_problem', 'orc_free'];
export const MAY = ['orc_auto', 'orc_scene', 'orc_free_camera', 'orc_took', 'orc_calm', 'orc_words', 'orc_draw_stats', 'orc_inspect', 'orc_want', 'orc_file', 'orc_spare', 'orc_waits', 'orc_job', 'orc_run_job', 'orc_job_done', 'orc_sounds', 'orc_sound', 'orc_heard', 'orc_save', 'orc_load', 'orc_tell', 'orc_asks', 'orc_senses'];
const PAIRS = [['orc_want', 'orc_file'], ['orc_job', 'orc_run_job'], ['orc_run_job', 'orc_job_done'], ['orc_job_done', 'orc_job'], ['orc_file', 'orc_want'], ['orc_sounds', 'orc_sound'], ['orc_sound', 'orc_heard'], ['orc_heard', 'orc_sounds'], ['orc_save', 'orc_load'], ['orc_load', 'orc_save'], ['orc_tell', 'orc_asks'], ['orc_asks', 'orc_tell']];
/** So many bytes a save may have, in and out: 200 KiB, as in kit/save.blood. */
export const MOST_SAVE = 204800;
const STATES = ['playing', 'won', 'lost', 'menu'];
const CHANNELS = ['sfx', 'music', 'dialogue', 'ambient'];

/** Something is wrong with the game itself. `what` says it, `fix` says what to do. */
export class GameError extends Error {
  constructor(what, fix, kind = 'contract', extra = null) { super(what); this.name = 'GameError'; this.fix = fix; this.kind = kind; if (extra) Object.assign(this, extra); }
}

/** Copies bytes out of WASM memory, turning a JS allocation RangeError into a plain memory error. */
function copyBytes(view, instance, where) {
  try { return view.slice(); } catch (e) {
    if (e instanceof RangeError) {
      const wasmBytes = instance.memoryBytes();
      throw new GameError(`not enough memory to copy ${where} (${Math.round(view.byteLength / 1e6)} MB)`, memoryFix('trap'), 'trap', { memory: true, wasmBytes });
    }
    throw e;
  }
}

/** What keeps a compiled module from being a game: a list of { what, fix }, empty when all is well. */
export function lacks(module) {
  const wrong = [], has = new Set(WebAssembly.Module.exports(module).map((e) => e.name));
  const imports = WebAssembly.Module.imports(module);
  if (imports.length) wrong.push({ what: `the game asks its host for ${imports.map((i) => i.name).slice(0, 4).join(', ')}, and there is nobody to answer`, fix: 'Take the `extern service` or the host access out of the game: it gets everything through the functions in web.blood.' });
  for (const name of MUST) if (!has.has(name)) wrong.push({ what: `the game does not export ${name}`, fix: 'Add it to game/web.blood. A new game has that file complete: compare with `orc new`.' });
  for (const [a, b] of PAIRS) if (has.has(a) && !has.has(b)) wrong.push({ what: `the game exports ${a} without ${b}`, fix: `Add ${b} to game/web.blood, or take ${a} out.` });
  return wrong;
}

/** One instance of a module, with byte buffers in and out. */
export class Instance {
  constructor(module) {
    try { this.e = new WebAssembly.Instance(module, {}).exports; } catch (e) {
      if (e instanceof RangeError) throw new GameError('not enough memory to start the game', memoryFix('trap'), 'trap', { memory: true, wasmBytes: 0 });
      throw e;
    }
    this.e.__wasm_call_ctors?.();
    this.room = 0;
    // Cache the optional trap pointer once while healthy so trap handling never calls back into a trapped module.
    this.trapPtr = 0;
    try {
      const at = this.e.__blood_last_trap_ptr?.() >>> 0;
      if (at && (at & 3) === 0 && at + 4 <= this.memoryBytes()) this.trapPtr = at;
    } catch { this.trapPtr = 0; }
  }
  has(name) { return typeof this.e[name] === 'function'; }
  /** Current WASM linear memory size in bytes, read without calling into the module. */
  memoryBytes() { try { return this.e.memory?.buffer?.byteLength ?? 0; } catch { return 0; } }
  // Every call goes through here, so that a trap says where it was.
  call(name, ...args) {
    if (this.dead) throw this.dead;
    try { return this.e[name](...args); } catch (e) {
      if (!(e instanceof WebAssembly.RuntimeError) && !(e instanceof RangeError)) throw e;
      // Never classify a RangeError inside a WASM call as memory: infinite recursion throws RangeError (stack overflow).
      const code = this.trapCode(), why = this.trap(code), wasmBytes = this.memoryBytes();
      if (e instanceof WebAssembly.RuntimeError && code === 7 && wasmBytes >= WASM_MEMORY_HIGH) {
        this.dead = new GameError(`the game ran out of memory inside ${name} (${Math.round(wasmBytes / 1e6)} MB wasm)`, memoryFix('trap'), 'trap', { memory: true, wasmBytes });
        throw this.dead;
      }
      this.dead = new GameError(`the game stopped inside ${name}: ${why || e.message}`, 'Look for it in the code that runs then: `orc blood guide traps` lists what stops a program. A unit test (`test "..." { }` in game/) names the line.', 'trap');
      throw this.dead;
    }
  }
  // Blood 0.0.26 leaves its last trap in memory. The first 32-bit word is its code; read directly from linear memory
  // using the pointer cached at init so no WASM export is invoked after a trap.
  trapCode() {
    try {
      if (!this.trapPtr) return 0;
      const buf = this.e.memory?.buffer;
      if (!buf || this.trapPtr + 4 > buf.byteLength) return 0;
      return new Uint32Array(buf, this.trapPtr, 1)[0];
    } catch { return 0; }
  }
  trap(code = this.trapCode()) {
    if (!code) return '';
    return { 0: '', 1: 'a number got too big or below zero for its type', 2: 'a division by zero', 3: 'a shift by more bits than the number has', 4: 'an index past the end of a list', 9: 'an assert was not true', 10: 'a text was cut inside a letter' }[code] ?? `trap code ${code}`;
  }
  alloc(size) {
    const at = this.call('blood_alloc', size, 16) >>> 0;
    if (!at) {
      const wasmBytes = this.memoryBytes();
      throw new GameError(`the game is out of memory (${Math.round(wasmBytes / 1e6)} MB wasm)`, memoryFix('trap'), 'trap', { memory: true, wasmBytes });
    }
    return at;
  }
  // Growing memory detaches old views, so each use makes a new one.
  bytes(at, n) { return new Uint8Array(this.e.memory.buffer, at, n); }
  /** Calls name(...before, pointer, length) with a copy of `data`. */
  send(name, data, ...before) {
    const size = Math.max(1, data.byteLength), at = this.alloc(size);
    this.bytes(at, data.byteLength).set(data);
    const r = this.call(name, ...before, at, data.byteLength);
    this.call('blood_free', at, size);
    return r;
  }
  /** Calls name(...before, out, room). The answer is a view that holds until the next call. */
  receive(name, ...before) {
    for (;;) {
      if (!this.room) { this.room = 1 << 16; this.out = this.alloc(this.room); }
      const n = this.call(name, ...before, this.out, this.room) >>> 0;
      if (n <= this.room) return this.bytes(this.out, n);
      this.call('blood_free', this.out, this.room);
      this.room = 0;
      const more = Math.ceil(n * 1.5 / 16) * 16;
      this.out = this.alloc(more);
      this.room = more;
    }
  }
  text(name, ...before) { return new TextDecoder().decode(this.receive(name, ...before)); }
  /** Up to `n` numbers from a function with `out: [f32]`. */
  floats(name, n, ...before) {
    const at = this.alloc(n * 4);
    const count = Math.min(n, this.call(name, ...before, at, n) >>> 0);
    const r = Array.from(new Float32Array(this.e.memory.buffer, at, count));
    this.call('blood_free', at, n * 4);
    return r;
  }
}

/** The lines of orc_numbers as [name, value] pairs. Throws when they break the contract's rules. */
export function readNumbers(text) {
  const out = [], seen = new Set();
  for (const line of text.split('\n')) {
    if (!line) continue;
    const m = /^([A-Za-z0-9_.]+) (\S+)$/.exec(line);
    if (!m) throw new GameError(`orc_numbers wrote a line that is not \`name value\`: ${JSON.stringify(line)}`, 'A name has letters, digits, _ and . only, and a value has no spaces.');
    const [, name, value] = m;
    if (seen.has(name)) throw new GameError(`orc_numbers names ${name} twice`, 'Give each number its own name.');
    seen.add(name);
    if (/^-?(nan|inf|infinity)$/i.test(value)) throw new GameError(`the number ${name} is ${value}`, `Look for a division by zero or the root of a negative number where ${name} is computed.`);
    if (/^[-+]?[\d.]+e[-+]?\d+$/i.test(value) || /^[-+]?\d*\.\d{5,}$/.test(value)) throw new GameError(`the number ${name} is written as ${value}`, 'Numbers have at most four decimals and no exponent. Round it where orc_numbers writes it.');
    out.push([name, value === 'true' ? true : value === 'false' ? false : /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : value]);
  }
  if (out[0]?.[0] !== 'state' || !STATES.includes(out[0][1])) throw new GameError(`orc_numbers has to begin with \`state\` and one of ${STATES.join(', ')}, and begins with ${JSON.stringify(text.split('\n')[0])}`, 'Let the game say in its first line whether it is being played, won or lost.');
  return out;
}

const inside = (path) => !path.startsWith('/') && !path.includes('\\') && !path.split('/').includes('..');

/** What a game says of itself in orc_about: { name, mouse, actions, even?, touch?, thumbs?, modifiers?, font?, later?, saves?, link? }. */
export function readAbout(instance) {
  const text = instance.text('orc_about');
  let a;
  try { a = JSON.parse(text); } catch (e) { throw new GameError(`orc_about is not JSON: ${e.message}`, 'See "Actions" in CONTRACT.md for its form.'); }
  const shape = a && typeof a === 'object' && typeof a.name === 'string' && ['none', 'look', 'point'].includes(a.mouse)
    && Array.isArray(a.actions) && a.actions.every((x) => x && typeof x.name === 'string' && Array.isArray(x.keys))
    && [a.even, a.touch, a.modifiers, a.later, a.link].every((x) => [undefined, true, false].includes(x));
  if (!shape) throw new GameError('orc_about does not have the form of the contract', 'It needs a name, mouse (none, look or point) and at most 24 actions, each with a name of its own in small letters and a list of keys. `even`, `touch`, `modifiers`, `later` and `link`, if they are there, are true or false.');
  if (a.actions.length > 24) {
    const more = a.actions.length - 25;
    throw new GameError(
      `the game has ${a.actions.length} actions, and at most 24 are allowed; action #25 is ${JSON.stringify(a.actions[24].name)}${more ? ` (and ${more} more)` : ''}`,
      'Keep at most 24 actions in about(): share one action between keys, or remove the extra ones.'
    );
  }
  // Without it the page would let the game run on over a picture that has a hole.
  if (a.later && !instance.has('orc_waits')) throw new GameError('some of the game\'s files may come later, and it doesn\'t export orc_waits', 'Add to game/web.blood, with the type your game has there: @export("orc_waits") pub fn orc_waits(h: u64) -> u32 { plain.waits<Play>(h) }');
  const seen = new Set();
  for (const { name } of a.actions) {
    if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw new GameError(`an action is called ${JSON.stringify(name)}`, 'An action name begins with a small letter and has only small letters, digits, _ and -.');
    if (seen.has(name)) throw new GameError(`two actions are called ${JSON.stringify(name)}`, 'Give each action in about() a name of its own.');
    seen.add(name);
  }
  const { thumbs } = a;
  if (thumbs !== undefined && !(Array.isArray(thumbs) && thumbs.length <= 6 && new Set(thumbs).size === thumbs.length && thumbs.every((k) => Number.isInteger(k) && k >= 0 && k < a.actions.length))) throw new GameError(`the keys on a phone's screen are ${JSON.stringify(thumbs)}`, 'They are the numbers of actions the game has, each once and six at most: .thumbs([JUMP, FIRE]).');
  if (thumbs?.length === 0 && !a.actions.some((x) => standard(x) >= 12)) throw new GameError("the game asks for a stick and keys on a phone's screen, and there would be neither", 'Name actions in .thumbs([..]), or give the directions the arrows or WASD.');
  if (a.font !== undefined && (typeof a.font !== 'string' || !inside(a.font) || !/\.ttf$/i.test(a.font))) throw new GameError(`the game's letters come from the file ${JSON.stringify(a.font)}`, 'It has to be a .ttf, named from the folder assets/, with / between folders and without `..`: .font("letters.ttf").');
  if (a.saves !== undefined && !(typeof a.saves === 'string' && /^[a-z0-9-]{1,64}$/.test(a.saves))) throw new GameError(`the game's save is called ${JSON.stringify(a.saves)}`, 'Its name has 1 to 64 small letters, digits and -, and its version is 1 or more: .saves("three-moons", 1).');
  if (a.saves && !instance.has('orc_save')) throw new GameError('the game says that it saves, and does not export orc_save', 'Add orc_save and orc_load to game/web.blood. A new game has that file complete: compare with `orc new`.');
  if (a.link && !a.saves) throw new GameError('the game\'s progress is to go into a link, and it keeps none', 'Put .saves("three-moons", 1) into about, with `save` and `load` in the game, or take .save_link() out.');
  if (a.scenes !== undefined) {
    if (!Array.isArray(a.scenes)) throw new GameError('orc_about scenes is not a list', 'Return a Vec<str> from fn scenes().');
    if (a.scenes.length > 32) throw new GameError(`the game has ${a.scenes.length} scenes, and at most 32 are allowed`, 'Keep at most 32 scenes in fn scenes().');
    const seenScenes = new Set();
    for (const name of a.scenes) {
      if (typeof name !== 'string' || name.length < 1 || name.length > 64 || name.trim() !== name || /[\x00-\x1f\x7f#]/.test(name) || /(?! )\s/.test(name) || / {2,}/.test(name)) {
        throw new GameError(`a scene is called ${JSON.stringify(name)}`, 'A scene name has 1 to 64 printable characters, single ASCII spaces inside, no space at either end and no `#`.');
      }
      if (seenScenes.has(name)) throw new GameError(`two scenes are called ${JSON.stringify(name)}`, 'Give each scene in fn scenes() a name of its own.');
      seenScenes.add(name);
    }
  }
  return a;
}
/** The sounds a module has, in their order: [{ name, loops, vary, file, from, long, preload, channel, rate, priority }], `file` only for one that comes from a file, `from` and `long`,
 *  in seconds, only for a loop that is a part of one, `preload` true to load behind the loading page, `channel` one of sfx/music/dialogue/ambient, `rate` for one with fewer numbers a second than 48,000.
 *  One-shots may set priority from 0 to 255. Empty for a game without any.
 *  `odd` beside them: what its `about` asks of a sound and can't be, [{ name, wrong }], for the tools. */
export function readSounds(instance) {
  if (!instance.has('orc_sounds')) return Object.assign([], { odd: [] });
  let list;
  try { list = JSON.parse(instance.text('orc_sounds')); } catch (e) { if (e instanceof GameError) throw e; throw new GameError(`orc_sounds is not JSON: ${e.message}`, 'See "Sound" in CONTRACT.md for its form.'); }
  if (!Array.isArray(list) || !list.every((s) => typeof s?.name === 'string')) throw new GameError('orc_sounds does not have the form of the contract', 'It is a list, and each sound in it has a name and says whether it loops. See "Sound" in CONTRACT.md.');
  const odd = list.filter((s) => s.wrong), seen = new Set();
  list = list.filter((s) => !s.wrong);
  for (const { name, loops, file, from, long, preload, channel, rate, priority } of list) {
    if (/\.(wav|mp3)$/i.test(name)) throw new GameError(`a sound is called ${JSON.stringify(name)}`, 'The name comes first and then the file: .sound_file("gate", "gate.wav").');
    if (!/^[a-z][a-z0-9_-]*$/.test(name)) throw new GameError(`a sound is called ${JSON.stringify(name)}`, 'A name begins with a small letter and has only small letters, digits, _ and -.');
    if (seen.has(name)) throw new GameError(`two sounds are called ${name}`, 'Give the game\'s own, in `.sound(..)`, `.sound_file(..)`, `.loop_file(..)` or `.loop_part(..)`, another name. If you want one of the kit\'s own to be different (pass, hit, win, ...), use `.retune(.Hit, kit.Tone { like: .Hit, .. })`.');
    if (typeof loops !== 'boolean') throw new GameError(`orc_sounds doesn't say whether ${name} loops`, 'Give it `loops`: true or false.');
    if (file !== undefined && (typeof file !== 'string' || !inside(file) || !/\.(wav|mp3)$/i.test(file))) throw new GameError(`the sound ${name} comes from the file ${JSON.stringify(file)}`, 'It has to be a .wav or an .mp3, which every browser reads, named from the folder assets/, with / between folders and without `..`.');
    if ((from !== undefined || long !== undefined) && !(file && loops && Number.isFinite(from) && from >= 0 && Number.isFinite(long) && long >= 0.2)) throw new GameError(`the part of ${name} that goes round begins at ${from} s and is ${long} s long`, 'Both are seconds in a file: .loop_part("music", "music.mp3", 0.12, 55.38) goes round from 0.12 to 55.5. It is for long loops, 0.2 s at least: a shorter one is a .wav with .loop_file.');
    if (preload !== undefined && typeof preload !== 'boolean') throw new GameError(`orc_sounds doesn't say whether ${name} is preloaded`, 'Give it `preload`: true or false, or leave it out.');
    if (channel !== undefined && (typeof channel !== 'string' || !CHANNELS.includes(channel))) throw new GameError(`the sound ${name} is on channel ${JSON.stringify(channel)}`, `A channel is ${CHANNELS.join(', ')}, or leave it out for sfx.`);
    if (rate !== undefined && !(Number.isInteger(rate) && rate >= 8000 && rate <= 48000 && !file)) throw new GameError(`the sound ${name} has ${rate} numbers a second`, 'A whole number from 8000 to 48000, or leave `rate` out for 48000. A file has its own.');
    if (priority !== undefined && (loops || !Number.isInteger(priority) || priority < 0 || priority > 255)) throw new GameError(`the sound ${name} has priority ${JSON.stringify(priority)}`, 'Give priority only to a sound that plays once, as a whole number from 0 to 255.');
    seen.add(name);
  }
  return Object.assign(list, { odd });
}
/** The samples of the `i`-th sound, copied out: a view would die when the module's memory grows. */
export function makeSound(instance, i) {
  for (let room = 1 << 20, tries = 0; ;) {
    const at = instance.alloc(room * 4), n = instance.call('orc_sound', i, at, room) >>> 0;
    const made = n <= room ? copyBytes(new Float32Array(instance.e.memory.buffer, at, n), instance, 'sound samples') : null;
    instance.call('blood_free', at, room * 4);
    if (made) return made;
    if (n > 60 * 48000) throw new GameError(`sound ${i} is ${Math.round(n / 48000)} seconds long`, 'A minute is the most.');
    if (++tries === 3) throw new GameError(`sound ${i} gets longer each time it is asked for`, 'orc_sound has to give the same length for the same sound.');
    room = n;
  }
}

const CTRL_KEYS = new Set(['ControlLeft', 'ControlRight']);
const ALT_KEYS = new Set(['AltLeft', 'AltRight']);
const META_KEYS = new Set(['MetaLeft', 'MetaRight']);
const TAB_KEYS = new Map([['KeyW', 'Ctrl+W'], ['KeyT', 'Ctrl+T'], ['KeyN', 'Ctrl+N']]);

/** Hints for browser-owned modifier bindings and tab-close hazards in `orc_about`: [{ where, what, fix }]. */
export function keyHints(about) {
  const hints = [], seen = new Set(), actions = about?.actions ?? [], optIn = about?.modifiers === true;
  const ctrls = [], tabs = [];
  for (const a of actions) {
    for (const k of a.keys ?? []) {
      if (CTRL_KEYS.has(k)) ctrls.push({ action: a.name, key: k });
      if (TAB_KEYS.has(k)) tabs.push({ action: a.name, key: k, combo: TAB_KEYS.get(k) });
      const id = `${a.name}:${k}`;
      if (seen.has(id)) continue;
      if (META_KEYS.has(k)) {
        seen.add(id);
        hints.push({
          where: `action ${a.name}`,
          what: `action "${a.name}" binds ${k}, which the browser and system keep for themselves, so the page drops it and any key pressed while it is held`,
          fix: 'Use a key the browser leaves to the game, such as ShiftLeft, KeyC, KeyQ or KeyE.',
        });
      } else if (!optIn && (CTRL_KEYS.has(k) || ALT_KEYS.has(k))) {
        seen.add(id);
        hints.push({
          where: `action ${a.name}`,
          what: `action "${a.name}" binds ${k}, which the browser host ignores by default along with any other bound key pressed while it is held`,
          fix: 'Use a safe alternative such as ShiftLeft, KeyC, KeyQ or KeyE. If you explicitly want the page to capture bound Control or Alt keys, add .modifiers() to about().',
        });
      }
    }
  }
  if (ctrls.length && tabs.length) {
    const ctrlNames = [...new Set(ctrls.map((c) => c.key))], tabNames = [...new Set(tabs.map((t) => t.key))], combos = [...new Set(tabs.map((t) => t.combo))];
    hints.push({
      where: `action ${ctrls[0].action}`,
      what: `binding ${ctrlNames.join('/')} alongside ${tabNames.join('/')} risks ${combos.join(', ')}, which closes or opens browser tabs on Linux and Windows even when the page captures keys`,
      fix: 'Move the Control action to ShiftLeft, KeyC, KeyQ or KeyE so holding it with movement keys cannot close the tab.',
    });
  }
  return hints;
}

const isPlainObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isVec3 = (v) => Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number' && Number.isFinite(n));
const isBounds = (v) => Array.isArray(v) && v.length === 2 && isVec3(v[0]) && isVec3(v[1]);
const isNonNegInt = (v) => Number.isInteger(v) && v >= 0;

/** Validates a parsed `orc_inspect` JSON payload before enrichment or overlay rendering. Throws `GameError` on invalid shape. */
export function validateInspect(v) {
  const bad = (why) => { throw new GameError(`orc_inspect ${why}`, 'See CONTRACT.md for orc_inspect.'); };
  if (!isPlainObj(v)) bad('must return a JSON object');
  if (!isPlainObj(v.camera)) bad('is missing a valid camera object');
  const c = v.camera;
  if (!isVec3(c.eye) || !isVec3(c.ahead) || !isVec3(c.up)) bad('camera needs finite 3-number eye, ahead, and up vectors');
  if (!(typeof c.lens === 'number' && Number.isFinite(c.lens) && c.lens > 0)) bad('camera.lens must be a positive finite number');
  if (!(typeof c.near === 'number' && Number.isFinite(c.near) && c.near > 0)) bad('camera.near must be a positive finite number');
  if (c.aspect !== undefined && !(typeof c.aspect === 'number' && Number.isFinite(c.aspect) && c.aspect > 0)) bad('camera.aspect must be a positive finite number');
  if (v.flags !== undefined && !isPlainObj(v.flags)) bad('flags must be an object');
  for (const k of ['thingCount', 'actorCount', 'lampCount', 'lampCap', 'solidCount']) {
    if (!isNonNegInt(v[k])) bad(`${k} must be a non-negative integer`);
  }
  for (const k of ['seenThingCount', 'selectedLampCount']) {
    if (v[k] !== undefined && !isNonNegInt(v[k])) bad(`${k} must be a non-negative integer`);
  }
  const checkList = (name, maxLen, checkItem) => {
    const arr = v[name];
    if (!Array.isArray(arr)) bad(`${name} must be an array`);
    if (arr.length > maxLen) bad(`${name} has ${arr.length} entries (host limit is ${maxLen})`);
    for (let i = 0; i < arr.length; i++) {
      if (!isPlainObj(arr[i])) bad(`${name}[${i}] must be an object`);
      checkItem(arr[i], i);
    }
  };
  checkList('things', 4096, (t, i) => {
    if (!isVec3(t.at) || !isVec3(t.size) || !isBounds(t.bounds) || !isNonNegInt(t.triangles)) bad(`things[${i}] needs finite at, size, bounds, and triangles`);
  });
  checkList('actors', 2048, (a, i) => {
    if (typeof a.file !== 'string' || !isVec3(a.at) || !isBounds(a.bounds) || !isNonNegInt(a.triangles)) bad(`actors[${i}] needs file, finite at, bounds, and triangles`);
  });
  checkList('lamps', 1024, (l, i) => {
    if (typeof l.source !== 'string' || !isVec3(l.at) || !(typeof l.reach === 'number' && Number.isFinite(l.reach)) || !isVec3(l.color)) bad(`lamps[${i}] needs source, finite at, reach, and color`);
    if (typeof l.selected !== 'boolean' || typeof l.rejected !== 'boolean' || typeof l.casts !== 'boolean' || typeof l.priority !== 'boolean') bad(`lamps[${i}] needs boolean selected, rejected, casts, and priority`);
    if (l.shadowSlot !== null && !isNonNegInt(l.shadowSlot)) bad(`lamps[${i}].shadowSlot must be null or a non-negative integer`);
  });
  checkList('solids', 4096, (s, i) => {
    if (typeof s.form !== 'string' || !isVec3(s.middle) || !isBounds(s.bounds)) bad(`solids[${i}] needs form, finite middle, and bounds`);
  });
  checkList('topTriangles', 64, (b, i) => {
    if (typeof b.name !== 'string' || typeof b.kind !== 'string' || !isNonNegInt(b.instances) || !isNonNegInt(b.triangles)) bad(`topTriangles[${i}] needs name, kind, instances, and triangles`);
  });
  return v;
}

/** Where the arrow is, as orc_step takes it: right and up, -1 to 1. `even`: both in halves of the height. */
export const pointed = (x, y, width, height, even) => [even ? (x * 2 - width) / height : x / width * 2 - 1, 1 - y / height * 2];

/** Why a save can't be kept, by the words of kit/save.blood. */
const UNKEPT = {
  name: () => 'the name of a value has something else than letters, digits, _ and ., or more than 64 of them',
  twice: (name) => `the value ${name} is written twice`,
  many: (name) => `${name} is one value more than the 4096 that a save can have`,
  number: (name) => `the number ${name} is infinite or none at all`,
  sign: (name) => `the text ${name} has a line end or a sign that can't be seen`,
  large: () => 'it has more than 200 KiB',
  about: () => 'the game has a `save`, and its `about` doesn\'t say .saves("name", 1), with a version from 1 on',
};
const NOTHING = { held: 0, look: [0, 0], point: [0, 0], wheel: 0 };

/** From so many bytes on, what waits in a game for its next picture is handed over before. */
export const WAITING = 24e6;

export function soundWhere(name, why) {
  if (why === 'form') return 'orc_heard';
  const channel = /^(?:mix|muffle)\.(.*)$/.exec(name);
  return channel ? `the channel ${channel[1]}` : `the sound ${name}`;
}

/** A running game. */
export class Game {
  /** `voice`: who speaks for its people, a name of VOICES, or a voice itself. The tools only pretend, so nothing they do needs a key, the net or money. */
  constructor(module, { seed = 1n, level = 1, scene = null, voice = 'pretend' } = {}) {
    const wrong = lacks(module);
    if (wrong.length) throw new GameError(wrong[0].what, wrong[0].fix);
    this.module = module;
    this.i = new Instance(module);
    const abi = this.i.call('orc_abi') >>> 0;
    if (abi !== ABI) throw new GameError(`the game was made for version ${abi} of the contract, and this orc knows ${ABI}`, 'Use the engine copy and the orc of the same version.');
    this.about = this.readAbout();
    this.scene = null;
    if (scene !== null && scene !== undefined && scene !== '') {
      const scenes = this.about.scenes ?? [];
      if (!scenes.includes(scene)) {
        throw new GameError(`this game has no scene called ${JSON.stringify(scene)}`, scenes.length ? `It has: ${scenes.join(', ')}.` : 'This game defines no scenes. Add fn scenes() and fn scene(mut g, name) to impl kit.Game.');
      }
      if (!this.i.has('orc_scene')) {
        throw new GameError('this game does not export orc_scene', 'Add the export orc_scene from .orc/upgrade/game/web.blood (or compare with `orc new`).');
      }
    }
    this.h = this.i.call('orc_new', BigInt.asUintN(64, BigInt(seed)), level);
    if (scene !== null && scene !== undefined && scene !== '') {
      this.i.send('orc_scene', new TextEncoder().encode(scene), this.h);
      this.scene = scene;
    }
    this.steps = 0;
    this.speaks(voice);
    this.wanted = 0;
    this.files = [];
    this.loadedFiles = [];
    this.loadedSet = new Set();
    this.loadingFile = null;
    this.knownFiles = new Set();
    this.asked = new Map();
    this.sounds = readSounds(this.i);
    /** What the last step asked to be heard, and how often each sound was begun since the start. */
    this.heard = '';
    this.begun = Object.fromEntries(this.sounds.map((s) => [s.name, 0]));
    /** What was asked for and can't be heard: the first step of each name, and why. */
    this.unheard = new Map();
  }
  readAbout() { return readAbout(this.i); }
  /** The bits for some action names. Throws with the names there are. */
  held(names) {
    let bits = 0;
    for (const name of names) {
      const k = this.about.actions.findIndex((a) => a.name === name);
      if (k < 0) throw new GameError(`this game has no action called ${name}`, `It has: ${this.about.actions.map((a) => a.name).join(', ') || 'none'}.`, 'play');
      bits |= 1 << k;
    }
    return bits;
  }
  step({ held, look, point, wheel } = NOTHING) {
    this.talks?.before();
    // a game that falls frees nothing any more, and nobody waits for what it asked
    try { this.i.call('orc_step', this.h, held, look[0], look[1], point[0], point[1], wheel); } catch (e) { this.talks?.end(); throw e; }
    this.steps += 1;
    try { this.talks?.after(); } catch (e) { if (e instanceof GameError) throw e; throw new GameError(e.message, 'In impl kit.Game: fn told(mut g: Self, text: str) hands the text to `told` of each kit.Talk, and fn asks(g: Self) -> str gives what `question` of each gives, one behind the other. See "People who talk" in engine/kit/README.md.'); }
    if (this.i.has('orc_heard')) this.listen();
  }
  /** The same as `heard`, asked for again: it stays until the next step. */
  hearAgain() { return this.i.has('orc_heard') ? this.i.text('orc_heard', this.h) : ''; }
  // After every step, for the page may take several for one picture.
  listen() {
    const were = this.holding ?? new Map(), once = new Map(), holding = this.holding = new Map();
    this.heard = this.i.text('orc_heard', this.h);
    for (const line of this.heard.split('\n')) {
      if (!line) continue;
      const w = line.split(' '), [what, name] = w;
      if (what === 'hush') {
        const who = w.length === 2 ? readWho(name) : null;
        if (who === null) {
          if (!this.unheard.has(line)) this.unheard.set(line, { step: this.steps, why: 'form' });
        } else for (const [key, one] of once) if (one.who === who) once.delete(key);
        continue;
      }
      if (what === 'mix' || what === 'muffle') {
        const value = /^\d+(\.\d+)?$/.test(w[2] ?? '') ? Number(w[2]) : NaN;
        const valid = what === 'mix' ? value >= 0 && value <= 1 : value >= 200 && value <= 20000;
        const why = w.length !== 3 ? 'form' : !CHANNELS.includes(name) ? 'channel' : valid ? null : 'number';
        if (why) { const whose = why === 'form' ? line : `${what}.${name}`; if (!this.unheard.has(whose)) this.unheard.set(whose, { step: this.steps, why }); }
        continue;
      }
      const sound = this.sounds.find((s) => s.name === name), extra = w.findIndex((x) => x.includes('=')), more = extra < 0 ? {} : readExtras(w.splice(extra));
      const why = what === 'wrong' && w.length === 3 ? w[2] : !['play', 'hold', 'note'].includes(what) || ![4, 8].includes(w.length) || !more ? 'form' : !sound ? 'unknown'
        : what === 'note' && more.who !== undefined ? 'extra' : sound.loops !== (what === 'hold') ? what : w.slice(2).every((x) => /^-?\d+(\.\d+)?$/.test(x)) ? null : 'number';
      if (why) { const whose = why === 'form' ? line : name; if (!this.unheard.has(whose)) this.unheard.set(whose, { step: this.steps, why }); } else if (what === 'play') once.set(playKey(name, more.who), { name, who: more.who }); else if (what === 'note') this.begun[name] += 1;
      else { const whose = more.who === undefined ? name : `${name}#${more.who}`, had = holding.get(whose); holding.set(whose, { name, n: (had?.n ?? 0) + 1 }); }
    }
    // As the page plays it: the same twice in a step is heard once, each note by itself, and a loop is begun when there are more of it than before.
    for (const { name } of once.values()) this.begun[name] += 1;
    for (const [whose, { name, n }] of holding) this.begun[name] += Math.max(0, n - (were.get(whose)?.n ?? 0));
  }
  /** The commands for one picture, as a copy. */
  draw(width, height, between = 1) {
    this.i.call('orc_draw', this.h, width, height, between);
    const stream = copyBytes(this.i.receive('orc_commands', this.h), this.i, 'drawing commands');
    this.clear();
    return stream;
  }
  numbersText() { return this.i.text('orc_numbers', this.h); }
  numbers() { return Object.fromEntries(readNumbers(this.numbersText())); }
  /** The game's numbers, and how often each sound was begun: `sound.pass`. That is what plays can expect. */
  told() {
    const own = this.numbers();
    if (!this.sounds.length) return own;
    const taken = Object.keys(own).find((k) => k.startsWith('sound.'));
    if (taken) throw new GameError(`the game has a number called ${taken}`, 'Names that begin with `sound.` are for how often each sound was begun. Give it another name.');
    return { ...own, ...Object.fromEntries(Object.entries(this.begun).map(([k, n]) => [`sound.${k}`, n])) };
  }
  problem() { return this.i.text('orc_problem', this.h); }
  /** From now on this voice speaks for the people in it. What the one before was asked is asked again. */
  speaks(voice) {
    if (typeof voice !== 'function' && !Object.hasOwn(VOICES, voice)) throw new GameError(`there is no voice called ${voice}`, `There are: ${Object.keys(VOICES).join(', ')}.`);
    this.talks?.end();
    this.talks = this.i.has('orc_asks') ? new Talks(this, typeof voice === 'function' ? voice : VOICES[voice], voice === 'pretend') : null;
  }
  /** Words from outside, for the next step, and what the game wants from there. */
  tell(text) { this.i.send('orc_tell', new TextEncoder().encode(text), this.h); }
  hears(how) { this.tell(`hears ${how}`); }
  /** The same from a play: what is typed waits for the step, behind the word who hears. */
  says(text) { if (/^(typed|left) /.test(text) && this.talks) this.talks.said.push(text); else this.tell(text); }
  asks() { return this.i.text('orc_asks', this.h); }
  words() { return this.i.has('orc_words') ? this.i.text('orc_words', this.h) : ''; }
  /** Optional JSON stats from the last draw (for `orc see`), or null when absent or empty. */
  drawStats() {
    if (!this.i.has('orc_draw_stats')) return null;
    const text = this.i.text('orc_draw_stats', this.h);
    if (!text) return null;
    let v;
    try { v = JSON.parse(text); } catch (e) { throw new GameError(`orc_draw_stats is not JSON: ${e.message}`, 'See CONTRACT.md for orc_draw_stats.'); }
    if (!v || typeof v !== 'object' || Array.isArray(v)) throw new GameError('orc_draw_stats does not have the form of the contract', 'It has to be a JSON object.');
    if (v.lights !== undefined) {
      const l = v.lights, fields = ['selected', 'total', 'rejected', 'prioritySelected', 'priorityRejected', 'cap'];
      if (!l || typeof l !== 'object' || Array.isArray(l) || !fields.every((k) => Number.isInteger(l[k]) && l[k] >= 0)) {
        throw new GameError('orc_draw_stats.lights does not have the form of the contract', `It needs non-negative integers: ${fields.join(', ')}.`);
      }
    }
    if (v.things !== undefined) {
      const t = v.things;
      if (!t || typeof t !== 'object' || Array.isArray(t) || !['total', 'seen'].every((k) => Number.isInteger(t[k]) && t[k] >= 0)) {
        throw new GameError('orc_draw_stats.things does not have the form of the contract', 'It needs non-negative integers: total, seen.');
      }
    }
    if (v.items !== undefined) {
      if (!Array.isArray(v.items) || !v.items.every((it) => it && typeof it === 'object' && !Array.isArray(it)
        && typeof it.name === 'string' && it.name.length > 0
        && Array.isArray(it.buffers) && it.buffers.length > 0 && it.buffers.every((b) => Number.isInteger(b) && b > 0 && b < (1 << 20))
        && Number.isInteger(it.instances) && it.instances >= 0 && Number.isInteger(it.triangles) && it.triangles >= 0)) {
        throw new GameError('orc_draw_stats.items does not have the form of the contract', 'Each item needs a name, a non-empty list of buffer numbers, instances and triangles.');
      }
    }
    return v;
  }
  /** Whether the module exports opt-in scene inspection (`orc_inspect`). */
  hasInspect() { return this.i.has('orc_inspect'); }
  /** Arms (`on=true`) or disarms and clears (`on=false`) opt-in scene capture during `orc_draw`. */
  setInspect(on) { if (this.i.has('orc_inspect')) this.i.call('orc_inspect', this.h, on ? 1 : 0, 0, 0); }
  /** Reads and validates the read-only JSON scene snapshot captured during the last armed `orc_draw`, or null when absent/empty. */
  inspect() {
    if (!this.i.has('orc_inspect')) return null;
    const text = this.i.text('orc_inspect', this.h, 2);
    if (!text) return null;
    let v;
    try { v = JSON.parse(text); } catch (e) { throw new GameError(`orc_inspect is not JSON: ${e.message}`, 'See CONTRACT.md for orc_inspect.'); }
    return validateInspect(v);
  }
  /** What the game's things say of themselves, for `orc sense`: { things, me, yaw }. A game that says nothing has none. */
  senses() {
    if (!this.i.has('orc_senses')) return { things: [] };
    let v;
    try { v = JSON.parse(this.i.text('orc_senses', this.h)); } catch (e) { if (e instanceof GameError) throw e; throw new GameError(`orc_senses is not JSON: ${e.message}`, 'See CONTRACT.md for orc_senses.'); }
    if (v?.wrong) throw new GameError(`what the game says of its things: ${v.wrong}`, 'Look in fn senses of the game.');
    const place = (p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite), said = (...all) => all.every((x) => typeof x === 'string'), maybe = (x) => x === undefined || typeof x === 'boolean';
    const good = Array.isArray(v?.things) && (v.me === undefined || (place(v.me) && Number.isFinite(v.yaw)))
      && v.things.every((t) => said(t?.name, t?.state) && place(t.at) && Number.isFinite(t.high) && typeof t.secret === 'boolean' && Array.isArray(t.can) && t.can.every((c) => said(c?.verb, c?.lacks) && Number.isInteger(c.action) && Number.isFinite(c.reach) && maybe(c.near)) && maybe(t.meant))
      && v.things.filter((t) => t.meant).length < 2;
    if (!good) throw new GameError('orc_senses does not have the form of the contract', 'See CONTRACT.md for orc_senses.');
    if (v.things.some((t) => [t.name, t.state, ...t.can.flatMap((c) => [c.verb, c.lacks])].some((x) => /[\0-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/.test(x)))) throw new GameError('orc_senses has a word with a control sign or a line end in it', 'Names, states and verbs are plain words.');
    for (const t of v.things) for (const c of t.can) if (!this.about.actions[c.action]) throw new GameError(`"${c.verb}" for "${t.name}" is action ${c.action}, and the game has ${this.about.actions.length}`, 'Give .can(..) the number the action has in about(), counted from 0.');
    return v;
  }
  /** What is to be there again at the next visit: { text }, empty for nothing, or { wrong } with the reason why it can't be kept. */
  save() {
    if (!this.about.saves) return { text: '' };
    const at = this.i.alloc(MOST_SAVE), n = this.i.call('orc_save', this.h, at, MOST_SAVE) >>> 0;
    let text;
    try {
      if (n <= MOST_SAVE) text = new TextDecoder('utf-8', { fatal: true }).decode(this.i.bytes(at, n));
    } catch { return { wrong: 'the save is not UTF-8' }; }
    finally { this.i.call('blood_free', at, MOST_SAVE); }
    if (n > MOST_SAVE) return { wrong: UNKEPT.large('-') };
    const [, name, why] = /^wrong (\S+) (\S+)/.exec(text) ?? [];
    return why ? { wrong: (Object.hasOwn(UNKEPT, why) ? UNKEPT[why] : () => `${name}: ${why}`)(name) } : { text };
  }
  /** Gives it back before the first step. False: refused, and then this game is not to be used any more. */
  load(text) {
    // A letter is a byte at least, so what is far too long isn't even looked at.
    if (!this.about.saves || text.length > MOST_SAVE || !text.isWellFormed()) return false;
    const bytes = new TextEncoder().encode(text);
    return bytes.length <= MOST_SAVE && this.i.send('orc_load', bytes, this.h) >>> 0 === 1;
  }
  camera() {
    const v = this.i.floats('orc_camera', 11, this.h);
    if (v.length !== 11) throw new GameError(`orc_camera gave ${v.length} numbers`, 'It has to give 11: eye, ahead, up, lens, near.');
    return { eye: v.slice(0, 3), ahead: v.slice(3, 6), up: v.slice(6, 9), lens: v[9] * 180 / Math.PI, near: v[10] };
  }
  /** `lens` in degrees. Without arguments the game's own camera is back. */
  look(from, to, lens = 60) {
    if (!this.i.has('orc_free_camera')) throw new GameError('this game has no free camera', 'Export orc_free_camera (CONTRACT.md), or leave --from away.');
    this.i.call('orc_free_camera', this.h, ...(from ?? [0, 0, 0]), ...(to ?? [0, 0, 0]), from ? lens * Math.PI / 180 : 0);
  }
  /** What the game's own player would do next, or null when it has none. */
  auto() {
    if (!this.i.has('orc_auto')) return null;
    const v = this.i.floats('orc_auto', 6, this.h);
    if (v.length !== 6) return null;
    return { held: v[0] >>> 0, look: [v[1], v[2]], point: [v[3], v[4]], wheel: v[5] };
  }
  /** Which models and figures the current picture can do without. */
  spare() {
    if (!this.i.has('orc_spare') || this.about.later) return [];
    const text = this.i.text('orc_spare', this.h);
    let list;
    try { list = JSON.parse(text); } catch { list = null; }
    if (!Array.isArray(list) || list.some((f) => typeof f !== 'string' || !f || !inside(f))) throw new GameError('orc_spare needs a JSON list of file names below assets/', 'Use the same names as orc_want, without .. or a leading slash.');
    return [...new Set(list.filter((f) => !f.startsWith('engine/')))];
  }
  /** Files the game has asked for since the last call: [{ i, path }]. */
  wants() {
    const out = [];
    if (!this.i.has('orc_want')) return out;
    for (let path; (path = this.i.text('orc_want', this.h, this.wanted)); this.wanted++) {
      if (!inside(path)) throw new GameError(`the game asks for the file ${path}`, 'Files are named from the folder assets/, with / between folders and without `..`.');
      out.push({ i: this.wanted, path });
      this.asked.set(this.wanted, path);
      if (!this.knownFiles.has(path)) { this.knownFiles.add(path); this.files.push(path); }
      if (out.length > 10000 || this.files.length > 10000) throw new GameError('the game asks for files without end', 'orc_want has to give nothing once `i` is past the last file.');
    }
    return out;
  }
  /** How many files the last picture lacked that may come later. Until they are here no step is made and nothing is drawn. */
  lacks() { return this.i.has('orc_waits') ? this.i.call('orc_waits', this.h) >>> 0 : 0; }
  give(i, bytes) {
    const file = this.asked?.get(i) ?? this.files?.[i] ?? null;
    this.asked?.delete(i);
    this.loadingFile = bytes ? file : null;
    try {
      this.i.send('orc_file', bytes ?? new Uint8Array(0), this.h, i, bytes ? 1 : 0);
    } catch (e) {
      if (bytes && file && e && typeof e === 'object' && !e.file) e.file = file;
      this.loadingFile = null;
      throw e;
    }
    if (bytes && file && !this.loadedSet?.has(file)) {
      this.loadedSet ??= new Set();
      this.loadedFiles ??= [];
      this.loadedSet.add(file);
      this.loadedFiles.push(file);
    }
    this.loadingFile = null;
    this.handOver();
  }
  job() {
    if (!this.i.has('orc_job')) return null;
    const b = this.i.receive('orc_job', this.h);
    return b.length ? copyBytes(b, this.i, 'a background job') : null;
  }
  clear() { this.i.call('orc_clear', this.h); this.results = 0; }
  /** How long the commands are. Without room for them the game only says it. */
  long() { return this.i.call('orc_commands', this.h, 16, 0) >>> 0; }
  /** How many bytes wait. A game may keep the results of jobs elsewhere than among its commands until `orc_clear`, so they count by themselves, too. */
  waits() { return Math.max(this.long(), this.results ?? 0); }
  jobDone(result) {
    this.i.send('orc_job_done', result, this.h);
    this.results = (this.results ?? 0) + result.length;
    this.handOver();
  }
  // The shapes of models and decoded pictures wait among the commands for the next picture. Many large ones would outgrow the memory
  // a game can have, so whoever has a card (`flush`) takes them on the way, and whoever has none and looks at no picture lets them go (`drops`).
  handOver() {
    if (!(this.flush || this.drops) || this.waits() < WAITING) return;
    const stream = this.drops ? null : this.taken();
    this.clear();
    if (stream) this.flush(stream);
  }
  /** The commands as a copy. The room for them in the game is as large as they are and is free again at once: `receive` would keep half as much again. */
  taken() {
    const n = this.long(), size = Math.max(1, n), at = this.i.alloc(size);
    if (this.i.call('orc_commands', this.h, at, n) >>> 0 > n) throw new GameError('the drawing commands get longer each time they are asked for', 'orc_commands has to give the same until orc_clear: write commands only in orc_draw, orc_file and orc_job_done.');
    const stream = copyBytes(this.i.bytes(at, n), this.i, 'drawing commands');
    this.i.call('blood_free', at, size);
    return stream;
  }
  /** The tools' way with files and jobs: everything that is wanted is there before the next step. `read(path)` gives
   *  bytes or null, at once or as a promise. True when there was anything to do. */
  async settle(read) {
    for (let round = 0; ; round++) {
      let busy = false;
      for (const { i, path } of this.wants()) { this.give(i, await read(path)); busy = true; }
      for (let job; (job = this.job()); busy = true) {
        // With `forgets`, a new instance does each job: a job must not count on what another one left behind.
        if (!this.helper || this.forgets) this.helper = new Instance(this.module);
        this.jobDone(runJob(this.helper, job));
      }
      if (!busy) return round > 0;
      if (round > 1000) throw new GameError('the game hands out work without end', 'A finished job must not lead to the same job again.');
    }
  }
  /** Milliseconds between two pictures, and of the card's work on one. Only for how the picture is made. */
  took(between, work) { this.i.call('orc_took', this.h, between, work); }
  /** Whether the player wants less motion. Only for the picture. */
  calm(on) { this.i.call('orc_calm', this.h, on ? 1 : 0); }
  memory() { return this.i.memoryBytes(); }
  free() { this.talks?.end(); this.i.call('orc_free', this.h); }
}

/** One job in an instance that knows nothing of the game. */
export function runJob(instance, job) {
  const size = Math.max(1, job.length), at = instance.alloc(size);
  instance.bytes(at, job.length).set(job);
  const r = copyBytes(instance.receive('orc_run_job', at, job.length), instance, 'a decoded picture');
  instance.call('blood_free', at, size);
  return r;
}
