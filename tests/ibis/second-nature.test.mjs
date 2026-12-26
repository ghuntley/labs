import { test } from "node:test";
import assert from "node:assert/strict";
import { Controls } from "../../games/ibis/js/controls.js";
import { GROUND, NEST } from "../../games/ibis/js/draw.js";
import { advance, createIbis, stepIbis } from "../../games/ibis/js/player.js";
import { tuning } from "../../games/ibis/js/tuning.js";

const { stepSec } = tuning;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-8, `${actual} != ${expected}`);

// Feed display deltas to precisely the same accumulator and controller as rAF.
function rig(override = {}, hz = 60) {
  const input = new Controls();
  const b = Object.assign(createIbis(), override);
  const world = { b, bins: [], tables: [], gulls: [], scraps: [] };
  let lagSec = 0, timeSec = 0;
  const actions = [], hits = [];
  function tick(dt) {
    const { flap, act, target } = stepIbis(world, input, dt);
    if (flap) actions.push(["flap", timeSec]);
    if (act) actions.push([act, timeSec]);
    if (target) hits.push(target);
    timeSec += dt;
  }
  function run(durationSec) {
    while (durationSec > 1e-9) {
      const dt = Math.min(1 / hz, durationSec);
      lagSec = advance(lagSec, dt, tick);
      durationSec -= dt;
    }
  }
  function tap(act, source = act) {
    input.down(source, act);
    input.up(source);
  }
  return { input, b, world, actions, hits, tap, run };
}

const promenade = { x: 350, y: GROUND };
const chip = x => ({ x, y: GROUND - 4, vy: 0, kind: "chips" });

test("rolling to a new direction turns the beak before the hit test; releasing restores the older direction", () => {
  const { b, world, input, run, hits, tap } = rig(promenade);
  input.down("KeyD", "right");
  input.down("ArrowRight", "right");
  input.down(17, "left");
  input.down("KeyD", "right"); // repeated keydown does not steal priority
  world.scraps.push(chip(b.x - 48), chip(b.x + 48));
  tap("peck");
  run(stepSec);
  assert.equal(b.face, -1);
  assert.equal(hits[0].scrap, world.scraps[0]);
  input.up(17);
  input.up("ArrowRight");
  assert.equal(input.direction(), 1);
  input.up("KeyD");
  assert.equal(input.direction(), 0);
});

for (const [act, lock, windowSec] of [
  ["flap", "flapCd", tuning.flapBuffer.bufferSec],
  ["peck", "peckT", tuning.actionBuffer.bufferSec],
  ["honk", "honkCd", tuning.actionBuffer.bufferSec],
]) {
  test(`${act}: a released tap survives up to and including the buffer boundary, never beyond`, () => {
    for (const hz of [30, 60, 144]) {
      for (const deltaSec of [-0.001, 0, 0.001]) {
        const { tap, run, actions, b } = rig({ [lock]: windowSec + deltaSec }, hz);
        tap(act);
        run(0.8);
        assert.equal(actions.length, deltaSec <= 0 ? 1 : 0, `${hz} Hz, offset ${deltaSec}s`);
        if (actions.length) {
          assert.equal(actions[0][0], act);
          close(actions[0][1], windowSec);
        }
        assert.equal(b.glide, false);
      }
    }
  });
}

test("a tap entirely between samples flaps once, a hold climbs, and losing one binding does not cut the other", () => {
  const { tap, input, run, actions, b } = rig();
  tap("flap", 1);
  input.up(1, true); // normal lostpointercapture after pointerup
  run(stepSec);
  assert.ok(b.vy < 0 && !b.ground);
  run(0.8);
  assert.equal(actions.length, 1);
  assert.equal(b.y, NEST.y);
  input.down("Space", "flap");
  input.down(2, "flap");
  input.up("Space");
  run(0.5);
  assert.equal(actions.length, 4);
  input.up(2);
  run(0.5);
  assert.equal(actions.length, 4);
});

