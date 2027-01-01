import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, DRIFT, driftGain } from './tuning.js';
import { clamp } from './util.js';
import { AXES, hidden2 } from './space.js';
import { Run, rate, fmt } from './sim.js';
import { Bot } from './bot.js';
import { LEGS, buildLeg, buildWild, parlour } from './campaign.js';
import { Race, EMOTES } from './race.js';
import { C } from './circle.js';
import { Live } from './live.js';
import { View } from './view.js';
import { Hud, bump, ord } from './hud.js';
import { Input, ACTIONS, keyName, codeOf } from './input.js';
import { Sound } from './audio.js';
import { CAST } from './models.js';
import { PLACES } from './props.js';
import { THEMES } from './themes.js';
import { line } from './lines.js';
import { blank, validRecord, addLeg, addEndless, addRace, unlocked, totalStars, describe, LIMITS } from './records.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const body = document.body;
const placeName = id => PLACES[id]?.name ?? id;

function softwareGL() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2'); if (!gl) return false;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const soft = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)));
    gl.getExtension('WEBGL_lose_context')?.lose_context(); return soft;
  } catch { return false; }
}
function pickQuality(pref) {
  const q = params.get('q');
  if (q !== null) return { min: 0, low: 0, mid: 1, high: 2 }[q] ?? clamp(Math.round(+q) || 0, 0, 2);
  if (pref && pref !== 'auto') return +pref;
  if (softwareGL()) return 0;
  return matchMedia('(pointer: coarse)').matches ? 1 : 2;
}
function makeView(q, preserve) {
  const v = new View($('view'), { quality: q, preserve });
  if (params.get('q') === 'min') { v.scale = 0.5; v.resize(); }
  return v;
}
const fontsReady = Promise.race([Promise.all([document.fonts?.load('40px Shrikhand'), document.fonts?.load('800 20px Outfit')]).catch(() => {}), new Promise(r => setTimeout(r, 1500))]);

function fail(err) {
  console.error(err);
  const l = $('loading'); l.hidden = false; l.classList.remove('gone');
  l.querySelector('p').textContent = 'This browser couldn’t start WebGL 2, which Higher Dimensions needs to draw all those dimensions.';
  body.dataset.screen = 'error';
}

fontsReady.then(() => {
  try {
    if (params.has('trailer')) {
      body.dataset.screen = 'trailer'; body.classList.add('trailer'); $('loading').hidden = true;
      const view = makeView(params.has('q') ? pickQuality() : 2, true);
      import('./trailer.js').then(m => m.boot(view)).catch(fail);
    } else boot();
  } catch (err) { fail(err); }
});

