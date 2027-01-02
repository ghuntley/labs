"""Recorded effects, ambience and loops, all from CC0 recordings on Freesound.

  python effects.py find [names...]    search, audition candidates with an AudioSet tagger, write sources.json
  python effects.py build [names...]   cut, level and encode what sources.json lists into assets/sfx/pack.bin and assets/amb/

catalogue.txt says what each sound should be. sources.json records the chosen recordings, so `build` alone
reproduces the game's audio. Work files live in $SOUND_WORK (/tmp/mus).
"""
import html, json, math, os, re, subprocess, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.normpath(os.path.join(HERE, '../../../games/big-lebowski'))
W = os.environ.get('SOUND_WORK', '/tmp/mus')
CLI = os.environ.get('AUDIOCPP', '/tmp/dr/acpp/audiocpp_cli')
SR = 32000
SRC = os.path.join(HERE, 'sources.json')
for d in ('q', 'raw', 'cut'): os.makedirs(f'{W}/{d}', exist_ok=True)


def catalogue():
    out, kind = {}, ''
    for ln in open(os.path.join(HERE, 'catalogue.txt')):
        ln = ln.strip()
        if not ln or ln.startswith('#'): continue
        if ln.startswith('['): kind = ln[1:-1]; continue
        name, q, sec, db, labels, *rest = [p.strip() for p in ln.split('|')]
        fl = {}
        for f in (rest[0].split() if rest else []):
            k, _, v = f.partition('='); fl[k] = v or True
        out[f'{kind}/{name}'] = dict(kind=kind, name=name, q=[s.strip() for s in q.split(';')], sec=float(sec), db=float(db),
                                     labels=[s.strip() for s in labels.split(';') if s.strip()], n=int(fl.get('n', 1)), fl=fl)
    return out


def get(url, path=None, upto=0):
    if path and os.path.exists(path): return open(path, 'rb').read()
    H = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64)'}
    if upto: H['Range'] = f'bytes=0-{upto}'
    for i in range(5):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers=H), timeout=90).read()
            if path: open(path + '.tmp', 'wb').write(data); os.replace(path + '.tmp', path)
            return data
        except Exception as e:
            if getattr(e, 'code', 0) == 404: return b''
            time.sleep(3 + 8 * i)
    return b''


def search(q, lo, hi, pg=1):
    f = f'license:"Creative Commons 0" duration:[{lo} TO {hi}]'
    url = 'https://freesound.org/search/?' + urllib.parse.urlencode({'q': q, 'f': f, **({'g': 0} if pg < 0 else {}), **({'page': pg} if pg > 1 else {})})
    page = get(url, f"{W}/q/{re.sub(r'[^a-z0-9]+', '_', q.lower())}_{lo}_{hi}{'' if pg == 1 else f'_{pg}'}.html").decode('utf8', 'replace')
    out = []
    for rank, blk in enumerate(page.split('class="bw-player"')[1:]):
        a = dict(re.findall(r'data-([a-z0-9-]+)="([^"]*)"', blk[:3000]))
        if 'License: Creative Commons 0' not in blk or 'mp3' not in a: continue
        r = re.search(r'Average rating of ([\d.]+)', blk)
        out.append(dict(id=int(a['sound-id']), user=html.unescape(a['username']), title=html.unescape(a['title']), dur=float(a['duration']),
                        dl=int(a.get('num-downloads') or 0), stars=float(r[1]) if r else 3.6, rank=rank,
                        src=re.search(r'previews/(\d+/\d+_\d+)', a['mp3'])[1]))
    return out


def raw(src):
    p = f"{W}/raw/{src.split('/')[1]}.mp3"  # the first minute or so is plenty
    return p if get(f'https://cdn.freesound.org/previews/{src}-hq.mp3', p, 1400000) else None


