import { createProgress, lifecycle, storage, read } from '../../progress.js';
import { audioSession } from '../../audio-session.js';
import { T } from './tuning.js';
import { Rally } from './rally.js';
import { View } from './view.js';
import { Overlay, hex } from './overlay.js';
import { Sound } from './sound.js';
import { Input, DEFAULT_KEYS, ACTION_NAMES, keyLabel, cleanKeys, codeOf } from './input.js';
import { Hud, $, fmt, text, show, h, frogFace, missionList, retrigger } from './ui.js';
import { saveFormat, normalise, settle, track, nextUnlock, isUnlocked } from './meta.js';
import { SKINS, SEAT_COLORS } from './skins.js';
import { Live, encode, packRow, BOARD } from './net.js';
import { narrate, gateBanner, causeText, DEATHS, QUIPS, BIOME_COLORS, pick } from './quips.js';
import { BIOMES, STAGE, stageOf, isWater } from './course.js';

const params = new URLSearchParams(location.search);
const body = document.body;
const PREFS = 'frog-crossing.settings-v2';

// ---------------------------------------------------------------- settings
const reducedOS = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEFAULTS = { music: 70, sfx: 90, muted: false, captions: false, reduced: reducedOS, shake: 80, flash: 80, haptics: true,
  online: true, bots: true, hints: true, speed: 100, relaxed: false, toggle: false, touch: 'auto', quality: 'auto', skin: 0, keys: DEFAULT_KEYS, taught: [] };
function loadPrefs() {
  const raw = read(PREFS) ?? {}, out = { ...DEFAULTS };
  for (const [k, d] of Object.entries(DEFAULTS)) if (typeof raw[k] === typeof d && raw[k] !== null) out[k] = raw[k];
  for (const k of ['music', 'sfx', 'shake', 'flash']) out[k] = Math.max(0, Math.min(100, Math.round(out[k]) || 0));
  out.speed = Math.max(50, Math.min(100, Math.round(out.speed / 10) * 10 || 100));
  if (!['auto', 'on', 'off'].includes(out.touch)) out.touch = 'auto';
  if (!['auto', 'low', 'medium', 'high'].includes(out.quality)) out.quality = 'auto';
  if (!SKINS[out.skin]) out.skin = 0;
  out.keys = cleanKeys(out.keys);
  out.taught = Array.isArray(out.taught) ? out.taught.filter(s => typeof s === 'string').slice(0, 20) : [];
  return out;
}

export function boot() {
  if (params.get('trailer') === '1') return import('./capture.js').then(m => m.capture(params));
  start();
}

