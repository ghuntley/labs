import test from 'node:test';
import assert from 'node:assert/strict';
import { choose, requested, isMobile, describeAdapter, rememberFailure, rememberedFailure, forgetFailure, missingLimits, swapCanvas, keepIdentity, unreadyModules, moduleList, lastDecision, FAIL_KEY, FAIL_TTL_MS, REQUIRED_LIMITS } from '../runtime/webgpu/select.js';
import { FEATURES, resolveFeatures } from '../runtime/webgpu/tuning.js';

const store = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };
const adapter = (info = { vendor: 'nvidia', architecture: 'ampere' }, limits = REQUIRED_LIMITS) => ({ info, limits, features: new Set() });
const env = (o = {}) => ({ search: o.search || '', storage: o.storage || store(), now: o.now ?? 1e12, navigator: { userAgent: o.ua || 'Mozilla/5.0 (X11; Linux x86_64) Chrome/159', gpu: o.gpu === undefined ? { requestAdapter: async () => o.adapter === undefined ? adapter() : o.adapter } : o.gpu } });
const why = async (o, e, f) => { const r = await choose({ modules: [], ...o }, f, e); return `${r.backend}:${r.reason}`; };

test('query overrides the requested backend', () => {
  assert.equal(requested({}, { search: '' }), 'auto');
  assert.equal(requested({ backend: 'gl' }, { search: '?gfx=webgpu' }), 'gpu');
  assert.equal(requested({ backend: 'gpu' }, { search: '?gfx=webgl' }), 'gl');
  assert.equal(requested({ backend: 'gpu' }, { search: '?gfx=auto' }), 'auto');
  assert.equal(requested({}, { search: '?gfx=gpu' }), 'gpu');
});

test('auto picks capable hardware only', async () => {
  assert.equal(await why({}, env()), 'gpu:capable');
  assert.equal(await why({}, env({ gpu: null })), 'gl:no-webgpu');
  assert.equal(await why({}, env({ adapter: null })), 'gl:no-adapter');
  assert.equal(await why({}, env({ gpu: { requestAdapter: async () => { throw new Error('x'); } } })), 'gl:no-adapter');
  assert.equal(await why({ gpu: { timeoutMs: 10 } }, env({ gpu: { requestAdapter: () => new Promise(() => {}) } })), 'gl:no-adapter');
  assert.equal(await why({}, env({ adapter: adapter({ vendor: 'google', architecture: 'swiftshader' }) })), 'gl:software-adapter');
  assert.equal(await why({}, env({ adapter: adapter({ isFallbackAdapter: true }) })), 'gl:software-adapter');
  assert.equal(await why({}, env({ adapter: adapter(undefined, { ...REQUIRED_LIMITS, maxSampledTexturesPerShaderStage: 8 }) })), 'gl:limits');
  assert.equal(await why({ tier: 'low' }, env()), 'gl:low-tier');
  assert.equal(await why({ tier: 'potato' }, env()), 'gl:low-tier');
  assert.equal(await why({ tier: 'medium' }, env()), 'gpu:capable');
  assert.equal(lastDecision().backend, 'gpu');
  assert.equal(await why({ backend: 'gl' }, env()), 'gl:requested');
});

test('auto needs every module the game uses to be ready on gpu', async () => {
  const mods = { a: { gpuReady: true }, b: {}, c: { gpuReady: async () => true }, d: { gpuReady: () => { throw new Error('x'); } }, anim: { gpuReady: false } };
  const e = { ...env(), loadModule: async n => { if (!mods[n]) throw new Error('404'); return mods[n]; } };
  assert.equal((await choose({}, false, e)).reason, 'modules');
  assert.equal(await why({ modules: ['a', 'c', 'core', 'render'] }, e), 'gpu:capable');
  assert.equal(await why({ modules: 'a,c' }, e), 'gpu:capable');
  const r = await choose({ modules: ['a', 'b', 'missing', 'd'] }, false, e);
  assert.equal(r.backend, 'gl'); assert.equal(r.reason, 'modules'); assert.equal(r.detail, 'b,missing,d');
  assert.equal(await why({ modules: ['anim'] }, e), 'gl:modules');          // a module may opt out
  assert.equal(await why({ modules: ['face'] }, e), 'gpu:capable');         // known neutral
  assert.equal(await why({ modules: { x: { gpuReady: true }, y: false } }, e), 'gpu:capable');
  assert.equal(await why({ modules: { x: {} } }, e), 'gl:modules');
  assert.equal(await why({ modules: ['../core'] }, e), 'gl:modules');
  assert.equal((await choose({ gpu: { require: ['cast'] } }, false, e)).reason, 'modules');
  assert.equal((await choose({ gpu: { require: ['cast'], ready: ['cast'] } }, false, e)).reason, 'capable');
  assert.equal(await why({ modules: ['a'], gpu: { require: ['b'] } }, e), 'gl:modules');
  assert.equal(await why({ modules: ['b'] }, e, true), 'gpu:forced');
  assert.deepEqual(await unreadyModules(['anim', 'face', 'nonexistent']), ['nonexistent']);
  assert.equal(moduleList(undefined), null);
});

