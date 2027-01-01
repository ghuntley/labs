// Just Send It! — screens, the frame loop and glue between the parts.
import { createProgress, lifecycle } from '../../progress.js';
import { T } from './tuning.js';
import { CUP } from './cup.js';
import { View } from './gfx/view.js';
import { icon } from './gfx/icons.js';
import { portraits } from './gfx/portrait.js';
import { createRace, advance, between, tick, skipTo, summary, standings } from './race.js';
import { press, clearInput } from './sim.js';
import { Input } from './input.js';
import { Hud, $, fmt } from './hud.js';
import { Sound } from './audio.js';
import { Live, BOARD } from './net.js';
import { format, settle, medalCount, unlocked } from './records.js';
import { SKINS, DISTRICTS, EMOTES, MEDALS } from './content.js';
import { loadPrefs, savePrefs, renderSettings, renderHelp, renderGarage, renderResults, renderTable, renderPlace } from './ui.js';
import { clamp } from './rng.js';

const Q = new URLSearchParams(location.search);

export function boot() {
  if (Q.has('trailer')) return import('./trailer.js').then(m => m.start());
  const prefs = loadPrefs();
  const body = document.body;
  const quick = Q.has('quick'), fixedSeed = Q.has('seed') ? Number(Q.get('seed')) >>> 0 : null;
  const coarse = matchMedia('(pointer: coarse)').matches;

  // ------------------------------------------------------------ setup
  const view = new View($('scene'), prefs.quality !== 'auto' ? prefs.quality : Q.get('q') || (coarse ? 'medium' : 'high'));
  const progress = createProgress('just-send-it', format);
  let rec = progress.data;
  const G = { screen: 'loading', race: null, mode: 'solo', runs: 0, endT: 0, timeScale: 1, stop: 0, slowT: 0, result: null, cheerI: 0, pics: [], lessons: new Set(), lesson: null };
  const sound = new Sound({ muted: prefs.muted, music: prefs.music, sfx: prefs.sfx, onCaption: t => hud.caption(t) });
  const input = new Input({ binds: prefs.binds, active: () => G.screen === 'play', onPress: act, onDevice: () => paintDevice() });
  const hud = new Hud(view, input, prefs);
  hud.taught = new Set(quick ? [] : prefs.seen);
  hud.onIffy = mood => sound.play('iffy', 0.7, mood === 'shock' ? 4 : mood === 'angry' ? -4 : 0);
  let live = null;
  if (quick || Q.has('debug')) window.__jsi = { G, view, hud, sound, input, prefs, get live() { return live; }, T };

  $('mute').innerHTML = icon('sound'); $('pause').innerHTML = icon('pause'); $('t-cheer').innerHTML = icon('cheer');
  const [bl, br] = document.querySelectorAll('#steer-pad .tc'); bl.innerHTML = icon('left'); br.innerHTML = icon('right');
  input.bindSurface($('surface'), $('touch'));

  function paintDevice() {
    const touch = input.device === 'touch';
    body.classList.toggle('touch', touch);
    $('touch').hidden = !(touch && G.screen === 'play');
  }
  function applyPrefs(k) {
    view.settings.shake = prefs.shake; view.settings.flash = prefs.flash; view.settings.motion = prefs.motion ? 1 : 0;
    view.fx.flash = 0.25 + prefs.flash * 0.75;
    body.classList.toggle('calm', !prefs.motion); body.classList.toggle('big', prefs.big);
    sound.setMuted(prefs.muted); sound.setVolume('music', prefs.music); sound.setVolume('sfx', prefs.sfx);
    $('mute').innerHTML = icon(prefs.muted ? 'mute' : 'sound'); $('mute').setAttribute('aria-pressed', prefs.muted); $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute' : 'Mute');
    if (k === 'binds') input.setBinds(prefs.binds);
    if (k === 'quality') view.setQuality(prefs.quality === 'auto' ? (coarse ? 'medium' : 'high') : prefs.quality);
    if (k === 'hints' && prefs.hints) { hud.taught.clear(); prefs.seen = []; }
    if (k) savePrefs(prefs);
  }
  applyPrefs();

  function show(screen) {
    G.screen = screen; body.dataset.screen = screen;
    $('title').hidden = screen !== 'title'; $('over').hidden = screen !== 'over';
    $('hud').hidden = !(screen === 'play' || screen === 'paused' || screen === 'ending');
    $('tags').hidden = $('hud').hidden;
    $('pause').hidden = screen !== 'play';
    if (screen !== 'play') { input.clear(); if (G.race) clearInput(G.race.me); }
    paintDevice();
  }
  const buzz = ms => { if (!prefs.haptics) return; try { if (input.device === 'touch') navigator.vibrate?.(ms); else if (input.device === 'pad') navigator.getGamepads?.()[0]?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: 0.6, weakMagnitude: 0.4 })?.catch?.(() => {}); } catch { /* unsupported */ } };

  // ------------------------------------------------------------ title
  function layout() {
    view.resize();
    const tall = innerWidth <= 760 || innerWidth < innerHeight;
    view.offset = G.screen === 'over' || G.screen === 'ending' ? (tall ? [0, -0.32] : [innerHeight < 520 ? -0.35 : -0.24, 0.02]) : tall ? [0, -0.06] : [0.2, 0.04];
  }
  addEventListener('resize', layout);

  function paintTitle() {
    if (!unlocked(rec, prefs.skin)) prefs.skin = 0;
    const s = SKINS[prefs.skin];
    $('hero-name').textContent = s.name; $('hero-blurb').textContent = s.blurb;
    $('garage-n').textContent = `${medalCount(rec)}/${MEDALS.length}`;
    $('record').textContent = rec.races ? `Best ${fmt(rec.best)} glory · ${rec.wins} ${rec.wins === 1 ? 'win' : 'wins'} · ${rec.races} ${rec.races === 1 ? 'race' : 'races'}` : '';
    body.dataset.best = rec.best; body.dataset.races = rec.races; body.dataset.skin = prefs.skin;
  }
  function toTitle() {
    live?.leave(); closeAll();
    G.race = null; G.result = null; hud.race = null;
    for (const k of ['score', 'state', 'mode', 'net', 'peers', 'dist', 'leg', 'vibes', 'sends', 'place', 'seed', 'time', 'field', 'target', 'x', 'stalls', 'presses']) delete body.dataset[k];
    body.classList.remove('full');
    const demo = createRace({ seed: 11, skin: prefs.skin, bots: 0, countdown: 99 });
    demo.me.s = 40; demo.me.x = -3;
    stage(demo, 'title');
    show('title'); layout(); paintTitle();
    sound.music('menu'); sound.mix({ lead: 1, hype: 0, muffle: 0, wind: 0 });
    progress.menu();
    if (input.device !== 'touch') $('play').focus({ preventScroll: true });
  }
  function stage(race, mode) {
    view.load(race); view.mode = mode; view.cam.orbit = 0.6; view.cam.snap = true; view.focus = null; view.hide = null; view.things.root.visible = false;
    const a = view.actor(race.me); a.forcePose = 'idle'; a.faceYaw = Math.PI + 0.75; a.yaw = undefined;
    view.noRing = false; hudClearTint();
  }
  const hudClearTint = () => { $('tint').style.setProperty('--hurt', 0); $('tint').style.setProperty('--glow', 0); };

  // ------------------------------------------------------------ racing
  const newSeed = () => fixedSeed ?? ((Math.random() * 2 ** 32) >>> 0);
  function makeRace(seed, mode, o = {}) {
    const assist = mode === 'solo' ? prefs.assist : '0';
    const race = createRace({ seed, skin: prefs.skin, assist: assist === 'slow' ? 1 : +assist || 0, auto: quick ? { skill: 0.95, dither: 0 } : null, countdown: o.countdown ?? (quick ? 1 : T.countdownSec) });
    race.assisted = assist !== '0'; race.rate = assist === 'slow' ? 0.8 : 1; race.mode = mode;
    return race;
  }
  function enter(race) {
    G.race = race; G.lesson = null; G.endT = 0; G.stop = 0; G.slowT = 0; G.result = null; G.runs++; G.recorded = false;
    view.load(race); view.mode = 'chase'; view.focus = null; view.hide = null;
    hud.reset(race);
    const st = race.mode === 'solo' ? 'off' : !live && G.noSdk ? 'offline' : 'joining';
    hud.net(st, 0); body.dataset.net = race.mode === 'solo' ? 'solo' : st;
    show('play'); layout();
    document.activeElement?.blur?.();
    progress.start(BOARD);
    body.dataset.runs = G.runs; body.dataset.mode = race.mode; body.dataset.seed = race.seed;
    sound.music(DISTRICTS[race.me.leg].id);
    if (race.t < 0 && race.t > -3.05) { const n = Math.ceil(-race.t); if (Math.abs(race.t + n) < 0.5) { hud.count(n); sound.play('count'); } }
    publish();
  }
  function start(mode) {
    closeAll();
    G.mode = mode;
    live?.leave();
    const race = makeRace(newSeed(), mode);
    enter(race);
    if (mode === 'live') { if (live) live.play(); else G.wantLive = true; }
  }

  function act(a, e) {
    const race = G.race;
    if (a === 'menu') {
      if (e.code === 'KeyM') return toggleMute();
      if ((e.code === 'Enter' || e.code === 'Space') && !e.target.closest?.('button, a')) { e.preventDefault(); if (G.screen === 'title') start('live'); else if (G.screen === 'over' && G.overT > 0.8) again(); }
      if (e.code === 'KeyR' && G.screen === 'over') again();
      return;
    }
    if (a === 'confirm' || a === 'back' || a === 'up' || a === 'down') return padMenu(a);
    if (G.screen !== 'play') return;
    if (a === 'pause') return pause();
    if (a === 'mute') return toggleMute();
    if (a === 'cheer') { const k = G.cheerI++ % EMOTES.length; if (race.t - (G.cheerAt ?? -9) > 0.8 || race.t < G.cheerAt) { G.cheerAt = race.t; hud.say(race.me, EMOTES[k]); sound.play('cheer', 0.8); live?.emote(k); view.actors.get('me')?.c.kick(4); } return; }
    if (a === 'send') {
      const me = race.me;
      if (race.t < 0) { const c = view.actors.get('me')?.c; if (c && !c.flipLeft) { c.kick(5); sound.play('hop', 0.5); } return; }
      G.pressed = (G.pressed ?? 0) + 1;
      if (!press(me) && (me.state === 'ride' || me.state === 'tumble' || me.state === 'fumble')) { sound.play('refuse', 0.5); view.actors.get('me')?.c.kick(2); }
      drain();
    }
  }
  function padMenu(a) {
    const root = [...document.querySelectorAll('dialog[open]')].pop() ?? (G.screen === 'over' ? $('over') : G.screen === 'title' ? $('title') : null);
    if (!root) return;
    const items = [...root.querySelectorAll('button:not([disabled]), select, input')].filter(n => n.getClientRects().length);
    const i = items.indexOf(document.activeElement);
    if (a === 'confirm') (items[i] ?? items[0])?.click();
    else if (a === 'back') { if (root.id === 'd-pause') resume(); else if (root.tagName === 'DIALOG') root.close(); }
    else items[(i + (a === 'down' ? 1 : -1) + items.length) % items.length]?.focus();
  }

  function drain() {
    const race = G.race; if (!race?.events.length) return;
    const evs = race.events; race.events = [];
    for (const e of evs) {
      view.onEvent(e); hud.onEvent(e);
      const mine = e.r === race.me;
      if (mine || !e.r) {
        sound.event(e);
        feel(e);
      } else if (e.type === 'smash' && Math.abs(e.r.s - race.me.s) < 25) sound.play(e.thing.type === 'pins' ? 'strike' : 'smash', 0.25);
      if (mine && e.type === 'launch' && e.thing.mega && !e.thing.final) { sound.preload(DISTRICTS[e.thing.leg + 1].id); }
      if (mine && e.type === 'land' && e.mega && !e.gap.final) sound.music(DISTRICTS[e.gap.leg + 1].id);
      if (e.type === 'go') sound.preload(DISTRICTS[Math.min(3, race.me.leg + 1)].id);
    }
  }
  function feel(e) {
    const solo = !G.race.referee || G.race.peers.length === 0;
    const stop = ms => { if (T.feel.hitStop && solo) G.stop = Math.max(G.stop, ms / 1000); };
    switch (e.type) {
      case 'smash': if (!e.thing.loose) { stop(e.thing.type === 'wall' ? T.hitStopHeavyMs : T.hitStopLightMs); buzz(40); } break;
      case 'hit': stop(T.hitStopHeavyMs); buzz(120); break;
      case 'call':
        // First race only: time stretches for a beat so the lesson lands.
        if (!rec.races && prefs.hints && solo && !quick && ['gap', 'wall', 'doors'].includes(e.thing.type) && !G.lessons.has(e.thing.type)) { G.lessons.add(e.thing.type); G.lesson = e.thing; }
        break;
      case 'send': G.lesson = null; buzz(e.grade === 'fearless' ? 30 : 15); break;
      case 'chain': buzz(20); break;
      case 'launch': if (e.thing.final && T.feel.slowMo && prefs.motion && solo) G.slowT = T.slowMoSec * 1.6; break;
      case 'land': if (e.big) buzz(e.mega ? 80 : 25); break;
      case 'full': case 'gold': case 'button': buzz([30, 40, 60]); break;
    }
  }

  // ------------------------------------------------------------ pause & dialogs
  const dialogs = [...document.querySelectorAll('dialog')];
  function closeAll() { for (const d of dialogs) if (d.open) d.close(); input.capture = null; }
  function open(id) { const d = $(id); if (!d.open) d.showModal(); d.querySelector('.scroll')?.scrollTo(0, 0); }
  for (const d of dialogs) {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) { sound.play('back'); d.close(); } });
    d.addEventListener('close', () => { input.capture = null; });
  }
  $('d-pause').addEventListener('cancel', e => { e.preventDefault(); resume(); });
  $('d-pause').addEventListener('close', () => { if (G.screen === 'paused') resume(); });

  function pause() {
    if (G.screen !== 'play') return;
    const shared = G.race.referee && G.race.peers.length > 0;
    G.wasShared = !!shared;
    show('paused');
    $('dp-note').textContent = shared ? 'The live race carries on without you. Jump back in quickly!' : ['Pausing is technically overthinking. We won’t tell.', 'Take a breath. Not too many.', 'Iffy approves of this pause. Suspicious.'][G.runs % 3];
    $('restart').hidden = G.mode === 'live' && !!shared;
    if (G.mode === 'live') { live?.leave(); G.wantLive = false; }
    sound.mix({ lead: 1, hype: 0, muffle: 0.8, wind: 0 });
    open('d-pause'); $('resume').focus({ preventScroll: true });
  }
  function resume() {
    if (G.screen !== 'paused') return;
    show('play'); closeAll(); last = performance.now();
    document.activeElement?.blur?.();
    if (G.mode === 'live') { if (live) live.play(); else G.wantLive = true; }
  }

  // ------------------------------------------------------------ finishing
  function conclude() {
    const race = G.race; if (!race || G.recorded) return;
    G.recorded = true;
    const run = summary(race); run.length = race.course.length;
    G.result = run;
    let res = { earned: [], skins: [], best: false, next: rec };
    if (!race.late || run.finished) {
      res = settle(rec, run);
      if (race.late) { res.next.best = rec.best; res.best = false; }
      rec = res.next;
    }
    G.res = res;
    const ranked = run.finished && !race.late && !race.assisted && !quick;
    progress.finish(ranked ? run.score : null, res.next);
    if (!quick) { prefs.seen = [...hud.taught]; savePrefs(prefs); }
    body.dataset.best = rec.best; body.dataset.races = rec.races;
  }
  function end() {
    if (G.screen !== 'play') return;
    conclude();
    G.endT = G.race.me.finished ? (quick ? 0.3 : 2.6) : 1.2;
    if (!G.race.me.finished) { hud.pop('TIME!', { kind: 'meh', sub: 'The race is over', hold: 2 }); sound.play('lose'); }
    show('ending');
  }
  function results() {
    const run = G.result, race = G.race;
    show('over'); layout();
    renderResults(run, G.res);
    G.overT = 0; G.tally = 0;
    view.mode = 'podium'; view.cam.orbit = 0.5; view.hide = r => r !== race.me; hudClearTint(); body.classList.remove('full');
    const a = view.actor(race.me); a.forcePose = run.finished ? 'cheer' : 'slump';
    $('again').querySelector('.lbl').textContent = 'GO AGAIN!'; $('again-sub').textContent = ''; $('again').disabled = false;
    if (G.res.earned.length || G.res.skins.length) setTimeout(() => G.screen === 'over' && sound.play('medal', 0.8), 900);
    sound.music('menu'); sound.mix({ lead: 1, hype: 0, muffle: 0, wind: 0 });
    progress.menu();
    publish();
    if (input.device !== 'touch') $('again').focus({ preventScroll: true });
  }
  function again() {
    if (G.screen !== 'over') return;
    if (G.mode === 'live' && live?.online && live.humans > 1) {
      live.again();
      if (G.screen === 'over') { $('again').disabled = true; $('again').querySelector('.lbl').textContent = 'READY!'; G.queuedAt = G.overT; }
      return;
    }
    start(G.mode);
  }

  // ------------------------------------------------------------ live glue
  function goLive(client) {
    live = new Live(client, {
      race: () => G.race,
      adopt: ({ seed, t, s, late }) => {
        if (G.mode !== 'live' || !['play', 'over'].includes(G.screen)) return null;
        const race = makeRace(seed, 'live', { countdown: Math.max(0, -t) });
        race.t = t; race.late = late;
        if (t > 1.5) skipTo(race, t, s);
        enter(race);
        if (t > 1.5) { hud.toast(late ? 'Dropped into a live race in progress!' : 'Joined the live race!'); hud.after(0.5, () => hud.legBanner(race.me.leg)); }
        return race;
      },
      status: (st, n) => {
        if (G.race?.mode !== 'live') return;
        const s = st === 'waiting' && !(live?.shared?.round && (live.shared.closed || live.clock() > live.shared.endAt - CUP.cutoffMs || live.queued)) ? 'joining' : st;
        hud.net(s, n); body.dataset.net = s;
      },
      toast: m => hud.race && hud.toast(m),
      emote: (p, k) => { if (hud.race) { hud.say(p, EMOTES[k]); sound.play('cheer', 0.5, 3); } },
      peerSend: p => { const a = view.actors.get(p.id); if (a && (p.pose === 'fly' || p.pose === 'soar')) a.c.flip(); },
      closed: race => { if (race === G.race && G.screen === 'play') end(); },
    });
    if (G.wantLive && G.mode === 'live' && G.screen === 'play') live.play();
    G.wantLive = false;
  }

  // ------------------------------------------------------------ wiring
  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', e => { sound.play(snd); fn(e); });
  function toggleMute() { prefs.muted = !prefs.muted; applyPrefs('muted'); }
  click('play', () => start('live')); click('solo', () => start('solo'));
  const help = () => { renderHelp(prefs); open('d-help'); };
  const settings = () => { renderSettings(prefs, input, applyPrefs, G.screen === 'paused'); open('d-settings'); };
  const garage = () => {
    if (!G.pics.length) { try { G.pics = portraits(view); } catch { G.pics = []; } }
    const paint = () => renderGarage(rec, prefs, G.pics, i => {
      if (i < 0) return sound.play('refuse');
      sound.play('cheer', 0.6); prefs.skin = i; savePrefs(prefs); paintTitle();
      view.race.me.skin = i; const a = view.actor(view.race.me); a.forcePose = 'wave'; a.faceYaw = Math.PI + 0.75;
      paint(); $('skins').children[i].focus({ preventScroll: true });
    });
    paint(); open('d-garage');
  };
  click('help', help); click('p-help', help); click('settings', settings); click('p-settings', settings); click('garage', garage); click('hero-card', garage);
  click('mute', toggleMute); click('pause', pause); click('resume', resume); click('restart', () => start(G.mode)); click('quit', toTitle, 'back');
  click('again', again); click('home', toTitle, 'back');
  $('title').addEventListener('pointerdown', () => sound.preload('suburb'), { once: true });

  lifecycle(() => { if (G.screen === 'play') pause(); input.clear(); }, () => { last = performance.now(); });

  // ------------------------------------------------------------ loop
  function publish() {
    const race = G.race; if (!race) return;
    const me = race.me, d = body.dataset;
    d.score = me.score; d.state = me.state; d.dist = Math.floor(me.s); d.leg = me.leg; d.vibes = Math.round(me.vibes); d.sends = me.stats.sends;
    d.peers = race.peers.length; d.time = race.t.toFixed(1); d.x = me.x.toFixed(1); d.place = hud.place ?? 1; d.target = me.target && me.locked ? me.target.type : '';
    d.field = standings(race).length; d.stalls = me.stats.stalls; d.presses = G.pressed ?? 0;
    if (race.mode === 'solo') d.net = 'solo'; else if (!live) d.net = G.noSdk ? 'offline' : 'joining';
  }

  // ?quick=1 is a test hook: an autopilot plays at speed once any live join
  // has settled, skipping the middle of the early legs.
  function quickStep(race, dt) {
    if (race.referee) { body.dataset.joined = '1'; G.noWait = true; }
    if (G.noWait && live?.active && (G.held = (G.held ?? 0) + dt) > 1.5) live.leave();
    if (race.referee || (race.mode === 'live' && !G.noWait && !G.noSdk && race.t < 6)) return advance(race, dt);
    for (let i = 0; i < 4; i++) advance(race, dt);
    const me = race.me, L = race.course.legs[me.leg], into = me.s - L.s0;
    if (me.state === 'run' && me.leg < 3 && into > (me.leg ? 80 : 200) && me.s < L.megaAt - 60) {
      drain();
      for (let n = 0; n < 4000 && me.s < L.megaAt - 45 && !race.over; n++) { tick(race, T.stepSec); for (const e of race.events) if (e.r === me && e.type === 'perk') hud.addPerk(e.perk); race.events = []; }
      view.cam.init = false; view.things.reset(); view.trail.pts = [];
    }
  }

  let last = performance.now(), pubT = 0, perf = { t: 0, n: 0, slow: 0 };
  function frame(now) {
    requestAnimationFrame(frame);
    const rdt = clamp((now - last) / 1000, 0, 0.1); last = now;
    input.poll();
    const race = G.race;
    if (G.screen === 'play' || G.screen === 'ending' || G.screen === 'over') {
      let dt = rdt * (race.rate ?? 1);
      if (G.stop > 0) { G.stop -= rdt; dt = 0; }
      else if (G.lesson && G.screen === 'play') { if (race.me.target !== G.lesson || race.peers.length || !['run', 'hop'].includes(race.me.state)) G.lesson = null; else if (race.me.t - race.me.seen.get(G.lesson.id) > 0.12) dt *= T.lessonScale; }
      else if (G.slowT > 0) { G.slowT -= rdt; dt *= G.slowT > 0.3 ? T.slowMoScale : 1 - (1 - T.slowMoScale) * (G.slowT / 0.3); }
      if (G.screen === 'play') race.me.steer = race.brains.has(race.me) ? race.me.steer : input.steer;
      if (!(G.screen === 'over' && !race.referee)) {
        if (quick && G.screen === 'play') quickStep(race, rdt); else advance(race, dt);
      }
      live?.update(rdt);
      if (G.race !== race) { view.frame(rdt); return; }
      drain();
      const me = race.me;
      if (G.screen === 'play') {
        if (me.finished || race.over) end();
        const stalled = me.state === 'stall' && me.stall.counted;
        sound.mix({ lead: me.vibes < T.vibesLow ? 0.25 : 1, hype: me.full > 0 || me.flight?.gap.mega ? 1 : 0, muffle: stalled ? 0.75 : 0, wind: clamp((me.v - 18) / 20, 0, 1) * (me.flight ? 1 : 0.5) });
        if ((G.stepT = (G.stepT ?? 0) - dt) < 0 && me.state === 'run' && me.v > 5) { G.stepT = 0.19; sound.play('step', 0.5); }
      }
      if (G.screen !== 'over') hud.update(rdt);
      if (G.screen === 'ending' && (G.endT -= rdt) <= 0) results();
      if (G.screen === 'over') tickResults(rdt);
      if (G.screen === 'over' || quick) view.frame(G.screen === 'over' ? rdt : dt, rdt);
      else between(race, clamp(race.acc / T.stepSec, 0, 1), () => view.frame(dt, rdt));
      adapt(rdt);
    } else if (G.screen === 'title') {
      const a = view.actors.get('me'); G.idle = (G.idle ?? 0) + rdt;
      if (a) a.forcePose = G.idle % 9 > 6.5 ? 'wave' : G.idle % 9 > 5.6 && G.idle > 9 ? 'cheer' : 'idle';
      view.frame(rdt);
    } else if (G.screen === 'paused' && G.redraw) view.frame(0, 0);
    G.redraw = false;
    if ((pubT -= rdt) <= 0) { pubT = 0.1; publish(); }
  }
  addEventListener('resize', () => { G.redraw = true; });

  function tickResults(dt) {
    G.overT += dt;
    const run = G.result, k = clamp(G.overT / 1.1, 0, 1), val = Math.round(run.score * (1 - (1 - k) ** 3));
    if (val !== G.shownTally) { G.shownTally = val; $('r-score').textContent = fmt(val); if ((G.tally -= dt) < 0 && k < 1) { G.tally = 0.06; sound.play('tally', 0.6, k * 12); } }
    const race = G.race;
    if (race.mode === 'live' && (G.tabT = (G.tabT ?? 0) - dt) < 0) {
      G.tabT = 0.5;
      const tab = standings(race); renderTable(tab);
      if (race.finalPeers || race.referee) renderPlace(run, tab.findIndex(r => r.me) + 1, tab.length);
      if (live?.queued) {
        const w = live.shared, left = w ? Math.max(0, ((w.closed ? w.endAt + CUP.podiumMs : w.endAt) - live.clock()) / 1000) : 0;
        $('again-sub').textContent = w ? `Next live race in ${Math.ceil(left)}s` : 'Connecting…';
        const waited = G.overT - G.queuedAt;
        if ((!live.online && waited > 4) || waited > 45 || (w && !w.closed && waited > 3 && w.rows.some(r => r.id === live.seat && !r.f))) start('live');
      } else if (live?.online && live.humans > 1) $('again-sub').textContent = `with ${live.humans - 1} live ${live.humans > 2 ? 'rivals' : 'rival'}`;
      else $('again-sub').textContent = '';
    }
  }

  // Step quality down if frames run long.
  function adapt(dt) {
    if (prefs.quality !== 'auto' || G.screen !== 'play' || Q.has('q')) return;
    perf.t += dt; perf.n++;
    if (perf.t < 3) return;
    const avg = perf.t / perf.n; perf.t = perf.n = 0;
    perf.slow = avg > 1 / 38 ? perf.slow + 1 : 0;
    if (perf.slow >= 2 && view.q.name !== 'low') { view.setQuality(view.q.name === 'high' ? 'medium' : 'low'); if (view.q.name === 'low') { view.sun.castShadow = false; } perf.slow = 0; }
  }

  $('loading').hidden = true;
  toTitle();
  progress.mount({
    hosts: [$('title').querySelector('.menu'), $('home')],
    boards: { [BOARD]: 'Most glory in one race' }, describe: format.describe,
    apply: d => { rec = d; paintTitle(); },
    ready: client => goLive(client),
  });
  // If the SDK never arrives, say so on the button rather than waiting.
  setTimeout(() => { if (!live) { G.noSdk = true; $('play-sub').textContent = 'Offline · racing bots for now'; if (G.race?.mode === 'live') hud.net('offline', 0); } }, 6000);
  body.dataset.ready = '1';
  requestAnimationFrame(t => { last = t; frame(t); });
}
