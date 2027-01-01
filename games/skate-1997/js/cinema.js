// Scripted camera work: the opening bulletin, story briefings, photo ops and the ending.
import * as THREE from 'three';
import { HERO } from './city.js';
import { makeVehicle } from './traffic.js';
import { lerp, sat, smooth, easeInOut, easeOut } from './util.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

export function heroCam(C, push = 0, shakeT = 0, amp = 0) {
  // Fit the 16:9 reference frame; narrower screens keep the skater in view.
  const c = HERO.cam, ref = HERO.W / HERO.H;
  let fov = HERO.fov, yaw = HERO.yaw;
  if (C.aspect < ref - 0.05) {
    const k = sat((ref - C.aspect) / (ref - 0.6));
    fov = lerp(HERO.fov, 30, k);
    const toSk = Math.atan2(HERO.skater.x - c.x, HERO.skater.z - c.z);
    yaw = lerp(HERO.yaw, toSk + 0.01, k);
  }
  fov *= 1 - push;
  const cp = Math.cos(HERO.pitch);
  const jx = (Math.sin(shakeT * 1.7) + Math.sin(shakeT * 2.9) * 0.5) * 0.0025 * amp, jy = Math.sin(shakeT * 2.3 + 1) * 0.002 * amp;
  C.position.set(c.x, c.y, c.z); C.up.set(0, 1, 0);
  C.lookAt(c.x + Math.sin(yaw + jx) * cp * 10, c.y + Math.sin(HERO.pitch + jy) * 10, c.z + Math.cos(yaw + jx) * cp * 10);
  setFov(C, fov);
}
function setFov(C, f) { if (Math.abs(C.fov - f) > 1e-3) { C.fov = f; C.updateProjectionMatrix(); } }
function aim(C, p, l, fov, roll = 0) {
  C.position.set(p[0], p[1], p[2]); C.up.set(0, 1, 0); C.lookAt(l[0], l[1], l[2]); if (roll) C.rotateZ(roll);
  // widen for portrait
  setFov(C, C.aspect < 1.2 ? Math.min(100, fov * (1 + (1.2 - C.aspect) * 0.75)) : fov);
}
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const hand = (p, t, a = 0.02) => [p[0] + Math.sin(t * 1.3) * a, p[1] + Math.sin(t * 1.9 + 1) * a, p[2] + Math.sin(t * 1.1 + 2) * a];

export class Cinema {
  constructor(view, ui, audio) { this.v = view; this.ui = ui; this.audio = audio; this.cur = null; }
  get active() { return !!this.cur; }

  begin(scene) {
    this.stop(true);
    const v = this.v;
    this.cur = scene; scene.t = 0; scene.fired = new Set();
    v.hideCrowd = v.hideMarks = true; v.hideTraffic = scene.hideTraffic ?? true;
    v.extraCars = []; v.override = (C, dt) => scene.cam(C, dt);
    this.ui.cinema(true, scene);
    scene.setup?.();
    scene.update(0);
  }
  stop(silent) {
    const s = this.cur; if (!s) return;
    this.cur = null;
    const v = this.v, f = v.R.fx;
    v.override = null; v.heroState = null; v.hideCrowd = v.hideMarks = v.hideTraffic = v.hideHero = v.forceGreen = v.liveFx = false;
    v.extraCars = null; v.extraHeli = null; v.shadowAt = null; v.keyLight = null;
    f.dof = 0; f.tape = 0; f.fade = 0; f.desat = 0; f.speed = 0; f.vig = 0.35;
    v.clearActors(); v.hero.first = true;
    if (v.game) v.cam.reset(v.game.player);
    this.ui.cinema(false);
    if (!silent) s.done?.();
  }
  skip() { if (this.cur) { if (this.cur.next) this.cur.next(); else this.stop(); } }
  update(dt) {
    const s = this.cur; if (!s) return 0;
    s.t += dt;
    const sdt = s.update(dt) ?? dt;
    if (this.cur === s && s.len && s.t >= s.len) this.stop();
    return sdt;
  }
  once(key, at, fn) { const s = this.cur; if (s.t >= at && !s.fired.has(key)) { s.fired.add(key); fn(); } }
  dof(focus, amt, range = 1.5, fall = 25) { const f = this.v.R.fx; f.dof = amt; f.focus = focus; f.focusRange = range; f.focusFall = fall; }

