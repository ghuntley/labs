// Boot, screens and the frame loop.
import { T, F, ROLES, CONTRACTS, TOTEMS, LEVELS } from './tuning.js';
import { Game, PH } from './game.js';
import { rankOf } from './sim.js';
import { View } from './view.js';
import { TIERS, TIER_NAMES, autoQuality, lowerTier, Governor } from './gfx/quality.js';
import { progress as fetched } from './gfx/assets.js';
import { Input, keyName, PAD_NAMES } from './input.js';
import { Hud, ICON, $, fmt, clock } from './hud.js';
import { Sound } from './audio.js';
import { Cues } from './cues.js';
import { Link } from './net.js';
import { Pilot } from './pilot.js';
import { loadPrefs, buildSettings, buildHelp } from './ui.js';
import { blankSave, validSave, record, describe, unlocked, hasTotem, cleared, RANKS } from './save.js';

const params = new URLSearchParams(location.search);
const TRAILER = params.has('trailer'), QUICK = params.has('quick'), DEBUG = params.has('debug') || QUICK;
const PREFS = 'inception.prefs-v1', QCAP = 'inception.qcap-v1';
const store = { get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } } };
const prefs = loadPrefs(TRAILER || QUICK ? null : store.get(PREFS));
const savePrefs = () => { if (!QUICK && !TRAILER) store.set(PREFS, prefs); };

let view, input, hud, sound, link, game = null, pilot = null, cues = new Cues();
let screen = 'loading', live = false, runs = 0, last = 0, acc = 0, endT = 0, assisted = false, finished = false, runContract = 0, idleT = 0;
let progress = { data: blankSave(), start() {}, finish(s, d) { if (d) this.data = d; }, hold() {}, menu() {} };
const perf = { n: 0, gov: new Governor(), forced: TIERS.includes(params.get('q')) ? params.get('q') : null, ahead: '' };

// ------------------------------------------------------------------ flow
const SCREENS = { title: ['title'], play: ['hud'], paused: ['hud', 'pausemenu'], results: ['results'] };
function show(s) {
  screen = s; document.body.dataset.screen = s;
  for (const id of ['title', 'hud', 'pausemenu', 'results']) $(id).hidden = !SCREENS[s]?.includes(id);
  input.enabled = s === 'play'; input.clear(); game?.hero.clearInput();
  syncTouch();
  sound?.muffle(s === 'paused');
  if (s !== 'play') document.body.classList.remove('kicking');
  else if (hud) hud.cache.kick = undefined;
}
function syncTouch() { const t = input.device === 'touch'; document.body.classList.toggle('touch', t); $('touch').hidden = !(t && screen === 'play'); }
const TOUCH = { move: 'Left thumb', jump: 'Jump', strike: 'Strike', dash: 'Dodge', skill: 'Skill', use: 'Use', totem: 'Totem', call: 'Call', ping: '—' };
function label(a) {
  if (input.device === 'touch') return a === 'call' && game?.callInfo ? $('t-call').lastChild.textContent : TOUCH[a] || a;
  if (input.device === 'pad') return PAD_NAMES[a] || a;
  if (a === 'move') return keyName(prefs.keys.left[0]) + ' ' + keyName(prefs.keys.right[0]);
  return keyName(prefs.keys[a]?.[0]);
}
const focus = id => { if (input.device !== 'touch') $(id)?.focus({ preventScroll: true }); };

function netLabel() {
  if (!live) return 'SOLO';
  const n = game?.shared ? game.W.crew.filter(c => c.owner).length : 1;
  switch (link.status) {
    case 'live': return n > 1 ? `LIVE · ${n} DREAMERS` : 'LIVE · OPEN CREW';
    case 'connecting': return 'CONNECTING';
    case 'retrying': return 'RECONNECTING';
    case 'offline': return 'OFFLINE';
    default: return game && game.W.phase !== PH.HEIST ? 'SOLO' : 'OFFLINE';
  }
}

