"""Shared paths and loading for the speech build."""
import json, os, subprocess, sys
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '../../../..'))
sys.dont_write_bytecode = True
sys.path.insert(0, os.path.join(ROOT, 'tests/dark-city/voice'))
sys.path.insert(0, os.path.join(ROOT, 'tests/dark-city/tools'))
ASSETS = os.path.join(ROOT, 'games/dark-city/assets/perform')
WORK = os.environ.get('DC_SPEECH', '/tmp/pf/speech')
MODELS = os.environ.get('DC_MODELS', '/tmp/pf/models')
SR = 16000


def manifest():
    """One row per distinct recording, with every chapter that uses it."""
    rows = {}
    for l in open(os.path.join(ROOT, 'tests/dark-city/voice/manifest.jsonl')):
        r = json.loads(l); ch = r['id'].split('/')[0]
        if r['key'] in rows:
            if ch not in rows[r['key']]['chs']: rows[r['key']]['chs'].append(ch)
            continue
        r['chs'] = [ch]; rows[r['key']] = r
    return list(rows.values())


def audio(r):
    f = os.path.join(WORK, 'pcm', r['key'] + '.npy')
    if os.path.exists(f): return np.load(f)
    with open(os.path.join(ROOT, r['file']), 'rb') as h:
        h.seek(r['byteOffset']); b = h.read(r['byteLength'])
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'quiet', '-i', 'pipe:0', '-f', 'f32le', '-ac', '1', '-ar', str(SR), 'pipe:1'],
                                     input=b, capture_output=True, check=True).stdout, np.float32).copy()
    os.makedirs(os.path.dirname(f), exist_ok=True); np.save(f, a)
    return a
