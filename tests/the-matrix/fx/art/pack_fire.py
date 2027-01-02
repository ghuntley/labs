# Builds the fire and explosion flipbooks from CC0 simulations.
#   python3 pack_fire.py <workdir> [outdir]
# Needs g++ (with OpenMP), numpy, scipy, Pillow, OpenCV, OpenEXR, and OpenVDB for Python
# (set VDB_PYTHON to an interpreter that has it, or have `blender` on the PATH). 7z unpacks .rar.
# Set PREVIEW=1 to also write contact sheets into <workdir>. FIRE_ONLY=a,b previews just those sequences.
#
# Sources, all CC0, live under <workdir>/src. Missing Unity sequences are downloaded.
#   Unity Labs free VFX image sequences
#     https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks
#     src/<name>/*.exr, from https://unity3d.com/files/labs/downloads/vfx/assets01/<name>/<name>-sequence-exr.zip
#   JangaFX free VDB animations, downloaded by hand into src/
#     https://jangafx.com/software/embergen/download/free-vdb-animations
#     Gasoline_Explosion_01.rar  https://www.mediafire.com/file/r8dmk4hr8ea0gmm/Gasoline_Explosion_01.rar/file
#     GroundExplosionVDB.zip     https://www.mediafire.com/file/vm64xg0vta64qgl/GroundExplosionVDB.zip/file
#     SmallCampfireVDB.zip       https://www.mediafire.com/file/9xx9icyomy2txv7/SmallCampfireVDB.zip/file
#
# Output
#   fire.webp       smoky blasts: R smoke alpha, G emission, B smoke light premultiplied by alpha
#   flame.webp      clean fire: emission only
#   fire_flow.webp  displacement to the next frame. Same layout at a quarter size, fire above flame.
#   fx/fireatlas.js where each frame sits in its atlas and in the element's own space
# Emission is stored as 1 - exp(-e / ENC).
import glob, hashlib, json, os, re, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2, OpenEXR
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
game = os.path.normpath(os.path.join(here, '../../../../games/the-matrix'))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fire'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(game, 'assets/fx')
src, cache = os.path.join(work, 'src'), os.path.join(work, 'cache')
for d in (src, cache, out): os.makedirs(d, exist_ok=True)
ENC = 1.6
PAD = 8          # empty texels around every frame
FLOWDIV = 4
ONLY = os.environ['FIRE_ONLY'].split(',') if os.environ.get('FIRE_ONLY') else None

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), max(s, 0.1))
def enc(e): return np.minimum(1 - np.exp(-np.maximum(e, 0) / ENC), 0.99)

# ------------------------------------------------------------------ sources
def num(f): return int(re.findall(r'(\d+)\.\w+$', f)[0])
_files = {}
def unity(name):
    if name not in _files:
        d = os.path.join(src, name)
        if not glob.glob(d + '/**/*.exr', recursive=True):
            z = d + '.zip'
            if not os.path.exists(z):
                subprocess.run(['curl', '-sSL', '--retry', '3', '-o', z, f'https://unity3d.com/files/labs/downloads/vfx/assets01/{name}/{name}-sequence-exr.zip'], check=True)
            zipfile.ZipFile(z).extractall(d)
        _files[name] = sorted(glob.glob(d + '/**/*.exr', recursive=True), key=num)
    return _files[name]
def exr(name, i): return list(OpenEXR.File(unity(name)[i]).channels().values())[0].pixels.astype(np.float32)

VDB = {'gas': ('Gasoline_Explosion_01', 'Gasoline_Explosion_01.rar'), 'ground': ('ground_explosion', 'GroundExplosionVDB.zip'), 'camp': ('smallCampfire', 'SmallCampfireVDB.zip')}
def vdbs(kind):
    if kind not in _files:
        d, arc = VDB[kind]; d = os.path.join(src, d)
        if not glob.glob(d + '/**/*.vdb', recursive=True):
            a = os.path.join(src, arc)
            if not os.path.exists(a): sys.exit(f'missing {a}: download it from https://jangafx.com/software/embergen/download/free-vdb-animations')
            os.makedirs(d, exist_ok=True)
            if a.endswith('.zip'): zipfile.ZipFile(a).extractall(d)
            else: subprocess.run([shutil.which('7z') or shutil.which('7zz') or '7za', 'x', '-y', '-o' + d, a], check=True, stdout=subprocess.DEVNULL)
        _files[kind] = sorted(glob.glob(d + '/**/*.vdb', recursive=True), key=num)
    return _files[kind]

