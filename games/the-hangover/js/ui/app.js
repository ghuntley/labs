// The shell around the game: flow between screens, saving, settings and the live pack.
import { createView } from './view.js';
import { createSound } from '../sound/index.js';
import { openSession, present } from './session.js';
import { Controls } from './controls.js';
import { Hud, el } from './hud.js';
import { Screens } from './screens.js';
import { Link } from './link.js';
import { assets } from './assets.js';
import { clean, PREFS_KEY, MARK_KEY } from './prefs.js';
import { sandbox } from './capture.js';
import * as render from '../render/index.js';
import { CHAPTERS, chapterIndex } from '../core/chapters.js';
import { TUNE } from '../core/tuning.js';
import { KEYS, PAD } from '../core/input.js';
import { loadChapter } from '../core/registry.js';
import { Pack } from '../core/pack.js';
import { BOARD, SIDE_BOARD, NET } from '../core/wire.js';
import * as S from '../core/save.js';
import { MODES } from '../play/modes.js';
import { audioSession } from '../../../audio-session.js';
import { createProgress, lifecycle, read, storage } from '../../../progress.js';

const $ = id => document.getElementById(id);
const TAGS = ['#ff7a59', '#5ad1ff', '#b6f25a', '#e58cff'];
const CAPTIONS = { tiger_roar: 'Tiger roars', tiger_growl: 'Tiger growls', tiger_snore: 'Tiger snores', baby_fuss: 'Baby fusses', baby_coo: 'Baby coos', baby_laugh: 'Baby laughs', chicken: 'Chicken clucks', phone_ring: 'Phone rings', phone_buzz: 'Phone buzzes', knock: 'Knocking', doorbell: 'Doorbell', trunk_thump: 'Thumping in the trunk', crash: 'Crash', truck_horn: 'Truck horn blares', siren: 'Siren', siren_whoop: 'Siren whoops', glass_break: 'Glass breaks', door_slam: 'Door slams', elevator: 'Elevator chimes', zap: 'Stun gun crackles', taser: 'Stun gun crackles', splash: 'Splash', crowd_cheer: 'Crowd cheers', jackpot: 'Jackpot', sting_reveal: 'Dramatic sting', sting_dread: 'Ominous sting', body_fall: 'Thud' };

