// Boot, menus and the main loop.
import { T, DIFFICULTY } from './tuning.js';
import * as C from './campaign.js';
import { CHAPTERS, PARTS } from './story/index.js';
import { Director } from './director.js';
import { MAPS } from './maps.js';
import { FOES } from './defs.js';
import { blankInput } from './sim.js';
import { Bot } from './bot.js';
import { Input, BINDS, LABELS, keyName } from './input.js';
import { Link, BOARD, FLAG, DISPATCH } from './live.js';
import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { UI, $, el, setText, setBar, show, fmtTime, peerColor } from './ui.js';
import { Bookmarks, whereabouts } from './bookmark.js';
import { clamp, dampAngle } from './util.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer');
// ?quick=1 runs shortened objectives on autopilot for automated tests and records nothing.
const QUICK = params.has('quick'), AUTO = QUICK || params.has('autoplay');
const fmt = n => Math.round(n).toLocaleString('en-US');
const MAP_IDS = Object.keys(MAPS);

// ------------------------------------------------------------------ preferences
const PREF = 'forever-war.prefs-v1';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches, coarse = matchMedia('(pointer: coarse)').matches;
const prefs = { quality: 'auto', diff: 'normal', music: 0.6, sfx: 0.85, voice: 1, autoTalk: true, muted: false, shake: calm ? 0 : 1, flash: calm ? 0.25 : 1, motion: calm ? 0.2 : 1, sens: 1, invert: false, subs: true, hints: true, hud: 1, online: true, tapUse: false, rumble: true, assist: true, keys: { ...BINDS } };
try { const s = TRAILER ? null : JSON.parse(localStorage.getItem(PREF)); if (s) { for (const k in prefs) if (k !== 'keys' && typeof s[k] === typeof prefs[k]) prefs[k] = s[k]; for (const k in BINDS) if (typeof s.keys?.[k] === 'string') prefs.keys[k] = s.keys[k]; } } catch { /* defaults */ }
if (!DIFFICULTY[prefs.diff]) prefs.diff = 'normal';
const LEVELS = ['auto', 'min', 'low', 'medium', 'high', 'ultra']; if (!LEVELS.includes(prefs.quality)) prefs.quality = 'auto';
const savePrefs = () => { if (TRAILER) return; try { localStorage.setItem(PREF, JSON.stringify(prefs)); } catch { /* private mode */ } };

const describe = d => `${C.doneCount(d)}/${CHAPTERS.length} chapters · ${CHAPTERS[Math.min(d.ch, CHAPTERS.length - 1)].title} · best ${fmt(d.best)}`;
let progress = { data: C.fresh(), start() {}, finish(s, d) { if (d) this.data = d; }, checkpoint(d) { this.data = { ...d }; }, menu() {}, hold() {} };
let save = C.fresh();
// The campaign save moves on at every beat. The bookmark follows each line and each step inside one.
const marks = new Bookmarks((() => { try { return TRAILER ? null : localStorage; } catch { return null; } })());
let base = null, markT = 0;
function remember() {
  if (AUTO || musterFrom || !dir || !base) return;
  const m = dir.bookmark(); if (m && m.bi === base.beat && dir.ci === base.ch) { marks.write(base, m); markT = 0; }
}

// ------------------------------------------------------------------ state
let R, view, stage, pres, ui, input, sound, voice, link, dir, G;
let owed = null;
let voiced = false, gapT = 0, unheard = null, runs = 0, arriving = null, stallT = 0;
let screen = 'loading', acc = 0, last = 0, stopT = 0, slowT = 0, bot = null, autoT = 0, taught = {}, state = '', stepAcc = 0, autoTier = 'medium', gov, deadT = 0, pendingDead = null, endT = 0, result = null, musterFrom = null;
const K = a => keyName(prefs.keys[a]);
const kbd = a => `<kbd>${K(a)}</kbd>`;
const touch = () => input.device === 'touch';

function fail(msg) { $('errmsg').textContent = msg; show($('error'), true); show($('loading'), false); document.body.dataset.screen = 'error'; $('reload').onclick = () => location.reload(); }
let loadTimer;
function loading(on, text, kicker) {
  const l = $('loading'); clearTimeout(loadTimer);
  if (on) {
    if (text) $('loadtext').textContent = text; if (kicker) $('loadkicker').textContent = kicker;
    G.progress.asked = G.progress.got = 0; setBar($('loadbar'), 0.05);
    const reveal = () => { show(l, true); l.classList.remove('gone'); };
    if (screen === 'loading' || !l.hidden) reveal(); else loadTimer = setTimeout(reveal, 250);
    document.body.dataset.loading = '1';
  } else { delete document.body.dataset.loading; setBar($('loadbar'), 1); l.classList.add('gone'); loadTimer = setTimeout(() => show(l, false), 400); }
}
setInterval(() => { if (G && document.body.dataset.loading) setBar($('loadbar'), 0.08 + 0.9 * G.progress.got / Math.max(1, G.progress.asked)); }, 100);

function setScreen(s) {
  screen = s; document.body.dataset.screen = s;
  for (const [id, n] of [['title', 'title'], ['select', 'select'], ['pausemenu', 'paused'], ['dead', 'dead'], ['debrief', 'debrief']]) show($(id), s === n);
  show($('hud'), s === 'play' || s === 'paused' || s === 'dead');
  if (s !== 'play' && s !== 'paused' && s !== 'dead') for (const id of ['talk', 'card', 'task', 'cmd']) show($(id), false);
  syncInput();
  if (s !== 'play') { input.unlock(); sound.loop('beam', 0); }
}
function syncInput() {
  const live = screen === 'play' && ['do', 'ride', 'transit', 'task', 'cmd'].includes(dir?.state);
  if (input.enabled !== live) { input.enabled = live; input.clear(); }
  input.wantLock = dir?.state === 'do'; input.strafe = dir?.state !== 'do';
  if (!(live && dir.state === 'do') && input.locked) input.unlock();
  document.body.classList.toggle('touch', touch()); ui.layout(touch());
  show($('touch'), touch() && live && ['do', 'ride', 'transit'].includes(dir.state));
  syncPads();
}
function syncPads() {
  if ($('touch').hidden) return;
  const st = dir.state, sim = dir.sim, w = sim?.p.weapon || { kind: 'none' }, armed = w.kind !== 'none', m = dir.mode;
  const vis = { fire: st === 'do' ? armed : st === 'ride' && !!m.def.targets, alt: st === 'do' && !!w.alt, dodge: st === 'ride' || (st === 'do' && armed), jump: st === 'do' && !sim.w.indoor, crouch: st === 'do' && (armed || !!sim.hazard || !!sim.rules.swim), rally: st === 'do' && armed, reload: st === 'do' && (w.kind === 'gun' || sim.stash > 0), sprint: st === 'ride', use: st === 'do' && !!sim.p.focus };
  for (const k in vis) show($('t-' + k), vis[k]);
  setText($('t-fire'), w.kind === 'melee' ? 'Strike' : w.kind === 'bow' ? 'Draw' : w.kind === 'throw' ? 'Throw' : 'Fire');
  setText($('t-alt'), { grenade: 'Grenade', rocket: 'Rocket', block: 'Block', sword: 'Sword' }[w.alt] || 'Alt');
  setText($('t-jump'), sim?.rules.swim ? 'Up' : 'Jump'); $('t-crouch').classList.toggle('held', !!sim?.p.crouch && !sim.rules.swim); setText($('t-crouch'), sim?.rules.swim ? 'Down' : 'Duck'); setText($('t-reload'), w.kind === 'gun' ? 'Load' : 'Bow');
  $('pads').classList.toggle('calm', !vis.fire && !vis.dodge);
  if (vis.use) { setText($('t-use'), sim.p.focus.label || 'Use'); const k = (sim.p.focus.prog || 0).toFixed(2), u = $('t-use'); if (u._p !== k) { u._p = k; u.style.setProperty('--p', k); } }
}