  // ------------------------------------------------------------ opening
  intro(done) {
    const v = this.v, ui = this.ui, A = this.audio, H = HERO, f = v.R.fx;
    const T1 = 3.2, T2 = 7.4, T3 = 11.6, TF = 15.2, TT = 17.4, TE = 21.2, END = 22.6;
    const hero = { x: 0, y: 0, z: H.skater.z, yaw: -Math.PI / 2, speed: 7, mode: 'ride', steer: 0, hero: 0 };
    let trish, clock = 0;
    // distance still to roll: constant 7 m/s, easing to rest over the last 1.4 s
    const togo = rem => rem > 1.4 ? 4.9 + (rem - 1.4) * 7 : 2.5 * rem * rem;
    const s = {
      kind: 'intro', len: END, done,
      setup: () => {
        v.setMood('overcast', true); v.forceGreen = true; v.heroState = hero; v.hero.first = true;
        trish = v.addActor('trish', -66, -9.2, -Math.PI / 2 + 0.25, { state: 'talk' });
        v.addActor('kel', -58, -11.2, -1.7, { state: 'cross', hi: false });
        v.extraCars.push(makeVehicle('news', -54, -4.9, Math.PI / 2, { extra: true, ai: 'parked' }));
      },
      update: dt => {
        const t = s.t;
        this.once('sting', 0.05, () => { A.play('news'); ui.cineCard('news'); });
        this.once('c1', T1, () => { ui.cineCard(null); ui.newsBug(true, 'SKATE MENACE?', 'Council moves to ban boards'); });
        this.once('l1', T1 + 0.3, () => ui.subtitle('trish', 'Port Hunter council says skateboarders are, and I quote, "a menace on wheels".'));
        this.once('c2', T2, () => { ui.newsBug(true, 'KING ST, THIS AFTERNOON', 'Locals react'); v.hero.first = true; });
        this.once('l2', T2 + 0.2, () => ui.subtitle('trish', 'By Friday every ledge in town could be bolted, and The Yard bulldozed.'));
        this.once('c3', T3, () => { ui.subtitle(null); ui.newsBug(true, null); v.hero.first = true; v.extraCars.length = 0; A.play('riser', 0.6); });
        this.once('l3', T3 + 0.3, () => ui.subtitle('trish', 'We asked one local skater for comment.'));
        this.once('l4', TF - 1.3, () => ui.subtitle(null));
        this.once('freeze', TF, () => { A.play('shutter'); A.play('hit', 0.8); v.doFlash(1); ui.freeze(true); });
        this.once('title', TT, () => { ui.cineCard('title'); A.play('hit', 0.6); A.setMusic('radio'); });
        this.once('out', TE, () => { ui.cineCard(null); ui.freeze(false); ui.newsBug(false); });

        // time ramps down into the freeze and back out of it
        let k = 1;
        if (t > TF - 1.4 && t < TF) k = lerp(1, 0.08, easeInOut((t - (TF - 1.4)) / 1.4));
        else if (t >= TF && t < TE) k = 0;
        else if (t >= TE) k = lerp(0.1, 1, sat((t - TE) / 1));
        const sdt = dt * k; clock += sdt;
        f.tape = t < TF ? 0.55 : t < TE ? 0.25 : 0;
        f.fade = t < T1 ? 1 : t < T1 + 0.4 ? 1 - (t - T1) / 0.4 : 0;
        f.vig = 0.5;
        trish.talk = t > T1 && t < T2;
        for (const a of v.actors) a.hidden = t > T3;

        if (t < T2) { v.hideHero = true; this.dof(2.6, 6); }
        else if (t < T3) {
          v.hideHero = false; const u = t - T2;
          hero.x = -8 - u * 8; hero.z = 1.5; hero.hero = 0; hero.speed = 8; hero.steer = Math.sin(u * 2) * 0.4; hero.pushing = u < 2.2; hero.pushPh = u / 0.62;
          this.dof(5, 3, 3, 30);
        } else {
          v.hideHero = false; hero.pushing = false;
          // arrive exactly on the mark at TF
          const rem = Math.max(0, TF - t), d = togo(rem);
          const after = t > TE ? ((t - TE) ** 2) * 2.2 : 0;
          hero.x = H.skater.x + d - after; hero.z = H.skater.z + Math.sin(rem * 2.2) * 0.35 * sat(rem / 1.5);
          hero.yaw = -Math.PI / 2 + Math.cos(rem * 2.2) * 0.12 * sat(rem / 1.5);
          hero.steer = Math.cos(rem * 2.2) * 0.5 * sat(rem / 1.5); hero.speed = 7;
          hero.hero = t > TE ? 1 - sat((t - TE) / 0.8) : smooth(2.6, 0.5, rem);
          if (t >= TF && t < TE) { hero.x = H.skater.x; hero.z = H.skater.z; hero.yaw = -Math.PI / 2; hero.hero = 1; if (!s.locked) { s.locked = true; v.hero.first = true; v.hero.t = 1; } }
          this.dof(Math.max(2, hero.x - H.cam.x), t > TE ? 8 * (1 - sat((t - TE) / 1)) : 8);
        }
        v.shadowAt = t < T2 ? V3(-62, 0, -8) : V3(hero.x + 8, 0, 0);
        return t >= TF && t < TE ? 0 : sdt;
      },
      cam: C => {
        const t = s.t;
        if (t < T2) { const u = sat((t - T1) / (T2 - T1)); aim(C, hand([-69 + u * 0.6, 1.62, -8.4], t), [-66, 1.5, -9.0], 30); trish.look = { x: C.position.x, y: 0.2, z: C.position.z }; }
        else if (t < T3) { const u = (t - T2) / (T3 - T2); aim(C, hand([hero.x - 4.2 + u * 3.4, 0.7 + u * 0.3, hero.z - 3.4], t, 0.03), [hero.x + 0.5, 0.75, hero.z], 44); }
        else if (t < TE) {
          const rem = Math.max(0, TF - t);
          heroCam(C, t < TF ? lerp(0.3, 0, easeOut(1 - rem / 3.6)) : 0, clock, sat(rem / 1.2));
        } else {
          // swing round behind into the chase camera
          const u = easeInOut((t - TE) / (END - TE)), ang = lerp(-Math.PI / 2 + 0.13, -Math.PI * 1.5, u), r = lerp(5.4, 3.7, u);
          aim(C, [hero.x + Math.sin(ang) * r, lerp(0.7, 1.6, u), hero.z + Math.cos(ang) * r], [hero.x - u * 1.5, lerp(0.85, 1.2, u), hero.z], lerp(H.fov * 1.3, 60, u));
        }
      },
    };
    this.begin(s);
  }