// ------------------------------------------------------------------ title
function paintTitle() {
  const d = progress.data;
  if (!unlocked(d, prefs.contract) || !CONTRACTS[prefs.contract]) prefs.contract = 0;
  if (!ROLES[prefs.role]) prefs.role = 0;
  if (!hasTotem(d, prefs.totem)) prefs.totem = 0;
  const pick = (host, items, cur, on) => {
    const box = $(host); const had = box.contains(document.activeElement) ? [...box.children].indexOf(document.activeElement) : -1;
    box.replaceChildren(...items.map((it, i) => {
      const b = document.createElement('button'); b.className = 'pick'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', i === cur); b.dataset.i = i;
      if (it.locked) b.setAttribute('aria-disabled', 'true');
      if (it.c) b.style.setProperty('--c', it.c);
      b.innerHTML = it.html; b.onclick = () => { if (it.locked) { sound.play('deny'); $('brief').textContent = `Finish the ${CONTRACTS[i - 1].mark} job to unlock this contract.`; return; } sound.play('ui'); on(i); savePrefs(); paintTitle(); };
      return b;
    }));
    if (had >= 0) box.children[had]?.focus({ preventScroll: true });
  };
  pick('contracts', CONTRACTS.map((c, i) => ({ locked: !unlocked(d, i), html: `<span>${c.mark}</span><small>${unlocked(d, i) ? (d['b' + i] ? fmt(d['b' + i]) : c.trade) : 'Locked'}</small>${d['r' + i] ? `<b class="rk">${RANKS[d['r' + i]]}</b>` : ''}` })), prefs.contract, i => { prefs.contract = i; });
  const C = CONTRACTS[prefs.contract];
  $('brief').innerHTML = `<em>“${C.idea}”</em><br>${C.brief}${C.twist ? ` <b>${C.twist}</b>` : ''}`;
  pick('roles', ROLES.map(r => ({ c: r.color, html: `${ICON[r.id]}<span>${r.name}</span>` })), prefs.role, i => { prefs.role = i; });
  const R = ROLES[prefs.role];
  $('roleinfo').innerHTML = `<b style="color:${R.color}">${R.who} · ${R.skill}.</b> ${R.blurb} ${R.passive}`;
  const tt = TOTEMS[prefs.totem], more = TOTEMS.filter((_, i) => hasTotem(d, i)).length;
  $('totempick').innerHTML = `${tt.name}<small>${tt.perk}${more < TOTEMS.length && more === 1 ? ' Finish contracts to earn more.' : ''}</small>`;
}

function attract() {
  game = new Game({ contract: 0, role: prefs.role, seed: 5, opts: { god: true } });
  view.reset(); view.hidePlayer = view.hideProps = true; idleT = 0;
  view.override = attractCam;
}
// a slow drift along the embankment while the far city folds over
function attractCam(g, v) {
  const t = idleT, x = 4 + Math.sin(t * 0.04) * 3, portrait = v.cw < v.ch;
  if (portrait) return { eye: [x + 2, 3, 12], at: [x + 22, 1, -30], fov: 0.9, shift: -0.55, shadowR: 40, far: 3000, focus: [x + 14, 2, -2], dof: [20, 80, 2, 0] };
  return { eye: [x, 2.2 + Math.sin(t * 0.1) * 0.15, 7], at: [x + 40, 12, -26], fov: 0.8, shadowR: 40, far: 3000, focus: [x + 14, 2, -2], dof: [20, 80, 2, 0] };
}
function toTitle() {
  link.leave(); live = false; pilot = null;
  progress.menu();
  paintTitle(); attract(); show('title');
  sound.music('title'); sound.ambience('rain', 0.12); sound.intensity(0);
  focus('play');
}