// ------------------------------------------------------------------ host
const guard = p => Promise.resolve(p).catch(e => { console.error(e); fail('This chapter could not be loaded. Check your connection and try again.'); });
const mapNo = () => (dir?.sim && dir.W ? MAP_IDS.indexOf(dir.W.id) + 1 : 0);
function teach(id, keys, tch, s = 6) { if (taught[id] || !prefs.hints || AUTO) return; taught[id] = 1; ui.hint(touch() ? tch : keys, s); }
function rumble(k, ms) { if (!prefs.rumble) return; try { if (input.device === 'pad') navigator.getGamepads()[0]?.vibrationActuator?.playEffect('dual-rumble', { duration: ms, strongMagnitude: k, weakMagnitude: k }); else if (touch()) navigator.vibrate?.(ms * 0.3); } catch { /* unsupported */ } }

const FXN = { bond: ['Marygay', 'will remember that', 'is hurt'], trust: ['Your troops', 'trust you more', 'doubt you'], mercy: ['Conscience', 'stays clear', 'grows heavier'] };
const host = {
  error(e) { guard(Promise.reject(e)); },
  checkpoint(ci, bi) {
    if (AUTO || musterFrom) return;
    const was = base; save.ch = ci; save.beat = Math.min(63, bi); base = { ...save }; progress.checkpoint(save);
    const d = dir; queueMicrotask(() => { if (dir === d) remember(); });
    if (was && was.ch === ci && bi > was.beat && ['do', 'task', 'cmd', 'ride', 'transit'].includes(CHAPTERS[ci].beats[was.beat]?.k)) saved();
  },
  moved() { remember(); },
  scene(b, d, need) { loading(true, d.ch.place, d.ch.title); hush(); return Promise.all([pres.scene(b, d, need), arriving]).then(() => loading(false)); },
  vista(b, d) { loading(true, d.ch.place, d.ch.title); hush(); return Promise.all([pres.vista(b, d), arriving]).then(() => loading(false)); },
  stage(b, m, d) { loading(true, b.k === 'transit' ? `${b.from} → ${b.to}` : d.ch.place, d.ch.title); hush(); return Promise.all([pres.staged(b, m, d), arriving]).then(() => loading(false)); },
  tag(t, on) { view.S?.show(t, on); },
  fx(f, d, instant) { pres.fx(f, d, instant); },
  card(b, d) { ui.card(b, t => d.fill(t)); autoT = 0; hush(); if (b) { speak(b.by || 'N', b.text, T.voiceCardLeadS); if (!voiced) sound.duck(0.2, 2); } },
  line(l, d) {
    // chatter left over from the objective just finished plays out before the conversation starts
    const left = l && !d.after && (ui.radioOn || ui.radioQ.length) && !AUTO;
    ui.line(l, choose); pres.frameLine(l, d); autoT = 0;
    if (left) { owed = { l, d, t: 0 }; show($('talk'), false); return; }
    owed = null; hush();
    if (!l) return;
    d.o.speak = voice.audible;
    speak(l.w, l.t, T.voiceLeadS);
    const nx = d.queue[0]; if (nx?.t) voice.prime(nx.w, nx.t);
    syncTalk();
    if (!touch() && l.opts) $('choices').firstChild?.focus({ preventScroll: true });
  },
  chose(o, d, quiet) {
    if (!quiet) sound.play('use', 0.6);
    for (const k in FXN) if (o.fx[k]) ui.feed(`${FXN[k][0]} ${FXN[k][o.fx[k] > 0 ? 1 : 2]}`);
    if (o.fx.course) ui.feed(o.fx.course < 0 ? 'Hard burn plotted' : 'Long arc plotted');
    clocks();
  },
  perk(p) { ui.feed(p.say); },
  radio(who, text, d, src) { ui.radio(who, text, src); },
  play(b, d) {
    bot = null; if (!(view.cine?.keep && b.t === 'wait')) view.shot(null); if (d.tries || (!ui.radioOn && !ui.radioQ.length)) hush();
    blur();
    if (b.k === 'do') {
      const fighty = b.t === 'fight' || b.t === 'survive';
      if (fighty && !b.autoEnd && !['stasis'].includes(pres.music) && b.waves?.some(w => w.some(g => FOES[g[0]].speed || FOES[g[0]].ai === 'turret'))) sound.score('battle');
      if (b.hint && prefs.hints) ui.hint((touch() ? b.hint.replace('Crouch', 'Duck').replace('Sprint after', 'Push the stick far forward to chase').replace(/^Sprint\.$/, 'Push the stick far forward to sprint.') : b.hint) + (b.hazard?.kind === 'bubbles' && !touch() ? ` ${kbd('crouch')}` : ''), 7);
      else if (fighty) { const k = d.sim.p.weapon.kind; teach('f' + k, k === 'melee' ? `<b>Click</b> to strike · hold <b>right mouse</b> to block · ${kbd('dodge')} dodge` : k === 'bow' || k === 'throw' ? `Hold <b>click</b> and release · ${kbd('dodge')} dodge · ${kbd('rally')} rally` : `<b>Click</b> to fire · <b>right mouse</b> secondary · ${kbd('dodge')} dodge · ${kbd('rally')} rally`, k === 'melee' ? 'Tap Strike · hold Block' : k === 'bow' || k === 'throw' ? `Hold ${k === 'bow' ? 'Draw' : 'Throw'}, drag to aim, release` : 'Hold Fire and drag to aim'); }
      else teach('move', `${kbd('fwd')}${kbd('left')}${kbd('back')}${kbd('right')} move · <b>mouse</b> look · ${kbd('sprint')} sprint · ${kbd('use')} interact`, 'Left thumb moves, push far to sprint · right thumb looks');
    }
    if (b.k === 'ride') ui.hint(touch() ? 'Steer through the rings with the left stick' : `${kbd('left')}${kbd('right')}${b.fly ? kbd('fwd') + kbd('back') : ''} steer · ${kbd('sprint')} boost · ${kbd('dodge')} evade${b.targets ? ` · ${kbd('fire')} fire` : ''}`, 6);
    if (b.k === 'transit') ui.hint(touch() ? 'Push the stick up or down to hold the band' : `${kbd('fwd')}${kbd('back')} hold your course inside the band`, 6);
  },
  task(b, m) { blur(); ui.task(b, m); },
  cmd(b, m) { blur(); ui.cmd(b, m); sound.score('battle'); },
  ended(b) {
    if (b.k === 'task') ui.task(null); if (b.k === 'cmd') ui.cmd(null); if (b.k === 'transit') ui.transit(null);
    if (['do', 'task', 'cmd', 'ride'].includes(b.k)) link.contribute(b.k === 'do' ? 6 : 4);
    if ((b.k === 'cmd' || b.t === 'fight' || b.t === 'survive') && pres.music) sound.score(pres.music);
    if (b.k === 'do') { show($('prompt'), false); $('hint').classList.remove('on'); }
  },
  arrived(b, d) { const y = d * (dir.ch.scale || 0); if (Math.abs(y) >= 0.05) ui.feed(`Arrived ${fmtTime(Math.abs(y))} ${y > 0 ? 'behind' : 'ahead of'} schedule`); link.dispatch(4, dir.ci); clocks(); },
  respawn() { view.attach(dir.sim, dir.body, { camo: dir.camo }); view.fx.clear(); pres.dropPeers(); },
  dead(why) { hush(); pendingDead = why; deadT = QUICK ? 0.2 : 1.6; link.dispatch(2, dir.ci); rumble(1, 400); },
  finish(r, d) {
    result = r; endT = 0; link.dispatch(1, d.ci); link.contribute(15);
    if (musterFrom) { Object.assign(save, { ch: musterFrom.ch, beat: musterFrom.beat }); musterFrom = null; } else if (!AUTO) marks.clear();
    base = null;
    if (!AUTO) progress.finish(prefs.diff === 'story' ? null : r.score, { ...save });
    sound.score(r.last ? 'home' : 'calm'); sound.ambience(null);
    setTimeout(() => { if (dir === d && d.state === 'end') debrief(); }, QUICK ? 50 : 900);
  },
  event(e, d) {
    const sim = d.sim, onGround = sim && d.state !== 'ride' && !d.mode;
    if (onGround && view.sim === sim) {
      view.handle(e); sound.event(e, { x: sim.p.x, z: sim.p.z, yaw: view.cam.yaw }, sim);
      switch (e.type) {
        case 'hit': if (e.by === 'me') { ui.hitT = 0.12; ui.hitKill = false; } break;
        case 'kill': if (e.by === 'me') { ui.hitT = 0.3; ui.hitKill = true; link.contribute(2); rumble(0.4, 80); if (T.on.slowMo && prefs.motion > 0.3 && (e.big || (e.last && sim.obj?.t === 'fight' && sim.obj.wave >= sim.obj.waves.length))) slowT = T.slowMoS; if (e.how === 'melee' && T.on.hitStop) stopT = T.killStopS; } break;
        case 'impact': if (T.on.hitStop) stopT = T.hitStopS * (e.blocked ? 0.5 : e.fin ? 1.5 : 1); rumble(0.3, 60); if (e.blocked) teach('guard', 'Blows glance off a guard. Parry, or strike as they recover.', 'Parry, then strike'); break;
        case 'glance': ui.warn('Glanced off. Wait for it to commit.', 1.4); break;
        case 'weak': ui.hitT = 0.3; ui.hitKill = true; rumble(0.4, 80); break;
        case 'slipped': ui.warn('It slipped away!', 1.6); break;
        case 'rage': ui.warn('It is enraged', 2); break;
        case 'hurt': rumble(0.6, 120); if (e.from) ui.hurtDirs.push({ ...e.from, t: 1 }); if (!R.post) { $('veil').className = 'hurt'; $('veil').style.opacity = 0.6 * prefs.flash; setTimeout(() => { $('veil').style.opacity = 0; }, 200); } break;
        case 'shot': link.emit(0, mapNo(), e.to); break;
        case 'fire': case 'launch': case 'loose': case 'swing': link.emit(0, mapNo(), sim.beam?.to || { x: sim.p.x + Math.sin(sim.p.yaw) * 10, y: sim.p.y + 1, z: sim.p.z + Math.cos(sim.p.yaw) * 10 }); break;
        case 'rally': link.emit(1, mapNo(), sim.p); link.dispatch(3, d.ci); ui.feed('Rallied'); break;
        case 'perfect': ui.feed('Perfect dodge +25'); break;
        case 'parry': ui.feed('Parry +20'); stopT = 0.08; break;
        case 'overheat': ui.warn('Overheated', 1.2); teach('heat', 'Fire in shorter bursts to keep the laser cool', 'Fire in shorter bursts'); break;
        case 'warn': ui.warn({ bubbles: 'Get down!', darts: 'Darts incoming', shells: 'Barrage!', quake: 'Tremor!' }[e.kind] || 'Incoming'); break;
        case 'wave': if (e.n > 1 && e.of > 1) ui.warn(`Wave ${e.n}`, 1.4); break;
        case 'swap': ui.feed(e.w === 'sword' ? 'Sword drawn' : 'Bow ready'); break;
        case 'used': case 'deliver': link.contribute(1); break;
      }
    } else {
      sound.event(e, null, null);
      if (d.state === 'task') { if (e.type === 'good' && d.mode?.kind !== 'mash') ui.taskFx(true); if (e.type === 'bad') ui.taskFx(false); }
      else if (d.state === 'cmd') ui.cmdFx(e);
      else { stage.handle(e); if (e.type === 'crash') rumble(0.7, 200); }
    }
  },
};
const act = f => { try { const r = f(); syncState(); guard(r); } catch (e) { guard(Promise.reject(e)); } };
const blur = () => { if (document.activeElement && document.activeElement !== document.body) document.activeElement.blur?.(); };
function choose(i = 0) {
  if (screen !== 'play' || !dir) return; if (owed) { settle(); return; } sound.play('next');
  // a long letter read in silence turns a page at a time
  if (dir.state === 'card' && !AUTO && ui.page + 1 < ui.pages.length && !(voiced && voice.main.busy)) { ui.turn(ui.page + 1); if (voiced) gapT = 0.001; return; }
  act(() => dir.advance(i)); }
