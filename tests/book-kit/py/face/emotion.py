"""Reads emotion from direction tags, acting notes, spoken text and the sound of the voice."""
import os, re, json, math, functools

HERE = os.path.dirname(os.path.abspath(__file__))
LEXFILE = os.path.join(HERE, '../../runtime/face/lexicon.js')


@functools.lru_cache(None)
def lexicon():
    s = open(LEXFILE, encoding='utf-8').read()
    L = json.loads(s[s.index('{', s.index('export const LEXICON')):s.rindex('}') + 1])
    syn = {}
    for e, spec in L['syn'].items():
        for grp in spec.split('|'):
            k = 0.75
            m = re.match(r'\s*([\d.]+):(.*)', grp, re.S)
            if m: k, grp = float(m.group(1)), m.group(2)
            for w in grp.split(): syn.setdefault(w, (e, k))
    tags = {w: (v.split('@')[0], float(v.split('@')[1]) if '@' in v else 0.75) for w, v in L['tags'].items()}
    dl = {}
    for d, ws in L['delivery'].items():
        for w in ws.split(): dl.setdefault(w, d)
    tx = {}
    for e, ws in L['text'].items():
        for w in ws.split(): tx.setdefault(w, e)
    plain = {}
    for e, ws in L['plain'].items():
        for w in ws.split(): plain[w] = (e.split('@')[0], float(e.split('@')[1]))
    return dict(av=L['av'], plain=plain, syn=syn, tags=tags, dl=dl, tx=tx, up=set(L['up'].split()), down=set(L['down'].split()), neg=set(L['neg'].split()),
                mild=set(L.get('mild', '').split()), weak={w: 1 for w in L.get('weak', '').split()}, held=set(L.get('held', '').split()))


def norm(s): return re.sub(r'[\s\-]+', '_', str(s).strip().lower())


def toks(s):
    s = re.sub(r'([a-z])([A-Z])', r'\1 \2', str(s)).lower().replace('’', "'")
    return re.findall(r"[a-zà-ÿ0-9']+|[,.;:!?]", s.replace('_', ' ').replace('-', ' '))


def stems(w):
    yield w
    for suf, rep in (('ly', ''), ('ily', 'y'), ('ally', 'al'), ('ally', ''), ('ically', 'ic'), ('ness', ''), ('iness', 'y'), ('ing', ''), ('ing', 'e'), ('ed', ''), ('ed', 'e'),
                     ('edly', 'ed'), ('ingly', 'ing'), ('ingly', ''), ('s', ''), ('es', ''), ('er', ''), ('est', ''), ('ful', ''), ('fully', ''), ('ish', ''), ('y', ''), ('ity', ''), ('ion', 'e'), ('ation', 'e')):
        if w.endswith(suf) and len(w) - len(suf) >= 3:
            b = w[:-len(suf)] + rep
            yield b
            if not rep and len(b) > 3 and b[-1] == b[-2]: yield b[:-1]
            if suf in ('ing', 'ed', 's'): yield b + ('ed' if suf != 'ed' else 'ing')
    if w.endswith('our'): yield w[:-3] + 'or'


def find(table, w):
    for s in stems(w):
        if s in table: return table[s]
    return None


def parse_override(v):
    """'warm' | 'warm@0.5' | ['warm', .5] | {expr|mood, k, delivery}"""
    if isinstance(v, str):
        e, _, k = v.partition('@'); return dict(expr=e, k=float(k) if k else None, delivery=[])
    if isinstance(v, (list, tuple)): return dict(expr=v[0], k=float(v[1]) if len(v) > 1 else None, delivery=list(v[2]) if len(v) > 2 else [])
    return dict(expr=v.get('expr') or v.get('mood'), k=v.get('k'), delivery=list(v.get('delivery') or []), loose=bool(v.get('loose')))


