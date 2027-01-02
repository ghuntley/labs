"""Builds facial performance tracks for a manifest of voiced lines.

  python -m face.build lines.json --out games/<slug>/assets/kit/face [--split group]
"""
import os, sys, re, json, time, hashlib, argparse, pickle, collections, traceback
from concurrent.futures import ThreadPoolExecutor
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from face import audio, text as T, align as A, perform as P, emotion as E, track as K

VERSION = '5'
REPO = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../..'))


def read_manifest(path):
    raw = open(path, encoding='utf-8').read()
    try: m = json.loads(raw)
    except json.JSONDecodeError: m = [json.loads(l) for l in raw.splitlines() if l.strip()]
    return {'lines': m} if isinstance(m, list) else m


def resolve(f, roots):
    if os.path.isabs(f): return f
    for r in roots:
        p = os.path.join(r, f)
        if os.path.exists(p): return p
    return os.path.join(roots[0], f)


def normalise(line):
    """Accept the common spellings of byte ranges."""
    l = dict(line)
    n = l.get('byteLength', l.get('bytes'))
    if n is not None and 'byteOffset' not in l and 'offset' in l: l['byteOffset'] = l.pop('offset')
    if n is not None: l['byteLength'] = n; l.setdefault('byteOffset', 0)
    # a script with its sound cues still in place
    if isinstance(l.get('said'), str) and l['said'] and not l.get('parts'): l['text'] = l['said']
    return l


def is_free(d):
    return d.get('align') in ('free', 'audio', 'none', False) or d.get('lang') in ('none', 'zxx', 'free')


def line_free(line, cfg): return is_free({'align': line.get('align', cfg.get('align')), 'lang': line.get('lang') or cfg.get('lang')})


def part_free(part, whole): return is_free(part) if part.get('align') is not None or part.get('lang') else whole


def free_mode(line, cfg):
    """Lines whose sounds should be taken from the audio alone."""
    whole = line_free(line, cfg)
    return all(part_free(p, whole) for p in line['parts']) if line.get('parts') else whole


def words_of(line, lex, cfg):
    lang = line.get('lang') or cfg.get('lang') or 'en'
    if lang in ('none', 'zxx', 'free'): lang = 'en'
    detect = cfg.get('detectLang', True)
    if line.get('parts'):
        W, tags, cues = [], [], []
        whole = line_free(line, cfg)
        for n, part in enumerate(line['parts']):
            free = part_free(part, whole)
            pl = part.get('lang') or lang
            w, t, c = T.parse(part.get('text', ''), lex, cfg.get('replace', ()), 'en' if pl in ('none', 'zxx', 'free') else pl, detect and not free)
            if free and not w: w = [T.Word('*', '*', [['AH1'] * 4], False)]; w[0].brk = 2
            base = (W[-1].sent + 1) if W else 0
            for x in w: x.mute = bool(part.get('mute')); x.sent += base; x.tag = n; x.free = free
            if not part.get('mute'): tags += [(i + len(W), s) for i, s in t]; cues += [(i + len(W), s) for i, s in c]
            W += w
        return W, tags, cues
    return T.parse(line.get('text', ''), lex, cfg.get('replace', ()), lang, detect)


def spoken(line):
    if line.get('parts'): return ' '.join(p.get('text', '') for p in line['parts'] if not p.get('mute'))
    return line.get('text') or ''