function settle() { const o = owed; owed = null; hush(); if (o && o.d === dir && dir.line === o.l) host.line(o.l, o.d); }
function hush() { owed = null; voice.stop(); ui.clearRadio(); voiced = false; gapT = 0; unheard = null; }
function speak(w, t, lead) {
  voiced = voice.say(w, t, lead) > 0; gapT = 0;
  view.voiceLevel = voiced ? () => voice.main.level : null;
  // a line with nothing to say, such as a word the player never hears, passes by itself
  if (!voiced && t && !/[a-z0-9]/i.test(t) && voice.audible && voice.pack) { voiced = true; gapT = -T.voiceSilentS; }
  // sound or the pack may arrive a moment late; the line is then spoken after all
  unheard = !voiced && t && /[a-z0-9]/i.test(t) && voice.enabled ? { w, t, lead } : null;
  $('talk').dataset.voiced = voiced ? '1' : '0';
}
// The system can take the sound away mid-line. The pace then goes back to the player.
function watchVoice(dt) {
  stallT = voice.main.busy && !voice.audible ? stallT + dt : 0;
  if (stallT > T.voiceStallS) { stallT = 0; voice.stop(); voiced = false; $('talk').classList.remove('speaking'); $('talk').dataset.voiced = '0'; }
}
function syncTalk() {
  const on = (voice.audible || (voiced && voice.wanted)) && !!voice.pack;
  show($('autotalk'), on); show($('replay'), on && !!dir?.line?.t);
  setText($('autotalk'), prefs.autoTalk ? 'Auto on' : 'Auto off'); $('autotalk').setAttribute('aria-pressed', prefs.autoTalk);
}
// Voiced dialogue runs on by itself, like an audiobook, until a choice.
function followVoice(dt) {
  if (unheard && voice.audible && voice.pack) { const u = unheard; speak(u.w, u.t, u.lead); unheard = null; dir.o.speak = true; syncTalk(); }
  if (!voiced) return;
  const st = dir.state, busy = voice.main.busy;
  $('talk').classList.toggle('speaking', busy && st === 'talk');
  if (st === 'card') ui.follow(voice.main.progress, voice.main.cur?.buf && (f => voice.main.pauseNear(f)));
  if (busy) return;
  if (gapT === 0 && dir.sim) { for (const e of dir.sim.ents) e.talking = false; view.talking = false; }
  gapT += dt;
  if (st === 'talk' && dir.line?.opts) return;
  if (!prefs.autoTalk && !AUTO && !dir.line?.said) return;
  if (gapT > (st === 'card' ? T.voiceCardGapS : T.voiceGapS)) { voiced = false; act(() => dir.advance(0)); }
}

