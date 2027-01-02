// Combat presentation: weapon models with moving parts, pickups, world-space markers and the cue overlay.
import * as THREE from '../vendor/three.module.min.js';
import { WEAPONS } from '../core/vocab.js';
import { clamp, damp, smooth } from '../core/util.js';
import { TUNE, GUNS } from './tuning.js';
import { createCues } from './cues.js';
import { tapLock } from './touch.js';
import { sweepArenas } from './props.js';

const W = TUNE.view;
const MODEL = 'assets/combat/weapons.glb';
// Used only until the models arrive, or if they cannot be loaded.
const FALLBACK = { pistol: [0.17, 0.062], deagle: [0.22, 0.07], smg: [0.25, 0.066, [0, 0, 0.125]], rifle: [0.65, 0.078, [0, 0.05, 0.29]], shotgun: [0.66, 0.084, [0, 0.046, 0.32]], minigun: [0.8, 0.01, [0.05, 0.16, 0.29]], lightning_rifle: [0.73, 0.084, [0, 0, 0.3]] };
const MARKS = ['muzzle', 'eject', 'gripL'];

export async function createCombatView(V) {
  const R = V.R, scene = V.scene || R.scene;
  const root = new THREE.Group(); root.name = 'combat'; scene.add(root);
  const templates = {}, waiting = new Set(), pickups = new Map();
  const cues = createCues(V);
  const _v = new THREE.Vector3(), _w = new THREE.Vector3();
  const lit = !!(R.fxLight || R.uniforms);   // the full renderer lights and reflects for us
  let loading = null, material = null, envTex = null, clock = 0;

  const detail = () => (V.q || R.q)?.detail ?? 2;
  const fallbackMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1c, metalness: 0.6, roughness: 0.45 });
  const box = new THREE.BoxGeometry(1, 1, 1);

  // ------------------------------------------------------------ models
  function load() {
    return loading ||= (async () => {
      let src;
      try { src = (await (V.assets || R.assets).gltf(MODEL)).scene; }
      catch (e) { console.warn('combat: weapon models unavailable', e?.message || e); loading = null; return; }
      for (const id of Object.keys(FALLBACK)) {
        const node = src.getObjectByName(id); if (!node) continue;
        const t = { id, parts: [], marks: {}, slide: node.userData.slide || 0, pump: node.userData.pump || 0 };
        for (const k of MARKS) if (Array.isArray(node.userData[k])) t.marks[k] = node.userData[k];
        for (const ch of node.children) {
          const part = ch.userData.part || ch.name.slice(id.length + 1);
          if (MARKS.includes(part)) { t.marks[part] ||= ch.position.toArray(); continue; }
          ch.traverse(m => { if (!m.isMesh) return; m.castShadow = part !== 'glow'; m.receiveShadow = false; m.userData.combatWeapon = true; if (part !== 'glow') material ||= m.material; });
          t.parts.push({ part, node: ch });
        }
        templates[id] = t;
      }
      if (material && !material.userData.lifted) {
        // The atlas carries its own wear, grime and scratches. A small lift keeps dark steel readable in dim sets;
        // renderers without reflections lean less on metal.
        material.userData.lifted = true; material.userData.character = true; material.color.multiplyScalar(lit ? W.weaponLiftLit : W.weaponLift); material.metalness *= lit ? 1 : W.weaponMetalMul; material.aoMapIntensity = W.weaponAO;
        material.userData.finish = { kind: 'metal', imperfect: 0.2, weather: 0, wear: 0 }; material.userData.pom = false;
        for (const t of [material.map, material.normalMap, material.roughnessMap]) if (t) t.anisotropy = 4;
      }
      lightMetal();
      for (const g of waiting) fill(g);
      waiting.clear();
    })();
  }
  // Metal needs something to reflect. Renderers that light the scene with an environment keep theirs.
  function lightMetal() {
    if (!material || lit || material.envMap && material.envMap !== envTex) return;
    if (scene.environment) { if (material.envMap) { material.envMap = null; material.needsUpdate = true; } return; }
    if (material.envMap) return;
    if (!envTex) {
      const w = 64, h = 32, d = new Uint8Array(w * h * 4);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const up = y / (h - 1), strip = Math.max(0, Math.cos(x / w * Math.PI * 6)) ** 6 * (up > 0.55 && up < 0.9 ? 1 : 0);
        const v = clamp((up < 0.5 ? 0.12 + up * 0.3 : 0.3 + (up - 0.5) * 0.7) + strip * 0.6, 0, 1) * 255, i = (y * w + x) * 4;
        d[i] = v * 0.95; d[i + 1] = v; d[i + 2] = v * 0.98; d[i + 3] = 255;
      }
      envTex = new THREE.DataTexture(d, w, h); envTex.mapping = THREE.EquirectangularReflectionMapping; envTex.colorSpace = THREE.SRGBColorSpace;
      envTex.magFilter = envTex.minFilter = THREE.LinearFilter; envTex.needsUpdate = true;
    }
    material.envMap = envTex; material.envMapIntensity = 0.8; material.needsUpdate = true;
  }

  function mark(g, k, p) {
    let m = g.userData[k];
    if (!p) { if (m) { m.removeFromParent(); delete g.userData[k]; } return; }
    if (!m) { m = g.userData[k] = new THREE.Object3D(); m.name = k; g.add(m); }
    m.position.fromArray(p); m.userData.home = [...p];
  }
  function fill(g) {
    const S = g.userData.state, t = templates[S.id]; S.inner.clear(); S.parts = {}; S.glow = null;
    if (!t) {
      const [L, y, grip] = FALLBACK[S.id] || FALLBACK.pistol;
      const m = new THREE.Mesh(box, fallbackMat); m.scale.set(0.035, 0.06, L + 0.04); m.position.set(0, y, L / 2 - 0.02);
      const h = new THREE.Mesh(box, fallbackMat); h.scale.set(0.03, 0.11, 0.05); S.inner.add(m, h);
      mark(g, 'muzzle', [0, y, L]); mark(g, 'eject', [-0.015, y, 0.05]); mark(g, 'gripL', grip);
      return;
    }
    for (const { part, node } of t.parts) {
      const piv = new THREE.Group(); piv.name = part; piv.position.copy(node.position);
      const c = node.clone(true); c.position.set(0, 0, 0); piv.add(c); S.inner.add(piv);
      S.parts[part] = piv; piv.userData.home = piv.position.clone();
      if (part === 'glow') c.traverse(m => { if (m.isMesh) { S.glow = m.material = m.material.clone(); } });
    }
    S.slide = t.slide; S.pump = t.pump; S.low = null; setLod(S, detail() < 1);
    for (const k of MARKS) mark(g, k, t.marks[k]);
  }
  function setLod(S, low) {
    if (!S.parts.lod) low = false;
    if (S.low === low) return; S.low = low;
    for (const k in S.parts) if (k !== 'glow') S.parts[k].visible = (k === 'lod') === low;
  }

  // Weapon model: origin at grip, +Z along the barrel, +Y up. userData.muzzle, eject and gripL are Object3Ds.
  function weapon(id) {
    id = String(id).replace('dual_', ''); if (!WEAPONS[id] || id === 'fists') return null;
    const g = new THREE.Group(); g.name = 'weapon:' + id;
    const inner = new THREE.Group(); g.add(inner);
    const S = { id, inner, parts: {}, kick: 0, shotT: 9, spin: 0, spinV: 0, reload: 0, empty: false, low: null, slide: 0, pump: 0, glow: null, seq: -1 };
    // kept out of enumeration so that cloning or serialising the model stays cheap
    Object.defineProperty(g.userData, 'state', { value: S, enumerable: false });
    g.userData.weapon = id;
    Object.defineProperty(g.userData, 'fire', { value: () => fire(S), enumerable: false });
    Object.defineProperty(g.userData, 'dispose', { value: () => { waiting.delete(g); S.glow?.dispose(); S.glow = null; }, enumerable: false });
    fill(g);
    if (!templates[id]) { waiting.add(g); load(); }
    return g;
  }
  function fire(S) { S.kick = 1; S.shotT = 0; S.spinV = Math.max(S.spinV, 0.8); }

  function animate(g, dt, a) {
    const S = g.userData.state; if (!S) return;
    const H = GUNS[S.id] || GUNS.pistol, P = S.parts, f = a?.f;
    S.shotT += dt; S.kick = damp(S.kick, 0, W.kickRecoverK, dt);
    let reload = 0;
    if (f?.hero) { reload = f.reload > 0 ? 1 - f.reload / f.reloadDur : 0; S.empty = f.ammo <= 0 && !reload; }
    else if (f?.state === 'reload') reload = clamp(f.st / f.dur, 0, 1);
    else if (a?.act && /reload/.test(a.act.clip)) reload = clamp(a.act.t / a.act.dur, 0, 1);
    const kick = S.kick * H.kickM * W.kickModelMul, long = H.cls === 'rifle' || H.cls === 'heavy';
    S.inner.position.z = -kick; S.inner.rotation.x = -kick * W.kickPitchRad * (long ? 0.35 : 1);
    const mz = g.userData.muzzle; if (mz?.userData.home) mz.position.z = mz.userData.home[2] - kick;

    let pump = 0;
    if (S.pump && S.shotT > W.pumpDelaySec && S.shotT < W.pumpDelaySec + W.pumpSec) pump = Math.sin((S.shotT - W.pumpDelaySec) / W.pumpSec * Math.PI) * S.pump;
    if (P.pump) P.pump.position.z = P.pump.userData.home.z - pump;
    const gl = g.userData.gripL; if (gl?.userData.home) gl.position.z = gl.userData.home[2] - pump - kick;
    if (P.slide) {
      let s = S.pump ? pump / S.pump : S.shotT < W.slideSec ? Math.sin(S.shotT / W.slideSec * Math.PI) : 0;
      if (H.cls === 'pistol' && (S.empty || (reload > 0 && reload < 0.8 && S.wasEmpty))) s = 1;
      if (!reload) S.wasEmpty = S.empty;
      P.slide.position.z = P.slide.userData.home.z - s * S.slide;
    }
    if (P.mag) {
      const out = reload > 0 ? smooth((reload - 0.1) / 0.15) * (1 - smooth((reload - 0.55) / 0.2)) : 0;
      P.mag.position.y = P.mag.userData.home.y - out * W.magDropM; P.mag.position.z = P.mag.userData.home.z - out * 0.03;
      P.mag.visible = !S.low && out < 0.98;
    }
    if (P.spin) {
      const want = f?.hero ? f.spin || 0 : a?.base === 'minigun_fire' ? 1 : 0;
      S.spinV = Math.max(want, damp(S.spinV, want, 3, dt)); S.spin = (S.spin + S.spinV * W.spinRadPerSec * dt) % (Math.PI * 2);
      P.spin.rotation.z = S.spin;
    }
    if (S.glow) {
      const charge = reload > 0 ? reload : 1, pulse = 0.85 + 0.15 * Math.sin(clock * W.glowPulseHz * 6.283);
      S.glow.emissiveIntensity = (W.glowIdle * pulse + (W.glowFlash - W.glowIdle) * Math.max(0, 1 - S.shotT / 0.5) * (V.settings?.flash ?? 1)) * (0.2 + 0.8 * charge);
    }
  }

  const heldObj = (a, hand) => { const h = V.figs?.get(a)?.held; const o = h?.[hand ? 'handL' : 'handR']?.obj || h?.handR?.obj; return o?.userData?.state ? o : null; };
  function point(a, k, hand) {
    const m = heldObj(a, hand)?.userData[k]; if (!m) return null;
    m.updateWorldMatrix(true, false); return m.getWorldPosition(_w).toArray();
  }

  // Muzzle flashes, casings and tracers leave from the barrel the player sees.
  const fx = V.fx;
  if (fx && typeof fx.spawn === 'function' && !fx.spawn.combat) {
    const spawn = fx.spawn;
    const wrapped = function (name, o) {
      if (o?.shooter && o.pos) {
        const p = point(o.shooter, name === 'shell' ? 'eject' : 'muzzle', o.hand);
        if (p && Math.hypot(p[0] - o.pos[0], p[1] - o.pos[1], p[2] - o.pos[2]) < W.muzzleSnapM) o = { ...o, pos: p };
      }
      return spawn.call(this, name, o);
    };
    wrapped.combat = true;
    try { fx.spawn = wrapped; } catch { /* frozen */ }
  }

  // Variants the animation library ships without listing them in its metadata (act.alt).
  // The substitution lasts only for the animator's own update.
  const lib = V.anim?.lib;
  const hasClip = n => { try { return !!(lib && typeof lib.get === 'function' && lib.get(n)); } catch { return false; } };
  // A newer animator adapts clips itself. Combat drives its own paired moves. The latest animator respects that
  // and uses the same switch for holds, so only the earlier fallback pairing is turned off.
  const AT = V.anim?.tuning, adaptive = !!AT && 'liftComp' in AT, keepsLift = adaptive && 'contact' in AT;
  if (adaptive && !keepsLift && 'autoPair' in AT) AT.autoPair = false;
  function bridge(an) {
    if (adaptive || !lib || !an || an.combatBridge || typeof an.update !== 'function') return;
    const up = an.update; an.combatBridge = true;
    an.update = function (dt, a, ctx) {
      const act = a?.act, base = a?.base;
      let alt = act?.alt && hasClip(act.alt) ? act.alt : null, cover = null;
      if (base === 'cover_idle' && a.f && !a.f.puppet) { const k = GUNS[a.weapon]?.cls, n = k === 'dual' ? 'cover_dual' : k === 'rifle' || k === 'smg' ? 'cover_rifle' : null; if (n && hasClip(n)) cover = n; }
      if (!alt && !cover) return up.call(this, dt, a, ctx);
      const clip = act?.clip, mirror = act?.mirror;
      if (alt) { act.clip = alt; if (alt.startsWith('dive_')) act.mirror = false; }
      if (cover) a.base = cover;
      try { return up.call(this, dt, a, ctx); } finally { if (alt) { act.clip = clip; act.mirror = mirror; } if (cover) a.base = base; }
    };
  }

  // ------------------------------------------------------------ world markers
  const flat = (geo, color, opacity) => {
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    m.rotation.x = -Math.PI / 2; m.renderOrder = 5; m.visible = false; m.userData.noAO = m.userData.noShadow = m.userData.noDepth = m.userData.noshadow = true; root.add(m); return m;
  };
  const ringGeo = new THREE.RingGeometry(0.86, 1, 40), discGeo = new THREE.CircleGeometry(1, 40), segGeo = new THREE.RingGeometry(0.93, 1, 12, 1, 0, 1.0);
  const lock = new THREE.Group(); lock.visible = false; root.add(lock);
  for (let i = 0; i < 4; i++) { const s = flat(segGeo, 0x3ddc84, 0.7); s.visible = true; s.rotation.z = i * Math.PI / 2; lock.add(s); }
  lock.scale.setScalar(W.lockRingM);
  const danger = flat(discGeo, 0xff3b30, 0.22), dangerEdge = flat(ringGeo, 0xff3b30, 0.85);
  const beamGeo = new THREE.CylinderGeometry(0.006, 0.006, 1, 5, 1, true); beamGeo.rotateX(Math.PI / 2); beamGeo.translate(0, 0, 0.5);
  const beams = [0, 1, 2].map(() => { const b = flat(beamGeo, 0xff3b30, 0.6); b.rotation.x = 0; b.frustumCulled = false; return b; });

  function pickupView(p) {
    let e = pickups.get(p); if (e) return e;
    const g = new THREE.Group(), holder = new THREE.Group(), m = weapon(p.weapon); g.add(holder); holder.add(m);
    const L = (FALLBACK[p.weapon.replace('dual_', '')] || FALLBACK.pistol)[0]; m.position.z = -L * 0.4;
    if (p.weapon.startsWith('dual_')) { const m2 = weapon(p.weapon); m.position.x = 0.08; m2.position.set(-0.08, 0, -L * 0.4); holder.add(m2); }
    const ring = flat(ringGeo, 0x5dffa0, 0.7); g.add(ring); ring.position.y = 0.01;
    if (p.auto) { holder.scale.setScalar(W.pickupScale); const d = flat(discGeo, 0x1fbf6a, 0.25); d.visible = true; d.scale.setScalar(0.6); d.position.y = 0.005; g.add(d); }
    root.add(g); e = { g, holder, ring }; pickups.set(p, e); return e;
  }
  function dropPickup(p, e) { e.g.removeFromParent(); for (const m of e.holder.children) m.userData.dispose?.(); e.ring.material.dispose(); if (p.auto) e.g.children[2].material.dispose(); pickups.delete(p); }

  function world(g, c) {
    const p = g.player, show = !!c.hud && !g.cine && g.ui.hud !== false && TUNE.opts.cues !== false && c.enc?.spec.cues !== false;
    for (const [k, e] of pickups) if (!c.pickups.includes(k)) dropPickup(k, e);
    const canTake = g.can('guns');
    for (const k of c.pickups) {
      const e = pickupView(k);
      if (k.auto) {
        e.g.position.set(k.pos[0], k.pos[1], k.pos[2]); e.holder.position.y = W.pickupHoverM + Math.sin(clock * 2 + k.id) * 0.06; e.holder.rotation.set(0, clock * W.pickupSpinRadPerSec + k.id, 0);
        e.ring.visible = true; e.ring.scale.setScalar(0.7 + Math.sin(clock * 3) * 0.05);
      } else {
        e.g.position.fromArray(k.pos); e.holder.position.y = 0;
        e.holder.rotation.set(k.rest ? 0 : k.spin, k.spin * 0.7, Math.PI / 2, 'YXZ');
        e.ring.visible = show && canTake && k.rest; e.ring.scale.setScalar(0.32); e.ring.material.opacity = 0.35 + 0.2 * Math.sin(clock * 4);
      }
    }
    const L = show && p?.f?.lock; lock.visible = !!(L && L.alive && L.visible);
    if (lock.visible) { const y = g.world.ground(L.pos[0], L.pos[1] + 0.3, L.pos[2])?.y ?? L.pos[1]; lock.position.set(L.pos[0], y + 0.03, L.pos[2]); lock.rotation.y = clock * 1.2; }

    danger.visible = dangerEdge.visible = false; let nb = 0;
    if (show) for (const e of c.fighters) {
      const t = e.f?.tele; if (!t || t.target !== p || !e.alive) continue;
      const u = clamp(1 - t.left / t.dur, 0, 1), r = (e.f.pending?.m || e.f.mv?.m)?.radius;
      if (r && !danger.visible) {
        danger.visible = dangerEdge.visible = true;
        danger.position.set(e.pos[0], e.pos[1] + 0.04, e.pos[2]); dangerEdge.position.copy(danger.position);
        danger.scale.setScalar(Math.max(0.01, r * u)); dangerEdge.scale.setScalar(r);
      }
      if (t.kind === 'shot' && nb < beams.length && (GUNS[e.weapon]?.heavy || !W.aimLineHeavyOnly)) {
        const b = beams[nb++], from = point(e, 'muzzle') || e.at(0.15, 1.4, 0.6);
        b.position.fromArray(from); _v.fromArray(p.chest); b.lookAt(_v); b.scale.set(1 + u, 1 + u, b.position.distanceTo(_v)); b.material.opacity = 0.15 + 0.6 * u; b.visible = true;
      }
    }
    for (let i = nb; i < beams.length; i++) beams[i].visible = false;
  }

  // Best results of the standalone modes.
  const STORE = 'the-matrix.combat-v1', capture = typeof location !== 'undefined' && /[?&](trailer|quick)/.test(location.search);
  let records = {};
  if (!capture) try { const r = JSON.parse(localStorage.getItem(STORE) || '{}'); for (const k in r) if (Number.isFinite(r[k])) records[k] = r[k]; } catch { /* private mode */ }
  const adopt = g => { if (g?.combat && g.combat.records !== records) g.combat.records = records = Object.assign(records, g.combat.records); };

  // Tap an opponent to lock on. The stick's half of the screen listens too, since opponents stand there as well.
  let game = null; const taps = new Map(), TT = TUNE.touch;
  const zones = typeof document !== 'undefined' ? ['lookzone', 'stickzone'].map(id => document.getElementById(id)).filter(Boolean) : [];
  const onTap = {
    pointerdown(e) {
      // a press on the resting stick itself is meant for the stick
      if (e.target?.closest?.('#stick')) return;
      if (taps.size > 3) taps.clear();
      taps.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp, far: 0 });
    },
    pointermove(e) { const t = taps.get(e.pointerId); if (t) t.far = Math.max(t.far, Math.hypot(e.clientX - t.x, e.clientY - t.y)); },
    pointercancel(e) { taps.delete(e.pointerId); },
    pointerup(e) {
      const t = taps.get(e.pointerId); taps.delete(e.pointerId);
      if (!t || e.timeStamp - t.t > TT.tapMs || Math.max(t.far, Math.hypot(e.clientX - t.x, e.clientY - t.y)) > TT.tapSlopPx || !game?.combat?.lockOn) return;
      if (globalThis.__MX__?.dev?.enabled === false) return;
      const r = zones[0].getBoundingClientRect(), cam = V.camera || R.camera;
      tapLock(game.combat, e.clientX - r.left, e.clientY - r.top, a => { _v.fromArray(a.chest).project(cam); return [(_v.x * 0.5 + 0.5) * r.width, (0.5 - _v.y * 0.5) * r.height, _v.z < 1 ? 1 : -1]; });
    },
  };
  for (const z of zones) for (const k in onTap) z.addEventListener(k, onTap[k]);

  function syncOpts() {
    const s = V.settings || R.settings || {};
    if (typeof s.flash === 'number') TUNE.opts.flashMul = s.flash;
    if (typeof s.motion === 'number') TUNE.opts.motionMul = s.motion;
  }

  return {
    root, cues,
    async preload() { syncOpts(); await load(); adopt(V.g || globalThis.__MX__?.g); },
    weapon,
    // World position of a held weapon's muzzle, or null.
    muzzle: (a, hand = 0) => point(a, 'muzzle', hand),
    event(e, g) {
      if (e.type === 'shot') { const o = heldObj(e.actor, e.hand); if (o) { fire(o.userData.state); o.userData.state.fired = true; } }
      else if (e.type === 'stage') lightMetal();
      else if (e.type === 'beat') adopt(g);
      else if (e.type === 'record' && !capture) { adopt(g); try { localStorage.setItem(STORE, JSON.stringify(records)); } catch { /* private mode */ } }
      cues.event(e, g);
    },
    update(g, dt, rdt) {
      clock += dt; syncOpts(); game = g; sweepArenas(scene);
      if (root.parent !== scene) scene.add(root);
      const cam = V.camera || R.camera;
      for (const [a, f] of V.figs) {
        if (!a.visible) continue;
        if (a.f) bridge(f.an);
        for (const s in f.held) {
          const o = f.held[s].obj, S = o?.userData?.state; if (!S) continue;
          // scripted and replicated fire arrives only as an animation
          const act = a.act;
          if (act && act.seq !== S.seq) { S.seq = act.seq; if (/_fire$/.test(act.clip) && !S.fired && (!a.f || a.f.puppet || act.seq !== a.f.seq)) fire(S); }
          S.fired = false;
          if (S.parts.lod) { const d = cam.position.distanceTo(f.fig.root.position); setLod(S, detail() < 1 || (a !== g.player && d > W.lodM + (S.low ? -W.lodHystM : W.lodHystM))); }
          animate(o, dt * (a.timeScale ?? 1), a);
        }
      }
      if (g.combat?.pickups) { g.combat.adaptive = adaptive; g.combat.keepsLift = keepsLift; world(g, g.combat); }
      cues.update(g, rdt);
      if (g.combat) g.combat.ownCues = !!cues.active;
    },
    clear() {
      for (const [k, e] of pickups) dropPickup(k, e);
      lock.visible = danger.visible = dangerEdge.visible = false; for (const b of beams) b.visible = false;
      clock = 0; cues.clear();
    },
    dispose() {
      this.clear(); game = null; waiting.clear();
      for (const z of zones) for (const k in onTap) z.removeEventListener(k, onTap[k]);
      root.traverse(o => o.material?.dispose?.()); root.removeFromParent();
      for (const x of [ringGeo, discGeo, segGeo, beamGeo, box, fallbackMat, envTex]) x?.dispose();
      cues.dispose?.();
    },
  };
}
