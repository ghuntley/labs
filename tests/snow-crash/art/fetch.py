"""Downloads the Rocketbox avatars and clips this pipeline uses into $SC_SRC.
Then dump them with Blender:
  blender -b --python dump_fbx.py -- $SC_SRC/dump $SC_SRC/rb/*/*.fbx
  blender -b --python dump_fbx.py -- $SC_SRC/adump $SC_SRC/rbanim/*.fbx
Put Quaternius' Universal Animation Library 1 and 2 glTF files at $SC_SRC/ual1.glb and ual2.glb,
then run anims.py and cast.py."""
import json, os
from urllib import request
from concurrent.futures import ThreadPoolExecutor

SRC = os.environ.get('SC_SRC', '/tmp/sc/src')
AVATARS = set("""Business_Male_01 Business_Male_02 Business_Male_03 Business_Male_05 Business_Male_07 
Construction_Male_05 Delivery_Male_01 Female_Adult_03 Female_Adult_07 Female_Adult_08 
Female_Adult_09 Female_Adult_14 Female_Child_01 Male_Adult_02 Male_Adult_03 Male_Adult_04 
Male_Adult_05 Male_Adult_06 Male_Adult_09 Male_Adult_10 Male_Adult_12 Male_Adult_16 Male_Adult_20 
Medical_Male_01 Medical_Male_02 Military_Male_03 Police_Male_02 Security_Male_01 Sports_Male_03""".split())
CLIPS = set("""f_gestic_talk_neutral_01 f_idle_neutral_01 f_run_fast_01 f_run_neutral f_walk_neutral m_cheer_01 
m_gestic_listen_neutral_01 m_gestic_shrug_01 m_gestic_talk_neutral_01 m_gestic_talk_relaxed_01 
m_idle_angry_01 m_idle_nervous_01 m_idle_neutral_01 m_idle_neutral_03 m_run_fast_01 m_run_neutral 
m_walk_neutral m_wave_01""".split())
get = lambda u: request.urlopen(request.Request(u, headers={'User-Agent': 'labs-snow-crash/1.0'}), timeout=120).read()

tree = json.loads(get('https://api.github.com/repos/microsoft/Microsoft-Rocketbox/git/trees/master?recursive=1'))['tree']
jobs = []
for e in tree:
    p = e['path']; s = p.split('/')
    if e['type'] != 'blob': continue
    if p.startswith('Assets/Avatars/') and s[3] in AVATARS and not any(k in p for k in ('facial', 'specular', ' ', 'wrink')) and not p.endswith('.png'):
        jobs.append((p, f'{SRC}/rb/{s[3]}/{s[-1]}'))
    elif p.endswith('.max.fbx') and s[-1][:-8] in CLIPS:
        jobs.append((p, f'{SRC}/rbanim/{s[-1]}'))

def fetch(j):
    p, o = j
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o), exist_ok=True)
    open(o, 'wb').write(get('https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master/' + p))

with ThreadPoolExecutor(8) as ex: list(ex.map(fetch, jobs))
print(len(jobs), 'files')
