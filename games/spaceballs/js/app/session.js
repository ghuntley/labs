// One running chapter: the simulation, its view and the fixed-step loop.
import { Game } from '../core/game.js';
import { content, loadChapter } from '../core/content.js';
import { T } from '../core/tuning.js';
import { lib } from './lib.js';
import { durations } from './voice.js';

export const tick = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });

export async function open(V, id, o = {}) {
  const { ch, lines } = o.chapter ? { ch: o.chapter, lines: o.lines || {} } : await loadChapter(id);
  await V.preload(ch);
  const g = new Game(ch, { ...content, plays: { ...content.plays, ...(ch.plays || {}) }, lines, durs: durations(id), playViews: lib.plays, aspect: innerWidth / innerHeight, load: (g, def, so) => V.load(g, def, so), ...o });
  return new Session(V, g, o);
}

export class Session {
  constructor(V, g, o) { this.V = V; this.g = g; this.o = o; this.acc = 0; this.speed = o.speed || 1; }
  async start(i = 0) { this.g.start(Math.max(0, Math.min(i, this.g.ch.scenes.length - 1))); await this.settle(); return this; }
  // Wait out loading and let the script run up to its first pause.
  async settle() { for (let i = 0; i < 2000; i++) { await tick(); if (!this.g.loading) { await tick(); if (!this.g.loading) break; } else await new Promise(r => setTimeout(r, 15)); } this.drain(); }
  drain() { const E = this.g.events; if (!E.length) return; this.g.events = []; for (const e of E) { this.V.event(e); this.onEvent?.(e); } }
  step(dt, input) { this.g.step(dt, input); this.drain(); }
  frame(dt, read) {
    this.acc = Math.min(this.acc + dt * this.speed, 0.25 * Math.max(1, this.speed));
    while (this.acc >= T.stepS - 1e-6) { this.acc -= T.stepS; this.step(T.stepS, read()); if (this.g.done || this.g.loading) { this.acc = 0; break; } }
  }
  // Advance by hand, for capture.
  async advance(secs, { draw = 0, input } = {}) {
    const n = Math.round(secs / T.stepS); let since = 0;
    for (let i = 0; i < n && !this.g.done; i++) {
      if (this.g.loading) await this.settle();
      this.step(T.stepS, input ? input(this.g) : {});
      await Promise.resolve(); await null; await null; await null;
      if (i % 6 === 0 || this.g.loading) await this.settle();
      since += T.stepS;
      if (draw && since >= draw - 1e-6) { this.V.camera(since); this.V.sync(since); this.V.time += since; this.V.B?.out.update?.(since, this.g); for (const t of this.V.B?.ticks || []) t(since, this.g); this.V.fx.update(since, this.g); since = 0; }
    }
    await this.settle();
  }
  close() { this.g.dispose(); }
}
