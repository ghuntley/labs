// Chooses between the gpu and gl backends and remembers WebGPU failures. Imports nothing heavy,
// so asking costs a few kilobytes on devices that end up on WebGL2.

export const FAIL_KEY = 'kit.webgpu.fail';
export const FAIL_TTL_MS = 7 * 24 * 3600 * 1000;
const TIER_ORDER = ['min', 'low', 'medium', 'high', 'ultra'];
const ALIAS = { minimal: 'min', lowest: 'min', potato: 'min', lite: 'min', minimum: 'min', med: 'medium', mid: 'medium', balanced: 'medium', max: 'ultra', epic: 'ultra', cinematic: 'ultra' };

// WebGPU core defaults the engine relies on.
export const REQUIRED_LIMITS = {
  maxTextureDimension2D: 8192, maxSampledTexturesPerShaderStage: 16, maxSamplersPerShaderStage: 16,
  maxStorageBuffersPerShaderStage: 8, maxBindGroups: 4, maxColorAttachmentBytesPerSample: 32,
  maxUniformBufferBindingSize: 65536, maxComputeInvocationsPerWorkgroup: 256, maxComputeWorkgroupStorageSize: 16384,
  maxStorageBufferBindingSize: 134217728,
};

// Modules known to work fully on gpu because they draw only through the engine or not at all.
// Every other module declares itself with `export const gpuReady = true` in runtime/<module>/index.js.
export const READY_MODULES = ['core', 'render', 'webgpu', 'anim', 'face'];
const BUILT_IN = ['core', 'render', 'webgpu'];

// `modules` as given to createEngine: ['cast', 'fx'], 'cast,fx', or { cast: castModule, fx: fxModule }.
export function moduleList(m) {
  if (m == null) return null;
  if (typeof m === 'string') m = m.split(',');
  if (m instanceof Set) m = [...m];
  if (Array.isArray(m)) return m.map(x => String(x).trim()).filter(Boolean).map(name => ({ name, mod: null }));
  return Object.entries(m).filter(([, mod]) => mod !== false && mod != null).map(([name, mod]) => ({ name, mod: typeof mod === 'object' ? mod : null }));
}
const loadModule = name => import(new URL(`../${name}/index.js`, import.meta.url).href);

// Names of the listed modules that are not ready on gpu.
export async function unreadyModules(list, { ready = [], load = loadModule } = {}) {
  list = Array.isArray(list) && list[0]?.name ? list : moduleList(list) || [];
  const ok = await Promise.all(list.map(async ({ name, mod }) => {
    if (ready.includes(name)) return true;
    if (!mod && !/^[a-z0-9_-]+$/i.test(name)) return false;
    let m = mod;
    if (!m && !BUILT_IN.includes(name)) { try { m = await load(name); } catch { m = null; } }
    try {
      const flag = typeof m?.gpuReady === 'function' ? await m.gpuReady() : m?.gpuReady;
      return !!(flag ?? READY_MODULES.includes(name));
    } catch { return false; }
  }));
  return list.filter((_, i) => !ok[i]).map(x => x.name);
}

let decision = { backend: null, reason: 'undecided', adapter: null };
export const lastDecision = () => decision;
export const decide = (backend, reason, adapter = decision.adapter, detail) => (decision = { backend, reason, adapter, ...(detail ? { detail: String(detail).slice(0, 300) } : {}) });

const query = env => new URLSearchParams(env.search ?? (typeof location !== 'undefined' ? location.search : ''));
const store = env => { try { return env.storage !== undefined ? env.storage : globalThis.localStorage || null; } catch { return null; } };
const nav = env => env.navigator || globalThis.navigator || {};
const now = env => env.now ?? Date.now();

// 'gpu' | 'gl' | 'auto'
export function requested(o = {}, env = {}) {
  const g = (query(env).get('gfx') || '').toLowerCase();
  if (g === 'webgpu' || g === 'gpu') return 'gpu';
  if (g === 'webgl' || g === 'webgl2' || g === 'gl') return 'gl';
  if (g === 'auto') return 'auto';
  const b = String(o.backend || 'auto').toLowerCase();
  return b === 'gpu' || b === 'webgpu' ? 'gpu' : b === 'gl' || b === 'webgl' ? 'gl' : 'auto';
}

export function isMobile(n = globalThis.navigator || {}) {
  const ua = n.userAgent || '';
  if (n.userAgentData?.mobile) return true;
  if (/Android|iPhone|iPad|iPod|Mobile|Silk|Kindle/i.test(ua)) return true;
  return /Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1;   // iPadOS reports a desktop UA
}