// ------------------------------------------------------------------ run
function start(online, contract = prefs.contract) {
  live = online; runs++; document.body.dataset.runs = runs;
  runContract = contract; finished = false; endT = 0;
  const A = { none: {}, sturdy: { dmgMul: 0.5 }, lucid: { god: true } }[prefs.assist] || {};
  assisted = prefs.assist !== 'none' || prefs.speed < 1;
  game = new Game({ contract, role: prefs.role, totem: prefs.totem, seed: QUICK ? 7 : (Date.now() % 100000) + 1, quick: QUICK, autoRepeat: prefs.repeat, opts: QUICK ? { god: true } : A });
  pilot = QUICK ? new Pilot() : null;
  cues = new Cues();
  view.override = null; view.hidePlayer = view.hideProps = false; view.foldOverride = view.stormOverride = undefined; view.reset();
  hud.reset(game);
  progress.start(CONTRACTS[contract].id + '-v1');
  show('play'); document.activeElement?.blur?.();
  acc = 0;
  if (live) link.attach(game); else link.leave();
  frameEvents(0);
  hud.levelBanner(game);
  hud.update(game, view, 0, netLabel());
  view.draw(game, 0, 0); syncLoading();
  sound.request('hotel'); sound.request('cue');
}
function pause() {
  if (screen !== 'play' || finished) return;
  const others = game.shared && game.W.crew.some(c => c.owner && c !== game.me);
  $('pausenote').textContent = others ? 'Your crew carries on without you. Resume to drop back in beside them.' : `${game.W.C.mark}: ${hud.obj.text || 'the job is under way'}.`.replace('..', '.');
  if (live) link.leave();
  show('paused'); focus('resume');
}
function resume() {
  if (screen !== 'paused') return;
  show('play'); document.activeElement?.blur?.(); last = performance.now(); acc = 0;
  if (live && game.W.phase === PH.HEIST) link.attach(game);
}

function finish() {
  const W = game.W, won = W.phase === PH.WON, score = game.score, c = game.contract, C = CONTRACTS[c];
  const rank = rankOf(score, c, won), before = progress.data, prevBest = before['b' + c];
  const kick = game.me.kick;
  const next = record(before, { contract: c, won, score, rank, falls: game.stats.falls, perfect: kick === 3 });
  // a guest pulled into another crew's contract is not ranked on the board chosen at the start
  const ranked = won && !assisted && c === runContract;
  progress.finish(ranked ? score : null, next);
  if (QUICK) progress.data = next;
  link.leave();
  const R = $('results'); R.dataset.won = won ? 1 : 0; R.dataset.score = score;
  $('reyebrow').textContent = `${C.mark} · ${won ? (W.result?.sync ? 'Synchronised kick' : 'Awake') : 'The sedative ran out'}`;
  $('rtitle').textContent = won ? 'You’re awake' : 'The mark woke first';
  $('ridea').textContent = won ? `“${C.idea}”` : `The crew got as far as ${LEVELS[W.front].name}. ${W.front === 0 ? 'Spend less time on the surface: every second there is a full second of sedative.' : 'Each fall into Limbo burns sedative. Dodge through the red wind-ups.'}`;
  $('rrank').innerHTML = `<span>${rank}</span>`;
  $('rbest').textContent = won && score > prevBest ? (prevBest ? 'New best' : 'First clear') : assisted ? 'Assisted run' : prevBest ? `Best ${fmt(prevBest)}` : '';
  const st = W.stats || {};
  const rows = [['Kick', won ? ['—', 'Late', 'Clean', 'Perfect'][kick] || '—' : '—'], ['Sedative left', clock(W.result?.left ?? 0)], ['Time under', clock(game.time)], ['Whispers', `${st.whispers ?? 0} / 6`],
    ['Projections felled', game.stats.kills], ['Perfect dodges', game.stats.perfects], ['Keepsakes', st.caches ?? 0], ['Falls into Limbo', game.stats.falls]];
  $('rstats').replaceChildren(...rows.map(([k, v]) => { const d = document.createElement('div'), a = document.createElement('dt'), b = document.createElement('dd'); a.textContent = k; b.textContent = v; d.append(a, b); return d; }));
  const gains = [];
  if (won && !before['r' + c]) { if (CONTRACTS[c + 1] && !unlocked(before, c + 1)) gains.push(`New contract: ${CONTRACTS[c + 1].mark}`); TOTEMS.forEach((t, i) => { if (hasTotem(next, i) && !hasTotem(before, i)) gains.push(`New totem: ${t.name}`); }); }
  if (won && cleared(next) === 3 && cleared(before) < 3) gains.push('Every job done. The top is still spinning.');
  $('runlock').hidden = !gains.length; $('runlock').textContent = gains.join(' · ');
  const hasNext = won && !!CONTRACTS[c + 1];
  $('next').hidden = !hasNext; $('again').className = hasNext ? '' : 'primary';
  show('results'); focus(hasNext ? 'next' : 'again');
  sound.music(won ? 'won' : 'limbo'); sound.intensity(0); sound.ambience(null, 0);
  // count it up
  const t0 = performance.now(), el = $('rscore'); let lastTick = 0;
  const roll = now => { if (screen !== 'results') return; const u = Math.min(1, (now - t0) / 1200); el.textContent = fmt(score * (1 - (1 - u) ** 3)); if (now - lastTick > 70 && u < 1) { lastTick = now; sound.play('tick', 0.4, { rate: 0.8 + u * 0.6 }); } if (u < 1) requestAnimationFrame(roll); };
  el.textContent = '0'; requestAnimationFrame(roll);
}

