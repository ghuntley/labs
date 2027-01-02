# Masters the chosen takes and writes one pack per chapter to games/electric-sheep/assets/voice/.
#   python3 pack.py lines.json <dir of <id>.flac> [cache dir]
import os, sys, json, struct, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt
import qc, direction

OUT = os.environ.get('ES_OUT') or os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/electric-sheep/assets/voice')
KBPS = int(os.environ.get('ES_KBPS', '40'))

def level(a, sr):
    n = sr // 50; m = max(1, len(a) // n)
    e = (a[:m * n].reshape(m, -1) ** 2).mean(1)
    act = e[e > e.max() * 0.01]
    return 10 * np.log10(act.mean() + 1e-12)

def tighten(a, sr, most=1.1):
    """Shorten pauses that drag on."""
    db = qc.frames(a, sr); quiet = db < max(np.percentile(db, 99) - 36, -55); n = sr // 100
    keep, k, last = [], 0, 0
    while k < len(quiet):
        if not quiet[k]: k += 1; continue
        e = k
        while e < len(quiet) and quiet[e]: e += 1
        if k > 0 and e < len(quiet) and e - k > most * 100:
            h = int(most * 50); keep.append(a[last:(k + h) * n]); last = (e - h) * n
        k = e
    keep.append(a[last:])
    return np.concatenate(keep)

def master(l, src, cache):
    out = f"{cache}/{l['id']}.mp3"
    if os.path.exists(out) and os.path.getmtime(out) > os.path.getmtime(src): return out
    a, sr = qc.load(src)
    a = tighten(qc.trim(a, sr), sr)
    a = sosfilt(butter(2, 70, 'highpass', fs=sr, output='sos'), a).astype(np.float32)
    db = np.average([direction.MOODS[m]['db'] for m, _ in direction.spans(l)], weights=[len(t) for _, t in direction.spans(l)])
    a = a * 10 ** (np.clip(-19 + db - level(a, sr), -15, 24) / 20)
    f = int(sr * 0.012); a[:f] *= np.linspace(0, 1, f); g = int(sr * 0.06); a[-g:] *= np.linspace(1, 0, g)
    if l['voice'] == 'crowd':  # many minds at once
        mix = a.copy()
        for dl, k in ((0.045, 0.45), (0.11, 0.3), (0.19, 0.2)):
            s = int(dl * sr); mix = np.concatenate([mix, np.zeros(s, np.float32)]); mix[s:s + len(a)] += a * k
        a = mix * 0.7
    with tempfile.NamedTemporaryFile(suffix='.wav') as w:
        sf.write(w.name, a, sr, subtype='FLOAT')
        # gentle levelling and a touch of presence, then a limiter
        af = 'acompressor=threshold=0.1:ratio=2.2:attack=8:release=160:makeup=1.9,equalizer=f=3200:t=q:w=1:g=1.5,alimiter=limit=0.89:level=disabled'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', w.name, '-af', af, '-ac', '1', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', f'{KBPS}k',
                        '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', out + '.tmp'], check=True)
    with open(out + '.ms', 'w') as f: f.write(str(round(len(a) / sr * 1000)))
    os.replace(out + '.tmp', out)
    return out

def main(lines, src, cache):
    os.makedirs(cache, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    have = [l for l in lines if os.path.exists(f"{src}/{l['id']}.flac")]
    with ThreadPoolExecutor(4) as ex: list(ex.map(lambda l: master(l, f"{src}/{l['id']}.flac", cache), have))
    packs = {}
    for l in have:
        for p in l['packs']: packs.setdefault(p, []).append(l['id'])
    for f in os.listdir(OUT):
        if f.endswith('.bin') and f[:-4] not in packs: os.remove(f'{OUT}/{f}')
    total = 0
    for p, ids in sorted(packs.items()):
        idx, blob = {}, bytearray()
        for i in ids:
            b = open(f'{cache}/{i}.mp3', 'rb').read(); idx[i] = [len(blob), len(b), int(open(f'{cache}/{i}.mp3.ms').read())]; blob += b
        h = json.dumps(idx, separators=(',', ':')).encode()
        open(f'{OUT}/{p}.bin', 'wb').write(struct.pack('<I', len(h)) + h + blob); total += len(blob)
    ms = sum(int(open(f"{cache}/{l['id']}.mp3.ms").read()) for l in have)
    print(f'{len(have)}/{len(lines)} lines, {ms / 60000:.1f} min, {total / 1e6:.1f} MB in {len(packs)} packs')

if __name__ == '__main__': main(json.load(open(sys.argv[1])), sys.argv[2], sys.argv[3] if len(sys.argv) > 3 else sys.argv[2] + '-mp3')
