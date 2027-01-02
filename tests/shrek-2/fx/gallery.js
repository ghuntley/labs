// In-page helpers for looking at effects. Driven by shoot.mjs inside the capture build (?trailer=1).
const T = window.__TRAILER__, V = T.V, R = V.R;
const GROUND = /^(dust|land_dust|shockwave|crack|explosion|splash|ripple|mud_splash|wave_crash|snow_puff|debris|stink|conjure|dispel)$/;
const BODY = /^(stars|transform|hearts|tears|sweat|sneeze|roar|fire_breath|bonk|bubble_burst|glitter)$/;
const AIMED = /^(wand_bolt|wand_beam|reflect_beam|pepper|fireball)$/;
const WHEN = { hit: 0.06, hit_heavy: 0.08, slash: 0.08, bonk: 0.12, pickup: 0.12, sparks: 0.12, arrow_hit: 0.06, flash: 0.03, impact: 0.1, claw_marks: 0.15, bubble_pop: 0.08, wand_bolt: 0.25, transform: 0.6, dispel: 0.2, lightning: 0.08, firework: 0.5, smoke_heart: 1.6, doves: 0.8, confetti: 0.6, hearts: 0.7, tears: 0.6, land_dust: 0.2, shockwave: 0.2, fireball: 0.2 };

let home = [0, 0, 0], yaw = 0;
const at = (x, y, z) => [home[0] + x * Math.cos(yaw) + z * Math.sin(yaw), home[1] + y, home[2] - x * Math.sin(yaw) + z * Math.cos(yaw)];
const hero = () => T.app.g.player;

export async function stage(id, o = {}) {
  await T.sandbox(id, { variant: o.variant || '', cast: o.cast || 'fiona' });
  await T.skip(0.6, 0.2);
  const a = hero(), m = !o.at && id === 'city' ? T.app.g.stageDef.marks.mid : null; home = [...(o.at || m || a.pos)].slice(0, 3); yaw = o.yaw ?? (m ? m[3] : a.yaw);
  if (o.light) { R.setLighting(o.light, {}, 0); await R.settle?.(); }
  if (!o.keep) V.fx.clear();
  place(false);
}
function place(show, x = 0, turn = 0) {
  const a = hero(); if (!a) return;
  a.show(show); a.place([...at(x, 0, 0), yaw + turn], yaw + turn);
}
function lens(d = 6, h = 1.2, look = 1.1, fov = 45) { T.lens(() => ({ pos: at(0, h, d), look: at(0, look, 0), fov, blur: 0, roll: 0 })); }
async function run(sec, each) { const n = Math.max(1, Math.round(sec * 30)); for (let i = 0; i < n; i++) { each?.(i / 30); await T.step(1 / 30, 1, true); } }
function frame() { V.cuts = -1; T.draw(); T.draw(); return R.renderer.domElement; }

// spec: name or { fx | emit, o, t, d, h, y, body, x }
export async function show(spec) {
  const s = typeof spec === 'string' ? (spec.startsWith('@') ? { emit: spec.slice(1) } : { fx: spec }) : spec, name = s.fx || s.emit;
  V.fx.clear();
  const body = s.body ?? (s.fx ? BODY.test(name) : name === 'dizzy_stars');
  const close = /tears|sweat|sneeze/.test(name), side = /roar|fire_breath|sneeze/.test(name);
  place(body, s.x ?? (side ? (close ? -0.5 : -1.2) : 0), side ? 1.3 : 0.3);
  const big = /firework/.test(name) ? 8 : /lightning|explosion|wave_crash|doves|chimney|smoke|stage_lights|spotlight|god_rays|alarm_light/.test(name) ? 1.8 : 1;
  if (close && body) { const e = hero().eye[1] - home[1]; lens(s.d || (side ? 2.6 : 1.6), e, e - 0.1, 40); }
  else if (name === 'firework' || name === 'fireworks') T.lens(() => ({ pos: at(0, 2, 10), look: at(0, 30, -40), fov: 55, blur: 0, roll: 0 }));
  else lens((s.d || (s.emit ? 6 : 4.5)) * (s.d ? 1 : big), (s.h ?? 1.6) * (s.d ? 1 : big), s.look ?? 1.1 * big);
  await run(0.1);
  let o = { ...(s.o || {}) };
  if (s.fx) {
    if (body) o.actor = hero();
    else if (name === 'firework') o = { pos: at(0, 30, -40), scale: 4, ...o };
    else if (name === 'lightning') o = { pos: at(0, 0, -10), ...o };
    else if (AIMED.test(name)) o = { pos: at(-2, 1.3, 0), to: at(2, 1.1, 0), ...o };
    else o = { pos: at(0, s.y ?? (name === 'conjure' || name === 'dispel' ? 1 : GROUND.test(name) ? 0 : 1.2), 0), ...(name === 'slash' || name.startsWith('hit') ? { dir: [Math.cos(yaw), 0, -Math.sin(yaw)] } : {}), ...o };
    if (name === 'shockwave') o.radius ??= 2.5;
    T.app.g.fx(name, o);
    await run(s.t ?? WHEN[name] ?? 0.3);
  } else {
    const weather = /^(rain|snow|blizzard)$/.test(name), fieldy = /motes|pollen|fireflies|fog|ash|_fall|confetti_rain|sand_blow|fairies|sea_spray|lava/.test(name);
    if (body) o.actor = hero();
    else if (name === 'fireworks') o = { pos: at(0, 30, -40), size: [40, 15, 10], ...o };
    else if (!weather) o = { pos: at(0, s.y ?? (/pour|flow|drip|waterfall/.test(name) ? 3 : /motes|pollen|fireflies|fairies|ash/.test(name) ? 1.5 : /_fall|confetti/.test(name) ? 3 : /torch|candle|sparks|alarm|cauldron|sparkles|flies/.test(name) ? 1.2 : name === 'stage_lights' || name === 'god_rays' ? 3 : 0.1), 0), ...(fieldy ? { size: [8, 3, 6] } : {}), ...o };
    const e = T.app.g.emit(name, o);
    await run(s.t ?? 2, name === 'magic_trail' ? t => e.set({ pos: at(-2.5 + t * 2.5, 1.2 + Math.sin(t * 5) * 0.5, 0) }) : null);
    const c = grab(); e.stop(); return c;
  }
  return grab();
}
function grab() { const src = frame(), c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0); return c; }

