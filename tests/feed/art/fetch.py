# Downloads the Microsoft Rocketbox avatars and motion capture (MIT licence) used by the cast.
#   python3 tests/feed/art/fetch.py <cache dir>
import sys, os, re, json, ast, urllib.request, urllib.parse
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = sys.argv[1]
AVATARS = '''Male_Adult_06 Male_Adult_20 Male_Adult_04 Male_Adult_02 Male_Adult_10 Male_Adult_17 Male_Adult_09 Male_Adult_12 Male_Adult_14
Male_Adult_03 Male_Adult_05 Male_Adult_16 Male_Adult_07 Male_Child_01 Female_Adult_13 Female_Adult_14 Female_Adult_01 Female_Adult_04
Female_Party_01 Female_Party_02 Female_Adult_17 Female_Adult_07 Female_Adult_03 Female_Adult_08 Female_Adult_05 Business_Male_03
Business_Female_02 Medical_Male_01 Medical_Female_01 Police_Male_02 Police_Male_03 Security_Male_01'''.split()
src = open(os.path.join(HERE, 'anim.py')).read()
ANIMS = set(ast.literal_eval(re.search(r'NEW = (\{.*?\n\})', src, re.S).group(1)).values())
os.makedirs(CACHE, exist_ok=True)
tp = f'{CACHE}/rb.json'
if not os.path.exists(tp): urllib.request.urlretrieve('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1', tp)
jobs = []
for x in json.load(open(tp))['tree']:
    p = x['path']
    if x['type'] != 'blob' or not p.startswith('Assets/'): continue
    parts = p.split('/'); f = parts[-1]
    if parts[1] == 'Avatars' and parts[3] in AVATARS and (f.endswith('.fbx') or (f.endswith('.tga') and 'specular' not in f and 'pistol' not in f)):
        jobs.append((p, f'{CACHE}/rb/{parts[3]}/{f}'))
    if parts[1] == 'Animations' and f.split('.')[0] in ANIMS: jobs.append((p, f'{CACHE}/anim/{f}'))
def get(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True)
    for i in range(5):
        try:
            urllib.request.urlretrieve('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + urllib.parse.quote(p), o + '.part'); os.replace(o + '.part', o); return
        except Exception as e: err = e
    print('FAILED', p, err)
with ThreadPoolExecutor(10) as ex: list(ex.map(get, jobs))
print(len(jobs), 'files', ' '.join(AVATARS))
