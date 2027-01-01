// Deterministic capture stage for ?trailer=1. No clock, network, storage or
// audio device: the caller advances time and every frame is reproducible.
import * as THREE from 'three';
import { T } from './tuning.js';
import { Rally } from './rally.js';
import { View } from './view.js';
import { Overlay } from './overlay.js';
import { Hud, $, show } from './ui.js';
import { Bot } from './bots.js';
import { Sound } from './sound.js';
import { narrate, gateBanner } from './quips.js';
import * as course from './course.js';
import * as sim from './sim.js';
import { U } from './kit.js';

const { Course, rng } = course;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export async function capture(params) {
  await Promise.all([document.fonts.load('700 40px Fredoka'), document.fonts.load('700 16px Nunito')]).catch(() => {});
  document.body.classList.add('capture');
  document.body.dataset.screen = 'play';
  let seedRand = rng(99);
  Math.random = () => seedRand();

  const overlay = new Overlay($('overlay'));
  const view = new View($('scene'), { capture: true, overlay });
  const hud = new Hud();
  view.resize(innerWidth, innerHeight);
  let rally, log = [], clock = 0, camState = null, script = [], quiet = false;

  const onEvent = e => {
    if (!rally) return;
    const me = rally.player;
    if (quiet) return;
    view.onEvent(e);
    if (api.words) narrate(e, me, overlay, seedRand);
    if (e.frog === me && e.type === 'gate' && api.hud) { const g = gateBanner(e); hud.banner(g.small, g.title, g.sub, g.color); }
    if (e.frog === me || (e.frog && Math.abs(e.frog.y - me.y) < 7)) {
      log.push({ t: clock, type: e.type, mine: e.frog === me, kind: e.kind, cause: e.cause, tiles: e.tiles, surface: e.surface, n: e.n, chain: e.chain, mult: e.mult, dir: e.dir, dx: e.frog ? e.frog.x - me.x : 0, item: e.item?.kind, tall: !!e.item?.tall });
    }
  };

  // Camera rigs. Each receives offsets in tiles relative to the hero.
  function rig(name, o = {}) {
    camState = { name, o, t: 0, pos: null, look: null };
    if (name === 'play') { view.cam.mode = 'play'; view.cam.custom = null; view.cam.zoom = o.zoom ?? 1; view.lookAhead = o.ahead ?? 0; view.snapCam = true; return; }
    view.cam.mode = 'custom';
    view.cam.custom = (C, v, dt, me) => {
      const s = camState; s.t += dt;
      const target = o.target === 'fixed' ? V(...o.at) : V(me.x, (o.followH ?? 0.5) * (me.h || 0) + 0.4, -me.y);
      if (o.target === 'pack') { let x = 0, y = 0; for (const f of rally.world.frogs) { x += f.x; y += f.y; } const n = rally.world.frogs.length; target.set(x / n, 0.4, -y / n); }
      const k = o.k ?? 6;
      if (!s.look) s.look = target.clone(); else s.look.lerp(target, 1 - Math.exp(-k * dt));
      const u = o.dur ? Math.min(1, s.t / o.dur) : 0;
      const e = o.linear ? u : u * u * (3 - 2 * u);
      const L = (a, b, d) => { a ??= d; b ??= a; return a + (b - a) * e; };
      const yaw = L(o.yaw, o.yaw2, 0.5), pitch = L(o.pitch, o.pitch2, 0.35), dist = L(o.dist, o.dist2, 8);
      C.fov = L(o.fov, o.fov2, 45);
      const look = s.look.clone().add(V(L(o.lx, o.lx2, 0), L(o.ly, o.ly2, 0), -L(o.ahead, o.ahead2, 0)));
      C.position.set(look.x + Math.sin(yaw) * Math.cos(pitch) * dist, Math.max(0.25, look.y + Math.sin(pitch) * dist), look.z + Math.cos(yaw) * Math.cos(pitch) * dist);
      C.up.set(0, 1, 0);
      C.lookAt(look);
      if (o.roll || o.roll2) C.rotateZ(L(o.roll, o.roll2, 0));
      v.cam.ahead = o.range ?? 40; v.cam.behind = o.behind ?? 16;
      v.cam.x = look.x; v.cam.row = -look.z; v.cx = look.x; v.halfSpan = 30;
      v.scene.fog.near = o.fogNear ?? dist + 14; v.scene.fog.far = o.fogFar ?? dist + 60;
    };
  }

  function advance(dt, draw) {
    // Scripts fire at scene-relative times.
    const n = Math.max(1, Math.round(dt / T.stepSec));
    const h = dt / n;
    if (dt > 0) for (let i = 0; i < n; i++) {
      for (const s of script) if (!s.done && rally.time >= s.at) { s.done = true; s.fn(api, rally.player, rally); }
      rally.step(h);
    }
    clock += api.frameDt ?? dt;
    if (draw) {
      view.noRender = draw === 'lite';
      view.draw(dt);
      view.noRender = false;
      if (api.hud) { hud.update(rally, dt); syncAnims(api.frameDt ?? dt); }
    }
  }
  // CSS animations follow capture time, not the wall clock.
  const born = new WeakMap();
  let animClock = 0;
  function syncAnims(dt) {
    animClock += dt * 1000;
    for (const a of document.getAnimations()) {
      if (!born.has(a)) { born.set(a, animClock); a.pause(); }
      a.currentTime = animClock - born.get(a);
    }
  }

  const api = {
    words: true, hud: false, frameDt: null,
    get rally() { return rally; }, get view() { return view; }, get me() { return rally.player; }, overlay, hudApi: hud, T,
    course: seed => new Course(seed),
    lib: { course, sim, Bot, THREE },
    reset({ seed = 7, row = 0, x = 0, t = 30, bots = 3, auto = true, skin = 0, heron = false, hud: showHud = false, words = true, tags = true, names, spread, skill = 0.9, god = false, score = 0, rand = 1 } = {}) {
      seedRand = rng(rand * 7919 + seed);
      view.rand = rng(rand + 5); view.fx.rand = view.rand;
      view.time = 10 + rand; U.uTime.value = view.time;
      rally = null; script = []; log = []; clock = 0; view.poseHook = null; view.hideHeron = !heron;
      const r0 = new Course(seed).safeAfter(row);
      rally = new Rally({ seed, t, row: r0, skin, bots: 0, autopilot: auto, heron, onEvent });
      rally.botTarget = 0;
      const me = rally.player;
      me.place(rally.course.freeCol(r0, x), r0);
      me.endless = true; me.godMode = god;
      if (score) { me.add('distance', score); }
      if (rally.pilot) { rally.pilot.skill = skill; rally.pilot.react = 0.16; rally.pilot.leapLove = 0.6; rally.pilot.wait = 0.05; }
      api.words = words; api.hud = showHud;
      const cols = spread ?? [[-2, 0], [2, 0], [-3.5, -1], [3.5, -1], [-1, -2], [1, -2], [4, 1]];
      for (let i = 0; i < bots; i++) api.addRival({ dx: cols[i % cols.length][0], dr: cols[i % cols.length][1], i, name: names?.[i] });
      show('hud', showHud);
      document.body.classList.toggle('nohud', !showHud);
      hud.reset(0); hud.shown = me.score; $('score').textContent = me.score.toLocaleString('en-US');
      overlay.showTags = tags; overlay.enabled = true;
      view.attach(rally); view.snapBuilt = false; view.look = null;
      rig('play');
      return api.state();
    },
    addRival({ dx = 2, dr = 0, i = rally.bots.length, name, skin, skill = 0.85, still = false, react = 0.2 }) {
      const me = rally.player;
      let row = Math.max(0, me.row + dr);
      const lane = rally.course.row(row);
      if (lane.type !== 'grass') row = me.row;
      const x = rally.course.freeCol(row, Math.max(-5, Math.min(5, Math.round(me.x + dx))));
      const names = ['Pockets', 'Gribbit', 'Waffles', 'Sir Hopsalot', 'Dot', 'Mungo', 'Bramble'];
      const f = rally.world.add({ x, row, bot: true, heron: false, name: name ?? names[i % 7], skin: skin ?? [1, 2, 3, 4, 5, 6, 9][i % 7], id: `b${i}` });
      f.endless = true;
      const b = new Bot(f, { seed: 100 + i * 31 + row, skill, nerve: 0.7 });
      b.careful = true; b.react = react; b.lane = x; b.wait = still ? 1e9 : 0.05 + i * 0.07; b.leapLove = 0.4;
      if (still) b.update = () => {};
      rally.bots.push(b);
      return f;
    },
    camera(name, o) { rig(name, o); return api; },
    at(t, fn) { script.push({ at: rally.time + t, fn, done: false }); return api; },
    hop(d = 'up') { rally.player.hop(d); },
    leap(n = 3, d = 'up') { const f = rally.player; f.spring = 3; f.leapCool = 0; return f.leapNow(d, n); },
    charge(d = 'up') { const f = rally.player; f.spring = 3; f.leapCool = 0; f.leapDown(); f.aim = d; f.face = d; },
    release() { rally.player.leapUp(); },
    tongue() { rally.player.tongueDown(); },
    auto(on) { if (on && !rally.pilot) { rally.pilot = new Bot(rally.player, { seed: 5, skill: 0.95, nerve: 0.8 }); rally.pilot.careful = true; rally.pilot.react = 0.16; rally.pilot.leapLove = 0.6; rally.pilot.wait = 0; } if (!on) { rally.pilot = null; if (rally.player.state === 'charge') rally.player.state = 'idle'; } },
    // Run ahead without drawing (events suppressed), or with drawing for warm-up.
    skip(sec) { quiet = true; const n = Math.round(sec / T.stepSec); for (let i = 0; i < n; i++) { for (const s of script) if (!s.done && rally.time >= s.at) { s.done = true; s.fn(api, rally.player, rally); } rally.step(T.stepSec); } quiet = false; if (camState) camState.look = null; view.snapCam = true; for (const r of view.rigs.values()) r.rig.resetScarf(); },
    warm(sec, fps = 20) { const n = Math.round(sec * fps); for (let i = 0; i < n; i++) advance(1 / fps, i === n - 1 ? true : 'lite'); log = []; clock = 0; },
    step(dt = 1 / 60, frameDt) { api.frameDt = frameDt ?? null; advance(dt, true); api.frameDt = null; return api.state(); },
    render() { view.draw(0); },
    events() { return log; },
    state() {
      const f = rally.player;
      return { time: rally.time, t: rally.world.t, x: f.x, row: f.row, y: f.y, h: f.h, state: f.state, score: f.score, kind: f.move?.kind ?? null, rivals: rally.bots.map(b => ({ x: b.f.x, y: b.f.y, state: b.f.state })) };
    },
    // Render the game's own synth offline for a list of logged events.
    async audio({ seconds, events = [], music = [], rate = 48000 }) {
      const ctx = new OfflineAudioContext(2, Math.ceil(seconds * rate), rate);
      const snd = new Sound();
      snd.vol = { music: 0.8, sfx: 1 };
      snd.attach(ctx, ctx.destination, { manual: true, rand: rng(4) });
      const S = snd.synth;
      snd.music.stop();
      for (const m of music) {
        S.when = m.at; snd.music.playing = false; snd.music.level = m.level ?? 2; snd.music.start(m.song ?? 0); snd.music.next = m.at; snd.music.i = m.i ?? 0;
        snd.music.pump(m.until);
      }
      S.when = null;
      const fake = { x: 0, y: 0 };
      for (const e of events) {
        S.when = Math.max(0, e.t);
        if (e.sfx) { snd.play(e.sfx, e.o ?? {}, 0); continue; }
        const frog = e.mine ? fake : { x: e.dx, y: 0 };
        snd.event({ ...e, frog, item: e.item ? { kind: e.item, tall: e.tall } : null }, fake);
      }
      const buf = await ctx.startRendering();
      return encodeWav(buf);
    },
  };
  window.__TRAILER__ = api;
  api.reset({ seed: Number(params.get('seed')) || 7, row: Number(params.get('row')) || 0 });
  api.step(1 / 60);
  document.body.dataset.ready = '1';
}

function encodeWav(buf) {
  const n = buf.length, ch = buf.numberOfChannels, out = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const str = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, ch, true);
  out.setUint32(24, buf.sampleRate, true); out.setUint32(28, buf.sampleRate * ch * 2, true); out.setUint16(32, ch * 2, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * ch * 2, true);
  const data = [...Array(ch)].map((_, c) => buf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { out.setInt16(o, Math.max(-1, Math.min(1, data[c][i])) * 32767, true); o += 2; }
  const bytes = new Uint8Array(out.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