// ------------------------------------------------------------------ frame
function buzz(ms) { if (prefs.vibrate && input.device === 'touch') try { navigator.vibrate?.(ms); } catch { /* unsupported */ } }
function frameEvents(dt) {
  const ev = game.events.splice(0);
  view.handle(game, ev); hud.handle(game, ev);
  for (const c of cues.frame(game, ev, dt)) sound.play(c.name, c.vol, c);
  for (const e of ev) { if (e.type === 'hurt') buzz(60); else if (e.type === 'kill' && e.mine) buzz(25); else if ((e.type === 'shift' && e.here) || e.type === 'impact') buzz(120); }
}
function score() {
  const W = game.W, l = game.lvl;
  if (W.phase >= PH.WON) return;
  let song = ['city', 'hotel', 'citadel', 'limbo'][l], rate = 1;
  const boss = W.foes.some(f => f.k === 'shade' && !f.ambush && f.lvl === l && f.st !== 'dead');
  if (boss) song = 'boss';
  if (W.phase === PH.ESCAPE) song = 'escape';
  // the cue reaches each level slowed by its depth
  if (W.phase === PH.KICK) { song = 'cue'; rate = [1, 0.6, 0.4][game.me.lvl]; }
  if (sound.want !== song) sound.music(song, rate);
  if (l === 1) sound.request('citadel'); if (l === 2) { sound.request('boss'); sound.request('escape'); }
  let n = 0; for (const f of W.foes) if (f.lvl === l && f.aggro && f.st !== 'dead' && Math.abs(f.x - game.hero.x) < 18) n++;
  sound.intensity(boss ? 1 : n ? Math.min(1, 0.45 + n * 0.2) : 0);
  sound.muffle(false, game.slow > 0);
  const E = view.E;
  if (l === 0) sound.ambience('rain', 0.08 + (E?.rain || 0) * 0.4); else if (l === 1) sound.ambience('room', 0.25); else if (l === 2) sound.ambience('wind', 0.5 - (view.indoor || 0) * 0.38); else sound.ambience('surf', 0.5);
}

function step(dt) {
  const I = pilot ? pilot.input(game, dt) : input.read();
  input.upJumps = game.W.phase !== PH.KICK;
  game.update(dt, I);
}

