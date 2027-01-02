// Character viewer. ?scene=./cast.js&ids=a,b&light=neutral|dramatic|outdoor&view=face|head|body&yaw=0.4&expr=smile&pose=relaxed|t
// Shot names override any of these: "id=a;light=dramatic;view=face;yaw=0.5;expr=joy".
// Also: gx, gy (gaze), zoom, look (engine look preset), state=wet:1+dirt:0.5+glowColor:ff3010, lod, turn (head yaw), debug.
import { install } from '../runtime/cast/index.js';
import { relaxedPose } from '../runtime/cast/rig.js';
import { BONE, makePose } from '../runtime/core/rig.js';
import { studio, frame } from './cast-studio.js';

const both = o => Object.fromEntries(Object.entries(o).flatMap(([k, v]) => k.endsWith('*') ? [[k.slice(0, -1) + 'L', v], [k.slice(0, -1) + 'R', v]] : [[k, v]]));
export const EXPR = {
  neutral: {},
  smile: both({ mouthSmileL: 0.62, mouthSmileR: 0.55, cheekSquintL: 0.7, cheekSquintR: 0.6, 'eyeSquint*': 0.5, browInnerUp: 0.12, 'mouthDimple*': 0.12 }),
  joy: both({ mouthSmileL: 1, mouthSmileR: 0.96, 'mouthDimple*': 0.25, cheekSquintL: 1, cheekSquintR: 0.95, 'eyeSquint*': 0.85, 'eyeBlink*': 0.1, 'browOuterUp*': 0.12, 'mouthUpperUp*': 0.5, 'mouthLowerDown*': 0.2, jawOpen: 0.2 }),
  angry: both({ 'browDown*': 1, 'eyeWide*': 1, 'eyeSquint*': 0.2, noseSneerL: 0.75, noseSneerR: 0.65, mouthUpperUpL: 0.55, mouthUpperUpR: 0.48, 'mouthLowerDown*': 0.1, 'mouthStretch*': 0.12, 'mouthFrown*': 0.5, jawOpen: 0.1, jawForward: 0.2, nostrilDilate: 0.7 }),
  afraid: both({ browInnerUp: 1, browOuterUpL: 0.8, browOuterUpR: 0.72, 'browDown*': 0.28, 'eyeWide*': 0.97, mouthStretchL: 0.45, mouthStretchR: 0.4, 'mouthFrown*': 0.3, 'mouthLowerDown*': 0.12, mouthFunnel: 0.1, jawOpen: 0.2, nostrilDilate: 0.5 }),
  surprised: both({ browInnerUp: 0.7, 'browOuterUp*': 1, 'eyeWide*': 0.85, jawOpen: 0.26, mouthFunnel: 0.3, mouthPucker: 0.25 }),
  sad: both({ browInnerUp: 1, browDownL: 0.4, browDownR: 0.36, 'mouthFrown*': 0.75, mouthShrugLower: 0.55, 'eyeSquint*': 0.15 }),
  blink: both({ 'eyeBlink*': 1 }),
  open: { jawOpen: 0.6 },
  talk: { aa: 0.8, browInnerUp: 0.2 },
  frown: both({ 'browDown*': 0.8, 'mouthPress*': 0.5, 'eyeSquint*': 0.3 }),
  disgust: both({ 'noseSneer*': 0.7, 'mouthUpperUp*': 0.5, 'browDown*': 0.5, 'mouthFrown*': 0.3 }),
};

export function parse(s) { return Object.fromEntries(s.split(/[;,]/).filter(Boolean).map(kv => kv.split('='))); }
const pairs = s => Object.fromEntries(String(s).split(/[+ ]/).filter(Boolean).map(x => { const [k, v] = x.split(':'); return [k, v === undefined ? 1 : isNaN(+v) ? (/^[0-9a-f]{6}$/i.test(v) ? '#' + v : v) : +v]; }));