def load(p, limit=50):
    b = subprocess.run(['ffmpeg', '-v', 'error', '-t', str(limit), '-i', p, '-ac', '1', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True).stdout
    return np.frombuffer(b, np.float32).copy()


def env(w, hop=320):
    k = len(w) // hop
    return np.sqrt((w[:k * hop].reshape(k, hop) ** 2).mean(1)) + 1e-7 if k else np.array([1e-7])


def cut(w, c):
    """Start and length in samples of the part worth keeping."""
    e = env(w); n = int(c['sec'] * 100)
    if c['kind'] != 'sfx':
        need = n + int(xf(c) * 100)
        if len(e) <= need: return 0, len(w)
        db = 20 * np.log10(e); best, at = 1e9, 0
        for i in range(min(100, len(e) - need), len(e) - need + 1, 50):
            s = db[i:i + need]; cost = s.std() + abs(s[:100].mean() - s[-100:].mean()) * 0.5 + max(0, np.percentile(s, 99) - np.median(s) - 14) * 0.3 - 0.05 * s.mean()
            if cost < best: best, at = cost, i
        return at * 320, need * 320
    top = e.max()
    if 's' in c['fl']:
        cs = np.concatenate([[0], np.cumsum(e ** 2)])
        if len(e) > n:
            i = int(np.argmax(cs[n:] - cs[:-n]))
            # back up to where this event began
            j = i
            while j > max(0, i - 60) and e[j] > top * 0.05: j -= 1
            a = j
        else: a = int(np.argmax(e > top * 0.03))
    else:
        on = np.where(e > top * 0.25)[0]; a = int(on[0]) if len(on) else 0
        # prefer the first strong event, unless a much stronger one follows
        if e[a:a + n].max() < top * 0.6: a = int(np.argmax(e > top * 0.6))
        k = a
        while k > max(0, a - 25) and e[k - 1] > top * 0.04: k -= 1
        a = max(0, k - 1)
    seg = e[a:a + n]
    live = np.where(seg > seg.max() * 0.012)[0]
    b = a + (int(live[-1]) + 4 if len(live) else len(seg))
    return a * 320, min(len(w) - a * 320, (min(b, a + n) - a) * 320)


def xf(c): return min(2.0, c['sec'] * 0.2)


def tag(paths, k=40):
    """{path: {label: score}}"""
    if not paths: return {}
    seq = f'{W}/seq.json'; json.dump([{'audio': p, 'options': {'top_k': k}} for p in paths], open(seq, 'w'))
    o = subprocess.run([CLI, '--task', 'cls', '--family', 'ced', '--model', f'{W}/ced.gguf', '--request-sequence', seq, '--backend', 'cpu', '--threads', '2'],
                       capture_output=True, text=True).stdout
    res = [json.loads(l.split('=', 1)[1])['data']['scores'] for l in o.splitlines() if l.startswith('custom_schema_output=')]
    return {p: {s['label']: s['score'] for s in r} for p, r in zip(paths, res)}


BAD = re.compile(r'\b(singing bowl|tibetan|8.?bit|chiptune|remix|song|beat|bpm|synth(esized)?|meme|fart|baby|horror|zombie|glitch|lofi|lo-fi)\b', re.I)


def candidates(c):
    sec = c['sec']
    lo, hi = (max(0.1, round(sec * 0.4, 1)), 20 if sec > 1 else 10) if c['kind'] == 'sfx' else (int(max(2, sec * (0.8 if c['kind'] == 'loop' else 1))), 180 if c['kind'] == 'amb' else 90)
    seen = {}
    for qi, q in enumerate(c['q']):
        for r in search(q, lo, hi):
            t = r['title'].lower()
            if BAD.search(t) and not BAD.search(q): continue
            if 'x' in c['fl'] and any(x in t for x in c['fl']['x'].split(',')): continue
            if 't' in c['fl'] and not any(x in t for x in c['fl']['t'].split(',')): continue
            words = [x for x in re.findall(r'[a-z]+', q) if len(x) > 2 and x not in ('the', 'and', 'sound', 'short', 'single', 'loop', 'foley', 'ambience', 'into')]
            hit = sum(x[:5] in t for x in words) / max(1, len(words))
            r['prior'] = 0.3 * math.log10(r['dl'] + 10) + 0.4 * (r['stars'] - 4) - 0.05 * r['rank'] - 0.25 * qi + 0.8 * hit
            if c['kind'] == 'sfx' and r['dur'] > sec * 5: r['prior'] -= 0.4
            seen.setdefault(r['id'], r)
        if len(seen) >= 8: break
    return sorted(seen.values(), key=lambda r: -r['prior'])[:(5 if c['kind'] == 'sfx' else 3) + c['n']]


def audition(k, c, r):
    p = raw(r['src'])
    if not p: return None
    w = load(p)
    if len(w) < SR * 0.08 or np.abs(w).max() < 0.01: return None
    a, n = cut(w, c); x = w[a:a + n]
    if len(x) < SR * 0.06: return None
    e = env(x); floor = 20 * np.log10(np.percentile(env(w), 10) / e.max())
    clip = float((np.abs(x) > 0.995).mean())
    y = resample_poly(x / (np.abs(x).max() + 1e-9) * 0.7, 1, 2)
    if len(y) < 16000: y = np.pad(y, (0, 16000 - len(y)))
    f = f"{W}/cut/{k.replace('/', '_')}_{r['id']}.wav"; sf.write(f, y[:160000], 16000)
    return f, (r, a, n, floor, clip)


def find(only):
    C = catalogue(); S = json.load(open(SRC)) if os.path.exists(SRC) else {}
    todo = [k for k in C if (C[k]['name'] in only or k in only) or (not only and not S.get(k))]
    used = {r['id'] for k, v in S.items() if k not in todo for r in v}
    finder, pool = ThreadPoolExecutor(3), ThreadPoolExecutor(12)
    jobs = {k: finder.submit(lambda k=k: [pool.submit(audition, k, C[k], r) for r in candidates(C[k])]) for k in todo}
    for k in todo:
        c = C[k]; info = dict(z for z in (j.result() for j in jobs[k].result()) if z); paths = list(info)
        T = tag(paths); ranked = []
        for f, t in T.items():
            r, a, n, floor, clip = info[f]
            fit = sorted((t.get(l, 0) for l in c['labels']), reverse=True)
            s = (1.5 if 't' in c['fl'] else 3) * fit[0] + 1.0 * sum(fit[1:3]) + r['prior']
            if 'v' not in c['fl']: s -= 4 * max(0, t.get('Speech', 0) - 0.1)
            if 'm' not in c['fl']: s -= (6 if c['kind'] != 'sfx' else 3) * max(0, t.get('Music', 0) - 0.15)
            elif c['kind'] == 'sfx' and 'v' not in c['fl']: s += t.get('Music', 0)
            if c['kind'] == 'sfx':
                s -= max(0, floor + 30) * 0.03
                if n < c['sec'] * SR * 0.35: s -= 0.5
            s -= min(1, clip * 200) + (1.5 if r['id'] in used else 0)
            ranked.append((s, r, a, n, fit[0], t))
        ranked.sort(key=lambda z: -z[0])
        pick, users = [], set()
        for z in sorted(ranked, key=lambda z: -z[0]):
            if len(pick) < c['n'] and z[1]['user'] not in users: pick.append(z); users.add(z[1]['user'])
        for z in ranked:
            if len(pick) < c['n'] and z not in pick: pick.append(z)
        S[k] = [dict(id=r['id'], user=r['user'], title=r['title'], src=r['src'], at=round(a / SR, 2), len=round(n / SR, 2)) for _, r, a, n, *_ in pick]
        used |= {z[1]['id'] for z in pick}
        for s, r, a, n, fit, t in pick:
            print(f"{k:20} {s:5.2f} fit={fit:.2f} {r['id']} {r['title'][:44]!r} by {r['user']} [{n / SR:.1f}s] {', '.join(list(t)[:3])}", flush=True)
        if not pick: print(k, 'NOTHING', flush=True)
        json.dump(S, open(SRC, 'w'), indent=0, ensure_ascii=False)


def hp(w, f): return sosfilt(butter(2, f, 'high', fs=SR, output='sos'), w).astype(np.float32)


def level(w, db, loop):
    e = env(w)
    act = e if loop else e[e > e.max() * 0.1]
    g = 10 ** (db / 20) / (np.sqrt((act ** 2).mean()) + 1e-9)
    w = w * min(g, 30)
    k, c = 0.6, 0.95; o = np.abs(w) > k
    w[o] = np.sign(w[o]) * (k + (c - k) * np.tanh((np.abs(w[o]) - k) / (c - k)))
    return w


def mp3(w, path, kbps):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', f'{kbps}k',
                    '-write_xing', '0', '-id3v2_version', '0', '-f', 'mp3', path], input=w.astype(np.float32).tobytes(), check=True)