// ------------------------------------------------------------------ flow
function clocks() {
  const ch = dir?.ch; if (!ch) return; const c = C.clocks(ch, save), gap = C.techGap(ch, save);
  setText($('c-year'), Math.floor(c.year)); setText($('c-age'), c.age.toFixed(1)); setText($('c-pay'), C.money(ch, C.backPay(ch, save)));
  setText($('c-gap'), `${gap >= 0 ? '+' : ''}${Math.round(gap * 100)}%`); show($('c-gapbox'), !!ch.gap || Math.abs(gap) > 0.01);
  setText($('chname'), `${dir.ci + 1}. ${ch.title}`);
  Object.assign($('hud').dataset, { ci: dir.ci, year: Math.floor(c.year), done: C.doneCount(save) });
}
function saved() { const e = $('saved'); e.classList.add('on'); ui.later('saved', 2.2, () => e.classList.remove('on')); }
async function play(ci, bi = 0) {
  dir?.stop(); base = null; hush(); voice.hold(false); ui.reset(); ui.line(null); ui.card(null); ui.task(null); ui.cmd(null); ui.transit(null); ui.objective(''); pendingDead = null; result = null; stopT = slowT = 0; state = '';
  save = { ...(dir ? save : progress.data) };
  const mark = !musterFrom && !AUTO && save.ch === ci && save.beat === bi ? marks.find(save, CHAPTERS) : null;
  if (!musterFrom && !AUTO) { save.ch = ci; save.beat = bi; if (!mark) marks.clear(); }
  dir = new Director(CHAPTERS, save, host, { diff: prefs.diff, quick: QUICK, god: AUTO && !params.has('mortal'), speak: voice.audible });
  const d = dir; d.ci = ci; d.ch = CHAPTERS[ci];
  progress.start(BOARD); document.body.dataset.runs = ++runs; delete $('hud').dataset.hp; setScreen('play'); clocks(); document.body.dataset.ch = d.ch.id;
  if (prefs.online && !link.src) link.attach(netState);
  netLabel();
  loading(true, d.ch.title, `${d.ch.part} · ${Math.floor(d.ch.year)}`);
  try {
    // the voices download while the scene loads
    const v = arriving = voice.load(d.ch.id);
    if (!['scene', 'vista', 'ride', 'transit'].includes(d.ch.beats[0].k)) await v;
    if (dir !== d) return; await d.start(ci, bi, mark);
  } catch (e) { console.error(e); return fail('This chapter could not be loaded. Check your connection and try again.'); }
  if (dir !== d) return;
  syncState(); loading(false); last = performance.now(); remember(); clocks();
  if (d.state !== 'card') ui.banner(bi > 0 ? 'Resuming' : `${d.ch.part} · ${Math.floor(C.clocks(d.ch, save).year)}`, d.ch.title);
  link.dispatch(0, ci);
}
function netState() {
  const s = dir?.sim, p = s?.p;
  if (!p) return { ch: dir?.ci || 0, map: 0, x: 0, y: 0, z: 0, yaw: 0, f: FLAG.BUSY };
  return { ch: dir.ci, map: mapNo(), x: p.x, y: p.y, z: p.z, yaw: p.yaw, f: (p.aiming || p.firing ? FLAG.FIRE : 0) | (p.speed > 0.5 ? FLAG.MOVE : 0) | (p.dead ? FLAG.DOWN : 0) | (dir.state !== 'do' ? FLAG.BUSY : 0) };
}
function netLabel() {
  const n = link.peers.size + 1, s = link.status;
  setText($('net'), s === 'live' ? (n > 1 ? `Live · ${n} soldiers` : 'Live · awaiting others') : { off: prefs.online ? 'Offline' : 'Solo', connecting: 'Connecting', retrying: 'Reconnecting' }[s]);
  $('net').classList.toggle('live', s === 'live'); $('net').dataset.s = s; $('net').dataset.peers = link.peers.size;
  show($('force'), s === 'live');
  const key = [...link.peers.values()].map(p => p.id + ':' + p.ch).join();
  if ($('roster')._k !== key) { $('roster')._k = key; $('roster').replaceChildren(...[...link.peers.values()].map(p => el('li', { text: `${p.name} · ${Math.floor(CHAPTERS[p.ch]?.year || 1997)}`, style: `--c:${peerColor(p.id)}` }))); }
}
const here = () => { const m = mapNo(); return m ? [...link.peers.values()].filter(p => p.map === m) : []; };

function pause() {
  if (screen !== 'play' || !dir || dir.state === 'end') return;
  remember(); setScreen('paused'); link.leave(); sound.quiet(true); voice.hold(true);
  $('pkicker').textContent = `${dir.ch.part} · ${dir.ch.title}`;
  $('pnote').textContent = AUTO ? '' : musterFrom ? 'Your own campaign is kept where you left it.' : 'Progress saves automatically. Continue from the title screen to pick up here.';
  show($('skipobj'), ['do', 'task', 'cmd', 'ride', 'transit'].includes(dir.state));
  $('muster').replaceChildren(...musterList.filter(p => p.ch !== dir.ci && CHAPTERS[p.ch]).slice(0, 4).map(p => el('button', { text: `Muster with ${p.name}: ${CHAPTERS[p.ch].title}`, onclick: () => { musterFrom ||= { ch: save.ch, beat: save.beat }; play(p.ch, 0); } })));
  if (!touch()) $('resume').focus({ preventScroll: true });
}
let musterList = [];
function openPause() { musterList = [...link.peers.values()].map(p => ({ name: p.name, ch: p.ch })); pause(); }
function resume() {
  if (screen !== 'paused') return;
  dir.o.diff = prefs.diff; if (dir.sim) dir.sim.diff = DIFFICULTY[prefs.diff];
  setScreen('play'); last = performance.now(); voice.hold(false); dir.o.speak = voice.wanted; syncTalk();
  // a context still waking after an app switch keeps its place in the line
  if (voiced && !voice.wanted) { voice.stop(); voiced = false; $('talk').classList.remove('speaking'); $('talk').dataset.voiced = '0'; }
  if (prefs.online) link.attach(netState);
  sound.quiet(false);
}
const word = (v, w) => w[v < 40 ? 0 : v < 55 ? 1 : v < 70 ? 2 : 3];
const standingRows = s => [['Marygay', word(s.bond, ['Distant', 'Guarded', 'Close', 'Devoted'])], ['Your troops', word(s.trust, ['Resentful', 'Wary', 'Steady', 'Loyal'])], ['Conscience', word(s.mercy, ['Heavy', 'Troubled', 'Holding', 'Clear'])]];
const epilogue = s => [
  s.bond >= 70 ? 'Marygay never had to wonder whether you would come.' : s.bond < 55 ? 'You have the rest of your lives to say what went unsaid.' : 'You and Marygay found your way back to each other.',
  s.trust >= 64 ? 'The survivors of Strike Force Gamma still raise a glass to their major.' : s.trust < 54 ? 'Some of your troops never forgave you.' : 'Your troops remember a fair commander.',
  s.mercy >= 64 ? 'You kept more of yourself than the war meant to leave you.' : s.mercy < 52 ? 'Some nights the old orders still come back.' : 'You carry what you did, and you carry on.',
].join(' ');
function debrief() {
  const r = result, ch = dir.ch, c = C.clocks(ch, save), nx = CHAPTERS[dir.ci + 1];
  Object.assign($('debrief').dataset, { score: r.score, ci: dir.ci });
  $('dkicker').textContent = r.last ? 'The war is over' : `${ch.part} · chapter complete`; $('dtitle').textContent = ch.title; $('dscore').textContent = '0';
  const rows = [['Time', `${Math.floor(r.time / 60)}:${String(Math.floor(r.time % 60)).padStart(2, '0')}`], ['Enemies stopped', r.kills], ['Deaths', r.deaths], ['Years on Earth\'s calendar', Math.round(c.served)], ['Years you lived', ch.subj.toFixed(1)], ['Back pay', C.money(ch, C.backPay(ch, save))]];
  if (Math.abs(c.drift) >= 0.1) rows.push(['Against the schedule', `${fmtTime(Math.abs(c.drift))} ${c.drift > 0 ? 'late' : 'early'}`]);
  for (const [k, v] of standingRows(save)) rows.push([k, v]);
  $('dstats').replaceChildren(...rows.flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })]));
  $('dnext').textContent = nx ? `Next: ${nx.title}, ${Math.floor(nx.year)}. ${nx.blurb}` : `${C.doneCount(save)} of ${CHAPTERS.length} chapters served. ${epilogue(save)}`;
  $('dgo').textContent = nx ? 'Next chapter' : 'Finish';
  hush(); if (nx && voice.enabled && voice.wanted) voice.fetch(nx.id);
  state = document.body.dataset.state = 'end'; setScreen('debrief'); sound.play('done'); if (!touch()) $('dgo').focus({ preventScroll: true });
}