class Reader:
    def __init__(self, overrides=None):
        self.L = lexicon(); self.over = {norm(k): parse_override(v) for k, v in (overrides or {}).items()}
        for k, o in self.over.items():
            if o['expr'] not in self.L['av']:
                r = self.tag(o['expr'], False) if o['expr'] else None
                if not r: raise ValueError(f"mood override {k!r}: unknown expression {o['expr']!r}")
                o['expr'] = r['expr']
        self.unknown = {}

    def plain(self, s):
        """Flirtatious, seductive and amorous wording always reads as neutral or warm."""
        T = toks(s); P = self.L['plain']; hit = None
        for i, w in enumerate(T):
            h = P.get('_'.join(T[i:i + 2])) or P.get(w)
            if h and (hit is None or h[0] == 'neutral'): hit = h
        return hit

    def tag(self, s, use_over=True):
        """Exact reading of a whole tag."""
        n = norm(s)
        h = self.plain(s)
        if h: return dict(expr=h[0], k=h[1], delivery=[], exact=True, plain=True)
        if use_over and n in self.over:
            o = self.over[n]; r = dict(expr=o['expr'], k=o['k'] if o['k'] is not None else 0.75, delivery=list(o['delivery']), exact=True, loose=o.get('loose'))
            return soften(r) if n in self.L['mild'] else r
        if n in self.L['mild']: return dict(expr='warm', k=0.5, delivery=[], mild=True)
        d = [self.L['dl'][n]] if n in self.L['dl'] else []
        if n in self.L['tags']: e, k = self.L['tags'][n]; return dict(expr=e, k=k, delivery=d)
        if n in self.L['av']: return dict(expr=n, k=0.75, delivery=d)
        hit = find(self.L['syn'], n) or (find(self.L['tags'], n) if '_' not in n else None)
        if hit: return dict(expr=hit[0], k=hit[1], delivery=d)
        if d: return dict(expr=None, k=0, delivery=d)
        return None

    def mild(self, s): return any(w in self.L['mild'] for w in toks(s))

    def scan(self, s):
        """Free text -> ({expr: [score, k]}, set(delivery))."""
        L = self.L; T = toks(s); sc = Scores(); dl = set(); i = 0; rank = 0; mod = 1.0; neg = 0; found = []; boost = 1.0; held = False
        while i < len(T):
            w = T[i]
            if w in ',.;:!?': neg = 0; mod = 1.0; boost = 1.0; held = False; i += 1; continue
            hit = d = None; n = 1; kind = None; weak = False
            for m in (5, 4, 3, 2, 1):
                if i + m > len(T): continue
                g = '_'.join(T[i:i + m])
                if g in self.over: o = self.over[g]; hit = (o['expr'], o['k'] or 0.75); dl.update(o['delivery']); n = m; break
                if g in L['mild']: hit = ('warm', 0.5); weak = True; n = m; break
                if g in L['neg']: kind = 'neg'; n = m; break
                if g in L['held']: kind = 'held'; n = m; break
                if g in L['up']: kind = 'up'; n = m; break
                if g in L['down'] and not (m == 1 and g in L['syn'] and (i + 1 >= len(T) or T[i + 1] in ',.;' or T[i + 1] == 'and')): kind = 'down'; n = m; break
                d = L['dl'].get(g) if m > 1 else find(L['dl'], g)
                hit = L['syn'].get(g) if m > 1 else find(L['syn'], g)
                if hit or d:
                    n = m; weak = g in L['weak'] or (m == 1 and find(L['weak'], g) is not None); break
            if kind == 'neg': neg = 3
            elif kind == 'up': mod = 1.25
            elif kind == 'down': mod = 0.7
            elif kind == 'held': held = True
            elif hit or d:
                if neg <= 0:
                    if d and not held: dl.add(d)
                    if hit:
                        e, k = hit; wt = (1.0 / (1 + 0.25 * rank)) * (0.5 if e == 'neutral' else 1.0) * (1.3 if n > 1 else 1.0) * boost
                        if held: mod = 0.6; wt *= 0.5; weak = True
                        found.append((e, wt * mod, min(1.0, k * mod), weak)); rank += 0.5 if weak else 1
                mod = 1.0; neg = 0; held = False
            elif w in ('but', 'yet', 'though'): neg = 0; boost = 1.6 if w != 'though' else 1.0   # "gentle but firm": the second half carries it
            if neg > 0 and kind != 'neg' and w not in ('a', 'an', 'the', 'too', 'very', 'so', 'at', 'all', 'any', 'being', 'be', 'quite', 'entirely', 'really'): neg -= 1
            i += n
        clear = any(not f[3] and f[0] != 'neutral' for f in found)
        calm = not clear and sum(f[0] == 'neutral' for f in found) >= 2      # "gruff, calm and natural"
        for e, wt, k, weak in found:
            cur = sc.setdefault(e, [0.0, 0.0]); cur[0] += wt * (0.4 if weak and (clear or calm) else 1.0); cur[1] = max(cur[1], k)
            if not weak and e != 'neutral': sc.clear.add(e)
        # "a joyful cry", "a cry of rage": that cry is a shout
        low = str(s).lower()
        if 'cry' in dl and re.search(r'\bcr(y|ies)\b', low) and not re.search(r'sob|weep|tear|wail|whimper|crying|cried|grie|sad|anguish|mourn', low):
            rest = {e: v[0] for e, v in sc.items() if e != 'grief'}
            top = max(rest, key=rest.get) if rest else None
            if SHOUTED.search(low) or top in ('joy', 'surprised', 'shocked', 'angry', 'rage', 'determined', 'proud', 'amused', 'urgent', 'stern'):
                dl.discard('cry'); sc.pop('grief', None); sc.clear.discard('grief')
                if top not in ('surprised', 'amused'): dl.add('shout')
        if 'shout' in dl:
            if re.search(r'(scream|shriek|howl|roar|shout)\w* (with|in) laughter', low): dl.discard('shout'); dl.add('laugh')
            elif re.search(r'(scream|shriek|shout|yell)\w* (inside|inwardly|silently|internally)|silent(ly)? (scream|shriek|shout)', low): dl.discard('shout')
        return sc, dl

    def text(self, s):
        """Cues in the spoken words."""
        L = self.L; s = re.sub(r'\[[^\]]*\]|\{[^}]*\}|<[^>]*>', ' ', s or '')
        T = toks(s); sc = {}
        def add(e, w): sc[e] = sc.get(e, 0) + w
        i = 0
        while i < len(T):
            if T[i] in ',.;:!?': i += 1; continue
            for m in (5, 4, 3, 2, 1):
                g = T[i:i + m]
                if len(g) < m: continue
                key = '_'.join(g); e = L['tx'].get(key)
                if e is None and i + m < len(T) and T[i + m] in '?!': e = L['tx'].get(key + T[i + m])
                if e:
                    if not (i > 0 and T[i - 1] in L['neg']): add(e, 1.0 + 0.4 * (m - 1))
                    i += m - 1; break
            i += 1
        if re.search(r'\b(ha){2,}|\b(he){2,}h?\b', s.lower()): add('amused', 1.5)
        if re.search(r'\ba{2,}h*\b|\ba+r+g+h|\bn+g+h', s.lower()): add('pain', 1.2)
        return sc

    def read(self, direction=None, tags=(), text='', cues=()):
        """-> dict(expr, k, delivery:set, source, shift:(expr,k)|None, scores)"""
        items = [x for it in flatten(direction) for x in self.unlead(it)] + [t for t in tags]
        hits = [h for h in (self.plain(it[0] if isinstance(it, tuple) else it) for it in items) if h]
        if hits:
            e, k = min(hits, key=lambda h: h[1])
            return dict(expr=e, k=k, delivery=set(), source='override', shift=None, fixed=True)
        mild = any(self.mild(it[0] if isinstance(it, tuple) else it) for it in items)
        total, dl, src = {}, set(), None
        shift = None; turn = None; lead = None; loose = None; clear = set()

        def put(e, w, k):
            if not e: return
            c = total.setdefault(e, [0.0, 0.0]); c[0] += w; c[1] = max(c[1], k)
        for n, it in enumerate(items):
            if isinstance(it, tuple):                       # (name, weight) from a dict of scores
                r = self.tag(it[0])
                if r: put(r['expr'], 2 * it[1], min(1, 0.4 + 0.6 * it[1])); dl.update(r['delivery']); src = src or 'direction'
                continue
            r = self.tag(it) if len(str(it).split()) <= 3 else (self.tag(it) if norm(it) in self.over else None)
            if r:
                wt = (3.0 if r.get('exact') else 2.2) * (1 if n == 0 else 0.7) * (0.6 if r['expr'] == 'neutral' else 1)
                if norm(it) in MANNER: wt = 0.6          # a manner of speaking says little about the feeling
                elif r.get('loose'): wt = 0.6; loose = loose or r['expr']
                elif r.get('mild'): wt = 0.5
                elif n == 0 and r['expr']: lead = r['expr']
                elif r['expr'] and r['expr'] != 'neutral' and not find(self.L['weak'], norm(it)): clear.add(r['expr'])
                put(r['expr'], wt, r['k']); dl.update(r['delivery'])
                if r['expr']: src = 'direction'
                continue
            it = self.unglue(str(it))
            m = TURN.search(it); parts = [it[:m.start()], it[m.end():]] if m else [it]
            sc, d = self.scan(parts[0]); dl |= d
            for e, (w, k) in sc.items(): put(e, w, k); src = src or 'direction'
            clear |= sc.clear
            if len(parts) > 1:
                sc2, d2 = self.scan(parts[1])
                if sc2:
                    e2 = max(sc2, key=lambda e: sc2[e][0])
                    if sc or total: shift = (e2, 0.0 if e2 == 'neutral' else sc2[e2][1]); turn = m.group(1)
                    else:
                        dl |= d2
                        for e, (w, k) in sc2.items(): put(e, w, k)
                        src = 'direction'
            if not sc and not d and len(str(it).split()) <= 2 and not shift: self.unknown[str(it)] = 1
        for c in cues:
            if c == 'laugh': dl.add('laugh'); put('amused', 0.8, 0.8)
            elif c == 'sob': dl.add('cry'); put('grief', 0.8, 0.8)
            elif c == 'gasp': put('surprised', 0.5, 0.7)
            elif c == 'sigh': put('tired', 0.3, 0.5)
        tx = self.text(text)
        letters = [c for c in text if c.isalpha()]
        if len(letters) > 8 and sum(c.isupper() for c in letters) / len(letters) > 0.8: dl.add('shout')
        if total:
            for e, w in tx.items():
                if e in total: total[e][0] += 0.2 * w
            # related expressions support each other a little
            adj = {e: v[0] + 0.25 * sum(o[0] for f, o in total.items() if f != e and near(e, f)) for e, v in total.items()}
            e = max(adj, key=adj.get); k = total[e][1]
            # the tag a game chose stands unless the note clearly says otherwise
            if lead and lead != e and lead != 'neutral' and total[lead][0] >= 0.6 * adj[e]: e = lead; k = total[e][1]
            # a loose tag gives way only to a plainly named feeling
            elif loose and e != loose and e not in clear:
                e = max(clear, key=adj.get) if clear else loose; k = total[e][1]
            if e == 'neutral': k = 0.0
            shift = shift if shift and shift[0] != e else None
            if mild:
                k = soften(dict(expr=e, k=k))['k']
                if shift: shift = (shift[0], soften(dict(expr=shift[0], k=shift[1]))['k'])
            return dict(expr=e, k=k, delivery=dl, source=src or 'cue', shift=shift, turn=turn if shift else None)
        if tx:
            e = max(tx, key=tx.get)
            if tx[e] >= 1.0: return dict(expr=e, k=min(0.7, 0.4 + 0.12 * tx[e]), delivery=dl, source='text', shift=None)
        return dict(expr='neutral', k=0.0, delivery=dl, source='none', shift=None)


    def unlead(self, it):
        """'tag: free note' -> [tag, note]."""
        if not isinstance(it, str) or norm(it) in self.over: return [it]
        m = re.match(r'\s*([\w-]+(?: [\w-]+)?)\s*[:|]\s*(\S.*)', it, re.S)
        if m and (norm(m.group(1)) in self.over or self.tag(m.group(1))): return [m.group(1), m.group(2)]
        return [it]

    def unglue(self, s):
        """Repairs 'thengently', left behind when a marker was stripped carelessly."""
        def fix(m):
            w = m.group(1).lower()
            return 'then ' + m.group(1) if w in ('a', 'an') or find(self.L['syn'], w) or find(self.L['dl'], w) or w in self.L['up'] or w in self.L['down'] else m.group(0)
        return re.sub(r'\bthen([a-z]+)\b', lambda m: m.group(0) if m.group(0).lower() in ('thence', 'thenceforth') else fix(m), s)


