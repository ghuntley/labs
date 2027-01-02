# Records queued lines. Any number of machines may share one queue.
#   python record.py QUEUE NAME [KIT]
#
# QUEUE/refs/<voice>.flac, <voice>.json   reference clip and what was measured in it
# QUEUE/jobs/<phase>.json                 lists of jobs; phases run in name order
# QUEUE/out/<phase>/<id>.zip              meta.json, takes.flac (every take end to end), emb.npy
# QUEUE/tune.json                         optional overrides for judge.py
# A STOP file ends every worker. QUEUE/LEAVE.<name> ends one. Editing the kit reloads it.
import glob, hashlib, io, json, os, sys, threading, time, traceback, zipfile, zlib
import numpy as np, soundfile as sf, soxr

HERE = os.path.dirname(os.path.abspath(__file__))
HOME = os.environ.get('STUDIO', '/tmp/studio')
IDLE = float(os.environ.get('STUDIO_IDLE', 3600))
KEEP = 24000  # sample rate of stored takes
GAP = 3200

def log(*a): print(time.strftime('%H:%M:%S'), *a, flush=True)

def put(path, data, tries=8):
    tmp = f'{path}.{os.getpid()}.{threading.get_ident()}.tmp'
    for i in range(tries):
        try:
            with open(tmp, 'wb') as f: f.write(data)
            os.replace(tmp, path); return
        except OSError:
            if i == tries - 1: raise
            time.sleep(3 * (i + 1))

def get(path):
    for i in range(6):
        try:
            with open(path, 'rb') as f: return f.read()
        except FileNotFoundError: raise
        except OSError:
            if i == 5: raise
            time.sleep(3 * (i + 1))

def ls(d):
    try: return set(os.listdir(d))
    except OSError: return set()

def save(path, meta, takes=(), embs=(), sr=44100):
    b = io.BytesIO()
    with zipfile.ZipFile(b, 'w') as z:
        if len(takes):
            at, parts = 0, []
            for m, x in zip(meta['takes'], takes):
                x = soxr.resample(x, sr, KEEP).astype(np.float32) if sr != KEEP else x
                m['at'], m['n'] = at, len(x); parts += [x, np.zeros(GAP, np.float32)]; at += len(x) + GAP
            f = io.BytesIO(); sf.write(f, np.clip(np.concatenate(parts), -1, 1), KEEP, format='FLAC', subtype='PCM_16'); z.writestr('takes.flac', f.getvalue())
        if len(embs):
            f = io.BytesIO(); np.save(f, np.asarray(embs, np.float16)); z.writestr('emb.npy', f.getvalue())
        z.writestr('meta.json', json.dumps(meta, separators=(',', ':')))
    put(path, b.getvalue())

def read(path, audio=True):
    """-> meta, [take audio at KEEP Hz], embeddings (n, 960)"""
    with zipfile.ZipFile(io.BytesIO(get(path))) as z:
        meta = json.loads(z.read('meta.json')); names = z.namelist(); takes = []
        emb = np.load(io.BytesIO(z.read('emb.npy'))).astype(np.float32) if 'emb.npy' in names else None
        if audio and 'takes.flac' in names:
            x, _ = sf.read(io.BytesIO(z.read('takes.flac')), dtype='float32')
            takes = [x[m['at']:m['at'] + m['n']] for m in meta['takes']]
    return meta, takes, emb

def crop(x, sr, lead=0.1, tail=0.25):
    import listen as L
    s = L.shape(L.to16(x, sr))
    return x[max(0, int((s['t0'] - lead) * sr)):int((s['t1'] + tail) * sr)] if s['speech'] else x

