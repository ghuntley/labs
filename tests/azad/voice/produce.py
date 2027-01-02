"""Queues the directed script for studio.py, reviews the takes and packs them into the game.
  QUEUE=dir python produce.py record PHASE [chapters,voices]
  QUEUE=dir python produce.py review
  QUEUE=dir python produce.py retake PHASE [limit] [reasons]
  QUEUE=dir python produce.py pack
"""
import glob, json, math, os, re, subprocess, sys, zlib
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from moods import MOODS, HOT, HUSHED

Q = os.environ.get('QUEUE', 'queue')
GAME = os.path.normpath(os.path.join(HERE, '../../../games/azad'))
NAMES = {'Gurgeh': 'Gurgay', 'Jernau': 'Jerno', 'Eä': 'Ayah', 'Echronedal': 'Ekronedal', 'Groasnachek': 'Groaznachek', 'Pequil': 'Peckwill',
         'Tounse': 'Toonse', 'Goforiev': 'Goforiev', 'Bermoiya': 'Bermoya', 'Wescekibold': 'Weskekibold', 'Krowo': 'Kroh-oh', 'Nicosar': 'Nickosar',
         'Yomonul': 'Yomonool', 'Marain': 'Marayn', 'grif': 'griff', 'Klaff': 'Klaff', 'Morat': 'Morat', 'Dutleysdaughter': "Dutley's daughter", 'crux': 'crux'}
FX = {'narr': 'narr', 'flere': 'drone', 'ship': 'ship', 'adj': 'hall'}
RX = re.compile(r'\b(' + '|'.join(NAMES) + r')\b')


def spoken(t):
    t = RX.sub(lambda m: NAMES[m.group(1)], t)
    t = re.sub(r'\s*—\s*$', '--', t)
    return re.sub(r'\s*—\s*', '-- ', t).strip()


def plan():
    L = json.loads(subprocess.check_output(['node', os.path.join(HERE, '../story/compile.mjs'), '--json']))
    for i, l in enumerate(L):
        assert l['mood'] in MOODS, l
        l.update(i=i, voice=l['who'], key=f"{l['id']}-{zlib.crc32((l['who'] + l['text']).encode()) % 46656:x}", thought='inner' in l['dir'])
    return L


def script(l, d=None, turns=True):
    t = l['text']
    if not turns: t = re.sub(r'\[[^\]]*\]\s*', '', t)
    t = re.sub(r'\{([a-z ]+)\}', r'[\1]', t)
    body = ' '.join(p if p.startswith('[') else spoken(p) for p in re.split(r'(\[[^\]]*\])', t) if p.strip())
    return f"[{d or l['dir']}] {body}"


def target(l):
    a = MOODS[l['mood']]['aro']
    if a > 0 and re.search(HUSHED, l['dir'], re.I) and not re.search(r'fierce|fury|rage|urgent', l['dir']): a = min(a, 0.08 if l['mood'] in HOT else 0.02)
    return round(a * (0.8 if l['voice'] == 'narr' else 1), 3)


