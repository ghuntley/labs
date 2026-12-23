// Synchronous solo state. No SDK dependency, network or storage enumeration.
export const storage = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
};
function read(key) {
  try { return JSON.parse(storage.get(key)); } catch { return null; }
}
const count = (n, max, min = 0) => Number.isSafeInteger(n) && n >= min && n <= max;
const object = d => d !== null && typeof d === 'object' && !Array.isArray(d);
const exact = (d, ...keys) => object(d) && Object.keys(d).length === keys.length && keys.every(k => Object.hasOwn(d, k));
const songs = ['stomp', 'tamworth', 'bondi'];
const record = r => exact(r, 'score', 'stars') && count(r.score, 100_000) && count(r.stars, 5, 1);

// Mirror auto/1 in services/realtime/registry.mjs. Only these named keys are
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
  esky: {
    initial: { score: 0, wave: 0 },
    valid: d => exact(d, 'score', 'wave') && count(d.score, 20_000_000) && d.score % 5 === 0 && count(d.wave, 200, 1),
    legacy: () => read('esky.best'),
  },
  ibis: {
    initial: { score: 0 },
    valid: d => exact(d, 'score') && count(d.score, 1_000_000),
    legacy: () => ({ score: read('ibis.best') }),
  },
  roo: {
    initial: { unlocked: 1 },
    valid: d => exact(d, 'unlocked') && count(d.unlocked, 5, 1),
    legacy: () => ({ unlocked: read('roo.unlocked') }),
  },
  thongs: {
    initial: {},
    valid: d => object(d) && Object.keys(d).length > 0 && Object.keys(d).every(id => songs.includes(id) && record(d[id])),
    legacy() {
      const old = read('thongs.best');
      return Object.fromEntries(songs.filter(id => record(old?.[id])).map(id => [id, old[id]]));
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
  const { initial, valid, legacy } = format;
  // This small local mirror doubles as the import marker. If the SDK itself
  // fails to load, an improved offline record can only replace its original
  // revision, never a later edit, another owner's slot or a tombstone.
  const key = `labs.${game}.auto-v1`;
  const mirror = read(key);
  const seed = mirror ? mirror.data : legacy();
  let data = valid(seed) ? seed : null;
  const base = typeof mirror?.rev === 'string' ? mirror.rev : 'local:0';
  let rev = base;
  let dirty = !!data && (!mirror || mirror.dirty === true);
  let panel, saves, view, run, apply, writing = false, playing = false;
  const remember = () => storage.set(key, JSON.stringify({ data, rev: view && !view.durable ? base : rev, dirty }));
  const put = (value, ifRev) => saves.save('auto', { schemaVersion: 1, data: value }, { ifRev });

  function receive(next) {
    view = next;
    panel?.update(next);
    if (playing || writing || next.status === 'blocked') return;
    const changed = !same(data, next.data);
    data = next.data;
    rev = next.rev;
    dirty = false;
    if (next.durable) remember();
    if (changed) apply(data ?? initial);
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
    const client = createLabs({ game, slots: { auto: (schema, d) => schema === 1 && valid(d) } });
    window.addEventListener('pagehide', e => { if (!e.persisted) client.close(); });
    saves = client.saves;
    apply = options.apply;
    let local = await saves.load('auto');
    // A legacy import requires an untouched slot. A fallback edit instead
    // has an exact base revision. Don't expose cloud consent until committed.
    const importable = dirty && (mirror ? rev === local.rev : local.untouched);
    const memoryOnly = !local.durable && local.untouched && data;
    if (!guarded(local) && (importable || memoryOnly)) {
      try {
        const importing = data;
        local = await put(importing, local.rev);
        // A fast first run may have improved the local copy during migration.
        if (importing !== data && same(local.data, importing)) local = await put(data, local.rev);
        if (same(local.data, data)) {
          rev = local.rev;
          if (run) run.rev = rev;
          dirty = false;
          if (local.durable) remember();
        }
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
    if (local.enabled && !playing) saves.sync().catch(panel.problem);
  }
  return {
    get data() { return data ?? initial; },
    mount(options) {
      // Registered after the game's own first frame. Failure never gates play.
      requestAnimationFrame(() => attach(options).catch(() => {
        for (const host of options.hosts) {
          const note = document.createElement('small');
          note.textContent = ' Offline · local play';
          host.after(note);
        }
      }));
    },
    menu,
    start(board) {
      playing = true;
      run = { rev, publish: panel?.begin(board) };
    },
    finish(score, improved) {
      if (!run) return;
      const finished = run;
      run = null;
      if (improved && valid(improved) && !same(data, improved)) {
        data = improved;
        if (!panel || (!guarded(view) && finished.rev === view.rev)) {
          // Also cover an immediate unload before IndexedDB finishes. Never
          // persist an outbox on behalf of an unrecognised memory-only owner.
          dirty = !view?.enabled || view.durable;
          remember();
        }
        if (panel && !guarded(view)) {
          writing = true;
          put(data, finished.rev).catch(panel.problem).finally(() => {
            writing = false;
            if (!playing) saves.load('auto').then(receive).catch(panel.problem);
          });
        }
      }
      // Deliberately not part of the checkpoint path. No score outbox.
      finished.publish?.(score);
    },
  };
}

// Pause on BFCache entry as well as tab switches; resume by game gesture.
export function lifecycle(suspend, resetClock) {
  addEventListener('pagehide', suspend);
  addEventListener('pageshow', resetClock);
  document.addEventListener('visibilitychange', () => document.hidden ? suspend() : resetClock());
}
