# Picks one designed reference per character: clear, natural, near the intended pitch and pace,
# and unlike the voices already cast.
#   python3 audition.py <dir of <id>_<n>.wav designed with Qwen3-TTS VoiceDesign from cast.py> <refs dir> [id=n | -id ...]
# Voices already in <refs dir> are kept. `id=n` forces a candidate and `-id` leaves one out.
import os, sys, glob, json, math
import numpy as np, soundfile as sf
import qc
from cast import CAST

def measure(f, text):
    a, sr = qc.load(f); s = qc.shape(a, sr); a = qc.trim(a, sr); x = qc.to16(a, sr)
    f0, rng = qc.prosody(x); A, _, V = qc.adv(x)
    return dict(f0=f0, rng=rng, aro=A, val=V, mos=qc.mos(x), cer=qc.cer(text, qc.asr(x)), cps=len(text) / max(s['dur'], 0.1), gap=s['gap'], vp=qc.spk(x))

def main(src, out, forced, skip=()):
    os.makedirs(out, exist_ok=True); memo = f'{src}/memo.npy'
    refs = json.load(open(f'{out}/refs.json')) if os.path.exists(f'{out}/refs.json') else {}
    seen = np.load(memo, allow_pickle=True).item() if os.path.exists(memo) else {}
    cands = {}
    for f in sorted(glob.glob(f'{src}/*_*.wav')):
        who = os.path.basename(f).split('_')[0]
        if who not in CAST or who in refs or who in skip: continue
        sex, f0, _, _, text = CAST[who]
        if f not in seen: seen[f] = measure(f, text); np.save(memo, seen)
        c = dict(seen[f], f=f)
        st = abs(12 * math.log2(max(c['f0'], 50) / f0))
        wrong = (sex == 'm' and c['f0'] > 180) or (sex == 'f' and c['f0'] < 150)
        pace = max(0, 12.5 - c['cps']) + max(0, c['cps'] - 18)
        c['score'] = c['mos'] * 2 - c['cer'] * 15 - st * 0.45 - (5 if wrong else 0) + min(c['rng'], 11) * 0.08 - pace * 0.4 - max(0, c['gap'] - 1) * 1.5
        cands.setdefault(who, []).append(c)
    chosen = {k: qc.spk(qc.to16(*qc.load(f'{out}/{k}.wav'))) for k in refs}
    for who in CAST:
        if who not in cands: continue
        sex = CAST[who][0]
        def val(c):
            near = max([float(c['vp'] @ o) for k, o in chosen.items() if CAST[k][0] == sex] or [0])
            return c['score'] - max(0, near - 0.5) * 10
        best = max(cands[who], key=val)
        if who in forced: best = next(c for c in cands[who] if c['f'].endswith(f"_{forced[who]}.wav"))
        for c in cands[who]:
            print(f"{'*' if c is best else ' '} {os.path.basename(c['f']):14s} f0={c['f0']:4d}/{CAST[who][1]} rng={c['rng']:4.1f} cps={c['cps']:4.1f} mos={c['mos']:.2f} cer={c['cer']:.2f} A={c['aro']:.2f} V={c['val']:.2f}")
        chosen[who] = best['vp']
        a, sr = qc.load(best['f']); a = qc.trim(a, sr, 0.05, 0.2); a = a / (np.abs(a).max() + 1e-6) * 0.8
        sf.write(f'{out}/{who}.wav', a, sr, subtype='PCM_16')
        refs[who] = dict(text=CAST[who][4], src=os.path.basename(best['f']), aro=round(best['aro'], 3), val=round(best['val'], 3), f0=best['f0'], mos=round(best['mos'], 2))
    json.dump(refs, open(f'{out}/refs.json', 'w'), indent=1)
    ks = list(chosen); E = np.array([chosen[k] for k in ks]); S = E @ E.T
    pairs = sorted(((S[i, j], ks[i], ks[j]) for i in range(len(ks)) for j in range(i)), reverse=True)
    print('closest voices:', ' '.join(f'{a}/{b}={s:.2f}' for s, a, b in pairs[:15]))

if __name__ == '__main__': main(sys.argv[1], sys.argv[2], dict(a.split('=') for a in sys.argv[3:] if '=' in a), [a[1:] for a in sys.argv[3:] if a[0] == '-'])