PAD = 0.25


def looped(w, x):
    """Crossfades the tail over the head and pads both ends so any decoder offset still loops cleanly."""
    x = min(x, len(w) // 4); r = np.linspace(0, 1, x, dtype=np.float32)
    y = w[:len(w) - x].copy(); y[:x] = w[:x] * np.sqrt(r) + w[len(w) - x:] * np.sqrt(1 - r)
    return y


def padded(y):
    p = int(PAD * SR); return np.concatenate([y[-p:], y, y[:p]])


def build(only):
    C = catalogue(); S = json.load(open(SRC)); man_p = os.path.join(HERE, 'built.json')
    M = {k: v for k, v in (json.load(open(man_p)) if os.path.exists(man_p) else {}).items() if k in C and S.get(k)}
    clips = {}
    if M and only:
        blob = open(f'{GAME}/assets/sfx/pack.bin', 'rb').read()
        clips = {k[4:]: blob[v[0]:v[0] + v[1]] for k, v in M.items() if k.startswith('sfx/')}
    for k, c in C.items():
        if only and c['name'] not in only and k not in only: continue
        if not S.get(k): continue
        def piece(r):
            w = load(raw(r['src']), max(50, r['at'] + r['len'] + 1))
            w = hp(w, 30 if c['kind'] != 'sfx' or c['db'] > -19 else 60)
            x = w[int(r['at'] * SR):int((r['at'] + r['len']) * SR)].copy()
            if r.get('rate'):  # varispeed
                x = resample_poly(x, 100, int(round(100 * r['rate']))).astype(np.float32)
            for l in r.get('mix', []):
                y = piece(l); y = y / (np.abs(y).max() + 1e-9) * (np.abs(x).max() + 1e-9) * l.get('g', 0.5)
                d = int(l.get('dt', 0) * SR); f = min(len(y) // 3, SR // 10); y[-f:] *= np.linspace(1, 0, f)
                if d + len(y) > len(x): x = np.pad(x, (0, d + len(y) - len(x)))
                x[d:d + len(y)] += y
            return x
        parts = [piece(r) for r in S[k]]
        if c['kind'] == 'sfx':
            out, idx, at = [np.zeros(SR // 10, np.float32)], [], 0.1
            for x in parts:
                x = level(x, c['db'] + S[k][0].get('gain', 0), False)
                i, o = int(0.004 * SR) if 's' not in c['fl'] else int(0.08 * SR), min(len(x) // 3, int(max(0.04, min(0.5, len(x) / SR * 0.2)) * SR))
                x[:i] *= np.linspace(0, 1, i); x[-o:] *= np.linspace(1, 0, o) ** 1.5
                n = len(x) // 320 * 320 or len(x); x = x[:n]
                idx.append([round(at, 2), round(n / SR, 2)]); out += [x, np.zeros(SR // 5, np.float32)]; at += n / SR + 0.2
            mp3(np.concatenate(out), f'{W}/one.mp3', 64); clips[c['name']] = open(f'{W}/one.mp3', 'rb').read(); M[k] = [0, 0, idx]
        else:
            x = parts[0]
            if c['kind'] == 'amb':  # keep the bed under the dialogue
                x = x - 0.35 * sosfilt(butter(2, [900, 3500], 'band', fs=SR, output='sos'), x).astype(np.float32)
            y = padded(looped(level(x, c['db'] + S[k][0].get('gain', 0), True), int(xf(c) * SR)))
            name = c['name'] if c['kind'] == 'amb' else 'loop_' + c['name']
            mp3(y, f'{GAME}/assets/amb/{name}.mp3', 48); M[k] = round((len(y) - 2 * int(PAD * SR)) / SR, 4)
    os.makedirs(f'{GAME}/assets/sfx', exist_ok=True); blob = bytearray()
    for n in sorted(clips):
        M[f'sfx/{n}'][:2] = [len(blob), len(clips[n])]; blob += clips[n]
    open(f'{GAME}/assets/sfx/pack.bin', 'wb').write(blob)
    json.dump(M, open(man_p, 'w'), indent=0)
    credits(S)


def credits(S):
    rows = sorted({(q['user'], q['title'], q['id']) for v in S.values() for r in v for q in [r, *r.get('mix', [])]}, key=lambda r: (r[0].lower(), r[2]))
    os.makedirs(f'{GAME}/assets/credits', exist_ok=True)
    open(f'{GAME}/assets/credits/sound.md', 'w').write(
        '# Sound\n\nVoices: built with Fish Audio. All voices are original synthetic performances by Fish Audio Drama 3\n'
        '(https://huggingface.co/fishaudio/drama-3, pruned 4-bit build of the V2 checkpoint), run through audio.cpp (https://github.com/0xShug0/audio.cpp).\n'
        'These Fish Audio Materials are licensed under the Fish Audio Community License, Version 1.0. Copyright © 39 AI, INC. All Rights Reserved.\n'
        'Each character\'s reference voice was designed from a text description with Qwen3-TTS VoiceDesign (Apache-2.0).\n\n'
        'Music is original: some cues were composed for this game and played with FluidSynth and the MuseScore_General SoundFont (MIT licence), and the rest were generated from text descriptions with ACE-Step 1.5 (MIT licence). See Music for details.\n\n'
        'Sound effects and ambience are cut from public-domain (CC0) recordings shared on Freesound by:\n\n' +
        ''.join(f'- {u}: "{t}" (freesound.org/s/{i})\n' for u, t, i in rows))


if __name__ == '__main__':
    {'find': find, 'build': build}[sys.argv[1]](set(sys.argv[2:]))