def job(l, jid=None, takes=None, **kw):
    m = MOODS[l['mood']]; say = spoken(l['shown']); words = len(say.split())
    names = sum(len(n) for n in RX.findall(l['shown']))
    need = (0.6 if words <= 2 else 0.75 if words <= 4 else 0.86) - min(0.35, names / max(1, len(say)) * 0.6)
    feel = dict(aro=target(l), val=m['val'] * (0.8 if l['voice'] == 'narr' else 1), emo=m['emo'], avoid=m['avoid'], live=0.3)
    jid = jid or l['key']; seed = zlib.crc32(jid.encode()) % 100000
    push = dict(text=script(l, f"{m['plain']}, {l['dir']}"), seed=seed + 1)
    j = dict(id=jid, key=l['key'], voice=l['voice'], want=[say, l['shown']], words=words, need=round(max(0.45, need), 2),
             exp=round(max(0.7, len(say) / (12.5 * m['pace'])), 2), feel=feel, hot=l['mood'] in HOT,
             takes=takes or [dict(text=script(l), seed=seed), dict(text=script(l), seed=seed + 1, opt={'temperature': 0.9}),
                             dict(text=script(l, f"{m['plain']}, {l['dir']}", False), seed=seed + 2, opt={'temperature': 0.85, 'top_p': 0.85}),
                             dict(text=script(l, None, False), seed=seed + 3, opt={'temperature': 0.75, 'top_p': 0.8})])
    if not takes:
        heat = abs(feel['aro'])
        if l['mood'] in HOT and l['voice'] != 'narr' and heat >= 0.1:
            j.update(min=2, floor=-0.1, extra=1); feel['w'] = 2.0; j['takes'][1] = push
            j['takes'][2] = dict(text=script(l, f"intensely, {m['plain']}", False), seed=seed + 2)
        elif l['mood'] in ('joke', 'tease', 'plead', 'surprise'): j.update(floor=-0.1, extra=1); feel['w'] = 1.6; j['takes'][1] = push
        elif heat >= 0.09: j.update(floor=-0.25, extra=1); feel['w'] = 1.5; j['takes'][1] = push
    if names: j['lost'] = 12 + min(10, names // 2)
    if re.search('whisper|hiss', l['dir']): j.update(mosmin=1.8, simmin=0.1)
    j.update(kw)
    return j


def queue(phase, jobs, size=6):
    runs = {}
    for j in jobs: runs.setdefault(j['voice'], []).append(j)
    blocks = []
    for v, r in runs.items():
        k = math.ceil(len(r) / size)
        for b in range(k):
            part = r[b * size:(b + 1) * size]
            for j in part: j['w'] = f'{v}{b}'
            blocks.append(((b + 0.5) / k, part))
    jobs = [j for _, part in sorted(blocks, key=lambda x: x[0]) for j in part]
    p = f'{Q}/jobs/{phase}.json'
    json.dump(jobs, open(f'{Q}/{phase}.tmp', 'w')); os.replace(f'{Q}/{phase}.tmp', p)
    print(phase, len(jobs), 'jobs,', round(sum(j['exp'] for j in jobs) / 60, 1), 'min of audio')


def refs(): return json.load(open(f'{Q}/refs/refs.json'))


def record(phase, f=''):
    R = refs(); want = set(f.split(',')) if f else None
    done = {j['key'] for p in glob.glob(f'{Q}/jobs/*.json') for j in json.load(open(p)) if 'key' in j}
    queue(phase, [job(l) for l in plan() if l['voice'] in R and l['key'] not in done and (not want or {l['ch'], l['voice']} & want)])


def results():
    R = {}
    for p in sorted(glob.glob(f'{Q}/jobs/*.json')):
        d = f'{Q}/out/{os.path.basename(p)[:-5]}'
        have = set(os.listdir(d)) if os.path.isdir(d) else set()
        for j in json.load(open(p)):
            if 'key' in j and j['id'] + '.json' in have:
                r = json.load(open(f"{d}/{j['id']}.json"))
                t = next((t for t in r['takes'] if t['i'] == r['best']), None)
                R.setdefault(j['key'], []).append((t, f"{d}/{j['id']}.flac"))
    return R


def best(c):
    c = [x for x in c if x[0]]
    return max(c, key=lambda x: (x[0]['ok'], x[0]['score'])) if c else (None, None)


def weak(l, t, ref):
    if not t: return 'missing'
    if not t['ok']: return t['why']
    want = target(l); rest = 0.48 + 0.6 * (ref['aro'] - 0.48)
    if t['speech'] > 1.2 and abs(want) >= 0.1 and not any(t['emo'].get(e, 0) > 0.5 for e in MOODS[l['mood']]['emo']) and (t['aro'] - rest) / want < 0.25: return 'underplayed'
    if t['speech'] > 3 and l['mood'] not in ('dry', 'cold', 'calm', 'sad', 'weary') and t['rng'] < 3.5: return 'monotone'
    if t['speech'] > 3 and t['mos'] < (2.5 if l['mood'] in HOT else 3.2) and not re.search('whisper|hiss', l['dir']): return 'rough'
    return ''


def review(show=True):
    R, F, out = results(), refs(), []
    for l in plan():
        if l['key'] not in R: continue
        t = best(R[l['key']])[0]; w = weak(l, t, F[l['voice']])
        if w:
            out.append((l, w, len(R[l['key']])))
            if show: print(f"{l['id']:22} {l['voice']:8} {l['mood']:8} {w:12} " + (f"aro={t['aro']} sim={t['sim']} mos={t['mos']} | {t['heard'][:80]}" if t else ''))
    if show: print(len(out), 'weak of', len(R))
    return out


def retake(phase, limit='60', only=''):
    W = [w for w in review(False) if w[2] < 3 and (not only or any(o in w[1] for o in only.split(',')))]
    W.sort(key=lambda w: (w[1] in ('underplayed', 'monotone', 'rough'), -abs(MOODS[w[0]['mood']]['aro'])))
    jobs = []
    for l, w, n in W[:int(limit)]:
        m = MOODS[l['mood']]; jid = f"{l['key']}r{n}"; s = zlib.crc32(jid.encode()) % 100000
        strong = f"intensely, {l['dir']}" if w in ('underplayed', 'monotone') else l['dir']
        j = job(l, jid, [dict(text=script(l, strong), seed=s), dict(text=script(l, f"{m['plain']}, {l['dir']}", False), seed=s + 1),
                         dict(text=script(l, m['plain'], False), seed=s + 2, opt={'temperature': 0.85})], min=2)
        j['feel']['w'] = 1.5; jobs.append(j)
    queue(phase, jobs)


def pack():
    import soundfile as sf, master
    R = results(); out = os.path.join(GAME, 'assets/voice'); os.makedirs(out, exist_ok=True)

    def one(l):
        t, f = best(R.get(l['key'], []))
        if not t: print('MISSING', l['id']); return None
        a, sr = sf.read(f, dtype='float32')
        db = MOODS[l['mood']]['db'] * (0.6 if l['voice'] == 'narr' else 1)
        cut = l['shown'].endswith('—')
        y = master.master(master.tidy(a, sr, cut), FX.get(l['voice'], ''), (['thought'] if l['thought'] else []) + (['cut'] if cut else []), db)
        return l, master.mp3(y), int(len(y) / master.SR * 1000)
    with ThreadPoolExecutor(4) as ex: done = [r for r in ex.map(one, plan()) if r]
    packs = {}
    for r in done: packs.setdefault(r[0]['ch'], []).append(r)
    index = {}
    for ch, items in packs.items():
        off, idx, blob = 0, {}, []
        for l, data, ms in items: idx[l['id'].split('.', 1)[1]] = [off, len(data), ms]; blob.append(data); off += len(data)
        open(f'{out}/{ch}.bin', 'wb').write(b''.join(blob)); index[ch] = idx
    body = '\n'.join(f'  {ch}: ' + json.dumps(idx, separators=(',', ':')) + ',' for ch, idx in index.items())
    open(os.path.join(GAME, 'js/voices.js'), 'w').write('// Generated by tests/azad/voice/produce.py: chapter -> line -> [offset, bytes, ms].\nexport const VOICES = {\n' + body + '\n};\n')
    print(len(done), 'lines,', round(sum(len(d) for _, d, _ in done) / 1e6, 1), 'MB,', round(sum(ms for *_, ms in done) / 60000, 1), 'min')


if __name__ == '__main__':
    cmd, args = sys.argv[1], sys.argv[2:]
    if cmd == 'plan':
        for l in plan(): print(l['id'], script(l))
    else: globals()[cmd](*args)