def vdb_python():
    if os.environ.get('VDB_PYTHON'): return os.environ['VDB_PYTHON'].split() + [os.path.join(here, 'vdbdump.py')]
    if subprocess.run([sys.executable, '-c', 'import openvdb'], capture_output=True).returncode == 0: return [sys.executable, os.path.join(here, 'vdbdump.py')]
    return ['blender', '-b', '--factory-startup', '--python', os.path.join(here, 'vdbdump.py'), '--']

def vol_exe():
    exe = os.path.join(work, 'vol'); s = os.path.join(here, 'vol.cpp')
    if not os.path.exists(exe) or os.path.getmtime(exe) < os.path.getmtime(s):
        subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', s, '-o', exe], check=True)
    return exe

def render(kind, frames, args, only='density,flames,temperature', drift=0.04):
    """Render VDB frames. `args` is a string or a function of the frame. Returns [(image, (x0, y0))]."""
    exe = vol_exe(); files = vdbs(kind); stamp = hashlib.md5(open(os.path.join(here, 'vol.cpp'), 'rb').read()).hexdigest()
    def job(i):
        a = (args(i) if callable(args) else args) + f' t={i * drift:.2f}'
        return a, os.path.join(cache, hashlib.md5(f'{stamp}{kind}{i}{only}{a}'.encode()).hexdigest()[:16])
    def one(i):
        a, fn = job(i)
        if not os.path.exists(fn):
            raw = fn + '.raw'; env = {k: v for k, v in os.environ.items() if k != 'PYTHONPATH'}
            subprocess.run(vdb_python() + ['--only', only, files[i], raw], check=True, env=env, stdout=subprocess.DEVNULL)
            subprocess.run([exe, raw, fn + '.tmp'] + a.split(), check=True, env={**os.environ, 'OMP_NUM_THREADS': '2'})
            os.remove(raw); os.rename(fn + '.tmp', fn)
        w, h, x, y = np.fromfile(fn, np.int32, 4)
        return np.fromfile(fn, np.float32, offset=16).reshape(h, w, -1), (int(x), int(y))
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 2) // 2)) as ex: return list(ex.map(one, frames))

def on_canvas(fr, chans=None):
    """Place renders on one shared canvas. Returns frames and the pixel position of the origin."""
    x0 = min(o[0] for _, o in fr); y0 = min(o[1] for _, o in fr)
    x1 = max(o[0] + d.shape[1] for d, o in fr); y1 = max(o[1] + d.shape[0] for d, o in fr)
    res = []
    for d, (x, y) in fr:
        if chans is not None: d = d[..., chans]
        c = np.zeros((y1 - y0, x1 - x0, d.shape[2]), np.float32); c[y - y0:y - y0 + d.shape[0], x - x0:x - x0 + d.shape[1]] = d; res.append(c)
    return res, (-x0, -y0)

# ------------------------------------------------------------------ looks
SHEET = 'fext=0 sheet=1 ab=0.12 tk=0.12 tail=4 cap=8 sw=0.6 h0=0.2 hmax=3 var=0.8 rimv=0.6 halo=0.03'
GAS = SHEET + ' emit=0.03 fg=4 pow=2 iso=0.18 h1=3 hp=1.7 rag=0.6 cx=128 cy=128 cz=0'
GROUND = SHEET + ' emit=0.02 fg=0.6 pow=1.5 src=0 iso=1.0 sblur=1 h1=0.6 hp=1.5 rag=0.5 cx=140 cy=150 cz=0'
FIREONLY = 'flames,temperature'

def punch(e, amt, sig):
    """Local contrast on log emission."""
    if amt <= 0: return e
    l = np.log1p(e * 2); return np.maximum(np.expm1(l + amt * (l - blur(l, sig))), 0) / 2

def level(e, q=50, floor=0.03):
    m = e[e > max(e.max() * floor, 1e-4)]
    return float(np.percentile(m, q)) if m.size > 40 else 0.0

def expose(es, target, follow=0.5, q=50, ref=None, lim=(0.3, 4.0)):
    """Gains per frame. follow=0 keeps one gain, follow=1 holds every frame at `target`."""
    lv = np.array([level(e, q) for e in es]); ok = lv > 0
    base = ref or (np.median(lv[ok]) if ok.any() else 1)
    lv = np.where(ok, lv, base); lv = ndimage.gaussian_filter1d(np.log(lv), 1.5, mode='nearest')
    g = np.clip(np.exp(-(lv - np.log(base)) * follow), *lim)
    return target / base * g

def keyed(keys):
    """Source frames from (frame, count) spans: [(4, 0), (40, 20), (90, 8)] spends 20 frames up to 40."""
    f = [keys[0][0]]
    for (a, _), (b, n) in zip(keys, keys[1:]): f += [int(round(a + (b - a) * (i + 1) / n)) for i in range(n)]
    for i in range(1, len(f)): f[i] = max(f[i], f[i - 1] + 1)
    return f

