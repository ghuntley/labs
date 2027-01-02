"""Renders the score into games/spaceballs/assets/audio/music/.
python3 tests/spaceballs/audio/build_music.py [names...]      (SF2=path/to/FluidR3_GM.sf2 WORK=/tmp/sbmusic)
Needs fluidsynth, ffmpeg, numpy and scipy."""
import os, sys, json
from multiprocessing import Pool
import numpy as np
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import score as S
from cues import CUES

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../../games/spaceballs/assets/audio/music'))
SF2 = os.environ.get('SF2', '/usr/share/sounds/sf2/FluidR3_GM.sf2')
WORK = os.environ.get('WORK', '/tmp/sbmusic')
PAD = 0.25
# Cues that ship a second stem for heated moments. The rest get live percussion.
HOT = {'villain', 'chase', 'heroic', 'action', 'duel', 'escape', 'tension', 'sneak'}


def fold(x, n):
    """Wrap everything after the loop end back onto its start."""
    y = np.zeros((n, 2))
    for i in range(0, len(x), n): seg = x[i:i + n]; y[:len(seg)] += seg
    return y


def circ(f, x):
    n = len(x); k = min(n, S.SR * 2)
    return f(np.concatenate([x[-k:], x, x[:k]]))[k:k + n]


def tone(x):
    x = S.hp(x, 32)
    x = x - 0.25 * S.bp(x, 200, 450) + 0.35 * S.hp(x, 4000) + 0.15 * S.lp(x, 110)
    m, sd = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    return np.stack([m + sd * 1.25, m - sd * 1.25], 1)


# Where each kind of part sits in the mix, in dB against the tune.
ROLE = dict(lead=0, double=-6, bass=-5, comp=-8, arp=-9, pad=-10, inner=-8, kit=-8, perc=-9)
TRIM = {'glock': -6, 'celesta': -3, 'xylo': -4, 'piccolo': -5, 'bells': -4, 'whistle': -4, 'timp': 1, 'taiko': -1, 'choir': 1, 'harp': -1}


def active(x):
    m = S.hp(x.mean(1), 100); k = len(m) // 4410
    e = np.sqrt((m[:k * 4410].reshape(k, 4410) ** 2).mean(1) + 1e-12); a = e[e > e.max() * 0.15]
    return np.sqrt((a ** 2).mean()) if len(a) else 1e-6


def mixdown(s, name, layer, room, n):
    out = np.zeros((n, 2))
    for i, st in enumerate(s.stems(layer)):
        nm, role = st.split('/'); prog = s.ch[st][0]
        x = s.render(SF2, WORK, f'{name}_{i}', 1, layer, 5, room, only={st})
        if x is None or not x.any(): continue
        gm = next((k for k, v in S.GM.items() if v == prog), '')
        db = ROLE[role] + TRIM.get(gm, 0) + s.mix.get(nm, 0) + s.mix.get(role, 0)
        out += fold(x, n) * (0.05 * 10 ** (db / 20) / active(x))
    return out


def one(name):
    f, level, room, kbps = CUES[name]; s = f(); n = int(round(s.sec * S.SR))
    base = circ(tone, mixdown(s, name, 0, room, n))
    g = level / S.loud(base); base *= g
    base = circ(lambda x: S.limit(S.compress(x, level * 1.6, 2.2)), base)
    base *= level / S.loud(base); base = circ(S.limit, base)
    pad = int(PAD * S.SR); wrap = lambda x: np.concatenate([x[-pad:], x, x[:pad]])
    S.encode(f'{OUT}/{name}.mp3', wrap(base), kbps)
    info = {'len': round(n / S.SR, 5), 'bpm': s.bpm, 'bar': round(s.m * 60 / s.bpm, 5)}
    if name in HOT:
        hot = circ(tone, mixdown(s, name, 1, room, n))
        hot = circ(S.limit, hot * (level * 0.6 / S.loud(hot)))
        S.encode(f'{OUT}/{name}-hot.mp3', wrap(hot), 32, mono=True); info['hot'] = 1
    np.save(f'{WORK}/{name}.npy', base.astype(np.float32))
    print(f'{name:10s} {s.sec:5.1f}s peak {np.abs(base).max():.2f}', flush=True)
    return name, info


if __name__ == '__main__':
    os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
    names = sys.argv[1:] or list(CUES)
    mf = os.path.join(HERE, 'music.json'); meta = json.load(open(mf)) if os.path.exists(mf) else {}
    with Pool(4) as p:
        for k, v in p.imap_unordered(one, names): meta[k] = v
    json.dump({k: meta[k] for k in CUES if k in meta}, open(mf, 'w'), indent=0)
