// Character viewer. ?scene=./cast.js&ids=a,b&light=neutral|dramatic|outdoor&view=face|head|body&yaw=0.4&expr=smile&pose=relaxed|t
// Shot names override any of these: "id=a;light=dramatic;view=face;yaw=0.5;expr=joy".
import { install } from '../runtime/cast/index.js';
import { relaxedPose } from '../runtime/cast/rig.js';
import { BONE, makePose } from '../runtime/core/rig.js';

const both = o => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => k.endsWith('*') ? [[k.slice(0, -1) + 'L', v], [k.slice(0, -1) + 'R', v]] : [[k, v]]));
export const EXPR = {
  neutral: {},
  smile: both({ 'mouthSmile*': 0.6, 'cheekSquint*': 0.45, 'eyeSquint*': 0.2, browInnerUp: 0.15 }),
  joy: both({ 'mouthSmile*': 0.85, 'cheekSquint*': 0.65, 'eyeSquint*': 0.3, 'browOuterUp*': 0.25, 'mouthUpperUp*': 0.25, 'mouthLowerDown*': 0.2, jawOpen: 0.15 }),
  angry: both({ 'browDown*': 0.9, 'eyeWide*': 0.3, 'eyeSquint*': 0.3, 'noseSneer*': 0.4, 'mouthUpperUp*': 0.3, 'mouthFrown*': 0.3, 'mouthLowerDown*': 0.25, jawOpen: 0.08, nostrilDilate: 0.6 }),
  afraid: both({ browInnerUp: 0.85, 'browDown*': 0.3, 'eyeWide*': 0.7, 'mouthStretch*': 0.45, 'mouthFrown*': 0.2, 'mouthLowerDown*': 0.2, jawOpen: 0.12 }),
  surprised: both({ browInnerUp: 0.65, 'browOuterUp*': 0.8, 'eyeWide*': 0.7, jawOpen: 0.25, mouthFunnel: 0.18 }),
  sad: both({ browInnerUp: 0.8, 'browDown*': 0.2, 'mouthFrown*': 0.55, mouthShrugLower: 0.35, 'eyeBlink*': 0.15 }),
  blink: both({ 'eyeBlink*': 1 }),
  open: { jawOpen: 0.6 },
};

export function parse(s) { return Object.fromEntries(s.split(/[;,]/).filter(Boolean).map(kv => kv.split('='))); }

export default async (engine, params, { THREE }) => {
  const manifest = params.get('manifest') || (params.get('src') === 'repo' ? 'cast/cast.bin' : '/lib/cast/cast/cast.bin');
  const cast = await install(engine, { manifest, strict: true });
  const ids = (params.get('ids') || cast.list().join(',')).split(',');
  await cast.load(ids);
  const figs = ids.map(id => { const f = cast.create(id, { lod: +(params.get('lod') || 0) }); engine.scene.add(f.root); return f; });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(20, 48), new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.9 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; engine.scene.add(ground);
  const fill = new THREE.DirectionalLight(0xffffff, 0.5), rim = new THREE.DirectionalLight(0xffffff, 1);
  engine.scene.add(fill, rim);
  engine.scene.traverse(o => { if (o.isDirectionalLight && o.castShadow) { const c = o.shadow.camera; Object.assign(c, { left: -3, right: 3, top: 3, bottom: -3, near: 40, far: 60 }); c.updateProjectionMatrix(); o.shadow.mapSize.set(2048, 2048); o.shadow.bias = -0.0004; o.shadow.normalBias = 0.01; } });
  const base = Object.fromEntries(params);

  function light(name) {
    const e = engine.env;
    const L = {
      neutral: { sun: [0.5, 0.6, 0.8], si: 2.4, sc: [1, 0.98, 0.95], sky: [0.9, 0.9, 0.95], gr: [0.35, 0.33, 0.3], bg: [0.18, 0.18, 0.19], fill: 0.4, rim: 0.8 },
      dramatic: { sun: [1, 0.35, 0.25], si: 3.2, sc: [1, 0.85, 0.7], sky: [0.12, 0.14, 0.2], gr: [0.04, 0.04, 0.05], bg: [0.01, 0.012, 0.015], fill: 0.05, rim: 2.5 },
      outdoor: { sun: [-0.5, 0.9, 0.5], si: 3.5, sc: [1, 0.95, 0.88], sky: [1.0, 1.25, 1.7], gr: [0.45, 0.4, 0.3], bg: [0.45, 0.6, 0.85], fill: 0, rim: 0 },
    }[name] || {};
    e.sunDir.set(...L.sun).normalize(); e.sunIntensity = L.si; e.sunColor.setRGB(...L.sc); e.sky = L.sky; e.ground = L.gr;
    engine.scene.background = new THREE.Color(...L.bg);
    fill.position.set(-1, 0.2, 1); fill.intensity = L.fill; rim.position.set(-0.8, 0.6, -1); rim.intensity = L.rim;
  }

  function shot(name) {
    const o = { light: 'neutral', view: 'body', yaw: 0.35, pitch: 0.05, expr: 'neutral', pose: 'relaxed', ...base, ...parse(name || '') };
    light(o.light);
    const show = o.id ? figs.filter(f => f.id === o.id || String(figs.indexOf(f)) === o.id) : figs;
    for (const f of figs) f.visible = show.includes(f);
    show.forEach((f, i) => {
      f.root.position.x = (i - (show.length - 1) / 2) * (o.view === 'body' ? (o.pose === 't' ? 2 : 0.9) : 0.4);
      f.pose = makePose(); if (o.pose === 'relaxed') relaxedPose(f.pose, BONE);
      f.face = { ...(EXPR[o.expr] || Object.fromEntries(o.expr.split('+').map(s => { const [k, v] = s.split(':'); return [k, +(v ?? 1)]; }))) };
      f.gaze = { yaw: +(o.gx || 0), pitch: +(o.gy || 0) };
      f.step(0);
    });
    const f = show[0], cam = engine.camera, c = new THREE.Vector3();
    let size;
    if (o.view === 'body') { const h = Math.max(...show.map(f => f.height)); c.set(0, h * 0.5, 0); size = Math.max(h * 1.1, show.length * (o.pose === 't' ? 2 : 0.9) / cam.aspect); }
    else {
      f.landmark('headCenter', c); c.x = 0; c.y -= 0.02; c.z += 0.03;
      size = { face: 0.3, head: 0.45, eyes: 0.12, bust: 0.7 }[o.view] || 0.4;
      if (o.view === 'eyes') c.y = f.measures.eyeHeight; if (o.view === 'bust') c.y -= 0.12;
      size = Math.max(size, show.length * 0.4 / cam.aspect);
    }
    size /= +(o.zoom || 1);
    cam.fov = 25; cam.near = 0.05; cam.far = 100; cam.updateProjectionMatrix();
    const d = size / 2 / Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)), y = +o.yaw, p = +o.pitch;
    cam.position.set(c.x + Math.sin(y) * Math.cos(p) * d, c.y + Math.sin(p) * d, c.z + Math.cos(y) * Math.cos(p) * d); cam.lookAt(c);
  }
  shot('');
  return { shot, cast, figs };
};
