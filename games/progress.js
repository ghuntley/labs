// Synchronous solo state. No SDK dependency, network or storage enumeration.
export const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
};
export function read(key) {
  try { return JSON.parse(storage.get(key)); } catch { return null; }
}
export const count = (n, max, min = 0) => Number.isSafeInteger(n) && n >= min && n <= max;
const object = d => d !== null && typeof d === 'object' && !Array.isArray(d);
const owns = (d, k) => Object.prototype.hasOwnProperty.call(d, k);
export const exact = (d, ...keys) => object(d) && Object.keys(d).length === keys.length && keys.every(k => owns(d, k));
const songs = ['stomp', 'tamworth', 'bondi'];
const record = r => exact(r, 'score', 'stars') && count(r.score, 100_000) && count(r.stars, 5, 1);

export const railLimit = 256;
const lengths = { straight: 40, curve: 50, bend: 60 };
const rail = d => exact(d, 'best', 'pipe', 'wax', 'runway', 'extensions') && count(d.pipe, 100_000_000) &&
  typeof d.wax === 'boolean' && typeof d.runway === 'boolean' && Array.isArray(d.extensions) &&
  d.extensions.every(id => typeof id === 'string' && owns(lengths, id)) &&
  count(d.best, d.extensions.reduce((ft, id) => ft + lengths[id], 120));
const levels = (upgrades, limits) => exact(upgrades, ...Object.keys(limits)) &&
  Object.entries(limits).every(([id, max]) => count(upgrades[id], max));
const upgrades = (old, defaults) => Object.fromEntries(Object.keys(defaults).map(id => [id, old?.[id] ?? 0]));

const classicRide = d => exact(d, 'bestMs', 'bestScore', 'runs') && count(d.bestMs, 600_000) &&
  count(d.bestScore, 20_000_000) && count(d.runs, 1_000_000);

