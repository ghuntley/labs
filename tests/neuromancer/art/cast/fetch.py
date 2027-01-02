# Downloads Microsoft Rocketbox avatars and motion capture (MIT licence).
# python3 fetch.py <cache dir> [avatar or clip ...]
import sys, os, json, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor

REV = '0943055db6ec570bcef9f2c8b41c9e5467c808f9'
RAW = f'https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/{REV}/'

def get(url):
    for i in range(4):
        try: return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'labs-neuromancer-art'}), timeout=180).read()
        except Exception:
            if i == 3: raise

def save(path, out):
    if os.path.exists(out): return
    os.makedirs(os.path.dirname(out), exist_ok=True)
    d = get(RAW + urllib.parse.quote(path)); open(out + '.tmp', 'wb').write(d); os.replace(out + '.tmp', out)

def tree(root):
    f = f'{root}/rb.json'
    if not os.path.exists(f):
        os.makedirs(root, exist_ok=True)
        open(f, 'wb').write(get(f'https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/{REV}?recursive=1'))
    return [e['path'] for e in json.load(open(f))['tree'] if e['type'] == 'blob']

def jobs(root, names):
    names = set(names); out = []
    for p in tree(root):
        s = p.split('/'); b = s[-1]
        if p.startswith('Assets/Avatars/') and len(s) > 4 and s[3] in names and (b.endswith('_facial.fbx') or b.endswith('.tga')):
            out.append((p, f'{root}/rb/{s[3]}/{b}'))
        elif p.startswith('Assets/Animations/') and b.endswith('.fbx') and b.split('.')[0] in names:
            out.append((p, f'{root}/anim/{b.split(".")[0]}.fbx'))
    return out

def fetch(root, names):
    with ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: save(*j), jobs(root, names)))

if __name__ == '__main__':
    root = sys.argv[1]; names = sys.argv[2:]
    if not names:
        sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
        import roster, clips
        names = roster.sources() + clips.sources()
    fetch(root, names)
