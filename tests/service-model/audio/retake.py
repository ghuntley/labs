# A second sitting for the lines whose best take came out weak.
#
#   python retake.py queue <queue> <name> [limit]   writes jobs/<name>-recast.json
#   python retake.py keep <queue> <name>            promotes retakes that beat the original to out/c-<name>/
#
# pack.py skips phases with 'cast' in the name, so a retake is heard only once promoted.
import os, sys, re, json, glob, copy, shutil, difflib
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE)
from cast import MOODS
from direct import STRONG, plain, styles, through

def chosen(q):
    """id -> (job, phase, best take or None), following the order pack.py reads."""
    out = {}
    for f in sorted(glob.glob(f'{q}/jobs/*.json')):
        ph = os.path.basename(f)[:-5]
        if 'cast' in ph: continue
        for j in json.load(open(f)):
            p = f"{q}/out/{ph}/{j['id']}.json"
            if os.path.exists(p): out[j['id']] = (j, ph, best(p))
    for f in sorted(glob.glob(f'{q}/out/c-*/*.json')):
        i = os.path.basename(f)[:-5]
        if i in out: out[i] = (out[i][0], os.path.basename(os.path.dirname(f)), best(f))
    return out

def best(p):
    r = json.load(open(p)); return next((t for t in r['takes'] if t['i'] == r['best']), None)

def garbled(j, b):
    """The longest stretch of letters that disagrees with the script."""
    def norm(t):
        t = plain(t).lower()
        for x, y in ((r'un-?charles', 'charles'), (r'\bmanor', 'manner'), (r'\b(cu|queue?)(e|ing)\b', 'queue')): t = re.sub(x, y, t)
        return re.sub(r'[^a-z]', '', t)
    h = norm(b['heard'])
    if re.search(r'\d', b['heard']): return b['lost'] if b['acc'] < 0.9 else 0
    def worst(w):
        sm = difflib.SequenceMatcher(None, norm(w), h, autojunk=False)
        return max([max(i2 - i1, j2 - j1) for op, i1, i2, j1, j2 in sm.get_opcodes() if op != 'equal'] or [0])
    return min(b['lost'], min(worst(w) for w in j['want']))

def faults(j, b):
    """How much a take needs redoing; 0 means it stands."""
    if not b: return 9
    hot = bool(j.get('hot')); long = b['speech'] > 2.2; f = 0 if b['ok'] else 2
    g = garbled(j, b)
    if g >= 4 or (g >= 3 and b['acc'] < 0.97) or (b['acc'] < 0.92 and j['words'] > 3 and g >= 2): f += 1 + g / 8
    if long:
        f += max(0, (2.9 if hot else 3.5) - b['mos']) * 1.5
        f += max(0, (0.36 if hot else 0.42) - b['like']) * 8
        f += max(0, abs(b.get('st', 0)) - (11 if hot else 8)) * 0.3
    if j['mood'] in STRONG and j['words'] > 3: f += max(0, b['miss'] - 0.36) * 5
    elif j['words'] > 3: f += max(0, b['miss'] - 0.45) * 5
    return f

def worth(j, b): return -99 if not b else b['score'] - 3 * faults(j, b) - (5 if not b['ok'] else 0)

def again(j, b, salt):
    j = copy.deepcopy(j); m = MOODS[j['mood']]; first = j['takes'][0]['text']; seed = j['takes'][0]['seed'] + salt
    body = j['takes'][-1]['text']; a, c = styles(j['cast'], j['mood'], seed)
    lead = re.match(r'\[([^\]]+)\]', first); own = lead.group(1) if lead else a
    bare = re.sub(r'</?emphasis>', '', first)
    takes = [bare, through(c if c != own else m['say'][0], body)]
    if b and b['miss'] > 0.3 and m['more']: takes.insert(1, f"[{m['say'][-1]}] {body}")
    if b and (b['mos'] < 3.3 or abs(b.get('st', 0)) > 8) and j.get('hot'):
        takes = [f"[{own}, clearly] {body}" if bare == first or '[' not in bare[1:] else bare, f"[{m['say'][0]}, controlled] {body}"]
    j['takes'] = [{'text': t, 'seed': seed + k, **({'opt': {'temperature': 0.85}} if k else {})} for k, t in enumerate(takes[:3])]
    j['takes'].append({'text': f"[{m['say'][0]}] {body}", 'seed': seed + 7, 'only': 'fail', 'opt': {'temperature': 0.8, 'top_p': 0.85}})
    j.update(min=2, lost=5, g=j['id'], keep=True); j.pop('floor', None)  # every take is kept, to be judged here
    if j['words'] > 4: j['need'] = 0.93
    return j

if __name__ == '__main__':
    cmd, q, name, *rest = sys.argv[1:]
    C = chosen(q); ph = f'{name}-recast'
    if cmd == 'queue':
        tried = {j['id'] for f in glob.glob(f'{q}/jobs/*-recast.json') for j in json.load(open(f))}
        weak = sorted(((faults(j, b), i) for i, (j, _, b) in C.items() if i not in tried), reverse=True)
        weak = [(f, i) for f, i in weak if f > 0.15][:int(rest[0]) if rest else 60]
        J = [again(C[i][0], C[i][2], 1000 + len(tried)) for _, i in weak]
        json.dump(J, open(f'{q}/jobs/{ph}.json', 'w'))
        for (f, i), j in zip(weak, J): print(f'{f:.2f} {i} {j["takes"][0]["text"][:90]}')
        print(len(J), 'retakes')
    else:
        os.makedirs(f'{q}/out/c-{name}', exist_ok=True); n = k = 0
        for j in json.load(open(f'{q}/jobs/{ph}.json')):
            p = f"{q}/out/{ph}/{j['id']}"
            if not os.path.exists(p + '.json'): continue
            n += 1; o, _, old = C[j['id']]; r = json.load(open(p + '.json'))
            src = {t['i']: p if t['i'] == r['best'] else f"{p}_t{t['i']}" for t in r['takes'] if 'acc' in t}
            new = max((t for t in r['takes'] if t['i'] in src and os.path.exists(src[t['i']] + '.flac')), key=lambda t: worth(o, t), default=None)
            if new and worth(o, new) > worth(o, old) + 0.1:
                k += 1; dst = f"{q}/out/c-{name}/{j['id']}"
                shutil.copyfile(src[new['i']] + '.flac', dst + '.flac'); json.dump({**r, 'best': new['i']}, open(dst + '.json', 'w'))
        print(f'kept {k} of {n}')
