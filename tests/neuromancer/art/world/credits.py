# Refreshes the lists of Poly Haven and ambientCG sources in assets/CREDITS.txt
# from the assets that actually ship.   python credits.py
import os, sys, re, glob, json, zlib, struct, textwrap
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
import tex, surf, kit, build, scene

def meta(f):
    b = zlib.decompress(open(f, 'rb').read()); return json.loads(b[8:8 + struct.unpack('<I', b[4:8])[0]])

src = {'ph': set(), 'acg': set()}
def add(s):
    if s and ':' in s:
        k, i = s.split(':', 1)
        if k in src: src[k].add(i)

R = kit.registry()
for f in glob.glob(f'{OUT}/kit/*.bin') + glob.glob(f'{OUT}/set/*.bin'):
    if f.endswith('.lit.bin'): continue
    n = os.path.basename(f)[:-4]
    if '/kit/' in f and R.get(n, ('',))[0] == 'scan': add('ph:' + R[n][1])
    for t in meta(f).get('tex', {}):
        add(tex.L[t]['src'] if t in tex.L else surf.info(t).get('src') if surf.has_image(t) else None)

code = ''.join(open(f).read() for f in glob.glob(f'{HERE}/*.py') + glob.glob(f'{HERE}/sets/*.py'))
src['acg'] |= set(re.findall(r"'([A-Z][A-Za-z]+\d{3}[A-Z]?)'", code))
src['ph'] |= set(re.findall(r": '([a-z_0-9]+)'", open(f'{HERE}/../env.py').read().split('HDRI = {')[1].split('}')[0]))
src['ph'] |= {i for i in re.findall(r"'([A-Za-z_0-9]+)'", open(f'{HERE}/lib_hero.py').read()) if os.path.isdir(f'{SRC}/ph2/models/{i}')}

build.load_sets()
for id, spec in build.SETS.items():
    for v in scene.layouts()['use'].get(id, {'': 0}):
        S = scene.Set(id, v, spec['share'].get(v, v)); spec['fn'](S)
        if S.env['sky'] and S.env['sky'].get('hdri'): src['ph'].add(S.env['sky']['hdri'])

f = f'{ASSETS}/CREDITS.txt'; text = open(f).read()
for k, head in (('ph', 'https://polyhaven.com, CC0 1.0 Universal.\n'), ('acg', 'https://ambientcg.com, CC0 1.0 Universal.\n')):
    a = text.index(head) + len(head); b = text.index('\n\n', a)
    text = text[:a] + textwrap.fill(', '.join(sorted(src[k], key=str.lower)) + '.', 78, break_on_hyphens=False) + text[b:]
    print(k, len(src[k]))
open(f, 'w').write(text)
