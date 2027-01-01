import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, FEEL, FX, clamp } from '../core/tuning.js';
import { Kitchen } from '../core/sim.js';
import { LEVELS } from '../core/levels.js';
import { INGS, PARTS, DISHES, DISH, WARES } from '../core/menu.js';
import { attach as attachAI, detach as detachAI, drive, suggest } from '../core/ai.js';
import { blank, validRecord, bank, describe, totalStars, unlocked, nextLevel, boardId } from '../core/records.js';
import { View } from './view.js';
import { CHEFS, HATS } from './chefs.js';
import { Sound, MENU_SONG } from './audio.js';
import { Cues } from './cues.js';
import { Session, randomSeed } from './net.js';
import { Input, ACTIONS, KEYS1, KEYS2, PAD_LABEL, keyLabel } from './input.js';
import { ingIcon, dishIcon, wareBadge, iconURL } from './icons.js';
import { VERDICT, QUIPS } from './content.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids.filter(k => k != null)); return e; };
const img = (cv, alt = '') => el('img', { src: typeof cv === 'string' ? cv : iconURL(cv), alt, draggable: false });
const starsEl = n => { const s = el('span', { className: 'st' }); s.innerHTML = [0, 1, 2].map(i => `<svg class="${i < n ? 'on' : ''}"><use href="#i-star"/></svg>`).join(''); s.setAttribute('aria-label', `${n} of 3 stars`); return s; };
const THUMB_BG = ['#7cc060', '#5a5f8a', '#c8402e', '#e8a030', '#2a7ab8', '#c8603a'];

