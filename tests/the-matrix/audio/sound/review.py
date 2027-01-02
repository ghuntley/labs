"""Measure rendered audio and draw contact sheets of spectrograms for review.
python review.py music|sfx|amb OUT.png"""
import glob, json, os, sys
import numpy as np
import dsp


def bands(x):
    m = dsp.mono(x); S = np.abs(np.fft.rfft(m[:dsp.SR * 30])) ** 2; f = np.fft.rfftfreq(len(m[:dsp.SR * 30]), 1 / dsp.SR); t = S.sum() + 1e-12
    return [10 * np.log10(S[(f >= a) & (f < b)].sum() / t + 1e-9) for a, b in ((20, 120), (120, 500), (500, 2000), (2000, 6000), (6000, 20000))]


def chroma(x):
    m = dsp.mono(x)[:dsp.SR * 30]; S = np.abs(np.fft.rfft(m)) ** 2; f = np.fft.rfftfreq(len(m), 1 / dsp.SR)
    k = (f > 80) & (f < 2000); pc = np.round(12 * np.log2(f[k] / 440) + 69).astype(int) % 12
    c = np.bincount(pc, S[k], 12); names = 'C C# D Eb E F F# G Ab A Bb B'.split()
    return ' '.join(names[i] for i in np.argsort(-c)[:5])


def sheet(items, out, cols=4):
    import matplotlib; matplotlib.use('Agg'); import matplotlib.pyplot as plt
    rows = (len(items) + cols - 1) // cols
    fig, ax = plt.subplots(rows, cols, figsize=(cols * 4, rows * 2.1), squeeze=False)
    for a in ax.flat: a.axis('off')
    for a, (name, x) in zip(ax.flat, items):
        m = dsp.mono(x); n = 2048 if len(m) > dsp.SR * 4 else 512
        if len(m) < n: m = np.pad(m, (0, n - len(m)))
        hop = max(n // 4, len(m) // 400)
        fr = np.lib.stride_tricks.sliding_window_view(m, n)[::hop] * np.hanning(n)
        S = 10 * np.log10(np.abs(np.fft.rfft(fr, axis=1)) ** 2 + 1e-10).T
        f = np.fft.rfftfreq(n, 1 / dsp.SR); edges = np.geomspace(40, 16000, 120)
        img = S[np.minimum(len(f) - 1, np.searchsorted(f, edges))]
        a.imshow(img, origin='lower', aspect='auto', vmin=img.max() - 70, vmax=img.max(), cmap='magma')
        e = np.abs(m[:len(m) // 200 * 200]).reshape(200, -1).max(1) if len(m) >= 200 else np.abs(m)
        a.plot(np.linspace(0, img.shape[1], len(e)), e / (e.max() + 1e-9) * 40, color='c', lw=0.6)
        a.set_title(f'{name} {len(x) / dsp.SR:.1f}s', fontsize=8)
    plt.tight_layout(); plt.savefig(out, dpi=70); plt.close()


if __name__ == '__main__':
    kind, out = sys.argv[1], sys.argv[2]
    d = os.path.join(dsp.WORK, kind); items = []
    if kind == 'music':
        for j in sorted(glob.glob(d + '/*.json')):
            n = os.path.basename(j)[:-5]; L = [dsp.load(f, 2) for f in sorted(glob.glob(f'{d}/{n}.*.wav'))]; x = sum(L)
            e = dsp.env_db(x, 0.4); seam = np.abs(x[0] - x[-1]).max(); corr = np.corrcoef(x[:, 0], x[:, 1])[0, 1]
            print(f"{n:12s} {len(x) / dsp.SR:5.1f}s lufs {dsp.lufs(x):6.1f} crest {20 * np.log10(dsp.peak(x) / dsp.rms(x)):4.1f} range {np.percentile(e, 95) - np.percentile(e, 10):4.1f} "
                  f"corr {corr:.2f} seam {seam:.3f} bands {' '.join(f'{b:5.1f}' for b in bands(x))} | {chroma(x)}")
            items.append((n, x))
    else:
        fs = sorted(glob.glob(d + '/*.wav'))
        if len(sys.argv) > 3: fs = [f for f in fs if any(os.path.basename(f).startswith(p) for p in sys.argv[3].split(','))]
        for f in fs:
            x = dsp.load(f, 2 if kind == 'amb' else 1); items.append((os.path.basename(f)[:-4], x))
    for i in range(0, len(items), 48): sheet(items[i:i + 48], out.replace('.png', f'{i // 48 or ""}.png'), 4 if kind != 'sfx' else 6)
