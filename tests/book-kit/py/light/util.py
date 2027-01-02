"""Paths, colour, transforms and image helpers."""
import hashlib, json, math, os, sys, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
KIT = os.path.abspath(os.path.join(HERE, '../..'))
if os.path.dirname(HERE) not in sys.path:
    sys.path.append(os.path.dirname(HERE))
HOME = os.environ.get('KIT_HOME', '/tmp/kit')
NATIVE = os.path.join(HOME, 'native')
SRC = os.path.join(HOME, 'src')
WORK = os.path.join(HOME, 'work', 'light')
LUM = np.array([0.2126, 0.7152, 0.0722], np.float32)


def log(*a):
    print('[light]', *a, flush=True)


def srgb2lin(c):
    c = np.asarray(c, np.float32)
    return np.where(c <= 0.04045, c / 12.92, ((np.maximum(c, 0) + 0.055) / 1.055) ** 2.4).astype(np.float32)


def lin2srgb(c):
    c = np.clip(np.asarray(c, np.float32), 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055).astype(np.float32)


def color(c, default=(1, 1, 1)):
    """Linear RGB from a list, '#rrggbb', 0xrrggbb or {'kelvin': k}."""
    if c is None:
        return np.array(default, np.float32)
    if isinstance(c, dict):
        return kelvin(c.get('kelvin', c.get('temp', 6500)))
    if isinstance(c, str):
        h = c.lstrip('#')
        if len(h) == 3:
            h = ''.join(ch * 2 for ch in h)
        return srgb2lin([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    if isinstance(c, (int, np.integer)):
        return srgb2lin([(c >> 16 & 255) / 255, (c >> 8 & 255) / 255, (c & 255) / 255])
    if isinstance(c, float):
        return np.full(3, c, np.float32)
    return np.array(c[:3], np.float32)


def kelvin(t, adapt=0.15):
    """Blackbody colour in linear RGB with unit luminance-ish scale (max channel 1)."""
    t = float(np.clip(t, 1000, 20000)) / 100
    r = 255 if t <= 66 else 329.698727446 * ((t - 60) ** -0.1332047592)
    g = 99.4708025861 * np.log(t) - 161.1195681661 if t <= 66 else 288.1221695283 * ((t - 60) ** -0.0755148492)
    b = 255 if t >= 66 else 0 if t <= 19 else 138.5177312231 * np.log(t - 10) - 305.0447927307
    c = srgb2lin(np.clip([r, g, b], 0, 255) / 255)
    c = c / c.max()
    return (c + (1 - c) * adapt).astype(np.float32)   # eyes adapt, so pull lamp light a little toward white


def light_color(d):
    c = d.get('color')
    if isinstance(c, (int, float)) and not isinstance(c, bool) and 800 <= c <= 20000 and 'temp' not in d:
        return kelvin(c)   # a bare kelvin number, as build writes it
    k = d.get('temp', d.get('kelvin'))
    if k:
        return kelvin(k) * (color(c) if c is not None else 1)
    return color(c)


def unit(v):
    v = np.asarray(v, np.float64)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)


def direction(d, default=(0, 1, 0)):
    if d is None:
        return np.array(default, float)
    if isinstance(d, dict):
        if 'dir' in d:
            return unit(d['dir'])
        az, el = math.radians(d.get('azimuthDeg', 0)), math.radians(d.get('elevationDeg', 45))
        return np.array([math.sin(az) * math.cos(el), math.sin(el), math.cos(az) * math.cos(el)])
    return unit(d)


def basis(n, up=None):
    """Right and up axes of a rectangle facing n."""
    n = unit(n)
    up = np.array([0, 1, 0.]) if up is None else unit(up)
    if abs(n @ up) > 0.99:
        up = np.array([0, 0, -1.]) if abs(n[1]) > 0.9 else np.array([0, 1, 0.])
    r = unit(np.cross(up, n))
    return r, np.cross(n, r)


def xform(pos=(0, 0, 0), yaw=0.0, scale=1.0, pitch=0.0, roll=0.0):
    """4x4 from position, three.js YXZ euler angles and scale."""
    cy, sy, cx, sx, cz, sz = math.cos(yaw), math.sin(yaw), math.cos(pitch), math.sin(pitch), math.cos(roll), math.sin(roll)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    M = np.eye(4)
    M[:3, :3] = Ry @ Rx @ Rz * np.broadcast_to(np.asarray(scale, float), 3)
    M[:3, 3] = pos
    return M


def matrix(m):
    """Accepts a 4x4 array (row-major, M @ v) or 16 column-major floats."""
    if m is None:
        return np.eye(4)
    a = np.asarray(m, np.float64)
    return a.reshape(4, 4).T.copy() if a.ndim == 1 else a


def flat(M):
    return [round(float(x), 6) for x in np.asarray(M).T.ravel()]


def placement(d):
    if d.get('matrix') is not None:
        return matrix(d['matrix'])
    return xform(d.get('pos', d.get('position', (0, 0, 0))), d.get('yaw', 0.0), d.get('scale', 1.0), d.get('pitch', 0.0), d.get('roll', 0.0))


def tp(M, p):
    return np.asarray(p, float) @ M[:3, :3].T + M[:3, 3]


def td(M, d):
    return np.asarray(d, float) @ M[:3, :3].T


def r(v, n=4):
    if np.ndim(v) == 0:
        return round(float(v), n)
    return [round(float(x), n) for x in np.asarray(v).ravel()]


def jsonable(o):
    if isinstance(o, dict):
        return {str(k): jsonable(v) for k, v in o.items() if v is not None}
    if isinstance(o, (list, tuple)):
        return [jsonable(v) for v in o]
    if isinstance(o, np.ndarray):
        return jsonable(o.tolist())
    if isinstance(o, np.generic):
        return o.item()
    if isinstance(o, float):
        return float(f'{o:.6g}')
    return o


def u8(a):
    return (np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8)


def save_img(a, path, q=88, lossless=False):
    from PIL import Image
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    im = a if isinstance(a, Image.Image) else Image.fromarray(a if a.dtype == np.uint8 else u8(a))
    if path.endswith('.webp'):
        im.save(path, lossless=True, quality=80, method=4, exact=True) if lossless else im.save(path, quality=q, method=5)
    elif path.endswith('.jpg'):
        im.convert('RGB').save(path, quality=q)
    else:
        im.save(path)
    return os.path.getsize(path)


_img = {}


def load_img(path, size=None):
    """RGBA float 0..1 as stored (sRGB values), optionally downscaled to at most `size`."""
    from PIL import Image
    key = (path, size)
    if key not in _img:
        Image.MAX_IMAGE_PIXELS = None
        im = Image.open(path).convert('RGBA')
        if size and max(im.size) > size:
            k = size / max(im.size)
            im = im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS if size > 256 else Image.BOX)
        _img[key] = np.asarray(im, np.float32) / 255
    return _img[key]


