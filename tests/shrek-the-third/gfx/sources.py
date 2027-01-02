"""CC0 sources (Poly Haven, ambientCG) and a caching downloader.
Downloads stay in $S3_SRC (default /tmp/s3src) and never enter the repository."""
import os, io, json, time, zipfile, urllib.request, glob

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.normpath(os.path.join(HERE, '../../..'))
GAME = os.path.join(REPO, 'games/shrek-the-third')
SRC = os.environ.get('S3_SRC', '/tmp/s3src')


def get(url, path):
    if os.path.exists(path) and os.path.getsize(path) > 0:
        return path
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for i in range(5):
        try:
            d = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 's3-art-build/1.0'}), timeout=180).read()
            tmp = f'{path}.{os.getpid()}.part'
            open(tmp, 'wb').write(d); os.replace(tmp, path)
            return path
        except Exception:
            if i == 4: raise
            time.sleep(2 + 2 * i)


def ph_files(a):
    return json.load(open(get(f'https://api.polyhaven.com/files/{a}', f'{SRC}/idx/{a}.json')))


def is_acg(a):
    return a[0].isupper()


def credit(a):
    return f'https://ambientcg.com/a/{a}' if is_acg(a) else f'https://polyhaven.com/a/{a}'


def acg_dir(a, res='1K'):
    d = f'{SRC}/acg/{a}'
    if not os.path.isdir(d) or not os.listdir(d):
        z = get(f'https://ambientcg.com/get?file={a}_{res}-JPG.zip', f'{d}.zip')
        zipfile.ZipFile(z).extractall(d + '.tmp'); os.replace(d + '.tmp', d); os.remove(z)
    return d


ACG = {'diff': 'Color', 'nor': 'NormalGL', 'rough': 'Roughness', 'ao': 'AmbientOcclusion', 'disp': 'Displacement', 'metal': 'Metalness', 'alpha': 'Opacity'}
PH = {'diff': ['Diffuse', 'diff', 'col_1', 'col_01', 'Color'], 'nor': ['nor_gl'], 'rough': ['Rough', 'rough'], 'ao': ['AO', 'ao'], 'disp': ['Displacement', 'disp'], 'metal': ['Metal', 'metal'], 'arm': ['arm'], 'alpha': ['Alpha', 'alpha', 'opacity']}


def maps(a):
    """Paths of the maps of one scanned material: diff nor rough ao disp metal arm alpha."""
    out = {}
    if is_acg(a):
        d = acg_dir(a)
        for k, n in ACG.items():
            g = glob.glob(f'{d}/*_{n}.jpg') + glob.glob(f'{d}/*_{n}.png')
            if g: out[k] = g[0]
        return out
    f = ph_files(a)
    for k, names in PH.items():
        if k in ('rough', 'ao', 'metal') and 'arm' in f: continue
        for n in names:
            if n in f and '1k' in f[n]:
                e = f[n]['1k']; fmt = 'jpg' if 'jpg' in e else 'png'
                if fmt in e:
                    out[k] = get(e[fmt]['url'], f'{SRC}/ph/{a}_{k}.{fmt}')
                break
    return out


def hdri(a, res='1k'):
    return get(ph_files(a)['hdri'][res]['hdr']['url'], f'{SRC}/hdri/{a}_{res}.hdr')
