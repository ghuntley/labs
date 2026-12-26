// Game rules, independent of rendering and audio. Advance with the song
// clock; items resolve when the clock passes their time.
//
//   pulse collected: +100 x flow multiplier (x2 during a surge), flow + 1
//   pulse missed:    flow resets
//   shard hit:       flow resets, -250 (score never drops below 0)

import { LANES } from '../track/generate.js';
import { tuning } from '../tuning.js';

export function multiplier(flow) {
  return 1 + Math.min(flow, 32) / 8; // 1x .. 5x
}

export class Game {
  constructor(builder) {
    this.b = builder;
    this.lane = 1; // target lane (integer)
    this.lanePos = 1; // rendered lane position (float)
    this.fromLane = 1;
    this.carveAtSec = null;
    this.score = 0;
    this.flow = 0;
    this.bestFlow = 0;
    this.pulses = 0;
    this.collected = 0;
    this.shardsHit = 0;
    this.next = 0; // index of the first unresolved item
    this.events = []; // { kind: 'collect'|'miss'|'shard', item } since last drain
    this.lastT = null;
  }

  setLane(l, t) {
    const target = Math.max(0, Math.min(LANES - 1, l));
    if (target === this.lane) return;
    // Finish the old arc up to the input, including beats since the last draw.
    // A reversal starts here, not at the old target or the last rendered pose.
    if (t !== undefined) this.update(t);
    this.fromLane = this.lanePos;
    this.carveAtSec = this.lastT;
    this.lane = target;
  }
  move(dir, t) {
    this.setLane(this.lane + dir, t);
  }

  // Sample one continuous arc at both contact and render times. No integration
  // error or catch-up loop, even when a slow draw crosses several beats.
  laneAt(t) {
    if (this.fromLane === this.lane) return this.lane;
    const { enabled, travelSecPerLane, linearLanesPerSec } = tuning.carve;
    const d = this.lane - this.fromLane;
    const durationSec = Math.abs(d) * (enabled ? travelSecPerLane : 1 / linearLanesPerSec);
    const dt = Math.max(0, t - this.carveAtSec);
    if (dt >= durationSec) return this.lane;
    const p = dt / durationSec;
    // Hermite with a running start (slope 1) and a soft stop (slope 0).
    return this.fromLane + d * (enabled ? p * (1 + p - p * p) : p);
  }

  update(t, surge = false) {
    if (this.lastT !== null && t < this.lastT) return;
    this.carveAtSec ??= t;
    this.lastT = t;

    const items = this.b.items;
    const contact = tuning.contact;
    const pulseReach = contact.enabled ? contact.pulseRadiusLanes : contact.sharedRadiusLanes;
    const shardReach = contact.enabled ? contact.shardRadiusLanes : contact.sharedRadiusLanes;
    while (this.next < items.length && items[this.next].t <= t) {
      const it = items[this.next++];
      const gap = Math.abs(this.laneAt(it.t) - it.lane);
      if (it.kind === 'pulse') {
        this.pulses++;
        if (gap < pulseReach) {
          this.collected++;
          this.flow++;
          this.bestFlow = Math.max(this.bestFlow, this.flow);
          const beatSurge = this.b.frameAt?.(it.t).surge ?? surge;
          this.score += Math.round(100 * multiplier(this.flow) * (beatSurge ? 2 : 1));
          it.hit = true;
          this.events.push({ kind: 'collect', item: it, surge: beatSurge });
        } else {
          this.flow = 0;
          this.events.push({ kind: 'miss', item: it });
        }
      } else if (gap < shardReach) {
        this.shardsHit++;
        this.flow = 0;
        this.score = Math.max(0, this.score - 250);
        it.hit = true;
        this.events.push({ kind: 'shard', item: it });
      }
    }
    this.lanePos = this.laneAt(t);
  }

  drainEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  get accuracy() {
    return this.pulses ? this.collected / this.pulses : 0;
  }

  results() {
    return {
      score: this.score,
      accuracy: this.accuracy,
      bestFlow: this.bestFlow,
      collected: this.collected,
      pulses: this.pulses,
      shardsHit: this.shardsHit,
    };
  }
}