def enc_log(x, scale=1.0):
    """render's 'log' encoding: E = (2^(14c) - 1)/256 * scale."""
    return np.clip(np.log2(1 + np.maximum(x, 0) / scale * 256) / 14, 0, 1)


def dec_log(c, scale=1.0):
    return (np.exp2(np.asarray(c) * 14) - 1) / 256 * scale


def log_scale(x):
    """Scale that puts the brightest meaningful value near the top of the curve."""
    if not np.size(x):
        return 1.0
    top = float(np.percentile(np.max(x, -1), 99.9))
    return float(f'{max(top, 1e-3) / 48:.4g}')


def rgbe(img):
    img = np.maximum(np.asarray(img, np.float32), 0)
    m = img.max(-1)
    f, e = np.frexp(m)
    k = np.where(m > 1e-32, f * 256 / np.maximum(m, 1e-32), 0)
    out = np.zeros(img.shape[:-1] + (4,), np.uint8)
    out[..., :3] = np.clip(img * k[..., None], 0, 255)
    out[..., 3] = np.where(m > 1e-32, e + 128, 0)
    return out


def unrgbe(a):
    a = np.asarray(a)
    e = a[..., 3].astype(np.int32)
    return (a[..., :3].astype(np.float32) * np.where(e > 0, np.ldexp(1.0, e - 136), 0)[..., None]).astype(np.float32)


def tonemap(x):
    """ACES fit, for previews."""
    x = np.maximum(x, 0) * np.float32(1 / 0.6)
    a = np.array([[0.59719, 0.35458, 0.04823], [0.07600, 0.90834, 0.01566], [0.02840, 0.13383, 0.83777]], np.float32)
    b = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]], np.float32)
    v = x @ a.T
    v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081)
    return lin2srgb(v @ b.T)


def fetch(url, path):
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        req = urllib.request.Request(url, headers={'User-Agent': 'labs-book-kit'})
        data = urllib.request.urlopen(req, timeout=180).read()
        tmp = f'{path}.{os.getpid()}'
        with open(tmp, 'wb') as f:
            f.write(data)
        os.replace(tmp, path)
    return path


def fetch_json(url):
    return json.load(open(fetch(url, os.path.join(SRC, 'json', hashlib.md5(url.encode()).hexdigest() + '.json'))))


def digest(o):
    return hashlib.md5(json.dumps(jsonable(o), sort_keys=True, default=str).encode()).hexdigest()[:10]
