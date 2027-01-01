import { createProgress, lifecycle, read, storage } from '../../progress.js';
import { T, RULES, MOVES } from './tuning.js';
import { loadModule, openGpu, fetchBytes, Duel, View3D } from './core.js';
import { Feed, BOARD, records, merge, clock, rank, rankable, toScore, fromScore, encode, standings, LESSONS, CAPTIONS, DEFAULT_KEYS, cleanPrefs, bindable, keyName, rebind } from './wire.js';
import { Hud, rivalRow } from './hud.js';

const $ = (id) => document.getElementById(id);
const q = new URLSearchParams(location.search);
const body = document.body;
const hud = new Hud();
const fixedSeed = /^\d{1,9}$/.test(q.get('seed') ?? '') ? +q.get('seed') : null;

if (q.has('trailer')) {
  import('./trailer.js').then((m) => m.start({ hud, q })).catch(fail);
} else {
  boot().catch(fail);
}

function fail(e) {
  console.warn('Golem Duel stopped:', e?.message ?? e);
  for (const id of ['menu', 'pause', 'result', 'settings', 'hud', 'touch', 'surface']) $(id).hidden = true;
  $('error-text').textContent = 'Golem Duel could not start in this browser. Check your connection and try again.';
  $('error').hidden = false;
  body.dataset.screen = 'error';
  $('reload').onclick = () => location.reload();
}