export function describeAdapter(a) {
  const i = a?.info || {};
  const d = { vendor: i.vendor || '', architecture: i.architecture || '', device: i.device || '', description: i.description || '' };
  d.software = !!(i.isFallbackAdapter || a?.isFallbackAdapter) || /swiftshader|llvmpipe|lavapipe|softpipe|software|basic render/i.test(`${d.vendor} ${d.architecture} ${d.device} ${d.description}`);
  return d;
}
const adapterId = d => d ? `${d.vendor}/${d.architecture}/${d.device}` : '';
const browserId = n => (n.userAgent || '').replace(/\s+/g, ' ').slice(0, 200);

export function rememberedFailure(env = {}) {
  const s = store(env); if (!s) return null;
  try {
    const f = JSON.parse(s.getItem(FAIL_KEY) || 'null');
    if (!f) return null;
    if (now(env) - f.at > FAIL_TTL_MS || f.browser !== browserId(nav(env))) { s.removeItem(FAIL_KEY); return null; }
    return f;
  } catch { return null; }
}
export function rememberFailure(reason, detail, adapter = decision.adapter, env = {}) {
  const s = store(env); if (!s) return;
  try {
    const prev = rememberedFailure(env);
    s.setItem(FAIL_KEY, JSON.stringify({ reason, detail: String(detail || '').slice(0, 300), at: now(env), adapter: adapterId(adapter), browser: browserId(nav(env)), count: (prev?.count || 0) + 1 }));
  } catch { /* storage full or blocked */ }
}
export function forgetFailure(env = {}) { try { store(env)?.removeItem(FAIL_KEY); } catch { /* blocked */ } }

export function missingLimits(limits = {}) {
  return Object.entries(REQUIRED_LIMITS).filter(([k, v]) => limits[k] !== undefined && limits[k] < v).map(([k]) => k);
}

const withTimeout = (p, ms, what) => new Promise((res, rej) => {
  const t = setTimeout(() => rej(new Error(what + ' timed out')), ms);
  Promise.resolve(p).then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
});
export { withTimeout };

// Returns { backend, reason, adapter, handle } where handle is the GPUAdapter when backend is 'gpu'.
export async function choose(o = {}, forced = false, env = {}) {
  const q = query(env), n = nav(env), g = o.gpu || {};
  if (q.has('gfxreset')) forgetFailure(env);
  const want = forced ? 'gpu' : requested(o, env), force = want === 'gpu';
  const no = (reason, adapter = null, detail) => ({ ...decide('gl', reason, adapter, detail), handle: null });
  if (want === 'gl') return no('requested');
  if (!n.gpu) return no('no-webgpu');
  if (!force) {
    if (!g.mobile && isMobile(n)) return no('mobile');
    let t = String(q.get('tier') || o.tier || '').toLowerCase(); t = ALIAS[t] || t;
    const min = TIER_ORDER.indexOf(g.minTier || 'medium');
    if (TIER_ORDER.includes(t) && TIER_ORDER.indexOf(t) < min) return no('low-tier');
    // Only when every module the game uses is ready on gpu. A game that does not say stays on gl.
    const lists = [o.modules, g.modules, g.require].map(moduleList).filter(Boolean);
    if (!lists.length) return no('modules', null, 'createEngine({ modules }) not given');
    const mods = [...new Map(lists.flat().reverse().map(m => [m.name, m])).values()].reverse();
    const miss = mods.length ? await unreadyModules(mods, { ready: g.ready || [], load: env.loadModule }) : [];
    if (miss.length) return { ...no('modules', null, miss.join(',')), missing: miss };
  }
  let a;
  try { a = await withTimeout(n.gpu.requestAdapter({ powerPreference: o.powerPreference || 'high-performance' }), g.timeoutMs || 8000, 'requestAdapter'); }
  catch (e) { return no('no-adapter', null, e.message); }
  if (!a) return no('no-adapter');
  const d = describeAdapter(a);
  if (!force) {
    if (d.software) return no('software-adapter', d);
    const miss = missingLimits(a.limits);
    if (miss.length) return no('limits', d, miss.join(','));
    const f = g.remember === false ? null : rememberedFailure(env);
    if (f && (!f.adapter || f.adapter === adapterId(d))) return no('remembered', d, f.reason);
  }
  return { ...decide('gpu', force ? 'forced' : 'capable', d), handle: a, forced: force };
}

// A canvas that held a WebGPU context cannot take a WebGL one. Swap in a clean copy.
export function swapCanvas(old, replace) {
  if (!old) return old;
  if (replace) { const c = replace(old); if (c) return keepIdentity(old, c); }
  if (!old.cloneNode) return old;
  const c = old.cloneNode(false);
  c.removeAttribute?.('data-engine');
  old.replaceWith?.(c);
  return c;
}

// Carries id, classes and data attributes over to a replacement canvas, whoever made it.
export function keepIdentity(old, c) {
  if (!old || !c || old === c || !old.attributes) return c;
  if (old.id) c.id = old.id;
  for (const k of old.classList || []) c.classList.add(k);
  for (const a of old.attributes) if (a.name.startsWith('data-') && a.name !== 'data-engine') c.setAttribute(a.name, a.value);
  return c;
}