  // Find a clear direction around a point for staging two people.
  clearYaw(x, z, pref = 0) {
    const w = this.v.world, y = w.height(x, z);
    let best = pref, bs = -1;
    for (let i = 0; i < 16; i++) {
      const a = pref + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8);
      const px = Math.cos(a), pz = -Math.sin(a); // camera side
      let sc = w.cast(x, y + 1.4, z, x + px * 5, y + 1.4, z + pz * 5, 0.3, false, 0.5) * 2;
      for (const k of [-1.3, 1.3]) { const qx = x + Math.sin(a) * k, qz = z + Math.cos(a) * k; if (!w.blocked(qx, y + 1, qz, 0.4) && Math.abs(w.height(qx, qz) - y) < 0.3) sc += 1; }
      if (sc > bs + 0.01) { bs = sc; best = a; }
      if (sc >= 4) break;
    }
    return best;
  }

  // ------------------------------------------------------------ dialogue
  talk(lines, o, done) {
    const v = this.v, ui = this.ui, w = v.world;
    const x = o.x, z = o.z, y = w.height(x, z), yaw = this.clearYaw(x, z, o.yaw || 0);
    const fx = Math.sin(yaw), fz = Math.cos(yaw), sx = Math.cos(yaw), sz = -Math.sin(yaw);
    const hero = { x: x - fx * 1.1, y, z: z - fz * 1.1, yaw: yaw + 1.0, speed: 0, mode: 'ride', steer: 0 };
    hero.y = w.height(hero.x, hero.z);
    const cast = {};
    let i = -1, lt = 0, dur = 3;
    const lineDur = l => 1.6 + l[1].length * 0.045;
    const s = {
      kind: 'talk', done, hideTraffic: false,
      setup: () => {
        v.heroState = hero; v.hero.first = true; v.shadowAt = V3(x, y, z);
        const who = [...new Set(lines.map(l => l[0]).filter(k => k !== 'you'))];
        who.forEach((k, n) => {
          const off = who.length > 1 ? (n - (who.length - 1) / 2) * 1.1 : 0;
          const ax = x + fx * 1.1 + sx * off, az = z + fz * 1.1 + sz * off;
          cast[k] = v.addActor(k, ax, az, Math.atan2(hero.x - ax, hero.z - az), { look: hero, state: 'idle' });
        });
        if (v.mood.night > 0.3) v.keyLight = { x: x + sx * 3, y: y + 3.5, z: z + sz * 3, r: 12, c: [1.6, 1.4, 1.2] };
        if (o.title) ui.cineTitle(o.title, o.sub);
        s.next();
      },
      next: () => {
        i++; lt = 0;
        if (i >= lines.length) { this.stop(); return; }
        const [who, text] = lines[i]; dur = lineDur(lines[i]);
        ui.subtitle(who, text);
        for (const k in cast) { const a = cast[k]; a.talk = k === who; a.state = k === who ? (k === 'mayor' || k === 'ranger' ? 'angry' : 'talk') : 'idle'; a.give = k === 'trish' && who === 'you'; }
        hero.shout = false; hero.lookAt = V3(x + fx * 1.1, y + 1.6, z + fz * 1.1);
        this.audio.play('click', 0.5, 0.8);
      },
      update: dt => {
        lt += dt; const who = lines[i]?.[0];
        hero.shout = who === 'you' && Math.sin(lt * 13) > 0.2 && lt < dur - 0.8;
        v.R.fx.fade = Math.max(0, 1 - s.t / 0.35); v.R.fx.vig = 0.5;
        if (lt > dur) s.next();
      },
      cam: C => {
        const who = lines[Math.min(i, lines.length - 1)][0], u = sat(lt / dur), a = cast[who];
        const P = (f, sd, h) => [x + fx * f + sx * sd, y + h, z + fz * f + sz * sd];
        if (i === 0 && o.title && s.t < 2.2) { aim(C, mix3(P(-3.5, 5.5, 2.6), P(-2.5, 4.6, 2.0), easeOut(s.t / 2.2)), P(0, 0, 1.2), 45); this.dof(5.5, 3, 3, 30); return; }
        if (a) { // over the hero's shoulder
          const c = hand(P(-1.9 + u * 0.3, 1.25, 1.6), s.t, 0.015);
          aim(C, c, [a.x, a.y + 1.38, a.z], 32); this.dof(Math.hypot(c[0] - a.x, c[2] - a.z), 5);
        } else {
          const c = hand(P(1.9 - u * 0.3, 1.3, 1.6), s.t, 0.015);
          aim(C, c, [hero.x, hero.y + 1.42, hero.z], 32); this.dof(Math.hypot(c[0] - hero.x, c[2] - hero.z), 5);
        }
      },
    };
    this.begin(s);
  }

  // ------------------------------------------------------------ photo op
  photo(spot, done) {
    const v = this.v, ui = this.ui, p = v.game.player, w = v.world;
    const hero = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, speed: 5, mode: 'ride', hero: 1, steer: 0 };
    let camYaw = p.yaw;
    if (spot.hero) Object.assign(hero, { x: HERO.skater.x, y: 0, z: HERO.skater.z, yaw: -Math.PI / 2 });
    else {
      let best = -1;
      for (let i = 0; i < 12; i++) { const a = p.yaw + i * Math.PI / 6, f = w.cast(p.x, p.y + 1, p.z, p.x + Math.sin(a) * 5, p.y + 0.8, p.z + Math.cos(a) * 5, 0.3, false); if (f > best + 0.01) { best = f; camYaw = a; } if (f >= 1) break; }
      hero.yaw = camYaw; hero.dist = Math.max(2.2, 4.6 * best);
    }
    const s = {
      kind: 'photo', len: 2.6, done, hideTraffic: !!spot.hero,
      setup: () => { v.heroState = hero; v.hero.first = true; v.hero.t = 1; v.forceGreen = !!spot.hero; v.shadowAt = V3(hero.x, hero.y, hero.z); ui.newsBug(true, spot.name.toUpperCase(), 'Pics or it didn\'t happen'); },
      update: () => { this.once('snap', 0.5, () => { this.audio.play('shutter'); v.doFlash(1); ui.freeze(true, spot.hero ? undefined : "'97"); }); v.R.fx.tape = 0.3; return s.t > 0.5 ? 0 : 0.016; },
      cam: C => {
        if (spot.hero) { heroCam(C); this.dof(5.4, 8); return; }
        const d = hero.dist; aim(C, [hero.x + Math.sin(camYaw + 0.25) * d, hero.y + 0.6, hero.z + Math.cos(camYaw + 0.25) * d], [hero.x, hero.y + 0.9, hero.z], 30); this.dof(d, 6);
      },
    };
    this.begin(s);
  }

  // ------------------------------------------------------------ ending
  ending(done) {
    const v = this.v, ui = this.ui, A = this.audio;
    const cx = -128, cz = 40, y = v.world.height(cx, cz);
    const hero = { x: cx, y, z: cz, yaw: 0.9, speed: 0, mode: 'ride', cheer: true };
    const s = {
      kind: 'ending', len: 17, done,
      setup: () => {
        v.setMood('golden', true); v.heroState = hero; v.hero.first = true; v.shadowAt = V3(cx, y, cz);
        ['kel', 'mo', 'trish', 'bazza'].forEach((k, i) => { const a = -1.2 + i * 0.8 + Math.PI; const ax = cx + Math.sin(a) * 2.6, az = cz + Math.cos(a) * 2.6; v.addActor(k, ax, az, a + Math.PI, { state: k === 'bazza' ? 'idle' : 'cheer' }); });
        ui.newsBug(true, 'THE BAN IS OFF', 'Council votes to keep The Yard open');
      },
      update: () => {
        const t = s.t;
        this.once('a', 0.2, () => { ui.subtitle('trish', 'In a stunning backflip, the Mayor now calls skateboarding "a vital part of our community".'); A.play('cheer'); v.fx.confetti(cx, y + 2, cz, 120); });
        this.once('b', 5, () => { ui.subtitle('kel', 'Told ya. Legends, the lot of us.'); v.fx.confetti(cx, y + 2, cz, 120); A.play('cheer'); });
        this.once('c', 8.5, () => { ui.subtitle('mo', 'Burgers are on me. Well. Staff discount.'); });
        this.once('d', 11.5, () => { ui.subtitle('trish', 'And that\'s the news at six. Goodnight, Port Hunter.'); });
        this.once('e', 14.5, () => { ui.subtitle(null); ui.newsBug(false); ui.cineCard('end'); A.play('news', 0.7); });
        v.R.fx.fade = t < 0.6 ? 1 - t / 0.6 : t > 16.3 ? sat((t - 16.3) / 0.7) : 0;
        hero.hero = t > 5 && t < 8.5 ? 1 : 0; hero.cheer = !hero.hero; hero.speed = hero.hero ? 3 : 0;
      },
      cam: C => {
        const t = s.t;
        if (t < 11.5) { const a = lerp(-0.7, 0.7, t / 11.5), r = t > 5 && t < 8.5 ? 3.6 : 6.5; aim(C, [cx + Math.sin(a) * r, y + (r < 4 ? 0.9 : 1.8), cz + Math.cos(a) * r], [cx, y + 1.2, cz], 45); hero.yaw = r < 4 ? a : 1.2; this.dof(r, 4, 2.5); }
        else { const u = easeInOut((t - 11.5) / 5.5); aim(C, mix3([cx, y + 3, cz + 10], [cx + 30, 60, cz + 60], u), mix3([cx, y + 1, cz], [-20, 5, -40], u), 55); this.dof(10, 0); }
      },
    };
    this.begin(s);
  }
}
