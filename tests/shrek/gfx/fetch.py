"""Downloads CC0 source material from Poly Haven and ambientCG into a cache outside the repo."""
import os, io, json, time, zipfile, urllib.request
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.abspath(os.path.join(HERE, '../../../games/shrek'))
CACHE = os.environ.get('SHREK_CACHE', '/tmp/shrek-src')


def get(url, path=None):
    if path and os.path.exists(path) and os.path.getsize(path):
        return path
    req = urllib.request.Request(url, headers={'User-Agent': 'labs-shrek-build/1.0'})
    for i in range(5):
        try:
            data = urllib.request.urlopen(req, timeout=120).read()
            break
        except Exception:
            if i == 4:
                raise
            time.sleep(1 + i * 2)
    if not path:
        return json.loads(data)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path + '.part', 'wb') as f:
        f.write(data)
    os.replace(path + '.part', path)
    return path


def ph_files(a):
    return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{CACHE}/meta/{a}.json')))


def ph_info(a):
    return json.load(open(get(f'https://api.polyhaven.com/info/{a}', f'{CACHE}/meta/{a}.info.json')))


def _arr(p, mode='RGB'):
    im = Image.open(p)
    if im.mode in ('I;16', 'I'):
        a = np.asarray(im, np.float32) / 65535
        return np.repeat(a[..., None], 3, -1) if mode == 'RGB' else a
    return np.asarray(im.convert(mode), np.float32) / 255


def scan(src, res='1k'):
    """Returns dict of float arrays: color, normal (OpenGL), rough, ao, height, metal (some may be None)."""
    out = dict(color=None, normal=None, rough=None, ao=None, height=None, metal=None)
    if src.startswith('acg:'):
        a = src[4:]
        d = f'{CACHE}/acg/{a}'
        tag = f'{res.upper()}-JPG'
        if not os.path.isdir(d):
            z = get(f'https://ambientcg.com/get?file={a}_{tag}.zip', d + '.zip')
            zipfile.ZipFile(z).extractall(d)
        for k, n in dict(color='Color', normal='NormalGL', rough='Roughness', ao='AmbientOcclusion', height='Displacement', metal='Metalness').items():
            p = f'{d}/{a}_{tag}_{n}.jpg'
            if os.path.exists(p):
                out[k] = _arr(p, 'RGB' if k in ('color', 'normal') else 'L')
        return out
    f = ph_files(src)

    def m(k, mode='L'):
        if k not in f:
            return None
        e = f[k].get(res) or f[k]['1k']
        e = e.get('jpg') or e.get('png')
        return _arr(get(e['url'], f"{CACHE}/tex/{src}_{k}{os.path.splitext(e['url'])[1]}"), mode)
    out['color'] = m('Diffuse', 'RGB')
    if out['color'] is None:
        for k in f:
            if k.lower().startswith(('diff', 'col')):
                out['color'] = m(k, 'RGB')
                break
    out['normal'] = m('nor_gl', 'RGB')
    arm = m('arm', 'RGB')
    if arm is not None:
        out['ao'], out['rough'], out['metal'] = arm[..., 0], arm[..., 1], arm[..., 2]
    else:
        out['rough'], out['ao'] = m('Rough'), m('AO')
    out['height'] = m('Displacement')
    return out


def read_hdr(path):
    import cv2
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    return np.ascontiguousarray(a[..., ::-1]).astype(np.float32)


def hdri(a, res='1k'):
    return read_hdr(get(ph_files(a)['hdri'][res]['hdr']['url'], f'{CACHE}/hdri/{a}_{res}.hdr'))


def out(path):
    p = os.path.join(GAME, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    return p