async function boot() {
  const [{ Audio }, { Input }, { Rivals }] = await Promise.all([import('./audio.js'), import('./input.js'), import('./live.js')]);
  const PREFS = 'golem-duel.prefs-v1';
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const prefs = cleanPrefs(read(PREFS), calm);
  const quick = q.has('quick'), demo = q.has('demo') || quick;
  const savePrefs = () => storage.set(PREFS, JSON.stringify(prefs));

  const progress = createProgress('golem-duel', records);
  const audio = new Audio(prefs, (p) => fetchBytes(p, { tries: 2 }));
  const feed = new Feed();
  let screen = 'menu', overlay = false, duel = null, view = null, module = null, link = null;
  let run = null, attempts = 0, acc = 0, last = performance.now(), shownAt = 0, linger = 0, binding = null, loading = null;

  const input = new Input($('surface'), { base: $('stick'), knob: $('knob'), roll: $('btn-roll'), strike: $('btn-strike') }, prefs, {
    key: onKey, restart: () => { if (screen === 'play') begin(run?.practice); }, pause: () => (screen === 'play' ? pause() : screen === 'paused' && !overlay ? resume() : null),
    confirm: () => { if (overlay) return; if (screen === 'menu') begin(false); else if (screen === 'paused') resume(); else if (screen === 'result') again(); },
    unlocked: () => { if (screen === 'play' && duel.n.state === 'playing') pause(); },
    mode: () => layout(),
  });
  input.touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;

  // ------------------------------------------------------------ screens
  function go(next) {
    screen = next; shownAt = performance.now();
    body.dataset.screen = next;
    $('menu').hidden = next !== 'menu';
    $('pause').hidden = next !== 'paused';
    $('result').hidden = next !== 'result';
    const playing = next === 'play';
    $('surface').hidden = !playing;
    hud.show(playing || next === 'paused');
    input.enable(playing);
    audio.pause(next === 'paused');
    layout();
    if (playing) { document.activeElement?.blur?.(); if (!demo) input.capture(); }
    else if (!input.touch) $({ paused: 'resume', result: 'again', menu: 'play' }[next]).focus({ preventScroll: true });
  }
  function layout() {
    body.classList.toggle('touch', input.touch);
    $('touch').hidden = !(input.touch && screen === 'play');
    hud.keys = input.touch ? { roll: 'Roll', strike: 'Strike' } : { roll: keyName(prefs.keys.roll), strike: 'Click' };
    hud.was.hint = undefined;
    drawKeys();
  }
  function drawKeys() {
    const k = prefs.keys, K = (...c) => c.map((x) => `<kbd>${x}</kbd>`).join(' ');
    const rows = input.touch ? [[K('Left thumb'), 'Move'], [K('Right drag'), 'Look'], [K('Roll'), 'Dodge'], [K('Strike'), 'Attack']]
      : [[K([k.ahead, k.left, k.back, k.right].map(keyName).join('')), 'Move'], [K('Mouse'), 'Look'], [K(keyName(k.roll)), 'Roll'], [K('Click'), 'Strike'], [K(keyName(k.restart)), 'Restart'], [K('Esc'), 'Pause']];
    $('keys').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
  }
  function drawMenu() {
    const d = progress.data;
    $('record').textContent = d.wins || d.furthest ? records.describe(d) : '';
    $('practice').hidden = !(d.furthest >= 50);
    $('live-toggle').checked = prefs.live;
    duel?.tell(`best ${d.bestMs}`);
  }
  function applyPrefs() {
    body.classList.toggle('calm', prefs.shake === 0 && calm);
    body.classList.toggle('big', prefs.big);
    audio.apply();
    if (duel) {
      duel.tell(`shake ${prefs.shake}`, `flash ${prefs.flash}`, `lock ${+prefs.lock}`, `hints ${+prefs.hints}`, `touch ${+input.touch}`);
      if (run && !run.done && prefs.speed < 1) run.assisted = true;
    }
    if (link) { if (!prefs.live) link.stop(); else if (screen === 'play') link.start(); }
    drawRivals();
    layout();
  }

  // ------------------------------------------------------------ flow
  const aspect = () => `aspect ${(innerWidth / Math.max(1, innerHeight)).toFixed(3)}`;
  function begin(practice = false) {
    if (!view) return;
    clearTimeout(linger);
    attempts++;
    const assisted = practice || prefs.assist || prefs.speed < 1;
    run = { id: attempts, practice, assisted, done: false };
    const cmds = [`assist ${+prefs.assist}`, `best ${progress.data.bestMs}`, `auto ${+demo}`, 'begin'];
    if (practice) cmds.push(`fury ${RULES.phaseTwo}`);
    // ?quick=1 shortens duels for automated runs: a win, then a loss, in turn.
    if (quick) cmds.push('place 0 3 0 -2 0.3', 'force 0', ...(attempts % 2 ? [`health ${RULES.phaseTwo + 20}`] : ['auto 0', 'pips 1']));
    body.dataset.runs = attempts;
    duel.tell(...cmds);
    feed.reset(); view.reset?.();
    progress.start(BOARD);
    if (prefs.live && link) link.start();
    acc = 0;
    go('play');
    hud.update(duel.n);
    drawRivals();
  }
  function again() { if (performance.now() - shownAt > T.retryGuardMs) begin(run?.practice); }
  function pause() {
    if (screen !== 'play') return;
    if (duel.n.state !== 'playing') { input.clear(); return; }
    link?.stop();
    go('paused');
  }
  function resume() {
    if (screen !== 'paused') return;
    last = performance.now(); acc = 0;
    if (prefs.live) link?.start();
    go('play');
  }
  function toMenu() {
    clearTimeout(linger);
    link?.stop();
    run = null;
    duel.tell('menu', 'auto 0', aspect());
    feed.reset(); view.reset?.();
    progress.menu();
    drawMenu();
    go('menu');
  }
  function finish(n) {
    run.done = true;
    const won = n.state === 'won', before = progress.data;
    run.result = { won, ms: n.ms, hits: n.hits_taken, perfects: n.perfects, health: n.health, by: n.killed_by, best: before.bestMs };
    link?.send(n, run.id, run.assisted, true);
    if (run.assisted || demo) progress.finish(null);
    else progress.finish(won && rankable(n.ms) ? toScore(n.ms) : null, merge(before, run.result));
    linger = setTimeout(() => link?.stop(), T.lingerAfterEndMs);
  }
  function showResult() {
    const r = run.result;
    $('result').classList.toggle('lost', !r.won);
    $('result').dataset.outcome = r.won ? 'won' : 'lost';
    $('result-eyebrow').textContent = run.practice ? 'Practice · Phase II' : r.won ? 'Orrum has fallen' : 'The warden endures';
    $('result-title').textContent = r.won ? 'Victory' : 'Defeated';
    $('lesson').textContent = r.won ? '' : LESSONS[r.by] ?? '';
    $('rank').hidden = !r.won;
    $('rank').innerHTML = r.won ? `<span>${rank(r.hits, r.ms)}</span>` : '';
    $('stat-a-l').textContent = r.won ? 'Time' : 'Warden worn down';
    $('stat-b').textContent = r.hits;
    $('stat-c').textContent = r.perfects;
    const left = Math.round((1 - r.health / RULES.health) * 100);
    $('verdict').textContent = run.assisted || demo ? 'Practice run · not ranked'
      : r.won ? (!r.best ? 'Your first victory' : r.ms < r.best ? `New best · ${((r.best - r.ms) / 1000).toFixed(1)}s faster` : `Best ${clock(r.best)}`)
      : r.health <= RULES.phaseTwo ? 'You reached the second phase. Practise it from the menu.' : '';
    const from = performance.now(), mine = run;
    const count = (now) => {
      if (run !== mine) return;
      const k = calm ? 1 : Math.max(0, Math.min(1, (now - from) / T.countUpMs)), e = 1 - (1 - k) ** 3;
      $('stat-a').textContent = r.won ? clock(r.ms * e) : `${Math.round(left * e)}%`;
      if (k < 1) requestAnimationFrame(count);
    };
    count(from);
    progress.menu();
    go('result');
    drawRivals();
  }

  // ------------------------------------------------------------ live
  function drawRivals() {
    const list = link && prefs.live ? link.list() : [];
    hud.showRivals(link && prefs.live ? link.status : 'off', list);
    const ol = $('result-rivals');
    if (screen === 'result') {
      ol.hidden = !list.length;
      if (list.length) ol.replaceChildren(...standings([...list, { seat: 0, me: true, name: 'You', state: encode(duel.n, run.id, run.assisted) }]).map((r) => rivalRow(r)));
    }
  }
  function told(what, r) {
    const text = what === 'won' ? `${r.name} felled the warden in ${clock(r.state.t)}` : what === 'lost' ? `${r.name} has fallen` : `${r.name} enraged the warden`;
    hud.toast(text, what);
  }

  // ------------------------------------------------------------ events
  const buzz = (ms) => { if (prefs.buzz && input.touch) try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };
  function onEvent(e) {
    view.event?.(e);
    if (screen !== 'play') return;
    switch (e.kind) {
      case 'hit': buzz(T.buzzHitMs); break;
      case 'heavy': case 'riposte': buzz(T.buzzHeavyMs); break;
      case 'hurt': buzz(T.buzzHurtMs); break;
      case 'slam': case 'quake': case 'leap': buzz(T.buzzSlamMs); break;
      case 'windup': if (prefs.captions) hud.say(`⚠ ${CAPTIONS[MOVES[e.n]]}`); break;
      case 'perfect': if (prefs.captions) hud.say('✦ Perfect dodge'); break;
      case 'roar': if (prefs.captions) hud.say('The warden roars'); break;
      case 'shift': if (quick) duel.tell('fury 60', 'force 0'); break;
    }
  }

  function step(now) {
    const heard = screen === 'play' && !demo ? duel.step(...input.sample(now)) : duel.step();
    audio.hear(heard);
  }
  function advance(now, count) {
    for (let i = 0; i < count; i++) step(now);
    if (!count) return;
    const n = duel.read();
    for (const e of feed.take(n.feed)) onEvent(e);
    if (run && !run.done && (n.state === 'won' || n.state === 'lost')) finish(n);
    if (run?.done && screen === 'play' && n.panel) showResult();
  }
  let rivalsAt = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const ms = now - last; last = now;
    if (!view) return;
    try {
      input.pollPad();
      if (screen !== 'paused' && !(overlay && screen !== 'menu')) {
        const rate = screen === 'play' ? prefs.speed : 1;
        acc = Math.min(acc + Math.min(ms, T.maxFrameMs) / 1000 * T.stepHz * rate, T.maxCatchUpSteps);
        const count = Math.floor(acc); acc -= count;
        advance(now, count);
      }
      if (run && link) {
        link.send(duel.n, run.id, run.assisted);
        if (now - rivalsAt > 1000) { rivalsAt = now; drawRivals(); }
      }
      hud.update(duel.n);
      if (screen !== 'paused' || view.dirty) { view.dirty = false; view.frame(screen === 'paused' ? 1 : acc, ms); }
    } catch (e) {
      if (view?.kind === '3d') fallback(e); else { view = null; fail(e); }
    }
  }

  // ------------------------------------------------------------ loading
  const seed = fixedSeed ?? (Date.now() % 100000);
  function freshCanvas() {
    const old = $('game'), c = old.cloneNode(false);
    old.replaceWith(c);
    return c;
  }
  async function openFlat() {
    const { ViewFlat } = await import('./flat.js');
    duel = new Duel(module, { seed, level: 0 });
    return new ViewFlat(duel, freshCanvas(), prefs);
  }
  async function open3D(level, software, adaptive) {
    const gpu = await openGpu({ software });
    if (!gpu) return null;
    duel = new Duel(module, { seed, level });
    duel.tell(aspect());
    const v = await View3D.open(duel, gpu, freshCanvas(), { adaptive, onLost: (e) => fallback(e) });
    loading = v;
    try {
      await v.warm((k) => { $('load').style.width = `${10 + k * 85}%`; });
      return v;
    } catch (e) { v.close(); throw e; }
    finally { loading = null; }
  }
  function ready(v, note = '') {
    view = v;
    clearTimeout(skipT);
    $('skip').hidden = true;
    duel.tell(aspect());
    audio.attach(duel.game.sounds);
    body.dataset.view = v.kind;
    body.classList.add('drawn');
    $('view-note').textContent = note;
    $('play').disabled = false; $('practice').disabled = false;
    $('play-label').textContent = 'Enter the ring';
    $('load').style.width = '0';
    applyPrefs(); drawMenu();
    if (!input.touch && screen === 'menu' && !overlay) $('play').focus({ preventScroll: true });
  }
  let skipT = 0, skipped = false;
  async function load() {
    module = await loadModule();
    $('load').style.width = '10%';
    const want = q.get('view') ?? prefs.view;
    if (want === 'flat') return ready(await openFlat());
    skipT = setTimeout(() => { $('skip').hidden = false; }, T.skipLoadAfterMs);
    let v = null, note = '';
    const level = want === 'low' ? 0 : want === 'high' ? 2 : 1;
    try { v = await open3D(level, want === 'soft', want === 'auto'); }
    catch (e) {
      if (!skipped && e?.memory && level > 0) { try { v = await open3D(0, false, false); } catch { v = null; } }
      if (!v) note = skipped ? '' : 'The 3D arena could not load, so this is the painted view.';
    }
    if (skipped) { v?.close(); return; }
    if (!v && !note) note = 'Painted view: this browser has no WebGPU for the 3D arena.';
    ready(v ?? await openFlat(), note);
  }
  $('skip').onclick = async () => {
    skipped = true; $('skip').hidden = true;
    loading?.close();
    try { ready(await openFlat()); } catch (e) { fail(e); }
  };
  async function fallback(e) {
    if (view?.kind !== '3d') return;
    console.warn('3D view lost:', e?.message);
    const old = view; view = null;
    old.close();
    clearTimeout(linger); link?.stop(); run = null; progress.menu();
    body.classList.remove('drawn');
    $('play').disabled = true; $('play-label').textContent = 'Waking the warden…';
    go('menu');
    try { ready(await openFlat(), 'The graphics device stopped, so this is the painted view.'); hud.toast('Switched to the painted view'); }
    catch (err) { fail(err); }
  }

  // ------------------------------------------------------------ settings
  const BINDS = { ahead: 'Forward', back: 'Back', left: 'Left', right: 'Right', roll: 'Roll', strike: 'Strike', restart: 'Restart' };
  function buildSettings() {
    const root = $('settings-body'); root.replaceChildren();
    const head = (t) => { const h = document.createElement('h3'); h.textContent = t; root.append(h); };
    const set = (k, v) => { prefs[k] = v; savePrefs(); applyPrefs(); $('live-toggle').checked = prefs.live; };
    const opt = (k, label, ctl, small) => {
      const l = document.createElement('label'); l.className = 'opt';
      const s = document.createElement('span'); s.textContent = label;
      if (small) { const m = document.createElement('small'); m.textContent = small; s.append(m); }
      ctl.id = `opt-${k}`; l.append(s, ctl); root.append(l);
    };
    const range = (k, label, lo = 0, hi = 1, st = 0.05, small) => { const i = document.createElement('input'); Object.assign(i, { type: 'range', min: lo, max: hi, step: st, value: prefs[k] }); i.oninput = () => set(k, +i.value); opt(k, label, i, small); };
    const check = (k, label, small) => { const i = document.createElement('input'); i.type = 'checkbox'; i.checked = prefs[k]; i.onchange = () => { set(k, i.checked); audio.tick(i.checked); }; opt(k, label, i, small); };
    head('Sound');
    check('muted', 'Mute all'); range('music', 'Music'); range('sfx', 'Effects'); check('captions', 'Captions', 'Name each attack as it begins');
    head('Picture');
    range('shake', 'Screen shake'); range('flash', 'Flashes'); check('big', 'Larger text');
    const sel = document.createElement('select');
    for (const [v, t] of [['auto', 'Automatic'], ['high', 'High'], ['low', 'Low'], ['flat', 'Painted (2D)']]) sel.add(new Option(t, v, false, prefs.view === v));
    sel.onchange = () => set('view', sel.value);
    opt('view', 'Graphics', sel, 'Applies after reloading');
    head('Controls');
    range('look', 'Look sensitivity', 0.3, 2.5, 0.1); check('invert', 'Invert vertical look');
    check('lock', 'Camera follows the warden'); check('hold', 'Hold to keep striking'); check('buzz', 'Vibration');
    head('Help');
    check('hints', 'Hints');
    check('assist', 'Gentler warden', 'Slower attacks, longer openings. Unranked. Applies next duel.');
    range('speed', 'Game speed', 0.6, 1, 0.05, 'Below full speed is unranked');
    check('live', 'Show live rivals');
    head('Keys');
    const grid = document.createElement('div'); grid.className = 'binds';
    for (const [a, label] of Object.entries(BINDS)) {
      const b = document.createElement('button'); b.type = 'button'; b.dataset.bind = a;
      b.innerHTML = `<span>${label}</span><kbd>${keyName(prefs.keys[a])}</kbd>`;
      b.onclick = () => { grid.querySelector('.wait')?.classList.remove('wait'); binding = a; b.classList.add('wait'); b.lastChild.textContent = '…'; };
      grid.append(b);
    }
    const reset = document.createElement('button'); reset.type = 'button'; reset.textContent = 'Reset keys';
    reset.onclick = () => { binding = null; set('keys', { ...DEFAULT_KEYS }); buildSettings(); };
    grid.append(reset); root.append(grid);
    const note = document.createElement('p'); note.className = 'note';
    note.textContent = 'Arrows, left click, Q and E always work. Esc or P pauses, M mutes. Gamepads: A roll, X or RB strike, Start pause.';
    root.append(note);
  }
  let opener = null;
  function openSettings(e) { opener = e?.currentTarget; buildSettings(); overlay = true; $('settings').hidden = false; body.dataset.overlay = 'settings'; $('close-settings').focus({ preventScroll: true }); }
  function closeSettings() { binding = null; overlay = false; $('settings').hidden = true; delete body.dataset.overlay; opener?.focus?.({ preventScroll: true }); }

  function onKey(e) {
    if (binding) {
      if (bindable(e.code)) { prefs.keys = rebind(prefs.keys, binding, e.code); savePrefs(); layout(); }
      const a = binding; binding = null;
      const top = $('settings-body').scrollTop; buildSettings(); $('settings-body').scrollTop = top;
      document.querySelector(`[data-bind="${a}"]`)?.focus();
      return true;
    }
    if (document.querySelector('dialog[open]')) return false;
    if (overlay) { if (e.code === 'Escape') { closeSettings(); return true; } return false; }
    if (e.repeat && e.code !== 'Tab') return screen === 'play' && !!input.action(e.code);
    if (e.code === 'KeyM') { prefs.muted = !prefs.muted; savePrefs(); audio.apply(); hud.toast(prefs.muted ? 'Sound off' : 'Sound on'); return true; }
    if (screen === 'play' && (e.code === 'Escape' || e.code === 'KeyP')) { pause(); return true; }
    if (screen === 'paused') {
      if (e.code === 'Escape' || e.code === 'KeyP') { if (performance.now() - shownAt > 300) resume(); return true; }
      if (e.code === prefs.keys.restart) { begin(run?.practice); return true; }
    }
    if (screen === 'result' && (e.code === prefs.keys.restart || (e.code === prefs.keys.roll && e.target.tagName !== 'BUTTON'))) { again(); return true; }
    if (screen === 'result' && e.code === prefs.keys.roll && e.target.id === 'again') { again(); return true; }
    if (screen === 'menu' && e.code === 'Enter' && !['BUTTON', 'A', 'INPUT'].includes(e.target.tagName)) { begin(false); return true; }
    return false;
  }

  const click = (id, fn, up = true) => $(id).addEventListener('click', (e) => { audio.tick(up); fn(e); });
  click('play', () => begin(false));
  click('practice', () => begin(true));
  click('again', again);
  click('resume', resume);
  click('restart', () => begin(run?.practice));
  click('quit', toMenu, false);
  click('to-menu', toMenu, false);
  click('btn-pause', pause, false);
  // Browsers may withhold the click that follows a drag; answer the touch itself.
  $('btn-pause').addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && screen === 'play') { audio.tick(false); pause(); } });
  click('open-settings', openSettings);
  click('pause-settings', openSettings);
  click('close-settings', closeSettings, false);
  $('live-toggle').onchange = (e) => { prefs.live = e.target.checked; savePrefs(); applyPrefs(); };

  addEventListener('resize', () => { if (view) { duel.tell(aspect()); view.dirty = true; } });
  lifecycle(() => { input.clear(); if (screen === 'play') pause(); link?.stop(); }, () => { last = performance.now(); acc = 0; });

  $('practice').disabled = true;
  applyPrefs(); drawMenu(); go('menu');
  requestAnimationFrame(frame);
  progress.mount({
    hosts: [$('host-a'), $('host-b')],
    boards: { [BOARD]: 'Fastest kill' },
    formatScore: (s) => clock(fromScore(s)),
    describe: records.describe,
    apply: () => drawMenu(),
    ready(client) {
      link = new Rivals(client, { change: drawRivals, tell: told });
      if (screen === 'play' && prefs.live) link.start();
    },
  });
  if (q.has('test')) window.__duel = { get n() { return duel?.n; }, get screen() { return screen; }, tell: (...c) => duel.tell(...c), skip: (k) => { for (let i = 0; i < k; i += 6) advance(performance.now(), 6); } };
  await load();
}
