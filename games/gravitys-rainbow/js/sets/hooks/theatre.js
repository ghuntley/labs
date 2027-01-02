// The Orpheus screen: an old film runs, jams, burns through, and leaves the house in the dark.
import * as THREE from '../../gfx/three.js';
import { Fn, float, vec2, vec3, vec4, uniform, uv, mix, smoothstep, floor, fract, sin, abs, length, max, step, hash, mx_noise_float, mx_fractal_noise_float } from '../../vendor/three.tsl.js';

const h1 = n => { const x = Math.sin(n * 127.1) * 43758.5453; return x - Math.floor(x); };

export default async function hook(engine, set) {
  const X = set.meta.extra || {}, S = X.screen;
  if (!S) return {};
  const W = set.world, t = uniform(0), burn = uniform(0), gain = uniform(1), beat = uniform(0), cold = uniform(0);
  const lights = {}; for (const l of set.lights) (lights[l.userData.name] ||= []).push(l);
  const drive = (n, v) => { for (const l of lights[n] || []) l.intensity = v; };

  const mat = new THREE.MeshBasicNodeMaterial({ fog: false });
  const aspect = S.w / S.h;
  mat.colorNode = Fn(() => {
    const frame = floor(t.mul(18)), p = uv().sub(0.5).mul(vec2(aspect, 1)).toVar();
    p.addAssign(vec2(hash(frame).sub(0.5), hash(frame.add(7)).sub(0.5)).mul(0.006));
    const shot = floor(t.div(5)), st = fract(t.div(5)), kind = shot.mod(4);
    // four remembered pictures: a skyline, an arc over hills, a turning wheel, drifting cloud
    const n = mx_fractal_noise_float(vec3(p.mul(2.2).add(vec2(t.mul(0.05), shot.mul(3.1))), t.mul(0.1)), 4, 2, 0.5);
    const col = floor(p.x.add(st.mul(0.1)).mul(14)), roof = hash(col.add(shot.mul(31))).mul(0.35).sub(0.2);
    const win = step(0.55, hash(floor(p.x.add(st.mul(0.1)).mul(70)).add(floor(p.y.mul(50)).mul(91)))).mul(step(0.4, fract(p.y.mul(50)))).mul(step(0.4, fract(p.x.add(st.mul(0.1)).mul(70))));
    const city = mix(p.y.add(0.6).mul(0.7).add(n.mul(0.15)), win.mul(0.5).add(0.06), step(p.y, roof));
    const hill = sin(p.x.mul(3).add(shot)).mul(0.06).sub(0.25).add(n.mul(0.05));
    const arcY = float(0.3).sub(p.x.mul(p.x).mul(1.6)), arc = smoothstep(0.02, 0.0, abs(p.y.sub(arcY))).mul(step(p.x, st.mul(1.6).sub(0.8)));
    const land = mix(p.y.add(0.5).mul(0.6).add(n.mul(0.2)).add(arc), n.mul(0.1).add(0.12), step(p.y, hill));
    const r = length(p), ang = p.y.atan(p.x).add(t.mul(0.8));
    const wheel = smoothstep(0.03, 0.0, abs(r.sub(0.36))).add(smoothstep(0.9, 1.0, sin(ang.mul(12)).abs()).mul(step(r, 0.36))).add(smoothstep(0.08, 0.06, r)).mul(0.7).add(n.mul(0.2)).add(0.15);
    const cloud = mx_fractal_noise_float(vec3(p.mul(vec2(1.5, 3)).add(vec2(t.mul(0.15), 0)), shot), 5, 2, 0.55).mul(0.7).add(0.45).add(smoothstep(0.5, 0.0, length(p.sub(vec2(0.3, 0.15)))).mul(0.4));
    const img = mix(mix(city, land, step(0.5, kind)), mix(wheel, cloud, step(2.5, kind)), step(1.5, kind)).toVar();
    // wear: grain, scratches, dust, vignette, gate weave
    img.mulAssign(hash(frame.add(3)).mul(0.12).add(0.9));
    img.addAssign(hash(floor(uv().mul(vec2(640, 400))).dot(vec2(1, 640)).add(frame.mul(17))).sub(0.5).mul(0.12));
    const sx = hash(floor(t.mul(3)));
    img.addAssign(smoothstep(0.002, 0.0, abs(uv().x.sub(sx))).mul(0.25).mul(step(0.4, hash(floor(t.mul(3)).add(9)))));
    const q = uv().sub(0.5).mul(2); img.mulAssign(smoothstep(1.5, 0.5, length(q)));
    const c = vec3(1.0, 0.95, 0.86).mul(max(img, 0.02)).mul(1.5).toVar();
    // the burn
    const edge = length(p.sub(vec2(0.08, 0.03))).add(mx_noise_float(vec3(p.mul(5), 1.7)).mul(0.18)).add(mx_noise_float(vec3(p.mul(17), 4.1)).mul(0.05));
    const front = burn.mul(1.7).sub(0.25), d = edge.sub(front);
    const on = step(0.001, burn);
    const scorch = smoothstep(0.25, 0.0, d).mul(on), rim = smoothstep(0.05, 0.0, abs(d)).mul(on).mul(smoothstep(1.0, 0.8, burn));
    c.assign(mix(c, c.mul(vec3(0.9, 0.45, 0.15)), scorch));
    c.assign(mix(c, vec3(0.012, 0.012, 0.014).add(vec3(0.5, 0.4, 0.25).mul(beat).mul(smoothstep(0.9, 0.0, r)).mul(0.25)), step(d, 0).mul(on)));
    c.addAssign(vec3(4, 1.4, 0.3).mul(rim));
    return c.mul(gain);
  })();
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(S.w, S.h), mat); screen.position.set(...S.pos); set.root.add(screen);

  // cold light seeping through the dome
  let glow = null;
  if (X.dome) {
    const gm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide });
    const r = length(uv().sub(0.5)).mul(2);
    gm.colorNode = vec3(0.55, 0.7, 1.0).mul(smoothstep(1.0, 0.0, r)).mul(cold).mul(mx_noise_float(vec3(uv().mul(6), t.mul(0.2))).mul(0.3).add(0.8));
    glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 9).rotateX(Math.PI / 2), gm); glow.position.set(X.dome[0], X.dome[1] - 1.0, X.dome[2]); glow.visible = false; set.root.add(glow);
  }

  let state = 'play', k = 0, off = 0, time = 0;
  const base = { bake: W?.bake.value ?? 1, emit: W?.emit.value ?? 1 };
  const apply = () => {
    const dark = Math.min(1, Math.max(0, (k - 0.3) / 0.7)), live = 1 - off;
    burn.value = k; gain.value = live;
    const fl = 0.85 + 0.15 * h1(Math.floor(time * 6)) * (engine.comfort?.flash ?? 1) + 0.1 * Math.sin(time * 1.3);
    if (W) { W.bake.value = base.bake * (1 - 0.72 * dark) * live; W.emit.value = base.emit * (1 - 0.75 * dark) * live; if (W.figGain) W.figGain.value = (1 - 0.4 * dark) * live; }
    drive('screen', 90 * fl * (1 - dark) * live + (k > 0 && k < 1 ? 60 * Math.sin(k * Math.PI) : 0));
    drive('above', 70 * dark * live); drive('exit', 6 * live); drive('spot', (10 + 14 * dark) * live);
    cold.value = dark * live * 0.8; if (glow) glow.visible = cold.value > 0.001;
  };
  const film = v => engine.services.fx?.ambient?.('film')?.set('burn', v);
  apply();
  return {
    update(dt) {
      time += dt; if (state === 'play') t.value += dt;
      if (state !== 'play' && k < 1) { k = Math.min(1, k + dt / 2.5); film(k); }
      if (state === 'off' && off < 1) off = Math.min(1, off + dt * 3);
      beat.value = Math.max(0, beat.value - dt * 2.5);
      apply();
    },
    event(name, args, quiet) {
      if (name === 'filmsnaps') { if (state === 'play') state = 'burnt'; if (quiet) { k = 1; film(1); } }
      else if (name === 'blackout') { state = 'off'; if (quiet) { k = 1; off = 1; } }
      else if (name === 'reset') { state = 'play'; k = 0; off = 0; }
      else if (name === 'beat') beat.value = 1;
      apply();
    },
  };
}