class Worker:
    def __init__(self, q, name, kit=HERE):
        self.q, self.name, self.kit = q, name, kit
        self.refs, self.cache, self.failed = {}, {}, set()
        self.done, self.cur, self.lock, self.barren = 0, {}, threading.Lock(), 0
        os.makedirs(f'{HOME}/w/refs', exist_ok=True); os.makedirs(f'{q}/status', exist_ok=True)

    def status(self, **k):
        with self.lock:
            if k: self.cur = k
            try: put(f'{self.q}/status/{self.name}.json', json.dumps({'t': int(time.time()), 'done': self.done, **self.cur}).encode(), 2)
            except OSError: pass

    def beat(self):
        while True:
            time.sleep(40)
            if self.cur.get('phase') not in (None, 'stopped', 'error'): self.status()

    def load(self, path, default=None):
        try:
            st = os.stat(path); k = (st.st_mtime, st.st_size)
            if self.cache.get(path, (None,))[0] != k: self.cache[path] = (k, json.loads(get(path)))
            return self.cache[path][1]
        except (OSError, ValueError): return default

    def ref(self, v):
        meta = self.load(f'{self.q}/refs/{v}.json')
        if meta is None: raise RuntimeError(f'no reference for {v}')
        if self.refs.get(v, {}).get('h') != meta.get('h', v):
            x, sr = sf.read(io.BytesIO(get(f'{self.q}/refs/{v}.flac')), dtype='float32')
            p = f'{HOME}/w/refs/{v}.wav'; sf.write(p, x, sr, subtype='PCM_16')
            self.refs[v] = {'h': meta.get('h', v), 'path': p}
        return {**meta, 'path': self.refs[v]['path']}

    def design(self, j, out):
        import booth, listen as L
        booth.start('design')
        x, sr = booth.design(j['text'], j['desc'], j['seed'])
        o, e = L.listen(L.to16(x, sr), [j['text']])
        save(out, {'id': j['id'], 'w': self.name, 'job': j, 'takes': [o]}, [x], [e], sr)
        log(j['id'], f"miss={o['miss']} mos={o.get('mos')} f0={o.get('f0')} {o['speech']}s")

    def line(self, j, out):
        import booth, listen as L, judge
        tune = self.load(f'{self.q}/tune.json', {})
        booth.start('drama', tune.get('session'))
        r = self.ref(j['voice']); cap = j.get('cap', min(36, j['exp'] * 2.2 + 3))
        takes, audio, embs, errs = [], [], [], []
        for i, t in enumerate(j['takes']):
            if judge.enough(j, takes, tune): break
            good = [k for k, m in enumerate(takes) if m['ok']]
            if (t.get('if') == 'good' and not good) or (t.get('if') in ('bad', 'last') and good): continue
            text = t['text']
            if t.get('if') == 'soft':  # this engine cannot blend, so a plainer direction stands in
                if good or not any(judge.overdone(j, m) for m in takes): continue
                text = next((u['text'] for u in j['takes'] if u.get('if') == 'bad'), text)
            t0 = time.time()
            try: x = booth.perform(text, r['path'], r['text'], t.get('seed', i), cap, **t.get('opt', {}))
            except RuntimeError as e:
                log('failed', j['id'], i, e); errs.append(str(e)[:200]); booth.start('drama', tune.get('session')); continue
            wall = time.time() - t0
            capped = len(x) / 44100 > cap - 0.25
            full = L.shape(L.to16(x, 44100)); x = crop(x, 44100)
            o, e = L.listen(L.to16(x, 44100), j['want'], r.get('f0', 0))
            # running on in silence after every word was said is harmless
            o['capped'] = bool(capped and not (o['miss'] < 0.05 and full['tail'] < -40))
            o.update(i=i, said=text, wall=round(wall, 1), raw=round(full['t1'], 2))
            if t.get('dry'): o['dry'] = True
            judge.rate(j, o, e, r, tune)
            takes.append(o); audio.append(x); embs.append(e)
            log(j['id'], j['voice'], i, f"{o.get('why') or 'ok'} miss={o['miss']} sim={o.get('sim')} mos={o.get('mos')} fit={o.get('fit')} {o['speech']}/{j['exp']}s in {wall:.0f}s | {text}"
                + (f" => {o['heard']}" if o['miss'] > 0.05 else ''))
            if os.path.exists(out): return  # another worker finished it
        if not takes:
            self.barren += 1
            if self.barren >= 3: booth.stop(); raise RuntimeError('no audio: ' + errs[-1])
        else: self.barren = 0
        save(out, {'id': j['id'], 'w': self.name, 'takes': takes, 'best': judge.best(takes), 'errs': errs}, audio, embs)

    def stamp(self):
        try: return hashlib.sha1(b''.join(open(f, 'rb').read() for f in sorted(glob.glob(f'{self.kit}/*.py') + glob.glob(f'{self.kit}/*.json')))).hexdigest()
        except OSError: return None

    def peers(self):
        live = {}
        for f in glob.glob(f'{self.q}/status/*.json'):
            try:
                s = json.load(open(f))
                if time.time() - s['t'] < 240 and s.get('phase') not in ('stopped', 'error', 'installing', 'ready', 'setup failed', 'gave up'): live[os.path.basename(f)[:-5]] = s
            except (OSError, ValueError): pass
        live.setdefault(self.name, {})
        return live

    def choose(self, last):
        """Next job: earliest phase first, on this worker's share, staying with the loaded voice."""
        live = self.peers(); names = sorted(live); me, n = names.index(self.name), len(names)
        held = {(s.get('phase'), s.get('job')) for k, s in live.items() if k != self.name}
        can_design = os.path.exists(f'{HOME}/m/design.gguf')
        for pf in sorted(glob.glob(f'{self.q}/jobs/*.json')):
            ph = os.path.basename(pf)[:-5]; have = ls(f'{self.q}/out/{ph}')
            todo = [j for j in self.load(pf, []) if j['id'] + '.zip' not in have and (ph, j['id']) not in held and (ph, j['id']) not in self.failed
                    and (can_design or j.get('kind') != 'design')]
            if not todo: continue
            mine = [j for j in todo if zlib.crc32(str(j.get('g', j['id'])).encode()) % n == me]
            if mine: return ph, next((j for j in mine if last and j.get('voice') == last), mine[0])
            return ph, todo[::-1][me % min(3, len(todo))]
        return None, None

    def leaving(self): return os.path.exists(f'{self.q}/STOP') or os.path.exists(f'{self.q}/LEAVE.{self.name}')

    def run(self):
        import booth
        st = self.stamp(); idle = time.time(); last = None; errs = 0
        self.status(phase='idle'); threading.Thread(target=self.beat, daemon=True).start()
        while not self.leaving():
            now = self.stamp()
            if now and st and now != st: log('kit changed'); return 3
            ph, j = self.choose(last)
            if not j:
                if self.cur.get('phase') != 'idle': self.status(phase='idle')
                if time.time() - idle > IDLE: break
                time.sleep(12); continue
            d = f'{self.q}/out/{ph}'; os.makedirs(d, exist_ok=True); out = f"{d}/{j['id']}.zip"
            self.status(phase=ph, job=j['id'])
            if os.path.exists(out): continue
            try:
                (self.design if j.get('kind') == 'design' else self.line)(j, out)
                self.done += 1; last = j.get('voice'); errs = 0
            except Exception:
                traceback.print_exc(); self.failed.add((ph, j['id'])); errs += 1
                if errs > 4 or self.barren >= 3: self.status(phase='error', err=traceback.format_exc()[-800:]); booth.stop(); return 4
                time.sleep(5)
            idle = time.time()
        self.status(phase='stopped'); booth.stop(); return 0

if __name__ == '__main__': sys.exit(Worker(*sys.argv[1:4]).run())