def spaced(a, b, n, curve=1.0):
    """n distinct source frames from a to b; curve > 1 spends more of them early."""
    f = [int(round(a + (b - a) * (i / (n - 1)) ** curve)) for i in range(n)]
    for i in range(1, n): f[i] = max(f[i], f[i - 1] + 1)
    return f

class Seq:
    def __init__(s, name, frames, origin, unit, t=None, anchor=False, loop=0, px=256, even=0.5, cover=1.0, meta=None, tail=1.0):
        s.name, s.frames, s.origin, s.unit = name, frames, origin, unit  # frames: list of HxWx3 (alpha, emission, light)
        s.t = t if t is not None else list(np.linspace(0, 1, len(frames)))
        s.anchor, s.loop, s.px, s.even, s.cover, s.meta, s.tail = anchor, loop, px, even, cover, meta or {}, tail
        s.clean = not any(f[..., 0].max() > 0 for f in frames)

def clean(e): z = np.zeros_like(e); return np.dstack([z, e, z]).astype(np.float32)
def times(f): return [(i - f[0]) / (f[-1] - f[0]) for i in f]

def extent(mask):
    ys, xs = np.where(mask)
    if len(xs) < 10: return None
    return np.array([np.percentile(xs, 0.3), np.percentile(ys, 0.3), np.percentile(xs, 99.7) + 1, np.percentile(ys, 99.7) + 1])

def radius(mask): return float(np.sqrt(mask.sum() / np.pi))

# ------------------------------------------------------------------ smoky blasts from Unity
def unbg(f):
    bg = f[2, 2, :3].copy(); a = f[..., 3]
    return np.maximum(f[..., :3] - bg * (1 - a[..., None]), 0), a

def unity_blast(name, source, n, px, lref, nofire=None, target=1.0, glow=0.5, follow=0.6):
    a0, a1 = 4, 90
    idx = keyed([(a0, 0), (16, round(n * 0.25)), (48, round(n * 0.5)), (a1, round(n * 0.25))]); n = len(idx); E, A, Lm, W = [], [], [], []
    for i in idx:
        c, a = unbg(exr(source, i))
        if nofire:
            c0, _ = unbg(exr(nofire, i)); e = np.maximum(c[..., 0] - c0[..., 0], 0); sm = c0[..., 1]; w = a
        else:
            sm = c[..., 2]
            e = np.maximum(c[..., 0] - np.minimum(sm, lref * a) * 1.15 - 0.004, 0)
            # fire contaminates the blue channel, so trust it only where the flame is faint
            w = a * (1 - sstep(lref * 0.8, lref * 3, e))
        E.append(e); A.append(a); Lm.append(np.minimum(sm / np.maximum(a, 0.04) / lref, 1.2)); W.append(w)
    S = A[0].shape[0] / 400
    g = expose(E, target, follow, q=80, lim=(0.03, 3.0))
    # the opening flash stays hotter than the body
    frames = []
    for k, i in enumerate(idx):
        u = k / (n - 1); a = A[k]
        e = np.power(E[k] * g[k] / target, 0.85) * target * (1 + 0.35 * (1 - sstep(4, 14, i)))
        e = e * (1 - sstep(52, 68, i))
        e = punch(e, 0.35, 6 * S)
        # fill light hidden behind flame from its surroundings and from the silhouette
        w = W[k] + 1e-4
        near = blur(Lm[k] * w, 10 * S) / blur(w, 10 * S)
        hgt = blur(a, 7 * S); gy, gx = np.gradient(hgt)
        syn = np.clip(0.5 + (gy - 0.35 * gx) * 30 * S, 0, 1)
        conf = sstep(0.02, 0.3, blur(w, 10 * S))
        fillv = near * conf + syn * (1 - conf)
        l = Lm[k] * sstep(0.05, 0.5, W[k]) + fillv * (1 - sstep(0.05, 0.5, W[k]))
        l = np.clip(0.65 * l + 0.35 * syn * (0.6 + 0.8 * l), 0, 1)
        # soot around the flames catches their light
        halo = blur(np.minimum(e, 3), 9 * S) * glow * a
        e = e + halo * 0.5
        a = a * (1 - 0.35 * sstep(0.8, 1, u))
        frames.append(np.dstack([a, e, l]).astype(np.float32))
    ys, xs = np.where(A[1] > 0.5); o = (xs.mean(), ys.mean())
    ref = min(range(n), key=lambda k: abs(idx[k] - 22))
    return Seq(name, frames, o, radius(A[ref] > 0.4), times(idx), px=px, even=0.7, tail=0.7, meta={'burn': round((45 - a0) / (a1 - a0), 3)})