class Scores(dict):
    def __init__(self): super().__init__(); self.clear = set()


# Where a direction turns to another feeling. "then@Word" names the word it turns at.
TURN = re.compile(r',?\s+\b(?:and )?(?:then|before (?=\w+ing\b)|(?<!without )turning(?: into| to)?(?= \w)|turns (?:into|to)|becoming|becomes|shifting(?: to| into)?|giving way to|gives way to|melting into|softening into|hardening into|dissolving into|breaking into|brightening into|warming (?:in)?to|sliding into|building (?:in)?to|rising (?:in)?to)\b(?:@(\S+))?\s*|->|→')
SHOUTED = re.compile(r'(joyful|joyous|triumphant|happy|glad|exultant|jubilant|angry|furious|fierce|wild|victory|victorious|rallying|defiant|savage|war|battle)\W+(?:\w+\W+)?cr(?:y|ies)\b|\bcr(?:y|ies) of (?:joy|triumph|delight|victory|rage|anger|fury|defiance|relief|laughter)')
WARM = {'warm', 'tender', 'joy', 'amused', 'shy', 'relieved', 'smug', 'sly', 'wry'}


def soften(r):
    if r.get('expr') in WARM: r['k'] = min(r['k'], 0.55)
    return r


MANNER = {'whisper', 'whispering', 'whispered', 'hushed', 'hush', 'shout', 'shouting', 'loud', 'soft', 'quiet', 'sing', 'singing', 'song', 'chant'}


