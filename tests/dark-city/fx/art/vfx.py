"""Shared helpers for the flipbook builders (smoke.py, fire.py).

Sources, all CC0, are kept under <work>/src:
  Unity Labs free VFX image sequences, fetched on demand
    https://unity.com/blog/engine-platform/free-vfx-image-sequences-flipbooks
  JangaFX free VDB animations, downloaded by hand into <work>/vdb
    https://jangafx.com/software/embergen/download/free-vdb-animations
    Fire_01.rar                https://www.mediafire.com/file/j9yvua10nfvhkvu/Fire_01.rar/file
    SmallCampfireVDB.zip       https://www.mediafire.com/file/9xx9icyomy2txv7/SmallCampfireVDB.zip/file
    GroundExplosionVDB.zip     https://www.mediafire.com/file/vm64xg0vta64qgl/GroundExplosionVDB.zip/file
    Gasoline_Explosion_01.rar  https://www.mediafire.com/file/r8dmk4hr8ea0gmm/Gasoline_Explosion_01.rar/file
Needs g++ with OpenMP, numpy, scipy, Pillow, OpenCV, OpenEXR, and OpenVDB for Python (Blender ships it).
"""
import glob, hashlib, os, re, shutil, subprocess, sys, zipfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, cv2, OpenEXR
from PIL import Image
from scipy import ndimage

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../../games/dark-city'))
OUT = os.path.join(GAME, 'assets/fx')
WORK = os.environ.get('VFX_WORK', '/tmp/vfx')
for d in ('src', 'vdb', 'cache'): os.makedirs(os.path.join(WORK, d), exist_ok=True)


def sstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def blur(a, s): return cv2.GaussianBlur(a, (0, 0), max(s, 0.1))
def num(f): return int(re.findall(r'(\d+)\.\w+$', f)[0])


_files = {}
def unity(name):
    if name not in _files:
        d = os.path.join(WORK, 'src', name)
        if not glob.glob(d + '/**/*.exr', recursive=True):
            z = d + '.zip'
            subprocess.run(['curl', '-sSL', '--retry', '3', '-o', z, f'https://unity3d.com/files/labs/downloads/vfx/assets01/{name}/{name}-sequence-exr.zip'], check=True)
            zipfile.ZipFile(z).extractall(d); os.remove(z)
        _files[name] = sorted(glob.glob(d + '/**/*.exr', recursive=True), key=num)
    return _files[name]
def exr(name, i): return list(OpenEXR.File(unity(name)[i]).channels().values())[0].pixels.astype(np.float32)
def unbg(f):
    """Colour and coverage of a frame rendered over a flat grey."""
    bg = f[2, 2, :3].copy(); a = f[..., 3]
    return np.maximum(f[..., :3] - bg * (1 - a[..., None]), 0), a


def vdbs(name):
    if name not in _files:
        d = os.path.join(WORK, 'vdb', name)
        if not glob.glob(d + '/**/*.vdb', recursive=True):
            arc = glob.glob(d + '.*')
            if not arc: sys.exit(f'missing {d}: download it from https://jangafx.com/software/embergen/download/free-vdb-animations')
            os.makedirs(d, exist_ok=True)
            if arc[0].endswith('.zip'): zipfile.ZipFile(arc[0]).extractall(d)
            elif shutil.which('unrar'): subprocess.run(['unrar', 'x', '-o+', '-inul', arc[0], d + '/'], check=True)
            else: subprocess.run(['7zz', 'x', '-y', '-o' + d, arc[0]], check=True, stdout=subprocess.DEVNULL)
        _files[name] = sorted(glob.glob(d + '/**/*.vdb', recursive=True), key=num)
    return _files[name]

