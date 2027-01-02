// Thin binding over the WebAssembly combat core. One Core is one world.
import { EV } from './consts.js';
import { RULES, RULE_SWITCHES } from './tuning.js';

const PTR = { rules: 0, move: 1, def: 2, set: 3, prop: 4, stage: 5, spawn: 6, input: 7, fighter: 8, proj: 9, beam: 10, propOut: 11, debris: 12, event: 13, world: 14, base: 15, height: 16, scorch: 17, scratch: 18, key: 19 };
const LIMITS = ['fighters', 'moves', 'defs', 'set', 'props', 'stages', 'spawns', 'projs', 'beams', 'debris', 'events', 'grid', 'keys'];
const COUNT = { rules: () => 1, move: l => l.moves, def: l => l.defs, set: l => l.set, prop: l => l.props, stage: l => l.stages, spawn: l => l.spawns, input: l => l.fighters, fighter: l => l.fighters, proj: l => l.projs, beam: l => l.beams, propOut: l => l.props, debris: l => l.debris, event: l => l.events, world: () => 1, key: l => l.keys };
export const CMD = { place: 0, vitals: 1, remove: 2, force: 3, form: 4, crater: 5, breakProp: 6, ctrl: 7, remote: 8, damage: 9, external: 10, ko: 11, hold: 12, release: 13, stage: 14, combo: 15, clean: 16, clearInput: 17, maxHp: 18, launch: 19, bolt: 20, respawn: 21, protect: 22, finish: 23, rival: 24, select: 25, aiDelay: 26, home: 27, stun: 28, velocity: 29, score: 30, transform: 31, remoteBeam: 32, team: 33, scale: 34, handoff: 35, countered: 36, flash: 37, clearShots: 38, invuln: 39, daze: 40 };
const EV_NAME = Object.fromEntries(Object.entries(EV).map(([k, v]) => [v, k]));
const norm = s => s.toLowerCase().replace(/_/g, '');
const bare = s => norm(s.replace(/(PerSec|Mps2|Mps|Sec|Deg|Hz|M)$/, ''));

let compiled;
/** Compile the core once. Pass bytes in Node; browsers fetch the bundled file. */
export async function loadCore(source) {
  if (compiled && !source) return compiled;
  let bytes = source;
  if (!bytes || typeof bytes === 'string' || bytes instanceof URL) {
    const res = await fetch(bytes || new URL('../freeflow.wasm?v=2', import.meta.url));
    if (!res.ok) throw new Error(`Could not load the combat core (${res.status})`);
    bytes = await res.arrayBuffer(); // arrayBuffer, because some hosts omit the wasm MIME type
  }
  const mod = await WebAssembly.compile(bytes);
  if (!source) compiled = mod;
  return mod;
}

function accessor(fields) {
  // A live view of one record: `view.hp` reads straight from wasm memory.
  const proto = {};
  fields.forEach((f, i) => Object.defineProperty(proto, f, { get() { return this.a[this.o + i]; }, enumerable: true }));
  return (a, o, index) => { const v = Object.create(proto); Object.defineProperties(v, { a: { value: a, writable: true }, o: { value: o }, i: { value: index } }); return v; };
}

export class Core {
  constructor(module) {
    this.x = new WebAssembly.Instance(module, {}).exports;
    const lp = this.x.ff_layout(), ll = this.x.ff_layout_len();
    const text = new TextDecoder().decode(new Uint8Array(this.x.memory.buffer, lp, ll));
    this.layout = {};
    for (const part of text.split(';')) { const [n, f] = part.split(':'); this.layout[n] = f.split(','); }
    this.limits = Object.fromEntries(LIMITS.map((k, i) => [k, +this.layout.limits[i]]));
    delete this.layout.limits;
    this.idx = {};
    for (const [n, f] of Object.entries(this.layout)) this.idx[n] = Object.fromEntries(f.map((k, i) => [k, i]));
    this.ruleKey = {};
    const byNorm = Object.fromEntries(this.layout.rules.map(k => [norm(k), k]));
    for (const k of Object.keys(RULES)) { const r = byNorm[norm(k)] ?? byNorm[bare(k)]; if (!r) throw new Error(`Unknown rule ${k}`); this.ruleKey[k] = r; }
    this.bind();
    const mk = (n, c) => { const make = accessor(this.layout[n]); return Array.from({ length: c }, (_, i) => make(this.t[n], i * this.layout[n].length, i)); };
    this.fighters = mk('fighter', this.limits.fighters);
    this.projs = mk('proj', this.limits.projs);
    this.beams = mk('beam', this.limits.beams);
    this.props = mk('propOut', this.limits.props);
    this.debris = mk('debris', this.limits.debris);
    this.world = mk('world', 1)[0];
    this.grid = 0;
    this.setRules({});
  }
  bind() {
    this.x.ff_ptr(0); // allocates the world on first call
    this.buf = this.x.memory.buffer; this.t = {};
    for (const n of Object.keys(this.layout)) this.t[n] = new Float32Array(this.buf, this.x.ff_ptr(PTR[n]), this.layout[n].length * COUNT[n](this.limits));
    const g = this.limits.grid * this.limits.grid;
    for (const n of ['base', 'height', 'scorch']) this.t[n] = new Float32Array(this.buf, this.x.ff_ptr(PTR[n]), g);
    this.t.scratch = new Float32Array(this.buf, this.x.ff_ptr(PTR.scratch), 64);
    if (this.fighters) for (const [n, list] of [['fighter', this.fighters], ['proj', this.projs], ['beam', this.beams], ['propOut', this.props], ['debris', this.debris], ['world', [this.world]]]) for (const v of list) v.a = this.t[n];
  }
  check() { if (this.buf !== this.x.memory.buffer) this.bind(); }