def near(a, b):
    av = lexicon()['av']; (a1, v1), (a2, v2) = av[a], av[b]
    return a != 'neutral' and b != 'neutral' and abs(a1 - a2) < 0.2 and abs(v1 - v2) < 0.35


def flatten(d):
    if d is None or d == '': return []
    if isinstance(d, str): return [d]
    if isinstance(d, (list, tuple)): return [x for i in d for x in flatten(i)]
    if isinstance(d, dict):
        if d and all(isinstance(v, (int, float)) for v in d.values()): return sorted(((k, float(v)) for k, v in d.items() if v > 0.05), key=lambda x: -x[1])[:4]
        order = ['mood', 'emotion', 'emo', 'tone', 'feel', 'feeling', 'style', 'delivery', 'direction', 'dir', 'note', 'notes', 'prompt', 'tags']
        keys = [k for k in order if k in d] + [k for k in d if k not in order]
        return [x for k in keys for x in flatten(d[k]) if isinstance(d[k], (str, list, dict))]
    return []


# ------------------------------------------------------------------ acoustics
def arousal(f, base):
    """Acoustic arousal 0..1 of one line against its speaker's baseline."""
    if not f: return None
    z, wsum = 0.0, 0.0
    def add(key, scale, w, v=None):
        nonlocal z, wsum
        v = f.get(key) if v is None else v; b = base.get(key)
        if v is None or b is None: return
        z += w * max(-2.5, min(2.5, (v - b) / scale)); wsum += w
    add('f0', 3.0, 1.2); add('range', 4.0, 0.6); add('level', 3.0, 0.8); add('tilt', 5.0, 0.8); add('rate', 1.5, 0.6)
    if wsum == 0: return None
    return 1 / (1 + math.exp(-(z / wsum) * 1.3 + 0.3))