async function titleScene() {
  await pres.serial({ gen: 0 }, async () => {
    pres.resetLook();
    await stage.space('deep', [{ m: 'cruiser', at: [0, 0, 0], rz: -0.12 }, { m: 'fighter', at: [80, 38, 120], s: 1.4, with: true }, { m: 'fighter', at: [110, 30, 40], s: 1.4, with: true }], { mark: [0.6, 0.4], ship: [0.36, -0.2], turn: -0.75, dist: 0.95, tall: { mark: [0.45, 0.78], ship: [-0.15, 0.64], dist: 1.15 } });
    pres.fadeIn = 1;
  });
}
async function toTitle() {
  remember(); base = null; dir?.stop(); dir = null; musterFrom = null; hush(); voice.hold(false); link.leave(); ui.reset(); pendingDead = null; state = ''; document.body.dataset.state = 'idle';
  progress.menu(); save = { ...progress.data };
  refreshTitle(); setScreen('title'); sound.score('theme'); sound.ambience(null);
  if (!coarse) $('play').focus({ preventScroll: true });
  loading(true, 'The Forever War', 'Standby');
  try { await titleScene(); } catch (e) { console.error(e); }
  loading(false);
}
function refreshTitle() {
  const d = progress.data, n = C.doneCount(d), going = n > 0 || d.beat > 0 || d.ch > 0 || !!marks.find(d, CHAPTERS), ch = CHAPTERS[Math.min(d.ch, CHAPTERS.length - 1)];
  const where = d.beat > 1 ? ` · ${Math.round(d.beat / ch.beats.length * 100)}% · ${whereabouts(ch, d.beat)}` : '';
  $('playlabel').textContent = going ? 'Continue' : 'Enlist'; $('playsub').textContent = going ? `${ch.title} · ${Math.floor(C.clocks(ch, d).year)}${where}` : 'Missouri, 1997. The draft letter has come.';
  $('chsub').textContent = n ? `${n} of ${CHAPTERS.length} complete` : `${CHAPTERS.length} chapters, any one to start`;
}
function buildSelect() {
  const d = progress.data, box = $('chlist'); box.replaceChildren();
  for (const part of PARTS) {
    box.append(el('h3', { text: part }));
    const g = el('div', { class: 'grid' }); box.append(g);
    CHAPTERS.forEach((c, i) => { if (c.part !== part) return; const done = C.isDone(d, i);
      g.append(el('button', { class: (done ? 'done ' : '') + (i === d.ch ? 'cur' : ''), 'data-ch': c.id, onclick: () => { sound.play('ui'); play(i, i === d.ch ? d.beat : 0); } }, el('i', { text: done ? '✓' : String(i + 1).padStart(2, '0') }), el('b', { text: c.title }), el('em', { text: i === d.ch && d.beat > 1 ? `Resume · ${Math.round(d.beat / c.beats.length * 100)}% through` : `${Math.floor(c.year)} · ${c.place}` }), el('span', { text: c.blurb }))); });
  }
}
function buildJournal() {
  const box = $('jbody'), cur = dir ? dir.ci : progress.data.beat > 0 ? progress.data.ch : -1, d = dir ? save : progress.data; box.replaceChildren();
  let any = false;
  const order = CHAPTERS.map((c, i) => i).filter(i => i === cur || C.isDone(d, i)); if (cur >= 0) order.sort((a, b) => (b === cur) - (a === cur));
  if (order.length) box.append(el('p', { class: 'note', text: standingRows(d).map(([k, v]) => `${k}: ${v}`).join(' · ') + '. Loyal troops fight harder, closeness to Marygay helps you recover, and a clear conscience rallies sooner.' }));
  for (const i of order) { any = true; const c = CHAPTERS[i]; box.append(el('details', { open: i === cur || order.length === 1 }, el('summary', { text: `${i + 1}. ${c.title} · ${Math.floor(c.year)}` }), el('p', { class: 'note', text: c.blurb }), ...c.log.map(([, t, x, by]) => {
      const e = el('div', { class: 'entry' }, el('b', { text: t }), el('p', { text: x }));
      if (voice.audible) {
        const b = el('button', { class: 'listen', text: 'Listen', 'aria-label': `Listen: ${t}`, onclick: async () => {
          const was = b.classList.contains('on'); stopListening(); if (was) return;
          b.classList.add('on'); b.textContent = 'Stop';
          const pack = await voice.fetch(c.id); if (!b.classList.contains('on') || !$('dlg-journal').open) return;
          if (!voice.side.say(pack, by || 'N', x)) return stopListening();
          const watch = setInterval(() => { if (!b.classList.contains('on')) clearInterval(watch); else if (!voice.side.busy) { clearInterval(watch); stopListening(); } }, 200);
        } });
        e.firstChild.append(b);
      }
      return e;
    }))); }
  if (!any) box.append(el('p', { class: 'note', text: 'Nothing filed yet. Entries are added as you serve each chapter.' }));
}

function stopListening() { voice.side.stop(); for (const b of document.querySelectorAll('.listen.on')) { b.classList.remove('on'); b.textContent = 'Listen'; } }