# ------------------------------------------------------------------ smoky ground blast
def ground_blast(name, px):
    idx = [7, 9, 11, 14, 17, 20, 23, 26, 30, 34, 39, 44, 49, 54, 59, 64, 70, 76, 83, 89, 95, 101, 107, 114, 121, 128, 135, 143, 150]; n = len(idx)
    fr = render('ground', idx, GROUND + ' ppv=2 pitch=6 yaw=20 ext=0.45 lext=0.3 amb=0.08 clear=0.85 clearAt=1.2 dcut=0.01')
    C, o = on_canvas(fr)
    g = expose([c[..., 0] for c in C], 1.1, 0.5, q=60, lim=(0.5, 2.5))
    frames = []
    for k, c in enumerate(C):
        i = idx[k]; u = k / (n - 1)
        e = punch(c[..., 0] * g[k] * (1 - sstep(62, 90, i)), 0.4, 8)
        a = 1 - (1 - np.minimum(c[..., 1], 0.999)) ** (1.2 + 2.0 * sstep(70, 130, i)); a = a * (1 - 0.3 * sstep(0.85, 1, u))
        l = np.clip((c[..., 2] - 0.1) * 1.25, 0, 1)
        e = e + blur(np.minimum(e, 3), 12) * 0.3 * a
        frames.append(np.dstack([a, e, l]).astype(np.float32))
    ref = min(range(n), key=lambda k: abs(idx[k] - 40))
    b = extent((frames[ref][..., 0] > 0.3) | (frames[ref][..., 1] > 0.3))
    return Seq(name, frames, o, (o[1] - b[1]) / 2, times(idx), anchor=True, px=px, even=0.7, tail=0.75, meta={'burn': round((62 - idx[0]) / (idx[-1] - idx[0]), 3)})

# ------------------------------------------------------------------ clean fire
def gas_seq(name, view, a0, a1, n, px, anchor=False, target=0.85, curve=1.0, kind='gas', look=GAS, follow=0.6, refat=0.4, amt=0.55):
    idx = spaced(a0, a1, n, curve)
    C, o = on_canvas(render(kind, idx, f'{look} ppv=2 {view}', FIREONLY), [0])
    E = [c[..., 0] for c in C]; g = expose(E, target, follow, lim=(0.6, 2.2))
    frames = []
    for k, e in enumerate(E):
        u = k / (n - 1); e = punch(e * g[k], amt, 10)
        die = sstep(0.72, 1.0, u); e = np.maximum(e - die * 1.2, 0) * (1 - die * 0.7)   # burn out from the thin parts
        frames.append(clean(e))
    ref = frames[int(refat * (n - 1))][..., 1] > 0.25
    if anchor:
        b = extent(ref); unit = (o[1] - b[1]) / 2
    else:
        # follow nothing: the origin is the middle of the body at the reference frame
        ys, xs = np.where(ref); o = (xs.mean(), ys.mean()); unit = radius(ref) * 1.1
    return Seq(name, frames, o, unit, times(idx), anchor=anchor, px=px)

def recentre(s, amount=1.0):
    """Remove drift of the body so a free-floating element stays on its particle."""
    cs = []
    for f in s.frames:
        m = f[..., 1] + f[..., 0]; tot = m.sum()
        if tot < 1e-3: cs.append(cs[-1] if cs else np.array(s.origin, float)); continue
        ys, xs = np.mgrid[0:m.shape[0], 0:m.shape[1]]; cs.append(np.array([(m * xs).sum() / tot, (m * ys).sum() / tot]))
    cs = ndimage.gaussian_filter1d(np.array(cs), 3, axis=0, mode='nearest')
    s.origins = [tuple(np.array(s.origin) + (c - np.array(s.origin)) * amount) for c in cs]
    return s

def loop_fade(E, n):
    """Crossfade the extra tail frames into the head."""
    X = len(E) - n; res = [e.copy() for e in E[:n]]
    for i in range(X):
        w = (i + 0.5) / X; m = E[i] * w + E[n + i] * (1 - w)
        res[i] = m * (1 + 0.3 * 4 * w * (1 - w))
    return res