export async function sheet(list, cols = 4, w = 400) {
  const h = Math.round(w * innerHeight / innerWidth), out = document.createElement('canvas');
  out.width = cols * w; out.height = Math.ceil(list.length / cols) * h; const x = out.getContext('2d');
  for (let i = 0; i < list.length; i++) {
    const s = list[i], c = await show(s), X = (i % cols) * w, Y = Math.floor(i / cols) * h;
    x.drawImage(c, X, Y, w, h);
    const label = typeof s === 'string' ? s : s.label || `${s.fx || '@' + s.emit}${s.t ? ' ' + s.t : ''}`;
    x.font = '13px sans-serif'; x.fillStyle = '#000a'; x.fillRect(X, Y, x.measureText(label).width + 8, 17); x.fillStyle = '#ff0'; x.fillText(label, X + 4, Y + 13);
  }
  return out.toDataURL('image/jpeg', 0.88);
}
export const snap = () => grab().toDataURL('image/jpeg', 0.9);

// Plays a chapter scene up to the nth firing of an effect (or 'smash'), then `after` seconds on.
export async function seek(ch, scene, name, after = 0.3, nth = 1) {
  await T.load(ch, scene, { bars: false });
  const g = T.app.g, emit = g.emitEvent.bind(g), held = []; let n = 0, armed = true;
  for (const e of g.emitters.values()) if (e.name === name && !e.o.fixed) n++;
  g.emitEvent = (type, d) => {
    const r = emit(type, d);
    if (armed && (type === 'fx' || type === 'emit' || type === 'smash')) {
      if ((type === 'smash' ? 'smash' : d.name) === name) n++;
      if (n >= nth && type === 'fx') held.push(r && r.type ? r : { type, t: g.time, ...d });
    }
    return r;
  };
  const t = n >= nth ? 0 : await T.until(() => n >= nth, 400); armed = false;
  if (t < 0) return -1;
  // skipping drops effects, so hand back the ones from this tick
  g.events.push(...held);
  await run(after); await T.settle();
  return t;
}

// Several frames of one moment side by side.
export async function strip(ch, scene, name, times = [0.2, 0.6, 1.2], nth = 1, cols = 3, w = 480) {
  if (await seek(ch, scene, name, times[0], nth) < 0) return null;
  const h = Math.round(w * innerHeight / innerWidth), out = document.createElement('canvas');
  out.width = cols * w; out.height = Math.ceil(times.length / cols) * h; const x = out.getContext('2d');
  for (let i = 0; i < times.length; i++) {
    if (i) await run(times[i] - times[i - 1]);
    const X = (i % cols) * w, Y = Math.floor(i / cols) * h; x.drawImage(grab(), X, Y, w, h);
    x.font = '13px sans-serif'; x.fillStyle = '#ff0'; x.fillText(`${ch}:${scene} ${name} +${times[i]}`, X + 4, Y + 14);
  }
  return out.toDataURL('image/jpeg', 0.88);
}
export { run, lens, at, place };

// Breaks props of the given models in front of the camera.
export async function smash(models = ['bal_coach', 'bal_stall', 'bal_float'], times = [0.1, 0.4, 1.2], o = { force: 14 }, w = 480) {
  const g = T.app.g, h = Math.round(w * innerHeight / innerWidth), out = document.createElement('canvas');
  out.width = times.length * w; out.height = models.length * h; const x = out.getContext('2d');
  place(false);
  for (let j = 0; j < models.length; j++) {
    V.fx.clear();
    const p = g.addProp('fxdemo' + j, { model: models[j], pos: at(0, 0, 0), yaw: yaw + 0.6, size: [3, 3, 4], breakable: true, surface: 'wood' });
    await run(0.1); await T.settle(); await run(0.1);
    T.lens(() => ({ pos: at(5, 5, 13), look: at(0, 3, -1), fov: 55, blur: 0, roll: 0 }));
    const d = at(0, 0, -1); p.smash({ dir: [d[0] - home[0], 0.5, d[2] - home[2]], ...o });
    for (let i = 0; i < times.length; i++) { await run(times[i] - (times[i - 1] || 0)); x.drawImage(grab(), i * w, j * h, w, h); }
    p.remove();
  }
  return out.toDataURL('image/jpeg', 0.88);
}
