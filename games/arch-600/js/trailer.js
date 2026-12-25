import { STEP, GAP, laneX, race, pose, tick, input, timing, clamp } from './race.js';

// Capture is a local, clockless stage. It never creates the SDK, opens a
// socket, writes bests, plays audio or uses requestAnimationFrame.
export function director(view) {
  let r, time, remainder, rate, distance, rivals, mode, options;
  const canvas = view.renderer.domElement;
  const state = () => ({ time, mode, bar: r.bar, angle: r.angle, finished: r.finished, pose: pose(r),
    timing: timing(r), impact: !!r.fall?.impact });
  function place(params = {}) {
    r = race();
    distance = clamp(params.bar ?? 0, 0, 600);
    rate = params.rate ?? 0;
    r.bar = Math.floor(distance);
    r.time = time;
    r.angle = params.angle ?? r.angle;
    r.omega = params.omega ?? r.omega;
    r.next = params.hand === 'right' ? 1 : 0;
    r.grip = params.grip?.slice() ?? [100, 100];
    r.finished = r.bar === 600;
  }
  function putRivals(list) {
    rivals = list.slice(0, 7).map((peer, i) => ({ x: laneX(i + 1), rate: 0, bar: 0, ...peer, seatId: i + 1 }));
  }
  function camera(name, opts = {}) {
    mode = name;
    options = { ...opts };
  }
  function reset({ time: start = 0, climber, rivals: list = [], mode: shot = 'wide', camera: opts } = {}) {
    time = start; remainder = 0;
    place(climber); putRivals(list); camera(shot, opts);
    render();
  }
  function animate(rig, bar, speed, phase) {
    rig.bar = Math.floor(bar);
    rig.angle = .44 * Math.sin(time * 5.5 + phase);
    rig.sway = .08 * Math.cos(time * 2.5 + phase);
    rig.move = speed && bar < 600 ? { start: 0, x: (bar % 1) * GAP, target: GAP, radius: 0, hand: rig.bar % 2, count: 1 } : null;
    rig.finished = bar >= 600;
  }
  function render() {
    const peers = rivals.map(peer => {
      const rig = race();
      animate(rig, clamp(peer.bar, 0, 600), peer.rate, peer.seatId);
      rig.angle = peer.angle ?? rig.angle;
      return { ...pose(rig), x: peer.x, seatId: peer.seatId };
    });
    view.render(r, peers, mode, time, options);
    return canvas;
  }
  function step(dt = 1 / 60) {
    if (!Number.isFinite(dt) || dt < 0 || dt > 60) throw RangeError('step in seconds, 0–60');
    remainder += dt;
    while (remainder + 1e-10 >= STEP) {
      remainder -= STEP; time += STEP;
      for (const rival of rivals) rival.bar = clamp(rival.bar + rival.rate * STEP, 0, 600);
      if (rate) {
        distance = clamp(distance + rate * STEP, 0, 600);
        animate(r, distance, rate, 0);
      } else { tick(r); r.events.length = 0; }
    }
    render(); return state();
  }
  function action(name) {
    if (rate) { rate = 0; r.move = null; r.time = time; }
    input(r, name === 'left' ? 0 : name === 'right' ? 1 : name);
  }
  reset();
  window.__TRAILER__ = { reset, step, render, state, camera, climber: place, rivals: putRivals, action, canvas,
    size(w = 1920, h = 1080) { view.resize(w, h); render(); } };
}