test("a rising bird waits for both rearm speed and recovery; queued flap and peck can fire together", () => {
  const { tap, run, actions } = rig({ ground: false, vy: -175, flapCd: 0.02, peckT: 0.02, stun: 0.04 });
  tap("flap");
  tap("peck");
  run(0.04);
  assert.deepEqual(actions, []);
  run(0.1);
  assert.deepEqual(actions.map(([a]) => a), ["peck", "flap"]);
  assert.ok(actions[0][1] >= 0.04 && actions[1][1] > 0.05);
});

test("only the latest beak order survives; holding a button is not a stream of presses", () => {
  const { tap, input, run, actions } = rig({ stun: 0.12 });
  tap("peck");
  run(0.05);
  input.down("KeyK", "honk");
  run(3);
  assert.deepEqual(actions.map(([a]) => a), ["honk"]);
});

test("a tucked bird pecks on release only while the order is fresh", () => {
  for (const delay of [0.12, 0.17]) {
    const { tap, input, run, actions } = rig();
    input.down("KeyS", "tuck");
    tap("peck");
    run(delay);
    assert.equal(actions.length, 0);
    input.up("KeyS");
    run(0.2);
    assert.equal(actions.length, delay < tuning.actionBuffer.bufferSec ? 1 : 0);
  }
});

test("pointer cancellation removes only that finger's queued press", () => {
  const { input, tap, run, actions } = rig({ stun: 0.05 });
  input.down(10, "flap");
  input.down(11, "peck");
  tap("honk", 12);
  input.up(10, true);
  input.up(11, true);
  run(0.4);
  assert.deepEqual(actions.map(([a]) => a), ["honk"]);
});

for (const reset of ["pause", "death/respawn", "new game"]) {
  test(`${reset} clears held inputs, pending strokes, beak commands and unspent contacts`, () => {
    const { b, input, world, tap, run, actions, hits } = rig(promenade);
    tap("peck");
    run(stepSec);
    assert.equal(b.reachFace, 1);
    input.down("KeyD", "right");
    input.down(2, "flap");
    tap("honk");
    input.reset(b);
    if (reset !== "pause") Object.assign(b, createIbis(reset === "death/respawn" ? tuning.respawnShieldSec : 0));
    world.gulls.push({ x: b.x + 48, y: b.y - 52, state: "dive" });
    run(0.5);
    assert.equal(input.direction(), 0);
    assert.equal(hits.length, 0);
    assert.deepEqual(actions, [["peck", 0]]);
    assert.equal(b.ground, true);
    tap("flap");
    run(stepSec);
    assert.equal(actions[1][0], "flap");
  });
}

test("extension can catch a late target exactly once, not on the return stroke", () => {
  for (const offsetSec of [-stepSec, 0, stepSec]) {
    const { input, world, run, hits, tap, b } = rig(promenade);
    tap("peck");
    run(tuning.peckReach.activeSec + offsetSec);
    world.scraps.push(chip(b.x + 48), chip(b.x + 50));
    run(0.3);
    assert.equal(hits.length, offsetSec > 0 ? 0 : 1);
    assert.equal(input.held("peck"), false);
  }
});

test("increasing reach time cannot leave the beak live past the end of its animation", () => {
  const { world, run, hits, tap, b } = rig(promenade);
  const { activeSec } = tuning.peckReach;
  try {
    tuning.peckReach.activeSec = tuning.peckSec;
    tap("peck");
    run(tuning.peckSec);
    world.scraps.push(chip(b.x + 48));
    run(0.2);
    assert.equal(hits.length, 0);
  } finally {
    tuning.peckReach.activeSec = activeSec;
  }
});

test("a turn, tuck or stun cancels an open peck; a spent peck never hits a second target", () => {
  for (const interrupt of ["left", "tuck", "stun", "hit"]) {
    const { input, world, run, hits, tap, b } = rig(promenade);
    if (interrupt === "hit") world.bins.push({ x: b.x + 48 });
    tap("peck");
    run(stepSec);
    if (interrupt === "stun") b.stun = stepSec;
    else if (interrupt !== "hit") input.down(1, interrupt);
    run(stepSec);
    input.up(1);
    world.scraps.push(chip(b.x + 48), chip(b.x - 48));
    run(0.3);
    assert.equal(hits.length, interrupt === "hit" ? 1 : 0);
  }
});

