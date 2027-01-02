// Deterministic capture hook, loaded only with ?trailer=1.
// No wall clock, audio device or network: the caller advances frames by hand.
import * as THREE from './gfx/three.js';
import { Game, NO_INPUT, loadSite, chapterOf, castOf, nameOf } from './game.js';
import { ABIL } from './data.js';
import { packHero, peerColor, QUARRY } from './net.js';
import * as R from './rules.js';
import { autoplay } from './trials.js';
import { Synth, fightCues, trialCues } from './audio.js';
import { Voices } from './voice.js';
import { CHAPTERS } from '../story/index.js';
import { rng, lerp } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const lines = (b, out = []) => { for (const n of b || []) { if (n.w) out.push(n); lines(n.ok, out); lines(n.no, out); for (const c of n.c || []) { lines(c.ok, out); lines(c.no, out); } } return out; };
const book = [];
async function findLine(text) {
  if (!book.length) for (const ch of CHAPTERS) for (const id of ch.sites) for (const sp of (await loadSite(id)).spots) for (const l of lines(sp.body)) book.push({ l, ch: ch.id, site: id, spot: sp.id, def: sp });
  return book.find(q => q.l.t.includes(text)) || null;
}

function subject(v, g, on) {
  if (v.st?.cart) return v.st.cart.position;
  if (v.st?.mount) return v.st.mount.root.getWorldPosition(V(0, 0, 0));
  if (on === 'arena') return g.L.arena;
  const list = g.fight ? g.fight.units : g.actors;
  return (on && (list.find(a => a.id === on && !a.hidden) || list.find(a => a.u?.side === (on === 'foe' ? 1 : 0)))) || g.p;
}
// Camera moves around an actor, the arena or a fixed point.
export function shot(o = {}) {
  let t = 0, base = null, anchor = null;
  return (v, g, dt) => {
    t += dt; const u = Math.min(1, t / (o.dur || 3)), e = o.linear ? u : u * u * (3 - 2 * u), L = (k, d) => (Array.isArray(o[k]) ? lerp(o[k][0], o[k][1], e) : o[k] ?? d);
    const p = subject(v, g, o.on);
    if (base === null) base = o.yaw ?? (o.abs || v.st?.cart || o.on === 'arena' ? 0 : p.yaw || 0);
    if (!anchor || !o.fixed) anchor = V(p.x, p.y || 0, p.z);
    if (o.at) anchor = V(...o.at);
    const a = base + L('a', 0), d = L('d', 5), h = L('h', 1.5), side = L('side', 0);
    const pos = o.pos ? V(...o.pos[0]).lerp(V(...(o.pos[1] || o.pos[0])), e) : V(anchor.x + Math.sin(a) * d + Math.cos(a) * side, anchor.y + h, anchor.z + Math.cos(a) * d - Math.sin(a) * side);
    const look = Array.isArray(o.look?.[0]) ? V(...o.look[0]).lerp(V(...o.look[1]), e) : o.look ? V(...o.look) : V(anchor.x, anchor.y + L('ly', 1.3), anchor.z);
    if (o.ahead) look.add(V(Math.sin(base) * o.ahead, 0, Math.cos(base) * o.ahead));
    return { pos, look, fov: L('fov', 45), dof: o.dof ?? 0.3, dofR: o.dofR ?? 0.4, focus: o.focus || 0, roll: L('roll', 0), k: o.k || 1000 };
  };
}