// ------------------------------------------------------------------ loop
const idle = blankInput();
function readInput(h) {
  const st = dir.state;
  if (AUTO) {
    if (st === 'do') { if (!bot || bot.ob !== dir.sim.obj) { bot = new Bot(dir.sim, { cheat: true }); bot.ob = dir.sim.obj; } const i = bot.step(h); return i; }
    const i = Object.assign(idle, blankInput()); if (dir.mode) dir.mode.auto(i); return i;
  }
  const i = input.read(h);
  if (st === 'do') {
    i.yaw = view.cam.yaw; i.pitch = view.cam.pitch; i.aimO = view.aimO; i.aimD = view.aimD;
    if (!prefs.assist) i.assist = 0; else if (prefs.diff === 'story') i.assist *= 1.5;
    if (dir.sim.rules.swim) i.pitch = view.cam.pitch + 0.08;
  } else { i.aimO = i.aimD = null; if (st === 'task' && ui.tin?.mx) i.mx = ui.tin.mx; if (st === 'transit' && input.stick.id !== null) i.mx = 0; }
  return i;
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000); last = now; const dt = Math.min(raw, 0.1);
  input.gp = input.pad(dt); if (input.gp) padMenu();
  if (screen === 'title' || screen === 'select') { if (stage.mode) { pres.frame(dt); R.render(dt); } return; }
  if (screen === 'debrief') { endT += dt; const k = Math.min(1, endT / 1.2); setText($('dscore'), fmt(result.score * (1 - (1 - k) ** 3))); }
  if (!dir || screen === 'paused') return;
  link.update(dt);

  syncState();
  let sdt = dt;
  if (stopT > 0) { stopT -= dt; sdt = dt * 0.05; } else if (slowT > 0) { slowT -= dt; sdt = dt * T.slowMoScale; }

  if (screen === 'play') {
    const [lx, ly] = input.look();
    if (dir.state === 'do' && !AUTO) {
      view.look(lx, ly);
      const k = dir.sim.p.weapon.kind;
      if (touch() && prefs.assist && input.held.fire && k !== 'none' && k !== 'melee' && now - (input.lookAt || 0) > 250) view.track(dt, k === 'beam' ? T.laserRangeM : 60);
    }
    watchVoice(dt);
    if (owed) { owed.t += dt; if ((!ui.radioOn && !ui.radioQ.length) || owed.t > T.voiceOwedS) settle(); }
    else if (dir.state === 'talk' || dir.state === 'card') followVoice(dt);
    if (AUTO && !voiced && (dir.state === 'talk' || dir.state === 'card')) { autoT += dt; if (autoT > (QUICK ? 0.05 : 1.5)) { autoT = 0; choose(0); } }
    const h = 1 / T.stepHz; acc += sdt * (QUICK ? 4 : 1); let n = 0;
    const max = T.maxCatchUpSteps * (QUICK ? 6 : 1) * (raw > 0.1 && R.q.name === 'min' ? 3 : 1);
    if (R.q.name === 'min' && raw > 0.1) acc += Math.min(raw - 0.1, 0.3) * (QUICK ? 4 : 1);
    while (acc >= h && n++ < max) {
      acc -= h; const d = dir; d.step(h, readInput(h)); input.consume();
      if (d !== dir) break;
    }
    if (n >= max) acc = 0;
    if (!dir) return;
    syncState();
    if ((markT += dt) > T.autosaveS) { markT = 0; remember(); }
    if (AUTO && dir.sim && bot && dir.state === 'do') { view.cam.yaw = dampAngle(view.cam.yaw, bot.inp.yaw, 6, dt); view.cam.pitch += (clamp(bot.inp.pitch, -0.5, 0.5) - 0.08 - view.cam.pitch) * Math.min(1, dt * 4); }
    // touch: drift the camera behind a walking player
    if (touch() && dir.state === 'do' && input.lookId === null && dir.sim.p.speed > 2 && !dir.sim.p.aiming && input.stick.y < 0.3) view.cam.yaw = dampAngle(view.cam.yaw, dir.sim.p.yaw, 0.8, dt);
  }
  if (pendingDead !== null && (deadT -= dt) <= 0) {
    const why = pendingDead; pendingDead = null;
    const killed = dir.sim?.p.dead; $('deadtitle').textContent = killed ? 'Killed in action' : 'Objective failed';
    $('deadwhy').textContent = (killed ? `Cause: ${why}.` : `${why}.`) + (dir.tries >= 1 ? ' Resistance will be lighter on the next attempt.' : '');
    show($('deadskip'), dir.tries >= 1 || prefs.diff === 'story'); setScreen('dead'); if (!touch()) $('retry').focus({ preventScroll: true });
  }

  const st = dir.state, sim = dir.sim && view.sim === dir.sim ? dir.sim : null;
  if (st === 'load' || st === 'skip') return;
  const peers = sim ? here() : [];
  if (sim) { sim.peers.clear(); for (const p of peers) sim.peers.set(p.id, p); pres.drawPeers(sdt, peers); }
  sound.loop('beam', sim?.beam && st === 'do' ? 0.22 : 0);
  if (sim && st === 'do') {
    const p = sim.p;
    if (p.ground && p.speed > 1.5) { stepAcc += p.speed * sdt; if (stepAcc > (sim.suit ? 2.4 : 1.9)) { stepAcc = 0; sound.play(sim.suit ? 'servo' : Math.random() < 0.5 ? 'step0' : 'step1', 0.5, 0.9 + Math.random() * 0.2); } }
    if (sim.beam) link.emit(0, mapNo(), sim.beam.to);
    if (sim.obj && sim.obj.el > T.hintAfterS && !sim.obj.hinted && sim.obj.n === 0) { sim.obj.hinted = true; if (prefs.hints) ui.hint(sim.obj.hint || 'Follow the markers. You can skip an objective from the pause menu.', 6); }
  }
  if (st === 'ride' && dir.mode) sound.loop(dir.beat.course === 'sled' ? 'wind' : 'engine', 0.16, 0.7 + dir.mode.thr * 0.4);
  const veil = pres.tint || ''; if (!$('veil').classList.contains('hurt') || veil) { if ($('veil').className !== veil) { $('veil').className = veil; $('veil').style.opacity = veil ? 1 : 0; } }

  // the plot table hides the world; skip most of its frames
  if (st !== 'cmd' || (frame.n = (frame.n || 0) + 1) % 10 === 0) { pres.frame(sdt); R.render(sdt); }
  ui.tick(dt);
  if (st === 'do' && sim) { ui.ground(sim, K, touch()); ui.overlay(view, sim, peers); if (touch()) syncPads(); }
  else { if (ui.drawn !== false) { ui.overlay(view, null); } if (st === 'ride') ui.ride(dir.mode); else if (st === 'transit') ui.transit(dir.mode, dir.ch); else if (st === 'task') ui.drawTask(); else if (st === 'cmd') ui.drawCmd(dt); }
  ui.drawn = st === 'do';
  if (link.live) { setBar($('forcebar'), link.meter); if ((frame.m = (frame.m || 0) + 1) % 30 === 0) netLabel(); }
  adapt(raw);
}
function syncState() {
  if (!dir || dir.state === state) return;
  state = dir.state; document.body.dataset.state = state; $('hud').dataset.beat = dir.bi; delete $('hud').dataset.hp; syncInput(); if (state === 'do' || state === 'ride') clocks();
}
function adapt(raw) {
  if (prefs.quality !== 'auto' || params.has('q') || R.q.name === 'min') return;
  const r = gov.sample(raw);
  if (r === 'resize') { R.dyn = gov.dyn; R.resize(); }
  else if (r === 'down') { const i = G.ORDER.indexOf(R.q.name); if (i > 1) { R.dyn = 1; setTier(G.ORDER[i - 1]); } }
}
function setTier(q) { R.setTier(q); view.fx.k = R.q.fx; $('scene').dataset.quality = q; document.body.classList.toggle('lowfx', !R.post); }

function padMenu() {
  const E = input.padEdge;
  const dlg = document.querySelector('dialog[open]');
  if (dlg) { if (E('dodge')) dlg.close(); return; }
  if (screen === 'play') {
    if (E('start')) return openPause();
    if (dir?.state === 'card' && E('jump')) choose();
    else if (dir?.state === 'talk') { if (dir.line?.opts) navPad('#choices button', E); else if (E('jump')) choose(); }
    else if (dir?.state === 'task' && ['seq', 'code', 'pick'].includes(dir.mode.kind)) navPad('#tbody button', E);
  } else if (screen === 'paused' && E('start')) resume();
  else navPad('.screen:not([hidden]) button', E);
}
function navPad(sel, E) {
  const bs = [...document.querySelectorAll(sel)].filter(b => !b.disabled && b.offsetParent); if (!bs.length) return;
  let i = bs.indexOf(document.activeElement);
  if (E('down') || E('up')) { i = (i + (E('down') ? 1 : -1) + bs.length) % bs.length; bs[i].focus(); }
  if (E('jump')) bs[Math.max(0, i)].click();
}

