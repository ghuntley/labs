// ?trailer=1: silent, offline, fixed-step capture of the real game.
// window.__film stages a moment, drives it with ordinary player intents and steps one frame at a time.
// Sounds the game would have played are logged with timestamps instead.
import * as S from './state.js';
import { ROOMS, GEO } from './world.js';
import { seeded } from './duel.js';
import { BotCrew, NAMES } from './crew.js';
import * as Cove from './cove.js';
import { STARTER } from './story.js';
import { walkTo, halt } from './motion.js';

const settle = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

export function film({ stage, audio, setScreen, tick, layout, select, refresh, toast, setCrew, set, arena, ui }) {
  let clock = 0, log = [], crew = null, k = 0, onFrame = null;
  const born = new WeakMap();
  const note = (type, o) => log.push({ t: +clock.toFixed(4), type, ...o });
  Object.assign(audio, {
    play: (n, o = {}) => note('sfx', { n, ...o }),
    vary: (b, n, o = {}) => note('sfx', { n: b + (k++ % n), ...o }),
    speak: (text, pitch) => note('say', { text, pitch }),
    music: id => note('music', { id }),
  });
  stage.forceBg = 1.5; stage.bgs.clear();
  const draw = stage.draw.bind(stage);
  let drawing = true;
  stage.draw = () => { if (drawing) draw(); };

  // CSS animations follow the capture clock too.
  function animations() {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, clock); a.pause(); }
      a.currentTime = (clock - born.get(a)) * 1000;
    }
    for (const t of [...document.getElementById('toasts').children]) {
      const left = +t.dataset.until - stage.t;
      if (left < 0) t.remove(); else if (left < 0.4) t.classList.add('out');
    }
  }
  async function step(dt = 1 / 60, show = true) {
    clock += dt; drawing = false;
    onFrame?.(clock, api);
    tick(dt);
    await settle();
    drawing = true;
    if (show) { draw(); animations(); }
    return clock;
  }
  const api = {
    stage, ui, select, toast, walkTo, halt, set,
    get clock() { return clock; }, get log() { return log; }, get crew() { return crew; },
    clearLog() { log = []; },
    each(fn) { onFrame = fn; },
    // hud: keep the inventory bar; otherwise the scene fills the frame.
    async setup({ room = 'docks', flags = [], at, dir = 1, seed = 7, t = 4, hud = false, intro = false, known = STARTER, manual = true } = {}) {
      onFrame = null; stage.camLock = null; arena.rand = seeded(seed + 2); if (crew) crew.world.duels = []; arena.close(); stage.post = null; stage.peers = []; stage.trauma = stage.flash = stage.stop = 0; stage.marker = null; stage.cover = 0;
      stage.rand = seeded(seed); stage.t = t; stage.fwT = 0; stage.peersShown = 1; stage.hidePeers = false; stage.speechK = 1; stage.idle = 0;
      set.manual = manual;
      const s = S.fresh();
      if (!intro) for (const f of ['intro', ...flags]) S.set(s, f);
      s.room = ROOMS.indexOf(room); s.seen = 63;
      for (const i of known) { s.jabs |= 1 << i; s.backs |= 1 << i; }
      document.getElementById('toasts').replaceChildren(); document.body.classList.remove('cine', 'busy', 'dueling');
      document.getElementById('duelbar').hidden = true;
      crew = new BotCrew(seeded(seed + 1), () => clock * 1000); crew.peers.clear(); crew.bottleT = 1e9;
      setCrew(crew);
      stage.filmBar = hud; document.body.classList.toggle('film-bar', hud);
      stage.load(s); setScreen('play'); select(null);
      stage.start(s); stage.fade = 0;
      if (at) { Object.assign(stage.ned, { x: at[0], y: at[1], dir }); halt(stage.ned); }
      refresh(); layout();
      clock = 0; k = 0; await settle(); log = [];
      return api.state();
    },
    act(intent) { stage.act(intent); return settle(); },
    walk(x, y, run) { stage.walk(x, y, run); },
    next() { stage.endLine(); return settle(); },
    choose(id) { const b = [...document.querySelectorAll('#choice-list .choice')].find(q => id === undefined || q.dataset.id === String(id)); b?.click(); return settle(); },
    hover(id) { stage.hover = id; ui.sentence(stage.spots().find(s => s.id === id) || null); },
    cam(x, y, z) { stage.camLock = x == null ? null : { x, y, z, tz: z }; if (stage.camLock) Object.assign(stage.cam, stage.camLock, { liftY: 0, applied: 0 }); },
    peer(look, x, y, dir = 1) {
      const id = 10 + look, p = crew.peer(id, look, { r: ROOMS.indexOf(stage.room), x, y, d: 1, a: 0, p: 5, g: -1, k: 0 });
      Object.assign(p, { bot: false, dueling: true, name: NAMES[look], dir, alpha: 1 });
      setCrew(crew); return p;
    },
    // A cove duel against a staged rival, run by the real referee.
    bout(look = 3) {
      crew.nameOf = p => NAMES[p.look % 8];
      crew.world.players[1].look = look; crew.handlers.change = () => { const d = Cove.duelOf(crew.world, crew.me); if (arena.open) arena.sync(d); else if (d) ui.enterArena(d); };
      crew.send('invite', 2); crew.cmd(2, 'accept', crew.me);
      return arena.d;
    },
    arena,
    step,
    async run(sec, show = false) { for (let i = 0; i < Math.round(sec * 60); i++) await step(1 / 60, show); },
    // Advance, skipping lines, until `fn` holds.
    async until(fn, { skip = true, max = 60 } = {}) {
      for (let i = 0; i < max * 60; i++) {
        if (fn(stage)) return true;
        if (skip && stage.line) stage.endLine();
        if (skip && stage.cardT) stage.cardT.t = stage.cardT.dur;
        await step(1 / 60, false);
      }
      return false;
    },
    state: () => ({ clock, room: stage.room, busy: stage.busy, line: stage.line?.text || null, who: stage.line?.who || null, choosing: !!stage.choosing, duel: stage.duel ? { ned: stage.duel.ned, opp: stage.duel.opp, turn: stage.duel.turn, pending: stage.duel.pending } : null }),
    GEO,
  };
  window.__film = api;
  return api.setup();
}