class Builder:
    def __init__(self, cfg, aligner='auto', threads=None, cache=None):
        self.cfg = cfg; self.lex = T.Lexicon(cfg.get('lexicon')); self.reader = E.Reader(cfg.get('moods'))
        self.kind = aligner; self.threads = threads; self.models = {}; self.cache = cache
        if cache: os.makedirs(cache, exist_ok=True)

    def model(self, kind):
        if kind not in self.models: self.models[kind] = A.Acoustic(kind, self.threads)
        return self.models[kind]

    def posteriors(self, kind, x):
        """Acoustic posteriors, cached by the sound itself so that edits to text or direction skip the model."""
        f = None
        if self.cache:
            h = hashlib.sha1(kind.encode() + np.ascontiguousarray(x, np.float32).tobytes()).hexdigest()
            f = os.path.join(self.cache, 'post', h + '.npy')
            if os.path.exists(f):
                try: return np.load(f).astype(np.float32)
                except Exception: pass
        post = self.model(kind)(x)
        if f:
            os.makedirs(os.path.dirname(f), exist_ok=True); post = post.astype(np.float16)
            with open(f + '.tmp', 'wb') as o: np.save(o, post)
            os.replace(f + '.tmp', f); post = post.astype(np.float32)
        return post

    def choose(self):
        if self.kind != 'auto': return self.kind
        for k in ('phoneme', 'char'):
            if os.path.isdir(os.path.join(A.HOME, 'models', A.MODELS[k]['dir'])): return k
        return 'energy'

    # ---------------------------------------------------------------- stage 1: per line acoustics and alignment (cached)
    def key(self, line, path):
        st = os.stat(path) if path and os.path.exists(path) else None
        h = [VERSION, self.choose(), path, st and (st.st_size, int(st.st_mtime)), [line.get(k) for k in ('offset', 'duration', 'byteOffset', 'byteLength', 'text', 'parts', 'lang', 'delivery', 'align')], self.cfg.get('align'), self.cfg.get('detectLang'),
             self.cfg.get('lexicon'), self.cfg.get('replace'), self.cfg.get('lang'), sorted(self.reading(line, *words_of(line, self.lex, self.cfg)[1:])['delivery'])]
        return hashlib.sha1(json.dumps(h, sort_keys=True, default=str).encode()).hexdigest()

    def reading(self, line, tags, cues):
        r = self.reader.read(line.get('direction'), [t for _, t in tags], spoken(line), [c for _, c in cues])
        mood, k = line.get('mood'), line.get('k')
        first = next((p for p in line.get('parts') or [] if not p.get('mute')), None)
        if first and (first.get('mood') or first.get('direction')):
            if first.get('mood'): mood = first['mood']
            else: r = self.reader.read(first['direction'], [t for _, t in tags], first.get('text', ''), [c for _, c in cues])
            if first.get('k') is not None: k = first['k']
        if mood:
            m = self.forced(line, mood)
            r.update(expr=m['expr'], k=m['k'], source='override', shift=None); r['delivery'] |= set(m['delivery'])
        if k is not None: r['k'] = float(k); r['fixed'] = True
        d = line.get('delivery') or []
        r['delivery'] |= set([d] if isinstance(d, str) else d)
        return r

    def forced(self, line, mood):
        m = self.reader.tag(mood)
        if not m or not m['expr']:
            r = self.reader.read(mood)
            if r['source'] != 'direction': raise ValueError(f"{line['id']}: unknown mood {mood!r}")
            m = dict(expr=r['expr'], k=r['k'], delivery=r['delivery'])
        return m

    def analyse(self, line, x):
        words, tags, cues = words_of(line, self.lex, self.cfg)
        dl = self.reading(line, tags, cues)['delivery']
        kind = self.choose()
        free_only = free_mode(line, self.cfg)
        if free_only and x is not None: words, cues = [], [(0, c) for _, c in cues]
        if x is None:
            segs, dur = P.text_segs(words, line.get('duration'))
            return self.finish(segs, words, None, dur, 0.0, 'text')
        F = audio.Features(x)
        if F.dur < 0.1 or F.top < -65: return self.finish([], words, F, F.dur, 0.0, 'silent')
        segs, conf, how, free = [], 0.0, 'energy', None
        if kind in ('phoneme', 'char'):
            post = self.posteriors(kind, x)
            if kind == 'phoneme':
                free = A.free_phones(post)
                r = A.align_phones(post, words, cue_at={i for i, _ in cues}) if words else dict(toks=[], conf=0.0)
                r['toks'] = self.repair(r['toks'], words, free)
                spans = r.get('spans') or []
                if spans: r['toks'] = self.fill_free(r['toks'], spans, words, free)
            else:
                r = A.align_chars(post, self.model(kind).labels, words) if words else dict(toks=[], conf=0.0)
            conf = r['conf']
            need = 0.3 if sum(not w.free for w in words) > 2 else 0.12
            if r['toks'] and conf >= need:
                segs = P.segment(r['toks'], F, words, kind, 'sing' in dl); how = kind
                if kind == 'phoneme' and spans: segs = self.pad_free(segs, spans, F)
                segs = P.fill_gaps(segs, F, words, cues, dl, free)
            elif free and (not words or conf < need):
                heard = [h for h in free if h[3] > 0.35]
                if 'laugh' in dl or 'cry' in dl or (cues and not words):
                    segs = P.acoustic_segs(F, ref=P.band_ref(F), kind='laugh' if 'laugh' in dl else 'sob' if 'cry' in dl else cues[0][1])
                elif len(heard) >= 2:
                    segs = P.segment([(-1, u, A.unfuse(u), a, b, p) for u, a, b, p in heard], F, [], kind, 'sing' in dl)
                    segs = P.fill_gaps(segs, F, [], [], dl, None)
                else: segs = P.acoustic_segs(F, ref=P.band_ref(F))
                how = 'free' if free_only else 'heard'
            elif free_only:
                segs = P.acoustic_segs(F, ref=P.band_ref(F)); how = 'free'
        if how == 'energy':
            if words:
                lay, tot = P.text_segs(words); segs = P.warp_to_speech(lay, tot, F)
            else: segs = P.acoustic_segs(F, ref=P.band_ref(F), kind='laugh' if 'laugh' in dl else None)
            if free_only: how = 'free'
        return self.finish(segs, words, F, F.dur, conf, how)

    def fill_free(self, toks, spans, words, free):
        """Heard phones inside each free stretch, shared out over its words so that the stretch keeps a place in the line."""
        out = list(toks)
        for i, j, a, b in spans:
            heard = [h for h in free if a <= h[1] < b and h[3] > 0.3]
            for n, (u, f0, f1, p) in enumerate(heard): out.append((i + n * (j - i) // len(heard), u, A.unfuse(u), f0, f1, p))
        return sorted(out, key=lambda t: t[3])

    def pad_free(self, segs, spans, F):
        """Sound inside a free stretch that recognition missed still moves the mouth."""
        extra = []; ref = P.band_ref(F)
        for i, j, a, b in spans:
            lo, hi = a * A.STEP, min(F.dur, b * A.STEP)
            inside = [s for s in segs if i <= s.w < j]
            edges = [lo] + [t for s in inside for t in (s.t0, s.t1)] + [hi]
            for t0, t1 in zip(edges[::2], edges[1::2]):
                if t1 - t0 < 0.2: continue
                for s in P.acoustic_segs(F, int(t0 * 100) + 2, int(t1 * 100) - 2, ref): s.w = i; extra.append(s)
        return sorted(segs + extra, key=lambda s: s.t0) if extra else segs

    def repair(self, toks, words, free):
        """For words outside the dictionary whose guessed sounds fit poorly, adopt what was heard."""
        if not toks or all(w.known for w in words): return toks
        out, i = [], 0
        while i < len(toks):
            j = i
            while j < len(toks) and toks[j][0] == toks[i][0]: j += 1
            grp = toks[i:j]; w = words[grp[0][0]]
            if not w.known and np.mean([t[5] for t in grp]) < 0.35:
                lo = toks[i - 1][4] if i > 0 else max(0, grp[0][3] - 15); hi = toks[j][3] if j < len(toks) else grp[-1][4] + 15
                heard = [h for h in free if lo <= h[1] < hi and h[3] > 0.4]
                if len(heard) >= max(1, len(grp) // 2) and len(heard) <= 2 * len(grp) + 2:
                    vs = [n for n, h in enumerate(heard) if h[0] in A.VOW]
                    new = []
                    for n, (u, a, b, p) in enumerate(heard):
                        ph = A.unfuse(u)
                        if vs and n != vs[0] and u in A.VOW: ph = [q[:-1] + '0' if q[-1].isdigit() else q for q in ph]
                        new.append((grp[0][0], u, ph, a, b, p))
                    grp = new
            out += grp; i = j
        return out

    def finish(self, segs, words, F, dur, conf, how):
        segs = [s for s in segs if s.t1 > s.t0]
        for a, b in zip(segs, segs[1:]):
            if b.t0 < a.t1: a.t1 = max(a.t0, b.t0)
        segs = [s for s in segs if s.t1 - s.t0 > 0.004]
        P.measure(segs, F)
        beats = P.prominence(segs, words, F)
        ev = P.events(segs, words, beats, F)
        wt = {}
        for s in segs:
            if s.w >= 0: wt.setdefault(s.w, [s.t0, s.t1])[1] = s.t1
        feat = F.summary() if F is not None else None
        if feat is not None:
            nv = sum(1 for s in segs if s.c in P.VOWELS and not s.glide)
            sp = sum(segs[b - 1].t1 - segs[a].t0 for a, b in P.phrases(segs, words))
            feat['rate'] = nv / sp if sp > 0.6 and nv >= 3 else None
        muted = lambda s: 0 <= s.w < len(words) and words[s.w].mute
        if any(w.mute for w in words):
            keep = [(s.t0, s.t1) for s in segs if not muted(s) and s.w >= 0]
            inside = lambda t: any(a - 0.06 <= t <= b + 0.06 for a, b in keep)
            ev = [e for e in ev if inside(e[0])]
            segs = [s for s in segs if not muted(s)]
        return dict(dur=dur, conf=conf, how=how, feat=feat, wt=wt, ev=ev,
                    segs=[(s.c, round(s.t0, 3), round(s.t1, 3), round(s.amp, 3), s.prom, s.first) for s in segs])

    def run(self, lines, roots, log=print):
        out = [None] * len(lines); todo = []
        for i, l in enumerate(lines):
            f = l.get('file') or l.get('audio'); path = resolve(f, roots) if f else None
            ck = os.path.join(self.cache, self.key(l, path) + '.pkl') if self.cache else None
            if ck and os.path.exists(ck):
                try: out[i] = pickle.load(open(ck, 'rb')); continue
                except Exception: pass
            todo.append((i, path, ck))
        if len(todo) < len(lines): log(f'{len(lines) - len(todo)} lines cached')

        def dec(job):
            i, path, _ = job; l = lines[i]
            if not path: return None
            try: return audio.load(path, l.get('offset'), l.get('duration'), l.get('byteOffset'), l.get('byteLength'))
            except Exception as e: return e
        t0 = time.time(); done = 0.0
        if todo and self.choose() != 'energy' and not (self.cache and os.path.isdir(os.path.join(self.cache, 'post'))): self.model(self.choose())
        t1 = time.time()
        with ThreadPoolExecutor(2) as ex:
            for b in range(0, len(todo), 32):
                batch = todo[b:b + 32]
                for (i, path, ck), x in zip(batch, ex.map(dec, batch)):
                    l = lines[i]
                    try:
                        if isinstance(x, Exception): raise x
                        r = self.analyse(l, x)
                    except Exception as e:
                        log(f"! {l['id']}: {e}")
                        if os.environ.get('FACE_DEBUG'): traceback.print_exc()
                        r = self.analyse(l, None); r['error'] = str(e)
                    out[i] = r; done += r['dur']
                    if ck and 'error' not in r: pickle.dump(r, open(ck, 'wb'))
                el = time.time() - t1
                log(f'{min(len(todo), b + 32)}/{len(todo)} lines, {done / 60:.1f} min of audio, {done / max(el, 1e-6):.1f}x real time')
        self.timing = dict(load=t1 - t0, work=time.time() - t1, audio=done)
        return out

    # ---------------------------------------------------------------- stage 2: emotion against speaker baselines
    def assemble(self, lines, res):
        keys = ('f0', 'range', 'level', 'tilt', 'rate')
        def med(rs):
            o = {}
            for k in keys:
                v = [r['feat'][k] for r in rs if r['feat'] and r['feat'].get(k) is not None and (k != 'range' or r['feat'][k] > 0)]
                if v: o[k] = float(np.median(v))
            return o
        by = collections.defaultdict(list)
        voice = lambda l: l.get('voice') if isinstance(l.get('voice'), str) and l.get('voice') else l.get('speaker', '')
        for l, r in zip(lines, res): by[voice(l)].append(r)
        glob = med(res); base = {}
        for s, rs in by.items():
            b = dict(glob); m = med(rs); n = len(rs)
            for k, v in m.items():
                w = 1.0 if k == 'f0' else n / (n + 4)          # pitch belongs to the speaker alone
                b[k] = w * v + (1 - w) * glob.get(k, v)
            if n < 3: b.pop('f0', None)
            base[s] = b
        tracks, report = [], []
        for l, r in zip(lines, res):
            words, tags, cues = words_of(l, self.lex, self.cfg)
            # tags placed mid-line shift the expression there
            lead = [t for t in tags if t[0] == 0 or not any(i < t[0] for i in r['wt'])]
            later = [t for t in tags if t not in lead]
            rd = self.reading(l, lead if (lead or l.get('direction') or not later) else later[:1], cues)
            spk = (self.cfg.get('speakers') or {}).get(l.get('speaker', ''), {})
            e, k, ar, va, dl = E.combine(rd, r['feat'], base[voice(l)], spoken(l), float(l.get('emphasis', 1)) * float(next((p.get('emphasis', 1) for p in l.get('parts') or [] if not p.get('mute')), 1)) * spk.get('gain', 1))
            if rd.get('fixed'): k = rd['k']
            if e == 'neutral' and spk.get('rest'):
                m = self.reader.tag(spk['rest'])
                if m and m['expr']: e, k = m['expr'], 0.35
            ev = list(r['ev'])
            def at(wi):
                if not r['wt'] and r['segs'] and words:       # no word timings: place it proportionally
                    a0, a1 = r['segs'][0][1], r['segs'][-1][2]; return a0 + (a1 - a0) * wi / len(words)
                c = [r['wt'][i][0] for i in r['wt'] if i >= wi]; return min(c) if c else None
            if rd['source'] != 'override':
                for wi, t in later:
                    r2 = self.reader.read(t); tt = at(wi)
                    if r2['source'] == 'direction' and tt is not None and r2['expr'] != e:
                        ev += [(max(0, tt - 0.15), 'mood', r2['expr']), (max(0, tt - 0.15), 'moodK', r2['k'])]
                if rd.get('shift') and not later:
                    ok = lambda i: i in r['wt'] or (not r['wt'] and r['segs'])
                    starts = [i for i in range(1, len(words)) if words[i].sent != words[i - 1].sent and ok(i)] or \
                             [i for i in range(1, len(words)) if words[i - 1].brk and ok(i)] or [i for i in range(2, len(words) - 1) if ok(i)]
                    named = T.fold(re.sub(r"[^\w']", '', rd.get('turn') or '')).lower()
                    hit = [i for i in range(1, len(words)) if named and words[i].w.startswith(named) and ok(i)]
                    if hit: starts = [min(hit, key=lambda i: words[i].sent == words[i - 1].sent)]
                    if starts:
                        wi = min(starts, key=lambda i: abs(i - len(words) * 0.55)); tt = max(0, at(wi) - 0.2)
                        ev += [(tt, 'mood', rd['shift'][0]), (tt, 'moodK', rd['shift'][1])]
            # per-part moods
            parts = l.get('parts') or []
            lead_part = next((n for n, p in enumerate(parts) if not p.get('mute')), 0)
            cur = e
            if any(p.get('mood') or p.get('direction') or p.get('k') is not None for p in parts[lead_part + 1:]): ev = [x for x in ev if x[1] not in ('mood', 'moodK')]
            for n, p in enumerate(parts):
                if n <= lead_part or p.get('mute') or not (p.get('mood') or p.get('direction') or p.get('k') is not None): continue
                wi = next((i for i, w in enumerate(words) if w.tag == n), None); tt = at(wi) if wi is not None else None
                if tt is None: continue
                if p.get('mood'): m = self.forced(l, p['mood']); e2, k2 = m['expr'], m['k']
                elif p.get('direction'): m = self.reader.read(p['direction'], (), p.get('text', '')); e2, k2 = (m['expr'], m['k']) if m['source'] != 'none' else (cur, k)
                else: e2, k2 = cur, k
                k2 = min(1.0, k2 * float(p.get('emphasis', 1)))
                if p.get('k') is not None: k2 = float(p['k'])
                tt = max(0, tt - 0.15); ev += [(tt, 'mood', e2), (tt, 'moodK', 0 if e2 == 'neutral' else k2)]; cur = e2
            flags = sum(K.DELIVERY[d] for d in dl if d in K.DELIVERY) | (K.DELIVERY['fallback'] if r['how'] in ('energy', 'text', 'heard') else 0)
            opt = {key: l.get(key, spk.get(key)) for key in ('blink', 'mouth')}
            opt = {key: round(float(v), 2) for key, v in opt.items() if v is not None}
            silent = bool(l.get('silent') or l.get('mute') or spk.get('silent') or opt.get('mouth') == 0)
            if opt.get('mouth') == 0: del opt['mouth']
            tracks.append(dict(id=l['id'], dur=r['dur'], expr=e, k=k, arousal=ar, valence=va, flags=flags, conf=r['conf'], segs=r['segs'], events=ev, silent=silent, opts=opt))
            turns = [x[2] for x in ev if x[1] == 'mood']; langs = sorted({w.lang for w in words if w.lang != 'en'})
            report.append(dict(id=l['id'], speaker=l.get('speaker'), dur=round(r['dur'], 2), how=r['how'], conf=round(r['conf'], 2), expr=e, k=round(k, 2),
                               arousal=round(ar, 2), valence=round(va, 2), delivery=sorted(dl), source=rd['source'], beats=sum(1 for x in ev if x[1] == 'beat'),
                               **({'then': turns} if turns else {}), **({'lang': langs} if langs else {}), **({'silent': True} if silent else {}),
                               **({'error': r['error']} if 'error' in r else {}),
                               **({'unknown': [w.w for w in words if not w.known and w.lang == 'en' and not w.free]} if any(not w.known and w.lang == 'en' and not w.free for w in words) else {})))
        return tracks, report


def matches(l, cond):
    m = re.fullmatch(r'\s*([\w.-]+)\s*(!?=)\s*(.*)', cond)
    if m:
        v = l.get(m.group(1)); v = str(v).lower() if isinstance(v, bool) or v is None else str(v)
        return (v in m.group(3).split(',')) == (m.group(2) == '=')
    cond = cond.strip()
    return not l.get(cond[1:]) if cond.startswith('!') else bool(l.get(cond))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('manifest'); ap.add_argument('--out', required=True, help='output .bin file, or a directory')
    ap.add_argument('--split', help="write one pack per value of this field, e.g. 'group'")
    ap.add_argument('--name', default='lines', help='pack name when --out is a directory')
    ap.add_argument('--root'); ap.add_argument('--config'); ap.add_argument('--report')
    ap.add_argument('--aligner', default='auto', choices=['auto', 'phoneme', 'char', 'energy'])
    ap.add_argument('--jobs', type=int, default=os.cpu_count()); ap.add_argument('--limit', type=int); ap.add_argument('--only')
    ap.add_argument('--cache', default=os.path.join(A.HOME, 'cache')); ap.add_argument('--no-cache', action='store_true')
    ap.add_argument('--where', action='append', default=[], help="keep lines matching 'field', '!field', 'field=a,b' or 'field!=a,b'")
    ap.add_argument('--dump', help='also write decoded tracks and word timings as JSON, for inspection')
    a = ap.parse_args(argv)
    m = read_manifest(a.manifest); lines = m.pop('lines', [])
    cfg = dict(m)
    if a.config: cfg.update(json.load(open(a.config)))
    for cond in a.where: lines = [l for l in lines if matches(l, cond)]
    if a.only: keep = set(a.only.split(',')); lines = [l for l in lines if str(l['id']) in keep]
    if a.limit: lines = lines[:a.limit]
    seen = set(); uniq = []
    for l in lines:
        if 'id' not in l: sys.exit(f'line without id: {l}')
        if str(l['id']) in seen: continue
        seen.add(str(l['id'])); uniq.append(normalise(l))
    lines = uniq
    roots = [r for r in (a.root, cfg.get('root'), os.path.dirname(os.path.abspath(a.manifest)), os.getcwd(), REPO) if r]
    log = lambda s: print(s, file=sys.stderr, flush=True)
    B = Builder(cfg, a.aligner, a.jobs, None if a.no_cache else a.cache)
    log(f'{len(lines)} lines, aligner: {B.choose()}')
    res = B.run(lines, roots, log)
    tracks, report = B.assemble(lines, res)
    size = 0; files = []
    if a.split:
        groups = collections.OrderedDict()
        for l, t in zip(lines, tracks): groups.setdefault(re.sub(r'[^\w.-]', '_', str(l.get(a.split, 'misc'))), []).append(t)
        d = os.path.dirname(a.out) if a.out.endswith('.bin') else a.out
        for g, ts in groups.items():
            f = os.path.join(d, g + '.bin'); size += K.encode(ts, f, group=g); files.append(f)
    else:
        f = a.out if a.out.endswith('.bin') else os.path.join(a.out, a.name + '.bin'); size = K.encode(tracks, f); files.append(f)
    total = sum(t['dur'] for t in tracks)
    low = [r for r in report if r['how'] in ('energy', 'heard') or (r['how'] in ('phoneme', 'char') and r['conf'] < 0.5)]
    tm = B.timing
    summary = dict(lines=len(tracks), seconds=round(total, 1), bytes=size, bytesPerHour=int(size / max(total, 1) * 3600), aligner=B.choose(),
                   realtime=round(tm['audio'] / tm['work'], 1) if tm['audio'] else None, files=files,
                   conf=round(float(np.mean([t['conf'] for t in tracks])), 3) if tracks else 0,
                   expressions=dict(collections.Counter(t['expr'] for t in tracks).most_common()),
                   how=dict(collections.Counter(r['how'] for r in report)), doubtful=[r['id'] for r in low], unknownTags=B.reader.unknown)
    if a.report: json.dump(dict(summary=summary, lines=report), open(a.report, 'w'), indent=1)
    if a.dump:
        out = []
        for l, t, r in zip(lines, tracks, res):
            w = words_of(l, B.lex, cfg)[0]
            out.append({**t, 'text': spoken(l), 'words': [[w[i].raw, round(v[0], 3), round(v[1], 3)] for i, v in sorted(r['wt'].items())]})
        json.dump(out, open(a.dump, 'w'))
    log(f"{len(tracks)} tracks, {total / 60:.1f} min, {size / 1024:.1f} KB ({summary['bytesPerHour'] / 1024:.0f} KB per hour), mean confidence {summary['conf']}")
    if low: log(f"{len(low)} doubtful alignments: {', '.join(str(r['id']) for r in low[:12])}{' ...' if len(low) > 12 else ''}")
    if B.reader.unknown: log('unrecognised direction tags: ' + ', '.join(sorted(B.reader.unknown, key=lambda k: -B.reader.unknown[k])[:20]))
    return summary


if __name__ == '__main__': main()
