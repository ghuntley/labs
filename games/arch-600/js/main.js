import { View } from './view.js';
import { Sound } from './audio.js';
import { bind } from './input.js';
import { live } from './live.js';
import { tuning } from './tuning.js';
import { STEP, IMPACT_TIME, ROPE_BARS, isRoped, race, tick, pose, input, clearInput, chalkQueued,
  timing, result, clock, clamp, limbs } from './race.js';

const $ = id => document.getElementById(id);
const number = n => Math.round(n * 1000);
function read(key, max) {
  try {
    const n = Number(localStorage.getItem(`labs.arch-600.${key}`));
    if (Number.isInteger(n) && n >= 0 && n <= max) return n;
  } catch { /* Private sessions keep memory-only bests. */ }
  return 0;
}
function store(key, n) {
  try { localStorage.setItem(`labs.arch-600.${key}`, n); } catch { /* optional */ }
}
const feedback = {
  100: '100 · Into the gorge', 300: 'That’s middle! · 300', 500: '500 · Last push', 600: '600 · Made it!',
  impact: 'Wipeout!', ropeCatch: 'Rope catch!', ropeOff: 'Rope off · Free solo!',
  chalk: 'Shake it out', fresh: 'Fresh grip', perfect: 'Perfect!', dyno2: 'Dyno ×2', dyno3: 'Dyno ×3',
};

// Don't tell a player to kick again while they're still holding that leg.
// Give every new stroke a chance to connect before coaching the recovery.
export function recoveryHint(r) {
  if (!r.started || r.finished || r.fall || r.move || r.chalk || r.handoff) return '';
  const { enabled, stallSec, legacyDelaySec } = tuning.recoveryCue;
  const [arm, leg] = r.next ? 'WO' : 'QP';
  if (!enabled) return r.held > legacyDelaySec ? `Kick ${leg} again on the forward swing` : '';
  if (Math.min(r.held, r.time - r.lastPushSec) < stallSec) return '';
  if (r.keys[limbs[1 - r.next]]) return `Switch to ${arm} + ${leg}`;
  if (!r.keys[limbs[r.next]]) return `Hold ${arm} + ${leg} together`;
  if (r.keys[limbs[3 - r.next]]) return `Hold ${arm} · Release ${leg}`;
  if (r.keys[limbs[2 + r.next]]) return `Hold ${arm} · Switch legs to ${leg}`;
  return `Hold ${arm} · Kick ${leg} ${r.omega > 0 ? 'now' : 'on the upswing'}`;
}

