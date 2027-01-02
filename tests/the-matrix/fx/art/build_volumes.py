# Builds the 3D fire sequences played by fx/volume.js.
#   python3 build_volumes.py <workdir> [outdir]
# Needs g++ (with OpenMP), numpy, scipy, OpenCV, Pillow and OpenVDB for Python (set VDB_PYTHON to an
# interpreter that has it, or have `blender` on the PATH).
# PREVIEW=1 writes contact sheets into <workdir>. VOL_ONLY=a,b builds just those sequences.
#
# Sources (CC0), fetched into <workdir>/src when missing:
#   JangaFX free VDB animations  https://jangafx.com/software/embergen/download/free-vdb-animations
#   The download links are listed in SOURCES. If the host refuses scripted downloads, save the
#   archives into <workdir>/src by hand.
#
# Output per sequence, every z slice of every frame tiled left to right and top to bottom. Each
# channel is its own greyscale image, because lossy colour coding would smear unrelated channels
# into one another. Heat and smoke are stored at half size and recombined on load.
#   vol_<name>.webp    signed distance to the flame front, -so..si element units, positive inside
#   vol_<name>_h.webp  sqrt(heat / hmax)
#   vol_<name>_d.webp  sqrt(smoke density / dmax)
#   vol_<name>.json  grid size, the box and time of each frame, and a coarse flow grid per frame
#       (base64 int8 xyz) carrying it onto the next
# vol_noise.webp holds tileable detail noise: billows, ridges, soft fbm.
# vol_detail.webp is a tileable loop of fine structure (8 x 4 frames): R flame, G smoke, B broad flame.
import base64, glob, hashlib, json, os, re, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2
from PIL import Image
from scipy import ndimage

here = os.path.dirname(os.path.abspath(__file__))
game = os.path.normpath(os.path.join(here, '../../../../games/the-matrix'))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/volumes'
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(game, 'assets/fx')
src, cache = os.path.join(work, 'src'), os.path.join(work, 'cache')
for d in (src, cache, out): os.makedirs(d, exist_ok=True)
ONLY = os.environ.get('VOL_ONLY', '').split(',') if os.environ.get('VOL_ONLY') else None

SOURCES = {
    'ground': ('ground_explosion', 'https://www.mediafire.com/file/vm64xg0vta64qgl/GroundExplosionVDB.zip/file'),
    'gas': ('Gasoline_Explosion_01', 'https://www.mediafire.com/file/r8dmk4hr8ea0gmm/Gasoline_Explosion_01.rar/file'),
}
SO, SI, HMAX, DMAX = 0.1, 0.2, 4.0, 1.5

def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def num(f): return int(re.findall(r'(\d+)\.\w+$', f)[0])

# ------------------------------------------------------------------ sources and tools
_files = {}
def vdbs(kind):
    if kind in _files: return _files[kind]
    d, url = SOURCES[kind]; d = os.path.join(src, d)
    if not glob.glob(d + '/**/*.vdb', recursive=True):
        a = os.path.join(src, url.split('/')[-2])
        if not os.path.exists(a):
            page = subprocess.run(['curl', '-sL', '-m', '60', '-A', 'Mozilla/5.0', url], capture_output=True, text=True, errors='ignore').stdout
            m = re.search(r'https://download[^"]+', page)
            if not m: sys.exit(f'could not fetch {url}\nDownload it by hand from https://jangafx.com/software/embergen/download/free-vdb-animations and save it as {a}')
            subprocess.run(['curl', '-sSL', '--retry', '3', '-o', a + '.part', m.group(0)], check=True); os.rename(a + '.part', a)
        os.makedirs(d, exist_ok=True)
        if a.endswith('.zip'): zipfile.ZipFile(a).extractall(d)
        else: subprocess.run([shutil.which('7z') or shutil.which('7zz') or '7za', 'x', '-y', '-o' + d, a], check=True, stdout=subprocess.DEVNULL)
    _files[kind] = sorted(glob.glob(d + '/**/*.vdb', recursive=True), key=num)
    return _files[kind]