function boot() {
  // ---------- preferences ----------
  const PREF = 'nd-journey.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = { sfx: 0.9, music: 0.7, muted: false, shake: calm ? 0 : 0.8, flash: calm ? 0.3 : 1, motion: !calm, buzz: true, guide: 2, auto: true, tap: false, hints: true, chatter: true, captions: false, large: false, quality: 'auto', speed: 1, slow: false, ghost: false, skip: false, look: 0, keys: {} };
  const saved = read(PREF);
  if (saved && typeof saved === 'object') for (const k in prefs) if (typeof saved[k] === typeof prefs[k] && saved[k] !== null) prefs[k] = saved[k];
  for (const k of ['sfx', 'music', 'shake', 'flash']) prefs[k] = clamp(+prefs[k] || 0);
  prefs.guide = clamp(Math.round(prefs.guide), 0, 2); prefs.look = clamp(Math.round(prefs.look), 0, CAST.length - 1);
  if (![1, 0.85, 0.7, 0.5].includes(prefs.speed)) prefs.speed = 1;
  if (!['auto', '0', '1', '2'].includes(prefs.quality)) prefs.quality = 'auto';
  const defKeys = Object.fromEntries(Object.entries(ACTIONS).map(([a, [, k]]) => [a, k]));
  const keys = { ...defKeys };
  for (const k in keys) if (typeof prefs.keys[k] === 'string' && prefs.keys[k].length < 24) keys[k] = prefs.keys[k];
  const save = () => { prefs.keys = { ...keys }; storage.set(PREF, JSON.stringify(prefs)); };

  const quick = params.has('quick'); // automated flow runs: a stand-in plays at speed
  const debug = params.has('debug');
  const fixedSeed = params.has('seed') ? (+params.get('seed') >>> 0) : quick ? 5 : null;
  const newSeed = () => fixedSeed ?? ((Math.random() * 2 ** 32) >>> 0);

  const view = makeView(pickQuality(prefs.quality));
  const sound = new Sound(prefs);
  const progress = createProgress('nd-journey', { initial: blank(), valid: validRecord, legacy: () => null });
  const live = new Live();
  body.classList.toggle('touch', matchMedia('(pointer: coarse)').matches);

  let screen = 'title', mode = '', run = null, me = null, race = null, pilot = null, leg = 0;
  let drift = null; // endless state
  let acc = 0, last = performance.now(), speed = clamp(+params.get('speed') || 1, 0.25, 16), endT = 0, stopT = 0, slowT = 0, runs = 0, overAt = 0;
  let assisted = false, demo = null, taught = new Set(), sayT = 0, lastCount = -1, result = null, stepT = 0, warnT = 0, tipT = 0;
  let pendingSay = '', pausedAt = 0, wheelAt = 0, holdPilot = quick, tableT = 0;

  const input = new Input(keys, {
    act: (a, rep) => act(a, rep),
    pick: k => { if (screen === 'play' && me) { run.setFocus(me, k); drain(); } },
    device: d => { if (d === 'touch') body.classList.add('touch'); else if (d === 'keys' && !matchMedia('(pointer: coarse)').matches) body.classList.remove('touch'); },
    global: (code, e) => {
      const free = !Object.values(keys).includes(code), esc = code === 'Escape' || code === 'KeyP' && free;
      if (screen === 'paused') { if (esc && document.querySelectorAll('dialog[open]').length === 1 && $('pauseMenu').open) { if (!e.repeat) resume(); return true; } return false; }
      if (document.querySelector('dialog[open]')) return false;
      if (screen === 'play' && esc) { if (!e.repeat) pause(); return true; }
      if (code === 'KeyM' && free) { prefs.muted = !prefs.muted; save(); applyPrefs(); if (screen === 'play') hud.toast(prefs.muted ? 'Muted' : 'Sound on', '#fff', true); return true; }
      if (screen === 'ending' && endT > 0.8 && (code === 'Space' || code === 'Enter')) { endT = 99; return true; }
      return false;
    },
  });
  const hud = new Hud(input);
  hud.onPick = k => { if (screen === 'play' && me) { run.setFocus(me, k); drain(); } };
  input.bindStick($('stickZone'), $('stick'), $('knob'));
  input.bindButton($('bRip'), 'rip'); input.bindButton($('bPlus'), 'plus'); input.bindButton($('bMinus'), 'minus');
  addEventListener('pointerdown', e => { sound.prepare(); if (e.pointerType === 'touch') body.classList.add('touch'); }, { capture: true, passive: true });
  addEventListener('keydown', () => sound.prepare(), { capture: true });
  $('view').addEventListener('wheel', e => { if (screen === 'play' && !e.ctrlKey && Math.abs(e.deltaY) > 4) { const n = performance.now(); if (n - wheelAt > 180) { wheelAt = n; act(e.deltaY > 0 ? 'next' : 'prev'); } } }, { passive: true });

  const buzz = p => { if (prefs.buzz && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(p); } catch { /* unsupported */ } };

  function act(a, rep) {
    if (a === 'pause') { if (screen === 'play') pause(); else if (screen === 'paused') resume(); return; }
    if (a === 'confirm') { const d = [...document.querySelectorAll('dialog[open]')].pop(); const b = d ? d.querySelector('.btn.primary, [data-close]') : screen === 'title' ? $('play') : screen === 'results' ? (!$('next').hidden ? $('next') : $('again')) : null; b?.click(); return; }
    if (screen !== 'play' || !me || me.done || pilot && !debug) return;
    view.intro = Math.min(view.intro, 0.25);
    if (a === 'plus' || a === 'minus') {
      const dir = a === 'plus' ? 1 : -1;
      if (rep && (me.shift || !run.landing(me.p, me.focus, dir))) return;
      if (!rep && me.lifted) me.focus = run.padAxis(me, dir);
      // Holding carries on along the same axis only while the trail agrees or runs free.
      if (rep && prefs.guide && me.manualFocus < 0) { const g = me.ahead(); if (g && (g.axis !== me.focus || g.dir !== dir)) { input.repeat = null; return; } }
      run.shiftBy(me, me.focus, dir);
    } else if (a === 'next' || a === 'prev') {
      const n = run.n - 2; let k = me.focus;
      // While lifted, hop between the axes that lead somewhere from here.
      const ext = hud.look()?.ext ?? {}, open = Object.keys(ext).map(Number);
      for (let i = 0; i < n; i++) { k = 2 + ((k - 2 + (a === 'next' ? 1 : -1) + n) % n); if (!me.lifted || !open.length || open.includes(k) || open.length === 1 && open[0] === me.focus) break; }
      run.setFocus(me, k);
      hud.toast(`${AXES[k].id} · ${AXES[k].name}`, AXES[k].color, true);
    }
    drain();
  }

  // ---------- flow ----------
  function show(s) {
    screen = s; body.dataset.screen = s;
    $('title').hidden = s !== 'title'; $('results').hidden = s !== 'results';
    $('hud').hidden = !(s === 'play' || s === 'paused' || s === 'ending');
    $('controls').style.visibility = s === 'ending' || race && me?.done ? 'hidden' : '';
    input.enabled = s === 'play';
    if (s !== 'play') { input.clear(); if (me && run) run.clearInput(me); sound.stopLoop('inhale'); }
    if (s === 'title' || s === 'results') { hud.clearTags(); const v = $('veil'); v.className = ''; v.style.opacity = ''; v._on = null; }
    publish();
  }
  const assist = () => mode === 'race' ? { tapRip: prefs.tap, noAuto: !prefs.auto } : { tapRip: prefs.tap, noAuto: !prefs.auto, slowDrain: prefs.slow, ghost: prefs.ghost };
  const isAssisted = () => prefs.speed < 1 || prefs.slow || prefs.ghost;

  function leaveRun() { live.stop(); race = null; pilot = null; view.peers = null; drift = null; run = me = null; result = null; stopT = slowT = 0; hud.unbanner(); }

  function enter(r, tr, title, o = {}) {
    run = r; me = tr; taught = new Set(); endT = 0; acc = 0; stopT = slowT = 0; sayT = 0; tipT = 0; lastCount = -1; demo = null; hud.hintId = '';
    view.cine = null; view.peers = null;
    view.load(run, me, { intro: quick || o.noIntro ? 0 : 1 });
    view.snapDist = true; view.update(0.016); view.snapDist = false;
    hud.bind(run, me, { title, from: placeName(run.level.spec.from), to: placeName(run.level.spec.to), racing: mode === 'race' });
    pilot = quick || params.has('auto') ? new Bot(run, me, { perfect: true, delay: quick ? 0.3 : 0.5 }) : null;
    sound.setMood({ dims: run.n, calm: 0, drive: mode === 'race' ? 0.8 : 0.45 + Math.min(0.3, (run.n - 4) * 0.05), high: 0 });
    body.classList.remove('moved');
  }

  function startLeg(i) {
    leaveRun(); closeAll(); mode = 'leg'; leg = clamp(i, 0, LEGS.length - 1); runs++;
    progress.hold(); assisted = isAssisted();
    const L = buildLeg(leg), r = new Run(L, { seed: leg + 1 });
    enter(r, r.add({ name: CAST[prefs.look].name, look: prefs.look, assist: assist() }), L.name);
    show('play');
    hud.banner(`Leg ${leg + 1} · ${placeName(L.spec.from)} → ${placeName(L.spec.to)}`, `${L.n} dimensions`, '');
    pendingSay = L.spec.intro;
    sound.play('whoosh', 0.5);
  }

  // Endless drift
  function startDrift() {
    leaveRun(); closeAll(); mode = 'drift'; runs++;
    assisted = isAssisted();
    progress.start('drift-v1');
    drift = { seed: newSeed(), n: 4, i: 0, clock: DRIFT.startSec, score: 0, rips: 0, donuts: 0, cleared: 0, deep: 4 };
    nextDrift(true);
  }
  function nextDrift(first) {
    const L = buildWild(drift.n, (drift.seed + drift.i * 7919) >>> 0, { length: drift.n < 6 ? 4 : 5 });
    const r = new Run(L, { seed: drift.i + 3 });
    enter(r, r.add({ name: CAST[prefs.look].name, look: prefs.look, assist: assist(), lift: first ? 0 : 6 }), `Drift ${drift.i + 1} · ${L.name}`, { noIntro: !first });
    show('play');
    hud.banner(first ? 'Endless drift' : `+${drift.gained}s · deeper`, `${L.n} dimensions`, first ? 'Every arrival buys time and adds a dimension.' : '');
    if (!first) pendingSay = line(L.n > 7 ? 'deep' : 'shift');
  }

  function startRace() {
    leaveRun(); closeAll(); mode = 'race'; runs++; assisted = false; progress.hold();
    const rc = new Race({ seed: newSeed(), now: live.now(), look: prefs.look, assist: assist(), hooks: {} });
    race = rc; rc.hooks.onRound = r => { if (r === race) raceRound(r, false); };
    raceRound(rc, true);
    show('play');
    if (!params.has('offline')) live.start(rc);
  }
  function raceRound(rc, first) {
    if (!first && result) bankRace();
    result = { banked: false };
    enter(rc.run, rc.me, `Round ${rc.w.round} · ${rc.level.name}`, { noIntro: true });
    if (screen === 'results' || screen === 'ending') show('play');
    hud.banner(`Live race · round ${rc.w.round}`, `${rc.w.n} dimensions`, `${placeName(rc.level.spec.from)} → ${placeName(rc.level.spec.to)}`);
    lastCount = -1;
  }
  function bankRace() {
    if (!result || result.banked || !race) return; result.banked = true;
    if (result.row) progress.checkpoint(addRace(progress.data, { won: result.row.place === 1, rips: me.stats.rips }));
  }

  function toTitle() {
    if (race) bankRace();
    leaveRun(); closeAll(); mode = ''; progress.menu();
    sound.muffle(false); sound.setMood({ calm: 1, drive: 0.3, high: 0.6, dims: 5 });
    startDemo(); show('title'); refreshTitle();
  }
  function refreshTitle() {
    const d = progress.data, u = unlocked(d), any = d.stars.some(Boolean), all = d.stars.every(Boolean);
    $('play').querySelector('.bt').textContent = all ? 'Journey again' : any ? 'Continue' : 'Start the journey';
    const i = all ? 0 : u;
    $('playSub').textContent = `Leg ${i + 1} · ${LEGS[i].n}D · ${LEGS[i].name}`;
    $('record').textContent = any || d.deep || d.wins ? describe(d) + (d.endless ? ` · best drift ${d.endless.toLocaleString()}` : '') + (d.wins ? ` · ${d.wins} ${d.wins === 1 ? 'win' : 'wins'}` : '') : '';
  }

  // Attract mode behind the title.
  function startDemo() {
    const L = parlour(), r = new Run(L, { seed: 2 });
    const tr = r.add({ look: prefs.look, name: CAST[prefs.look].name });
    tr.p = [0.6, -1.2, 0, 0, 0]; tr.prev = tr.p.slice(); tr.track();
    demo = { r, tr, t: 0, c: 1.2 };
    view.peers = null; view.load(r, tr); view.hideGuide = true; view.quiet = true; view.stage = [30, 16, 0.9, 22];
    for (const m of view.marks) { m.holder.removeFromParent(); m.ring.visible = false; m.g.children.forEach(c => { if (c !== m.g.children[0] && c !== m.model) c.visible = false; }); }
    view.dressParlour();
    view.cast.get(tr.id).faceLock = -0.15;
    view.cine = (v, dt, hero) => {
      demo.t += dt; const t = prefs.motion ? demo.t : 0, at = hero.clone(), pos = hero.clone(), sw = Math.sin(t * 0.25);
      if (v.w < v.h) { at.set(hero.x - 0.8, 0.6, hero.z); pos.set(hero.x + 0.5 + sw, 7.5, hero.z + 19); v.stage = [8, 30, 0.8, 22]; }
      else { const sh = 2.5 * Math.min(1.9, v.w / v.h); at.set(hero.x - sh, 1.5, hero.z); pos.set(hero.x - sh * 0.5 + sw * 1.2, 4.6, hero.z + 12); v.stage = [24, 22, 0.85, 22]; }
      return { pos, at };
    };
  }
  function demoStep(dt) {
    const { r, tr } = demo; demo.c += dt; const c = demo.c % 10;
    tr.input.rip = c > 2 && c < 2.8;
    if (tr.lift > 6) tr.lift = 6;
    r.step(dt); tr.time = 0;
    for (const e of r.events) view.onEvent(e);
    r.events.length = 0;
  }

  function pause() {
    if (screen !== 'play') return;
    show('paused'); sound.muffle(true);
    $('restart').hidden = mode === 'race'; $('restart').textContent = mode === 'drift' ? 'Restart drift' : 'Restart leg';
    $('skip').hidden = !(mode === 'leg' && prefs.skip && leg < LEGS.length - 1);
    $('unstick').hidden = !!me.done;
    $('pauseNote').textContent = mode === 'race' ? (live.want && race.live ? 'You’ve stepped out of the live race. Resume to drop back in.' : 'The race waits for you.') : `${run.n}D · get from ${placeName(run.level.spec.from)} to ${placeName(run.level.spec.to)}. ${Math.round(me.progress * 100)}% there.`;
    if (mode === 'race') { live.suspend(); pausedAt = live.now(); }
    open('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    closeAll(); sound.muffle(false);
    if (mode === 'race') { const gap = live.now() - pausedAt; if (!race.live) { race.local.t0 += gap; race.local.ends += gap; if (race.local.hot) race.local.hot += gap; } live.resume(); }
    show('play'); last = performance.now();
  }

  // ---------- finishing ----------
  function finishLeg() {
    const { goals, stars } = rate(me), before = progress.data, score = Math.min(LIMITS.score, me.score);
    const rec = addLeg(before, leg, { stars, time: me.time, score, rips: me.stats.rips, donuts: me.donuts });
    progress.checkpoint(rec);
    const L = LEGS[leg], final = leg === LEGS.length - 1;
    showResults({
      kicker: `Leg ${leg + 1} · ${L.n} dimensions`, title: final ? 'Home at last!' : `${placeName(L.to)}!`, quip: `“${L.outro}”`, goals,
      stats: [['Time', `${fmt(me.time)} / ${fmt(run.level.par)}`], ['Crisps', me.snacks], ['Clean rips', `${me.stats.clean}/${me.stats.rips}`], ['Bonks', me.stats.bonks]],
      score, best: before.scores[leg] > 0 && score > before.scores[leg], next: final ? 'Try endless drift' : `Next: ${LEGS[leg + 1].n}D`, again: 'Retry',
    });
    if (final) $('rQuip').textContent = `“${L.outro}” That’s all ${LEGS.length} legs and ${totalStars(rec)} of ${LEGS.length * 3} stars. The drift goes on to ${T.maxDims}D.`;
  }
  function finishDrift() {
    const before = progress.data, score = Math.min(LIMITS.endless, Math.round(drift.score));
    const rec = addEndless(before, { score, deep: drift.cleared ? drift.deep : 0, rips: drift.rips, donuts: drift.donuts });
    progress.finish(assisted || quick || fixedSeed !== null && !debug || params.has('auto') || score <= 0 ? null : score, rec);
    drift.over = true;
    showResults({ kicker: 'Endless drift', title: 'Out of time', quip: drift.cleared ? `“${drift.deep} dimensions deep. I need a lie down in all of them.”` : '“Couldn’t even find the door.”', goals: [],
      stats: [['Legs cleared', drift.cleared], ['Deepest', drift.cleared ? drift.deep + 'D' : '–'], ['Rips', drift.rips], ['Best', rec.endless.toLocaleString()]],
      score, best: score > before.endless && score > 0, next: null, again: 'Drift again' });
  }
  function showResults(o) {
    result = { ...(result ?? {}), ...o, shown: true };
    $('rKicker').textContent = o.kicker; $('rTitle').textContent = o.title; $('rQuip').textContent = o.quip; $('rQuip').hidden = !o.quip;
    $('goals').replaceChildren(...o.goals.map((g, i) => { const li = document.createElement('li'); li.textContent = g.text; li.className = g.ok ? 'ok' : 'miss'; li.style.animationDelay = 0.25 + i * 0.3 + 's'; if (g.ok) setTimeout(() => screen === 'results' && sound.play('star', 0.6, 1 + i * 0.12), 300 + i * 300); return li; }));
    $('rStats').replaceChildren(...o.stats.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
    $('podium').hidden = !o.podium; $('rWait').hidden = !o.podium;
    $('next').hidden = !o.next; if (o.next) $('next').textContent = o.next;
    $('again').hidden = !o.again; if (o.again) $('again').textContent = o.again;
    $('home').textContent = o.podium ? 'Leave race' : 'Menu';
    $('rBest').hidden = !o.best;
    const sc = $('rScore'); sc.dataset.v = o.score; sc.textContent = '0'; result.rollT = 0;
    overAt = performance.now();
    show('results');
    (o.next ? $('next') : o.again ? $('again') : $('home')).focus({ preventScroll: true });
  }
  const colorOf = r => CAST[(r.look ?? (r.col ?? 0)) % 8].robe;
  function raceResults() {
    const rows = race.table(), mine = rows.find(r => r.me);
    result.row = me.time > 0.5 ? mine : null;
    const won = mine?.place === 1;
    showResults({ kicker: `Round ${race.w.round} · ${race.w.n} dimensions`, title: won ? 'Champion!' : mine?.place ? ['', '', 'Runner-up', 'On the podium', 'Respectable', 'Got there', 'Scenic route'][mine.place] ?? 'Got there' : 'Lost in space', quip: won ? '“Flawless navigation. Can’t feel my face.”' : mine?.place ? '“Got here. That’s what counts.”' : '“I was taking the scenic axis.”',
      goals: [], stats: [], score: mine?.pts ?? 0, podium: true });
    $('podium').replaceChildren(...rows.map((r, i) => {
      const li = document.createElement('li'); li.className = r.me ? 'me' : '';
      const n = document.createElement('span'), d = document.createElement('i'), s = document.createElement('small'), b = document.createElement('b'), p = document.createElement('strong');
      p.textContent = r.place ? ord(r.place) : '–'; p.style.minWidth = '2.6em'; d.style.background = colorOf(r); n.textContent = r.name + (race.run.prize.taken === r.id ? ' 🥧' : '');
      s.textContent = r.place ? fmt(r.ms / 1000) : Math.round(r.g / 10) + '%'; b.textContent = '+' + r.pts; li.append(p, d, n, s, b); return li;
    }));
    bankRace();
  }

  // ---------- events ----------
  function say(kind, chance = 1, force = false) {
    if (!prefs.chatter || sayT > (force ? 3.5 : 0) || Math.random() > chance) return;
    hud.say(me.id, line(kind), 2.8); sayT = 7; sound.play('murmur', 0.35, 0.9 + (me.look % 4) * 0.08);
  }

  function drain() {
    if (!run) return;
    const evs = run.events; if (!evs.length) { if (race) raceEvents(); return; }
    run.events = [];
    for (const e of evs) {
      if (race && !e.seen) { e.seen = true; race.observe(e); }
      view.onEvent(e);
      const mine = e.who === me;
      let pan = 0;
      if (!mine) { const a = view.cast.get(e.who.id); if (e.type === 'dawdle') { if (a?.ch.root.visible && !a.ghost && prefs.chatter && Math.random() < 0.5) hud.say(e.who.id, line('dawdle'), 2, 'say minor'); continue; } if (!a?.ch.root.visible || a.ghost) continue; pan = clamp((e.who.p[0] - me.p[0]) / 12, -0.8, 0.8); }
      sound.event(e, mine, pan);
      if (mine) react(e);
    }
    if (race) raceEvents();
  }
  function react(e) {
    switch (e.type) {
      case 'inhale': hud.nag = false; hud.caption('[bubbling]'); if (view.intro > 0) view.intro = Math.min(view.intro, 0.3); break;
      case 'sweet': buzz(12); break;
      case 'exhale':
        if (e.grade === 'clean') { if (!me.assist.tapRip) hud.toast('Clean rip!', '#ffd23f'); say('clean', 0.5); buzz([20, 40, 30]); hud.caption('[enormous exhale, choir of angels]'); }
        else if (e.grade === 'cough') { hud.toast('*COUGH*', '#ff8a7a'); say('cough', 1, true); buzz([60, 50, 60, 50, 60]); hud.caption('[violent coughing]'); if (prefs.hints) once('cough', `Let go in the <b>gold</b> to avoid a coughing fit.`, 5); }
        else { say(e.grade, 0.25); buzz(25); hud.caption('[long exhale]'); }
        break;
      case 'shift': buzz(15); hud.caption(`[whoosh along ${AXES[e.axis].id}${e.dir > 0 ? '+' : '−'}]`); say(run.n > 8 && Math.random() < 0.5 ? 'deep' : 'shift', 0.1); break;
      case 'refuse': {
        hud.nope(e.dir > 0 ? 'bPlus' : 'bMinus');
        if (e.why === 'sober') { hud.nag = true; hud.nope('bRip'); hud.toast(hud.touch ? 'Take a rip first!' : `Take a rip first! Hold ${keyName(keys.rip)}`, '#fff', true); say('needRip', 0.5); }
        else {
          const g = me.ahead(), ext = hud.look()?.ext ?? {};
          let msg = `No way ${e.dir > 0 ? 'up' : 'down'} ${AXES[e.axis].id} from here`;
          if (g && prefs.guide && g.axis !== e.axis) msg = `Try the ${AXES[g.axis].id} dimension`;
          else if (g && prefs.guide && g.axis === e.axis && g.dir !== e.dir && g.steps === 0) msg = 'Other way, mate';
          else if (ext[e.axis]) msg = `Find ${/^[AEFHILMNORSX]/.test(AXES[e.axis].id) ? 'an' : 'a'} ${AXES[e.axis].id} pad to shift from`;
          hud.toast(msg, '#fff', true); say('blocked', 0.2);
        }
        break;
      }
      case 'snack': if (e.combo % 4 === 0) bump($('snacks')); if (e.combo === T.comboMax && !taught.has('streak')) { taught.add('streak'); hud.toast('Snack streak!', '#ffc93c', true); } break;
      case 'donut': hud.toast(`Golden donut! +${e.pts}`, '#ffc21a'); bump($('donuts')); say('donut', 0.8, true); buzz([30, 30, 50]); slowT = T.slowMoSec * 0.6; break;
      case 'bonk':
        stopT = T.feel.hitStop && mode !== 'race' ? T.hitStopSec : 0; buzz(120); hud.toast(e.lost ? `Bonk! −${e.lost} crisps` : 'Bonk!', '#ff6b7a'); say('bonk', 0.6, true); hud.caption('[BONK]');
        if (prefs.flash > 0) { const v = $('veil'); v.className = 'hurt'; v.style.opacity = 0.7 * prefs.flash; setTimeout(() => { v.className = ''; v.style.opacity = ''; v._on = null; }, 140); }
        break;
      case 'shove': say('shove', 0.5); if (prefs.hints) once('shove', 'Your smoke <b>shoos buzzkills</b> away for a moment.', 4); break;
      case 'sober': say('sober', 0.35); hud.caption('[lift runs out]'); break;
      case 'fading': hud.caption('[lift fading]'); break;
      case 'contact': hud.toast('Contact high!', '#b8ffd9'); say('contact', 0.6); break;
      case 'arrive':
        buzz([40, 60, 80]); hud.hint(null); hud.unbanner();
        if (mode === 'leg') { hud.toast('You made it!', '#ffd23f'); endT = 0; slowT = T.slowMoSec; show('ending'); }
        else if (mode === 'drift') {
          drift.score += me.score; drift.rips += me.stats.rips; drift.donuts += me.donuts; drift.cleared++; drift.deep = Math.max(drift.deep, run.n);
          drift.gained = driftGain(run.level.par, drift.i); drift.clock = Math.min(DRIFT.capSec, drift.clock + drift.gained);
          hud.toast(`+${drift.gained} seconds`, '#8ff5e0'); endT = 0; show('ending');
        } else { hud.toast('Made it!', '#ffd23f'); $('controls').style.visibility = 'hidden'; input.clear(); }
        break;
    }
  }
  function raceEvents() {
    for (const e of race.events.splice(0)) {
      const nm = race.nameOf(e.id);
      if (e.type === 'pie') { if (e.mine) { hud.toast(`Golden pie! +${C.pie}`, '#ffd23f'); sound.play('donut', 0.9); buzz([30, 30, 50]); const p = run.prize.p; view.fx.burst(p[0], 1.5, -p[1], 60, ['#ffd23f', '#fff', '#ff7a3c'], { speed: 10, life: 1, size: 0.35 }); } hud.feed(e.mine ? '🥧 You nabbed the golden pie' : `🥧 ${nm} nabbed the golden pie`); }
      if (e.type === 'hotbox') { hud.toast('HOTBOX!', '#ff9ad5'); hud.feed('💨 Hotbox! Free lift for everyone'); sound.play('hotbox', 0.8); say('hotbox', 1, true); view.pulse = 1; }
      if (e.type === 'first') hud.toast(`${nm} made it! ${Math.ceil((race.w.ends - race.now) / 1000)}s left`, '#fff', true);
      if (e.type === 'placed') { hud.feed(e.mine ? `🏁 You finished ${ord(e.place)}` : `🏁 ${nm} finished ${ord(e.place)}`); if (e.mine) { const pl = race.table().find(r => r.me)?.place ?? e.place; hud.toast(['First!', 'Second!', 'Third!', 'Fourth!', 'Fifth!', 'Sixth!'][pl - 1] ?? 'Home!', '#ffd23f'); hud.hint(`You came <b>${ord(pl)}</b>. Waiting for the stragglers…`); } }
      if (e.type === 'botsLeft') hud.feed('👋 Real players have arrived');
      if (e.type === 'tally') { hud.hint(null); if (screen === 'paused') { closeAll(); sound.muffle(false); } raceResults(); }
    }
  }
  live.onEmote = (seat, i) => { if (race?.peers.has(seat)) { hud.say(seat, EMOTES[i], 2.2, 'emote'); sound.play('ui', 0.5, 1.3); } };
  EMOTES.forEach((em, i) => { const b = document.createElement('button'); b.textContent = em; b.tabIndex = -1; b.setAttribute('aria-label', 'Emote ' + em); const emote = () => { b.blur(); if (!race || performance.now() - (b.t ?? 0) < 800) return; b.t = performance.now(); live.emote(i); hud.say('me', em, 2.2, 'emote'); sound.ui(); const r = race.bots[0]; if (r && Math.random() < 0.7) setTimeout(() => race && hud.say(r.id, EMOTES[(i + 1 + (Math.random() * 4 | 0)) % 6], 2, 'emote'), 700); }; b.onpointerdown = e => { if (e.button <= 0) { e.preventDefault(); emote(); } }; b.onclick = e => { if (e.detail === 0) emote(); }; $('emotes').append(b); });

  // ---------- teaching ----------
  function once(id, html, dur = 6) { if (taught.has(id) || !prefs.hints) return false; taught.add(id); hud.hint(html, dur); hud.hintId = id; return true; }
  const ctl = (k, t) => hud.touch ? t : k;
  function teach(dt) {
    tipT += dt;
    if (pendingSay && tipT > 1.0) { if (prefs.chatter) { hud.say(me.id, pendingSay, 3.6); sound.play('murmur', 0.4); sayT = 6; } pendingSay = ''; }
    if (sayT > 0) sayT -= dt;
    if (me.idle > 9 && !me.done) { me.idle = 0; say('idle', 1); }
    if (!prefs.hints || me.done || pilot && !debug) return;
    const g = me.ahead(), K = a => hud.k(a);
    const ripTxt = prefs.tap ? ctl(`Tap ${K('rip')}`, 'Tap the <b>bong</b>') : ctl(`Hold ${K('rip')}`, 'Hold the <b>bong</b>');
    const rel = prefs.tap ? '' : ' and let go in the <b>gold</b>';
    const shiftTxt = g => ctl(`press ${K(g.dir > 0 ? 'plus' : 'minus')}`, `tap <b>${g.dir > 0 ? '▲' : '▼'}</b>`);
    const L = run.level;
    if (L.lessons.length && mode === 'leg') {
      const near = id => { const l = L.lessons.find(q => q.id === id); return hidden2(l.at, me.rest) < 1 && Math.hypot(l.at[0] - me.p[0], l.at[1] - me.p[1]) < (l.r ?? 4); };
      const atStart = hidden2(L.start, me.rest) < 1;
      let id = '', html = '';
      if (atStart && me.stats.rips === 0 && me.stats.walked < 2.5 && me.charge < 0) { id = 'move'; html = `${ctl(`<b>Walk</b> with ${K('up')}${K('left')}${K('down')}${K('right')}`, '<b>Drag on the left</b> to walk')}. The fridge is that way →`; }
      else if (!me.lifted && g) { id = 'rip'; html = me.charge >= 0 ? (prefs.tap ? 'Breathing in…' : `Keep holding… <b>let go in the gold!</b>`) : `${atStart ? 'Dead end? In 4D there’s another way.' : 'You’ve come down.'} ${ripTxt}${rel} to <b>see more dimensions</b>.`; }
      else if (g && hud.atDoor) {
        const A = AXES[g.axis].id;
        if (near('back')) { id = 'back'; html = `Now ${shiftTxt(g)} to come back <b>down ${A}</b>.`; }
        else if (me.p[0] > 29 && me.p[0] < 51) { id = 'wall' + g.dir; html = me.p[0] < 39 ? `That wall is only <b>one slice thick</b> in ${A}. ${cap(shiftTxt(g))} to slip around it.` : g.dir > 0 ? `Past the wall! ${cap(shiftTxt(g))} to come back.` : `${cap(shiftTxt(g))} to shift along ${A}.`; }
        else { id = 'shift' + A + g.dir; html = `${cap(shiftTxt(g))} to <b>shift along ${A}</b>, ${A === 'W' ? 'a hidden direction' : 'yet another hidden direction'}.`; }
      } else if (g && g.axis !== me.focus) { id = 'focus'; html = `The way on is through <b>${AXES[g.axis].id}</b>. ${ctl(`Press ${K('next')}`, 'Tap it in the <b>rack</b>')} to switch dimension.`; }
      else if (g) { id = near('axis') ? 'axis' : 'follow'; html = id === 'axis' ? `A chasm. But look: a <b>bridge</b> one step along <b>${AXES[g.axis].id}</b>.` : near('wall') ? 'Follow the trail to the wall.' : `Follow the trail to the <b>${AXES[g.axis].id} pad</b>.`; }
      else if (!g) { id = 'home'; html = me.donuts < 3 && me.p[0] < 56 ? 'There’s the fridge! <b>Golden donuts</b> hide off the trail if you’re curious.' : ''; }
      if (html && hud.hintId !== id + html) { hud.hint(html); hud.hintId = id + html; }
      else if (!html && hud.hintId && !hud.hintT) { hud.hint(null); hud.hintId = ''; }
      return;
    }
    if (hud.hintT > 0 || tipT < 2.5) return;
    const tip = L.spec.tip;
    if (tip === 'three') { if (once('three', `Three hidden dimensions now. The <b>rack</b> tracks them all; ${ctl(`${K('next')} switches`, 'tap one to switch')}.`, 7)) return; }
    if (tip === 'buzz' && once('buzz', '<b>Buzzkills!</b> Dodge them, or exhale in their faces.', 6)) return;
    if (tip === 'loom' && once('loom', 'Some buzzkills drift in <b>through other dimensions</b>. A ring on the floor means one is coming.', 7)) return;
    if (mode !== 'leg' && !progress.data.stars[0] && me.stats.rips === 0 && once('basics', `${ripTxt}${rel}, follow the trail, then ${ctl(`${K('plus')} / ${K('minus')}`, '<b>▲ ▼</b>')} to shift dimensions.`, 9)) return;
    if (g && me.lifted && hud.atDoor && L.space.walls.length && !taught.has('deep') && g.steps === 0 && run.space.slice(me.rest).w.length && leg <= 3 && mode === 'leg') { if (once('deep', `This floor runs deep. ${cap(shiftTxt(g))} anywhere on it to change slice.`, 6)) return; }
    // late nudges
    if (!me.lifted && me.charge < 0 && me.sinceProgress > T.hintAfterSec && g) { if (once('nudge' + (me.stats.rips > 2 ? 'x' : me.stats.rips), `${ripTxt}${rel} to see the way again.`, 5)) return; }
    if (me.sinceProgress > T.stuckSec * (taught.has('stuck') ? 2 : 1) && g) { taught.delete('stuck2'); if (once(taught.has('stuck') ? 'stuck2' : 'stuck', me.lifted ? `Head for the <b>${AXES[g.axis].id}</b> marker, then ${shiftTxt(g)}.${prefs.guide ? '' : ' (The guide trail is off in Settings.)'}` : `${ripTxt} to find the trail.`, 7)) { me.sinceProgress = Math.min(me.sinceProgress, 20); if (taught.has('stuck2')) taught.delete('stuck'); } }
  }
  const cap = s => s[0].toUpperCase() + s.slice(1);

  // ---------- loop ----------
  function tick(dt) {
    if (pilot && !holdPilot) pilot.update(dt); else readInput(dt);
    if (race) race.step(dt, live.now());
    else run.step(dt);
    if (drift && !me.done && screen === 'play') {
      drift.clock -= dt * (quick ? 3 : 1);
      if (drift.clock <= 0) { drift.clock = 0; drift.score += me.score; drift.rips += me.stats.rips; drift.donuts += me.donuts; run.frozen = true; hud.banner('Endless drift', 'Time!', ''); sound.play('sober', 1, 0.7); endT = 0; show('ending'); }
    }
    drain();
  }
  function readInput(dt) {
    const i = input.read(dt);
    if (holdPilot && (i.rip || i.x || i.y)) holdPilot = false;
    me.input.x = i.x; me.input.y = i.y; me.input.rip = i.rip;
    if (i.x || i.y) { if (!body.classList.contains('moved') && me.stats.walked > 3) body.classList.add('moved'); if (view.intro > 0.3) view.intro = 0.3; }
  }

  let pubAt = 0, fpsT = 0, fpsN = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000); last = now;
    const dt = Math.min(raw, 0.1);
    input.poll();
    if (screen === 'title' && demo) { demoStep(dt); view.update(dt); view.render(); }
    else if (run && screen !== 'paused') {
      // Races and sluggish devices keep real time through slow frames, within reason.
      const span = Math.min(raw, 0.25);
      let sdt = race ? span : span * speed * prefs.speed * (quick && !holdPilot ? 8 : 1);
      if (stopT > 0) { stopT -= dt; sdt = 0; }
      else if (slowT > 0) { slowT -= dt; if (!quick && !race) sdt *= T.slowMoScale + (1 - T.slowMoScale) * clamp(1 - slowT / (T.slowMoSec * 0.5)); }
      if (!(screen === 'results' && !race)) {
        acc += sdt;
        let n = 0; const maxN = Math.max(T.maxStepsPerFrame, Math.ceil(sdt / T.stepSec) + 1);
        while (acc >= T.stepSec && n++ < maxN) { tick(T.stepSec); acc -= T.stepSec; if (screen === 'results' && !race || screen === 'paused') { acc = 0; break; } }
        if (n >= maxN) acc = 0;
      }
      if (race) { live.send(); view.peers = [...race.peers.values()]; }
      frameUi(dt, raw);
      if (run) { view.update(dt * (slowT > 0 && !quick ? 0.5 : 1), stopT > 0 ? 1 : clamp(acc / T.stepSec)); if (screen !== 'results') hud.update(dt, view, hudExtra()); view.render(); }
    }
    if (screen === 'results' && result) {
      result.rollT += raw; const f = clamp(result.rollT / 0.9), v = Math.round(result.score * (1 - (1 - f) ** 3));
      const el = $('rScore'), t = v.toLocaleString(); if (el.textContent !== t) { el.textContent = t; if (Math.random() < 0.3 && f < 1) sound.play('tick', 0.3, 1 + f * 0.5); }
    }
    // adaptive resolution
    if (!params.has('q') && screen === 'play') { fpsT += raw; fpsN++; if (fpsT > 3) { const avg = fpsT / fpsN; fpsT = fpsN = 0; if (avg > 1 / 32 && view.scale > 0.6) { view.scale = Math.max(0.6, view.scale - 0.15); view.resize(); } } }
    if (now - pubAt > 100) { pubAt = now; publish(); }
  }
  function hudExtra() {
    if (drift) return { clock: drift.clock, clockLbl: 'Left', scoreBase: me.done || drift.clock <= 0 ? drift.score - me.score : drift.score };
    if (race) return { clock: Math.max(0, (race.w.ends - race.now) / 1000), clockLbl: race.w.first ? 'Hurry' : 'Left' };
    return {};
  }
  function frameUi(dt, raw) {
    if (!run) return;
    if (screen === 'play') {
      teach(dt);
      sound.setMood({ high: me.lifted ? 1 : 0 });
      const sp = Math.hypot(me.vx, me.vy);
      if (sp > 2 && !me.shift && (stepT -= dt * sp) <= 0) { stepT = 1.9; sound.play('step', 0.5, 0.9 + Math.random() * 0.2); }
      // audible warning for buzzkills about to cross into this slice
      warnT -= dt;
      if (warnT <= 0) for (const z of view.hazards) if (z.warn.visible && Math.hypot(z.h.p[0] - me.p[0], z.h.p[1] - me.p[1]) < 6) { warnT = 2.5; sound.play('warn', 0.6); hud.caption('[buzzkill approaching]'); break; }
      const v = $('veil'); if (!v.classList.contains('hurt')) { const on = me.lifted && prefs.flash > 0.05; if (on !== v._on || v._k !== me.focus) { v._on = on; v._k = me.focus; v.classList.toggle('on', on); v.style.setProperty('--veil', AXES[me.focus].color); v.style.opacity = on ? 0.5 * prefs.flash : 0; } }
    }
    if (screen === 'ending') {
      endT += Math.min(raw, 0.25) * (quick ? 4 : 1);
      if (mode === 'leg' && endT > 2.3) finishLeg();
      else if (mode === 'drift' && drift.clock <= 0 && !drift.over) { if (endT > 1.8) finishDrift(); }
      else if (mode === 'drift' && !drift.over && endT > 1.5) {
        drift.i++; drift.n = Math.min(T.maxDims, drift.n + 1);
        if (quick && drift.cleared >= 1) drift.clock = Math.min(drift.clock, 6);
        nextDrift(false);
      }
    }
    if (race) {
      const w = race.w, toGo = (w.t0 - race.now) / 1000;
      if (w.phase === 'run') {
        const c = Math.ceil(toGo);
        if (toGo > -0.5 && c !== lastCount) {
          if (toGo > 0 && c <= 3) { hud.toast(String(c), '#8ff5e0'); sound.play('count', 0.7); lastCount = c; }
          else if (toGo <= 0 && lastCount > 0) { hud.toast('GO!', '#ffd23f'); sound.play('go', 0.8); lastCount = 0; hud.unbanner(); }
        }
      }
      if ((tableT -= dt) <= 0) {
        tableT = 0.25;
        hud.standings(race.table(), colorOf);
        const hot = w.hot > race.now; $('haze').classList.toggle('hot', hot); $('hazeFill').style.width = (hot ? (w.hot - race.now) / C.hotMs * 100 : w.heat) + '%';
        const st = params.has('offline') ? 'offline' : live.status;
        $('net').dataset.s = st; $('netText').textContent = st === 'live' ? `Live · ${race.humans + 1} players` : st === 'open' ? 'Live · waiting for others' : st === 'joining' ? 'Finding players…' : 'Offline · racing the crew';
        if (screen === 'results') $('rWait').textContent = `Next round: ${C.ladder[(w.step + 1) % C.ladder.length]}D in ${Math.max(0, Math.ceil((w.ends - race.now) / 1000))}s`;
      }
    }
  }

  function publish() {
    const d = body.dataset, r = progress.data;
    d.screen = screen; d.stars = totalStars(r); d.runs = runs; d.unlocked = unlocked(r); d.best = r.endless;
    const ks = ['mode', 'dims', 'leg', 'lift', 'score', 'snacks', 'donuts', 'prog', 'focus', 'shifts', 'rips', 'time', 'net', 'peers', 'racers', 'phase', 'round', 'x', 'y', 'h', 'done', 'charging', 'place', 'pie', 'heat', 'result', 'door', 'canp', 'canm'];
    if (!run || !me || screen === 'title') { for (const k of ks) delete d[k]; return; }
    Object.assign(d, { mode, dims: run.n, leg: mode === 'leg' ? leg : drift ? drift.i : 0, lift: Math.ceil(me.lift * 10) / 10, score: me.score, snacks: me.snacks, donuts: me.donuts, prog: Math.round(me.progress * 100),
      focus: AXES[me.focus].id, shifts: me.stats.shifts, rips: me.stats.rips, time: Math.floor(drift ? drift.clock : me.time), x: me.p[0].toFixed(1), y: me.p[1].toFixed(1), h: me.rest.slice(2).map(v => Math.round(v / T.stopU)).join(','),
      done: me.done ? 1 : 0, charging: me.charge >= 0 ? 1 : 0, door: hud.atDoor ? 1 : 0, canp: hud.canShift?.[1] ? 1 : 0, canm: hud.canShift?.[-1] ? 1 : 0, result: result?.shown && screen === 'results' ? result.score : '' });
    if (race) Object.assign(d, { net: live.status, peers: race.peers.size, racers: race.table().length, phase: race.w.phase, round: race.w.round, place: race.entry()?.place ?? 0, pie: run.prize.taken ? (run.prize.taken === race.meId ? 'me' : 'other') : '', heat: race.w.hot ? 100 : race.w.heat });
    else Object.assign(d, { net: 'solo', peers: 0, racers: 1, phase: 'run', round: 0, place: 0, pie: '', heat: 0 });
  }

  // ---------- menus ----------
  function open(id) { const d = $(id); if (!d.open) d.showModal(); }
  function closeAll() { for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'labs-panel') d.close(); }
  const on = (id, fn, back) => $(id).addEventListener('click', e => { sound.prepare(); sound.ui(back); fn(e); });
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { sound.ui(true); b.closest('dialog').close(); });
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('pauseMenu').addEventListener('close', () => { if (screen === 'paused' && !$('pauseMenu').open) resume(); });
  const guard = fn => () => { if (performance.now() - overAt > 500) fn(); };

  on('play', () => { const d = progress.data; pendingSay = ''; startLeg(d.stars.every(Boolean) ? 0 : unlocked(d)); });
  on('race', () => { pendingSay = ''; startRace(); });
  on('endless', () => { pendingSay = ''; holdPilot = false; startDrift(); });
  on('pause', pause); on('resume', resume, true);
  on('restart', () => { closeAll(); sound.muffle(false); screen = 'x'; pendingSay = ''; if (mode === 'drift') { progress.finish(null); startDrift(); } else startLeg(leg); });
  on('skip', () => { closeAll(); sound.muffle(false); screen = 'x'; startLeg(leg + 1); });
  on('unstick', () => { const keep = me; keep.shift = null; keep.p = run.level.start.slice(); keep.prev = keep.p.slice(); keep.kx = keep.ky = keep.vx = keep.vy = 0; keep.track(); run.refocus(keep, true); view.snapCam = true; resume(); });
  on('quit', () => { screen = 'x'; if (mode === 'drift') progress.finish(null); pendingSay = ''; toTitle(); }, true);
  on('help', () => open('helpMenu')); on('pauseHelp', () => open('helpMenu'));
  on('settings', openSettings); on('pauseSettings', openSettings);
  on('next', guard(() => { if (leg >= LEGS.length - 1) { pendingSay = ''; startDrift(); } else startLeg(leg + 1); }));
  on('again', guard(() => { pendingSay = ''; if (mode === 'drift') startDrift(); else startLeg(leg); }));
  on('home', guard(() => { pendingSay = ''; toTitle(); }), true);
  $('game').addEventListener('pointerdown', () => { if (screen === 'ending' && endT > 0.8) endT = 99; });

  on('legsBtn', () => {
    const d = progress.data, u = prefs.skip || params.has('unlock') ? LEGS.length - 1 : unlocked(d);
    $('legList').replaceChildren(...LEGS.map((L, i) => {
      const b = document.createElement('button'); b.className = 'leg'; b.disabled = i > u; b.dataset.leg = i;
      const th = THEMES[L.theme]; b.style.setProperty('--a', th.sky[1]); b.style.setProperty('--b', th.under);
      b.innerHTML = `<div class="n">${L.n}D</div><b></b><span></span><span class="st"></span>`;
      b.children[1].textContent = L.name; b.children[2].textContent = `${placeName(L.from)} → ${placeName(L.to)}`;
      b.children[3].textContent = i > u ? '🔒 Locked' : '★'.repeat(d.stars[i]) + '☆'.repeat(3 - d.stars[i]) + (d.times[i] ? `  ${fmt(d.times[i] / 10)}` : '');
      b.onclick = () => { sound.ui(); startLeg(i); };
      return b;
    }));
    open('legsMenu');
  });
  on('who', () => {
    const shots = view.portraits(CAST.length);
    $('crew').replaceChildren(...CAST.map((c, i) => {
      const b = document.createElement('button'); b.className = 'mate'; b.style.setProperty('--c', c.robe2); b.setAttribute('aria-pressed', i === prefs.look);
      b.innerHTML = '<img alt=""><b></b><span></span>'; b.children[0].src = shots[i]; b.children[1].textContent = `${c.name}, ${c.age}`; b.children[2].textContent = c.bio;
      b.onclick = () => { prefs.look = i; save(); sound.play('murmur', 0.5, 0.9 + (i % 4) * 0.08); [...$('crew').children].forEach((x, j) => x.setAttribute('aria-pressed', j === i)); startDemo(); };
      return b;
    }));
    open('crewMenu');
  });

  // settings
  const ranges = { oSfx: 'sfx', oMusic: 'music', oShake: 'shake', oFlash: 'flash' };
  const checks = { oMute: 'muted', oMotion: 'motion', oBuzz: 'buzz', oAuto: 'auto', oTap: 'tap', oHints: 'hints', oChatter: 'chatter', oCaptions: 'captions', oLarge: 'large', oSlow: 'slow', oGhost: 'ghost', oSkip: 'skip' };
  const selects = { oGuide: 'guide', oQuality: 'quality', oSpeed: 'speed' };
  function applyPrefs() {
    Object.assign(view.prefs, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion ? 1 : 0, guide: prefs.guide });
    hud.guide = prefs.guide; hud.captions = prefs.captions; if (!prefs.captions) $('caption').hidden = true;
    body.classList.toggle('large', prefs.large); body.classList.toggle('still', !prefs.motion);
    if (!prefs.hints) hud.hint(null);
    if (me && run) { Object.assign(me.assist, assist()); if (mode !== 'race' && isAssisted()) assisted = true; }
    sound.apply(); hud.keys();
  }
  function fillSettings() {
    for (const id in ranges) $(id).value = Math.round(prefs[ranges[id]] * 100);
    for (const id in checks) $(id).checked = prefs[checks[id]];
    for (const id in selects) $(id).value = String(prefs[selects[id]]);
    drawKeys();
  }
  function openSettings() { fillSettings(); $('keyWarn').textContent = ''; open('settingsMenu'); }
  for (const id in ranges) $(id).addEventListener('input', e => { prefs[ranges[id]] = e.target.value / 100; applyPrefs(); save(); });
  $('oSfx').addEventListener('change', () => sound.ui());
  for (const id in checks) $(id).addEventListener('change', e => { prefs[checks[id]] = e.target.checked; applyPrefs(); save(); sound.ui(); });
  for (const id in selects) $(id).addEventListener('change', e => {
    const k = selects[id]; prefs[k] = k === 'quality' ? e.target.value : +e.target.value; applyPrefs(); save();
    if (k === 'quality') { const q = pickQuality(prefs.quality); view.setQuality(q); }
  });
  let binding = null;
  function drawKeys() {
    const out = [];
    for (const a in ACTIONS) {
      const s = document.createElement('span'); s.textContent = ACTIONS[a][0];
      const b = document.createElement('button'); b.textContent = keyName(keys[a]); b.dataset.a = a; b.setAttribute('aria-label', `${ACTIONS[a][0]}: ${keyName(keys[a])}`);
      b.onclick = () => { drawKeysReset(); binding = a; b.textContent = 'Press a key'; b.classList.add('wait'); };
      out.push(s, b);
    }
    $('keyList').replaceChildren(...out);
  }
  function drawKeysReset() { if (binding) { binding = null; } for (const b of $('keyList').querySelectorAll('button')) { b.classList.remove('wait'); b.textContent = keyName(keys[b.dataset.a]); } }
  $('settingsMenu').addEventListener('keydown', e => {
    if (!binding) return;
    e.preventDefault(); e.stopPropagation();
    const code = codeOf(e);
    if (code === 'Escape' || code === 'Tab' || !code) { drawKeysReset(); return; }
    const clash = Object.keys(keys).find(k => k !== binding && keys[k] === code);
    $('keyWarn').textContent = clash ? `${keyName(code)} was on “${ACTIONS[clash][0]}”, so the two swapped.` : '';
    if (clash) keys[clash] = keys[binding];
    keys[binding] = code; const a = binding; binding = null; save(); applyPrefs(); drawKeys();
    $('keyList').querySelector(`[data-a=${a}]`).focus();
  });
  $('settingsMenu').addEventListener('close', () => { binding = null; });
  on('keyReset', () => { Object.assign(keys, defKeys); binding = null; $('keyWarn').textContent = ''; save(); applyPrefs(); drawKeys(); });

  const fit = () => { view.resize(); const w = innerWidth, h = innerHeight, touch = body.classList.contains('touch'); view.inset = w < h ? [0, 0.1] : touch ? [0.04, 0.02] : [0.06, 0.05]; };
  fit(); addEventListener('resize', fit);
  lifecycle(() => { input.clear(); if (screen === 'play') pause(); }, () => { last = performance.now(); acc = 0; });
  $('view').addEventListener('webglcontextlost', e => { e.preventDefault(); if (screen === 'play') pause(); });

  progress.mount({ hosts: [$('boardHost'), $('boardHost2')], boards: { 'drift-v1': 'Endless drift' }, describe, apply: () => { refreshTitle(); publish(); }, ready: c => live.setClient(c) });

  applyPrefs();
  toTitle();
  view.update(0.016); view.render();
  $('loading').classList.add('gone'); setTimeout(() => { $('loading').hidden = true; }, 450);
  if (debug || quick) window.nd = { get run() { return run; }, get me() { return me; }, get race() { return race; }, get drift() { return drift; }, get screen() { return screen; }, view, hud, live, input, sound, T, prefs, startLeg, startDrift, startRace, act,
    auto(on = true) { pilot = on ? new Bot(run, me, { perfect: true, delay: 0 }) : null; holdPilot = false; }, speed(s) { speed = s; },
    finish() { me.shift = null; me.p = run.level.goal.slice(); me.prev = me.p.slice(); run.arrive(me); drain(); },
    warp(p) { me.shift = null; me.p = p.slice(); me.prev = p.slice(); me.track(); run.refocus(me, true); view.snapCam = true; } };
  requestAnimationFrame(t => { last = t; frame(t); });
}