export default async (engine, params, { THREE }) => {
  const manifest = params.get('manifest') || (params.get('src') === 'repo' ? 'cast/cast.bin' : params.get('src') ? `/lib/${params.get('src')}/cast.bin` : '/lib/cast/cast/cast.bin');
  const cast = await install(engine, { manifest, strict: true, tuning: params.get('tune') ? pairs(params.get('tune')) : undefined });
  const lazy = params.has('lazy'), ids = lazy ? [] : (params.get('ids') || cast.list().join(',')).split(',');
  await cast.load(ids);
  const add = id => { const f = cast.create(id, { lod: +(params.get('lod') || 0) }); engine.scene.add(f.root); return f; };
  const figs = ids.map(add);
  const st = studio(engine, THREE);
  const base = Object.fromEntries(params);

  async function shot(name) {
    const o = { light: 'neutral', view: 'body', yaw: 0.35, pitch: 0.04, expr: 'neutral', pose: 'relaxed', ...base, ...parse(name || '') };
    if (lazy) {
      if (!o.id) return;
      if (!figs.some(f => f.id === o.id)) { while (figs.length) figs.pop().dispose(); cast.trim(); await cast.load([o.id]); figs.push(add(o.id)); }
    }
    const show = o.id ? figs.filter(f => f.id === o.id || String(figs.indexOf(f)) === o.id) : figs;
    for (const f of figs) f.visible = show.includes(f);
    const gap = o.view === 'body' ? (o.pose === 't' ? 2 : 0.8) : o.view === 'bust' ? 0.6 : 0.4;
    show.forEach((f, i) => {
      f.root.position.x = (i - (show.length - 1) / 2) * gap;
      f.setLod(+(o.lod || 0));
      f.pose = makePose(); if (o.pose !== 't') relaxedPose(f.pose, BONE);
      if (o.turn) new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), +o.turn).toArray(f.pose.q, BONE.head * 4);
      f.face = { ...(EXPR[o.expr] || pairs(o.expr)) };
      f.gaze = { yaw: +(o.gx || 0), pitch: +(o.gy || 0), dist: o.view === 'body' ? 0 : 1.2 };
      for (const k in f.state) if (typeof f.state[k] === 'number') f.set(k, 0);
      for (const [k, v] of Object.entries(f.meta.state || {})) f.set(k, v);
      for (const [k, v] of Object.entries(pairs(o.state || ''))) f.set(k, v);
      f.teleport(); f.step(0);
    });
    const f = show[0], cam = engine.camera, c = new THREE.Vector3();
    let size, radius = 0.35;
    if (o.view === 'body') { const h = Math.max(...show.map(f => f.height)); c.set(0, h * 0.5, 0); size = Math.max(h * 1.1, show.length * gap / cam.aspect); radius = Math.max(1.3, show.length * gap * 0.6); }
    else if (o.view === 'hand' || o.view === 'palm') { f.landmark(o.view === 'hand' ? 'backOfHandL' : 'palmL', c); size = 0.24 * f.height / 1.7; if (o.pose === 't') c.x += 0.035 * f.height / 1.7; }
    else {
      f.landmark('eyeL', c); c.x = show.length > 1 ? 0 : f.root.position.x; c.y -= 0.025; c.z -= 0.03;
      size = { face: 0.3, head: 0.42, eyes: 0.11, eye: 0.05, mouth: 0.1, bust: 0.7 }[o.view] || 0.4;
      if (o.view === 'eyes') c.y += 0.025; if (o.view === 'eye') { f.landmark('eyeL', c); }
      if (o.view === 'mouth') f.landmark('mouth', c);
      if (o.view === 'bust') { c.y -= 0.14; radius = 0.8; }
      if (show.length > 1) size = Math.max(size, show.length * gap / cam.aspect);
    }
    size /= +(o.zoom || 1);
    frame(cam, THREE, c, size, +o.yaw, +o.pitch);
    st.set(o.light, c, radius, o.look);
    engine.impl?.debug?.(o.debug || null);
    for (const f of show) f.step(0);
  }
  await shot('');
  return { shot, cast, figs, studio: st };
};
