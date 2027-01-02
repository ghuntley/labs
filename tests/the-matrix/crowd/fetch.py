"""Fetch the Rocketbox avatars and clips named in roster.py and clips.py into $MX_CROWD_CACHE/src.

  python3 fetch.py            download what is missing
  python3 fetch.py --list     print the local paths of the FBX files needed
"""
import json, os, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from roster import ROSTER, HEADS
from clips import sources

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.environ.get('MX_CROWD_CACHE', '/tmp/mx-crowd-cache'), 'src')
INDEX = json.load(open(os.path.join(HERE, 'sources.json')))
REF = ['Business_Male_01', 'Business_Female_01']


def avatars():
    return sorted({e[1] for e in ROSTER} | set(REF))


def wanted():
    """(fbx files, other files) relative to the repository root."""
    fbx, other = [], ['LICENSE.md']
    for a in avatars():
        e = INDEX['avatars'][a]; d = f"Assets/Avatars/{e['g']}/{a}"
        fbx.append(f'{d}/Export/{a}.fbx'); other += [f'{d}/Textures/{t}' for t in e['t']]
    for a in sorted({e[1] for e in HEADS} - set(avatars())):
        e = INDEX['avatars'][a]; d = f"Assets/Avatars/{e['g']}/{a}"
        fbx.append(f'{d}/Export/{a}.fbx'); other += [f'{d}/Textures/{t}' for t in e['t'] if '_body_' not in t]
    where = {c: d for d, l in INDEX['clips'].items() for c in l}
    for c in sorted(set(sources()) | {'m_idle_neutral_01', 'f_idle_neutral_01'}):
        fbx.append(f'Assets/Animations/{where[c]}/{c}.max.fbx')
    return fbx, other


def get(p):
    dst = os.path.join(SRC, p)
    if os.path.exists(dst) and os.path.getsize(dst): return 0
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    url = f"https://raw.githubusercontent.com/{INDEX['repo']}/{INDEX['commit']}/{urllib.parse.quote(p)}"
    for i in range(5):
        try:
            with urllib.request.urlopen(url, timeout=120) as r: data = r.read()
            open(dst + '.part', 'wb').write(data); os.replace(dst + '.part', dst); return len(data)
        except Exception as e:
            if i == 4: raise RuntimeError(f'{url}: {e}')
            time.sleep(2 ** i)


if __name__ == '__main__':
    fbx, other = wanted()
    if '--list' in sys.argv:
        print('\n'.join(os.path.join(SRC, p) for p in fbx)); sys.exit()
    with ThreadPoolExecutor(10) as ex: n = sum(ex.map(get, fbx + other))
    print(f'{len(fbx)} models and clips, {n / 1e6:.0f} MB fetched into {SRC}')