export function start(pending) {
  const trailer = document.body.dataset.screen === 'trailer';
  const view = new View($('scene'), trailer);
  if (trailer) return import('./trailer.js').then(({ director }) => director(view));
  const sound = new Sound(pending?.context);
  let resized = false, lost = false;
  const motionPref = matchMedia('(prefers-reduced-motion: reduce)');
  let alwaysReduce = !!read('reduceMotion', 1), reduced;
  let screen = 'title', camera = 'drone', r = race(), world, client, unwatch, tornDown = false;
  let publish = false, submission, board = 'time-v3', boardGen = 0, scores = [];
  let best = Math.max(read('bars-v2', 600), read('bars-v3', 600)), fastest = read('ms-v3', 86400000);
  let last = 0, accum = 0, now = 0, down = 0, look = false, apex = -10, ending = 0;
  let until = 0, priority = 0, rank = 1, field = 1;
  const playing = () => screen === 'hud' && !r.finished;
  const releasePads = bind(() => playing() && !r.fall, name => {
    sound.unlock();
    if (name === 'look') look = true;
    else input(r, name);
  }, name => {
    if (name === 'look') look = false;
    else input(r, name, false);
  });
  const change = to => {
    document.activeElement?.blur();
    $(screen).hidden = true;
    $(to).hidden = false;
    document.body.dataset.screen = screen = to;
    last = 0;
  };
  function reset() {
    releasePads();
    clearInput(r);
    look = false;
  }
  function release() {
    reset();
    world?.leave();
    sound.sleep();
  }
  function menu() {
    submission = null;
    release(); r = race(); change('title');
    $('personal').hidden = false;
    $('personal').textContent = best ? `Personal best · ${fastest ? clock(fastest) : `bar ${best}`}` : `Safety rope · First ${ROPE_BARS} bars`;
  }
  function resume() {
    if (document.hidden || lost) return;
    change('hud');
    sound.unlock();
    updateHUD([], []);
    world?.play();
  }
  function play() {
    if (document.hidden || lost) return;
    if (screen === 'hud') {
      if (r.finished || (r.fall && !r.fall.roped)) complete();
      else release();
    }
    r = race(); camera = 'drone';
    $('pause').disabled = $('camera').disabled = false;
    rank = field = 1; accum = down = ending = until = priority = 0; apex = -10;
    $('call').hidden = true;
    submission = publish && crypto.randomUUID ? crypto.randomUUID() : null;
    resume();
  }
  function pause() {
    if (!playing()) return;
    release();
    $('bank').hidden = !!r.fall;
    $('pauseInfo').textContent = `Bar ${r.bar} / 600   ·   ${clock(number(r.elapsed))}`;
    change('paused');
  }
  function complete() {
    if (screen !== 'paused' && screen !== 'hud') return;
    const runId = submission;
    release(); change('result');
    const ms = number(r.elapsed);
    best = Math.max(best, r.bar, read('bars-v3', 600)); store('bars-v3', best);
    if (r.finished) {
      fastest = Math.min(ms, fastest || Infinity, read('ms-v3', 86400000) || Infinity);
      store('ms-v3', fastest);
    }
    $('finish').textContent = r.finished ? clock(ms) : `Bar ${r.bar} / 600`;
    $('runInfo').textContent = r.finished ? `600 bars · ${field > 1 ? `Place ${rank} of ${field}` : 'Across the gorge'}` :
      r.fall ? `Wipeout · ${r.fall.reason}` : 'Run ended';
    $('splits').replaceChildren(...[`${r.dynos} dynos`, `×${r.best} chain`, r.finished ? '600 bars' : clock(ms)].map(stat => {
      const span = document.createElement('span'); span.textContent = stat; return span;
    }));
    const receipt = $('receipt');
    receipt.textContent = `Personal best: ${fastest ? clock(fastest) : `bar ${best}`}`;
    if (!r.bar) { receipt.textContent = 'Hold Q + P to reach. Switch to W + O when you catch the bar.'; return; }
    if (!runId) return;
    if (!client?.playerId || !navigator.onLine) { receipt.textContent = 'Offline · not submitted'; return; }
    receipt.textContent = 'Sending result…';
    Promise.all(result(r).map(({ board, ...data }) => client.board(board).submit({ runId, ...data })))
      .then(() => { if (submission === runId) receipt.textContent = 'Result submitted'; })
      .catch(() => { if (submission === runId) receipt.textContent = 'Submission unconfirmed'; });
  }
  function syncMotion() {
    reduced = alwaysReduce || motionPref.matches;
    document.body.dataset.motion = reduced ? 'reduced' : 'full';
    $('motion').setAttribute('aria-pressed', String(alwaysReduce));
    $('motion').textContent = alwaysReduce ? 'Motion low' : 'Motion auto';
    if (reduced) $('bar').getAnimations?.().forEach(animation => animation.cancel());
  }
  motionPref.addEventListener('change', syncMotion);
  syncMotion();
  function audio(enabled) {
    sound.enabled = enabled;
    $('sound').setAttribute('aria-pressed', String(enabled));
    $('sound').firstElementChild.firstElementChild.setAttribute('href', enabled ? '#volume' : '#mute');
    $('effects').textContent = `Sound ${enabled ? 'on' : 'off'}`;
  }
  function toggle() {
    audio(!sound.enabled); store('mute', +!sound.enabled);
    if (sound.enabled) { sound.unlock(); sound.hit('grab'); } else sound.sleep();
  }
  function watch(key) {
    unwatch?.();
    const gen = ++boardGen;
    board = key; scores = [];
    const speed = key === 'time-v3';
    $('fast').setAttribute('aria-pressed', String(speed)); $('far').setAttribute('aria-pressed', String(!speed));
    $('rows').replaceChildren();
    $('status').textContent = client ? 'Fetching records…' : 'Offline · play solo';
    if (!client) return;
    unwatch = client.board(key).watch({ period: 'all-time', limit: 8 }, ({ rows, me }) => {
      if (gen !== boardGen) return;
      scores = rows;
      $('rows').replaceChildren(...rows.map(row => {
        const li = document.createElement('li'), b = document.createElement('b');
        li.textContent = `${row.rank}.   ${row.name}`;
        b.textContent = speed ? clock(86400000 - row.score) : `Bar ${row.score}`;
        li.append(b); return li;
      }));
      $('status').textContent = rows.length ? (me ? `Your rank: ${me.rank}` : 'No personal entry yet') : 'No entries yet';
    }, () => { if (gen === boardGen) stale(); });
  }
  function stale() { $('status').textContent = scores.length ? 'Offline · last known results' : 'Records unavailable · play solo'; }
  function show(dialog) {
    if (dialog.showModal) return dialog.showModal();
    // iOS 15.0–15.3 has WebGL 2 but no native modal dialog.
    $(screen).hidden = true;
    dialog.setAttribute('open', '');
  }
  function openBoard() { show($('boards')); watch(board); }
  $('boards').onclose = () => { boardGen++; unwatch?.(); };
  const guide = () => show($('help'));
  for (const [key, handler] of Object.entries({ play, pause, resume, restart: play, again: play, quit: menu, home: menu,
    sound: toggle, effects: toggle, guide, how: guide, leaders: openBoard, board: openBoard, bank: complete,
    fast: () => watch('time-v3'), far: () => watch('bars-v3'),
    motion: () => { alwaysReduce = !alwaysReduce; store('reduceMotion', +alwaysReduce); syncMotion(); },
    publish: () => {
      publish = !publish;
      $('publish').setAttribute('aria-pressed', String(publish));
      $('publish').textContent = `Publish new runs: ${publish ? 'On' : 'Off'}`;
    },
    camera: () => { if (playing()) camera = camera === 'pov' ? 'drone' : 'pov'; },
  })) $(key).onclick = handler;
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.querySelector('.close').onclick = () => {
      if (dialog.close) return dialog.close();
      dialog.removeAttribute('open');
      $(screen).hidden = false;
      dialog.onclose?.();
    };
  }

  function updateHUD(peers, tags) {
    const { next, fall } = r, beat = timing(r);
    const risk = Math.min(...r.grip) < 30;
    const hud = $('hud');
    const roped = isRoped(r.bar);
    const state = r.finished ? 'finished' : fall?.impact ? 'impact' : fall?.roped ? 'rescue' : fall ? 'fall' :
      r.chalk ? 'chalk' : r.move ? 'reach' : 'swing';
    Object.assign(hud.dataset, { camera, next, state, roped, drop: Math.round(fall?.drop ?? 0), peers: peers.length,
      ready: beat.ready, perfect: beat.perfect, left: Math.round(r.grip[0]), right: Math.round(r.grip[1]) });
    hud.classList.toggle('critical', risk && !fall);
    $('bar').textContent = r.bar;
    $('safety').textContent = roped ? `Safety rope · 0–${ROPE_BARS}` : 'Free solo';
    $('phase').textContent = r.bar < 300 ? 'Ascent' : r.bar === 300 ? 'Middle' : r.finished ? 'Finish' : 'Descent';
    $('timer').textContent = clock(number(r.elapsed));
    $('trackFill').style.width = $('marker').style.left = `${r.bar / 6}%`;
    const count = world?.count || 0;
    if (!r.finished) {
      rank = 1 + peers.filter(peer => peer.bar > r.bar).length;
      field = Math.max(count, 1);
    }
    $('position').textContent = `${rank}/${field}`;
    $('online').textContent = count ? 'Live' : 'Solo';
    for (const [i, tag] of tags.entries()) {
      const { x, y, z } = tag.point;
      const label = $('labels').children[i];
      label.hidden = z > 1 || z < -1 || Math.abs(x) > 1 || Math.abs(y) > 1;
      label.textContent = `${tag.name} · ${tag.bar}${tag.drop ? ` ↓ ${Math.round(tag.drop)} m` : ''}`;
      label.style.transform = `translate(${(x + 1) * view.w / 2}px, ${(1 - y) * view.h / 2}px) translate(-50%,-100%)`;
      const dot = $('dots').children[i];
      dot.style.left = `${tag.bar / 6}%`;
      dot.classList.toggle('falling', tag.drop > 0);
    }
    for (let i = 0; i < 7; i++) {
      if (i >= tags.length) $('labels').children[i].hidden = true;
      $('dots').children[i].hidden = i >= tags.length;
    }
    const queued = chalkQueued(r);
    if (queued !== $('chalk').classList.contains('queued')) {
      $('chalk').classList.toggle('queued', queued);
      $('chalk').setAttribute('aria-label', queued ? 'Chalk queued' : 'Chalk free hand');
      $('chalkLabel').textContent = queued ? 'Queued' : 'Chalk';
    }
    const pair = next ? 'wo' : 'qp';
    for (const key of limbs) $(key).classList.toggle('next', state === 'swing' && pair.includes(key));
    for (const h of [0, 1]) {
      const el = $(limbs[h]), g = Math.round(r.grip[h]);
      el.style.setProperty('--grip', g < 24 ? '#ff5a37' : 'var(--mint)');
      el.style.setProperty('--pct', `${g}%`);
      el.querySelector('strong').textContent = `${g}%`;
    }
    const back = !r.move && r.omega < 0;
    $('needle').style.left = `${clamp(beat.pos) * 100}%`;
    $('zone').style.left = `${beat.low * 100}%`;
    $('zone').style.width = `${(beat.high - beat.low) * 100}%`;
    if (!r.move) {
      $('sweet').style.left = `${beat.sweetLow * 100}%`;
      $('sweet').style.width = `${(beat.sweetHigh - beat.sweetLow) * 100}%`;
    }
    $('swing').classList.toggle('back', back || !!r.chalk);
    $('power').textContent = r.move ? `Dyno ×${r.move.count}` : r.chalk ? 'Chalking' :
      r.strain > .15 ? 'Untangle!' : `${next ? 'W + O' : 'Q + P'} · ${back ? 'Backswing' : 'Reach'}`;
    $('combo').hidden = r.combo < 2;
    // Two thresholds keep a gust from flashing on and off near its peak.
    const gust = $('gust');
    gust.hidden = !!fall || r.finished || Math.abs(r.wind) < (gust.hidden ? .5 : .32);
    if (!gust.hidden) gust.textContent = r.wind > 0 ? 'Wind gust →' : '← Wind gust';
    const tip = r.bar < 4 ? 'Hold the lit pair · Switch on catch' : r.bar < 7 ? 'Kick both legs for a dyno' :
      r.bar === ROPE_BARS ? 'Last roped bar' : '';
    $('prompt').textContent = r.finished || fall?.impact ? '' :
      fall?.roped ? `Safety rope · Back to Bar ${r.bar}` :
      fall ? `Freefall · ${Math.ceil(fall.depth - fall.drop)} m left · ${Math.round(fall.speed)} m/s` :
      r.chalk ? `${r.chalk.hand ? 'Right' : 'Left'} tape · ${Math.round(r.tape[r.chalk.hand])}%` :
      r.move ? `Keep ${next ? 'W' : 'Q'} extended · Bar ${r.bar + r.move.count}` :
      r.strain > .15 ? 'Release one arm' : r.grip[1 - next] < 30 ? 'Grip slipping · Reach now' :
      risk ? 'Low grip · Chalk the free hand' :
      recoveryHint(r) || tip;
    $('call').hidden = now >= until;
  }
  for (let i = 0; i < 7; i++) {
    $('labels').appendChild(document.createElement('div'));
    $('dots').appendChild(document.createElement('i'));
  }
  function events() {
    for (const event of r.events) {
      sound.hit(event, r.combo);
      if (event === 'grab') {
        $('combo').textContent = `Streak ×${r.combo}`;
        $('combo').classList.remove('milestone');
        if (!reduced) $('bar').animate([{ transform: 'scale(1.25)' }, { transform: 'scale(1)' }],
          { duration: tuning.catchCamera.counterPopSec * 1000, easing: 'ease-out' });
      }
      if (event === 'streak') $('combo').classList.add('milestone');
      if (event === 300) apex = now;
      if (event === 600) { ending = now; reset(); $('pause').disabled = true; }
      if (event === 'slip') {
        reset();
        if (!r.fall.roped) $('camera').disabled = $('pause').disabled = true;
      }
      const message = event === 'slip' ? r.fall.reason : feedback[event];
      if (!message || (event === 'chalk' && r.events.includes('grab'))) continue;
      const milestone = typeof event === 'number' || event === 'ropeOff';
      const important = milestone || event === 'impact' || event === 'slip' || event === 'ropeCatch';
      if (!important && priority && now < until) continue;
      // One floating badge at a time. Streaks and gusts have their own HUD slots.
      const life = milestone ? 1.78 : event === 'perfect' ? .5 : .69;
      const badge = document.createElement('span');
      badge.style.animationDuration = `${life}s`;
      badge.textContent = message;
      if (event === 'perfect' || event === 'ropeCatch' || event === 'ropeOff') badge.className = event;
      $('call').replaceChildren(badge);
      priority = important;
      until = now + life;
    }
    r.events.length = 0;
  }
  function frame(timestamp) {
    requestAnimationFrame(frame);
    if (document.hidden || lost || (screen !== 'title' && screen !== 'hud')) return;
    if (resized) { view.resize(); resized = false; }
    const elapsed = last ? (timestamp - last) / 1000 : 0;
    last = timestamp;
    // Keep short swings and rope arrests visible even on a slow frame. The
    // race clock still charges wall time lost to a stall.
    const limit = r.fall?.roped ? .1 : playing() && !r.fall ? .05 : .5;
    const dt = Math.min(limit, elapsed);
    now += dt;
    if (screen === 'title') { view.render(r, [], 'title', reduced ? 0 : now); return; }
    view.adapt(elapsed);
    if (elapsed > dt && playing() && r.started && (!r.fall || r.fall.roped)) r.elapsed += elapsed - dt;
    accum += dt;
    const wind = world?.windTime();
    while (accum >= STEP) {
      accum -= STEP;
      tick(r, wind === undefined ? undefined : wind - accum);
    }
    events();
    sound.update(r);
    const target = look ? 1 : !reduced && now - apex < .78 ? .72 : 0;
    down += (target - down) * (1 - Math.exp(-dt * 6));
    const peers = world?.peers(timestamp) || [];
    world?.send(pose(r));
    const intro = r.started || reduced ? 0 : clamp((.42 - r.time) * 3);
    // Age from the physics contact, not from the first render after it.
    const catchAge = !r.contact ? Infinity : r.finished ? now - ending : r.time - r.contact.timeSec;
    const tags = view.render(r, peers, camera, now, { down, intro, catchAge, reduced });
    updateHUD(peers, tags);
    if ((r.finished && now - ending > 2.15) || (r.fall?.impact && r.fall.after >= IMPACT_TIME)) complete();
  }
  function hide() { if (r.finished && screen === 'hud') complete(); else pause(); sound.sleep(); }
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); last = 0; });
  window.addEventListener('pagehide', e => {
    hide();
    if (!e.persisted) { tornDown = true; world?.close(); }
  });
  window.addEventListener('blur', reset);
  // The toolbar may change the visual viewport without a window resize.
  // Cap even the 100vh fallback and resize GL only just before a draw.
  function fit() {
    const height = Math.floor(window.visualViewport?.height || innerHeight);
    if (height > 0) document.documentElement.style.setProperty('--visible-height', `${height}px`);
    resized = true;
  }
  window.addEventListener('pageshow', () => { last = 0; fit(); });
  window.addEventListener('resize', fit);
  window.addEventListener('orientationchange', fit);
  window.visualViewport?.addEventListener('resize', fit);
  if (window.ResizeObserver) new ResizeObserver(() => { resized = true; }).observe($('scene'));
  $('scene').addEventListener('webglcontextlost', e => {
    e.preventDefault(); lost = true; pause();
    $('error').textContent = 'Restoring graphics… Reload if this persists.';
    $('error').hidden = false;
  });
  $('scene').addEventListener('webglcontextrestored', () => {
    lost = false; last = 0; fit(); $('error').hidden = true;
  });
  fit();
  audio(!read('mute', 1));
  if (pending && !document.hidden) play(); else menu();
  requestAnimationFrame(frame);
  // No API, credentials, IDB or storage are on the critical path to play.
  import('/sdk/labs.js').then(({ createLabs }) => {
    if (tornDown) return;
    client = createLabs({ game: 'arch-600' });
    world = live(client);
    client.onStatus(s => { if ($('boards').hasAttribute('open') && ['retrying', 'offline'].includes(s)) stale(); });
    if ($('boards').hasAttribute('open')) watch(board);
    if (playing()) world.play();
  }).catch(() => { if ($('boards').hasAttribute('open')) stale(); });
}
