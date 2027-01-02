"""Render queued jobs on one machine. Any number of machines may share a queue.

  python worker.py QUEUE NAME [KIT]

QUEUE/jobs/<phase>.json   list of jobs; phases run in name order
QUEUE/refs/<voice>.wav    reference clip per voice, with refs.json {voice: measurements}
QUEUE/out/<phase>/<id>.zip   meta.json, takes.flac (all takes end to end) and emb.npy
QUEUE/STOP                ends every worker
QUEUE/FINAL               JSON list of every phase, written when no more will come: once all are rendered a worker writes STOP
"""
import glob, hashlib, io, json, os, random, shutil, sys, threading, time, traceback, zipfile, zlib
import numpy as np, soundfile as sf
import judge as J, drama as M, text as T

HERE = os.path.dirname(os.path.abspath(__file__))
IDLE = float(os.environ.get('MXA_IDLE', 3 * 3600))
BEAT = 45    # seconds between heartbeats
STALE = 240  # a claim silent this long is abandoned and taken over
GAP = 4410


nap = time.sleep


def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)


def put(path, data, tries=6):
    tmp = f'{path}.{os.getpid()}.{threading.get_ident()}.tmp'
    for i in range(tries):
        try:
            with open(tmp, 'wb') as f: f.write(data)
            os.replace(tmp, path); return
        except OSError:
            if i == tries - 1: raise
            time.sleep(3 * (i + 1))


def ls(d):
    try: return set(os.listdir(d))
    except OSError: return set()


def save(path, meta, takes=(), embs=(), sr=44100):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        if len(takes):
            pos, parts = 0, []
            for m, x in zip(meta['takes'], takes):
                m['at'], m['n'] = pos, len(x); parts += [x, np.zeros(GAP, np.float32)]; pos += len(x) + GAP
            f = io.BytesIO(); sf.write(f, np.concatenate(parts), sr, format='FLAC', subtype='PCM_16'); z.writestr('takes.flac', f.getvalue())
        if len(embs):
            f = io.BytesIO(); np.save(f, np.asarray(embs, np.float16)); z.writestr('emb.npy', f.getvalue())
        z.writestr('meta.json', json.dumps(meta, separators=(',', ':')))
    put(path, b.getvalue())


def read(path, audio=True):
    """-> meta, [take audio], embeddings (n, 960)"""
    with zipfile.ZipFile(io.BytesIO(open(path, 'rb').read())) as z:
        meta = json.loads(z.read('meta.json')); names = z.namelist()
        emb = np.load(io.BytesIO(z.read('emb.npy'))).astype(np.float32) if 'emb.npy' in names else None
        takes = []
        if audio and 'takes.flac' in names:
            x, sr = sf.read(io.BytesIO(z.read('takes.flac')), dtype='float32'); meta['sr'] = sr
            takes = [x[m['at']:m['at'] + m['n']] for m in meta['takes']]
    return meta, takes, emb


def measure(j, x, sr, want):
    """Everything the selector may want to know about one take."""
    y = J.resample(x, sr, 16000)
    r = J.acoustics(y, 16000, want)
    r['raw'] = round(len(x) / sr, 2)
    if r['dur'] < 0.15 or r['db'] < -60: return {**r, 'silent': True}, np.zeros(960, np.float32)
    a, b, _, _ = J.speech_bounds(y, 16000)
    y = y[max(0, a - 800):b + 1600]
    r['art'] = round(len(want) / max(0.2, r['dur'] - r.get('pauses', 0)), 2)
    w = j.asr(y, True)
    r['asr'] = ' '.join(q[0] for q in w).strip()
    r['words'] = [[q[0], round(q[1], 2)] for q in w]
    r['wer'], r['cer'], r['lost'] = T.errors(want, r['asr'])
    # fixed-window judges need a couple of seconds of speech
    z = y if len(y) > 40000 else np.concatenate([y, np.zeros(2400, np.float32)] * int(np.ceil(40000 / (len(y) + 2400))))
    s = j.spk(z); e = j.clap(z)
    r['mos'] = round(j.mos(y if len(y) > 16000 else z[:16000]), 3)
    r['attr'] = {k: round(v, 2) for k, v in j.attrs(e).items()}
    r['wer'] = round(r['wer'], 3); r['cer'] = round(r['cer'], 3)
    return r, np.concatenate([s, e.numpy()])