export async function installTrailer({ view, hud }) {
  const $ = id => document.getElementById(id);
  let g = null, log = [], clock = 0, acc = 0, showHud = false, say = null, ch = '';
  const voices = new Voices();
  view.R.fixed = Math.min(2, devicePixelRatio || 1); view.resize(innerWidth, innerHeight, 1);
  const style = document.createElement('style'); style.textContent = '#hud *{transition:none!important;animation:none!important} #talkbar,#tr:not(.live),#tools button,#hint,#notes{display:none!important} body:not([data-asking="1"]) #talkbox{grid-template-columns:1fr;text-align:center}'; document.head.append(style);
  view.onCue = c => log.push({ t: clock, n: c, v: 0.6, r: 1 });
  const [wilds, bonds] = await Promise.all([loadSite('wilds'), loadSite('camp')]);
  const settle = async () => { await view.pending; for (let i = 0; i < 400 && view.loading.size; i++) await new Promise(r => setTimeout(r, 25)); };
  const input = h => {
    if (api.script) return api.script(g, h, clock) || NO_INPUT;
    const tr = g.trial?.tr;
    return tr && !tr.board && !tr.over ? { ...NO_INPUT, ...tr.bot() } : NO_INPUT;
  };
  // Other expeditions, shown as they would be in a live game.
  const company = list => {
    $('tr').classList.toggle('live', !!list); hud.vis('party', !!list); hud.cls('net', 'live', !!list);
    if (!list) return;
    hud.text('net', `Live · ${list.length + 1}`); hud.text('huntname', `Hunt: ${QUARRY[0][1]}`); hud.bar('huntbar', 0.62); hud.text('aid', 'Send aid');
    $('roster').replaceChildren(...list.map(p => { const li = document.createElement('li'); li.className = p.away ? '' : 'here'; li.style.setProperty('--c', '#' + peerColor(p.id).toString(16).padStart(6, '0')); for (const t of [p.name, p.away || 'here']) li.appendChild(document.createElement('span')).textContent = t; return li; }));
  };
  const loose = body => g.converse(g.site, { id: 'trailer', body }, { loose: true });
  const flush = () => {
    const ev = g.events.splice(0);
    for (const e of ev) {
      view.handle(g, e); if (showHud) hud.handle(g, e);
      const cues = e.type === 'fx' ? fightCues(e) : e.type === 'tfx' ? trialCues(e.e) : e.type === 'vfx' ? [[e.id, 1, 1]] : [];
      for (const [n, v, r] of cues) log.push({ t: clock, n, v, r });
    }
    return ev;
  };
  const api = {
    view, hud, THREE, shot, voices, R, ABIL, packHero, findLine, nameOf, settle, get game() { return g; },
    // o: { seed, lvl, hero, active, flags, state, camp, enc, env, L, layout, dress, fight, auto, aid, trial, line, spot, ask, pos, cast, peers, quiet, stage, skip, warm, cam, hud, marks, voice }
    async scene(id, o = {}) {
      Math.random = rng(o.seed || 7);
      const hero = { ...R.defaultHero(), ...o.hero, look: { ...R.defaultHero().look, ...o.hero?.look } };
      const S = R.startAt(id, hero, o.seed || 7);
      if (o.lvl) R.setLevel(S, o.lvl);
      if (o.active) S.active = o.active;
      Object.assign(S.flags, { camped: 1, hagmark: 1, ...o.flags }); S.campDay = 0; Object.assign(S, o.state);
      g = new Game(S, { auto: false, followers: o.followers ?? 3, voiceLen: l => voices.len(l), aid: o.aid ? () => o.aid : undefined }); g.wilds = wilds; g.bonds = bonds;
      const req = o.camp ? { id: 'camp', camp: true } : o.enc ? { id: 'wilds', enc: o.enc, next: id } : { id, skipEnter: true };
      const site = await loadSite(req.id);
      ch = chapterOf(req.id).id; if (o.voice) await voices.use(ch);
      let L = o.L || g.prepare(req, site); if (o.env) L.env = o.env;
      if (o.pos) L.start = { x: o.pos[0], z: o.pos[1], yaw: o.pos[2] ?? Math.PI };
      for (const c of o.cast || []) L.person(c.look, c.x, c.z, c.yaw || 0, { foe: true, ...c.o });
      o.layout?.(L);
      const cast = g.populate(req, L); o.dress?.(cast);
      api.script = null; api.each = null; say = null;
      view.cine = null; view.noMarks = !o.hud; view.peers = []; view.mouth = null; view.inset.x = view.inset.y = 0;
      await view.load(g, L, cast.actors, []);
      g.enter(req, site, L, cast);
      if (o.enc || o.camp) { g.talk = null; g.mode = 'walk'; g.hush(); }
      view.fade = 0; view.begin(false);
      showHud = !!o.hud; $('hud').hidden = !showHud; hud.reset(g); hud.noMarks = !o.marks;
      log = []; acc = 0; clock = 0;
      if (o.fight) { loose([{ fight: o.fight }]); g.fight.auto = o.auto !== false; g.fight.wait = 0; }
      if (o.trial) {
        loose([{ play: o.trial }]);
        if (g.want) { const q = g.want; L = g.prepare(q, site); if (o.env) L.env = o.env; await view.load(g, L, []); g.enterCourse(q, L); view.fade = 0; view.begin(false); }
        g.beginTrial();
      }
      if (o.quiet) g.bark = () => {};
      company(o.peers); if (o.peers) { view.peers = o.peers.filter(p => !p.away); view.placePeers(g, 0, false); for (let i = 0; i < 400 && [...view.peerFigs.values()].some(q => !q.f); i++) await new Promise(r => setTimeout(r, 25)); }
      if (o.line) {
        const f = await findLine(o.line); if (!f) throw new Error('No line ' + o.line);
        if (o.voice) await voices.use(f.ch);
        const sp = g.L.spots[o.spot || f.spot] || Object.values(g.L.spots).find(s => s.fig === f.l.w);
        if (sp && !o.pos && g.kind === 'site') { const a = g.L.approach(sp, g.p); Object.assign(g.p, { x: a.x, z: a.z, yaw: Math.atan2(sp.x - a.x, sp.z - a.z) }); }
        if (o.ask) { // the real conversation, up to its first choice
          g.converse(site, f.def, { loose: true, spot: sp });
          for (let i = 0; i < 60 && g.talk && !g.talk.opts; i++) { g.talk.wait = null; g.advance(true); }
        } else { g.converse(g.site, { id: sp?.id || 'trailer', body: [f.l] }, { loose: true, spot: sp }); say = { l: f.l, t: 0, ch: f.ch }; }
      }
      flush(); await settle(); view.dip = 0;
      if (o.stage) { o.stage(g, view); flush(); await settle(); }
      if (o.trial && o.skip) { for (let i = 0; i < o.skip * 60; i++) { autoplay(g.trial.tr, 1 / 60); g.trial.tr.events.length = 0; } view.snap = true; }
      else if (o.skip) api.skip(o.skip);
      api.skip(o.warm ?? 0.5); await settle(); api.skip(0.05);
      log = []; clock = 0;
      if (o.cam) api.camera(o.cam);
      if (say) { say.t = 0; g.talk.t = 0; log.push({ t: 0, say: say.l.v, ch: say.ch }); }
      if (showHud) { const cmdH = g.mode === 'fight' ? $('cmd').offsetHeight : 0; if (cmdH) $('hud').style.setProperty('--cmdh', cmdH + 'px'); view.inset.y = cmdH ? Math.min(0.32, Math.max(0.12, cmdH / view.h)) : 0; view.inset.x = g.talk?.opts ? 0.2 : g.trial?.tr.board ? Math.min(520, view.w * 0.48) / view.w : 0; view.snap = true; }
      return api.state();
    },
    // Speak any line over the current shot.
    async speak(text, delay = 0, from = 0) {
      const f = await findLine(text); if (!f) return 0; await voices.load(f.ch); say = { l: f.l, t: from - delay }; log.push({ t: clock + delay, say: f.l.v, ch: f.ch, from });
      if (!g.talk || g.fight) { g.barkLine = f.l; g.barkT = 99; g.barkBy = (g.fight ? g.fight.units : g.actors).find(a => a.id === f.l.w) || null; }
      return voices.len(f.l);
    },
    cue(n, v = 1, r = 1, t = clock) { log.push({ t, n, v, r }); },
    camera(c) { view.cine = !c ? null : typeof c === 'function' ? c : shot(c); view.snap = true; },
    skip(sec) { const r = view.R.render; view.R.render = () => {}; try { for (let i = 0; i < Math.round(sec * 60); i++) api.step(1 / 60); } finally { view.R.render = r; } },
    step(dt = 1 / 60, speed = 1) {
      const sdt = dt * speed, h = 1 / 60; acc += sdt;
      while (acc >= h - 1e-9) {
        if (g.fight) { g.fight.shown = true; }
        if (g.trial) g.trial.shown = true;
        g.step(h, input(h)); acc -= h; api.each?.(g, h, clock);
      }
      const ev = flush();
      if (say) { view.mouth = voices.level(say.l.v, say.t); say.t += dt; }
      view.render(g, sdt);
      if (showHud) hud.update(g, dt, 'keys');
      clock += dt;
      return ev.map(e => e.type);
    },
    cues: () => log,
    cast: async id => castOf(await loadSite(id)),
    // Renders a cue list to 16-bit stereo PCM, base64, for offline mixing.
    async mix(cues, sec, rate = 48000) {
      const c = new OfflineAudioContext(2, Math.ceil(sec * rate), rate), s = new Synth(c, c.destination);
      for (const q of cues) if (q.t < sec && q.n) s.play(q.n, q.t, q.v ?? 1, q.r ?? 1);
      const b = await c.startRendering(), L = b.getChannelData(0), Rr = b.getChannelData(1), o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) { o[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, Rr[i])) * 32767; }
      const u = new Uint8Array(o.buffer); let str = ''; for (let i = 0; i < u.length; i += 16384) str += String.fromCharCode(...u.subarray(i, i + 16384));
      return btoa(str);
    },
    state: () => ({ id: g.S.site, t: g.t, mode: g.mode, line: g.talk?.line?.t || '', round: g.fight?.B.round || 0, pos: { x: g.p.x, z: g.p.z } }),
  };
  window.__TRAILER__ = api;
}