function frame(now) {
  requestAnimationFrame(frame);
  const raw = Math.max(0, (now - last) / 1000), rdt = Math.min(0.1, raw); last = now; perf.raw = Math.min(0.5, raw);
  input.poll();
  if (!game) return;
  if (screen === 'play') {
    const speed = QUICK && !game.shared ? 10 : game.shared ? 1 : prefs.speed, dt = 1 / T.stepHz;
    if (!game.shared && prefs.speed < 1) assisted = true;
    // alone, the clock waits while a level is still arriving
    const hold = !game.shared && !QUICK && !view.isReady(game.contract, game.lvl);
    acc += hold ? 0 : rdt * speed;
    let n = 0; const cap = QUICK ? 60 : T.maxCatchUpSteps;
    while (acc >= dt && n < cap) { step(dt); acc -= dt; n++; if (QUICK && n % 6 === 0) frameEvents(dt * 6); }
    if (n >= cap) acc = 0;
    link.update(rdt);
    frameEvents(rdt * speed);
    const sdt = game.stop > 0 && !game.shared ? rdt * 0.1 : game.slow > 0 && !game.shared ? rdt * T.perfectSlowScale : rdt;
    view.draw(game, sdt * (QUICK ? 2 : speed), rdt);
    hud.data('online', live && link.status === 'live' ? 1 : 0);
    syncLoading();
    hud.update(game, view, rdt, netLabel());
    score();
    govern(rdt);
    if (game.ended) { finished = true; endT += rdt; if (game.W.phase === PH.WON && prefs.flash > 0) { view.flashC = [1, 0.97, 0.92]; view.flashA = Math.min(1, endT / 1.2) * prefs.flash; } else view.fade = Math.min(1, endT / 1.2); if (endT > (QUICK ? 0.3 : 1.8)) finish(); }
  } else if (screen === 'title') {
    idleT += rdt;
    view.foldOverride = 0.7 + 0.3 * Math.sin(idleT * 0.12 - 1.2); view.stormOverride = 0.25 + 0.2 * Math.sin(idleT * 0.05);
    for (const m of game.W.crew) m.x = -50;
    game.W.foes.length = 0; for (const lv of game.W.levels) lv.pending.length = 0;
    view.draw(game, rdt, rdt); syncLoading(); govern(rdt);
  } else if (screen === 'results') { view.flashA = 0; view.fade = 0; if ((perf.n++ & 1) === 0) view.draw(game, rdt, rdt); }
}
function syncLoading() {
  const w = !!view.waiting;
  if (w !== perf.waiting) { perf.waiting = w; $('loading').hidden = !w; }
  if (w) { const t = view.failed ? 'Connection lost. Trying again' : 'Sinking deeper'; if ($('loadmsg').textContent !== t) $('loadmsg').textContent = t; }
  hud.data('scene', w ? -1 : game.lvl);
  const ahead = game.contract + ':' + game.me.lvl;
  if (!w && screen === 'play' && perf.ahead !== ahead) { perf.ahead = ahead; view.prefetch(game.contract, game.me.lvl); }
}
// trade resolution for frame rate, then step down a tier
function govern(dt) {
  if (prefs.quality !== 'auto' || perf.forced || view.waiting) return;
  const act = perf.gov.sample(Math.max(dt, perf.raw || 0)), R = view.R;
  if (act === 'resize') { R.dyn = perf.gov.dyn; resize(); }
  else if (act === 'lower') {
    const q = lowerTier(R.qname, perf.gov.avg > 1 / 16);
    if (q === R.qname) return;
    if (q !== 'min') store.set(QCAP, q); // the bare tier is never remembered
    setQuality(q);
    if (screen === 'play') hud.toast(`Graphics lowered to ${TIER_NAMES[q]}`, '', 'Change this in Settings');
  }
}
function resize() { view.resize(innerWidth, innerHeight, devicePixelRatio || 1); if (game && screen === 'paused') view.draw(game, 0, 0); }

function applyPrefs(k) {
  Object.assign(view.opts, { shake: prefs.shake, flash: prefs.flash, roll: prefs.roll, motion: prefs.motion ? 1 : 0 });
  sound.setVol('music', prefs.music); sound.setVol('sfx', prefs.sfx); sound.setMuted(prefs.muted || TRAILER);
  hud.opts.hints = prefs.hints && !QUICK; hud.opts.captions = prefs.captions;
  document.documentElement.style.setProperty('--u', prefs.text);
  document.body.classList.toggle('calm', !prefs.motion);
  if (k === 'keys') { input.rebind(); hud.relabel(); }
  if (k === 'seen') hud.seenHints.clear();
  if (k === 'repeat' && game) game.o.autoRepeat = prefs.repeat;
  if (k === 'quality') { perf.forced = null; if (prefs.quality === 'auto') store.set(QCAP, null); setQuality(pickQuality()); }
  if (k) savePrefs();
}