def vdb_python():
    if os.environ.get('VDB_PYTHON'): return os.environ['VDB_PYTHON'].split() + [os.path.join(here, 'vdbdump.py')]
    if subprocess.run([sys.executable, '-c', 'import openvdb'], capture_output=True).returncode == 0: return [sys.executable, os.path.join(here, 'vdbdump.py')]
    return ['blender', '-b', '--factory-startup', '--python', os.path.join(here, 'vdbdump.py'), '--']

STAMP = hashlib.md5(open(os.path.join(here, 'vox.cpp'), 'rb').read() + open(os.path.join(here, 'fluid.cpp'), 'rb').read()).hexdigest()
EXE = os.path.join(work, 'vox')
if not os.path.exists(EXE) or os.path.getmtime(EXE) < os.path.getmtime(os.path.join(here, 'vox.cpp')):
    subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(here, 'vox.cpp'), '-o', EXE], check=True)

def vox(*a, threads=2):
    return subprocess.run([EXE, *map(str, a)], check=True, capture_output=True, text=True, env={**os.environ, 'OMP_NUM_THREADS': str(threads)}).stdout
def pmap(fn, xs):
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 2) // 2)) as ex: return list(ex.map(fn, xs))
def key(*a): return os.path.join(cache, hashlib.md5(' '.join(map(str, (STAMP,) + a)).encode()).hexdigest()[:16])

def raw(kind, i):
    fn = os.path.join(cache, f'raw_{kind}_{i}')
    if not os.path.exists(fn):
        env = {k: v for k, v in os.environ.items() if k != 'PYTHONPATH'}
        subprocess.run(vdb_python() + [vdbs(kind)[i], fn + '.tmp'], check=True, env=env, stdout=subprocess.DEVNULL); os.rename(fn + '.tmp', fn)
    return fn

def read_raw(fn, s=2):
    h = np.fromfile(fn, np.int32, 6)
    d = np.memmap(fn, np.float32, 'r', 24, shape=(3, h[2], h[1], h[0]))
    return h[3:].astype(float), np.array(d[:, ::s, ::s, ::s])

def read_vox(fn):
    n = np.fromfile(fn, np.int32, 3); b = np.fromfile(fn, np.float32, 6, offset=12)
    d = np.fromfile(fn, np.float32, offset=36).reshape(3, n[2], n[1], n[0]); return b, d
def write_vox(fn, b, d):
    with open(fn, 'wb') as f: f.write(np.array(d.shape[:0:-1], np.int32).tobytes()); f.write(np.asarray(b, np.float32).tobytes()); f.write(np.asarray(d, np.float32).tobytes())

def args(d): return ' '.join(f'{k}={v:.4f}' if isinstance(v, float) else f'{k}={v}' for k, v in d.items())

def prep(kind, i, a):
    a = f'so={SO} si={SI} t={i * 0.04:.2f} ' + a; fn = key('prep', kind, i, a)
    if not os.path.exists(fn): vox('prep', raw(kind, i), fn + '.tmp', *a.split()); os.rename(fn + '.tmp', fn)
    return fn

def view(fn, a, res=160):
    o = fn + f'.{hashlib.md5(a.encode()).hexdigest()[:8]}.{res}'
    if not os.path.exists(o): vox('view', fn, o, f'res={res}', f'so={SO}', *a.split())
    return np.fromfile(o, np.float32).reshape(res, res, 3)

def level(e, q=50):
    m = e[e > max(e.max() * 0.03, 1e-3)]
    return float(np.percentile(m, q)) if m.size > 30 else 0.0

def keyed(keys):
    f = [keys[0][0]]
    for (a, _), (b, n) in zip(keys, keys[1:]): f += [int(round(a + (b - a) * (i + 1) / n)) for i in range(n)]
    return f