test('phones stay on gl unless allowed', async () => {
  const ua = 'Mozilla/5.0 (Linux; Android 15) Mobile Chrome/159';
  assert.ok(isMobile({ userAgent: ua })); assert.ok(isMobile({ userAgent: 'Macintosh', maxTouchPoints: 5 })); assert.ok(!isMobile({ userAgent: 'Macintosh', maxTouchPoints: 0 }));
  assert.equal(await why({}, env({ ua })), 'gl:mobile');
  assert.equal(await why({ gpu: { mobile: true } }, env({ ua })), 'gpu:capable');
});

test('forcing accepts software adapters but still needs one', async () => {
  assert.equal(await why({ tier: 'min' }, env({ adapter: adapter({ architecture: 'swiftshader' }) }), true), 'gpu:forced');
  assert.equal(await why({}, env({ adapter: null }), true), 'gl:no-adapter');
});

test('failures are remembered per adapter and browser, then expire', async () => {
  const storage = store(), e = env({ storage });
  rememberFailure('device-lost', 'boom', describeAdapter(adapter()), e);
  assert.equal(rememberedFailure(e).reason, 'device-lost');
  assert.equal(await why({}, e), 'gl:remembered');
  assert.equal(await why({}, e, true), 'gpu:forced');
  assert.equal(await why({ gpu: { remember: false } }, e), 'gpu:capable');
  assert.equal(await why({}, env({ storage, adapter: adapter({ vendor: 'amd' }) })), 'gpu:capable');
  rememberFailure('health', '', describeAdapter(adapter()), e); assert.equal(rememberedFailure(e).count, 2);
  assert.equal(await why({}, env({ storage, search: '?gfxreset' })), 'gpu:capable');
  rememberFailure('health', '', null, e);
  assert.equal(rememberedFailure(env({ storage, now: 1e12 + FAIL_TTL_MS + 1 })), null);
  rememberFailure('health', '', null, e); assert.equal(rememberedFailure(env({ storage, ua: 'other' })), null);
  storage.setItem(FAIL_KEY, '{broken'); assert.equal(rememberedFailure(e), null);
  rememberFailure('x', '', null, e); forgetFailure(e); assert.equal(rememberedFailure(e), null);
});

test('limits and canvas swap', () => {
  assert.deepEqual(missingLimits({ maxBindGroups: 2 }), ['maxBindGroups']);
  let put = null; const copy = { removeAttribute(a) { this.removed = a; } }, old = { cloneNode: () => copy, replaceWith: c => { put = c; } };
  assert.equal(swapCanvas(old), copy); assert.equal(put, copy);
  const mine = {}; assert.equal(swapCanvas(old, () => mine), mine);
  const el = (id, cls, attrs) => { const set = new Set(cls), at = { ...attrs }; return { id, classList: Object.assign(set, { add: k => Set.prototype.add.call(set, k) }), at, get attributes() { return Object.entries(at).map(([name, value]) => ({ name, value })); }, setAttribute(k, v) { at[k] = v; } }; };
  const a = el('scene', ['view', 'on'], { 'data-quality': 'high', 'data-engine': 'three', width: '9' }), b = swapCanvas(a, () => el('', ['fresh'], {}));
  assert.equal(b.id, 'scene'); assert.deepEqual([...b.classList].sort(), ['fresh', 'on', 'view']); assert.deepEqual(b.at, { 'data-quality': 'high' });
  assert.equal(keepIdentity(a, a), a);
});

test('features scale with tier and accept overrides', () => {
  const t = ['min', 'low', 'medium', 'high', 'ultra'].map(n => FEATURES[n]);
  for (let i = 1; i < t.length; i++) for (const k of ['lights', 'perCluster', 'localShadows', 'probes', 'gi', 'ssr', 'dof', 'sss', 'inset', 'strands']) assert.ok(t[i][k] >= t[i - 1][k], k);
  assert.equal(resolveFeatures('high', {}, '?off=ssr,taa').ssr, 0);
  assert.equal(resolveFeatures('high', {}, '?off=taa').aa, 'fxaa');
  assert.equal(resolveFeatures('high', { shadows: false }).localShadows, 0);
  assert.ok(resolveFeatures('low', { dof: true }).dof > 0);
  assert.ok(resolveFeatures('min', {}, '?on=shadows').cascades > 0);
  assert.equal(resolveFeatures('high', { taau: true }).taau, 0.67);
  assert.equal(resolveFeatures('high', { motionBlur: true }).forceMotionBlur, 0.5);
  assert.deepEqual(resolveFeatures('high', { vol: 12 }).vol, [0.5, 12]);
  assert.equal(resolveFeatures('high', { maxLights: 999 }).lights, 256);
});
