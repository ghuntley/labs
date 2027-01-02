"""Cuts the vocal effects into assets/music/: CC0 recordings from Freesound, and takes
performed by the cast when <work dir>/fx holds them.
python3 tests/children-of-men/audio/effects.py <work dir>"""
import sys, os, subprocess, urllib.request
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../../games/children-of-men/assets/music')
WORK = sys.argv[1]; SR = 32000
# name: (preview, start, length, level dB, loop)
CUTS = {
    'baby': ('690/690629_3554529', 0.9, 3.2, -20, False),      # blaubeerbenno, "Newborn baby cry"
    'gasp': ('346/346213_6228432', 0.25, 1.1, -22, False),     # FloydP, "Women gasping.wav"
    'murmur': ('480/480724_2524442', 5.0, 14.0, -24, True),    # craigsmith, "R08-14-Dinner Party or Restaurant.wav"
}


def write(name, w, db, loop=False):
    w = w * (10 ** (db / 20) / (np.sqrt((w ** 2).mean()) + 1e-9)); w = np.tanh(w * 1.1) / 1.1
    if not loop:
        a, b = int(.02 * SR), int(.4 * SR); w[:a] *= np.linspace(0, 1, a); w[-b:] *= np.linspace(1, 0, b)
    af = 'highpass=f=150,lowpass=f=2500' if loop else 'highpass=f=120'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-af', af, '-c:a', 'libmp3lame', '-b:a', '48k', f'{OUT}/{name}.mp3'], input=w.astype(np.float32).tobytes(), check=True)


def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout, np.float32).copy()


# Vocal effects performed by the cast (tests/children-of-men/voice): [(take, start s, gain)]
PERFORMED = {
    'cry': ([('cry', 0, 1), ('cry2', .75, .8)], -21),
    'whoop': ([('w1', 0, 1), ('w2', .25, .8), ('w4', .5, .7), ('w3', .7, .45), ('w5', 1.0, .6)], -20),
}


def performed(folder):
    for name, (parts, db) in PERFORMED.items():
        mix = np.zeros(SR * 5, np.float32)
        for take, t, g in parts:
            w = load(f'{folder}/{take}.flac'); e = np.abs(w); on = np.where(e > e.max() * .05)[0]
            w = w[max(0, on[0] - 600):on[-1] + 3000]; w = w / (np.sqrt((w ** 2).mean()) + 1e-9) * .1 * g
            k = min(1600, len(w) // 4); w[:k] *= np.linspace(0, 1, k); w[-k:] *= np.linspace(1, 0, k)
            i = int(t * SR); mix[i:i + len(w)] += w[:len(mix) - i]
        end = np.where(np.abs(mix) > 1e-4)[0][-1] + int(.3 * SR)
        write(name, mix[:end], db)


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True)
    for name, (src, t, n, db, loop) in CUTS.items():
        f = f"{WORK}/{src.split('/')[1].split('_')[0]}.mp3"
        if not os.path.exists(f):
            open(f, 'wb').write(urllib.request.urlopen(urllib.request.Request(f'https://cdn.freesound.org/previews/{src}-hq.mp3', headers={'User-Agent': 'Mozilla/5.0'})).read())
        w = load(f)
        x = int(1.5 * SR) if loop else 0
        w = w[int(t * SR):int((t + n) * SR) + x]
        if loop:
            r = np.linspace(0, 1, x); w[:x] = w[:x] * np.sqrt(r) + w[-x:] * np.sqrt(1 - r); w = w[:-x]
        write(name, w, db, loop)
    if os.path.isdir(f'{WORK}/fx'): performed(f'{WORK}/fx')