def after_lead(j, x, lead, want):
    """Cut away a lead-in sentence spoken before the line. Very short lines come out steadier with a run-up."""
    y = J.resample(x, 44100, 16000)
    w = [(q, s) for q, s in j.asr(y, True) if T.canon(q)]
    n = len(T.canon(want)); m = len(T.canon(lead))
    if len(w) < 2: raise RuntimeError('no lead-in heard')
    # split where both halves best match
    k = min(range(1, len(w)), key=lambda k: T.errors(lead, ' '.join(q for q, _ in w[:k]))[1] + T.errors(want, ' '.join(q for q, _ in w[k:]))[1] + 0.01 * abs(k - m))
    a, b = w[k - 1][1] + 0.1, w[k][1] + 0.08
    d = J.frame_db(y, 16000); i0, i1 = max(0, int(a * 100)), min(len(d), int(b * 100))
    if i1 - i0 < 8: raise RuntimeError('lead-in runs into the line')
    seg = d[i0:i1]; quiet = seg < max(d.max() - 35, seg.min() + 6)
    best, run, end = 0, 0, 0
    for i, q in enumerate(quiet):
        run = run + 1 if q else 0
        if run > best: best, end = run, i
    if best < 8: raise RuntimeError('lead-in runs into the line')
    return x[int((i0 + end - best // 2) * 441):]


class Worker:
    def __init__(self, q, name, kit=None):
        self.q, self.name, self.kit = q, name, kit or HERE
        self.j = J.Judge(); self.refs = {}; self.local = os.path.join(J.WORK, 'refs'); os.makedirs(self.local, exist_ok=True)
        self.done = 0; self.cur = {}; self.lock = threading.Lock(); self.cache = {}; self.failed = {}; self.full = set()
        threading.Thread(target=self.beat, daemon=True).start()

    def status(self, **k):
        with self.lock:
            if k: self.cur = k
            try: put(f'{self.q}/status/{self.name}.json', json.dumps({'t': int(time.time()), 'done': self.done, **self.cur}).encode(), 2)
            except OSError: pass

    def stopped(self):
        return os.path.exists(f'{self.q}/STOP') or not os.path.isdir(f'{self.q}/jobs') and not os.path.isdir(self.q)

    def beat(self):
        n = 0
        while True:
            time.sleep(15); n += 15
            if self.cur.get('job') and self.stopped():   # do not sit out a long take
                self.status(phase='stopped'); M.stop(); os._exit(0)
            if n >= BEAT:
                n = 0
                if self.cur.get('phase') not in (None, 'stopped', 'error'): self.status()

    def ref(self, v):
        if v not in self.refs:
            meta = json.load(open(f'{self.q}/refs/refs.json'))[v]
            p = f'{self.local}/{v}.wav'; shutil.copyfile(f'{self.q}/refs/{v}.wav', p)
            self.refs[v] = (p, meta)
        return self.refs[v]

    def cast(self, job, out):
        M.start('design')
        x, sr = M.design(job['text'], job['desc'], job['seed'])
        r, e = measure(self.j, x, sr, job['text'])
        save(out, {'id': job['id'], 'job': job, 'takes': [r]}, [x], [e], sr)

    def line(self, job, out):
        import score as S
        M.start('drama')
        path, ref = self.ref(job['voice'])
        metas, auds, embs = [], [], []
        for i, t in enumerate(job['takes']):
            if S.enough(job, metas): break
            t0 = time.time()
            tp, tr = self.ref(t['ref']) if t.get('ref') else (path, ref)
            opt = dict(t.get('opt', {}))
            if t.get('prev'):   # an earlier take as context: [phase, index] of this line, or [phase, index, id] of another
                try:
                    pid = t['prev'][2] if len(t['prev']) > 2 else job['id']
                    pm, pt, _ = read(f"{self.q}/out/{t['prev'][0]}/{pid}.zip"); k = t['prev'][1]
                    pj = next(j for j in self.jobs(f'{self.q}/jobs/{t["prev"][0]}.json') if j['id'] == pid)
                    wav = os.path.join(self.local, '_prev.wav'); sf.write(wav, pt[k], 44100, subtype='PCM_16')
                    opt['previous_takes'] = json.dumps([{'text': pj['takes'][pm['takes'][k]['i']]['text'], 'audio_path': wav}])
                except (OSError, KeyError, IndexError, StopIteration, zipfile.BadZipFile): continue
            try:
                if t.get('lead'):
                    x = M.gen(t['text'], tp, tr['text'], t['seed'], job['cap'] + 5, **opt)
                    if len(x) / 44100 > job['cap'] + 4.8: raise RuntimeError('cut off')
                    x = after_lead(self.j, x, t['lead'], job['want'])
                else: x = M.gen(t['text'], tp, tr['text'], t['seed'], job['cap'], **opt)
            except RuntimeError as e:
                log('failed', job['id'], i, e)
                if not M.alive(): M.start('drama')
                continue
            wall = time.time() - t0
            capped = len(x) / 44100 > job['cap'] - 0.2
            a, b, _, _ = J.speech_bounds(x, 44100, rel=45, floor=-65)
            x = x[max(0, a - 4410):b + 11025]
            r, e = measure(self.j, x, 44100, job['want'])
            r.update(i=i, wall=round(wall, 1), capped=capped)
            S.rate(job, r, e, ref)
            metas.append(r); auds.append(x); embs.append(e)
            log(job['id'], i, f"{r.get('score')} {r.get('why') or 'ok'} cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} "
                f"fit{r.get('fit', 0):+.2f} {r['dur']:.1f}/{job['exp']:.1f}s in {wall:.0f}s | {t['text']}" + (f" => {r.get('asr')}" if r.get('cer', 1) > 0.05 else ''))
            if os.path.exists(out) or os.path.exists(f'{self.q}/STOP'): return   # someone else finished it, or we are done
        if not metas and self.failed.get((self.cur.get('phase'), job['id']), (0, 0))[0] < 2: raise RuntimeError('no take rendered')
        save(out, {'id': job['id'], 'w': self.name, 'takes': metas}, auds, embs)

    def stamp(self):
        try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{self.kit}/*.py')))).hexdigest()
        except OSError: return None

    def peers(self):
        """Live workers and the jobs they hold."""
        live = {}
        for f in glob.glob(f'{self.q}/status/*.json'):
            try:
                s = json.load(open(f))
                if time.time() - s['t'] < STALE and s.get('phase') not in ('stopped', 'error'): live[os.path.basename(f)[:-5]] = s
            except (OSError, ValueError): pass
        live.setdefault(self.name, {})
        return live

    def jobs(self, pf):
        try:
            st = os.stat(pf); k = (st.st_mtime, st.st_size)
            if self.cache.get(pf, (None,))[0] != k: self.cache[pf] = (k, json.load(open(pf)))
            return self.cache[pf][1]
        except (OSError, ValueError): return []

    def choose(self, last):
        """Next job: earliest phase first, preferring the voice already loaded."""
        live = self.peers(); names = sorted(live); me = names.index(self.name)
        held = {(s.get('phase'), s.get('job')) for n, s in live.items() if n != self.name}
        busy = {s.get('grp') for n, s in live.items() if n != self.name}
        grp = lambda j: j.get('grp', j.get('voice', j['id']))
        self.left = 0
        for pf in sorted(glob.glob(f'{self.q}/jobs/*.json')):
            ph = os.path.basename(pf)[:-5]
            jobs = self.jobs(pf)
            if not jobs: self.left += 1; continue
            if (ph, len(jobs)) in self.full: continue
            have = ls(f'{self.q}/out/{ph}')
            todo = [j for j in jobs if j['id'] + '.zip' not in have]
            if not todo: self.full.add((ph, len(jobs))); continue
            self.left += len(todo)
            todo = [j for j in todo if (ph, j['id']) not in held and time.time() > self.failed.get((ph, j['id']), (0, 0))[1]]
            if not todo: continue
            # stay on the voice in memory, unless another worker is on that group
            same = [j for j in todo if last and j.get('voice') == last and grp(j) not in busy]
            if same: return ph, same[0]
            free = [j for j in todo if grp(j) not in busy]
            if free:
                # groups in queue order; spread simultaneous pickers a little
                order = list(dict.fromkeys(grp(j) for j in free))
                g = order[me % min(len(order), 2)] if len(names) > 3 else order[0]
                return ph, [j for j in free if grp(j) == g][0]
            # every group is taken: help on the largest from its far end
            size = {}
            for j in todo: size[grp(j)] = size.get(grp(j), 0) + 1
            g = max(size, key=size.get)
            return ph, [j for j in todo if grp(j) == g][-1]
        return None, None

    def finished(self):
        try: want = set(json.load(open(f'{self.q}/FINAL')))
        except (OSError, ValueError): return False
        return bool(want) and want <= {ph for ph, _ in self.full}

    def run(self):
        st = self.stamp(); idle = 0; last = None; errs = 0
        os.makedirs(f'{self.q}/status', exist_ok=True)
        while not self.stopped():
            now = self.stamp()
            if now and st and now != st: log('kit changed'); return 3
            ph, job = self.choose(last)
            if not job and not self.left and self.finished():
                log('queue finished'); put(f'{self.q}/STOP', f'finished by {self.name}\n'.encode()); break
            if not job:
                self.status(phase='idle'); nap(15); idle += 15
                if idle > IDLE: break
                continue
            idle = 0
            d = f'{self.q}/out/{ph}'; os.makedirs(d, exist_ok=True); out = f"{d}/{job['id']}.zip"
            self.status(phase=ph, job=job['id'], grp=job.get('grp', job.get('voice', job['id'])))
            if os.path.exists(out): continue
            try:
                (self.cast if job.get('kind') == 'cast' else self.line)(job, out)
                self.done += 1; last = job.get('voice'); errs = 0
            except Exception:
                traceback.print_exc(); errs += 1
                n = self.failed.get((ph, job['id']), (0, 0))[0] + 1
                self.failed[(ph, job['id'])] = (n, time.time() + 60 * n)   # others may take it meanwhile
                if errs > 5: self.status(phase='error', err=traceback.format_exc()[-800:]); M.stop(); return 4
                nap(5)
        self.status(phase='stopped'); M.stop()
        return 0


if __name__ == '__main__':
    sys.exit(Worker(*sys.argv[1:4]).run())
