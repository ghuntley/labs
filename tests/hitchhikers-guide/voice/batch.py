# Records queued lines many at a time. Same queue and output as record.py.
#   python batch.py QUEUE NAME [KIT]
#
# Needs $STUDIO/d3srv, a build of audio.cpp that performs a batch of takes side by side
# on an AMX CPU. Each round performs a batch, decodes it and then judges it in a process
# of its own, so only one stage holds memory. Retakes join the following batch.
# A take with `mix` below 1 follows its direction only that far, blending toward the
# same words without direction.
import glob, hashlib, io, json, os, pickle, shutil, signal, subprocess, sys, threading, time, traceback, urllib.error, urllib.request, zlib
import numpy as np, soundfile as sf, soxr
import record
from record import HOME, HERE, IDLE, KEEP, log, put, get, ls

W = f'{HOME}/b'
URL = 'http://127.0.0.1:8143'
FPS = 44100 / 2048
CFG = {'lanes': 20, 'cap': 1280, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097, 'mixn': 0, 'batch': 600}

class Engine:
    def __init__(self, q):
        self.p = self.mode = None
        src = f'{q}/engine/d3srv'
        if os.path.exists(src) and (not os.path.exists(f'{HOME}/d3srv') or os.path.getsize(src) != os.path.getsize(f'{HOME}/d3srv')):
            shutil.copyfile(src, f'{HOME}/d3srv.new'); os.chmod(f'{HOME}/d3srv.new', 0o755); os.replace(f'{HOME}/d3srv.new', f'{HOME}/d3srv')
        for d in ('refs', 'snap', 'takes'): os.makedirs(f'{W}/{d}', exist_ok=True)
        self.stop()

    def stop(self):
        if self.p: self.p.kill(); self.p.wait()
        self.p = self.mode = None
        try:
            pid = int(open(f'{W}/srv.pid').read())
            if pid > 1 and b'd3srv' in open(f'/proc/{pid}/cmdline', 'rb').read(): os.kill(pid, signal.SIGKILL); time.sleep(2)
        except (OSError, ValueError): pass

    def start(self, mode):
        if self.mode == mode and self.p and self.p.poll() is None: return
        self.stop()
        while not os.path.exists(f'{HOME}/m/v2.gguf'): time.sleep(5)
        S = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 256, 'fish_drama3.codec_window_frames': 32,
             'fish_drama3.backbone_prefill_cache_mb': 0, 'fish_drama3.tower_prefill_cache_mb': 0}
        json.dump({'host': '127.0.0.1', 'port': 8143, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
                   'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{HOME}/m/v2.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': S}]}, open(f'{W}/srv.json', 'w'))
        env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
        env['D3_NOCODEC' if mode == 'gen' else 'D3_DECODE'] = '1'
        self.p = subprocess.Popen([f'{HOME}/d3srv', '--config', f'{W}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'],
                                  stdout=open(f'{W}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
        open(f'{W}/srv.pid', 'w').write(str(self.p.pid))
        for _ in range(400):
            if self.p.poll() is not None: raise RuntimeError('engine died: ' + self.tail())
            try: urllib.request.urlopen(URL + '/health', timeout=2); self.mode = mode; return
            except Exception: time.sleep(1)
        raise RuntimeError('engine did not start')

    def tail(self): return open(f'{W}/srv.log', errors='replace').read()[-600:]

    def call(self, mode, job):
        self.start(mode)
        json.dump({'log': f'{W}/gen.log', **job}, open(f'{W}/job.json', 'w'))
        r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {W}/job.json'}).encode(), {'Content-Type': 'application/json'})
        try: urllib.request.urlopen(r, timeout=30000).read()
        except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode(errors='replace')[:500])
        except Exception as e: raise RuntimeError(f'{e}: {self.tail()}')

def silent(i, text, err=''):
    return {'i': i, 'said': text, 'dur': 0.0, 't0': 0.0, 't1': 0.0, 'speech': 0.0, 'gap': 0.0, 'idle': 0.0, 'heard': '', 'miss': 1.0, 'lost': 99, 'edge': 99,
            'wall': 0.0, 'raw': 0.0, 'err': err, 'score': -99.0, 'ok': False, 'why': 'silent', 'fit': -9.0, 'sim': 0.0}

def hear(path):
    """Judges a round of takes. Runs in its own process."""
    import listen as L, judge
    R = pickle.load(open(path, 'rb'))
    for e in R['items']:
        p = e['path']
        if os.path.exists(p + '.pkl'): continue
        j, r = R['jobs'][e['job']], R['refs'][R['jobs'][e['job']]['voice']]
        if not os.path.exists(p + '.wav'): o, v = silent(e['i'], e['text'], e.get('err', '')), np.zeros(960, np.float32)
        else:
            x, sr = sf.read(p + '.wav', dtype='float32')
            if x.ndim > 1: x = x.mean(1)
            x16 = L.to16(x, sr); full = L.shape(x16)
            a, b = (max(0, int((full['t0'] - 0.1) * sr)), int((full['t1'] + 0.25) * sr)) if full['speech'] else (0, len(x))
            o, v = L.listen(x16[a * 16000 // sr:b * 16000 // sr], j['want'], r.get('f0', 0))
            o['capped'] = bool(e.get('limit') and not (o['miss'] < 0.05 and full['tail'] < -40))
            o.update(i=e['i'], said=e['text'], wall=e['wall'], raw=round(full['t1'], 2))
            if e.get('mix'): o['mix'] = e['mix']
            if e.get('dry'): o['dry'] = True
            judge.rate(j, o, v, r, R['tune'])
            sf.write(p + '.flac', np.clip(soxr.resample(x[a:b], sr, KEEP), -1, 1), KEEP, format='FLAC', subtype='PCM_16')
            log(j['id'], j['voice'], e['i'], f"{o.get('why') or 'ok'} miss={o['miss']} sim={o.get('sim')} mos={o.get('mos')} fit={o.get('fit')} A={o.get('A')} {o['speech']}/{j['exp']}s | {e['text']}"
                + (f" => {o['heard']}" if o['miss'] > 0.05 else ''))
        pickle.dump((o, v), open(p + '.tmp', 'wb')); os.replace(p + '.tmp', p + '.pkl')

def upcoming(j, takes, tune):
    """Indices of the takes to perform next; empty when the job is finished.
    A take's `if` says when it is wanted: 'good' after a usable take that fell short,
    'soft' after one played too hard, 'bad' only after failures, 'last' as a last resort."""
    import judge
    T = {**judge.TUNE, **tune}
    have = {t['i'] for t in takes}; least = j.get('min', 1)
    left = [i for i in range(len(j['takes'])) if i not in have]
    kind = lambda i: j['takes'][i].get('if')
    first = [i for i in range(min(least, len(j['takes']))) if i not in have]
    if first: return first
    if not left or len(takes) >= j.get('max', 9): return []
    good = [t for t in takes if t['ok']]
    if not good:
        why = takes[-1]['why']
        rank = {'soft': 0, 'bad': 1, None: 1, 'last': 3} if any(w in why for w in ('voice', 'quality', 'pitch')) or judge.overdone(j, takes[-1]) else {'bad': 0, None: 0, 'soft': 1, 'last': 3}
        return sorted((i for i in left if kind(i) != 'good'), key=lambda i: rank.get(kind(i), 2))[:j.get('per', 1)]
    if len(good) >= least + T['extra']: return []
    top = max(good, key=lambda t: t['score'])
    if judge.overdone(j, top): return [i for i in left if kind(i) == 'soft'][:1]
    if not judge.short(j, top, T): return []
    return [i for i in left if kind(i) in ('good', None)][:1]

def cost(j): return sum(j['exp'] * (1.8 if t.get('mix', 1) < 1 else 1) for t in j['takes'][:j.get('min', 1)])

class Worker(record.Worker):
    def __init__(self, *a):
        super().__init__(*a)
        self.eng = Engine(self.q); self.open = {}  # (phase, id) -> {'job', 'takes': [(o, e, path)]}
        self.state = f'{W}/state.pkl'
        if os.path.exists(self.state):
            S = pickle.load(open(self.state, 'rb'))
            if S.get('q') == self.q: self.open = S['open']

    def keep(self):
        pickle.dump({'q': self.q, 'open': self.open}, open(self.state + '.tmp', 'wb')); os.replace(self.state + '.tmp', self.state)

    def beat(self):
        while True:
            time.sleep(40)
            if self.cur.get('phase') in (None, 'stopped', 'error'): continue
            try:
                if self.eng.mode == 'gen':
                    t = [l for l in self.eng.tail().splitlines() if l.startswith('[lanes]')]
                    if t: self.cur['at'] = t[-1]
            except OSError: pass
            self.status()

    def say(self, step, **k):
        ph = next(iter(self.open), ('idle',))[0]
        self.status(phase=ph, step=step, held=[i for _, i in self.open], **k)

    def claim(self, budget):
        live = self.peers(); names = sorted(live); me, n = names.index(self.name), len(names)
        held = {i for k, s in live.items() if k != self.name for i in s.get('held', [])}
        got, spare = [], []
        for pf in sorted(glob.glob(f'{self.q}/jobs/*.json')):
            ph = os.path.basename(pf)[:-5]; have = ls(f'{self.q}/out/{ph}')
            todo = [j for j in self.load(pf, []) if j.get('kind') != 'design' and j['id'] + '.zip' not in have and j['id'] not in held and (ph, j['id']) not in self.open]
            mine = [j for j in todo if zlib.crc32(str(j.get('g', j['id'])).encode()) % n == me]
            # stay with one voice at a time; once this share is empty, help from the far end
            order = sorted(mine, key=lambda j: j['voice'])
            if not order and todo and not spare: spare = [(ph, j) for j in sorted(todo, key=lambda j: j['voice'], reverse=True)]
            for j in order:
                if budget <= 0: break
                got.append((ph, j)); budget -= cost(j)
            if got and (budget < 150 or ph[0] == 'c'): return got  # fill the batch from the next phase; calibration phases stand alone
        if got: return got
        for ph, j in spare:
            if budget <= 0: break
            got.append((ph, j)); budget -= cost(j)
        return got

    def refkey(self, v):
        r = self.load(f'{self.q}/refs/{v}.json')
        if r is None: raise RuntimeError(f'no reference for {v}')
        return r, f"{r.get('h', v)}-{hashlib.sha1(r['text'].encode()).hexdigest()[:6]}"

    def encode(self, voices):
        need = {}
        for v in voices:
            r, k = self.refkey(v); c = f'{W}/refs/{k}.codes'
            if os.path.exists(c): continue
            shared = f"{self.q}/codes/{r.get('h', v)}.codes"
            if os.path.exists(shared): put(c, get(shared)); continue
            x, sr = sf.read(io.BytesIO(get(f'{self.q}/refs/{v}.flac')), dtype='float32')
            sf.write(f'{W}/refs/{k}.wav', x, sr, subtype='PCM_16'); need[k] = (r.get('h', v), {'text': 'x', 'wav': f'{W}/refs/{k}.wav', 'codes': c + '.part'})
        if not need: return
        self.say(f'encoding {len(need)} voices')
        self.eng.call('dec', {'refs': {k: e for k, (_, e) in need.items()}})
        os.makedirs(f'{self.q}/codes', exist_ok=True)
        for k, (h, e) in need.items():
            os.replace(e['codes'], f'{W}/refs/{k}.codes'); os.remove(e['wav'])
            put(f'{self.q}/codes/{h}.codes', open(f'{W}/refs/{k}.codes', 'rb').read())

    def finish(self, key):
        import judge
        ph, i = key; S = self.open[key]; out = f'{self.q}/out/{ph}/{i}.zip'
        takes, audio, embs = [], [], []
        for o, e, p in sorted(S['takes'], key=lambda t: t[0]['i']):
            if not os.path.exists(p + '.flac'): continue
            takes.append(dict(o)); embs.append(e); audio.append(sf.read(p + '.flac', dtype='float32')[0])
        os.makedirs(os.path.dirname(out), exist_ok=True)
        if not os.path.exists(out):
            record.save(out, {'id': i, 'w': self.name, 'takes': takes, 'best': judge.best(takes), 'errs': [o['err'] for o, _, _ in S['takes'] if o.get('err')]}, audio, embs, KEEP)
        for _, _, p in S['takes']:
            for f in glob.glob(p + '.*'): os.remove(f)
        del self.open[key]; self.done += 1

    def round(self, tune, cfg):
        todo, jobs, refs, use = [], {}, {}, {}
        for key, S in list(self.open.items()):
            j = S['job']; takes = [o for o, _, _ in S['takes']]
            nxt = upcoming(j, takes, tune)
            if not nxt: self.finish(key); continue
            jobs[j['id']] = j
            for i in nxt:
                t = j['takes'][i]
                o = t.get('opt', {})
                it = {'out': f"{W}/takes/{key[0]}_{j['id']}_{i}", 'max': int(min(40, j.get('cap', j['exp'] * 2.3 + 3)) * FPS), 'text': t['text'], 'seed': t.get('seed', i + 1)}
                for a, b in (('temperature', 'temp'), ('top_p', 'top_p'), ('top_k', 'top_k'), ('tk', 'tk'), ('mixn', 'mixn')):
                    if a in o: it[b] = o[a]
                mix = t.get('mix', 1)
                if mix < 1 and t.get('adj'): mix = max(0.35, mix + (self.load(f"{self.q}/refs/{j['voice']}.json", {}).get('cool', 0)))
                if mix < 0.93: it.update(alt=t.get('alt') or j['plain'], mix=round(mix, 2))
                todo.append((key, i, it))
        self.keep()
        if not todo: return
        self.encode({j['voice'] for j in jobs.values()})
        for key, i, it in todo:
            v = jobs[key[1]]['voice']
            if v not in refs:
                refs[v], k = self.refkey(v); use[k] = [{'text': refs[v]['text'], 'codes': f'{W}/refs/{k}.codes'}]
            it['ref'] = self.refkey(v)[1]
        todo.sort(key=lambda q: (q[2]['ref'], -jobs[q[0][1]]['exp']))
        items = [it for _, _, it in todo]
        self.say('perform', n=len(items)); t0 = time.time()
        if os.path.exists(f'{W}/gen.log'): os.remove(f'{W}/gen.log')
        eng = {k: cfg[k] for k in ('lanes', 'cap', 'refill', 'temp', 'top_p', 'top_k', 'tk', 'maxpre', 'mixn', 'mixtower') if k in cfg}
        if any(not os.path.exists(it['out'] + '.codes') for it in items):
            self.eng.call('gen', {**eng, 'lanes': min(cfg['lanes'], sum(2 if 'alt' in it else 1 for it in items)), 'nowav': True, 'keepcache': True, 'cache': f'{W}/snap', 'refs': use, 'items': items})
            log(self.eng.tail().strip().splitlines()[-1])
        tg = time.time() - t0
        G = {}
        if os.path.exists(f'{W}/gen.log'):
            for l in open(f'{W}/gen.log'):
                g = json.loads(l)
                if 'out' in g: G[g['out']] = g
        self.say('decode', n=len(items)); t0 = time.time()
        self.eng.call('dec', {'decode': [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if os.path.exists(it['out'] + '.codes')]})
        self.eng.stop(); td = time.time() - t0
        secs = {it['out']: os.path.getsize(it['out'] + '.codes') / 20 / FPS if os.path.exists(it['out'] + '.codes') else 0 for it in items}
        total = sum(secs.values()) or 1
        ev = [{'job': key[1], 'i': i, 'path': it['out'], 'text': it['text'], 'mix': it.get('mix'), 'dry': jobs[key[1]]['takes'][i].get('dry'), 'wall': round((tg + td) * secs[it['out']] / total, 1),
               'limit': G.get(it['out'], {}).get('limit', secs[it['out']] * FPS >= it['max'] - 1), 'err': G.get(it['out'], {}).get('err', '')} for key, i, it in todo]
        if not any(secs.values()): raise RuntimeError('no audio: ' + str(ev[0]))
        self.say('judge', n=len(items)); t0 = time.time()
        pickle.dump({'items': ev, 'jobs': jobs, 'refs': refs, 'tune': tune}, open(f'{W}/ev.pkl', 'wb'))
        subprocess.run([sys.executable, '-u', os.path.abspath(__file__), '--hear', f'{W}/ev.pkl'], check=True)
        for (key, i, it) in todo:
            o, e = pickle.load(open(it['out'] + '.pkl', 'rb')); self.open[key]['takes'].append((o, e, it['out']))
        self.keep()
        for it in items:
            for x in ('.wav', '.codes', '.pkl'):
                if os.path.exists(it['out'] + x): os.remove(it['out'] + x)
        log(f"{len(items)} takes, {total:.0f}s of audio: perform {tg:.0f}s, decode {td:.0f}s, judge {time.time() - t0:.0f}s")
        for key, S in list(self.open.items()):
            if not upcoming(S['job'], [o for o, _, _ in S['takes']], tune): self.finish(key)
        self.keep()
        for s in sorted(glob.glob(f'{W}/snap/*'), key=os.path.getmtime)[:-80]: os.remove(s)

    def audition(self):
        """Records one pending casting job, if there is one."""
        import booth
        if os.path.exists(f'{HOME}/m/design.gguf'):
            for pf in sorted(glob.glob(f'{self.q}/jobs/*.json')):
                ph = os.path.basename(pf)[:-5]; jobs = self.load(pf, [])
                if not jobs or jobs[0].get('kind') != 'design': continue
                have = ls(f'{self.q}/out/{ph}')
                live = self.peers(); names = sorted(live); me, n = names.index(self.name), len(names)
                held = {s.get('job') for k, s in live.items() if k != self.name}
                todo = [j for j in jobs if j['id'] + '.zip' not in have and j['id'] not in held and j['id'] not in self.failed]
                if not todo: continue
                mine = [j for j in todo if zlib.crc32(j['id'].encode()) % n == me]
                j = mine[0] if mine else todo[-1 - me % len(todo)]
                self.eng.stop(); self.status(phase=ph, job=j['id']); os.makedirs(f'{self.q}/out/{ph}', exist_ok=True)
                try: self.design(j, f"{self.q}/out/{ph}/{j['id']}.zip"); self.done += 1
                except Exception: traceback.print_exc(); self.failed.add(j['id'])
                return True
        booth.stop()
        return False

    def run(self):
        st = self.stamp(); idle = time.time(); errs = 0
        self.say('starting'); threading.Thread(target=self.beat, daemon=True).start()
        while not self.leaving():
            now = self.stamp()
            if now and st and now != st: log('kit changed'); self.eng.stop(); return 3
            if not self.open and self.audition(): idle = time.time(); continue
            tune = self.load(f'{self.q}/tune.json', {}); cfg = {**CFG, **tune.get('engine', {})}
            if tune.get('hold'): self.eng.stop(); self.say('held'); time.sleep(10); continue
            carried = sum(S['job']['exp'] for S in self.open.values())
            new = self.claim(cfg['batch'] - carried)
            for ph, j in new: self.open[(ph, j['id'])] = {'job': j, 'takes': []}
            if new and len(self.peers()) > 1:  # give way to an earlier-named worker that claimed the same lines
                self.say('claimed'); time.sleep(6)
                taken = {i for k, s in self.peers().items() if k < self.name for i in s.get('held', [])}
                for ph, j in new:
                    if j['id'] in taken: del self.open[(ph, j['id'])]
            if not self.open:
                self.eng.stop()
                if self.cur.get('phase') != 'idle': self.status(phase='idle')
                if time.time() - idle > IDLE: break
                time.sleep(12); continue
            self.say('claimed'); self.keep()
            try:
                self.round(tune, cfg); errs = 0
                if tune.get('calibrate') == self.name:
                    import calibrate; calibrate.calibrate(self.q, only_refs=True)
            except Exception:
                traceback.print_exc(); self.eng.stop(); errs += 1
                if errs > 2: self.status(phase='error', err=traceback.format_exc()[-800:]); return 4
                time.sleep(10)
            idle = time.time()
        import booth
        self.status(phase='stopped'); self.eng.stop(); booth.stop(); return 0

if __name__ == '__main__':
    if sys.argv[1] == '--hear': hear(sys.argv[2])
    else: sys.exit(Worker(*sys.argv[1:4]).run())