export function boot() {
  const params = new URLSearchParams(location.search), body = document.body;
  // ?quick shortens services for automated runs and records nothing.
  const quick = params.has('quick'), auto = params.has('auto');
  const PREFS = 'overcooked-duo.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let touch = matchMedia('(pointer: coarse)').matches;
  const prefs = { music: 0.6, sfx: 0.8, shake: calm ? 0 : 0.7, flash: calm ? 0.2 : 1, motion: calm ? 0 : 1, quality: 'auto', skill: 1, hold: 0, speed: 1,
    relax: false, hints: true, quips: true, captions: false, big: false, vibe: true, lefty: false, muted: false, free: false,
    chef: 0, partner: 'ai', hats: [0, 0], keys: [{ ...KEYS1 }, { ...KEYS2 }] };
  const saved = quick ? null : read(PREFS);
  if (saved && typeof saved === 'object') {
    for (const k in prefs) if (typeof saved[k] === typeof prefs[k] && !Array.isArray(prefs[k])) prefs[k] = saved[k];
    for (const i of [0, 1]) {
      if (HATS[saved.hats?.[i]]) prefs.hats[i] = saved.hats[i];
      for (const a in prefs.keys[i]) if (typeof saved.keys?.[i]?.[a] === 'string') prefs.keys[i][a] = saved.keys[i][a];
    }
    prefs.speed = clamp(+prefs.speed || 1, 0.6, 1); prefs.chef &= 1; prefs.skill = clamp(prefs.skill | 0, 0, 2);
    if (!['ai', 'swap'].includes(prefs.partner)) prefs.partner = 'ai';
  }
  const savePrefs = () => { if (!quick) storage.set(PREFS, JSON.stringify(prefs)); };

  const progress = createProgress('overcooked-duo', { initial: blank(), valid: validRecord, legacy: () => null });
  let mem = quick ? blank() : null;
  const rec = () => mem ?? progress.data;
  const hatOpen = i => totalStars(rec()) >= HATS[i].need;
  const hatOf = i => (hatOpen(prefs.hats[i]) ? prefs.hats[i] : 0);

  const qParam = params.get('q');
  const quality = qParam === 'min' ? 0 : qParam ? clamp(Math.round(+qParam) || 0, 0, 3) : prefs.quality !== 'auto' ? +prefs.quality : touch ? 2 : 3;
  const view = new View($('scene'), $('hud'), prefs, quality);
  const sound = new Sound(prefs);
  let cues = new Cues();
  let screen = 'loading', mode = 'none', K = null, ctrl = [null, null], run = null;
  let acc = 0, last = performance.now(), endT = 0, shownAt = 0, hintT = 0, lastServe = 0, clock = 0, onlineLevel = 0, levelMode = 'solo', brief = null;

  const say = s => { $('announce').textContent = s; };
  const buzz = ms => { if (prefs.vibe && touch && navigator.vibrate && navigator.userActivation?.hasBeenActive !== false) try { navigator.vibrate(ms); } catch { /* unsupported */ } };
  view.onSay = (i, s) => { if (screen === 'play') sound.play('talk', i * 4 + (s.length % 4), 0.7, i ? 0.3 : -0.3); };
  view.onCoin = () => { const c = cues.coin(clock); if (c && screen === 'play') sound.play(...c); };
  view.onStar = r => { if (screen === 'play') { sound.play('star', r - 1, 0.8, 0, true); buzz([30, 40, 30]); } };

  // ------------------------------------------------------------ layout
  function resize() {
    const cs = getComputedStyle($('safe'));
    view.insets = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    view.touch = touch;
    const w = innerWidth, h = innerHeight;
    view.resize(w, h, Math.min(devicePixelRatio || 1, Math.max(1, Math.sqrt(4.2e6 / (w * h)))));
    frameStage();
  }
  function frameStage() {
    const box = screen === 'title' ? $('title').firstElementChild : screen === 'result' ? $('result').firstElementChild : null;
    if (!box || !view.stage) return;
    const r = box.getBoundingClientRect(), w = innerWidth;
    const free = screen === 'title' ? [r.right / w, 1] : [0, r.left / w];
    view.stage.free = free[1] - free[0] < 0.2 ? [0, 1] : free;
  }
  addEventListener('resize', resize);
  function setTouch(on) { if (touch === on) return; touch = on; body.classList.toggle('isTouch', on); resize(); chrome(); }

  // ------------------------------------------------------------ input
  const input = new Input({
    keys: prefs.keys,
    active: () => screen === 'play',
    onPress: (i, a) => press(i, a),
    onRelease: (i, a) => { if (K && ctrl[i]) K.release(ctrl[i], a); },
    onKey: (e, a) => onKey(e, a),
    onDevice: d => { if (d === 'touch') setTouch(true); else if (d === 'keys' && touch && !matchMedia('(pointer: coarse)').matches) setTouch(false); },
  });
  if (touch) input.device = 'touch';
  const label = (a, i = 0) => input.device === 'pad' ? PAD_LABEL[a] : input.device === 'touch' ? '' : keyLabel(prefs.keys[i][a]);

  function press(i, a) {
    if (screen !== 'play' || !K) return;
    if (K.over) { if (a === 'grab' && endT > 0.8) endT = 99; return; }
    const c = ctrl[i]; if (!c) return;
    feed(i);
    if (a === 'swap') return swapChef();
    if (a === 'emote') return emote(c);
    K.press(c, a);
    if (mode === 'online') net.send(true);
  }
  function feed(i) {
    const c = ctrl[i]; if (!c || c.ai) return;
    const [x, y] = input.vector(i);
    [c.ix, c.iz] = view.toWorld(x, y);
  }
  function swapChef() {
    if (mode !== 'solo') return;
    const from = ctrl[0], to = K.chefs[1 - from.i];
    // The chef you leave keeps chopping or washing.
    const keep = [from.work, from.workTile];
    if (run.partner === 'ai') { detachAI(K, to); attachAI(K, from, prefs.skill); if (keep[0]) { from.work = keep[0]; from.workTile = keep[1]; } }
    else { K.clearInput(from); from.ctrl = 'idle'; to.ctrl = 'human'; }
    setup(to);
    ctrl[0] = to; view.mine = [to.i];
    view.chefs[to.i].jump(2.5); view.chefs[to.i].feel('happy', 0.6);
    sound.play('swap'); hintT = 0; chrome();
  }
  function emote(c) {
    if (clock - (c.emoteAt ?? -9) < 1) return;
    c.emoteAt = clock;
    const fire = K.solidList.some(t => t.fire > 0);
    const plates = K.racks.some(r => r.n) || [...K.items.values()].some(it => it.k === 'plate' && !it.m);
    const e = fire ? 4 : !plates && !c.held ? 0 : c.held ? 1 : [3, 5, 2, 1][(c.emoteN = (c.emoteN ?? 0) + 1) % 4];
    if (mode === 'online') net.emote(e); else K.emit('emote', { c: c.i, e });
  }
  function setup(c) { c.cone = touch ? T.touchConeDeg : T.reachConeDeg; c.holdMode = !!prefs.hold; }

  // ------------------------------------------------------------ screens
  function show(s) {
    screen = s; shownAt = performance.now();
    body.dataset.screen = s;
    $('title').hidden = s !== 'title'; $('result').hidden = s !== 'result';
    if (s !== 'play') { input.clear(); if (K) for (const c of ctrl) if (c) K.clearInput(c); }
    if (document.activeElement && document.activeElement !== body && !document.activeElement.closest('dialog')) document.activeElement.blur();
    chrome(); publish(); frameStage();
    if (s === 'result' && !touch) ($('next').hidden ? $('again') : $('next')).focus({ preventScroll: true });
  }
  function chrome() {
    const inGame = screen === 'play';
    $('pause').hidden = !inGame;
    $('help').hidden = $('settings').hidden = inGame || screen === 'paused';
    $('bar').hidden = screen === 'paused' || screen === 'result';
    $('touch').hidden = !(touch && inGame);
    body.classList.toggle('duo', mode === 'local');
    if (view.duo !== (mode === 'local')) { view.duo = mode === 'local'; view.fit(); }
    document.querySelectorAll('.pad').forEach((p, i) => { if (ctrl[i]) p.dataset.c = ctrl[i].i; });
    document.querySelector('[data-act=swap]').hidden = mode !== 'solo';
    document.querySelector('[data-act=emote]').hidden = mode === 'solo';
  }
  const openDialog = () => [...document.querySelectorAll('dialog[open]')].pop();
  function open(id) { const d = $(id); if (!d.open) { d.showModal(); d.scrollTop = 0; } }
  function closeAll() { for (const d of document.querySelectorAll('dialog[open]')) if (d.id !== 'labs-panel') d.close(); }

  // ------------------------------------------------------------ stage for menus
  function stage(level, kind) {
    const S = new Kitchen({ level, seed: 4, countdown: 0 });
    S.over = false;
    // Find an open patch of floor to pose on.
    // Keep counters out from between the camera and the chefs.
    let best = S.spawns[0], bs = -99;
    for (const t of S.tiles) {
      if (t.k !== 'floor') continue;
      let n = 0;
      for (let dz = -1; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) if (S.at(t.x + dx, t.z + dz)?.k === 'floor') n++;
      for (let z = t.z; z < S.h - 1; z++) for (let dx = -1; dx <= 1; dx++) { const o = S.at(t.x + dx, z); if (S.solid(o) || o.k === 'road' || o.k === 'portal') n -= 6; }
      n -= Math.abs(t.x - S.w / 2) * 0.15;
      if (n > bs) { bs = n; best = t; }
    }
    const x = best.x + 0.5, z = best.z + 0.5;
    const gap = innerHeight > innerWidth ? 0.6 : 0.7;
    S.chefs.forEach((c, i) => { c.x = x + (i ? gap : -gap); c.z = z + (i ? 0.1 : 0); c.fx = i ? -0.3 : 0.3; c.fz = 0.95; });
    view.mode = kind; view.hud.show = false; view.hud.info = false; view.names = ['', '']; view.liveHats = false; view.net = null;
    view.load(S, { mine: [], hats: [hatOf(0), hatOf(1)] });
    view.stage = kind === 'title' ? { x, z, d: 6.4, y: 2.5, ly: 0.95, py: -1.25 } : { x, z, d: 6.8, y: 2.6, ly: 0.95, py: 0.2 };
    return S;
  }

  function toTitle() {
    closeAll(); net.stop();
    mode = 'none'; K = null; run = null; ctrl = [null, null]; input.duo = false;
    if (!quick) progress.menu();
    stage(quick ? 0 : nextLevel(rec()) % LEVELS.length, 'title');
    poseTitle();
    sound.tempo(1); sound.heat(0); sound.song(MENU_SONG); sound.fade(1);
    refreshTitle();
    show('title');
  }
  function poseTitle() { view.poses = [0, 1].map(i => (i === prefs.chef ? 'wave' : null)); clearTimeout(poseTitle.t); poseTitle.t = setTimeout(() => { if (screen === 'title') view.poses = [null, null]; }, 2000); }
  function refreshTitle() {
    const r = rec(), n = nextLevel(r);
    document.querySelectorAll('.chef').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.chef === prefs.chef)));
    document.querySelectorAll('[data-partner]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.partner === prefs.partner)));
    $('playSub').textContent = `${n + 1}. ${LEVELS[n].name}`;
    $('starCount').textContent = `★ ${totalStars(r)} / ${LEVELS.length * 3}`;
    $('hatName').textContent = HATS[hatOf(prefs.chef)].name;
    $('play').firstElementChild.textContent = r.shifts ? 'Keep cooking' : 'Play';
  }

  // ------------------------------------------------------------ offline play
  const assisted = () => prefs.relax || prefs.speed < 1;
  const scaleFor = (m, partner) => (m === 'solo' && partner === 'swap' ? 0.7 : 1);

  function openBrief(level, m) {
    brief = { level, m };
    const L = LEVELS[level];
    $('briefKicker').textContent = `Kitchen ${level + 1} · ${m === 'local' ? 'Local co-op' : prefs.partner === 'ai' ? `with ${CHEFS[1 - prefs.chef].name} on autopilot` : 'switching chefs'}`;
    $('briefTitle').textContent = L.name;
    $('briefText').textContent = `${L.blurb} ${L.tip}`;
    $('briefMenuList').replaceChildren(...L.menu.map(k => recipeCard(DISH[k])));
    const sc = scaleFor(m, prefs.partner);
    $('briefStars').replaceChildren(...L.stars.map((s, i) => el('div', {}, starsEl(i + 1), String(Math.round(s * sc / 10) * 10))));
    fillKeys($('briefKeys'), m);
    closeAll(); open('briefMenu');
    if (!touch) $('cook').focus({ preventScroll: true });
  }
  function recipeCard(d) {
    const D = DISHES[d];
    return el('div', { className: 'recipe' }, img(dishIcon(d)), el('div', {}, el('b', { textContent: D.name }),
      el('ol', {}, ...D.parts.map(p => {
        const P = PARTS[p], G = INGS[P.ing];
        const li = el('li', { className: P.ware >= 0 ? 'cook' : '', title: `${P.n > 1 ? P.n + '× ' : ''}${G.name}${G.chop ? ', chopped' : ''}${P.ware >= 0 ? ', ' + WARES[P.ware] : ''}` });
        if (P.n > 1) li.append(P.n + '×');
        li.append(img(ingIcon(P.ing), G.name));
        if (G.chop) li.append('✂');
        if (P.ware >= 0) li.append(img(wareBadge(P.ware), WARES[P.ware]));
        return li;
      }))));
  }
  function fillKeys(host, m) {
    host.className = 'keys';
    const kb = (...a) => a.map(k => el('kbd', { textContent: k }));
    const item = (keys, txt) => el('span', {}, ...kb(...keys), ' ' + txt);
    const row = (who, color, i) => {
      const k = prefs.keys[i], b = el('b', { textContent: who }); b.style.color = color;
      if (input.device === 'touch') return el('div', { className: 'who' }, b, el('span', { textContent: 'Left thumb moves. Grab picks up and drops. Chop also washes and throws.' + (m === 'solo' ? ' ⇄ switches chef.' : '') }));
      if (input.device === 'pad') return el('div', { className: 'who' }, b, item(['A'], 'Grab'), item(['X'], 'Chop / throw'), item(['B'], 'Dash'), m === 'solo' ? item(['Y'], 'Switch') : item(['RB'], 'Call out'));
      return el('div', { className: 'who' }, b, item(['up', 'left', 'down', 'right'].map(a => keyLabel(k[a])), 'Move'), item([keyLabel(k.grab)], 'Grab'), item([keyLabel(k.use)], 'Chop / throw'), item([keyLabel(k.dash)], 'Dash'),
        m === 'solo' ? item([keyLabel(k.swap)], 'Switch chef') : item([keyLabel(k.emote)], 'Call out'));
    };
    const a = CHEFS[prefs.chef], b = CHEFS[1 - prefs.chef];
    host.replaceChildren(...(m === 'local' ? [row(`Player 1 · ${a.name}`, a.dark, 0), row(`Player 2 · ${b.name}`, b.dark, 1)] : [row(a.name, a.dark, 0)]));
  }

  function startRun(level, m, again = false) {
    closeAll(); net.stop();
    mode = m;
    run = { level, partner: m === 'solo' ? prefs.partner : null, ranked: !assisted() && !quick, tries: again && run ? run.tries + 1 : 0 };
    K = new Kitchen({ level, seed: quick ? 7 : randomSeed(), countdown: quick ? 1 : run.tries ? 1.8 : T.countdownSec + 0.4, len: quick ? 40 : undefined, relax: prefs.relax, scale: scaleFor(m, run.partner) });
    if (quick) K.stars = [20, 60, 100];
    const me = K.chefs[prefs.chef], other = K.chefs[1 - prefs.chef];
    setup(me);
    if (m === 'local') { setup(other); ctrl = [me, other]; }
    else { ctrl = [me, null]; if (run.partner === 'ai') attachAI(K, other, prefs.skill); else other.ctrl = 'idle'; }
    if (auto) attachAI(K, me, 2);
    input.duo = m === 'local';
    if (!quick) { if (run.ranked) progress.start(boardId(level)); else progress.hold(); }
    enter(!run.tries);
  }
  function enter(intro, carried) {
    cues = new Cues(); acc = 0; endT = 0; hintT = 0; lastServe = K.t; banked = false;
    view.mode = 'play'; view.poses = null; view.hud.show = true; view.stage = null;
    view.liveHats = mode === 'online' && !!net.mirror;
    const hats = mode === 'online' ? K.chefs.map(c => (c === ctrl[0] ? hatOf(prefs.chef) : c.hat ?? 0)) : [hatOf(0), hatOf(1)];
    view.load(K, { mine: ctrl.filter(Boolean).map(c => c.i), hats, intro });
    view.names = mode === 'local' ? K.chefs.map(c => (c === ctrl[0] ? 'P1' : 'P2')) : ['', ''];
    view.hud.title = K.L.name; view.hud.sub = K.L.tip; view.hud.prompts = [null, null];
    if (carried) view.hud.toast('Connection lost. Carrying on offline.');
    sound.tempo(1); sound.heat(0); sound.song(K.li); sound.fade(1);
    if (K.t < -0.5) sound.play('count');
    say(`${K.L.name}. ${K.L.tip}`);
    show('play');
  }

  // ------------------------------------------------------------ results
  let banked = false, timers = [];
  const later = (ms, f) => timers.push(setTimeout(f, ms));
  function finish() {
    if (banked) return;
    banked = true;
    timers.forEach(clearTimeout); timers = [];
    const online = mode === 'online', stars = K.rating(), st = K.stats, before = rec();
    const counts = !online || (!net.late && !net.carried);
    const mineC = ctrl.filter(Boolean);
    const after = bank(before, { level: counts ? K.li : -1, score: K.score, stars, live: online && net.shared, served: st.served, washed: mineC.reduce((s, c) => s + c.stats.washed, 0), catches: st.catches });
    const newBest = counts && K.score > before.best[K.li] && before.best[K.li] > 0;
    if (quick) mem = after;
    else if (online) progress.finish(counts && K.score > 0 ? K.score : null, after);
    else if (run.ranked) progress.finish(!assisted() && K.score > 0 ? K.score : null, after);
    else progress.checkpoint(after);
    if (!quick && !online) progress.menu();

    const done = K;
    $('resKicker').textContent = `${online ? 'Online co-op · ' : ''}${K.L.name}`;
    $('resTitle').textContent = VERDICT[stars];
    $('result').classList.toggle('lost', !stars);
    $('resStars').replaceChildren(...K.stars.map(s => { const d = el('div', {}, el('small', { textContent: s })); d.insertAdjacentHTML('afterbegin', '<svg><use href="#i-star"/></svg>'); return d; }));
    const rows = [[`Orders delivered × ${st.served}`, st.base], ['Tips', st.tips], [`Orders failed × ${st.failed}`, -st.lost]];
    $('resTally').replaceChildren(...rows.map(([k, v]) => el('div', { className: v < 0 ? 'neg' : '' }, el('dt', { textContent: k }), el('dd', { textContent: v }))));
    $('resTotal').dataset.v = K.score; $('resTotal').textContent = '0';
    let note;
    if (newBest) note = 'New personal best!';
    else if (stars === 3) note = st.assists ? `${st.assists} dishes were true teamwork. Best combo ×${K.bestCombo}.` : `Best combo ×${K.bestCombo}.`;
    else if (st.fires >= 2) note = `${st.fires} fires slowed you down. Take food off the heat as soon as it dings.`;
    else if (st.failed >= 2) note = 'Orders expired. Cook the leftmost ticket first.';
    else if (K.bestCombo < 3 && st.served >= 3) note = `Serve tickets in order to build a ×4 tip combo. ${K.stars[stars] - K.score} more for the next star.`;
    else note = `${K.stars[stars] - K.score} more points for ${stars ? 'the next star' : 'your first star'}. Keep several dishes on the go.`;
    if (online && !counts) note = 'You joined partway, so this one was just for fun.';
    $('resNote').textContent = note;
    const unlocks = HATS.filter((h, i) => totalStars(before) < h.need && totalStars(after) >= h.need).map(h => `New hat: ${h.name}!`);
    $('resUnlock').hidden = !unlocks.length; $('resUnlock').textContent = unlocks.join(' ');
    $('resDuo').replaceChildren(...K.chefs.map(c => el('div', {}, el('b', { textContent: online ? `${CHEFS[c.i].name} · ${net.name(c)}` : CHEFS[c.i].name }), `${c.stats.served} served · ${c.stats.chopped} chopped · ${c.stats.washed} washed`)));

    const hasNext = K.li < LEVELS.length - 1;
    $('next').hidden = !online && !(hasNext && (stars > 0 || unlocked(after, K.li + 1) || prefs.free));
    $('next').firstElementChild.textContent = 'Next kitchen'; $('next').disabled = false;
    $('again').hidden = online && !net.canPick;
    $('home').firstElementChild.textContent = online ? 'Leave' : 'Menu';
    $('resWait').hidden = !online;
    const lb = $('labs-results'); if (lb) lb.hidden = online;

    // Pose the chefs.
    const S = stage(K.li, 'stage');
    if (stars) { const d = DISHES[K.menu[K.menu.length - 1]]; S.chefs[1].held = S.make('plate', { m: d.mask }); }
    view.poses = stars ? ['cheer', 'present'] : ['sad', 'sad'];
    const who = Math.random() < 0.5 ? 0 : 1, lines = QUIPS[who][stars ? 'win' : 'lose'];
    if (prefs.quips) later(900, () => view.say(who, lines[Math.floor(Math.random() * lines.length)], 3));
    sound.fade(0.35); sound.tempo(1);
    sound.play(stars ? 'win' : 'lose');
    const fast = quick || calm;
    const t0 = performance.now(), dur = fast ? 200 : FX.countUpSec * 1000;
    const roll = now => {
      if (K !== done || screen !== 'result') return;
      const k = clamp((now - t0) / dur, 0, 1);
      $('resTotal').textContent = Math.round(done.score * (1 - (1 - k) ** 3));
      if (k < 1) { sound.play('tally'); requestAnimationFrame(roll); }
    };
    [...$('resStars').children].forEach((d, i) => { if (i < stars) later(fast ? 50 : 500 + i * 450, () => { d.classList.add('on'); sound.play('star', i); buzz(40); const c = view.K.chefs[i % 2]; view.fx.confetti(c.x, 1.5, c.z, 30, 3); }); });
    say(`${VERDICT[stars]} ${K.score} points, ${stars} stars.`);
    show('result');
    requestAnimationFrame(roll);
  }

  // ------------------------------------------------------------ online
  const net = new Session({
    pick: () => ({ chef: prefs.chef, hat: hatOf(prefs.chef), level: onlineLevel, len: quick ? 40 : undefined }),
    onRound: (k, me, carried, same) => {
      if (!me) return;
      if (same) { ctrl = [me, null]; setup(me); view.mine = [me.i]; chrome(); return; }
      closeAll();
      mode = 'online'; run = null; K = k; ctrl = [me, null]; input.duo = false; setup(me);
      if (auto) attachAI(K, me, 2);
      if (!quick && !carried) progress.start('live-v1');
      enter(!carried && k.t < 0, carried);
      if (carried && k.over) banked = true;
    },
    onLobby: s => {
      $('onlineErr').textContent = s.error ?? '';
      $('onlineHome').hidden = !s.error; $('lobby').hidden = !!s.error;
      if (s.error) return;
      $('lobbyCode').textContent = s.code ?? '';
      $('copyLink').hidden = !s.code || s.state !== 'lobby';
      $('lobbyText').textContent = s.state === 'connecting' ? 'Opening the kitchen…' : s.state === 'countdown' || s.count > 1 ? 'Your friend is here! Firing up the stove…' : 'Send this code to a friend. Cooking starts when they join.';
    },
    onEnd: msg => view.hud.toast(msg),
  });
  function openOnline(code) {
    $('oLevel').replaceChildren(...LEVELS.map((L, i) => new Option(`${i + 1}. ${L.name}`, i)));
    $('oLevel').value = onlineLevel = nextLevel(rec());
    $('onlineHome').hidden = false; $('lobby').hidden = true; $('onlineErr').textContent = '';
    $('host').disabled = $('joinBtn').disabled = !net.client;
    if (!net.client) $('onlineErr').textContent = 'Online play is unavailable right now. Quick join still works offline with an autopilot partner.';
    open('onlineMenu');
    if (code) { $('code').value = code; }
  }

  // ------------------------------------------------------------ pause
  function pause() {
    if (screen !== 'play' || !K || K.over) return;
    const online = mode === 'online';
    $('restart').hidden = online;
    $('pauseNote').textContent = online ? (net.kind === 'duo' ? 'The kitchen keeps cooking while you’re here.' : 'You’ve stepped out. Resume to jump back into a live kitchen.') : `${K.L.name} · ${K.score} points · ${K.stars[Math.min(2, K.rating())]} for ${K.rating() < 3 ? 'the next star' : 'three stars'}`;
    if (online && net.kind === 'live') { net.drop(); net.active = false; }
    sound.fade(0.4);
    show('paused'); open('pauseMenu');
  }
  function resume() {
    if (screen !== 'paused') return;
    closeAll();
    last = performance.now(); acc = 0; sound.fade(1);
    if (mode === 'online' && net.kind === 'live') { onlineLevel = K.li; net.start(); return; }
    show('play');
  }
  $('pauseMenu').addEventListener('cancel', e => { e.preventDefault(); resume(); });

  // ------------------------------------------------------------ hints & prompts
  function promptFor(c, i) {
    if (!c || !K.able(c) || c.work) return null;
    const t = K.tiles[c.target];
    if (c.held?.k === 'ext') return { a: 'use', key: label('use', i), label: 'Hold to spray' };
    if (c.floorT) return { a: 'grab', key: label('grab', i), label: 'Pick up' };
    if (!t) return null;
    if (!c.held && K.canWork(t)) return { a: 'use', key: label('use', i), label: t.k === 'sink' ? 'Wash' : 'Chop' };
    const v = K.intent(c, t);
    const L = { take: t.k === 'crate' ? INGS[t.ing]?.name : 'Pick up', serve: 'Serve!', soak: 'Drop in sink', plate: 'Plate', cook: 'Cook', pour: 'Plate', merge: 'Combine', stack: 'Stack', bin: 'Bin it' }[v];
    if (v === 'put' && t.k === 'board' && c.held.k === 'ing' && !c.held.c) return { a: 'grab', key: label('grab', i), label: 'Put on board' };
    return L ? { a: 'grab', key: label('grab', i), label: L } : null;
  }
  function describeHint(c, s) {
    const t = s.tile, h = c.held, g = label('grab'), u = label('use');
    const G = g ? ` (${g})` : '', U = u ? ` (${u})` : '';
    const name = it => it?.k === 'ing' ? INGS[it.g].name.toLowerCase() : it?.k === 'plate' ? 'plate' : it?.k === 'ware' ? ['pot', 'pan', 'basket'][it.w] : it?.k === 'ext' ? 'extinguisher' : 'dishes';
    if (s.floor) return `Pick up the ${name(s.floor)}${G}`;
    if (!t) return null;
    if (s.act === 'work') return t.k === 'sink' ? `Wash the dishes${U}` : `Chop the ${name(t.item)}${U}`;
    if (!h) {
      if (t.k === 'crate') return `Grab ${/^[aeiou]/.test(INGS[t.ing].name.toLowerCase()) ? 'an' : 'a'} ${INGS[t.ing].name.toLowerCase()}${G}`;
      if (t.k === 'rack') return `Take a clean plate${G}`;
      if (t.k === 'ret') return `Collect the dirty plates${G}`;
      if (t.item?.k === 'plate' && K.orderFor(t.item.m) >= 0) return `Pick up the finished dish${G}`;
      return `Pick up the ${name(t.item)}${G}`;
    }
    const v = K.intent(c, t);
    return { serve: `Serve it at the hatch!${G}`, soak: `Put the dishes in the sink${G}`, bin: `Throw that in the bin${G}`, cook: `Put the ${name(h)} in the ${name(t.item)}${G}`, pour: `Plate up the cooked food${G}`, plate: `Add it to the plate${G}`,
      put: t.k === 'board' ? `Put the ${name(h)} on the chopping board${G}` : t.k === 'stove' ? `Put the ${name(h)} back on the stove${G}` : `Set the ${name(h)} down here${G}` }[v] ?? null;
  }
  function hints(dt) {
    const hud = view.hud;
    for (let i = 0; i < 2; i++) hud.prompts[i] = null;
    ctrl.forEach((c, i) => { if (c && prefs.hints && !touch) hud.prompts[c.i] = promptFor(c, i); });
    hintT -= dt;
    if (hintT > 0) return;
    hintT = 0.4;
    const c = ctrl[0];
    hud.hint = hud.guide = null;
    if (!prefs.hints || !c || c.ai || K.t < 0 || K.over || mode === 'local') return;
    const fire = K.solidList.some(t => t.fire > 0);
    const newbie = K.li === 0 && (rec().stars[0] === 0 || rec().served < 6) && K.stats.served < 3;
    const stuck = K.t - lastServe > (K.li === 0 ? 25 : 40) || (c.idle > FX.hintAfterSec && K.t > 8);
    if (!(fire || newbie || stuck)) return;
    if (c.work) { hud.hint = newbie ? (c.work === 1 ? 'Chopping… nice and quick!' : 'Scrub scrub scrub…') : null; return; }
    if (fire && c.held?.k === 'ext') { const f = K.solidList.find(t => t.fire > 0); hud.guide = { x: f.x + 0.5, z: f.z + 0.5, y: 2 }; hud.hint = `Face the fire and hold ${label('use') || 'Spray'}`; return; }
    let s = null; try { s = suggest(K, c); } catch { /* hints are optional */ }
    if (!s) return;
    const txt = fire && !c.held && s.tile?.item?.k === 'ext' ? `Fire! Grab the extinguisher${label('grab') ? ` (${label('grab')})` : ''}` : fire && c.held ? 'Fire! Put that down and get the extinguisher' : describeHint(c, s);
    if (!txt) return;
    hud.hint = txt;
    hud.guide = s.tile ? { x: s.tile.x + 0.5, z: s.tile.z + 0.5, y: 1.5 } : { x: s.floor.x, z: s.floor.z, y: 0.8 };
  }
  const lastSig = [null, null];
  function touchLabels() {
    if (!touch) return;
    document.querySelectorAll('.pad').forEach((p, i) => {
      const c = ctrl[i]; if (!c) return;
      const t = K.tiles[c.target], v = c.floorT ? 'take' : t && K.intent(c, t);
      const g = !c.held ? 'Grab' : v === 'serve' ? 'Serve' : v === 'bin' ? 'Bin' : v && v !== 'put' ? 'Add' : 'Drop';
      const w = !c.held && K.canWork(t);
      const u = c.held?.k === 'ext' ? 'Spray' : c.held?.k === 'ing' ? 'Throw' : (w === 2 || c.work === 2) ? 'Wash' : 'Chop';
      const can = !!(c.work || w || c.held?.k === 'ext' || c.held?.k === 'ing');
      const sg = g + u + can + !!v;
      if (sg === lastSig[i]) return; lastSig[i] = sg;
      const gb = p.querySelector('[data-act=grab]'), ub = p.querySelector('[data-act=use]');
      gb.lastElementChild.textContent = g; ub.lastElementChild.textContent = u;
      ub.classList.toggle('off', !can); ub.classList.toggle('hot', !!w && !c.work); gb.classList.toggle('hot', v === 'serve');
    });
  }

  // ------------------------------------------------------------ loop
  function handle(e) {
    view.handle(e);
    sound.cues(cues.map(e, K, view.mine));
    const mine = view.mine.includes(e.c);
    if (e.type === 'serve') { lastServe = K.t; hintT = 0; buzz(35); say(`Served ${DISHES[e.d].name}. ${K.score} points.`); }
    else if (e.type === 'fire' || (e.type === 'bonk' && mine)) buzz([60, 40, 80]);
    else if (mine && (e.type === 'take' || e.type === 'chopped')) buzz(12);
    if (mine && e.type !== 'chop' && e.type !== 'scrub') hintT = Math.min(hintT, 0.05);
  }
  function tick(dt) {
    for (let i = 0; i < 2; i++) feed(i);
    if (mode === 'online') { if (net.mirror && ctrl[0]?.ai) drive(K, ctrl[0], dt); net.step(dt); }
    else {
      for (const c of K.chefs) if (c.ai) drive(K, c, dt);
      K.step(dt);
    }
    if (K.events.length) { const evs = K.events.splice(0); for (const e of evs) handle(e); }
  }
  let slow = 0, frames = 0, fpsT = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = Math.max(0, (now - last) / 1000), dt = Math.min(0.1, raw); last = now; clock += dt;
    input.poll();
    // Adaptive resolution.
    if (prefs.quality === 'auto' && !qParam && screen === 'play' && raw < 0.5) {
      frames++; fpsT += raw;
      if (fpsT > 2) { const fps = frames / fpsT; frames = 0; fpsT = 0; slow = fps < 40 ? slow + 1 : 0; if (slow >= 2 && view.scale > 0.55) { view.scale -= 0.15; slow = 0; if (view.scale < 0.75) { view.sun.castShadow = false; view.fx.amount = 0.5; } resize(); } }
    }
    if (screen === 'play' && K) {
      const sp = (mode === 'online' ? 1 : prefs.speed) * (quick && auto ? 3 : 1);
      acc += dt * sp;
      let n = 0;
      while (acc >= T.stepSec && n < 12) { tick(T.stepSec); acc -= T.stepSec; n++; if (screen !== 'play') break; }
      if (n >= 12) acc = 0;
      if (mode === 'online') {
        const st = net.status;
        view.net = { st, label: st === 'live' ? `Live with ${net.name(K.chefs[1 - ctrl[0].i])}` : st === 'open' ? 'Live · waiting for a partner' : st === 'joining' ? 'Connecting…' : 'Offline · autopilot partner' };
        view.names = K.chefs.map(c => (c === ctrl[0] ? '' : net.name(c)));
        if (net.mirror?.minded) view.hud.hint = 'Autopilot took over. Move to jump back in.';
      } else view.net = null;
      sound.cues(cues.poll(K, clock, view.mine));
      const hot = K.left < T.rushSec || K.solidList.some(t => t.fire > 0) || K.combo >= 3;
      sound.heat(K.over ? 0 : hot ? 1 : 0);
      sound.tempo(!K.over && K.left < T.rushSec && K.len > 60 ? 1.06 : 1);
      if (!net.mirror?.minded) hints(dt);
      touchLabels();
      view.update(dt * Math.min(sp, 1.5), dt);
      if (K.over) { endT += dt; if (endT > (quick ? 0.6 : FX.endHoldSec)) finish(); }
      publish();
    } else if (screen === 'result') {
      if (mode === 'online') {
        net.step(dt);
        if (screen === 'result' && K) {
          K.events.length = 0;
          const w = Math.ceil(net.wait);
          $('resWait').textContent = net.voted && net.humans > 1 ? `Waiting for your partner… ${w}s` : `Next service in ${w}s`;
          $('next').disabled = net.voted;
        }
      }
      view.update(dt);
    } else if (screen === 'title') view.update(dt);
    else if (screen === 'paused' && mode === 'online' && net.kind === 'duo') { net.step(dt); if (K) K.events.length = 0; }
    if (screen !== 'paused' || !view.drawnPaused) view.draw();
    view.drawnPaused = screen === 'paused';
  }

  function publish() {
    const d = body.dataset, r = rec();
    const put = (k, v) => { v = String(v); if (d[k] !== v) d[k] = v; };
    put('mode', mode); put('stars', totalStars(r)); put('shifts', r.shifts); put('chef', prefs.chef); put('partner', prefs.partner);
    put('net', mode === 'online' ? net.status : '');
    if (!K) { for (const k of ['phase', 'held']) put(k, ''); for (const k of ['score', 'level', 'orders', 'served', 'x', 'z', 'me', 'peers', 'left', 'dashes', 'acts', 'seed', 'rating', 'work']) put(k, 0); return; }
    const c = ctrl[0] ?? K.chefs[0];
    put('phase', K.over ? 'over' : K.t < 0 ? 'count' : 'play');
    put('score', K.score); put('level', K.li); put('orders', K.orders.length); put('served', K.stats.served); put('rating', K.rating());
    put('x', Math.round(c.x * 100)); put('z', Math.round(c.z * 100)); put('me', c.i); put('held', c.held?.k ?? ''); put('work', c.work);
    put('left', Math.ceil(K.left)); put('dashes', c.stats.dashes); put('acts', c.stats.acts); put('seed', K.seed);
    put('peers', mode === 'online' && net.mirror ? K.chefs.filter(o => o !== c && o.seat).length : 0);
  }

  // ------------------------------------------------------------ menus
  const click = (id, fn, snd = 'click') => $(id).addEventListener('click', e => { if (snd) sound.play(snd); fn(e); });
  const guard = () => performance.now() - shownAt > 350;
  click('play', () => openBrief(nextLevel(rec()), 'solo'));
  click('local', () => openBrief(nextLevel(rec()), 'local'));
  click('online', () => openOnline());
  click('cook', () => brief && startRun(brief.level, brief.m));
  click('levels', () => { fillLevels(); open('levelMenu'); });
  click('hats', () => { fillHats(); open('hatMenu'); });
  document.querySelectorAll('.chef').forEach(b => b.addEventListener('click', () => {
    prefs.chef = +b.dataset.chef; savePrefs(); sound.play('talk', prefs.chef * 4 + 1); refreshTitle(); publish();
    view.chefs[prefs.chef].jump(3.5); poseTitle();
    const l = QUIPS[prefs.chef].start; view.say(prefs.chef, l[Math.floor(Math.random() * l.length)], 2);
  }));
  document.querySelectorAll('[data-partner]').forEach(b => b.addEventListener('click', () => { prefs.partner = b.dataset.partner; savePrefs(); sound.play('click'); refreshTitle(); publish(); }));

  click('next', () => {
    if (!guard() || !K) return;
    if (mode === 'online') net.next(net.canPick ? (K.li + 1) % LEVELS.length : -1);
    else openBrief(K.li + 1, mode);
  });
  click('again', () => { if (!guard() || !K) return; if (mode === 'online') net.next(K.li); else startRun(K.li, mode, true); });
  click('home', toTitle, 'back');
  click('pause', pause); click('resume', resume);
  click('restart', () => startRun(run.level, mode, true));
  click('quit', toTitle, 'back');

  $('oLevel').addEventListener('change', e => { onlineLevel = +e.target.value; });
  click('quickJoin', () => { onlineLevel = +$('oLevel').value; closeAll(); net.start(); });
  click('host', () => { onlineLevel = +$('oLevel').value; net.invite(); });
  $('joinForm').addEventListener('submit', e => {
    e.preventDefault(); sound.play('click');
    const code = $('code').value.trim().toUpperCase();
    if (!/^[A-Z2-9]{8}$/.test(code)) { $('onlineErr').textContent = 'Invite codes have 8 letters and numbers.'; return; }
    $('code').blur(); net.invite(code);
  });
  click('cancelLobby', () => { net.stop(); $('onlineHome').hidden = false; $('lobby').hidden = true; }, 'back');
  click('copyLink', async () => {
    const url = `${location.origin}${location.pathname}?join=${$('lobbyCode').textContent}`;
    try { await navigator.clipboard.writeText(url); $('copyLink').firstElementChild.textContent = 'Copied!'; } catch { $('copyLink').firstElementChild.textContent = 'Share the code above'; }
    setTimeout(() => { $('copyLink').firstElementChild.textContent = 'Copy invite link'; }, 2000);
  });
  $('onlineMenu').addEventListener('close', () => { if (net.kind === 'duo' && !net.mirror) net.stop(); });

  function fillLevels() {
    const r = rec();
    document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === levelMode)));
    $('oFree').checked = prefs.free;
    $('levelList').replaceChildren(...LEVELS.map((L, i) => {
      const locked = !prefs.free && !unlocked(r, i);
      const b = el('button', { className: 'level', disabled: locked }); b.dataset.level = i;
      const th = el('div', { className: 'thumb' }, el('em', { textContent: i + 1 }), el('div', { className: 'mini' }, ...L.menu.slice(0, 4).map(k => img(dishIcon(DISH[k])))));
      th.style.setProperty('--bg', `url(thumbs.webp) ${(i % 3) * 50}% ${Math.floor(i / 3) * 100}% / 300% 200% no-repeat, ${THUMB_BG[i]}`);
      if (locked) th.insertAdjacentHTML('beforeend', '<div class="lock"><svg><use href="#i-lock"/></svg></div>');
      b.append(th, el('div', { className: 'info' }, el('b', { textContent: L.name }), el('small', { textContent: locked ? `Earn a star in ${LEVELS[i - 1].name} to open` : L.blurb }),
        el('div', { className: 'meta' }, starsEl(r.stars[i]), el('span', { textContent: r.best[i] ? `Best ${r.best[i]}` : '' }))));
      b.onclick = () => { sound.play('click'); openBrief(i, levelMode); };
      return b;
    }));
  }
  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { levelMode = b.dataset.mode; sound.play('click'); fillLevels(); }));
  $('oFree').addEventListener('change', e => { prefs.free = e.target.checked; savePrefs(); fillLevels(); });

  function fillHats() {
    $('hatList').replaceChildren(...HATS.map((h, i) => {
      const ok = hatOpen(i), b = el('button', { disabled: !ok }, img(view.snapshot(prefs.chef, i)), el('span', { textContent: h.name }), ok ? null : el('small', { textContent: `★ ${h.need}` }));
      b.setAttribute('aria-pressed', String(hatOf(prefs.chef) === i));
      b.onclick = () => { prefs.hats[prefs.chef] = i; savePrefs(); sound.play('chopped'); view.chefs[prefs.chef].setHat(i); view.chefs[prefs.chef].jump(3); fillHats(); refreshTitle(); };
      return b;
    }));
  }

  const help = () => { fillKeys($('helpKeys'), mode === 'local' ? 'local' : 'solo'); if (mode !== 'local') { const extra = el('div'); fillKeys(extra, 'local'); extra.firstElementChild.firstElementChild.textContent += ' (local co-op)'; $('helpKeys').append(...extra.children); } open('helpMenu'); };
  click('help', help); click('pauseHelp', help);
  const settings = () => { fillSettings(); open('settingsMenu'); };
  click('settings', settings); click('pauseSettings', settings);
  for (const b of document.querySelectorAll('[data-close]')) b.addEventListener('click', () => { sound.play('back'); b.closest('dialog').close(); });
  for (const d of document.querySelectorAll('dialog.card')) {
    if (d.id === 'pauseMenu') continue;
    d.addEventListener('click', e => { if (e.target !== d) return; const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); });
  }
  const toggleMute = () => { prefs.muted = !prefs.muted; savePrefs(); applyPrefs(); };
  click('mute', toggleMute, null);

  function applyPrefs() {
    sound.apply();
    $('mute').setAttribute('aria-pressed', String(prefs.muted));
    $('mute').querySelector('use').setAttribute('href', prefs.muted ? '#i-mute' : '#i-sound');
    body.classList.toggle('lefty', prefs.lefty);
    view.noQuips = !prefs.quips;
    for (const c of ctrl) if (c) setup(c);
    if (run && assisted()) run.ranked = false;
  }
  const SLIDERS = { oMusic: 'music', oSfx: 'sfx', oShake: 'shake', oFlash: 'flash', oMotion: 'motion' };
  const CHECKS = { oRelax: 'relax', oHints: 'hints', oQuips: 'quips', oCaptions: 'captions', oBig: 'big', oVibe: 'vibe', oLefty: 'lefty' };
  const SELECTS = { oQuality: 'quality', oSkill: 'skill', oHold: 'hold', oSpeed: 'speed' };
  for (const [id, k] of Object.entries(SLIDERS)) $(id).addEventListener('input', e => { prefs[k] = +e.target.value; applyPrefs(); savePrefs(); });
  $('oSfx').addEventListener('change', () => sound.play('chopped'));
  for (const [id, k] of Object.entries(CHECKS)) $(id).addEventListener('change', e => { prefs[k] = e.target.checked; applyPrefs(); savePrefs(); if (k === 'big') resize(); });
  for (const [id, k] of Object.entries(SELECTS)) $(id).addEventListener('change', e => {
    prefs[k] = k === 'quality' ? e.target.value : +e.target.value; applyPrefs(); savePrefs();
    if (k === 'quality' && screen === 'title') location.reload();
  });
  let binding = null, bindWho = 0;
  function fillSettings() {
    for (const [id, k] of Object.entries(SLIDERS)) $(id).value = prefs[k];
    for (const [id, k] of Object.entries(CHECKS)) $(id).checked = prefs[k];
    for (const [id, k] of Object.entries(SELECTS)) $(id).value = String(prefs[k]);
    binding = null; $('bindNote').textContent = ''; fillBinds();
  }
  document.querySelectorAll('[data-who]').forEach(b => b.addEventListener('click', () => { bindWho = +b.dataset.who; binding = null; fillBinds(); }));
  function fillBinds() {
    document.querySelectorAll('[data-who]').forEach(b => b.setAttribute('aria-pressed', String(+b.dataset.who === bindWho)));
    const keys = prefs.keys[bindWho];
    $('bindList').replaceChildren(...Object.keys(keys).map(a => {
      const b = el('button', { className: binding === a ? 'wait' : '' }, ACTIONS[a], el('kbd', { textContent: binding === a ? '…' : keyLabel(keys[a]) }));
      b.onclick = () => { binding = a; $('bindNote').textContent = `Press a key for ${ACTIONS[a]}. Esc cancels.`; fillBinds(); };
      return b;
    }));
  }
  function finishBind(code) {
    const a = binding, keys = prefs.keys[bindWho]; binding = null;
    if (code === 'Escape') $('bindNote').textContent = '';
    else {
      let msg = `${ACTIONS[a]} is now ${keyLabel(code)}.`;
      prefs.keys.forEach((set, i) => { for (const o in set) if (set[o] === code && !(i === bindWho && o === a)) { set[o] = keys[a]; msg = `${keyLabel(code)} was ${ACTIONS[o]}${i !== bindWho ? ` for player ${i + 1}` : ''}, so they swapped.`; } });
      keys[a] = code; savePrefs(); $('bindNote').textContent = msg;
    }
    fillBinds();
  }
  click('bindReset', () => { Object.assign(prefs.keys[0], KEYS1); Object.assign(prefs.keys[1], KEYS2); binding = null; savePrefs(); fillBinds(); $('bindNote').textContent = 'Default keys restored.'; });
  $('settingsMenu').addEventListener('close', () => { binding = null; });
  $('settingsMenu').addEventListener('cancel', e => { if (binding) e.preventDefault(); });

  function navMove(dir) {
    const root = openDialog() ?? $(screen);
    if (!root) return;
    const items = [...root.querySelectorAll('button:not(:disabled), input, select, summary')].filter(b => b.getClientRects().length);
    if (!items.length) return;
    const i = items.indexOf(document.activeElement);
    items[(i + dir + items.length) % items.length].focus();
  }
  function onKey(e, a) {
    if (binding) { finishBind(e.code); return true; }
    const dlg = openDialog();
    if (e.nav) {
      if (e.code === 'Enter') { const f = document.activeElement; if (f && f !== body && f.click) f.click(); else if (screen === 'title' && !dlg) $('play').click(); return true; }
      if (e.code.startsWith('Arrow')) { navMove(e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1); return true; }
    }
    if (e.code === 'Escape' || (e.code === 'KeyP' && !a && screen === 'play')) {
      if (screen === 'play') { pause(); return true; }
      if (dlg?.id === 'pauseMenu') { resume(); return true; }
      if (dlg && e.pad) { dlg.close(); return true; }
      return false;
    }
    if (dlg) return false;
    if (e.code === 'KeyM' && !(a && screen === 'play')) { toggleMute(); return true; }
    if (screen === 'title' && (e.code === 'Enter' || e.code === 'Space') && (!document.activeElement || document.activeElement === body)) { $('play').click(); return true; }
    if (screen === 'title' && e.code.startsWith('Arrow')) { navMove(e.code === 'ArrowUp' || e.code === 'ArrowLeft' ? -1 : 1); return true; }
    return false;
  }

  // ------------------------------------------------------------ lifecycle
  lifecycle(() => { input.clear(); if (screen === 'play') { if (K && !K.over) pause(); else if (mode === 'online' && net.kind === 'live') endT = 99; } },
    () => { last = performance.now(); acc = 0; });

  body.classList.toggle('isTouch', touch);
  resize(); applyPrefs();
  if (quick || params.has('debug')) window.oc = { get K() { return K; }, get me() { return ctrl[0]; }, get ctrl() { return ctrl; }, get run() { return run; }, view, net, input, prefs, sound, T, FEEL, FX, startRun, attachAI, drive, finish: () => { if (K && !net.mirror) { K.t = Math.max(K.t, 0); K.finish(); } } };
  toTitle();
  requestAnimationFrame(frame);
  const joinCode = (params.get('join') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
  if (!quick || params.has('online')) progress.mount({
    hosts: [$('boardHost'), $('boardHost2')],
    boards: { ...Object.fromEntries(LEVELS.map((L, i) => [boardId(i), L.name])), 'live-v1': 'Online co-op' },
    describe,
    apply: () => { if (screen === 'title') refreshTitle(); publish(); },
    ready: client => { net.setClient(client); $('host').disabled = $('joinBtn').disabled = false; if ($('onlineMenu').open) $('onlineErr').textContent = ''; if (joinCode.length === 8 && screen === 'title') { history.replaceState(null, '', location.pathname); openOnline(joinCode); net.invite(joinCode); } },
  });
}