function openDlg(id) {
  if (id === 'dlg-settings') buildSettings($('setbody'), prefs, input, applyPrefs, view.R.qname); else buildHelp($('helpbody'), label);
  $(id).showModal(); $(id).querySelector('.scroll').scrollTop = 0;
}
function bind() {
  const on = (id, fn, snd = 'ui') => $(id).addEventListener('click', () => { sound.play(snd, 0.8, { vary: 0 }); fn(); });
  on('play', () => start(true), 'confirm'); on('solo', () => start(false), 'confirm');
  on('help', () => openDlg('dlg-help')); on('help2', () => openDlg('dlg-help'));
  on('settings', () => openDlg('dlg-settings')); on('settings2', () => openDlg('dlg-settings'));
  on('totempick', () => { let i = prefs.totem; do i = (i + 1) % TOTEMS.length; while (!hasTotem(progress.data, i)); prefs.totem = i; savePrefs(); paintTitle(); });
  on('pause', pause); on('resume', resume); on('restart', () => { link.leave(); start(live, runContract); }); on('quit', toTitle);
  const guard = fn => () => { if (performance.now() - shownAt > 500) fn(); };
  on('again', guard(() => start(live, runContract)), 'confirm');
  on('next', guard(() => { prefs.contract = Math.min(CONTRACTS.length - 1, game.contract + 1); savePrefs(); start(live, prefs.contract); }), 'confirm');
  on('home', guard(toTitle));
  $('prompt').addEventListener('click', () => { if (screen === 'play') input.pressed.add('use'); $('prompt').blur(); });
  for (const d of document.querySelectorAll('dialog.dlg')) {
    d.querySelector('[data-close]').onclick = () => d.close();
    d.addEventListener('close', () => { input.capture = null; });
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
  }
  input.onDevice = () => { syncTouch(); hud.relabel(); };
  input.onAction = a => {
    if (a === 'pause') { if (screen === 'play') { pause(); return true; } if (screen === 'paused') { resume(); return true; } return false; }
    if (a === 'mute') { prefs.muted = !prefs.muted; applyPrefs('muted'); if (screen === 'play') hud.toast(prefs.muted ? 'Sound off' : 'Sound on'); }
    if (a === 'ping' && game?.shared) { link.ping(0); hud.toast('You signalled the crew'); }
    if (a === 'confirm') { const dlg = document.querySelector('dialog[open]'); if (dlg) dlg.close(); else (document.activeElement?.tagName === 'BUTTON' ? document.activeElement : $({ title: 'play', paused: 'resume', results: 'again' }[screen]))?.click(); }
    if (a === 'back') { const dlg = document.querySelector('dialog[open]'); if (dlg) dlg.close(); else if (screen === 'paused') resume(); }
    return false;
  };
  hud.seenHints = new Set(prefs.seen);
  hud.onHint = id => { if (!prefs.seen.includes(id)) { prefs.seen.push(id); savePrefs(); } };
  const hide = () => { if (screen === 'play') pause(); input.clear(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); else last = performance.now(); });
  addEventListener('pagehide', hide);
  addEventListener('pageshow', () => { last = performance.now(); });
  addEventListener('resize', resize);
}
let shownAt = 0;
new MutationObserver(() => { if (document.body.dataset.screen === 'results') shownAt = performance.now(); }).observe(document.body, { attributes: true, attributeFilter: ['data-screen'] });

function pickQuality() {
  const q = perf.forced || prefs.quality;
  if (TIERS.includes(q)) return q;
  if (TRAILER) return 'high';
  let gpu = '';
  try { const gl = document.createElement('canvas').getContext('webgl2'); const ext = gl?.getExtension('WEBGL_debug_renderer_info'); gpu = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl?.getParameter(gl.RENDERER) || ''; gl?.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* decided below */ }
  const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad/.test(navigator.userAgent);
  return autoQuality({ gpu, mobile, cores: navigator.hardwareConcurrency || 4, memory: navigator.deviceMemory || 8, cap: store.get(QCAP) });
}
function watchContext(v) {
  document.body.dataset.quality = v.R.qname;
  v.canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); if (v.R.dead) return; link?.leave(); game = null; fail('The picture was lost. Reload the page to dream again.'); });
}
// Swap in a fresh renderer on a new canvas; the old one gives its memory back first.
function setQuality(q) {
  if (q === view.R.qname) return;
  const old = view, c = old.canvas.cloneNode(false);
  old.dispose(); old.canvas.replaceWith(c);
  try { view = new View(c, q); } catch (e) { console.warn(e); game = null; return fail('The dream failed to load: ' + e.message); }
  watchContext(view);
  Object.assign(view.opts, old.opts);
  Object.assign(view, { override: old.override, hidePlayer: old.hidePlayer, hideProps: old.hideProps, foldOverride: old.foldOverride, stormOverride: old.stormOverride });
  view.reset(); perf.gov = new Governor(); perf.ahead = '';
  resize();
  if (game) {
    const v = view;
    v.load(game.contract, game.lvl).then(() => { if (v === view && game && screen === 'paused') { v.draw(game, 0, 0); v.fade = 0; v.draw(game, 0, 0); syncLoading(); } }, () => {});
    if (screen === 'paused') { v.draw(game, 0, 0); syncLoading(); }
  }
}
function fail(msg) { document.body.dataset.screen = 'error'; screen = 'error'; $('bootmsg').textContent = msg; for (const id of ['title', 'hud', 'pausemenu', 'results', 'touch']) $(id).hidden = true; }