// ------------------------------------------------------------------ settings
function applyPrefs() {
  view?.setOptions({ shake: prefs.shake, flash: prefs.flash, motion: prefs.motion });
  Object.assign(input, { sens: prefs.sens, invert: prefs.invert, binds: prefs.keys, tapToggle: prefs.tapUse });
  ui.subs = prefs.subs; document.documentElement.style.setProperty('--s', prefs.hud);
  sound.setMuted(prefs.muted); sound.setVolume('music', prefs.music); sound.setVolume('sfx', prefs.sfx); sound.setVolume('voice', prefs.voice);
  $('online').checked = prefs.online;
}
const wantQ = () => { const q = params.get('q'); return LEVELS.includes(q) && q !== 'auto' ? q : TRAILER ? 'high' : prefs.quality === 'auto' ? autoTier : prefs.quality; };
function buildOptions() {
  const box = $('opts'); box.replaceChildren();
  const head = t => box.append(el('h3', { text: t }));
  const row = (label, c) => { c.setAttribute('aria-label', label); box.append(el('label', { class: 'opt' }, el('span', { text: label }), c)); };
  const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); };
  const slider = (k, l, lo = 0, hi = 1) => row(l, el('input', { type: 'range', id: 'o-' + k, min: lo, max: hi, step: 0.05, value: prefs[k], oninput: e => set(k, +e.target.value) }));
  const check = (k, l) => row(l, el('input', { type: 'checkbox', id: 'o-' + k, checked: prefs[k], onchange: e => set(k, e.target.checked) }));
  const select = (k, l, opts, after) => { const s = el('select', { id: 'o-' + k, onchange: e => { set(k, e.target.value); after?.(); } }); for (const [v, t] of opts) s.add(new Option(t, v)); s.value = prefs[k]; row(l, s); };
  const names = { min: 'Minimal', low: 'Low · phones', medium: 'Medium', high: 'High', ultra: 'Ultra' };
  head('Game');
  select('diff', 'Difficulty', Object.entries(DIFFICULTY).map(([k, v]) => [k, v.label + (k === 'story' ? ' (unranked)' : '')]));
  check('assist', 'Aim assist'); check('hints', 'Hints'); check('online', 'Live Strike Force');
  head('Display');
  select('quality', 'Graphics quality', LEVELS.map(l => [l, l === 'auto' ? `Auto · ${names[autoTier]}` : names[l]]), () => { R.dyn = 1; setTier(wantQ()); if (screen === 'paused') { pres.frame(0); R.render(0); } });
  slider('shake', 'Screen shake'); slider('flash', 'Flashes'); slider('motion', 'Camera motion and slow motion'); slider('hud', 'Text size', 0.85, 1.4);
  head('Sound'); check('muted', 'Mute'); slider('voice', 'Voices'); slider('music', 'Music'); slider('sfx', 'Effects'); check('autoTalk', 'Voiced dialogue continues by itself'); check('subs', 'Radio subtitles');
  head('Controls'); slider('sens', 'Look sensitivity', 0.3, 2.5); check('invert', 'Invert look'); check('tapUse', 'Tap instead of hold to interact'); check('rumble', 'Vibration');
  if (!coarse) {
    head('Key bindings');
    for (const a in BINDS) { const b = el('button', { id: 'k-' + a, text: K(a), onclick: e => { e.preventDefault(); b.textContent = 'Press a key'; input.capture = code => { if (code !== 'Escape') { for (const o in prefs.keys) if (prefs.keys[o] === code) prefs.keys[o] = prefs.keys[a]; prefs.keys[a] = code; savePrefs(); applyPrefs(); } const y = box.scrollTop; buildOptions(); box.scrollTop = y; }; } }); row(LABELS[a], b); }
    row('', el('button', { text: 'Reset keys', onclick: () => { prefs.keys = { ...BINDS }; savePrefs(); applyPrefs(); buildOptions(); } }));
  }
}
function buildHelp() {
  const rows = [['Move', ['fwd', 'left', 'back', 'right'].map(kbd).join('')], ['Look', `Mouse · ${kbd('turnL')}${kbd('turnR')}`], ['Fire / strike', `Left click · ${kbd('fire')}`], ['Grenade, rocket, block', `Right click · ${kbd('alt')}`],
    ...['use', 'sprint', 'jump', 'dodge', 'crouch', 'reload', 'rally'].map(a => [LABELS[a], kbd(a)]), ['Continue dialogue', '<kbd>Space</kbd> <kbd>Enter</kbd> · <kbd>1</kbd>–<kbd>3</kbd> choose'], ['Replay line · Auto dialogue', '<kbd>R</kbd> · <kbd>T</kbd>'], ['Journal · Pause', '<kbd>J</kbd> · <kbd>Esc</kbd>']];
  const fingers = [['Move', 'Drag on the left'], ['Sprint', 'Push the stick far forward'], ['Look', 'Drag on the right'], ['Fire / strike', 'Hold Fire, drag to aim'], ['Grenade, rocket, block', 'The button beside Fire'],
    ['Interact', 'Tap the amber button'], ['Continue dialogue', 'Tap the line'], ['Steer a craft', 'Drag anywhere'], ['Hold a course', 'Drag up or down'], ['Journal · Pause', '☰ · II']];
  $('helptable').innerHTML = (touch() ? fingers : rows).map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
}
function openDlg(id) { ({ 'dlg-settings': buildOptions, 'dlg-help': buildHelp, 'dlg-journal': buildJournal })[id](); $(id).showModal(); }

function onKey(e) {
  if (document.querySelector('dialog[open]')) { if (e.code === 'KeyJ' && $('dlg-journal').open) { $('dlg-journal').close(); return true; } return false; }
  if (e.repeat && e.code !== 'Space') return false;
  if (screen === 'paused') { if (e.code === 'Escape' || e.code === 'KeyP') { resume(); return true; } return false; }
  if (screen === 'select' && e.code === 'Escape') { setScreen('title'); return true; }
  if (screen !== 'play' || !dir) return false;
  if (e.code === 'Escape' || e.code === 'KeyP') { openPause(); return true; }
  if (e.code === 'KeyJ' && !Object.values(prefs.keys).includes('KeyJ')) { journal(); return true; }
  const st = dir.state, onBtn = e.target?.closest?.('button');
  if (st === 'talk' || st === 'card') {
    const n = /^Digit([1-9])$/.exec(e.code);
    if (st === 'talk' && e.code === 'KeyR' && !$('replay').hidden) { replay(); return true; }
    if (st === 'talk' && e.code === 'KeyT' && !$('autotalk').hidden) { toggleAuto(); return true; }
    if (st === 'talk' && dir.line?.opts) { if (n && +n[1] <= dir.line.opts.length) { choose(+n[1] - 1); return true; } return false; }
    if ((e.code === 'Space' || e.code === 'Enter' || e.code === prefs.keys.use) && !(onBtn && e.code !== prefs.keys.use)) { if (!e.repeat) choose(); return true; }
  }
  if (st === 'task') return ui.taskKey(e);
  return false;
}
function replay() { const l = dir?.line; if (screen !== 'play' || !l?.t) return; speak(l.w, l.t, T.voiceLeadS); const e = dir.sim?.npc(l.w); if (voiced && e && pres.other === e) e.talking = true; }
function toggleAuto() { prefs.autoTalk = !prefs.autoTalk; savePrefs(); gapT = 0.001; syncTalk(); }
let fromJournal = false;
function journal() { if (screen === 'play') { openPause(); fromJournal = screen === 'paused'; } openDlg('dlg-journal'); }

