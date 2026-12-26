import { controls } from './input.js';
import { tuning } from './tuning.js';

const $ = (id) => document.getElementById(id);
const audio = {},
  net = {};
const memory = {
  data: { bestScore: 0, longestShot: 0, bestStreak: 0, totalKills: 0 },
  checkpoint(data) {
    memory.data = data;
  },
};
let progress = memory,
  panel;
let game,
  running = false,
  paused = false,
  busy = false,
  last = 0,
  raf,
  publish,
  retries = 0;
let engine = import('./game.js').catch(() => null);
function screen(view) {
  document.body.dataset.screen = view;
  for (const id of ['title', 'paused', 'cinema', 'dead', 'hud']) $(id).hidden = id !== (view === 'play' ? 'hud' : view);
  $('tools').hidden = view !== 'title' && view !== 'paused';
  $('notice').hidden = true;
  audio.active?.(view !== 'title' && view !== 'paused');
}
function notice(msg) {
  $('notice').textContent = msg;
  $('notice').hidden = false;
}
function records(data) {
  $('best').textContent = data.bestScore.toLocaleString();
  $('longest').textContent = data.longestShot + ' m';
  $('bestStreak').textContent = data.bestStreak;
}
function mute() {
  if (!audio.toggle) return notice('Sound unavailable');
  audio.unlock();
  const muted = audio.toggle();
  $('mute').setAttribute('aria-pressed', String(muted));
  $('mute').setAttribute('aria-label', muted ? 'Enable sound' : 'Mute');
  $('mute')
    .querySelector('use')
    .setAttribute('href', muted ? '#silent' : '#speaker');
  if (running && !paused) game.prompt(muted ? 'Sound off' : 'Sound on');
}
// DOM input and rAF timestamps share a time origin. Use the same cap for
// both so a stalled tab can't advance the trigger past the simulation.
const elapsedSec = (nowMs) => Math.max(0, Math.min(tuning.maxStepSec, (nowMs - last) / 1000));
function command(key, atMs = performance.now()) {
  if (key === 'mute') return mute();
  if (!running) return;
  if (key === 'pause' && (paused || !game.movie)) return pause();
  if (!paused) {
    audio.unlock?.();
    game.action(key, elapsedSec(atMs));
  }
}
const input = controls(command, () => audio.unlock?.());
function pause() {
  if (!running) return;
  paused = !paused;
  game.clearInput();
  if (paused) {
    screen('paused');
    net.leave?.();
    game.save();
  } else {
    last = performance.now();
    screen(game.view);
    audio.unlock?.();
    net.play?.();
  }
}
function lifeStart() {
  try {
    const score = panel?.begin('score-v1'),
      long = panel?.begin('longest-shot-v1'),
      streak = panel?.begin('streak-v1');
    publish = (p) => {
      score?.(p.score);
      long?.(p.longest);
      streak?.(p.streak);
    };
  } catch {
    publish = null;
  }
}
function lifeEnd(p) {
  const send = publish;
  publish = null;
  send?.(p);
}
function quit() {
  running = paused = false;
  cancelAnimationFrame(raf);
  game.clearInput();
  net.leave?.();
  game.save();
  lifeEnd(game.player);
  records(game.record);
  screen('title');
  progress.menu?.();
}
function frame(now) {
  if (!running) return;
  const dt = elapsedSec(now);
  last = now;
  try {
    if (!paused && !document.hidden) game.update(dt);
    raf = requestAnimationFrame(frame);
  } catch {
    fail(false);
  }
}
function fail(download) {
  running = paused = false;
  cancelAnimationFrame(raf);
  publish = null;
  game?.clearInput();
  net.leave?.();
  screen('title');
  progress.menu?.();
  if (download) {
    notice('Game download interrupted. Check your connection, then retry.');
    if (++retries > 1) {
      $('play').querySelector('span').textContent = 'Reload';
      $('play').onclick = () => location.reload();
    }
  } else notice('Could not start 3D. Check WebGL 2 or free up memory, then tap Play to retry.');
  const old = game;
  game = null;
  old?.dispose();
}
export async function play() {
  if (busy || running) return;
  busy = true;
  const btn = $('play'),
    label = btn.querySelector('span');
  label.textContent = 'Deploying…';
  btn.setAttribute('aria-busy', 'true');
  $('title').inert = true;
  $('notice').hidden = true;
  let timer,
    download = true;
  try {
    audio.unlock?.();
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(reject, 15000);
    });
    if (!engine || !(await Promise.race([engine, timeout]))) engine = import(`./game.js?retry=${retries + 1}`);
    const { Game } = await Promise.race([engine, timeout]);
    download = false;
    retries = 0;
    await new Promise((resolve) => {
      const id = setTimeout(resolve, 125);
      requestAnimationFrame(() => {
        clearTimeout(id);
        setTimeout(resolve, 0);
      });
    });
    game ??= new Game({ screen, input, audio, net, lifeStart, lifeEnd });
    game.reducedMotion = reducedMotion;
    progress.hold?.();
    // Keep the same store for the whole run: if a slow local mirror arrives
    // after deployment, never write over a revision we did not start from.
    game.checkpoint = progress.checkpoint;
    game.start(progress.data);
    running = true;
    last = performance.now();
    raf = requestAnimationFrame(frame);
    if (document.hidden) pause();
    else net.play?.();
  } catch {
    if (download) engine = null;
    fail(download);
  } finally {
    clearTimeout(timer);
    busy = false;
    $('title').inert = false;
    btn.removeAttribute('aria-busy');
    if (retries <= 1) label.textContent = 'Play';
  }
}
const motion = matchMedia('(prefers-reduced-motion: reduce)');
let reducedMotion = motion.matches;
function setReducedMotion(on) {
  reducedMotion = on;
  if (game) game.reducedMotion = on;
  document.body.classList.toggle('reduced', on);
  $('motion').setAttribute('aria-pressed', String(on));
  $('motion').querySelector('b').textContent = on ? 'On' : 'Off';
}
setReducedMotion(reducedMotion);
motion.onchange = (e) => setReducedMotion(e.matches);
$('motion').onclick = () => setReducedMotion(!reducedMotion);
$('resume').onclick = pause;
$('quit').onclick = quit;
$('mute').onclick = mute;
$('full').hidden = !document.fullscreenEnabled;
$('full').onclick = async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  } catch {
    notice('Fullscreen unavailable');
  }
};
$('help').onclick = $('bindings').onclick = () => $('guide').showModal();
$('close').onclick = $('ok').onclick = () => $('guide').close();
$('scene').addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  if (game) fail(false);
});
const suspend = () => {
  if (running && !paused) pause();
};
addEventListener('pagehide', suspend);
addEventListener('pageshow', () => {
  last = performance.now();
});
addEventListener('blur', () => game?.clearInput());
addEventListener('resize', () => {
  if (game) game.resizePending = true;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else last = performance.now();
});
for (let i = 0; i < 27; i++) {
  const ember = document.createElement('i'),
    r = Math.random;
  ember.style.cssText = `bottom:${r() * 38 - 8}%;left:${r() * 95}%;width:${r() * 2 + 1}px;height:${r() * 6 + 1}px;animation-delay:${-r() * 10}s;animation-duration:${6 + r() * 5}s`;
  $('embers').append(ember);
}
import('./audio.js')
  .then(({ effects }) => {
    Object.assign(audio, effects());
    audio.active(running && !paused);
  })
  .catch(() => {
    $('mute').hidden = true;
  });