def composite(name, srcs, inst, n, W, H, base, px, fps, target=0.8, occ=0.9, amt=0.55, unit=None):
    """A seamless loop of staggered bursts, layered back to front in emission space."""
    frames = []
    for f in range(n):
        C = np.zeros((H, W), np.float32)
        for (si, ph, x, y, sx, sy, k, a0, a1, rise) in inst:
            S, (ax, ay) = srcs[si]; u = (f / n + ph) % 1.0
            i = (a0 + u * (a1 - a0)) * (len(S) - 1); i0 = int(i); t = i - i0
            img = S[i0] * (1 - t) + S[min(i0 + 1, len(S) - 1)] * t
            grow = 0.7 + 0.3 * (1 - (1 - min(1, u / 0.45)) ** 2)
            M = np.float32([[sx * grow, 0, x - ax * sx * grow], [0, sy * grow, y - rise * u - ay * sy * grow]])
            w = cv2.warpAffine(img, M, (W, H), flags=cv2.INTER_LINEAR)
            env_in = sstep(0, 0.15, u); die = sstep(0.55, 1.0, u)
            e = np.maximum(w[..., 0] - die * 1.6, 0) * k * env_in * (1 - 0.5 * die)
            cov = np.clip(w[..., 1], 0, 1) * occ * env_in * (1 - die) * sstep(0.0, 0.5, e + 0.2 * (1 - die))
            C = C * (1 - cov) + e
        frames.append(C)
    g = target / np.median([level(c) for c in frames[::4]])
    yy = np.arange(H)[:, None].astype(np.float32); xx = np.arange(W)[None, :].astype(np.float32)
    edge = sstep(0, 24, np.minimum(xx, W - 1 - xx)) * sstep(0, 24, yy) * sstep(0, 10, H - 1 - yy)
    frames = [clean(punch(c * g, amt, 12) * edge) for c in frames]
    m = np.mean([f[..., 1] for f in frames], 0) > 0.25; b = extent(m)
    return Seq(name, frames, (W / 2, base), unit or (base - b[1]) / 2, anchor=True, loop=fps, px=px)

def gas_source(view, a0=10, a1=58, step=2):
    idx = list(range(a0, a1 + 1, step))
    C, o = on_canvas(render('gas', idx, f'{GAS} ppv=1.6 {view}', FIREONLY), [0, 4])
    g = 1.0 / np.median([level(c[..., 0]) for c in C[::4]])
    for c in C: c[..., 0] *= g
    return C, o

def pillar(name, n, px):
    srcs = [gas_source('pitch=8 yaw=0'), gas_source('pitch=8 yaw=140')]
    W, H, base = 640, 760, 720; r = np.random.default_rng(11); inst = []
    # back to front: tall bursts behind, shorter ones in front keep the foot filled
    for j in range(6):
        back = j < 3; s = r.uniform(1.05, 1.2)
        inst.append((j % 2, (j / 3 + (0 if back else 0.17)) % 1, W / 2 + r.uniform(-30, 30), base, s * (1 if j % 2 else -1) * 1.1, s * (1.55 if back else 1.05),
                     0.75 if back else 1.15, 0.2 if back else 0.0, 0.95 if back else 0.55, 50 if back else 10))
    return composite(name, srcs, inst, n, W, H, base, px, fps=18)

def carpet(name, n, px):
    srcs = [gas_source('pitch=14 yaw=60'), gas_source('pitch=14 yaw=230')]
    W, H, base = 1100, 520, 480; r = np.random.default_rng(4); inst = []
    order = [3, 1, 5, 0, 6, 2, 4]
    for j, slot in enumerate(order):
        x = (slot - 3) / 3; s = r.uniform(0.9, 1.1) * (1.15 - 0.45 * abs(x) ** 1.5)
        inst.append((j % 2, (slot * 3 % 7) / 7, W / 2 + x * 270 + r.uniform(-15, 15), base - 30 * (1 - j / 6), s * 1.35 * (1 if j % 2 else -1), s * 0.9,
                     0.75 + 0.45 * j / 6, 0.05, 0.6, 10))
    return composite(name, srcs, inst, n, W, H, base, px, fps=18)

def campfire(name, n, px):
    X = n // 4; idx = [20 + 2 * i for i in range(n + X)]
    C, o = on_canvas(render('camp', idx, 'cx=78 cy=78 cz=6 ppv=3 pitch=6 yaw=30 fg=3 emit=0.15 pow=1.8 fext=0.05', 'flames'), [0])
    E = [c[..., 0] for c in C]; g = 1.0 / np.median([level(e) for e in E[::4]])
    E = loop_fade([punch(e * g, 0.3, 8) for e in E], n)
    b = extent(np.mean(E, 0) > 0.2)
    return Seq(name, [clean(e) for e in E], ((b[0] + b[2]) / 2, b[3]), (b[3] - b[1]) / 2, anchor=True, loop=24, px=px, cover=0.8)

