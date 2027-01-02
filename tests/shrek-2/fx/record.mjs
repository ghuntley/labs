// Records every effect and emitter the chapters fire, with scene and time.
//   node tests/shrek-2/fx/record.mjs [all|act|chapter] [--out file.json]
//   node tests/shrek-2/fx/record.mjs --replay file.json
import { writeFileSync } from 'node:fs';
import { autoplay } from '../../../games/shrek-2/core/autoplay.js';
import { CHAPTERS } from '../../../games/shrek-2/core/chapters.js';
import { Game } from '../../../games/shrek-2/core/game.js';

const r1 = v => (Array.isArray(v) ? v.map(r1) : typeof v === 'number' ? Math.round(v * 100) / 100 : v);
const plain = o => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => v !== undefined && k !== 'at' && k !== 'fx').map(([k, v]) => [k, k === 'actor' ? { char: v.char, height: r1(v.height), rig: v.rig, yaw: r1(v.yaw) } : r1(v)]));

export async function record(sel = 'all', dt = 1 / 20) {
  const rows = [], live = new Map(), emit = Game.prototype.emitEvent;
  let t0 = 0;
  Game.prototype.emitEvent = function (type, d = {}) {
    const at = () => ({ ch: this.chapter?.id, i: this.index, scene: this.scene?.id, stage: this.stageId, t: r1(this.clock - t0) });
    if (type === 'scene') t0 = this.clock;
    else if (type === 'fx') {
      const p = d.o.pos, gr = p && this.world.ground(p[0], p[1] + 0.2, p[2]);
      rows.push({ kind: 'fx', name: d.name, ...at(), up: gr ? r1(p[1] - gr.y) : null, cam: p ? r1(Math.hypot(...p.map((v, i) => v - this.cam.pos[i]))) : null, o: plain(d.o) });
    } else if (type === 'emit') { const r = { kind: 'emit', name: d.name, ...at(), o: plain(d.o), sets: 0 }; live.set(d.id, [r, this.clock]); rows.push(r); }
    else if (type === 'emitSet' && live.has(d.id)) { const [r] = live.get(d.id); r.sets++; r.last = plain(d.o); }
    else if (type === 'unemit' && live.has(d.id)) { const [r, c] = live.get(d.id); r.life = r1(this.clock - c); live.delete(d.id); }
    else if (type === 'smash') rows.push({ kind: 'smash', name: d.prop.model || d.prop.kind, ...at(), o: { size: d.prop.size3, dir: r1(d.dir), force: d.force, point: r1(d.point), surface: d.prop.surface } });
    return emit.call(this, type, d);
  };
  try { for (const c of CHAPTERS.filter(c => sel === 'all' || c.id === sel || c.act === sel)) { t0 = 0; live.clear(); await autoplay(c.id, { dt }); } }
  finally { Game.prototype.emitEvent = emit; }
  return rows;
}

if (process.argv[1] === import.meta.filename && process.argv[2] !== '--replay') {
  const a = process.argv.slice(2), k = a.indexOf('--out'), out = k >= 0 ? a.splice(k, 2)[1] : null;
  const rows = await record(a[0] || 'all');
  if (out) writeFileSync(out, JSON.stringify(rows));
  else for (const r of rows) console.log(`${r.ch}:${r.i} ${r.scene} @${r.t}s ${r.kind} ${r.name} ${JSON.stringify(r.o)}${r.life !== undefined ? ` life=${r.life}` : ''}`);
}

// Feeds recorded calls through the effects engine without drawing. --replay file.json
export async function replay(rows) {
  const THREE = await import('../../../games/shrek-2/vendor/three.module.min.js');
  const { Engine } = await import('../../../games/shrek-2/fx/engine.js');
  const { EFFECTS, EMITTERS } = await import('../../../games/shrek-2/fx/index.js');
  const { Collide } = await import('../../../games/shrek-2/core/collide.js');
  const { Actor } = await import('../../../games/shrek-2/core/actor.js');
  const { STAGES } = await import('../../../games/shrek-2/core/registry.js');
  const camera = new THREE.PerspectiveCamera(50, 1.6, 0.1, 1000);
  const E = new Engine({ scene: new THREE.Scene(), camera, q: { level: 2, particles: 0.75 }, settings: {}, material: () => new THREE.MeshStandardMaterial(), flash() {} }, EFFECTS, EMITTERS);
  const bad = new Map(), peak = {}; let stage;
  for (const r of rows) {
    if (r.kind === 'smash') continue;
    if (r.stage !== stage) { stage = r.stage; const d = STAGES[stage] || {}; E.setWorld(new Collide(d), d); }
    const o = { ...r.o };
    if (o.actor) { const a = new Actor({ warn() {} }, 'a', o.actor.char); a.pos = [...(o.pos || [0, 0, 0])]; a.yaw = o.actor.yaw || 0; o.actor = a; }
    const p = o.pos || [0, 0, 0], d = Math.min(r.cam || 8, 60);
    camera.position.set(p[0], p[1] + 2, p[2] + d); camera.lookAt(...p); camera.updateMatrixWorld();
    E.clear(); E.errors = 0; E.warned.clear();
    const h = r.kind === 'fx' ? E.spawn(r.name, o) : E.emit(r.name, o);
    let top = 0, nan = false;
    for (let i = 0; i < 12; i++) {
      E.update(0.1, 0.1, camera); top = Math.max(top, E.sprites.drawn);
      for (let k = 0; k < E.sprites.drawn * 24 && !nan; k++) if (!Number.isFinite(E.sprites.data[k])) nan = true;
    }
    h?.stop?.();
    const key = r.kind + ' ' + r.name; peak[key] = Math.max(peak[key] || 0, top);
    if (E.errors || nan || E.warned.size) bad.set(key, r);
  }
  return { bad: [...bad.values()], peak };
}
if (process.argv[1] === import.meta.filename && process.argv[2] === '--replay') {
  const { readFileSync } = await import('node:fs');
  const { bad, peak } = await replay(JSON.parse(readFileSync(process.argv[3], 'utf8')));
  console.log(Object.entries(peak).sort((a, b) => b[1] - a[1]).slice(0, 15).map(([k, v]) => `${k}: ${v}`).join('\n'));
  for (const b of bad) console.log('FAILED', JSON.stringify(b));
  process.exitCode = bad.length ? 1 : 0;
}