function start() {
  const prefs = loadPrefs();
  const savePrefs = () => storage.set(PREFS, JSON.stringify(prefs));
  const progress = createProgress('frog-crossing', saveFormat);
  let save = normalise(progress.data);

  const overlay = new Overlay($('overlay'));
  const view = new View($('scene'), { quality: prefs.quality, overlay });
  const hud = new Hud();
  const sound = new Sound();
  const session = audioSession({ muted: prefs.muted, connect: (ctx, out) => sound.attach(ctx, out) });
  sound.caption = msg => { if (prefs.captions && screen === 'play') hud.caption(msg); };

  let screen = 'title', rally = null, run = 0, runInfo = null, live = null;
  let acc = 0, last = 0, stopT = 0, slowT = 0, endT = 0, sendT = 0, overAt = 0;
  let touchSeen = matchMedia('(pointer: coarse)').matches;
  const fixedSeed = Number(params.get('seed')) >>> 0;
  const newSeed = () => fixedSeed || ((Math.random() * 2 ** 32) >>> 0) || 1;

  // ---------------------------------------------------------------- settings → engine
  function apply() {
    view.settings.shake = prefs.reduced ? 0 : prefs.shake / 100;
    view.settings.flash = prefs.reduced ? Math.min(0.3, prefs.flash / 100) : prefs.flash / 100;
    view.settings.motion = prefs.reduced ? 0 : 1;
    hud.flash = view.settings.flash;
    body.classList.toggle('calm', prefs.reduced);
    body.classList.toggle('touch', touchSeen || prefs.touch === 'on');
    body.classList.toggle('pads', prefs.touch !== 'off');
    sound.setVolume(prefs.music / 100, prefs.sfx / 100);
    session.mute(prefs.muted);
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').setAttribute('aria-label', prefs.muted ? 'Unmute' : 'Mute');
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    input.toggleLeap = prefs.toggle;
    input.setKeys(prefs.keys);
    const k = a => `<kbd>${keyLabel(prefs.keys[a][0])}</kbd>`;
    $('keys').innerHTML = `<span>${k('up')}${k('left')}${k('down')}${k('right')}Hop</span><span>${k('leap')}Hold to leap</span><span>${k('tongue')}Tongue</span>`;
    layout();
  }
  const isTouch = () => body.classList.contains('touch');
  function layout() {
    const narrow = innerWidth <= 760 || innerWidth <= innerHeight;
    overlay.compact = narrow;
    overlay.topInset = narrow ? 150 : 100;
    overlay.bottomInset = isTouch() && prefs.touch !== 'off' && narrow ? 230 : 70;
    view.lookAhead = isTouch() && innerWidth < innerHeight ? -1.2 : 0;
  }
  const buzz = ms => { if (prefs.haptics && isTouch() && navigator.vibrate) try { navigator.vibrate(ms); } catch { /* unsupported */ } };

  // ---------------------------------------------------------------- input
  const me = () => rally.player;
  const input = new Input({
    surface: $('surface'), pad: $('dpad'), leapBtn: $('btn-leap'), tongueBtn: $('btn-tongue'), croakBtn: $('btn-croak'),
    on: {
      press: d => me().press(d),
      release: d => me().release(d),
      hold: d => { const i = me().input; i.held = d; i.repeatT = T.repeatEverySec; },
      aim: d => { if (me().state === 'charge') me().command({ kind: 'hop', dir: d }); },
      leapDown: () => me().leapDown(),
      leapUp: () => me().leapUp(),
      leapCancel: () => { const f = me(); f.input.leapHeld = false; if (f.input.buffer?.kind === 'charge') f.input.buffer = null; if (f.state === 'charge') { f.state = 'idle'; f.charge = 0; } },
      tongue: () => me().tongueDown(),
      croak,
      pause: () => pause(),
      clear: () => rally?.player.clearInput(),
      surface: type => { if (type === 'touch' && !touchSeen) { touchSeen = true; apply(); } },
    },
  });
  addEventListener('pointerdown', e => { if (e.pointerType === 'touch' && !touchSeen) { touchSeen = true; apply(); } }, true);
  let croakAt = 0;
  function croak() {
    if (performance.now() - croakAt < 700 || !me().alive) return;
    croakAt = performance.now();
    const r = view.rigs.get('me');
    if (r) { r.rig.croak = 1; r.emote = 0.6; }
    sound.play('croak', { pitch: 1 + (me().skin % 4) * 0.08 });
    overlay.say(me(), pick(QUIPS.croak));
    live?.emit(2, me().x, me().y);
  }

  // ---------------------------------------------------------------- flow
  function setScreen(s) {
    screen = s;
    body.dataset.screen = s;
    show('title', s === 'title'); show('paused', s === 'paused'); show('over', s === 'over');
    show('hud', s === 'play' || s === 'paused'); show('controls', s === 'play');
    input.enable(s === 'play');
    sound.muffle(s === 'paused');
    overlay.enabled = s === 'play';
    if (s !== 'play') { overlay.setPrompt(null); }
    if (document.activeElement instanceof HTMLElement && s === 'play') document.activeElement.blur();
  }

  function attract() {
    rally = new Rally({ seed: newSeed(), t: 20 + Math.random() * 50, skin: prefs.skin, autopilot: true, heron: false, row: [0, 0, 12, 50, 96, 142, 190][Math.floor(Math.random() * 7)] * (save.runs > 0 ? 1 : 0), onEvent: e => view.onEvent(e) });
    rally.player.endless = true;
    rally.player.relocate(rally.player.row, 0);
    me().shield = 0;
    for (const b of rally.bots) { b.f.relocate(rally.player.row, b.f.x); b.f.shield = 0; b.careful = true; b.react = 0.32; b.lead = undefined; }
    view.cam.mode = 'title';
    view.attach(rally);
    overlay.clear();
  }

  function toTitle() {
    live?.leave();
    runInfo = null;
    hud.clearFx();
    progress.menu();
    save = normalise(progress.data);
    setScreen('title');
    attract();
    sound.idle(rally.course.row(rally.player.row).biome);
    drawTitle();
  }

  function startRun() {
    closeDialogs();
    const practice = prefs.speed < 100 || prefs.relaxed;
    const online = prefs.online && !practice;
    run++;
    runInfo = { practice, online, speed: prefs.speed / 100, gold: -1, firsts: 0, wins: 0, done: new Set(), sprint: 0, sprintPaid: 0, taught: new Set(prefs.taught), hint: null, hintT: 0, chatter: 6, bestShown: false, finished: false };
    // Stay on the shared course if friends are mid-race on it.
    let seed = newSeed(), t = Math.floor(Math.random() * 600), row = 0;
    const pack = online && live?.online && live.shared?.claimed ? packRow(live.shared, live.seat) : null;
    if (pack !== null) { seed = live.shared.seed; t = (live.now - live.shared.epoch) / 1000; row = pack; }
    rally = new Rally({ seed, t, row: 0, skin: prefs.skin, bots: prefs.bots ? T.packSize - 1 : 0, onEvent });
    if (pack !== null) { syncPeers(); rally.rebase(seed, t, row); adoptShared(live.shared); }
    if (prefs.relaxed) me().heronScale = 0.55;
    rally.world.claimGold = (f, stage, at) => {
      if (f !== me() || solo() || !runInfo.online) return false;
      runInfo.gold = stage;
      runInfo.claim = { stage, at: { x: at.x, row: at.row }, until: rally.time + 1.5 };
      sendNow();
      return true;
    };
    for (const m of track(save, {})) if (m.done) runInfo.done.add(m.id);
    view.cam.mode = 'play';
    view.attach(rally, { best: save.far });
    hud.reset(save.best);
    hud.hintHtml = null;
    sound.reset();
    acc = stopT = slowT = endT = sendT = 0;
    progress.start(BOARD);
    setScreen('play');
    $('keys').classList.remove('dim');
    const b = rally.course.row(me().row).biome;
    hud.banner(pack !== null ? 'Joining the pack' : practice ? 'Practice run' : 'Stage 1', BIOMES[b].name, BIOMES[b].blurb, BIOME_COLORS[b]);
    sound.play('croak', { pitch: 1.1 });
    if (online) { netState(live ? 'joining' : liveFailed ? 'offline' : 'joining'); live?.play(); if (live?.online) { live.report(); sendNow(); } }
    else { live?.leave(); netState('off'); }
    hud.update(rally, 0);
    expose();
  }

  function pause() {
    if (screen !== 'play' || runInfo.finished || endT > 0) return;
    setScreen('paused');
    const f = me();
    text('pausetext', `${fmt(f.score)} points · ${f.progress} rows${live?.online && live.count > 1 ? ' · The others keep racing' : ''}`);
    missionList($('p-missions'), track(save, runStats()));
    live?.leave();
    syncPeers();
    $('resume').focus({ preventScroll: true });
  }
  function resume() {
    if (screen !== 'paused') return;
    closeDialogs();
    setScreen('play');
    last = 0; acc = 0;
    if (runInfo.online) live?.play();
  }

  const runStats = () => ({ ...me().stats, score: me().score, firsts: runInfo.firsts, wins: runInfo.wins });

  function finish(quit = false) {
    if (!runInfo || runInfo.finished) return;
    runInfo.finished = true;
    const f = me();
    if (quit) { f.cause = 'quit'; f.state = 'out'; f.hearts = 0; }
    sendNow();
    const stats = runStats();
    const before = save;
    let res;
    if (runInfo.practice) {
      res = { save, tracked: track(save, stats), completed: [], newBest: false, unlocks: [] };
      progress.finish(null);
    } else {
      res = settle(save, stats);
      save = res.save;
      progress.finish(f.score > 0 ? f.score : null, save);
    }
    prefs.taught = [...runInfo.taught];
    savePrefs();
    hud.clearFx();
    setScreen('over');
    overAt = performance.now();
    // Keep the seat briefly so a rematch lands back with the same pack.
    clearTimeout(finish.t);
    finish.t = setTimeout(() => { if (screen === 'over') live?.leave(); }, 45000);

    text('o-cause', causeText(f));
    text('o-title', pick(DEATHS[f.cause] ?? DEATHS.quit));
    show('o-badge', res.newBest && before.runs > 0);
    const gap = before.best - f.score;
    text('o-near', runInfo.practice ? 'Practice run · not recorded' : res.newBest ? (before.best ? `${fmt(f.score - before.best)} better than ever before` : 'Your first score is on the board') :
      gap <= before.best * 0.25 ? `So close! Just ${fmt(gap + 1)} short of your best` : `Your best is ${fmt(before.best)}`);
    $('again').firstElementChild.textContent = live?.online && live.list.length ? 'Rejoin the race' : 'One more go';
    const rows = [['Distance', `${stats.rows} row${stats.rows === 1 ? '' : 's'}`, f.points.distance], ['Snacks', `${stats.flies} flies${stats.golds ? `, ${stats.golds} golden` : ''}`, f.points.flies], ['Stunts', `best chain ${stats.bestChain}`, f.points.style], ['Gates & sprints', `${stats.gates} gate${stats.gates === 1 ? '' : 's'}`, f.points.gates]];
    $('o-break').replaceChildren(...rows.map(([a, b, n]) => h('div', {}, h('dt', {}, `${a} `, h('small', { class: 'sub' }, b)), h('dd', {}, fmt(n)))));
    const facts = [['Near misses', stats.near], ['Leapfrogs', stats.leapfrogs], ['Vaults', stats.vaults], ['Grabs', stats.grabs], ['Sprints won', stats.wins]].filter(x => x[1] > 0);
    facts.push(['Reached', BIOMES[rally.course.row(f.maxRow).biome].name]);
    $('o-facts').replaceChildren(...facts.map(([a, n]) => h('span', {}, `${a} `, h('b', {}, String(n)))));
    missionList($('o-missions'), res.tracked, true);
    drawUnlock(res);
    // Count up.
    const t0 = performance.now(), total = f.score, dur = prefs.reduced ? 1 : 900;
    const roll = now => {
      if (screen !== 'over') return;
      const u = Math.min(1, (now - t0) / dur);
      text('o-score', fmt(total * (1 - (1 - u) ** 3)));
      if (u < 1) { if (total > 0) sound.play('tick', {}, 0.05); requestAnimationFrame(roll); }
      else if (res.unlocks.length || res.completed.length) sound.play('mission');
    };
    text('o-score', '0');
    requestAnimationFrame(roll);
    sound.play(res.newBest && before.runs > 0 ? 'best' : 'over');
    sound.idle(sound.song);
    if (!isTouch()) $('again').focus({ preventScroll: true });
    expose();
  }
  function drawUnlock(res) {
    const box = $('o-unlock');
    if (res.unlocks.length) {
      const i = res.unlocks[res.unlocks.length - 1];
      const wear = h('button', { class: 'btn', onclick: () => { chooseSkin(i); wear.textContent = 'Suited up!'; wear.disabled = true; } }, 'Play as ' + SKINS[i].name);
      box.className = 'new';
      box.replaceChildren(frogFace(i), h('div', { class: 'grow' }, h('b', {}, `${SKINS[i].name} joined the pond!`), wear));
      return;
    }
    box.className = '';
    const i = nextUnlock(save);
    if (i < 0) { box.replaceChildren(); return; }
    const need = SKINS[i].need, prev = Math.max(0, ...SKINS.filter(s => s.need <= save.done).map(s => s.need));
    const left = need - save.done;
    box.replaceChildren(frogFace(i), h('div', { class: 'grow' }, h('span', {}, h('b', {}, `${left} more mission${left === 1 ? '' : 's'}`), ` to unlock ${SKINS[i].name}`),
      h('div', { class: 'bar' }, h('i', { style: `transform:scaleX(${(save.done - prev) / (need - prev)})` }))));
  }

  // ---------------------------------------------------------------- events
  function onEvent(e) {
    if (!rally || !runInfo) return;
    const f = rally.player;
    view.onEvent(e);
    sound.event(e, f);
    narrate(e, f, overlay);
    if (e.frog !== f) return;
    const learn = k => { runInfo.taught.add(k); if (runInfo.hint === k) { runInfo.hint = null; hud.hint(null); } };
    switch (e.type) {
      case 'jump':
        if (f.stats.hops > 2) learn('hop');
        if (e.kind === 'leap') { learn('leap'); buzz(12); }
        break;
      case 'land': if (e.kind === 'leap') buzz(18); break;
      case 'tongue': learn('tongue'); live?.emit(1, e.x, e.row); break;
      case 'grab': learn('grab'); if (e.kind === 'rescue') learn('rescue'); buzz(15); break;
      case 'nospring': retrigger($('pips'), 'no'); break;
      case 'bonk': buzz(40); break;
      case 'mult': if (e.mult >= 3) hud.callout(`×${e.mult} ${['', '', '', 'Tasty!', 'Ribbiting!', 'UNFROGETTABLE!'][e.mult]}`, ['', '', '', '#ffab4a', '#ff7ab0', '#7ae8ff'][e.mult]); break;
      case 'power':
        if (e.kind === 'frenzy') { hud.callout('FRENZY!', '#ff6a4a'); hud.toast('Bowl through traffic!'); buzz([30, 40, 30]); }
        else hud.toast('Bubble shield: one free mistake');
        break;
      case 'gate': {
        if (e.place === 1) runInfo.firsts++;
        const g = gateBanner(e);
        hud.banner(g.small, g.title, g.sub, g.color);
        buzz([20, 50, 40]);
        break;
      }
      case 'score':
        if (e.kind === 'gold') { runInfo.gold = stageOf(e.row); buzz([20, 30, 20]); sendNow(); }
        if (e.kind === 'near' || e.kind === 'close') { learn('near'); buzz(15); if (e.kind === 'close') hitStop(T.hitStopSec); }
        if (e.kind === 'leapfrog') { learn('leapfrog'); buzz(25); if (e.rival?.remote) live?.emit(3, f.x, f.y, e.rival.seat); }
        if (e.kind === 'bowl') { buzz(30); hitStop(0.05); }
        break;
      case 'die':
        buzz(e.cause === 'water' ? 80 : 160);
        hitStop(T.deathStopSec);
        input.leaping = false;
        if (e.left === 0) { endT = 1.5; if (solo()) slowT = T.slowMoSec * 1.6; }
        else if (e.left === 1) setTimeout(() => screen === 'play' && hud.toast('Last heart! Reach a gate to earn one back'), 900);
        if (e.cause === 'heron') runInfo.taught.delete('heron');
        break;
    }
  }
  const solo = () => !(live?.online && live.count > 1);
  function hitStop(s) { if (T.feel.hitStop && solo() && !prefs.reduced) stopT = Math.max(stopT, s); }

  // ---------------------------------------------------------------- teaching
  function coach(dt) {
    const f = me(), R = runInfo;
    R.hintT -= dt;
    // Urgent, universal prompt.
    if (f.state === 'flail' && view.target) overlay.setPrompt({ x: f.x, row: f.y, y: 1.3, text: isTouch() ? 'TONGUE! Quick!' : `${keyLabel(prefs.keys.tongue[0])} · Tongue out!` });
    else overlay.setPrompt(null);
    $('btn-tongue').classList.toggle('ready', !!view.target && (!view.target.id || f.state === 'flail'));
    if (R.hintT > 0) return;
    R.hintT = 0.25;
    $('keys').classList.toggle('dim', rally.time > 25);
    if (!prefs.hints) return hud.hint(null);
    const K = a => `<kbd>${keyLabel(prefs.keys[a][0])}</kbd>`;
    const tc = isTouch();
    const lane = rally.course.row(f.row), ahead = [1, 2, 3].map(i => rally.course.row(f.row + i));
    const veteran = save.runs >= 3;
    let id = null, msg = null;
    const want = (k, m) => { if (!id && !R.taught.has(k)) { id = k; msg = m; } };
    if (f.alive) {
      if (f.stats.hops === 0 && !veteran) want('hop', tc ? '<b>Tap</b> or <b>swipe</b> to hop. Use the pad to steer.' : `${K('up')} to hop, ${K('left')}${K('right')} to dodge`);
      if (view.target?.kind === 'fly' && f.row < 12) want('tongue', tc ? 'Tasty! Tap <b>Tongue</b> to snap up that fly' : `Tasty! Press ${K('tongue')} to snap up that fly`);
      if (view.target?.kind === 'anchor') want('grab', tc ? 'A grab ring! Tap <b>Tongue</b> to zip across' : `A grab ring! Press ${K('tongue')} to zip across`);
      if ((lane.hint === 'leap' || rally.course.row(f.row + 1).hint === 'leap' || (ahead[0].type === 'pond' && f.idleT > 0.6) || (f.row > 20 && f.idleT > 2.5)) && f.hasSpring())
        want('leap', tc ? '<b>Hold Leap</b>, then let go to sail over' : `<b>Hold</b> ${K('leap')} and release to leap. Longer holds go further`);
      if (ahead.some(l => l.type === 'rail')) { want('train', 'Flashing lights mean a train. Wait for it to pass!'); if (id === 'train') R.trainSeen ??= rally.time; }
      if (R.trainSeen && rally.time - R.trainSeen > 5) R.taught.add('train');
      if (!veteran && f.useHeron && f.y - f.heron < 6 && f.heronDelay <= 0) want('heron', 'Gertrude the heron is gaining. Keep moving!');
      if (R.hint === 'heron' && f.y - f.heron > 8) R.taught.add('heron');
      if (!veteran && rally.time > 14 && f.state === 'idle' && rally.world.rivalsOf(f).some(o => Math.round(o.row) === f.row + 1 && Math.abs(o.x - f.x) < 0.7)) want('leapfrog', 'Hop into a rival to <b>leapfrog</b> them!');
    }
    // Don't flicker: hold each hint briefly.
    if (id !== R.hint) {
      if (R.hint && !R.taught.has(R.hint) && rally.time - R.hintAt < 2.5 && f.alive) return;
      R.hint = id; R.hintAt = rally.time;
    }
    if (id && rally.time - R.hintAt > 9) { R.taught.add(id); R.hint = null; msg = null; }
    hud.hint(msg);
  }

  function chatter(dt) {
    runInfo.chatter -= dt;
    if (runInfo.chatter > 0) return;
    runInfo.chatter = 9 + Math.random() * 10;
    const near = rally.bots.filter(b => b.f.alive && Math.abs(b.f.y - me().y) < 5);
    if (near.length && me().alive) { const b = pick(near); overlay.say(b.f, pick(QUIPS.idle), 1.8); sound.play('croak', { v: 0.35, pitch: 0.8 + Math.random() * 0.6 }); }
  }
  let missionT = 0;
  function watchGoals(dt) {
    // No verdict in time (the link dropped): the catch stands.
    if (runInfo.claim && rally.time > runInfo.claim.until) { const { at } = runInfo.claim; runInfo.claim = null; me().payGold(at); }
    missionT -= dt;
    if (missionT > 0) return;
    missionT = 0.5;
    if (!runInfo.bestShown && save.far > 20 && me().progress > save.far) { runInfo.bestShown = true; hud.toast('Furthest ever!', 'gold'); sound.play('mission'); }
    if (runInfo.practice) return;
    for (const m of track(save, runStats())) if (m.done && !runInfo.done.has(m.id)) {
      runInfo.done.add(m.id);
      hud.toast(`✓ ${m.text}`, 'good');
      sound.play('mission');
    }
  }

  // ---------------------------------------------------------------- live
  let liveFailed = false;
  function netState(state, n = 0) {
    const el = $('net');
    el.dataset.state = state;
    text('nettext', state === 'live' ? (n > 1 ? `${n} live` : 'Live · 1 here') : state === 'joining' ? 'Connecting' : state === 'offline' ? 'Offline' : runInfo?.practice ? 'Practice' : 'Solo');
    body.classList.toggle('crowd', state === 'live' && n > 1);
    body.dataset.live = state === 'live' ? String(n) : '0';
  }
  function sendNow() {
    if (!live?.online || !runInfo?.online || !rally) return;
    live.send(encode(me(), { run, seed: rally.course.seed, t: rally.world.t, gold: runInfo.gold }));
  }
  function syncPeers() {
    if (!rally || !runInfo) return;
    const list = live?.online ? live.list.filter(p => p.seed === rally.course.seed) : [];
    // Two frogs in the same colours are hard to tell apart.
    const taken = new Set([me().skin]);
    for (const p of list) { let k = (p.look ?? 0) % SKINS.length; while (taken.has(k)) k = (k + 3) % SKINS.length; taken.add(k); p.skin = k; }
    if (list.length !== rally.world.remote.length || list.some((p, i) => p !== rally.world.remote[i])) {
      rally.world.remote = list;
      rally.fillBots();
    }
  }
  function adoptShared(sh) {
    for (const [stage, seat] of sh.gold) if (!rally.world.goldTaken.has(stage)) rally.world.goldTaken.set(stage, seat === live.seat ? 'me' : `p${seat}`);
  }
  const nameOf = seat => (seat === live.seat ? 'You' : live.peers.get(seat)?.name ?? 'A rival');

  function onShared(sh, first) {
    if (!sh || !runInfo || screen !== 'play') { if (first) sendNow(); return; }
    const f = me();
    if (sh.claimed && !runInfo.finished) {
      const serverT = (live.now - sh.epoch) / 1000;
      if (sh.seed !== rally.course.seed) {
        // Someone else owns this course: hop over to theirs. With nobody
        // racing, the hub adopts ours from the next update instead.
        const pack = packRow(sh, live.seat);
        if (pack !== null) {
          rally.world.remote = live.list;
          const moving = f.progress > 3;
          rally.rebase(sh.seed, serverT, pack);
          runInfo.gold = -1; runInfo.claim = null;
          view.best = 0;
          const n = live.list.length || 1;
          hud.toast(moving ? 'Switched course to race live rivals' : `Racing ${n} live rival${n > 1 ? 's' : ''}`, 'good');
          sendNow();
        }
      } else resync(serverT, first);
    }
    if (sh.seed === rally.course.seed) {
      for (const [stage, seat] of sh.gold) {
        const had = rally.world.goldTaken.get(stage);
        if (runInfo.claim?.stage === stage) {
          const { at } = runInfo.claim;
          runInfo.claim = null;
          if (seat === live.seat) f.payGold(at);
          else { rally.world.goldTaken.set(stage, `p${seat}`); hud.toast(`${nameOf(seat)} snatched that dragonfly first!`); sound.play('refuse'); }
        } else if (had === undefined && seat !== live.seat && !first && Math.abs(stage * STAGE - f.row) < STAGE) hud.toast(`${nameOf(seat)} caught the golden dragonfly`);
      }
      adoptShared(sh);
      for (const [stage, seat] of sh.gates) {
        const k = `${sh.gen}:${stage}`;
        runInfo.gates ??= new Set();
        if (runInfo.gates.has(k)) continue;
        runInfo.gates.add(k);
        if (!first && seat !== live.seat && live.count > 1) hud.toast(`${nameOf(seat)} took gate ${stage + 1} first`);
      }
    }
    syncPeers();
    const mine = live.me();
    f.wins = mine?.wins ?? 0;
    sprintUpdate(sh);
    if (first) sendNow();
  }

  function sprintUpdate(sh) {
    const sp = sh.sprint, R = runInfo, f = me();
    if (sp.phase === 'warm' && R.sprint !== sp.n) {
      R.sprint = sp.n; R.count = 0;
      if (f.alive && f.maxRow < sp.pack - T.cupRegroupTiles) {
        { const r = rally.course.safeBefore(sp.pack); f.relocate(r, rally.openCol(r)); }
        hud.toast('Lift back to the pack!');
      }
      hud.banner('Live sprint', 'Get set…', 'Most rows in 45 seconds wins', '#7ae8ff');
    }
    if (sp.phase === 'run' && R.sprintGo !== sp.n) {
      R.sprintGo = sp.n; R.sprint = sp.n;
      if (live.now - sp.startsAt < 2500) { hud.callout('SPRINT!', '#7ae8ff'); sound.play('count', { go: true }); }
    }
    if (sp.phase === 'rest' && R.sprintPaid !== sp.n) {
      R.sprintPaid = sp.n;
      if (R.sprint === sp.n && sp.winner) {
        if (sp.winner === live.seat) {
          R.wins++;
          const n = f.add('gates', T.cupPoints);
          hud.banner('Sprint winner', 'You win!', `${sp.rows} rows · +${n}`, '#ffc928');
          sound.play('best');
          view.fx.confetti(f.x, 1.5, -f.y, 60);
          const r = view.rigs.get('me'); if (r) r.rig.cheer = 2;
        } else {
          hud.banner('Sprint over', `${nameOf(sp.winner)} wins`, `${sp.rows} rows`, '#fff');
          sound.play('count', {});
        }
      }
    }
    for (const p of live.peers.values()) p.crown = sp.phase === 'rest' && sp.winner === p.seat;
    sound.racing = sp.phase === 'run';
  }
  function drawSprint() {
    const sh = live?.online ? live.shared : null, sp = sh?.sprint;
    const on = !!sp && runInfo?.online && (sp.phase === 'warm' || sp.phase === 'run' || (sp.phase === 'rest' && live.now - sp.endsAt < 6000 && runInfo.sprint === sp.n));
    show('sprint', on);
    $('hud').classList.toggle('sprinting', !!on);
    body.dataset.sprint = sp?.phase ?? '';
    if (!on) return;
    const left = Math.max(0, Math.ceil(((sp.phase === 'warm' ? sp.startsAt : sp.endsAt) - live.now) / 1000));
    if (sp.phase === 'warm' && left <= 3 && left > 0 && runInfo.count !== left) { runInfo.count = left; hud.callout(String(left), '#fff'); sound.play('count', {}); }
    $('sprint').classList.toggle('done', sp.phase === 'rest');
    text('sprinttitle', sp.phase === 'warm' ? 'Sprint starts in' : sp.phase === 'run' ? 'Sprint · rows gained' : sp.winner ? (sp.winner === live.seat ? '🏆 You won!' : `🏆 ${nameOf(sp.winner)} won`) : 'Sprint over');
    text('sprinttime', sp.phase === 'rest' ? '' : sp.phase === 'warm' ? left : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    const rows = sh.seats.filter(s => s.base >= 0 || (sp.phase === 'warm' && s.live)).sort((a, b) => b.gain - a.gain || a.at - b.at).slice(0, 5);
    const key = sp.phase + rows.map(s => s.seatId + ':' + s.gain).join();
    if (key === drawSprint.key) return;
    drawSprint.key = key;
    $('sprintlist').replaceChildren(...rows.map(s => h('li', { class: s.seatId === live.seat ? 'me' : '' }, h('i', { style: `--c:${SEAT_COLORS[s.color] ?? '#fff'}` }), `${nameOf(s.seatId)}${sp.phase === 'warm' ? '' : ` +${s.gain}`}`)));
  }

  function connect(client) {
    live = new Live(client, {
      onStatus: (n, state) => { if (runInfo?.online) netState(state === 'off' && live?.stopped ? 'offline' : state, n); },
      onShared,
      onLeave: () => { syncPeers(); sound.racing = false; },
      onJoin: p => { if (screen === 'play') { hud.toast(`${p.name} joined the rally`, 'good'); sound.play('croak', { pitch: 1.25, v: 0.6 }); } },
      onPeer: e => { if (screen === 'play' && e.frog.seed === rally.course.seed) { view.onEvent(e); sound.event(e, me()); } },
      onEvent: (e, p) => {
        if (screen !== 'play') return;
        const r = view.rigs.get(p.id);
        if (e.k === 2) { if (r) { r.rig.croak = 1; r.emote = 0.6; } overlay.say(p, pick(QUIPS.croak)); sound.play('croak', { pitch: 0.9 + (p.color % 4) * 0.12, v: 0.7 }); }
        if (e.k === 3 && e.to === live.seat) {
          const mine = view.rigs.get('me');
          if (mine) { mine.rig.kick(10); mine.rig.wobble = 0.8; }
          me().addSpring(1); // being a stepping stone pays too
          overlay.say(p, 'Leapfrog!');
          overlay.pop(me().x, 1.4, me().y, 'Boosted a rival', '+1 leap', 'leapfrog');
          sound.play('leap', { tiles: 2 });
        }
      },
    });
    addEventListener('online', () => live.join());
    if (screen === 'play' && runInfo?.online) live.play();
  }

  // Same course, drifted clock (after a pause or a stall): jump to the shared
  // time, with a moment of grace in case traffic moved underneath.
  function resync(serverT, joining = false) {
    const drift = serverT - (rally.world.t + acc);
    if (Math.abs(drift) < 0.3 || (live.count < 2 && !joining)) return;
    rally.world.t += drift;
    const f = me();
    f.watch = []; f.input.buffer = null; f.input.tongueBuf = -1;
    for (const [k, v] of f.pads) f.pads.set(k, v + drift);
    f.pairCool.clear();
    if (f.alive && rally.course.row(f.row).type !== 'grass') {
      if (isWater(rally.course.row(Math.round(f.y))) || f.state !== 'idle') { const r = rally.course.safeBefore(f.row); f.relocate(r, f.x); }
      f.shield = Math.max(f.shield, 1);
    }
    for (const b of rally.bots) { b.cool = 0; b.f.watch = []; }
  }

  // ---------------------------------------------------------------- loop
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = last ? (now - last) / 1000 : 1 / 60;
    last = now;
    let dt = Math.min(raw, T.maxCatchUpSec);
    if (dt <= 0) return;
    if (screen === 'paused') return;
    if (screen === 'title' || screen === 'over') {
      // Background racing, throttled on software renderers and behind dialogs.
      idleAcc += raw;
      const cap = view.software ? 1 / 12 : document.querySelector('dialog[open]') ? 1 / 20 : 0;
      if (idleAcc < cap) return;
      dt = Math.min(idleAcc, 0.1); idleAcc = 0;
      if (screen === 'over' && view.software && rally.overDrawn > 30) return;
      rally.overDrawn = (rally.overDrawn ?? 0) + 1;
      if (screen === 'title' && prefs.reduced && rally.overDrawn > 3) return;
      stepWorld(dt);
      if (screen === 'title' && (rally.time > 70 || me().row > 400)) attract();
      view.draw(dt);
      return;
    }
    if (screen !== 'play') return;
    view.adapt(raw);
    input.poll();
    let sdt = dt * runInfo.speed;
    if (stopT > 0) { stopT -= dt; sdt = 0; }
    else if (slowT > 0) { slowT -= dt; sdt *= T.slowMoScale; }
    // Lean on the shared clock. Alone, small debts from hit-stop are repaid gently.
    if (live?.online && runInfo.online && live.shared?.claimed && live.shared.seed === rally.course.seed && stopT <= 0 && slowT <= 0) {
      const target = (live.now - live.shared.epoch) / 1000;
      const drift = target - (rally.world.t + acc) - sdt;
      if (live.count > 1) {
        if (Math.abs(drift) > 0.5) resync(target - sdt);
        else sdt = Math.max(0, sdt + drift * Math.min(1, dt * 2));
      } else sdt *= 1 + Math.max(-0.08, Math.min(0.08, drift));
    }
    stepWorld(sdt);
    live?.update(dt);
    sendT -= dt;
    if (sendT <= 0) { sendT = T.sendEverySec; sendNow(); }
    sound.update(rally, dt);
    coach(dt); chatter(dt); watchGoals(dt);
    hud.update(rally, dt);
    drawSprint();
    if (endT > 0) { endT -= dt; if (endT <= 0) { endT = 0; finish(); } }
    expose();
    if (view.software) { // keep simulation and DOM responsive under software GL
      drawAcc += raw;
      if (drawAcc < 1 / 30) return;
      dt = drawAcc; drawAcc = 0;
    }
    view.draw(sdt === 0 && stopT > 0 ? dt * 0.15 : dt);
  }
  let idleAcc = 0, drawAcc = 0;
  function stepWorld(dt) {
    acc += dt;
    let n = 0;
    while (acc >= T.stepSec && n < 40) { rally.step(T.stepSec); acc -= T.stepSec; n++; }
    if (n >= 40) acc = 0;
  }

  // A small read-only mirror for tests and assistive tech.
  let expT = 0;
  function expose() {
    const f = me(), d = body.dataset;
    d.run = run; d.rows = f.progress; d.row = f.row; d.hearts = f.hearts; d.score = f.score; d.state = f.state;
    d.rivals = rally.world.remote.length; d.pack = rally.bots.length + rally.world.remote.length + 1;
    d.hops = f.stats.hops; d.leaps = f.stats.leaps; d.flies = f.stats.flies; d.seed = rally.course.seed;
    d.x = f.x.toFixed(2);
    if (++expT % 10 === 0) d.clock = rally.world.t.toFixed(2);
  }

  // ---------------------------------------------------------------- menus
  function drawTitle() {
    if (!isUnlocked(save, prefs.skin)) prefs.skin = 0;
    text('t-best', fmt(save.best)); text('t-far', fmt(save.far)); text('t-done', fmt(save.done));
    text('myfrog', SKINS[prefs.skin].name);
    $('myswatch').style.setProperty('--c', hex(SKINS[prefs.skin].body));
    const i = nextUnlock(save);
    text('t-next', i < 0 ? 'Every frog unlocked!' : `${SKINS[i].name} at ${SKINS[i].need} done`);
    missionList($('t-missions'), track(save, {}));
    $('play').firstElementChild.textContent = save.runs ? 'Hop again!' : 'Hop in!';
  }
  function chooseSkin(i) {
    if (!isUnlocked(save, i)) return;
    prefs.skin = i; savePrefs();
    sound.play('croak', { pitch: 0.85 + i * 0.05 });
    if (screen === 'title') { me().skin = i; const r = view.rigs.get('me'); if (r) { view.dropRig(r); view.rigs.delete('me'); } rally.overDrawn = 0; }
    drawTitle();
  }
  function drawFrogs() {
    $('frog-grid').replaceChildren(...SKINS.map((s, i) => {
      const open = isUnlocked(save, i);
      return h('button', { class: `frogcard${open ? '' : ' locked'}`, 'aria-pressed': String(prefs.skin === i), 'aria-disabled': String(!open),
        onclick: e => {
          if (open) { chooseSkin(i); drawFrogs(); $('frog-grid').children[i].focus(); return; }
          sound.play('refuse'); retrigger(e.currentTarget, 'no');
          const left = s.need - save.done;
          e.currentTarget.lastChild.textContent = `${left} more to go`;
        } },
      frogFace(i), s.name, h('small', {}, open ? (prefs.skin === i ? 'Racing' : 'Ready') : `🔒 ${s.need} missions`));
    }));
  }
  function drawHelp() {
    const K = a => prefs.keys[a].map(c => `<span class="key">${keyLabel(c)}</span>`).join(' ');
    const tc = isTouch();
    const rows = [
      ['Hop', tc ? 'D-pad, tap or swipe' : `${K('up')}`, 'One press, one hop. Hold to keep hopping.'],
      ['Charged leap', tc ? 'Hold Leap' : `Hold ${K('leap')}`, `Tap for 2 rows, hold longer for 3 or 4. ${tc ? 'Drag off the button' : 'Press a direction'} to aim. A ✕ on the marker means trouble.`],
      ['Tongue', tc ? 'Tongue button' : `${K('tongue')}`, 'Snaps up flies, grabs rings, logs and rivals. Right-click works too.'],
      ['Croak', tc ? 'Speech button' : K('croak'), 'Say hello to live rivals.'],
    ];
    $('help-moves').innerHTML = rows.map(([a, k, d]) => `<div><span><b>${a}</b>${k}</span><span>${d}</span></div>`).join('');
    const sc = [['Each new row', T.rowPoints], ['Fly', T.flyPoints], ['Golden dragonfly', T.goldPoints], ['Near miss / whisker close', `${T.nearMissPoints} / ${T.closeCallPoints}`], ['Leap over a vehicle', T.vaultPoints], ['Leapfrog a rival', T.leapfrogPoints], ['Grab a ring', T.grabPoints], ['Perfect landing', T.perfectPoints], ['Gate', T.gatePoints], ['Gate placing bonus', T.placePoints.join(' / ')], ['Win a live sprint', T.cupPoints]];
    $('help-score').replaceChildren(...sc.map(([a, b]) => h('div', {}, h('dt', {}, a), h('dd', {}, String(b)))));
  }

  const openDialog = id => {
    sound.play('click');
    if (id === 'dlg-frogs') drawFrogs();
    if (id === 'dlg-help') drawHelp();
    if (id === 'dlg-settings') drawSettings();
    $(id).showModal();
  };
  const closeDialogs = () => document.querySelectorAll('dialog[open]').forEach(d => d.close());
  // After a pointer-driven visit to a dialog, Enter and Space mean "play".
  let pointerLast = false;
  addEventListener('pointerdown', () => (pointerLast = true), true);
  addEventListener('keydown', e => { if (e.key === 'Tab') pointerLast = false; }, true);
  // The close event arrives late, so don't rely on it having cleared focus.
  const restingFocus = el => pointerLast && el.id.startsWith('open-');
  for (const d of document.querySelectorAll('#game dialog')) {
    d.addEventListener('close', () => { if (pointerLast && screen === 'title') document.activeElement?.blur?.(); });
    d.querySelector('.close').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } });
  }

  const toggles = ['captions', 'reduced', 'haptics', 'online', 'bots', 'hints', 'relaxed', 'toggle'];
  const sliders = ['music', 'sfx', 'shake', 'flash', 'speed'];
  function drawSettings() {
    for (const k of toggles) $(`s-${k}`).checked = prefs[k];
    for (const k of sliders) {
      const el = $(`s-${k}`), off = k === 'shake' && prefs.reduced;
      el.disabled = off;
      el.value = off ? 0 : prefs[k];
      el.nextElementSibling.textContent = `${el.value}%`;
    }
    $('s-touch').value = prefs.touch; $('s-quality').value = prefs.quality;
    drawKeys();
  }
  for (const k of toggles) $(`s-${k}`).onchange = e => { prefs[k] = e.target.checked; savePrefs(); apply(); drawSettings(); sound.play('click'); };
  for (const k of sliders) {
    $(`s-${k}`).oninput = e => { prefs[k] = +e.target.value; e.target.nextElementSibling.textContent = `${prefs[k]}%`; apply(); };
    $(`s-${k}`).onchange = () => { savePrefs(); sound.play('click'); };
  }
  $('s-touch').onchange = e => { prefs.touch = e.target.value; savePrefs(); apply(); };
  $('s-quality').onchange = e => { prefs.quality = e.target.value; savePrefs(); view.setQuality(prefs.quality); view.snapBuilt = false; if (screen === 'paused') view.draw(0.001); };

  let binding = null;
  function drawKeys() {
    $('rebind-grid').replaceChildren(...Object.keys(DEFAULT_KEYS).flatMap(a => [h('span', {}, ACTION_NAMES[a]), ...[0, 1].map(i =>
      h('button', { 'aria-label': `${ACTION_NAMES[a]} key ${i + 1}: ${keyLabel(prefs.keys[a][i])}`, onclick: e => {
        binding = { a, i }; drawKeys.el?.classList.remove('wait'); drawKeys.el = e.currentTarget; e.currentTarget.classList.add('wait'); e.currentTarget.textContent = 'Press…';
      } }, keyLabel(prefs.keys[a][i])))]));
  }
  $('rebind-reset').onclick = () => { prefs.keys = cleanKeys(null); binding = null; text('rebind-msg', 'Keys reset.'); savePrefs(); apply(); drawKeys(); };
  $('dlg-settings').addEventListener('keydown', e => {
    if (!binding) return;
    e.preventDefault(); e.stopPropagation();
    const { a, i } = binding, code = codeOf(e); binding = null;
    if (code !== 'Escape' && /^[A-Za-z0-9]{1,24}$/.test(code)) {
      let moved = '';
      for (const [b, list] of Object.entries(prefs.keys)) list.forEach((c, j) => { if (c === code && !(b === a && j === i)) { list[j] = prefs.keys[a][i]; moved = ` Swapped with ${ACTION_NAMES[b]}.`; } });
      prefs.keys[a][i] = code;
      text('rebind-msg', `${ACTION_NAMES[a]} is now ${keyLabel(code)}.${moved}`);
      savePrefs(); apply();
    }
    drawKeys();
  }, true);
  $('dlg-settings').addEventListener('close', () => { binding = null; });

  const click = (id, fn) => ($(id).onclick = e => { fn(e); });
  click('play', startRun);
  click('again', () => { if (performance.now() - overAt > 500) startRun(); });
  click('home', () => { sound.play('back'); toTitle(); });
  click('pause', pause);
  click('resume', () => { sound.play('click'); resume(); });
  click('quit', () => finish(true));
  click('mute', toggleMute);
  click('open-frogs', () => openDialog('dlg-frogs')); click('o-frogs', () => openDialog('dlg-frogs'));
  click('open-help', () => openDialog('dlg-help')); click('p-help', () => openDialog('dlg-help'));
  click('open-settings', () => openDialog('dlg-settings')); click('p-settings', () => openDialog('dlg-settings'));
  function toggleMute() { prefs.muted = !prefs.muted; savePrefs(); apply(); }

  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return;
    const code = codeOf(e);
    const onBtn = e.target instanceof HTMLButtonElement && !(screen === 'title' && restingFocus(e.target));
    if (code === 'KeyM' && (screen !== 'play' || !input.map.has('KeyM'))) { if (!e.repeat) toggleMute(); return; }
    if (screen === 'play') { if (code === 'Escape' || (code === 'KeyP' && !input.map.has('KeyP'))) { e.preventDefault(); pause(); } return; }
    if (e.repeat) return;
    if (screen === 'paused' && (code === 'Escape' || code === 'KeyP')) { e.preventDefault(); resume(); }
    else if (screen === 'title' && !onBtn && (code === 'Enter' || code === 'Space')) { e.preventDefault(); startRun(); }
    else if (screen === 'over' && performance.now() - overAt > 700) {
      if (code === 'KeyR' || (!onBtn && (code === 'Enter' || code === 'Space'))) { e.preventDefault(); startRun(); }
      else if (code === 'Escape') toTitle();
    }
  });
  // Space on the focused retry button shouldn't instantly skip the results.
  $('again').addEventListener('keydown', e => { const code = codeOf(e); if ((code === 'Space' || code === 'Enter') && (e.repeat || performance.now() - overAt < 900)) e.preventDefault(); });
  $('again').addEventListener('keyup', e => { if (codeOf(e) === 'Space' && performance.now() - overAt < 1200) e.preventDefault(); });

  addEventListener('resize', () => { view.resize(); layout(); if (rally) { rally.overDrawn = 0; if (screen === 'paused') view.draw(0.001); } });
  lifecycle(() => { pause(); input.clear(); if (screen === 'over') live?.leave(); }, () => { last = 0; acc = 0; });
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); pause(); });

  apply();
  netState('off');
  toTitle();
  view.draw(0.016);
  requestAnimationFrame(frame);
  progress.mount({
    hosts: [$('host'), $('host2')],
    boards: { [BOARD]: 'Best rally score' },
    describe: saveFormat.describe,
    apply: d => { save = normalise(d); if (screen === 'title') drawTitle(); },
    ready: client => connect(client),
  });
  setTimeout(() => { if (!live) { liveFailed = true; if (runInfo?.online && screen === 'play') netState('offline'); } }, 4000);
  body.dataset.ready = '1';
}