def tongue(name, n, px):
    X = n // 4; E = [exr('Flame03-hollow', 160 + i + i // 2)[..., 0] for i in range(n + X)]
    g = 1.0 / np.median([level(e) for e in E[::4]])
    H, W = E[0].shape; yy = np.arange(H)[:, None]; xx = np.arange(W)[None, :]
    edge = sstep(0, 14, H - 1 - yy) * sstep(0, 8, np.minimum(xx, W - 1 - xx))
    E = loop_fade([e * g * edge for e in E], n)
    b = extent(np.mean(E, 0) > 0.2)
    return Seq(name, [clean(e) for e in E], ((b[0] + b[2]) / 2, H - 6), (H - 6 - b[1]) / 2, anchor=True, loop=24, px=px, cover=0.85)

# name -> builder. `px` is the size in texels of one element unit at the reference frame.
SMOKY = {
    'blast1': lambda: unity_blast('blast1', 'Explosion02HD', 28, 150, 0.03),
    'blast2': lambda: unity_blast('blast2', 'Explosion01-light', 24, 115, 0.4, nofire='Explosion01-light-nofire'),
    'blast3': lambda: unity_blast('blast3', 'Explosion00', 20, 100, 0.03),
    'ground': lambda: ground_blast('ground', 140),
}
CLEAN = {
    'roll1': lambda: recentre(gas_seq('roll1', 'pitch=72 yaw=0', 8, 74, 28, 150)),
    'roll2': lambda: recentre(gas_seq('roll2', 'pitch=55 yaw=160 zclip=20 zclips=40', 10, 74, 28, 120)),
    'column': lambda: gas_seq('column', 'pitch=8 yaw=100 sz=1.15', 6, 72, 30, 170, anchor=True),
    'surge': lambda: gas_seq('surge', 'pitch=12 yaw=200 sx=1.2 sy=1.2 sz=0.8', 5, 56, 26, 150, anchor=True),
    'burst': lambda: gas_seq('burst', 'pitch=10 yaw=300', 6, 70, 26, 120, anchor=True, kind='ground', look=GROUND, target=1.0),
    'pillar': lambda: pillar('pillar', 32, 200),
    'carpet': lambda: carpet('carpet', 32, 150),
    'flame': lambda: campfire('flame', 32, 110),
    'tongue': lambda: tongue('tongue', 32, 100),
}

# ------------------------------------------------------------------ framing, flow, packing
def content(f): return (f[..., 0] > 0.02) | (f[..., 1] > 0.03)

def frame_boxes(s):
    n = len(s.frames); H, W = s.frames[0].shape[:2]
    B = [extent(content(f)) for f in s.frames]
    for i in range(n):
        if B[i] is None: B[i] = next((b for b in B[i::-1] if b is not None), None)
        if B[i] is None: B[i] = next(b for b in B if b is not None)
    B = np.array(B, float)
    if s.loop:
        u = np.array([B[:, 0].min(), B[:, 1].min(), B[:, 2].max(), B[:, 3].max()]); B = np.tile(u, (n, 1))
    else:
        # each box also holds its neighbours, so blending never clips
        lo = ndimage.minimum_filter1d(B[:, :2], 5, axis=0, mode='nearest'); hi = ndimage.maximum_filter1d(B[:, 2:], 5, axis=0, mode='nearest')
        B = ndimage.gaussian_filter1d(np.hstack([lo, hi]), 1.2, axis=0, mode='nearest')
    m = 0.06 * s.unit + 3
    return B + np.array([-m, -m, m, m])

def crop(img, b, w, h, interp=cv2.INTER_AREA):
    sx, sy = w / (b[2] - b[0]), h / (b[3] - b[1])
    if sx < 0.8:  # prefilter before shrinking
        img = blur(img, 0.45 / sx)
    M = np.float32([[sx, 0, -b[0] * sx + 0.5 * sx - 0.5], [0, sy, -b[1] * sy + 0.5 * sy - 0.5]])
    return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

def flow_between(a, b):
    def g(f): return (np.clip(f[..., 0] * 0.5 + (1 - np.exp(-f[..., 1])) * 0.8, 0, 1) * 255).astype(np.uint8)
    k = min(1.0, 256 / max(a.shape[:2])); sz = (max(16, int(a.shape[1] * k)), max(16, int(a.shape[0] * k)))
    A, B = cv2.resize(g(a), sz, interpolation=cv2.INTER_AREA), cv2.resize(g(b), sz, interpolation=cv2.INTER_AREA)
    dis = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    fl = dis.calc(A, B, None)
    # carry motion a little past the silhouette
    w = cv2.resize((content(a) | content(b)).astype(np.float32), sz, interpolation=cv2.INTER_AREA)
    ws = blur(w, 6) + 1e-3
    fl = np.dstack([blur(fl[..., c] * w, 6) / ws for c in range(2)]) * sstep(0.0, 0.1, ws)[..., None]
    return cv2.resize(fl, (a.shape[1], a.shape[0]), interpolation=cv2.INTER_LINEAR) / k