test("peck priority remains gull, settled scrap, occupied table, upright bin", () => {
  const { world, run, hits, tap, b } = rig(promenade);
  const x = b.x + 48;
  world.gulls.push({ x, y: 420, state: "dive" });
  world.scraps.push({ ...chip(x), vy: 1 }, chip(x));
  world.tables.push({ tx: x + 18, side: 1, food: "pie", state: "alert" });
  world.bins.push({ x });
  for (const key of ["gull", "scrap", "table", "bin"]) {
    tap("peck");
    run(tuning.peckSec);
    assert.equal(hits.at(-1)[key], world[key + "s"].pop());
  }
  assert.equal(hits.length, 4);
});

test("starts, reversals and braking use seconds, with more drift in air and no overshoot", () => {
  for (const ground of [true, false]) {
    const { input, b, run } = rig({ x: 420, y: ground ? GROUND : 80, ground });
    const limits = ground ? tuning.steering.ground : tuning.steering.air;
    input.down(1, "right");
    run(limits.startSec / 2);
    close(b.vx, limits.speedPxPerSec / 2);
    run(limits.startSec / 2);
    close(b.vx, limits.speedPxPerSec);
    input.down(2, "left");
    run(limits.reverseSec + stepSec);
    assert.ok(b.vx <= 0 && b.face === -1);
    run(limits.startSec);
    close(b.vx, -limits.speedPxPerSec);
    input.up(1);
    input.up(2);
    run(limits.stopSec + stepSec);
    close(b.vx, 0);
    const x = b.x;
    run(0.2);
    close(b.x, x);
  }
});

test("30/60/144 Hz produce the same passing hit, flight, turn and nest landing", () => {
  function trip(hz) {
    const { input, b, world, hits, actions, tap, run } = rig({ ...promenade, x: 320, vx: 190 }, hz);
    world.bins.push({ x: 420 }); // starts out of reach
    input.down("D", "right");
    tap("peck");
    run(0.25);
    assert.equal(hits.length, 1);
    input.down("A", "left");
    input.down("W", "flap");
    run(1);
    const apex = [b.x, b.y, b.vx, b.vy];
    assert.ok(b.y < NEST.y);
    input.up("D");
    input.up("A");
    input.up("W");
    run(1);
    assert.ok(b.ground && b.y === NEST.y);
    return { apex, actions, b };
  }
  const baseline = trip(60);
  assert.deepEqual(trip(30), baseline);
  assert.deepEqual(trip(144), baseline);
});

test("a stalled display has bounded catch-up; ending the run stops the current batch", () => {
  let elapsedSec = 0;
  const left = advance(0, 5, dt => { elapsedSec += dt; });
  close(elapsedSec + left, tuning.maxCatchUpSec);
  elapsedSec = 0;
  assert.equal(advance(0, 1, dt => { elapsedSec += dt; return false; }), 0);
  close(elapsedSec, stepSec);
});

test("each tuning switch disables its pattern without disabling ordinary control", () => {
  const switches = [tuning.newestDirection, tuning.flapBuffer, tuning.actionBuffer, tuning.steering, tuning.peckReach];
  try {
    for (const config of switches) config.enabled = false;
    const { input, tap, run, actions, world, hits, b } = rig({ ...promenade, peckT: 0.05 });
    input.down(1, "left");
    input.down(2, "right");
    assert.equal(input.direction(), 0);
    input.up(1);
    tap("flap");
    tap("peck");
    run(0.1);
    assert.deepEqual(actions, []);
    assert.ok(b.vx > 0 && b.vx < tuning.steering.ground.speedPxPerSec);
    tap("peck");
    run(stepSec);
    world.scraps.push(chip(b.x + 48));
    run(0.2);
    assert.equal(hits.length, 0);
    input.down("W", "flap");
    run(stepSec);
    assert.deepEqual(actions.map(([a]) => a), ["peck", "flap"]);
  } finally {
    for (const config of switches) config.enabled = true;
  }
});