# ------------------------------------------------------------------ sequences
# The shading constants shared with fx/volume.js (LOOK there must match).
MODEL = 'sw=0.012 sheet=1 cap=6 tail=0.06 tk=8 body=1.5 ab=8 ext=25 clear=0.85 clearAt=0.8'

class Seq:
    def __init__(s, name, idx, files, dims, burn, anchor=False, look='', cam=''):
        s.name, s.idx, s.files, s.dims, s.burn, s.anchor, s.look, s.cam = name, idx, files, dims, burn, anchor, (MODEL + ' ' + look).strip(), cam

def calibrate(s, target, follow=0.6, lim=(0.5, 2.5), q=50, fade=None, extra=None):
    """Scale heat per frame so the median emission sits near `target`."""
    views = pmap(lambda f: [view(f, f'{s.look} {s.cam} yaw={y}', 128)[..., 0] for y in (0, 120)], s.files)
    lv = np.array([level(np.concatenate([v.ravel() for v in vs]), q) for vs in views])
    ok = lv > lv.max() * 0.05; base = np.median(lv[ok]); lv = np.where(ok, lv, base)
    g = np.clip(np.exp(-ndimage.gaussian_filter1d(np.log(lv / base), 1.2, mode='nearest') * follow), *lim) * target / base
    res = []
    for k, f in enumerate(s.files):
        b, d = read_vox(f); i = s.idx[k]
        d[1] *= g[k] * (extra(i) if extra else 1)
        if fade: d[1] *= 1 - sstep(fade[0], fade[1], i)
        o = key('cal', f, round(float(g[k]), 4), fade, extra(i) if extra else 1); write_vox(o, b, d); res.append(o)
    s.files = res
    return s

GROUND = 'src=1 iso=1.0 sblur=1 h0=0.2 h1=0.6 hp=1.5 hmax=3 hr=5 var=0.7 rimv=0.5 rag=0.5 fine=0.8 core=0.8'

def survey(kind, i):
    """Centre, spread and density level of the head of one frame."""
    fn = os.path.join(cache, f'survey_{kind}_{i}.json')
    if os.path.exists(fn): return json.load(open(fn))
    o, d = read_raw(raw(kind, i)); D, F = d[0], d[1]
    d98 = float(np.percentile(D[D > 0.003], 98))
    w = np.clip(D / d98, 0, 1) * (D > d98 * 0.25) + ((F > 1.0) * 1.0 if kind == 'ground' else (d[2] > 0.18) * 1.0)
    prof = w.sum((1, 2)); c = np.cumsum(prof) / prof.sum()
    top = np.searchsorted(c, 0.97)
    # the head: everything above a cut that leaves the stem behind
    zz, yy, xx = np.nonzero(w > 0); ww = w[zz, yy, xx]
    P = np.stack([xx, yy, zz], 1) * 2.0 + o
    spread = np.sqrt(np.average((P[:, :2] - np.average(P[:, :2], 0, ww)) ** 2, 0, ww).mean())
    ztop = top * 2 + o[2]; keep = P[:, 2] > ztop - 3.2 * spread
    ctr = np.average(P[keep], 0, ww[keep])
    r = [float(ctr[0]), float(ctr[1]), float(ctr[2]), float(spread), d98, float(ztop)]
    json.dump(r, open(fn, 'w')); return r

def burst(name='burst', n=88):
    """A free-floating body of burning fuel that chars into lingering smoke."""
    idx = keyed([(12, 0), (24, 4), (60, 10), (76, 4), (124, 5)])
    T = ndimage.gaussian_filter1d(np.array(pmap(lambda i: survey('ground', i), idx)), 1.5, axis=0, mode='nearest')
    ref = T[idx.index(min(idx, key=lambda i: abs(i - 36))), 3]
    def one(k):
        i = idx[k]; cx, cy, cz, sp, d98, top = T[k]
        u = 1.9 * ref * (sp / ref) ** 0.8
        cz = max(cz, 0.75 * u)
        return prep('ground', i, f'{GROUND} fit=1 margin=0.1 nx={n} ny={n} nz={n} ' + args(dict(cx=float(cx), cy=float(cy), cz=float(cz), unit=float(u), mr=float(1.3 * u), mzb=0.85, mzs=1.1, msoft=0.35, mrag=0.3, dg=float(0.9 / d98), dcut=0.03)))
    s = Seq(name, idx, pmap(one, range(len(idx))), (n, n, n), burn=(64 - idx[0]) / (idx[-1] - idx[0]), cam='half=1.7 pitch=10')
    s.grow = [float((T[k, 3] / ref) ** 0.8) for k in range(len(idx))]
    return calibrate(s, 0.95, 0.6, fade=(64, 80), extra=lambda i: 1 + 0.4 * (1 - float(sstep(12, 26, i))))

