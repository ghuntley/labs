"""Generates candidate voices for design.py and measures how each sounds in ZONOS3-Mini.

  python candidates.py out.json [count] [name ...]

Needs an audio.cpp server with VoxCPM2 at $VOX_URL and zonos3-server at $ZONOS_URL.
Feed the result to audition.py.
"""
import io, json, os, subprocess, sys, tempfile, zlib
import numpy as np, requests, soundfile as sf
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import zonos, judge
from design import DESIGN

VOX = os.environ.get('VOX_URL', 'http://127.0.0.1:8123')
G = os.path.join(zonos.Z, 'servers/ggml')


def design(desc, text, seed):
    body = {'model': 'vox', 'input': f'({desc}, speaking in a calm, natural conversational tone, clean studio recording){text}', 'seed': seed,
            'options': {'num_inference_steps': '10', 'guidance_scale': '2.0', 'max_tokens': str(30 + len(text))}}
    r = requests.post(VOX + '/v1/audio/speech', json=body, timeout=900); r.raise_for_status()
    a, sr = sf.read(io.BytesIO(r.content), dtype='float32')
    with tempfile.TemporaryDirectory() as d:
        sf.write(d + '/a.wav', a, sr)
        subprocess.run([G + '/build/spk-encoder-cli', G + '/gguf/spk-encoder.gguf', '--audio', d + '/a.wav', d + '/e.npy', '--cpu'], capture_output=True, check=True)
        return np.load(d + '/e.npy').ravel()


def probe(e):
    v = zonos.steer(e, {'clean': 1.0})
    xs = [judge.to16(zonos.trim(zonos.gen(zonos.request(v, t, 100 + i))), zonos.SR) for i, t in enumerate(zonos.PLAIN[:2])]
    P = np.mean([judge.pitch(x) for x in xs], 0)
    return dict(emb=zonos.packed(e), f0=float(P[0]), rng=float(P[1]), F=judge.age_sex(xs[0])[1], mos=float(np.mean([judge.mos(x) for x in xs])),
                emo=[float(x) for x in np.mean([judge.emo(x) for x in xs], 0)], spk=zonos.unit(sum(judge.spk(x) for x in xs)).round(4).tolist(),
                sim=min(judge.match(t, judge.hear(x)) for t, x in zip(zonos.PLAIN, xs)))


if __name__ == '__main__':
    out, n = sys.argv[1], int(sys.argv[2]) if len(sys.argv) > 2 else 3
    res = json.load(open(out)) if os.path.exists(out) else {}
    zonos.load()
    for name in sys.argv[3:] or DESIGN:
        for i in range(n):
            k = f'{name}-{i}'
            if k in res: continue
            _, _, desc, text = DESIGN[name]
            res[k] = probe(design(desc, text, zlib.crc32(name.encode()) % 100000 + i * 31))
            json.dump(res, open(out, 'w')); print(k, flush=True)
