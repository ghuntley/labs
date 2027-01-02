"""Downloads the captured motion named in clips.py into $DF_MOTION (default /tmp/df/src/motion).

  python3 fetch.py [extra source ...]

Microsoft Rocketbox (MIT) and the CMU Graphics Lab Motion Capture Database in its BVH conversion.
"""
import json, os, sys, time
from concurrent.futures import ThreadPoolExecutor
from urllib import parse, request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
SRC = os.environ.get('DF_MOTION', '/tmp/df/src/motion')
REV = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'
CMU_REV = '09a07f54f3bbb58797325f009282d0b2048a2871'
REFS = ('Male_Adult_20', 'Female_Adult_07')


def get(url):
    for i in range(5):
        try: return request.urlopen(request.Request(url, headers={'User-Agent': 'labs-motion/1.0'}), timeout=180).read()
        except Exception:
            if i == 4: raise
            time.sleep(2 * (i + 1))


def save(url, out):
    if os.path.exists(out): return
    os.makedirs(os.path.dirname(out), exist_ok=True)
    d = get(url); open(out + '.part', 'wb').write(d); os.replace(out + '.part', out)


def tree():
    f = f'{SRC}/rb.json'
    save(f'https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/{REV}?recursive=1', f)
    return [e['path'] for e in json.load(open(f))['tree'] if e['type'] == 'blob']


def main(names):
    raw = f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REV}/'
    by = {}
    for p in tree():
        b = p.split('/')[-1]
        if p.startswith('Assets/Animations/') and b.endswith('.max.fbx'): by[b[:-8]] = p
        elif b[:-4] in REFS and b.endswith('.fbx'): by[b[:-4]] = p
    jobs = [(raw + parse.quote(by[r]), f'{SRC}/rb/{r}.fbx') for r in REFS]
    for n in names:
        if n.startswith('c'):
            c = n[1:]; s = int(c.split('_')[0])
            jobs.append((f'https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/{CMU_REV}/data/{s:03d}/{c}.bvh', f'{SRC}/cmu/{c}.bvh'))
        else: jobs.append((raw + parse.quote(by[n]), f'{SRC}/rb/{n}.max.fbx'))
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: save(*j), jobs))
    print(len(jobs), 'files in', SRC)


if __name__ == '__main__':
    import clips
    main(sys.argv[1:] or clips.sources())