UPGRADE = {'angry': 'rage', 'worried': 'afraid', 'sad': 'grief', 'warm': 'joy', 'tense': 'urgent'}
DOWNGRADE = {'rage': 'angry', 'afraid': 'worried', 'joy': 'warm', 'urgent': 'tense'}


def combine(r, f, base, text='', emphasis=1.0):
    """Blend the reading with acoustics -> (expr, k, arousal, valence, delivery)."""
    av = lexicon()['av']; e, k, dl = r['expr'], r['k'], set(r['delivery'])
    a = arousal(f, base)
    if f:
        if f.get('voiced', 1) < 0.12 and f.get('active', 0) > 0.5 and 'shout' not in dl and f.get('tilt', -20) > -8 and (r['source'] != 'direction' or av.get(e, (0.4,))[0] < 0.6 or 'soft' in dl): dl.add('whisper')
        if a is not None and a > 0.93 and f.get('f0') is not None and base.get('f0') is not None and f['f0'] - base['f0'] > 7 and e in ('angry', 'rage', 'urgent', 'afraid', 'joy', 'determined', 'stern'): dl.add('shout')
    if 'whisper' in dl: dl.discard('soft'); dl.discard('shout')
    if r['source'] in ('none', 'text', 'cue') and a is not None:
        excl = text.count('!')
        if e == 'neutral':
            if a > 0.8 and (excl or a > 0.9): e, k = 'urgent', 0.45 + 0.3 * (a - 0.8) / 0.2
            elif a < 0.12 and f.get('active', 0) > 1.5: e, k = 'tired', 0.35
        elif r['source'] == 'text':
            # trust a text cue more when the voice agrees
            gap = abs(av[e][0] - a); k *= max(0.5, 1.15 - gap)
    if a is not None and e != 'neutral':
        exp = av[e][0]
        # loud or lively delivery of this emotion strengthens it; for quiet emotions the reverse holds partly
        dev = a - (0.45 + (exp - 0.45) * 0.5)
        sign = 1.0 if exp >= 0.4 else -0.4
        k = k + max(-0.1, min(0.15, 0.3 * dev * sign))
        if r['source'] != 'override':
            if e in UPGRADE and a > 0.9 and k > 0.85: e = UPGRADE[e]
            elif e in DOWNGRADE and a < 0.25 and k < 0.6: e = DOWNGRADE[e]
    if e == 'neutral' and 'laugh' in dl: e, k = 'amused', 0.7
    if e == 'neutral' and 'cry' in dl: e, k = 'grief', 0.7
    k = 0.0 if e == 'neutral' else max(0.2, min(1.0, k * emphasis))
    pa, pv = av[e]
    ar = pa if a is None else (0.5 * a + 0.5 * (0.4 + (pa - 0.4) * max(k, 0.3) / 0.75) if e != 'neutral' else a)
    if 'whisper' in dl or 'soft' in dl: ar -= 0.08
    if 'shout' in dl: ar = max(ar, 0.85)
    return e, k, max(0.0, min(1.0, ar)), pv * min(1.0, k / 0.75), dl
