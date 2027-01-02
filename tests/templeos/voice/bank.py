"""Queues oracle words, and masters and packs words and sung hymns.

python3 bank.py queue text.json QUEUE [TAG] [word ...]
python3 bank.py pack text.json WORDS_DIR plan.json TAKES_DIR

WORDS_DIR holds index.json and g/ from words.py; plan.json comes from hymns.py.
Writes assets/voice/words*.bin and hymns*.bin and their index core/data/sung.js.
"""
import hashlib, json, os, random, subprocess, sys
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/templeos')
SR, LEAD, WORD_KBPS, SONG_KBPS = 24000, .25, 32, 40
# respellings for words a voice tends to misread on their own
SAY = {'yea': 'yay', 'wont': 'wunt', 'the': 'thuh', 'live': 'liv', 'read': 'reed', 'lead': 'leed', 'wind': 'winnd', 'err': 'air', 'nigh': 'nye', 'fulfil': 'fulfill', 'enquire': 'inquire'}


def queue(vocab, Q, tag='w', size=12, seed=1):
    from cast import CAST
    V = list(vocab); random.Random(seed).shuffle(V); J = []
    for k in range(0, len(V), size):
        g = V[k:k + size]
        J.append({'id': f'{tag}{k // size:03d}', 'kind': 'words', 'ref': 'god', 'prompt': CAST['god'][1], 'words': g, 'say': [SAY.get(w, w) for w in g],
                  'lead': next(t for t in ['Listen', 'Behold', 'Hearken'] if t.lower() not in g),
                  'tail': next(t for t in ['amen', 'forever', 'behold', 'indeed'] if t not in g), 'seed': seed * 1000 + k, 'steps': 8})
    os.makedirs(f'{Q}/jobs', exist_ok=True); json.dump(J, open(f'{Q}/jobs/50{tag}.json', 'w'))
    return J