def ground(name='ground', n=(80, 96, 80)):
    idx = keyed([(6, 0), (18, 4), (60, 11), (84, 4), (140, 5)])
    def one(i):
        d98 = survey('ground', i)[4]; dg = float(np.clip(0.6 / d98, 1.0, 14))
        return prep('ground', i, f'{GROUND} fit=1 margin=0.12 ground=1 cx=140 cy=150 cz=0 unit=62 nx={n[0]} ny={n[1]} nz={n[2]} dg={dg:.3f} dcut=0.02')
    s = Seq(name, idx, pmap(one, idx), n, burn=(60 - idx[0]) / (idx[-1] - idx[0]), anchor=True, cam='half=2.4 vy=2.0 pitch=6')
    return calibrate(s, 1.0, 0.5, q=60, fade=(62, 88), extra=lambda i: 1 + 0.3 * (1 - float(sstep(6, 16, i))))

GAS = 'src=2 iso=0.18 sblur=0.7 h0=0.2 h1=3 hp=2.0 hmax=3 var=0.9 rimv=0.6 rag=0.6'

def fuel(name='fuel', n=88):
    """Folded, lacy gasoline fire that tears into separate pockets."""
    idx = keyed([(8, 0), (20, 4), (62, 13), (78, 4), (90, 2)])
    T = ndimage.gaussian_filter1d(np.array(pmap(lambda i: survey('gas', i), idx)), 1.5, axis=0, mode='nearest')
    ref = T[idx.index(min(idx, key=lambda i: abs(i - 30))), 3]
    def one(k):
        i = idx[k]; cx, cy, cz, sp, d98, top = T[k]
        u = 1.9 * ref * (sp / ref) ** 0.8
        cz = max(cz, 0.8 * u)
        return prep('gas', i, f'{GAS} fit=1 margin=0.1 nx={n} ny={n} nz={n} ' + args(dict(cx=float(cx), cy=float(cy), cz=float(cz), unit=float(u), mr=float(1.35 * u), mzb=0.9, mzs=1.1, msoft=0.35, mrag=0.3, dg=float(min(0.9 / d98, 4)), dcut=0.03)))
    s = Seq(name, idx, pmap(one, range(len(idx))), (n, n, n), burn=(68 - idx[0]) / (idx[-1] - idx[0]), cam='half=1.7 pitch=10')
    s.grow = [float((T[k, 3] / ref) ** 0.8) for k in range(len(idx))]
    return calibrate(s, 0.9, 0.6, fade=(66, 84), extra=lambda i: 1 + 0.3 * (1 - float(sstep(8, 22, i))))

SEQS = {'burst': burst, 'ground': ground, 'fuel': fuel}

# ------------------------------------------------------------------ fine detail
def vol_exe():
    exe = os.path.join(work, 'vol'); s = os.path.join(here, 'vol.cpp')
    if not os.path.exists(exe) or os.path.getmtime(exe) < os.path.getmtime(s):
        subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', s, '-o', exe], check=True)
    return exe

def closeup(kind, i, a, res=384):
    o = os.path.join(cache, 'det_' + hashlib.md5(f'{kind}{i}{a}{res}'.encode()).hexdigest()[:12])
    if not os.path.exists(o): subprocess.run([vol_exe(), raw(kind, i), o + '.tmp', f'w={res}', f't={i * 0.04:.2f}', *a.split()], check=True, env={**os.environ, 'OMP_NUM_THREADS': '2'}); os.rename(o + '.tmp', o)
    return np.fromfile(o, np.float32).reshape(res, res, 5)