def sizes(s, scale):
    if not hasattr(s, 'boxes'): s.boxes = frame_boxes(s)
    res = []
    for i, b in enumerate(s.boxes):
        bw, bh = b[2] - b[0], b[3] - b[1]
        rel = np.sqrt(bw * bh) / (2.4 * s.unit)
        d = s.px * scale / s.unit * np.clip(rel, 0.3, 3) ** -s.even
        if s.tail < 1: d *= 1 - (1 - s.tail) * sstep(s.meta['burn'], s.meta['burn'] + 0.25, s.t[i])  # smoke needs fewer texels
        d = min(d, 1.5)  # never invent much detail
        res.append(tuple(max(16, int(round(v * d / FLOWDIV)) * FLOWDIV) for v in (bw, bh)))
    return res

def prepare(s, scale):
    Z = sizes(s, scale); B = s.boxes; n = len(s.frames); O = getattr(s, 'origins', [s.origin] * n); s.tiles = []
    for i, f in enumerate(s.frames):
        b = B[i]; bw, bh = b[2] - b[0], b[3] - b[1]; w, h = Z[i]
        pre = np.dstack([f[..., 0], f[..., 1], f[..., 2] * f[..., 0]])
        c = crop(pre, b, w, h)
        yy = np.arange(h)[:, None]; xx = np.arange(w)[None, :]
        c = c * sstep(0, 3, np.minimum(np.minimum(xx, w - 1 - xx), np.minimum(yy, h - 1 - yy)))[..., None]
        j = (i + 1) % n if s.loop else min(i + 1, n - 1)
        if j != i:
            fl = flow_between(f, s.frames[j])
            fl = fl - (np.array(O[j]) - np.array(O[i])).astype(np.float32)  # relative to the moving origin
            fl = crop(fl, b, w // FLOWDIV, h // FLOWDIV) / s.unit
        else: fl = np.zeros((h // FLOWDIV, w // FLOWDIV, 2), np.float32)
        ox, oy = O[i]
        rect = (((b[0] + b[2]) / 2 - ox) / s.unit, (oy - (b[1] + b[3]) / 2) / s.unit, bw / 2 / s.unit, bh / 2 / s.unit)
        s.tiles.append({'img': np.dstack([c[..., 0], enc(c[..., 1]), c[..., 2]]), 'flow': fl, 'rect': rect, 'w': w, 'h': h})
    allf = np.concatenate([np.abs(t['flow']).ravel() for t in s.tiles])
    s.flow = float(max(0.02, np.percentile(allf, 99.5)))

def pack(tiles, W):
    """Skyline packing, tallest first. Returns the height used."""
    G = FLOWDIV; sky = np.zeros(W // G, int)
    for t in sorted(tiles, key=lambda t: (-t['h'], -t['w'])):
        w, h = (t['w'] + 2 * PAD) // G, t['h'] + 2 * PAD
        top = ndimage.maximum_filter1d(sky, w, origin=-(w // 2))[:len(sky) - w + 1] if w > 1 else sky
        x = int(np.argmin(top)); y = int(top[x]); sky[x:x + w] = y + h
        t['x'], t['y'] = x * G + PAD, y + PAD
    return int(np.ceil(sky.max() / 16) * 16)

def build(builders):
    seqs = []
    for k, fn in builders.items():
        if ONLY and k not in ONLY: continue
        print('building', k, flush=True); seqs.append(fn())
    return seqs

def layout(seqs, W, Hmax):
    scale = 1.0
    while pack([{'w': w, 'h': h} for s in seqs for w, h in sizes(s, scale)], W) > Hmax: scale *= 0.97
    print('  texel scale', round(scale, 2))
    for s in seqs: prepare(s, scale)
    tiles = [t for s in seqs for t in s.tiles]
    return tiles, pack(tiles, W)

# ------------------------------------------------------------------ preview
STOPS = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1]
COLS = np.array([[0, 0, 0], [60, 14, 6], [128, 46, 20], [200, 84, 32], [240, 124, 46], [250, 158, 62], [251, 190, 84], [252, 220, 112], [253, 242, 170]]) / 255
def ramp(t): return np.stack([np.interp(t, STOPS, COLS[:, i]) for i in range(3)], -1)
def preview(s, path, cols=8):
    n = len(s.frames); O = getattr(s, 'origins', [s.origin] * n)
    B = frame_boxes(s); R = max(max(abs(b[0] - o[0]), abs(b[2] - o[0]), abs(b[1] - o[1]) * (0.6 if s.anchor else 1), abs(b[3] - o[1])) / s.unit for b, o in zip(B, O)); S = 220; cells = []
    for i in np.linspace(0, n - 1, cols * 2).astype(int):
        ox, oy = O[i]; cy = oy - (R * 0.85 * s.unit if s.anchor else 0)
        c = crop(np.dstack([s.frames[i][..., :2], s.frames[i][..., 2] * s.frames[i][..., 0]]), (ox - R * s.unit, cy - R * s.unit, ox + R * s.unit, cy + R * s.unit), S, S)
        a, e, l = c[..., 0:1], c[..., 1], c[..., 2:3]
        t = 1 - np.exp(-e); cov = sstep(0.02, 0.3, t)[..., None] * s.cover
        bg = np.array([0.08, 0.07, 0.06] if s.clean else [0.5, 0.58, 0.58])
        al = a + (1 - a) * cov
        cells.append(ramp(t) + (l * 0.22 + a * 0.03) * (1 - cov) + bg * (1 - al))
    img = np.concatenate([np.concatenate(cells[r * cols:(r + 1) * cols], 1) for r in range(2)], 0)
    Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save(path, quality=90)

def save(arr, name, q):
    p = os.path.join(out, name + '.webp'); a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(p, quality=q, method=6); print(name, a.shape[1], 'x', a.shape[0], os.path.getsize(p) // 1024, 'KB')

def main():
    smoky, clear = build(SMOKY), build(CLEAN)
    if os.environ.get('PREVIEW') or ONLY:
        for s in smoky + clear: preview(s, os.path.join(work, f'p_{s.name}.jpg'))
    if ONLY: return
    W = 2560
    t1, H1 = layout(smoky, W, 2304); t2, H2 = layout(clear, W, 4096)
    A1 = np.zeros((H1, W, 3), np.float32); A2 = np.zeros((H2, W), np.float32)
    F = np.full(((H1 + H2) // FLOWDIV, W // FLOWDIV, 3), 0.5, np.float32)
    meta = {'enc': ENC, 'size': {'fire': [W, H1], 'flame': [W, H2]}, 'seqs': {}, 'frames': []}
    for kind, seqs, yoff in ((1, smoky, 0), (2, clear, H1)):
        for s in seqs:
            ext = np.max([[abs(t['rect'][0]) + t['rect'][2], t['rect'][1] + t['rect'][3]] for t in s.tiles], 0)
            meta['seqs'][s.name] = {'f0': len(meta['frames']), 'n': len(s.tiles), 'kind': kind, 'flow': round(s.flow, 4), 'cover': s.cover,
                                    **({'anchor': 1} if s.anchor else {}), **({'fps': s.loop} if s.loop else {}), 'ext': [round(float(v), 2) for v in ext], **s.meta}
            for i, t in enumerate(s.tiles):
                x, y, w, h = t['x'], t['y'], t['w'], t['h']
                if kind == 1: A1[y:y + h, x:x + w] = t['img']
                else: A2[y:y + h, x:x + w] = t['img'][..., 1]
                fl = np.clip(0.5 + t['flow'] / (2 * s.flow), 0, 1); p = PAD // FLOWDIV
                fl = np.pad(fl, ((p, p), (p, p), (0, 0)), mode='edge')
                fx, fy = x // FLOWDIV - p, (y + yoff) // FLOWDIV - p
                F[fy:fy + fl.shape[0], fx:fx + fl.shape[1], :2] = fl
                meta['frames'].append([x, y, w, h] + [round(float(v), 4) for v in t['rect']] + [round(float(s.t[i]), 4)])
    save(A1, 'fire', int(os.environ.get('Q1', 82))); save(A2, 'flame', int(os.environ.get('Q2', 80))); save(F, 'fire_flow', 80)
    js = ('// Generated by tests/the-matrix/fx/art/pack_fire.py. Do not edit.\n'
          '// frames: [x, y, w, h] in atlas texels, [cx, cy, hw, hh] in element units (y up), time 0..1\n'
          '// kind 1 reads fire.webp, kind 2 reads flame.webp. Emission is stored as 1 - exp(-e / enc).\n'
          f'export const FIRE_ATLAS = {{\n  enc: {ENC}, size: {json.dumps(meta["size"])},\n  seqs: {{\n')
    js += ''.join(f'    {k}: {json.dumps(v)},\n' for k, v in meta['seqs'].items()) + '  },\n  frames: [\n'
    js += ''.join(f'    {json.dumps(f, separators=(",", ":"))},\n' for f in meta['frames']) + '  ],\n};\n'
    open(os.path.join(game, 'fx/fireatlas.js') if len(sys.argv) <= 2 else os.path.join(out, 'fireatlas.js'), 'w').write(js)

main()