def tool(name):
    exe = os.path.join(WORK, name); srcs = [os.path.join(HERE, f) for f in os.listdir(HERE) if f.endswith('.cpp')]
    if not os.path.exists(exe) or os.path.getmtime(exe) < max(os.path.getmtime(s) for s in srcs):
        subprocess.run(['g++', '-O3', '-march=native', '-fopenmp', os.path.join(HERE, name + '.cpp'), '-o', exe], check=True)
    return exe

def vdb_python():
    s = os.path.join(HERE, 'vdbdump.py')
    if subprocess.run([sys.executable, '-c', 'import openvdb'], capture_output=True).returncode == 0: return [sys.executable, s]
    return ['blender', '-b', '--factory-startup', '--python', s, '--']

def render(name, frames, args, only='density,flames,temperature'):
    """Renders VDB frames with vol.cpp. Returns [(image, (x0, y0))]."""
    exe = tool('vol'); files = vdbs(name); stamp = hashlib.md5(open(exe, 'rb').read()).hexdigest()
    def one(i):
        a = args(i) if callable(args) else args
        fn = os.path.join(WORK, 'cache', hashlib.md5(f'{stamp}{name}{i}{only}{a}'.encode()).hexdigest()[:16])
        if not os.path.exists(fn):
            raw = fn + '.raw'; env = {k: v for k, v in os.environ.items() if k != 'PYTHONPATH'}
            subprocess.run(vdb_python() + ['--only', only, files[i], raw], check=True, env=env, stdout=subprocess.DEVNULL)
            subprocess.run([exe, raw, fn + '.tmp'] + a.split(), check=True, env={**os.environ, 'OMP_NUM_THREADS': '2'})
            os.remove(raw); os.rename(fn + '.tmp', fn)
        w, h, x, y = np.fromfile(fn, np.int32, 4)
        return np.fromfile(fn, np.float32, offset=16).reshape(h, w, -1), (int(x), int(y))
    with ThreadPoolExecutor(max(1, (os.cpu_count() or 2) // 2)) as ex: return list(ex.map(one, frames))

def on_canvas(fr):
    x0 = min(o[0] for _, o in fr); y0 = min(o[1] for _, o in fr)
    x1 = max(o[0] + d.shape[1] for d, o in fr); y1 = max(o[1] + d.shape[0] for d, o in fr)
    res = []
    for d, (x, y) in fr:
        c = np.zeros((y1 - y0, x1 - x0, d.shape[2]), np.float32); c[y - y0:y - y0 + d.shape[0], x - x0:x - x0 + d.shape[1]] = d; res.append(c)
    return res, (-x0, -y0)


def crop(img, cx, cy, hw, hh, w, h):
    """The box about (cx, cy) resampled to w x h."""
    sx, sy = w / (2 * hw), h / (2 * hh)
    if sx < 0.8: img = blur(img, 0.45 / sx)
    M = np.float32([[sx, 0, -(cx - hw) * sx + 0.5 * sx - 0.5], [0, sy, -(cy - hh) * sy + 0.5 * sy - 0.5]])
    return cv2.warpAffine(img, M, (w, h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

def bleed(rgb, a, t=0.03):
    """Carries colour outward under empty texels so that filtering stays clean."""
    m = a > t
    if not m.any(): return rgb
    idx = ndimage.distance_transform_edt(~m, return_distances=False, return_indices=True)
    f = rgb[idx[0], idx[1]]
    return np.where(m[..., None], rgb, blur(f, 3))

def atlas(frames, cols):
    h, w = frames[0].shape[:2]; rows = (len(frames) + cols - 1) // cols
    o = np.zeros((rows * h, cols * w) + frames[0].shape[2:], np.float32)
    for i, f in enumerate(frames): o[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = f
    return o

def save(name, arr, q=88, out=OUT):
    p = os.path.join(out, name + '.webp'); a = (np.clip(arr, 0, 1) * 255 + 0.5).astype(np.uint8)
    Image.fromarray(a).save(p, quality=q, method=6); print(name, a.shape[1], 'x', a.shape[0], os.path.getsize(p) // 1024, 'KB')