// Mirror auto slots in services/realtime/registry.mjs. Only these named keys are
// legacy inputs. Never edit them, even on cloud restore or intentional reset.
export const formats = {
  bunyip: {
    initial: { score: 0, depth: 0 },
    valid: d => exact(d, 'score', 'depth') && count(d.score, 20_000_000) && count(d.depth, 1_000),
    legacy() {
      const score = read('bunyip.best'), depth = read('bunyip.depth');
      if (score !== null || depth !== null) return { score: score ?? 0, depth: depth ?? 0 };
    },
  },
  'decks-please': {
    initial: { unlocked: 51, completed: false, bestCarry: 0, bestStreak: 0, reviewed: 0, wired: 0, citations: 0 },
    valid: d => exact(d, 'unlocked', 'completed', 'bestCarry', 'bestStreak', 'reviewed', 'wired', 'citations') &&
      count(d.unlocked, 55, 51) && typeof d.completed === 'boolean' && (!d.completed || d.unlocked === 55) &&
      count(d.bestCarry, 20_000) && d.bestCarry % 250 === 0 && count(d.bestStreak, 999_999) &&
      count(d.reviewed, 1e9) && count(d.wired, d.reviewed) && count(d.citations, d.reviewed),
    describe: d => `Week ${d.unlocked}${d.completed ? ' cleared' : ''} · $${d.bestCarry} best ledger · ` +
      `${d.bestStreak} endless streak · ${d.reviewed} reviewed · ${d.wired} wired · ${d.citations} citations`,
    legacy: () => null,
  },
  'doof-screen': {
    initial: { best: 0, streak: 0, credits: 0, upgrades: { pole: 0, panels: 0, tape: 0, bank: 0 } },
    valid: d => exact(d, 'best', 'streak', 'credits', 'upgrades') && count(d.best, 150_000) &&
      count(d.streak, 30) && count(d.credits, 1_000_000) && levels(d.upgrades, { pole: 3, panels: 3, tape: 3, bank: 3 }),
    describe: d => `${d.best} hype · ${d.streak} streak · ${d.credits} credits · Pole ${d.upgrades.pole} / ` +
      `Panels ${d.upgrades.panels} / Tape ${d.upgrades.tape} / Bank ${d.upgrades.bank}`,
    legacy: () => null,
  },
  esky: {
    initial: { score: 0, wave: 0 },
    valid: d => exact(d, 'score', 'wave') && count(d.score, 20_000_000) && d.score % 5 === 0 && count(d.wave, 200, 1),
    legacy: () => read('esky.best'),
  },
  'grind-the-rail': {
    initial: { best: 0, pipe: 40, wax: false, runway: false, extensions: [] },
    valid: d => rail(d) && d.extensions.length <= railLimit,
    // Pre-SDK workshops had no limit. Keep those playable, never slice them into a different rail.
    localOnly: d => rail(d) && d.extensions.length > railLimit,
    legacy() {
      const old = read('grind-the-rail:v1');
      if (!object(old)) return;
      if (!storage.get('grind-the-rail:audio')) storage.set('grind-the-rail:audio', JSON.stringify(!!old.muted));
      const { best = 0, pipe = 40, wax = false, runway = false, extensions = [] } = old;
      return { best, pipe, wax, runway, extensions };
    },
  },
  hydroplane: {
    initial: { stage: 1, cash: 0, owned: 5, engine: 0, nitro: 0, aero: 0, distance: 0, score: 0, crossings: 0 },
    valid: d => exact(d, 'stage', 'cash', 'owned', 'engine', 'nitro', 'aero', 'distance', 'score', 'crossings') &&
      count(d.stage, 100_000, 1) && count(d.cash, 1_000_000_000) && count(d.owned, 2047) && (d.owned & 5) === 5 &&
      count(d.engine, 5) && count(d.nitro, 5) && count(d.aero, 5) && count(d.distance, 1_000_000) &&
      count(d.score, 20_000_000) && count(d.crossings, 11),
    describe: d => `Stage ${d.stage} · $${d.cash} · ${d.owned.toString(2).split('1').length - 1}/11 cars · ` +
      `Engine ${d.engine} / Nitro ${d.nitro} / Aero ${d.aero} · ${d.distance} m · ${d.score} pts · ${d.crossings}/11 showdown`,
    legacy: () => null,
  },
  ibis: {
    initial: { score: 0 },
    valid: d => exact(d, 'score') && count(d.score, 1_000_000),
    legacy: () => ({ score: read('ibis.best') }),
  },
  sniper: {
    initial: { bestScore: 0, longestShot: 0, bestStreak: 0, totalKills: 0 },
    valid: d => exact(d, 'bestScore', 'longestShot', 'bestStreak', 'totalKills') &&
      count(d.bestScore, 20_000_000) && count(d.longestShot, 400) && count(d.bestStreak, 999) &&
      count(d.totalKills, 1_000_000_000),
    legacy: () => null,
  },
  rambo: {
    initial: { bestStreak: 0, bestScore: 0, totalKills: 0, totalGibs: 0, pvpKills: 0, weapon: 0 },
    valid: d => exact(d, 'bestStreak', 'bestScore', 'totalKills', 'totalGibs', 'pvpKills', 'weapon') &&
      count(d.bestStreak, 999) && count(d.bestScore, 9_999_999) && count(d.totalKills, 1_000_000_000) &&
      count(d.totalGibs, 1_000_000_000) && count(d.pvpKills, 1_000_000_000) && count(d.weapon, 2),
    legacy: () => null,
  },
  roo: {
    initial: { unlocked: 1 },
    valid: d => exact(d, 'unlocked') && count(d.unlocked, 5, 1),
    legacy: () => ({ unlocked: read('roo.unlocked') }),
  },
  railwing: {
    initial: { best: 0, chain: 0 },
    valid: d => exact(d, 'best', 'chain') && count(d.best, Number.MAX_SAFE_INTEGER) && count(d.chain, 1_000_000),
    describe: d => `${d.best} points · ${d.chain} clean passes`,
    legacy: () => null,
  },
  skyspine: {
    initial: { bestDistance: 0, bestScore: 0, runs: 0, classic: null },
    version: d => classicRide(d) ? 1 : 2,
    valid: d => classicRide(d) || (exact(d, 'bestDistance', 'bestScore', 'runs', 'classic') &&
      count(d.bestDistance, Number.MAX_SAFE_INTEGER) && count(d.bestScore, Number.MAX_SAFE_INTEGER) &&
      count(d.runs, 1_000_000) && (d.classic === null || classicRide(d.classic))),
    describe: d => `${d.runs} runs · ` + (classicRide(d) ? `Classic: ${d.bestMs / 1000} s · ${d.bestScore} pts` :
      `${d.bestDistance} m · ${d.bestScore} pts` + (d.classic ? ` · Classic: ${d.classic.bestMs / 1000} s · ${d.classic.bestScore} pts` : '')),
    legacy: () => null,
  },
  skycat: {
    initial: { bestScore: 0, bestCombo: 0, bucks: 200, runs: 0, pityCounter: 0, canopyIdx: 0,
      upgrades: { harness: 0, canopy: 0, magnet: 0, plush: 0 }, consumables: { catnip: 0 } },
    valid: d => exact(d, 'bestScore', 'bestCombo', 'bucks', 'runs', 'pityCounter', 'canopyIdx', 'upgrades', 'consumables') &&
      count(d.bestScore, 1_000_000_000) && count(d.bestCombo, 1_000_000_000) && count(d.bucks, 10_000_000_000) &&
      count(d.runs, 1_000_000) && count(d.pityCounter, 6) && count(d.canopyIdx, 3) &&
      levels(d.upgrades, { harness: 4, canopy: 4, magnet: 4, plush: 3 }) && levels(d.consumables, { catnip: 9 }),
    legacy() {
      const old = read('skycat_save_v1');
      if (!object(old)) return;
      const { bestScore = 0, bestCombo = 0, bucks = 200, runs = 0, pityCounter = 0, canopyIdx = 0 } = old;
      return { bestScore, bestCombo, bucks, runs, pityCounter, canopyIdx,
        upgrades: upgrades(old.upgrades, this.initial.upgrades), consumables: { catnip: old.consumables?.catnip ?? 0 } };
    },
  },
  surf: {
    initial: { demo64: 0 },
    valid: d => exact(d, 'demo64') && count(d.demo64, 1_000_000),
    legacy: () => ({ demo64: read('surf:best:demo:v1:64') }),
  },
  thongs: {
    initial: {},
    valid: d => object(d) && Object.keys(d).length > 0 && Object.keys(d).every(id => songs.includes(id) && record(d[id])),
    legacy() {
      const old = read('thongs.best');
      return Object.fromEntries(songs.filter(id => record(old?.[id])).map(id => [id, old[id]]));
    },
  },
  'trash-panda': {
    initial: { best: 0, night: 1, total: 0, caps: 0, upgrades: { paws: 0, pouch: 0, claws: 0, cans: 0, fur: 0 } },
    valid: d => exact(d, 'best', 'night', 'total', 'caps', 'upgrades') && count(d.best, 40_000) &&
      count(d.night, 100_000, 1) && count(d.total, 10_000_000) && count(d.caps, 50_000_000) &&
      levels(d.upgrades, { paws: 3, pouch: 4, claws: 3, cans: 3, fur: 3 }),
    legacy() {
      const old = read('trash-panda:v1');
      if (!object(old)) return;
      const { best = 0, night = 1, total = 0, caps = 0, muted, music, sfx } = old;
      if (!storage.get('trash-panda:audio')) storage.set('trash-panda:audio', JSON.stringify({ muted, music, sfx }));
      return { best, night, total, caps, upgrades: upgrades(old.upgrades, this.initial.upgrades) };
    },
  },
  ute: {
    initial: { metres: 0 },
    valid: d => exact(d, 'metres') && count(d.metres, 1_000_000),
    legacy() {
      const km = read('ute.best');
      if (Number.isFinite(km) && km >= 0) return { metres: Math.round(km * 1000) };
    },
  },
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const guarded = v => v.status === 'conflict' || v.status === 'blocked';

export function createProgress(game, format = formats[game]) {
  const { initial, valid, version = () => 1 } = format;
  // This small local mirror doubles as the import marker. If the SDK itself
  // fails to load, an improved offline record can only replace its original
  // revision, never a later edit, another owner's slot or a tombstone.
  const key = `labs.${game}.auto-v1`;
  const mirror = read(key);
  const seed = mirror ? mirror.data : format.legacy();
  const localOnly = !!format.localOnly?.(seed);
  const accepts = localOnly ? format.localOnly : valid;
  let data = accepts(seed) ? seed : null;
  const base = typeof mirror?.rev === 'string' ? mirror.rev : 'local:0';
  let rev = base;
  let dirty = !localOnly && (mirror ? mirror.dirty === true && (data !== null || mirror.data === null) : !!data);
  let panel, saves, view, run, apply, writing = false, playing = false;
  const remember = () => storage.set(key, JSON.stringify({ data, rev: view && !view.durable ? base : rev, dirty }));
  // The revision follows the snapshot in use, not an incoming notification.
  // Serialise our own edits (e.g. a deposit followed immediately by an unlock)
  // and coalesce newer snapshots without rebasing over someone else's edit.
  async function commit(ifRev) {
    for (;;) {
      const saving = data;
      const next = saving === null ? await saves.delete('auto', { ifRev })
        : await saves.save('auto', { schemaVersion: version(saving), data: saving }, { ifRev });
      if (guarded(next) || !same(next.data, saving)) return next;
      rev = ifRev = next.rev;
      if (saving === data) dirty = false;
      if (next.durable) remember();
      if (saving === data) return next;
    }
  }
  function checkpoint(value) {
    if (!accepts(value) || same(data ?? initial, value)) return;
    // The game can keep mutating its wallet/inventory during an IDB write.
    // Checkpoints are validated JSON. Older WebViews can still keep a local
    // mirror even if the SDK's structuredClone/IndexedDB path is unavailable.
    data = typeof structuredClone === 'function' ? structuredClone(value) : JSON.parse(JSON.stringify(value));
    if (panel && (guarded(view) || view.rev !== rev)) {
      if (!writing) panel.problem({ code: guarded(view) ? view.status : 'local_changed' });
      return;
    }
    dirty = !localOnly && (!view?.enabled || view.durable);
    remember();
    if (!panel || writing) return;
    writing = true;
    commit(rev).catch(panel.problem).finally(() => {
      writing = false;
      if (!playing) saves.load('auto').then(receive).catch(panel.problem);
    });
  }

  function receive(next) {
    view = next;
    panel?.update(next);
    if (playing || writing || next.status === 'blocked') return;
    const changed = !same(data, next.data) || (next.data === null && rev !== next.rev && !next.untouched);
    data = next.data;
    rev = next.rev;
    dirty = false;
    if (next.durable) remember();
    if (changed) apply(data ?? initial, data === null);
  }
  async function refresh() {
    const local = await saves.load('auto');
    receive(local);
    if (local.enabled) await saves.sync();
  }
  function menu() {
    playing = false;
    run = null;
    if (!panel) return;
    if (view) receive(view);
    refresh().catch(panel.problem);
  }
  async function attach(options) {
    const [{ createLabs }, { mountPanel }] = await Promise.all([import('/sdk/labs.js'), import('./labs-panel.js')]);
    const client = createLabs({ game, slots: { auto: (schema, d) => valid(d) && schema === version(d) } });
    window.addEventListener('pagehide', e => { if (!e.persisted) client.close(); });
    saves = client.saves;
    let local = await saves.load('auto');
    // A legacy import requires an untouched slot. A fallback edit instead
    // has an exact base revision. Don't expose cloud consent until committed.
    const importable = dirty && (mirror ? rev === local.rev : local.untouched);
    const memoryOnly = !local.durable && local.untouched && data;
    if (!guarded(local) && (importable || memoryOnly)) {
      try {
        local = await commit(local.rev);
      } catch (err) {
        if (err.code !== 'local_changed') throw err;
        local = await saves.load('auto');
      }
    }
    panel = mountPanel({ ...options, client, refresh, reset(next) {
      // A deliberate reset must also survive a memory-only SDK session.
      if (!next.durable) storage.set(key, JSON.stringify({ data: null, rev: base, dirty: false }));
    } });
    saves.onChange(receive);
    receive(local);
    // Games with rooms or multiple concurrent boards share this lazy client.
    options.ready?.(client, panel);
    if (local.enabled && !playing) saves.sync().catch(panel.problem);
  }
  return {
    get data() { return data ?? initial; },
    localOnly,
    checkpoint,
    // Also defer applying downloads while assembling a part or editing a workshop.
    hold() { playing = true; run = null; },
    requestReset() {
      if (panel) return panel.requestReset();
      // SDK unavailable or still loading. Record a confirmed deletion, never
      // a fresh default workshop that could silently replace a remote save.
      const question = localOnly ? 'Reset this local-only workshop to start a new rail with sync available?'
        : 'Reset progress here and, if sync is enabled, on linked devices? Rank is not affected.';
      if (!confirm(question)) return;
      data = null;
      dirty = !localOnly;
      remember();
      apply(initial, true);
    },
    mount(options) {
      apply = options.apply;
      if (localOnly) { remember(); return; }
      // Registered after the game's own first frame. Failure never gates play.
      requestAnimationFrame(() => attach(options).catch(() => {
        for (const host of options.hosts) {
          const note = document.createElement('small');
          note.className = 'labs-offline';
          note.textContent = ' Offline · local play';
          host.after(note);
        }
      }));
    },
    menu,
    start(board) {
      playing = true;
      run = { publish: panel?.begin(board) };
    },
    finish(score, improved) {
      if (!run) return;
      const finished = run;
      run = null;
      if (improved) checkpoint(improved);
      // Deliberately not part of the checkpoint path. No score outbox.
      if (score != null) finished.publish?.(score);
    },
  };
}

// Pause on BFCache entry as well as tab switches; resume by game gesture.
export function lifecycle(suspend, resetClock) {
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', resetClock);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resetClock());
}