function bind() {
  const on = (id, f, s = 'ui') => $(id).addEventListener('click', e => { sound.play(s); f(e); });
  on('play', () => { const d = progress.data; play(Math.min(d.ch, CHAPTERS.length - 1), d.beat); });
  on('chapters', () => { buildSelect(); setScreen('select'); $('chlist').querySelector('.cur')?.scrollIntoView({ block: 'center' }); });
  on('selback', () => setScreen('title'), 'back');
  $('online').onchange = e => { prefs.online = e.target.checked; savePrefs(); };
  on('pause', openPause); on('resume', resume); on('restart', () => { if (!musterFrom && !AUTO) marks.clear(); play(dir.ci, 0); });
  on('skipobj', () => { resume(); act(() => dir.skip()); });
  for (const id of ['quit', 'dquit', 'deadquit']) on(id, toTitle, 'back');
  on('retry', () => { setScreen('play'); last = performance.now(); act(() => dir.retry()); });
  on('deadskip', () => { setScreen('play'); act(() => dir.skip()); });
  on('dgo', () => { if (dir.ci + 1 < CHAPTERS.length) play(dir.ci + 1, 0); else toTitle(); });
  for (const id of ['settings', 'settings2']) on(id, () => openDlg('dlg-settings'));
  for (const id of ['help', 'help2']) on(id, () => openDlg('dlg-help'));
  for (const id of ['journal', 'journal2', 'djournal']) on(id, () => openDlg('dlg-journal'));
  on('journalbtn', journal);
  $('next').onclick = e => { e.stopPropagation(); choose(); };
  on('replay', e => { e.stopPropagation(); replay(); e.currentTarget.blur(); });
  on('autotalk', e => { e.stopPropagation(); toggleAuto(); e.currentTarget.blur(); });
  $('talk').onclick = e => { if (!dir?.line?.opts && !e.target.closest('button')) choose(); };
  $('card').onclick = () => choose();
  on('skiptalk', e => { e.stopPropagation(); const b = dir.beat; let n = 0; while (dir.state === 'talk' && dir.beat === b && dir.line && !dir.line.opts && n++ < 50) act(() => dir.advance(0)); });
  for (const d of document.querySelectorAll('dialog')) {
    d.querySelector('[data-close]').onclick = () => { sound.play('back'); d.close(); };
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
    d.addEventListener('cancel', e => { if (input.capture) e.preventDefault(); });
    d.addEventListener('close', () => { input.capture = null; stopListening(); if (fromJournal && d.id === 'dlg-journal') { fromJournal = false; resume(); } });
  }
  input.onKey = onKey; input.onDevice = syncInput;
  input.onUnlock = () => { if (input.quiet) { input.quiet = false; return; } if (screen === 'play' && dir?.state === 'do') openPause(); };
  ui.voiceLen = src => (src ? voice.length(src.w, src.t) : 0);
  ui.radioBusy = () => voice.main.busy;
  ui.onRadio = (who, src) => { if (who) sound.play('radio', 0.5); return src ? voice.say(src.w, src.t, who ? T.voiceLeadS : 0) : 0; };
  const hide = () => { remember(); if (screen === 'play' && !QUICK) openPause(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
  const refit = () => { R.resize(); ui.layout(); if (screen === 'paused') R.render(0); };
  addEventListener('resize', refit); addEventListener('orientationchange', () => setTimeout(refit, 300)); window.visualViewport?.addEventListener('resize', refit);
}

async function boot() {
  try {
    const [r, v, s, p, a, q] = await Promise.all([import('./gfx/renderer.js'), import('./view.js'), import('./stage.js'), import('./present.js'), import('./gfx/assets.js'), import('./gfx/quality.js')]);
    G = { ...r, ...v, ...s, ...p, progress: a.progress, ORDER: q.ORDER, Governor: q.Governor };
  } catch (e) { console.error(e); return fail('The game failed to load. Check your connection and try again.'); }
  autoTier = G.detectTier();
  if (!autoTier) return fail('The Forever War needs WebGL 2. Try a current browser with hardware acceleration enabled.');
  try { R = new G.Renderer($('scene'), wantQ(), TRAILER); } catch (e) { console.error(e); return fail('WebGL 2 could not start on this device.'); }
  $('scene').dataset.quality = R.q.name; document.body.classList.toggle('lowfx', !R.post);
  $('scene').addEventListener('webglcontextlost', e => { e.preventDefault(); fail('The graphics context was lost. Your progress is saved; reload to continue.'); });
  gov = new G.Governor();
  view = new G.View(R); stage = new G.Stage(view); sound = new Sound(prefs); voice = new Voice(sound); voice.enabled = !QUICK; pres = new G.Presenter(view, stage, sound); ui = new UI(); input = new Input($('scene'), $('touch'));
  applyPrefs();
  if (TRAILER) { const { install } = await import('./trailer.js'); show($('loading'), false); document.body.dataset.screen = 'trailer'; return install({ R, view, stage, pres, ui, sound }); }
  sound.open();
  link = new Link({
    status: netLabel,
    joined: p => { ui.feed(`${p.name} joined the Strike Force`, 'net'); netLabel(); },
    gone: () => setTimeout(netLabel, 0),
    dispatch: m => { if (m.mine && m.kind !== 7) return; const ch = CHAPTERS[m.ch]; if (ch) ui.feed(`${m.name} ${DISPATCH[m.kind]} ${ch.title} (${Math.floor(ch.year)})`, 'net'); },
    supply: () => { const s = dir?.sim; if (s && !s.p.dead) { s.applyRally(true); s.p.nades = T.grenadeMax; view.fx.shock(s.p.x, s.p.y, s.p.z, 16, 0x7fb6d9, 1); } if (dir?.mode?.hp !== undefined) dir.mode.hp = 100; if (dir?.mode?.icept !== undefined) { dir.mode.icept += 3; dir.mode.heat = Math.max(0, dir.mode.heat - 30); } ui.feed('Strike Force resupply: healed and rallied', 'net'); sound.play('rally'); },
    event: (p, kind, at) => {
      const s = dir?.sim; if (!s || at.map !== mapNo() || view.sim !== s) return;
      if (kind === 0) { const from = { x: p.x, y: p.y + 1.4, z: p.z }, to = (dir.state === 'do' && s.peerFire(from, at)) || at; view.fx.tracer(from, to, 0x7fc8ff, 0.15, 0.05); view.fx.muzzle(from, 0x7fc8ff); }
      if (kind === 1) { s.applyRally(false); view.fx.shock(at.x, at.y, at.z, 14, 0x60c0ff, 0.8); ui.feed(`${p.name} rallied you`, 'net'); sound.play('rally', 0.6); }
    },
  });
  bind();
  try { const mod = await import('../../progress.js'); progress = mod.createProgress('forever-war', { initial: C.fresh(), valid: C.validSave, legacy: () => null, describe }); } catch { /* memory only */ }
  last = performance.now(); requestAnimationFrame(frame);
  const jumpTo = CHAPTERS.findIndex(c => c.id === params.get('ch'));
  if (jumpTo >= 0) { save = { ...progress.data }; play(jumpTo, +params.get('beat') || 0); } else await toTitle();
  progress.mount?.({ hosts: [$('host')], boards: { [BOARD]: 'Best chapter score' }, describe, apply: (_, gone) => { if (gone) marks.clear(); if (!dir) { save = { ...progress.data }; refreshTitle(); } }, formatScore: fmt, ready: c => link.setClient(c) });
  const offline = () => { if (!link.client) { link.unavailable = true; if (link.status === 'connecting') link.set('off'); } };
  setTimeout(offline, 8000);
  if (params.has('debug') || AUTO) window.FW = { get dir() { return dir; }, get screen() { return screen; }, get save() { return save; }, view, stage, pres, R, ui, input, link, prefs, sound, voice, play, T, CHAPTERS, choose, progress };
}
boot();
