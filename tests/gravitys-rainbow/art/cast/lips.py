#!/usr/bin/env python3
"""Builds lip sync and expression tracks for every voiced line a character speaks.

  python3 tests/gravitys-rainbow/art/cast/lips.py [--manifest lines.jsonl] [--out lips.bin] [--only id,id] [--limit N]

Reads tests/gravitys-rainbow/voice/lines.jsonl and the packed audio it points at, force-aligns each line's
phonemes with wav2vec2 (Apache-2.0, run through ONNX Runtime) and writes games/gravitys-rainbow/assets/cast/lips.bin.
Rerun it whenever the audio changes. Tools and the 320 MB model are fetched into /tmp/gr on first use.
Lines without a track fall back at runtime to the text and the loudness envelope."""
import argparse, json, os, re, subprocess, sys, tempfile, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, '../../../..'))
GAME = os.path.join(REPO, 'games/gravitys-rainbow')
HOME = os.environ.setdefault('FACE_HOME', os.path.join(os.environ.get('GR_HOME', '/tmp/gr'), 'lips'))
MODEL = 'https://huggingface.co/onnx-community/wav2vec2-lv-60-espeak-cv-ft-ONNX/resolve/c69750f5043e5e1f8a71ab95dd3b98338c280c92/'
PEOPLE = set('slothrop pirate osbie bloat tantivy roger jessica pointsman eventyr dodson waxwing squali glimpf schnorp tchitch saure gustav zhlubb warden major watcher guard agent rocketman'.split())
LEXICON = {'Tchitcherine': '/CH IH0 CH EH1 R IH0 N/', 'Squalidozzi': '/S K W AA2 L IH0 D AA1 T S IY0/', 'Säure': '/Z OY1 R AH0/', 'Saure': '/Z OY1 R AH0/',
           'Schnorp': '/SH N AO1 R P/', 'Zhlubb': '/ZH L AH1 B/',
           'Nordhausen': '/N AO1 R T HH AW2 Z AH0 N/', 'Kenosha': '/K AH0 N OW1 SH AH0/'}


def fetch(url, path):
    if os.path.exists(path): return
    os.makedirs(os.path.dirname(path), exist_ok=True); print('fetching', url, file=sys.stderr)
    urllib.request.urlretrieve(url, path + '.part'); os.replace(path + '.part', path)


def setup(model=True):
    try: import numpy, scipy, numba, onnxruntime  # noqa
    except ImportError:
        venv = os.path.join(os.environ.get('GR_HOME', '/tmp/gr'), 'venv'); py = os.path.join(venv, 'bin/python')
        if os.path.realpath(sys.prefix) == os.path.realpath(venv):
            subprocess.run([sys.executable, '-m', 'pip', 'install', '-q', 'numpy', 'scipy', 'numba', 'onnxruntime'], check=True)
        elif not os.path.exists(py):
            subprocess.run([sys.executable, '-m', 'venv', venv], check=True)
        os.execv(py, [py, os.path.abspath(__file__), *sys.argv[1:]])
    fetch('https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict', os.path.join(HOME, 'cmudict.dict'))
    if model:
        d = os.path.join(HOME, 'models/wav2vec2-lv-60-espeak-cv-ft')
        fetch(MODEL + 'vocab.json', d + '/vocab.json'); fetch(MODEL + 'onnx/model_int8.onnx', d + '/model.onnx')


def moods():
    s = open(os.path.join(GAME, 'js/cast/moods.js')).read()
    return json.loads(s[s.index('export default') + 14:].strip().rstrip(';'))


def packed():
    """Current byte ranges from the shipped indexes, which stay right even if lines.jsonl is stale."""
    out, d = {}, os.path.join(GAME, 'js/story')
    for f in os.listdir(d):
        m = re.fullmatch(r'v(\d+)\.js', f)
        if not m: continue
        s = open(os.path.join(d, f)).read(); idx = json.loads(s[s.index('{'):s.rindex('}') + 1])
        for k, (o, n, dur, *_) in idx.items():
            out[k] = dict(file=f'games/gravitys-rainbow/assets/voice/ch{m[1]}.bin', byteOffset=o, byteLength=n, duration=dur)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--manifest', default=os.path.join(REPO, 'tests/gravitys-rainbow/voice/lines.jsonl'))
    ap.add_argument('--out', default=os.path.join(GAME, 'assets/cast/lips.bin'))
    ap.add_argument('--report', default=os.path.join(HOME, 'report.json'))
    ap.add_argument('--aligner', default='phoneme', choices=['phoneme', 'energy'])
    a, rest = ap.parse_known_args()
    setup(a.aligner == 'phoneme')
    M, now, lines = moods(), packed(), []
    for row in open(a.manifest, encoding='utf-8'):
        if not row.strip(): continue
        l = json.loads(row)
        if l.get('speaker') not in PEOPLE: continue
        l.update(now.get(l['id'], {})); l.pop('offset', None)
        tag, _, note = (l.get('direction') or 'calm').partition(',')
        tag = tag.strip()
        if tag in M:
            l['mood'] = tag
            if len(M[tag]) > 2: l['delivery'] = M[tag][2]
        lines.append(l)
    sys.path.insert(0, os.path.join(HERE, 'kit'))
    from face import build
    with tempfile.NamedTemporaryFile('w', suffix='.json') as f:
        json.dump({'lines': lines, 'moods': M, 'lexicon': LEXICON, 'root': REPO}, f); f.flush()
        build.main([f.name, '--out', a.out, '--report', a.report, '--aligner', a.aligner, *rest])


if __name__ == '__main__': main()