def highpass(a, m, sig):
    """Band above `sig` pixels, measured only inside mask m."""
    w = cv2.GaussianBlur(m, (0, 0), sig) + 1e-3
    return (a - cv2.GaussianBlur(a * m, (0, 0), sig) / w) * m

def layered(layers):
    """Stack (value, mask) layers, the first on top, so gaps in one are filled by the next."""
    v, m = layers[0]
    for o, om in layers[1:]: v = v + o * (1 - m); m = m + om * (1 - m)
    return v

def tileable(a):
    """Cross-fade with a copy shifted by half, keeping contrast in the overlap."""
    n = a.shape[0]; b = np.roll(a, (n // 2, n // 2), (0, 1)); y, x = np.mgrid[0:n, 0:n] / (n - 1) * 2 - 1
    w = sstep(0.0, 0.45, 1 - np.maximum(abs(x), abs(y)))
    return (a * w + b * (1 - w)) / np.sqrt(w * w + (1 - w) ** 2)

def track(kind, idx):
    """A steady path through the frames: a straight line fitted to their centres."""
    T = np.array(pmap(lambda i: survey(kind, i), idx)); x = np.array(idx, float)
    return np.stack([np.polyval(np.polyfit(x, T[:, c], 1), x) for c in range(T.shape[1])], 1)

def between(a, b, t):
    """Frame part way from a to b, carried along the optical flow."""
    g = lambda x: (np.clip(x * 0.15 + 0.5, 0, 1) * 255).astype(np.uint8)
    f = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM).calc(g(a), g(b), None)
    f = cv2.GaussianBlur(f, (0, 0), 4); yy, xx = np.mgrid[0:a.shape[0], 0:a.shape[1]].astype(np.float32)
    A = cv2.remap(a, xx - f[..., 0] * t, yy - f[..., 1] * t, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    B = cv2.remap(b, xx + f[..., 0] * (1 - t), yy + f[..., 1] * (1 - t), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return A * (1 - t) + B * t

def slow(seq, k):
    out_ = []
    for i in range(len(seq) - 1):
        out_.append(seq[i]); out_ += [between(seq[i], seq[i + 1], j / k) for j in range(1, k)]
    return out_ + [seq[-1]]

def detail(n=32, res=256):
    X = 8; vol_exe(); N = (n + X) // 2 + 1
    FL = 'fext=0 sheet=1 ab=0.12 tk=0.12 tail=4 cap=8 sw=0.6 h0=0.2 hmax=3 var=0.5 rimv=0.4 halo=0.03 emit=0.03 fg=4 pow=2 iso=0.18 h1=3 hp=1.7 rag=0.6'
    fi = [22 + k for k in range(N)]; si = [66 + 2 * k for k in range(N)]
    FT, ST = track('gas', fi), track('ground', si)
    soft = lambda m: cv2.GaussianBlur(cv2.erode(m.astype(np.float32), np.ones((9, 9), np.uint8)), (0, 0), 4)
    def fl(k):
        cx, cy, cz, sp, d98, top = FT[k]; fine, broad = [], []
        for yaw, pitch in ((30, 70), (150, 60), (260, 40), (90, 20)):
            e = closeup('gas', fi[k], f'{FL} cx={cx:.1f} cy={cy:.1f} cz={cz:.1f} half={sp * 1.25:.1f} pitch={pitch} yaw={yaw}')[..., 0]
            lv = max(level(e), 1e-4); m = soft(e > lv * 0.1); l = np.log1p(2 * e / lv)
            fine.append((highpass(l, m, 10), m)); broad.append((highpass(l, m, 32), m))
        return layered(fine), layered(broad)
    def sm(k):
        cx, cy, cz, sp, d98, top = ST[k]; L = []
        for yaw in (40, 130, 220, 310):
            d = closeup('ground', si[k], f'emit=0 fext=0 ext=0.5 lext=0.35 amb=0.05 dg={0.6 / d98:.2f} cx={cx:.1f} cy={cy:.1f} cz={cz:.1f} half={sp * 1.2:.1f} pitch=10 yaw={yaw}')
            m = soft(d[..., 1] > 0.6); L.append((highpass(d[..., 2], m, 20), m))
        return layered(L)
    A = pmap(fl, range(N)); B = pmap(sm, range(N))
    chans = []
    for seq in ([a[0] for a in A], B, [a[1] for a in A]):
        sd = np.mean([s.std() for s in seq]) + 1e-6
        seq = slow([cv2.resize((s / sd).astype(np.float32), (res, res), interpolation=cv2.INTER_AREA) for s in seq], 2)
        seq = [tileable(s) for s in seq]
        out_ = seq[:n]
        for k in range(X):
            w = (k + 0.5) / X; out_[k] = (seq[k] * w + seq[n + k] * (1 - w)) / np.sqrt(w * w + (1 - w) ** 2)
        chans.append(out_)
    img = np.zeros((4 * res, 8 * res, 3), np.float32)
    for k in range(n):
        for c in range(3): img[(k // 8) * res:(k // 8 + 1) * res, (k % 8) * res:(k % 8 + 1) * res, c] = chans[c][k] * 0.2 + 0.5
    p = os.path.join(out, 'vol_detail.webp'); Image.fromarray(u8(img)).save(p, quality=85, method=6); print(f'  vol_detail.webp {os.path.getsize(p) / 1024:.0f} KB')

# ------------------------------------------------------------------ packing
def u8(a): return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)

def sheet(slices, path, q, maxw=4096, cols=None):
    """Tile (n, h, w[, 3]) slices into one image. Returns the number of columns."""
    n, h, w = slices.shape[:3]
    cols = cols or max(1, min(n, maxw // w, int(np.ceil(np.sqrt(n * h / w))))); rows = -(-n // cols)
    img = np.zeros((rows * h, cols * w) + slices.shape[3:], np.uint8)
    for i in range(n): img[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = slices[i]
    Image.fromarray(img).save(path, quality=q, method=6)
    print(f'  {os.path.basename(path)} {img.shape[1]}x{img.shape[0]} {os.path.getsize(path) / 1024:.0f} KB')
    return cols

def pack(s):
    n = len(s.files); fd = tuple(max(6, d // 8) for d in s.dims)
    def fl(k):
        if k == n - 1: return np.zeros(fd[::-1] + (3,), np.float32)
        o = key('flow', s.files[k], s.files[k + 1], fd)
        if not os.path.exists(o): vox('flow', s.files[k], s.files[k + 1], o, f'nx={fd[0]}', f'ny={fd[1]}', f'nz={fd[2]}', f'so={SO}', f'si={SI}')
        return np.fromfile(o, np.float32).reshape(fd[::-1] + (3,))
    F = np.stack(pmap(fl, range(n))); fmax = float(max(0.02, np.percentile(np.abs(F[:-1]), 99.7)))
    frames, sl = [], []
    for k, f in enumerate(s.files):
        b, (S, H, D) = read_vox(f)
        # heat matters only around the front; carry it a little way out so filtering stays clean
        near = S > -SO * 0.98
        if near.any():
            dist, ix = ndimage.distance_transform_edt(~near, return_indices=True)
            H = H[tuple(ix)] * (1 - sstep(2, 6, dist))
        else: H = H * 0
        sl.append(np.stack([(S + SO) / (SO + SI), np.sqrt(np.maximum(H, 0) / HMAX), np.sqrt(np.maximum(D, 0) / DMAX)]).astype(np.float32))
        t = (s.idx[k] - s.idx[0]) / (s.idx[-1] - s.idx[0])
        cell = float(np.prod(b[3:] - b[:3])) / S.size
        fr = {'t': round(t, 4), 'box': [round(float(v), 4) for v in b], 'e': round(float((H * (S > 0)).sum() * cell), 4)}
        # radius around the middle of the box that holds the content, so turned bodies keep tight bounds
        zz, yy, xx = np.nonzero(((S > -0.03) | (D > 0.05))[::2, ::2, ::2])
        if zz.size:
            P = (np.stack([xx, yy, zz], 1) * 2 + 0.5) / np.array(s.dims) - 0.5
            fr['r'] = round(float(np.percentile(np.linalg.norm(P * (b[3:] - b[:3]), axis=1), 99.5)) + 0.08, 3)
        if hasattr(s, 'grow'): fr['g'] = round(s.grow[k], 3)
        frames.append(fr)
    cols = sheet(u8(np.concatenate([f[0] for f in sl])), os.path.join(out, f'vol_{s.name}.webp'), 88)
    for c, tag, q in ((1, 'h', 85), (2, 'd', 85)):
        sheet(u8(np.concatenate([ndimage.zoom(f[c], (1, 0.5, 0.5), order=1, grid_mode=True, mode='nearest') for f in sl])), os.path.join(out, f'vol_{s.name}_{tag}.webp'), q, cols=cols)
    flow = base64.b64encode(np.round(np.clip(F / fmax, -1, 1) * 127).astype(np.int8).tobytes()).decode()
    json.dump({'dims': list(s.dims), 'cols': cols, 'split': 2, 'so': SO, 'si': SI, 'hmax': HMAX, 'dmax': DMAX, 'burn': round(s.burn, 3), 'anchor': 1 if s.anchor else 0,
               'frames': frames, 'fdims': list(fd), 'fmax': round(fmax, 4), 'flow': flow}, open(os.path.join(out, f'vol_{s.name}.json'), 'w'), separators=(',', ':'))

STOPS = [0, 0.1, 0.22, 0.36, 0.5, 0.64, 0.78, 0.9, 1]
COLS = np.array([[0, 0, 0], [60, 14, 6], [128, 46, 20], [200, 84, 32], [240, 124, 46], [250, 158, 62], [251, 190, 84], [252, 220, 112], [253, 242, 170]]) / 255
def preview(s, cols=8):
    from PIL import Image
    pick = np.linspace(0, len(s.files) - 1, cols).astype(int); rows = []
    for yaw in (0, 110):
        ims = pmap(lambda k: view(s.files[k], f'{s.look} {s.cam} yaw={yaw}', 200), pick); row = []
        for im in ims:
            e, a, l = im[..., 0], im[..., 1:2], im[..., 2:3]; t = 1 - np.exp(-e); cov = sstep(0.02, 0.3, t)[...,None]
            c = np.stack([np.interp(t, STOPS, COLS[:, i]) for i in range(3)], -1)
            row.append(c + (l * 0.25 + 0.02) * a * (1 - cov) + np.array([0.45, 0.52, 0.52]) * (1 - (a + (1 - a) * cov)))
        rows.append(np.concatenate(row, 1))
    Image.fromarray((np.clip(np.concatenate(rows, 0), 0, 1) * 255).astype(np.uint8)).save(os.path.join(work, f'p_{s.name}.jpg'), quality=90)

def main():
    if not ONLY or 'noise' in ONLY:
        fn = os.path.join(cache, 'noise.u8'); vox('noise', fn, 'n=64', threads=os.cpu_count() or 2)
        sheet(np.ascontiguousarray(np.fromfile(fn, np.uint8).reshape(64, 64, 64, 4)[..., :3]), os.path.join(out, 'vol_noise.webp'), 90, 512)
    if not ONLY or 'detail' in ONLY: detail()
    for name, fn in SEQS.items():
        if ONLY and name not in ONLY: continue
        print('building', name, flush=True); s = fn()
        if os.environ.get('PREVIEW'): preview(s)
        if not os.environ.get('NOPACK'): pack(s)

if __name__ == '__main__': main()