import('../../progress.js')
  .then(({ createProgress }) => {
    progress = createProgress('sniper');
    records(progress.data);
    if (running) progress.hold();
    progress.mount({
      hosts: [$('help')],
      boards: { 'score-v1': 'Score', 'longest-shot-v1': 'Longest shot', 'streak-v1': 'Streak' },
      formatScore: (n, id) => n.toLocaleString() + (id === 'longest-shot-v1' ? ' m' : ''),
      describe: (d) =>
        `${d.bestScore} best score · ${d.longestShot} m longest shot · ${d.bestStreak} best streak · ${d.totalKills} kills`,
      apply: records,
      ready(client, drawer) {
        panel = drawer;
        const button = $('labs-open');
        button.textContent = 'Leaderboard';
        button.title = 'Leaderboard and progress';
        const icon = $('help').firstElementChild.cloneNode(true);
        icon.querySelector('use').setAttribute('href', '#cup');
        button.prepend(icon);
        import('./net.js')
          .then(({ liveValley }) => {
            Object.assign(
              net,
              liveValley(client, {
                receive: (members, id) => game?.receive(members, id),
                event: (e, id) => game?.incoming(e, id),
                clear: () => game?.clearPeers(),
              })
            );
            if (running && !paused) net.play();
          })
          .catch(() => {});
      },
    });
  })
  .catch(() => {});