  /** Write one record. Unknown keys throw so typos surface early. */
  write(table, i, rec) {
    const n = this.layout[table].length, a = this.t[table], idx = this.idx[table], o = i * n;
    a.fill(0, o, o + n);
    for (const k in rec) { const j = idx[k]; if (j === undefined) throw new Error(`${table}: unknown field ${k}`); a[o + j] = +rec[k] || 0; }
  }
  setRules(over = {}, switches = {}) {
    const r = { ...RULES, ...over };
    for (const [k, on] of Object.entries(switches)) if (on === false && RULE_SWITCHES[k]) Object.assign(r, RULE_SWITCHES[k]);
    this.rules = r;
    for (const k in r) { const key = this.ruleKey[k]; if (!key) throw new Error(`Unknown rule ${k}`); this.t.rules[this.idx.rules[key]] = r[k]; }
  }
  setTerrain({ n = 0, size = 400, radius = 150, ceiling = 200, floor = -1000, heights } = {}) {
    this.grid = n; this.size = size; this.radius = radius; this.ceiling = ceiling; this.floor = floor;
    if (heights) this.t.base.set(heights.subarray ? heights.subarray(0, n * n) : heights.slice(0, n * n));
    this.x.ff_terrain(n, size, radius, ceiling, floor);
  }
  compile({ moves, defs, set, keys = [], props = [], stages = [], spawns = [] }) {
    const put = (t, list, max) => { if (list.length > max) throw new Error(`Too many ${t} records (${list.length} > ${max})`); list.forEach((r, i) => this.write(t, i, r)); };
    const L = this.limits;
    put('move', moves, L.moves); put('key', keys, L.keys); put('def', defs, L.defs); put('set', set, L.set); put('prop', props, L.props); put('stage', stages, L.stages); put('spawn', spawns, L.spawns);
    this.x.ff_compile(moves.length, defs.length, props.length, stages.length);
    this.nProps = props.length; this.check();
  }
  reset(seed = 1) { this.x.ff_reset(seed >>> 0); this.check(); }
  start(stage = 0) { this.x.ff_start(stage); this.check(); }
  spawn(def, team, ctrl, x, y, z, yaw = 0) { const i = this.x.ff_spawn(def, team, ctrl, x, y, z, yaw); this.check(); return i; }
  input(i, { mx = 0, my = 0, mz = 0, cx = 0, cy = 0, cz = 0, pressed = 0, held = 0, aim = -1 }) {
    const a = this.t.input, o = i * 9;
    a[o] = mx; a[o + 1] = my; a[o + 2] = mz; a[o + 3] = cx; a[o + 4] = cy; a[o + 5] = cz;
    a[o + 6] = (a[o + 6] | pressed) >>> 0; a[o + 7] = held; a[o + 8] = aim;
  }
  step(n = 1) { const c = this.x.ff_step(n); this.check(); return c; }
  publish() { const c = this.x.ff_publish(); this.check(); return c; }
  /** Drain events raised since the last call. */
  events() {
    const c = this.x.ff_publish(), a = this.t.event, out = new Array(c);
    for (let i = 0; i < c; i++) { const o = i * 12; out[i] = { type: EV_NAME[a[o]], a: a[o + 1], b: a[o + 2], x: a[o + 3], y: a[o + 4], z: a[o + 5], dx: a[o + 6], dy: a[o + 7], dz: a[o + 8], v: a[o + 9], w: a[o + 10], mv: a[o + 11] }; }
    this.x.ff_clear_events();
    return out;
  }
  cmd(op, a = -1, b = -1, x = 0, y = 0, z = 0, k = 0) { const r = this.x.ff_cmd(typeof op === 'string' ? CMD[op] : op, a, b, x, y, z, k); this.check(); return r; }
  scratch(...v) { this.t.scratch.set(v); }
  height(x, z) { return this.x.ff_height(x, z); }
  get dt() { return 1 / this.rules.stepHz; }
  live() { return this.fighters.filter(f => f.active); }
}