def mp3(a, kbps):
    import numpy as np
    return subprocess.run(['ffmpeg', '-v', 'error', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k', '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', '-'],
                          input=a.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def level(a):
    import numpy as np
    h = SR // 50; m = len(a) // h
    if not m: return 1e-3
    e = np.sqrt((a[:m * h].reshape(m, h) ** 2).mean(1)); act = e[e > e.max() * .1]
    return float(np.sqrt((act ** 2).mean())) if len(act) else 1e-3


def finish(a, knee=.18):
    import numpy as np
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    env = np.sqrt(uniform_filter1d(a ** 2, SR // 100).clip(0)) + 1e-6
    g = np.where(env > knee, (knee * (env / knee) ** .5) / env, 1.0)
    a = a * uniform_filter1d(g, SR // 50)
    w = SR // 100
    return a * uniform_filter1d(np.minimum(1, .85 / (maximum_filter1d(np.abs(a), 2 * w + 1) + 1e-9)), w)


def fade(a, i=.01, o=.04):
    import numpy as np
    a = a.copy(); n = min(len(a) // 4, int(SR * i)); a[:n] *= np.linspace(0, 1, n)
    n = min(len(a) // 4, int(SR * o)); a[-n:] *= np.linspace(1, 0, n)
    return a


def word(path):
    import numpy as np, soundfile as sf
    from scipy.signal import butter, sosfilt
    from divine import divine
    a, _ = sf.read(path)
    # close trimming, so that words run together when joined
    h = SR // 100; m = len(a) // h; e = np.sqrt((a[:m * h].reshape(m, h) ** 2).mean(1)); on = np.where(e > e.max() * .05)[0]
    a = a[max(0, on[0] - 2) * h:(on[-1] + 5) * h]
    a = sosfilt(butter(2, 70, 'high', fs=SR, output='sos'), divine(a))
    a = fade(a * min(30, .13 / max(level(a), 1e-4)), .008, .04)
    return mp3(finish(a), WORD_KBPS)


def hymn(p, takes, pick):
    """Put each sung phrase back at its place in the hymn."""
    import numpy as np, soundfile as sf
    from scipy.signal import butter, sosfilt, fftconvolve
    from divine import shelf
    end = max([p['len']] + [m[1] for x in p['parts'] for m in x['map']])
    n = int((LEAD + end + .9) * SR); out = np.zeros(n)
    rng = np.random.default_rng(3); t = np.arange(int(SR * 1.2)) / SR
    ir = sosfilt(butter(2, 3000, 'low', fs=SR, output='sos'), rng.standard_normal(len(t))) * np.exp(-t * 5); ir[:SR // 40] = 0; ir /= np.sqrt((ir ** 2).sum())
    for x in p['parts']:
        a, _ = sf.read(f"{takes}/{pick.get(x['id'], x['id'])}.flac")
        god = x['who'] == 'god'
        a = sosfilt(butter(2, 75 if god else 100, 'high', fs=SR, output='sos'), a)
        a = shelf(shelf(a, 3000, 2.0, 'high'), 180, 2.5 if god else 0, 'low')
        a = a * min(20, (.14 if god else .13) / max(level(a), 1e-4))
        trk = np.zeros(n)
        for k, (s, e, d) in enumerate(x['map']):
            pre, post = .18, .22
            if k + 1 < len(x['map']): post = min(post, max(.02, x['map'][k + 1][2] - (d + e - s)))
            if k: post0 = x['map'][k - 1]; pre = min(pre, max(.02, d - (post0[2] + post0[1] - post0[0])))
            i0 = max(0, int((d + x['pad'] - pre) * SR)); i1 = min(len(a), int((d + x['pad'] + e - s + post) * SR))
            c = fade(a[i0:i1], .06, .12); o = int((LEAD + s - pre) * SR)
            trk[o:o + len(c)] += c[:n - o]
        if god:
            # a wider, darker presence than the other singers
            k = int(.022 * SR); dbl = np.concatenate([np.zeros(k), trk[:-k]])
            trk = trk + .15 * sosfilt(butter(2, 300, 'high', fs=SR, output='sos'), dbl) + .25 * fftconvolve(trk, ir)[:n]
        out += trk
    # MP3 without a gapless header plays back 1105 samples late
    out = np.concatenate([finish(out, .2)[1105:], np.zeros(1105)])
    return mp3(fade(out, .01, .3), SONG_KBPS), n / SR


def pack(vocab, wdir, plan, takes, pick=None):
    best = json.load(open(f'{wdir}/index.json')); pick = pick or {}
    with ThreadPoolExecutor(4) as ex:
        W = list(ex.map(lambda w: word(f"{wdir}/g/{best[w]['f']}.flac"), vocab))
        names = list(plan); H = list(ex.map(lambda k: hymn(plan[k], takes, pick), names))
    d = f'{ROOT}/assets/voice'; os.makedirs(d, exist_ok=True)
    for f in os.listdir(d):
        if f.startswith(('words', 'hymns')): os.remove(f'{d}/{f}')
    bank = []
    def put(name, b, n=0):
        open(f'{d}/{name}.bin', 'wb').write(b); bank.append([name, hashlib.sha1(b).hexdigest()[:8]] + ([n] if n else []))
    per = 400
    for i in range(0, len(W), per): put(f'words{i // per}', b''.join(W[i:i + per]), len(W[i:i + per]))
    sung, buf, k = {}, bytearray(), 0
    for name, (b, sec) in zip(names, H):
        if len(buf) > 1.2e6: put(f'hymns{k}', buf); buf, k = bytearray(), k + 1
        sung[name] = [len(bank), len(buf), len(b), round(sec * 100)]; buf += b
    put(f'hymns{k}', buf)
    J = lambda v: json.dumps(v, separators=(',', ':'))
    with open(f'{ROOT}/core/data/sung.js', 'w') as o:
        o.write('// Generated by tests/templeos/voice/bank.py.\n// BANK: [file, hash, words held]. SUNG: [file, offset, bytes, centiseconds]. LEAD: seconds before the first beat.\n')
        o.write(f'export const BANK = {J(bank)};\nexport const LEAD = {LEAD};\nexport const WORD_RATE = {WORD_KBPS * 125};\nexport const WORD_BYTES = {J([len(b) for b in W])};\n')
        o.write('export const SUNG = {\n' + ',\n'.join(f'{J(k)}:{J(v)}' for k, v in sung.items()) + '\n};\n')
    print(f'{len(W)} words, {sum(map(len, W)) / 1e6:.1f} MB; {len(H)} hymns, {sum(s for _, s in H) / 60:.1f} min, {sum(len(b) for b, _ in H) / 1e6:.1f} MB')


if __name__ == '__main__':
    cmd, vocab = sys.argv[1], json.load(open(sys.argv[2]))['vocab']
    if cmd == 'queue':
        tag = sys.argv[4] if len(sys.argv) > 4 else 'w'
        print(len(queue(sys.argv[5:] or vocab, sys.argv[3], tag, 8 if sys.argv[5:] else 12, 1 + sum(map(ord, tag)) % 97)), 'jobs')
    else:
        pick = json.load(open(sys.argv[6])) if len(sys.argv) > 6 else None
        pack(vocab, sys.argv[3], json.load(open(sys.argv[4])), sys.argv[5], pick)