async function boot() {
  await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  if (typeof DecompressionStream === 'undefined' || typeof createImageBitmap === 'undefined') return fail('Three Levels Down needs a newer browser. Update Safari, Chrome or Firefox and try again.');
  try { view = new View($('scene'), pickQuality(), { preserve: TRAILER }); }
  catch (e) { console.warn(e); return fail(/WebGL/.test(e.message) ? 'Three Levels Down needs WebGL 2. Try a current browser with hardware acceleration turned on.' : 'The dream failed to load: ' + e.message); }
  watchContext(view);
  if (TRAILER) view.R.fixed = true;
  resize();
  input = new Input($('game'), prefs); input.bindTouch($('touch'), $('stick'));
  hud = new Hud(label);
  sound = new Sound({ muted: prefs.muted || TRAILER, music: prefs.music, sfx: prefs.sfx });
  applyPrefs();
  if (TRAILER) {
    const { install } = await import('./trailer.js');
    document.body.dataset.screen = 'trailer';
    addEventListener('resize', resize);
    await install({ view, hud });
    return;
  }
  const first = view.load(0, 0); first.catch(() => {});
  const meter = setInterval(() => { if (fetched.asked) $('bootbar').style.setProperty('--v', Math.min(0.95, fetched.got / Math.max(fetched.asked, 60)).toFixed(2)); }, 100);
  link = new Link({
    shared: (onNow, founder) => {
      if (!game) return;
      if (onNow) {
        hud.toast(founder ? 'Another dreamer joined your heist' : 'Joined a live crew', '', `${game.W.C.mark} · you are the ${ROLES[game.me.role].name}`, '#8fe0a8');
        if (!founder) { view.reset(); hud.levelBanner(game); }
      }
    },
    ping: m => { if (game) { hud.toast(`${hud.who(game, m.slot)} signals from ${LEVELS[m.lvl].name}`, '', '', ROLES[m.role].color); hud.pulse(m.lvl); sound.play('call', 0.5); } },
  });
  bind();
  try {
    const mod = await import('../../progress.js');
    const real = mod.createProgress('inception', { initial: blankSave(), valid: validSave, legacy: () => null });
    progress = QUICK ? { data: blankSave(), start: () => real.hold(), finish() {}, hold() {}, menu() {}, mount: real.mount } : real;
  } catch { /* memory only */ }
  try { await first; } catch (e) { clearInterval(meter); console.warn(e); return fail('The dream could not be downloaded. Check your connection and reload the page.'); }
  clearInterval(meter);
  toTitle();
  last = performance.now(); requestAnimationFrame(frame);
  setTimeout(() => { sound.prepare(); sound.request('title'); sound.request('city'); }, 300);
  // fetch the deeper sets while the title idles
  if (view.R.qname !== 'min') setTimeout(() => { if (screen === 'title' && prefs.contract === 0) view.prefetch(0, 0); }, 2500);
  let got = false;
  progress.mount?.({
    hosts: [$('host'), $('host2')], boards: Object.fromEntries(CONTRACTS.map(c => [c.id + '-v1', `${c.mark} · best heist`])), describe, formatScore: fmt,
    apply: () => { if (screen === 'title') paintTitle(); },
    ready: client => { got = true; link.setClient(client); },
  });
  const watch = setInterval(() => { if (got) clearInterval(watch); else if (document.querySelector('.labs-offline') || !progress.mount) { clearInterval(watch); link.unavailable(); } }, 300);
  if (DEBUG) window.TLD = { get game() { return game; }, get screen() { return screen; }, get view() { return view; }, setQuality, link, input, hud, prefs, sound, T, F, start, setPilot: (on, o) => { pilot = on ? new Pilot(o) : null; } };
}
boot();
