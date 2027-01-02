#!/usr/bin/env python3
"""Checks the shipped audio as a player receives it, and cuts review reels.

  verify.py LINES [--sample N] [--reels DIR]

Transcribes a sample of lines decoded from the packs (all of them without --sample) and measures loudness,
peaks, whether each clip sits where locate() says it does and whether its speech track keeps time with it. --reels writes short listening reels.
"""
import argparse, collections, glob, json, os, random, sys
import numpy as np, pyloudnorm
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path[:0] = [HERE, HERE + '/voice', HERE + '/voice/kit']
import packfile
from speak import speak

SR = 24000; O = packfile.OUT
meter = pyloudnorm.Meter(SR)


def lufs(a, sr=SR):
    m = meter if sr == SR else pyloudnorm.Meter(sr)
    if len(a) < sr // 2: a = np.concatenate([a] * (sr // max(1, len(a)) + 1))
    return m.integrated_loudness(a.astype(np.float64))


def clips(path):
    idx, blob = packfile.read(path)
    return {k: (c, packfile.unmp3(blob[c[0]:c[0] + c[1]], SR)) for k, c in idx['clips'].items()}, blob


def placed(blob, C):
    """Worst offset in seconds between a clip decoded alone and the same clip read from the whole stream."""
    whole = packfile.unmp3(blob, SR); worst = 0
    for c, a in list(C.values())[:: max(1, len(C) // 6)]:
        i = int(c[3] * SR); w = SR // 2; seg = a[:w]; span = whole[max(0, i - w):i + 2 * w]
        if len(seg) < 2000 or len(span) <= len(seg): continue
        from scipy.signal import correlate
        k = np.argmax(correlate(span, seg, 'valid')) + max(0, i - w) - i; worst = max(worst, abs(k) / SR)
    return worst


def timing(V):
    """How well the speech tracks sit on the decoded sound."""
    import track, lips
    cover, quiet, lags, beats, secs, voiced, size = [], [], np.zeros(11), 0, 0, 0, 0
    for l, c, x in V.values():
        v = np.array([lips.LEVELS.index(ch) / 31 for ch in c[4]]); W, X = track.decode(c[5]); m = np.zeros(len(v), bool)
        for s, t, _ in [q for _, S in W for q in S] + X: m[int(round(s * 25)):int(round(t * 25))] = True
        if (v > .3).any() and m.any(): cover.append(m[v > .3].mean()); quiet.append((v[m] < .05).mean())
        beats += sum(st >= .55 for st, _ in W); secs += c[2]; voiced += any(ch != 'A' for ch in c[6]); size += len(c[4]) + len(c[5]) + len(c[6])
        if not c[7] & 1 and len(v) > 60:
            h = track.loudness(x[:int(c[2] * SR) + 2400], SR); n = min(len(h), len(v)) - 10
            for k in range(-5, 6): lags[k + 5] += np.corrcoef(v[5:n], h[5 + k:n + k])[0, 1]
    if cover: print(f'  speech tracks: {np.mean(cover):.0%} of loud moments covered, {np.mean(quiet):.0%} of covered moments silent, offset {(lags.argmax() - 5) * 40} ms, '
                    f'{beats / secs:.2f} stressed words a second, pitch in {voiced / len(V):.0%} of lines, {size / secs:.0f} bytes a second')


def reel(path, parts, gap=.6, kbps=96):
    z = np.zeros(int(gap * SR), np.float32)
    open(path, 'wb').write(packfile.mp3(np.concatenate([x for p in parts for x in (p, z)]), SR, kbps))


def main():
    ap = argparse.ArgumentParser(); ap.add_argument('lines'); ap.add_argument('--sample', type=int, default=0); ap.add_argument('--reels'); a = ap.parse_args()
    import ears
    L = {os.path.basename(f)[:-5]: {l['id']: l for l in json.load(open(f))['lines']} for f in glob.glob(a.lines + '/*.json')}
    V, total, secs, worst = {}, sum(len(v) for v in L.values()), 0, 0
    for ch in sorted(L):
        f = f'{O}/voice/{ch}.mp3'
        if not os.path.exists(f): continue
        C, blob = clips(f); worst = max(worst, placed(blob, C))
        for k, (c, x) in C.items():
            if k in L[ch]: V[(ch, k)] = (L[ch][k], c, x); secs += c[2]
    print(f'voices: {len(V)}/{total} lines, {secs / 60:.1f} min, worst locate() offset {worst * 1000:.0f} ms')
    timing(V)
    keys = sorted(V); random.Random(1).shuffle(keys)
    if a.sample: keys = keys[:a.sample]
    by, loud, bad, peak = collections.defaultdict(list), [], [], 0
    for k in keys:
        l, c, x = V[k]; loud.append(lufs(x)); peak = max(peak, float(np.abs(x).max()))
        y = ears.to16(x, SR); heard = ' '.join(w for w, _ in ears.hear(y))
        cer = min(1, ears.errors([l['text'], speak(l['text'])], heard)[0])
        kind = 'sung' if c[7] & 1 else l.get('fx') or ('group' if l['who'] in ('crowd', 'guards', 'merrymen', 'puppets', 'whispers') else 'plain')
        by[kind].append(cer); by['all'].append(cer)
        if cer > .25 and len(l['text']) > 12: bad.append((cer, '/'.join(k), l['text'], heard))
    for kind, v in sorted(by.items()): print(f'  {kind:8} {len(v):4} lines  character error {np.mean(v):.3f}  median {np.median(v):.3f}  within 10%: {np.mean(np.array(v) <= .1):.0%}')
    if loud: print(f'  loudness {np.percentile(loud, 5):.1f} .. {np.median(loud):.1f} .. {np.percentile(loud, 95):.1f} LUFS, peak {peak:.2f}')
    for cer, k, t, h in sorted(bad, reverse=True)[:25]: print(f'  {cer:.2f} {k}: {t} => {h}')

    idx, blob = packfile.read(O + '/sfx.mp3'); F = {k: [packfile.unmp3(blob[c[0]:c[0] + c[1]], SR) for c in cs] for k, cs in idx['clips'].items()}
    A = {k: x for k, (c, x) in clips(O + '/amb.mp3')[0].items()}
    silent = [k for k, v in F.items() if min(np.abs(x).max() for x in v) < .02] + [k for k, x in A.items() if np.abs(x).max() < .02]
    print(f"effects: {len(F)} sounds, {sum(map(len, F.values()))} clips; ambience: {len(A)} beds; silent: {silent or 'none'}")
    M = json.load(open(HERE + '/music/cues.json')); ml = []
    for k in M: ml.append(lufs(packfile.unmp3(open(f'{O}/music/{k}.mp3', 'rb').read(), 32000, 2), 32000))
    print(f'music: {len(M)} cues, {sum(1 for c in M.values() if c.get("layer"))} layered, {sum(c["len"] for c in M.values()) / 60:.1f} min, {min(ml):.1f} .. {max(ml):.1f} LUFS')
    size = lambda g: sum(os.path.getsize(f) for f in glob.glob(O + '/' + g)) / 2 ** 20
    print(f"size: voice {size('voice/*'):.1f}, music {size('music/*'):.1f}, effects {size('sfx.mp3'):.1f}, ambience {size('amb.mp3'):.1f}, total {size('**/*.mp3'):.1f} MiB")

    if a.reels:
        D = a.reels; os.makedirs(D, exist_ok=True); notes = []
        def cut(name, items):
            items = [(t, x) for t, x in items if x is not None]
            if not items: return
            reel(f'{D}/{name}.mp3', [x for _, x in items]); t = 0; notes.append(f'## {name}.mp3\n')
            for s, x in items: notes.append(f'- {int(t // 60)}:{int(t % 60):02d} {s}'); t += len(x) / SR + .6
            notes.append('')
        line = lambda k: (f"{'/'.join(k)} {V[k][0]['who']} ({V[k][0]['mood']}): {V[k][0]['text']}", V[k][2]) if k in V else ('', None)
        scene = lambda ch, grp: [line((ch, k)) for k in L.get(ch, {}) if k.split('.')[0] in grp.split()]
        for name, ch, grp in SCENES: cut(name, scene(ch, grp))
        cast = []
        for who in dict.fromkeys(v[0]['who'] for v in V.values()):
            ks = [k for k in V if V[k][0]['who'] == who and k[0] != 'barks' and not V[k][1][7] and not V[k][0].get('fx')]
            if ks: cast.append(line(min(ks, key=lambda k: abs(V[k][1][2] - 4))))
        cut('cast', cast)
        cut('songs', [line(k) for k in sorted(V) if V[k][1][7] & 1])
        cut('barks', [line(k) for k in V if k[0] == 'barks'][::3])
        cut('effects', [(k, F[k][0]) for k in EFFECTS if k in F])
        cut('footsteps', [(k, np.concatenate([np.pad(x, (0, max(0, SR // 2 - len(x)))) for x in F[k][:4]])) for k in F if k.startswith(('step', 'hoof'))])
        cut('ambience', [(k, x[:SR * 6] * 2) for k, x in A.items()])
        parts, t = [], 0; notes.append('## score.mp3\n')
        for k in M:
            x = packfile.unmp3(open(f'{O}/music/{k}.mp3', 'rb').read(), 32000, 2)[16000:16000 + 32000 * 8]
            if M[k].get('layer'):
                h = packfile.unmp3(open(f'{O}/music/{k}.hi.mp3', 'rb').read(), 32000)[16000:16000 + len(x)]
                x = x + h[:, None] * np.clip((np.arange(len(x)) / 32000 - 3.5), 0, 1)[:, None]
            x = x.copy(); x[:3200] *= np.linspace(0, 1, 3200)[:, None]; x[-16000:] *= np.linspace(1, 0, 16000)[:, None]
            notes.append(f'- {int(t // 60)}:{int(t % 60):02d} {k}' + (' (layer enters halfway)' if M[k].get('layer') else '')); parts.append(x); t += len(x) / 32000
        open(f'{D}/score.mp3', 'wb').write(packfile.mp3(np.clip(np.concatenate(parts), -1, 1), 32000, 128))
        open(f'{D}/README.md', 'w').write('# Audio review reels\n\n' + '\n'.join(notes) + '\n')


SCENES = [('scene-mob', 'mob', 'worse run'), ('scene-onions', 'onions', 'onion cake'), ('scene-muffin', 'gingerbread', 'muffin'), ('scene-charm', 'keep', 'charm'),
          ('scene-ogre', 'unmasked', 'ogre'), ('scene-truth', 'stars', 'truth'), ('scene-sorry', 'apology', 'sorry'), ('scene-love', 'trueform', 'love')]
EFFECTS = ('ui_ok prompt_hit pickup secret win fail page_turn paper_rip punch slap bonk clang crash_body boing pop slip roar roar_small growl burp fart bray gasp_crowd cheer aww '
           'dragon_roar dragon_growl dragon_purr dragon_whimper wings fire_breath fire_whoosh splash_big mud_squelch door_open door_burst wood_break glass_break sword_clash '
           'magic_chime magic_swirl transform poof nose_grow bird_pop sting_comic sting_shock sting_win').split()

if __name__ == '__main__': main()