export async function boot(q) {
  const TEST = q.has('test'), AUTO = q.has('auto'), QUICK = q.has('quick');
  const body = document.body;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = clean(read(PREFS_KEY), calm);
  const gfx = { shake: 1, flash: 1, motion: 1, dof: 1, brightness: 1 };
  const progress = createProgress('the-hangover', { initial: S.blank(), valid: S.validSave, legacy: () => null, describe: S.describe });
  const sound = createSound({ assets });
  const audio = audioSession({ muted: prefs.muted, connect: (ctx, out) => { sound.attach(ctx, out); app.applyPrefs(); } });

  const app = {
    prefs, sound, modes: MODES, g: null, ci: -1, screen: 'boot', said: [], online: false, instant: QUICK, carry: {},
    get save() { return progress.data; },
    url: p => assets.url(p),
    sfx: (n, vol = 0.6) => { if (sound.ready) sound.play(n, { vol }); },
    mark: () => S.resume(progress.data, read(MARK_KEY)),
  };
  let view = null, token = 0, acc = 0, last = performance.now(), caption = '', capT = 0, saving = false, fromStart = true, assisted = false, runs = 0, markT = 0;

  const controls = app.controls = new Controls($('surface'), $('pad'), {
    menuKey: a => hud.menuKey(a), onBoard: () => openBoard(), onPause: () => pause(), onCheer: () => cheer(),
    onKey: e => key(e),
  });
  const hud = app.hud = new Hud(controls); hud.artUrl = app.url;
  controls.button($('cheerBtn'), 'cheer');
  const ui = app.ui = new Screens(app);

  const pack = app.pack = new Pack(on => new Link(on), Object.keys(MODES), (kind, v) => {
    if (kind === 'note' && app.g && !app.g.cine) app.g.note(v, 2.6, 'pack');
    if (kind === 'note' && app.g?.cine) feed(v);
  });
  let feedText = '', feedT = 0, aloneT = 0; const feed = t => { feedText = t; feedT = 3; };

  // ------------------------------------------------------------ settings
  const tierNow = () => q.get('q') || (prefs.tier === 'auto' ? render.pickTier?.() || 'medium' : prefs.tier);
  app.applyPrefs = (store = true) => {
    Object.assign(gfx, { shake: prefs.shake, flash: prefs.flash, motion: prefs.motion, dof: prefs.dof ? 1 : 0, brightness: prefs.bright });
    audio.mute(prefs.muted);
    sound.volume({ master: prefs.master, voice: prefs.voice, music: prefs.music, effects: prefs.effects });
    body.classList.toggle('big', prefs.big); body.classList.toggle('calm', prefs.motion < 0.5);
    controls.keys = { ...KEYS, ...prefs.keys }; controls.padMap = { ...PAD, ...prefs.pad };
    controls.sens = prefs.sens; controls.invert = prefs.invert; controls.toggleRun = prefs.toggleRun;
    TUNE.feel.lateHints = prefs.hints;
    const g = app.g;
    if (g) { g.easy = prefs.easy; g.holdToMash = prefs.hold; g.opts.motion = prefs.motion; if (prefs.easy || prefs.speed < 1) assisted = true; }
    hud.cache = {};
    if (store) storage.set(PREFS_KEY, JSON.stringify(prefs));
  };
  app.setPref = (k, v) => {
    prefs[k] = v; app.applyPrefs();
    if (k === 'tier' && view) { view.R.setTier(tierNow()); size(); }
  };
  app.resetSave = () => progress.requestReset();
  app.applyPrefs(false);

  const size = () => { if (!view) return; view.R.resize(innerWidth, innerHeight); if (app.g) app.g.aspect = innerWidth / innerHeight; };
  addEventListener('resize', size);
  let making = null;
  const needView = () => (making ||= createView($('game'), { tier: tierNow(), settings: gfx }).then(v => { view = app.view = v; size(); return v; }).catch(e => { making = null; throw e; }));

  function screen(s) { app.screen = s; body.dataset.screen = s; controls.enabled = s === 'play'; if (s !== 'play') controls.release(); stamp(); }
  function loading(on, title = '', kicker = '', text = 'Loading…') { $('loading').hidden = !on; if (on) { $('loadTitle').textContent = title; $('loadKicker').textContent = kicker; $('loadText').textContent = text; } }

  // ------------------------------------------------------------ flow
  function drop() {
    token++;
    if (app.g) { pack.detach(); app.g.stop(); app.g = null; }
    hud.reset(); hud.show(false); sound.stopAll(); sound.pause(false);
    $('fade').style.opacity = 0; $('bars').style.setProperty('--bars', 0); $('pack').hidden = true;
  }
  function toTitle() { drop(); app.ci = -1; progress.menu(); view?.unload(); loading(false); screen('title'); ui.title(); sound.music('title'); }

  app.resume = () => { const d = progress.data, m = app.mark(); app.play(CHAPTERS[d.at].id, d.scene, { mark: m }); };
  app.play = async (id, scene = 0, o = {}) => {
    if (app.g && o.carry) app.carry = S.trim(app.g.carry);
    else if (o.mark) app.carry = o.mark.carry || {};
    else app.carry = o.fresh ? {} : (app.mark()?.carry || {});
    drop(); const my = token;
    const ci = typeof id === 'string' ? chapterIndex(id) : -1; app.ci = ci;
    ui.clear(); screen('loading');
    loading(true, ci >= 0 ? CHAPTERS[ci].title : MODES[id]?.title || 'The Hangover', ci >= 0 ? `Chapter ${ci + 1}` : '');
    try {
      const [v, ch] = await Promise.all([needView(), typeof id === 'string' ? loadChapter(id) : id]);
      if (my !== token) return;
      scene = Math.max(0, Math.min(scene, ch.scenes.length - 1));
      saving = ci >= 0 && (!AUTO || TEST); fromStart = scene === 0 || !!o.mark?.stats; assisted = prefs.easy || prefs.speed < 1;
      if (saving || (MODES[id] && !AUTO)) progress.start(ci >= 0 ? BOARD : SIDE_BOARD); else progress.hold();
      app.said = []; caption = ''; runs++;
      const g = await openSession(v, sound, ch, {
        scene, auto: AUTO, quick: QUICK, autoSkip: QUICK && AUTO, easy: prefs.easy, holdToMash: prefs.hold, motion: prefs.motion,
        carry: { ...app.carry }, memo: o.mark?.memo, stats: o.mark?.stats || undefined, photos: ci >= 0 ? S.photosOf(progress.data, ci, ch) : [],
        seed: TEST || AUTO ? 7 : (Date.now() & 0xffff) + 1,
        onEvent: e => onEvent(e),
      });
      if (my !== token) { g.stop(); return; }
      g.artUrl = app.url; app.g = g; controls.attach(g); hud.show(true);
      app.online = prefs.online && !ch.test && !q.has('offline') && (!AUTO || TEST);
      aloneT = 0; if (app.online) pack.attach(g);
      if (g.loading) await g.loading;
      if (my !== token) return;
      if (ci >= 0 && scene === 0 && !g.ui.title && !ch.noTitle) g.title(CHAPTERS[ci].title, `Chapter ${ci + 1}`);
      if (o.mark?.goal) g.note(o.mark.goal, 3.5, 'Welcome back');
      if (app.prev && app.prev !== ch.id) sound.unload(app.prev); app.prev = ch.id;
      loading(false); acc = 0; last = performance.now(); screen('play');
      if (document.hidden && !TEST) pause();
    } catch (e) {
      console.error(e); if (my !== token) return;
      loading(false); screen('broken');
      if (!view) { loading(true, 'The Hangover', '', 'This game needs WebGL 2. Try another browser or turn on hardware acceleration.'); body.dataset.screen = 'error'; return; }
      app.g = null; ui.broken(String(e.message || e)); app.failedStart = [id, scene, o];
    }
  };

  function autosave() {
    const g = app.g; if (!g || !saving || g.state === 'done') return;
    storage.set(MARK_KEY, JSON.stringify(S.bookmark(app.ci, g.index, g)));
    progress.checkpoint(S.markAt(progress.data, app.ci, g.index));
  }
  app.autosave = autosave;

  function onEvent(e) {
    const g = app.g; if (!g) return;
    if (app.online) pack.event(e);
    switch (e.type) {
      case 'scene': autosave(); break;
      case 'line': app.said.push({ who: e.line.who, name: e.line.name, text: e.line.text }); if (app.said.length > 200) app.said.shift(); break;
      case 'photo': if (saving) { const k = (g.chapter.photos || []).findIndex(p => `${g.chapter.id}/${p.id}` === e.key); progress.checkpoint(S.addPhoto(progress.data, app.ci, k)); } break;
      case 'sound': if (prefs.captions && CAPTIONS[e.name]) { caption = `[${CAPTIONS[e.name]}]`; capT = 2.2; } break;
      case 'shake': if (prefs.rumble && e.v > 0.2) rumble(e.v); break;
    }
  }
  function rumble(v) {
    try {
      if (controls.device === 'touch') navigator.vibrate?.(Math.round(20 + v * 60));
      else if (controls.device === 'pad') navigator.getGamepads?.()[0]?.vibrationActuator?.playEffect?.('dual-rumble', { duration: 80 + v * 120, strongMagnitude: v, weakMagnitude: v * 0.6 });
    } catch {}
  }
  function cheer() { if (app.online && app.screen === 'play' && !pack.back() && !pack.link.peers.size) app.g.sound('ui_no'); }

  function pause() { if (app.screen !== 'play' || !app.g) return; autosave(); if (app.online) pack.rest(); sound.pause(true); screen('pause'); ui.pause(); }
  app.pause = pause;
  app.unpause = () => { if (!app.g) return; ui.clear(); hud.show(true); hud.cache = {}; sound.pause(false); if (app.online && app.g.state === 'play') pack.attach(app.g); acc = 0; last = performance.now(); screen('play'); };
  function openBoard() { if (app.screen !== 'play') return; pause(); ui.board(() => app.unpause()); }
  app.retry = () => {
    if (!app.g) { if (app.failedStart) app.play(...app.failedStart); return; }
    const g = app.g; if (g.state === 'error') { g.state = 'play'; g.error = null; }
    sound.stopAll(); sound.music(g.musicId); sound.ambience(g.ambId); g.retry(); app.unpause();
  };
  app.skipScene = () => { const g = app.g; if (!g) return; if (g.state === 'error') { g.state = 'play'; g.error = null; } assisted = true; app.unpause(); g.skipScene(); };
  app.quit = () => { autosave(); toTitle(); };
  $('pauseBtn').addEventListener('click', pause);

  function finished() {
    const g = app.g, ci = app.ci, stats = { ...g.stats }, d = progress.data, id = g.chapter.id;
    app.carry = S.trim(g.carry);
    const r = { id, ci, stats, title: ci >= 0 ? CHAPTERS[ci].title : MODES[id]?.title || id, photos: g.chapter.photos?.length || 0, found: 0, best: false };
    const publish = !assisted && fromStart && stats.score > 0 && !AUTO ? stats.score : null;
    if (ci >= 0) {
      r.found = S.photosOf(d, ci, g.chapter).length; r.best = d.best[ci] > 0 && stats.score > d.best[ci];
      if (saving) { const next = S.finish(d, ci, stats); storage.set(MARK_KEY, JSON.stringify({ at: next.at, scene: 0, carry: app.carry })); progress.finish(publish, next); }
    } else if (MODES[id] && !AUTO) { r.best = d.side > 0 && stats.score > d.side; progress.finish(publish, S.finishSide(d, stats.score)); }
    saving = false;
    if (app.online) pack.detach();
    hud.show(false); sound.hush(); sound.play('win');
    if (ci === CHAPTERS.length - 1) sound.music('credits', { fade: 2 });
    screen('results'); ui.results(r);
    if (ci >= 0 && CHAPTERS[ci + 1] && !QUICK) { loadChapter(CHAPTERS[ci + 1].id).catch(() => {}); sound.load(CHAPTERS[ci + 1].id)?.catch?.(() => {}); }
  }

  // ------------------------------------------------------------ keys and pads in menus
  function key(e) {
    if (ui.capture) { ui.capture.key(e.code); return true; }
    if (document.querySelector('dialog[open]')) return false;
    if (app.screen === 'play') { if (e.code === 'Escape' || e.code === 'KeyP' && !controls.actionFor('KeyP')) { pause(); return true; } return false; }
    if (!ui.name) return false;
    if (e.code === 'Escape' || (e.code === 'Backspace' && ui.back)) { if (ui.back) { app.sfx('ui_back'); ui.back(); } return true; }
    if (ui.name === 'board' && controls.actionFor(e.code) === 'board' && app.g) { ui.back(); return true; }
    const dir = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' }[e.code];
    if (dir) { ui.nav(dir); return true; }
    return false;
  }
  // Range inputs and selects keep their own arrow keys, but Escape still leaves.
  addEventListener('keydown', e => { if (e.code === 'Escape' && ui.back && e.composedPath().some(n => n.matches?.('#screens input, #screens select'))) ui.back(); });
  let padWas = [], padDir = '';
  function padMenu() {
    const p = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); if (!p) return;
    const now = p.buttons.map(b => b.pressed), hit = i => now[i] && !padWas[i];
    const was = padWas; padWas = now;
    if (app.screen === 'play' || !ui.name || !was.length) return;
    if (ui.capture?.pad) { const i = now.findIndex((b, i) => b && !was[i] && i !== 9 && i < 12); if (i >= 0) ui.capture.pad(i); return; }
    const dir = now[12] || p.axes[1] < -0.6 ? 'up' : now[13] || p.axes[1] > 0.6 ? 'down' : now[14] || p.axes[0] < -0.6 ? 'left' : now[15] || p.axes[0] > 0.6 ? 'right' : '';
    if (dir && dir !== padDir) { controls.setDevice('pad'); ui.nav(dir); } padDir = dir;
    if (hit(0)) { controls.setDevice('pad'); controls.padPrev[0] = true; const a = document.activeElement; if (a && ui.root.contains(a)) a.click(); else ui.nav('down'); }
    else if ((hit(1) || hit(9)) && ui.back) { controls.padPrev[9] = true; controls.padPrev[1] = true; ui.back(); }
  }

  // ------------------------------------------------------------ the pack on screen
  function drawPack(g, dt) {
    const box = $('pack'), L = pack.link;
    if (!app.online) { box.hidden = true; return null; }
    box.hidden = false; feedT -= dt;
    const peers = [...L.peers.values()], w = L.world;
    // Alone, the panel says so briefly and then gets out of the way.
    aloneT = peers.length || feedT > 0 ? 0 : aloneT + dt; hud.when('alone', aloneT > 6, v => box.classList.toggle('alone', v));
    const label = feedT > 0 ? feedText : L.status === 'live' ? (w?.bet.live ? `Side bet ${w.bet.got}/${w.bet.need} · ${Math.max(0, Math.ceil((w.bet.end - L.now()) / 1000))}s` : L.streak ? 'Hot streak!' : peers.length ? `Pack of ${peers.length + 1}` : 'Waiting for company') : L.status === 'off' ? 'Offline' : 'Connecting…';
    hud.text('net', label);
    hud.when('pot', w ? (L.streak ? 1 : w.pot / NET.pot).toFixed(2) + L.streak : '', () => { $('pot').hidden = !w; $('pot').style.setProperty('--v', w ? (L.streak ? 1 : w.pot / NET.pot) : 0); box.classList.toggle('hot', L.streak); });
    const here = new Set(pack.here().map(p => p.id));
    hud.when('pals', peers.map(p => `${p.id}:${p.scene >> 4}:${here.has(p.id)}`).join(), () => $('pals').replaceChildren(...peers.map(p => {
      const li = el('li', here.has(p.id) ? 'here' : ''), at = pack.where(p); li.style.setProperty('--c', TAGS[(p.id - 1) % 4]);
      li.append(el('b', '', p.name), el('span', '', here.has(p.id) ? 'with you' : at?.title || MODES[at?.chapter]?.title || '')); return li;
    })));
    hud.when('cheer', peers.length ? `${L.canBack}${controls.device}` : '', v => { const b = $('cheerBtn'); b.hidden = !v; b.disabled = !L.canBack; b.textContent = controls.device === 'touch' ? 'Back up' : `Back up · ${controls.name('cheer')}`; });
    return [...pack.bodies.values()].map(b => ({ at: b.actor, tag: TAGS[(b.peer.id - 1) % 4] }));
  }

  // A few facts on <body> for styling and automated checks.
  function stamp() {
    const d = body.dataset, g = app.g, s = progress.data, put = (k, v) => { v = String(v); if (d[k] !== v) d[k] = v; };
    put('done', S.countDone(s)); put('at', s.at); put('photos', S.countPhotos(s)); put('runs', runs); put('menu', ui.name);
    put('net', app.online && g && pack.link.want ? pack.link.status : 'solo'); put('peers', g && app.online ? pack.link.peers.size : 0);
    if (g) { put('chapter', g.chapter.id); put('scene', g.index); put('score', g.stats.score); put('state', g.state); put('clues', g.clues.length); put('who', g.me?.who || ''); put('cine', g.cine ? 1 : 0); put('game', g.ui.game?.kind || ''); put('guests', pack.bodies.size); }
    else for (const k of ['chapter', 'scene', 'score', 'state', 'clues', 'who', 'cine', 'game', 'guests']) delete d[k];
  }

  // ------------------------------------------------------------ frame
  let shownLoad = false, drawn = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    padMenu();
    const g = app.g;
    if (!g || !view) { if (ui.name !== body.dataset.menu) stamp(); return; }
    if (app.screen === 'play') {
      const rate = prefs.speed * (QUICK && AUTO ? 4 : 1), max = TUNE.maxStepsPerFrame * (rate > 1 ? 4 : 1) + 1;
      g.opts.rate = rate < 1 ? rate : 1; // recorded speech keeps its own pace
      acc += dt * rate; let n = 0;
      while (acc >= TUNE.stepSec && n++ < max) { controls.poll(TUNE.stepSec); g.step(TUNE.stepSec); acc -= TUNE.stepSec; if (g.loading) break; }
      if (n >= max || g.loading) acc = 0;
      if (app.online) pack.update(dt);
      // Automated runs on software GL draw sparingly.
      if (TEST && (QUICK || AUTO)) view.skipDraw = (drawn = (drawn + 1) % 6) !== 0;
      present(view, sound, g, dt);
      if (!!g.loading !== shownLoad) { shownLoad = !!g.loading; body.classList.toggle('moving', shownLoad); }
      if ((capT -= dt) <= 0) caption = '';
      if ((markT += dt) > 20) { markT = 0; autosave(); }
      const tags = drawPack(g, dt);
      hud.update(g, view, { subs: prefs.subs || prefs.muted || !sound.audible(g.chapter.id, g.line?.id), caption, hints: prefs.hints, tags, instant: QUICK });
      $('fade').style.opacity = (g.fx.fade * (g.fx.fadeColor[0] > 0.5 ? Math.max(0.3, prefs.flash) : 1)).toFixed(3);
      if (g.state === 'done') finished();
      else if (g.state === 'failed') { if (app.online) pack.detach(); hud.show(false); screen('failed'); ui.failed(); }
      else if (g.state === 'error') { if (app.online) pack.detach(); hud.show(false); screen('broken'); ui.broken(String(g.error?.message || g.error)); }
    } else if (app.screen === 'results' && !g.loading && view.place) { g.step(dt); present(view, sound, g, dt); }
    stamp();
  }

  lifecycle(() => { controls.release(); if (app.screen === 'play' && !(TEST && q.has('stay'))) pause(); else autosave(); }, () => { last = performance.now(); acc = 0; });
  $('game').addEventListener('webglcontextlost', e => { e.preventDefault(); autosave(); loading(true, 'The Hangover', '', 'The graphics stopped. Reload the page to carry on from your last scene.'); });

  window.__game = { app, get g() { return app.g; }, get view() { return view; }, sound, pack, get save() { return progress.data; } };
  requestAnimationFrame(frame);

  progress.mount({
    hosts: [$('host')], boards: { [BOARD]: 'Best chapter', [SIDE_BOARD]: 'Best side bet' }, describe: S.describe,
    apply: (_, reset) => { if (reset) { storage.set(MARK_KEY, 'null'); app.carry = {}; } if (ui.name === 'title') ui.title(); stamp(); },
    ready: c => pack.link.use(c),
  });
  setTimeout(() => pack.link.unavailable(), 8000);

  if (q.get('ch')) app.play(q.get('ch'), +(q.get('scene') || 0));
  else if (q.get('place') || q.get('game')) app.play(sandbox(q));
  else {
    toTitle();
    // Warm up behind the title so Continue is quick.
    if (!q.has('cold')) setTimeout(() => { needView().then(() => { const c = CHAPTERS[progress.data.at]; return loadChapter(c.id).then(ch => { if (!app.g && app.screen === 'title') return Promise.all([view.prepare(ch), sound.load(c.id)]); }); }).catch(() => {}); }, 400);
  }
}
