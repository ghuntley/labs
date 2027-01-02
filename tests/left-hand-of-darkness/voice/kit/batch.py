#!/usr/bin/env python3
"""Records queued lines many at a time. Same queue and output as studio.py.

  batch.py QUEUE NAME [KIT]

Needs $HV_HOME/d3srv, a build of audio.cpp that performs a batch of takes side by side on an AMX CPU,
and the 4-bit English build of Drama 3 at $HV_HOME/m/v2.gguf. Each round performs a batch, decodes it
and then judges it in a process of its own, so only one stage holds memory. Retakes join the next batch.
"""
import glob, hashlib, io, json, os, pickle, signal, subprocess, sys, threading, time, traceback, urllib.error, urllib.request, zlib
import numpy as np, soundfile as sf
import judge, studio
from studio import H, FPS, IDLE, log, put

B = H + '/b'
URL = 'http://127.0.0.1:8143'
CFG = {'lanes': 20, 'cap': 1280, 'refill': 4, 'temp': 1.0, 'top_p': 0.9, 'top_k': 4097, 'batch': 480}


def retry(f, *a):
    for i in range(8):
        try: return f(*a)
        except FileNotFoundError: raise
        except OSError:
            if i == 7: raise
            time.sleep(3 * (i + 1))


get = lambda p: retry(lambda: open(p, 'rb').read())
save_to = lambda p, d: retry(put, p, d)


class Engine:
    def __init__(s):
        s.p = s.mode = None
        for d in ('refs', 'snap', 'takes'): os.makedirs(f'{B}/{d}', exist_ok=True)
        s.stop()

    def stop(s):
        if s.p: s.p.kill(); s.p.wait()
        s.p = s.mode = None
        try:
            pid = int(open(f'{B}/srv.pid').read())
            if pid > 1 and b'd3srv' in open(f'/proc/{pid}/cmdline', 'rb').read(): os.kill(pid, signal.SIGKILL); time.sleep(2)
        except (OSError, ValueError): pass

    def tail(s): return open(f'{B}/srv.log', errors='replace').read()[-700:]

    def start(s, mode):
        if s.mode == mode and s.p and s.p.poll() is None: return
        s.stop()
        opt = {'moe_cpu_expert_layers': 40, 'moe_cpu_expert_mmap': True, 'fish_drama3.context_length': 256, 'fish_drama3.codec_window_frames': 32,
               'fish_drama3.backbone_prefill_cache_mb': 0, 'fish_drama3.tower_prefill_cache_mb': 0}
        json.dump({'host': '127.0.0.1', 'port': 8143, 'backend': 'cpu', 'threads': os.cpu_count(), 'lazy_load': False, 'ui': False,
                   'models': [{'id': 'm', 'family': 'fish_drama3', 'path': f'{H}/m/v2.gguf', 'task': 'tts', 'mode': 'offline', 'session_options': opt}]}, open(f'{B}/srv.json', 'w'))
        env = dict(os.environ, D3_LANES='1', GGML_AMX_Q8_ROWS='0', AUDIOCPP_AMX_STORES='drama3_backbone.weights,drama3.tower', MALLOC_ARENA_MAX='2')
        env['D3_NOCODEC' if mode == 'gen' else 'D3_DECODE'] = '1'
        s.p = subprocess.Popen([f'{H}/d3srv', '--config', f'{B}/srv.json', '--no-ui', '--backend-impl', 'optimized_v1'],
                               stdout=open(f'{B}/srv.log', 'w'), stderr=subprocess.STDOUT, env=env)
        open(f'{B}/srv.pid', 'w').write(str(s.p.pid))
        for _ in range(400):
            if s.p.poll() is not None: raise RuntimeError('engine died: ' + s.tail())
            try: urllib.request.urlopen(URL + '/health', timeout=2); s.mode = mode; return
            except Exception: time.sleep(1)
        raise RuntimeError('engine did not start')

    def call(s, mode, job):
        s.start(mode)
        json.dump({'log': f'{B}/gen.log', **job}, open(f'{B}/job.json', 'w'))
        r = urllib.request.Request(URL + '/v1/audio/speech', json.dumps({'model': 'm', 'response_format': 'wav', 'input': f'LANES {B}/job.json'}).encode(), {'Content-Type': 'application/json'})
        try: urllib.request.urlopen(r, timeout=30000).read()
        except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode(errors='replace')[:500])
        except Exception as e: raise RuntimeError(f'{e}: {s.tail()}')


def upcoming(j, takes):
    """Indices of the takes to perform next; empty when the line is finished."""
    have = {t['i'] for t in takes}; left = [i for i in range(len(j['takes'])) if i not in have]
    least = min(j.get('min', 1), len(j['takes']))
    if len(takes) < least: return left[:least - len(takes)]
    if not left: return []
    good = [t for t in takes if t['ok']]
    if not good: return left[:2 if len(takes) > least else 1]
    if len(takes) >= least + j.get('extra', 1): return []
    return [] if max(t['feel'] for t in good) >= j.get('floor', -9) else left[:1]


def overdone(j, t):
    return any(w in t.get('why', '') for w in ('pitch', 'voice', 'quality')) or t.get('dst', 0) - j.get('st', 0) > 7


def hear(path):
    import ears
    R = pickle.load(open(path, 'rb'))
    for e in R['items']:
        p = e['path']
        if os.path.exists(p + '.pkl'): continue
        j = R['jobs'][e['job']]; ref = R['refs'][j['voice']]
        if not os.path.exists(p + '.wav'):
            r, v = {'silent': True, 'dur': 0.0, 'err': e.get('err') or 'empty'}, np.zeros(960, np.float32)
        else:
            x, sr = sf.read(p + '.wav', dtype='float32')
            if x.ndim > 1: x = x.mean(1)
            a, b, _ = ears.bounds(x, sr, rel=45, floor=-68)
            cut = bool(e['limit']) and (len(x) - b) / sr < 0.8
            if b > a: x = x[max(0, a - sr // 10):b + sr // 4]
            r, v = ears.measure(x, sr, j['want'])
            r.update(cut=cut, wall=e['wall'])
            if not r.get('silent'): sf.write(p + '.flac', np.clip(x, -1, 1), sr, format='FLAC', subtype='PCM_16')
        r.update(i=e['i'], said=e['text'])
        judge.rate(j, r, v, ref)
        log(j['id'], j['voice'], e['i'], f"{r['why'] or 'ok'} s{r['score']:.1f} cer{r.get('cer', 1):.2f} sim{r.get('sim', 0):.2f} mos{r.get('mos', 0):.1f} feel{r.get('feel', 0):+.2f} "
            f"st{r.get('dst', 0):+.0f} {r['dur']:.1f}/{j['exp']:.1f}s | {e['text']!r}" + (f" => {r.get('heard')}" if r.get('cer', 1) > 0.06 else ''))
        pickle.dump((r, v), open(p + '.tmp', 'wb')); os.replace(p + '.tmp', p + '.pkl')


class Worker(studio.Studio):
    def __init__(s, *a):
        super().__init__(*a)
        studio.stop(); s.eng = Engine(); s.open = {}; s.cur = {}; s.state = f'{B}/state.pkl'
        if os.path.exists(s.state):
            S = pickle.load(open(s.state, 'rb'))
            if S.get('q') == s.q: s.open = S['open']

    def keep(s):
        pickle.dump({'q': s.q, 'open': s.open}, open(s.state + '.tmp', 'wb')); os.replace(s.state + '.tmp', s.state)

    def say(s, step, **k):
        ph = next(iter(s.open), ('idle',))[0]
        s.cur = dict(phase=ph, step=step, held=[f'{a}/{b}' for a, b in s.open], **k); s.status(**s.cur)

    def beat(s):
        while True:
            time.sleep(40)
            if s.cur.get('phase') in (None, 'idle'): continue
            try:
                t = [l for l in s.eng.tail().splitlines() if l.startswith('[lanes]')] if s.eng.mode == 'gen' else []
                s.status(**s.cur, at=t[-1] if t else '')
            except OSError: pass

    def claim(s, budget):
        live = s.peers(); names = sorted(live); me, n = names.index(s.name), len(names)
        held = {h for k, p in live.items() if k != s.name for h in p.get('held', [])} | {f"{p.get('phase')}/{p.get('job')}" for k, p in live.items() if k != s.name}
        got, spare = [], []
        take = lambda ph, j: got.append((ph, j)) or j['exp'] * j.get('min', 1)
        for f in sorted(glob.glob(s.q + '/jobs/*.json')):
            ph = os.path.basename(f)[:-5]
            try: jobs = s.phase(f)
            except (OSError, ValueError): continue
            d = f'{s.q}/out/{ph}'; have = set(retry(os.listdir, d)) if os.path.isdir(d) else set()
            todo = [j for j in jobs if j.get('kind') != 'cast' and j['id'] + '.zip' not in have and f"{ph}/{j['id']}" not in held and (ph, j['id']) not in s.open]
            if not todo: continue
            grp = lambda j: j.get('grp', j['voice'])
            mine = sorted((j for j in todo if zlib.crc32(grp(j).encode()) % n == me), key=lambda j: (j['voice'], grp(j)))
            if not mine:
                if not spare: spare = [(ph, j) for j in sorted(todo, key=lambda j: (j['voice'], grp(j)), reverse=True)]
                continue
            for j in mine:
                if budget <= 0: break
                budget -= take(ph, j)
            if budget <= 0: return got   # a short phase shares its batch with the next
        if got: return got
        for ph, j in spare:
            if budget <= 0: break
            budget -= take(ph, j)
        return got

    def voices(s, vs):
        R = json.loads(get(f'{s.q}/refs/refs.json')); use, need = {}, {}
        os.makedirs(f'{s.q}/codes', exist_ok=True); shared = set(os.listdir(f'{s.q}/codes'))
        for v in vs:
            data = get(f'{s.q}/refs/{v}.flac'); k = f"{v}-{hashlib.sha1(data + R[v]['text'].encode()).hexdigest()[:8]}"; c = f'{B}/refs/{k}.codes'
            if not os.path.exists(c):
                if k + '.codes' in shared: put(c, get(f'{s.q}/codes/{k}.codes'))
                else:
                    sf.write(f'{B}/refs/{k}.wav', *sf.read(io.BytesIO(data), dtype='float32'), subtype='PCM_16')
                    need[k] = {'text': 'x', 'wav': f'{B}/refs/{k}.wav', 'codes': c}
            use[v] = (k, [{'text': R[v]['text'], 'codes': c}])
        if need:
            s.say(f'encoding {len(need)} voices'); s.eng.call('dec', {'refs': need})
            for k, e in need.items(): os.remove(e['wav']); save_to(f'{s.q}/codes/{k}.codes', open(e['codes'], 'rb').read())
        return R, use

    def finish(s, key):
        ph, i = key; S = s.open[key]; out = f'{s.q}/out/{ph}/{i}.zip'
        made = sorted((t for t in S['takes'] if os.path.exists(t[2] + '.flac')), key=lambda t: t[0]['i'])
        errs = [t[0]['err'] for t in S['takes'] if t[0].get('err')]
        if made:
            os.makedirs(os.path.dirname(out), exist_ok=True)
            if not os.path.exists(out):
                meta = {'id': i, 'w': s.name, 'takes': [dict(t[0]) for t in made], **({'errs': errs} if errs else {})}
                retry(studio.save, out, meta, [sf.read(t[2] + '.flac', dtype='float32')[0] for t in made], [t[1] for t in made])
        else: log('nothing recorded for', i, errs); s.failed.add(key)
        for t in S['takes']:
            for f in glob.glob(t[2] + '.*'): os.remove(f)
        del s.open[key]; s.done += 1

    def settle(s):
        for key, S in list(s.open.items()):
            if not upcoming(S['job'], [t[0] for t in S['takes']]): s.finish(key)
        s.keep()

    def round(s, cfg):
        todo, jobs = [], {}
        for key, S in s.open.items():
            j = S['job']; takes = [t[0] for t in S['takes']]; good = any(t['ok'] for t in takes)
            hot = not good and any(overdone(j, t) for t in takes); jobs[key] = j
            for i in upcoming(j, takes):
                t = j['takes'][i]; o = t.get('opt', {})
                text = t['more'] if good and t.get('more') else t['mild'] if hot and t.get('mild') else t['text']
                it = {'out': f"{B}/takes/{key[0]}_{key[1]}_{i}", 'text': text, 'seed': t['seed']}
                for a, b in (('temperature', 'temp'), ('top_p', 'top_p'), ('top_k', 'top_k')):
                    if a in o: it[b] = o[a]
                todo.append((key, i, it))
        if not todo: return s.settle()
        R, use = s.voices({j['voice'] for j in jobs.values()})
        for key, i, it in todo:
            j = jobs[key]; k, clips = use[j['voice']]; it['ref'] = k
            room = cfg['cap'] - 160 - os.path.getsize(clips[0]['codes']) / 20
            it['max'] = int(min(room, j['cap'] * FPS))
        todo.sort(key=lambda q: (q[2]['ref'], -jobs[q[0]]['exp']))
        items = [it for _, _, it in todo]
        s.say('perform', n=len(items)); t0 = time.time()
        if os.path.exists(f'{B}/gen.log'): os.remove(f'{B}/gen.log')
        if any(not os.path.exists(it['out'] + '.codes') for it in items):
            eng = {k: cfg[k] for k in ('lanes', 'cap', 'refill', 'temp', 'top_p', 'top_k')}
            s.eng.call('gen', {**eng, 'lanes': min(cfg['lanes'], len(items)), 'nowav': True, 'keepcache': True, 'cache': f'{B}/snap', 'refs': dict(use.values()), 'items': items})
            log(s.eng.tail().strip().splitlines()[-1])
        tg = time.time() - t0; G = {}
        if os.path.exists(f'{B}/gen.log'):
            for l in open(f'{B}/gen.log'):
                g = json.loads(l)
                if 'out' in g: G[g['out']] = g
        fr = {it['out']: os.path.getsize(it['out'] + '.codes') / 20 if os.path.exists(it['out'] + '.codes') else 0 for it in items}
        if not any(fr.values()): raise RuntimeError('no audio: ' + str(list(G.values())[:2]))
        s.say('decode', n=len(items)); t0 = time.time()
        dec = [{'codes': it['out'] + '.codes', 'out': it['out'] + '.wav'} for it in items if fr[it['out']] and not os.path.exists(it['out'] + '.pkl')]
        if dec: s.eng.call('dec', {'decode': dec})
        s.eng.stop(); td = time.time() - t0; total = sum(fr.values())
        ev = [{'job': key, 'i': i, 'path': it['out'], 'text': it['text'], 'wall': round((tg + td) * fr[it['out']] / total, 1),
               'limit': G.get(it['out'], {}).get('limit', fr[it['out']] >= it['max'] - 1), 'err': G.get(it['out'], {}).get('err', '')} for key, i, it in todo]
        s.say('judge', n=len(items)); t0 = time.time()
        pickle.dump({'items': ev, 'jobs': jobs, 'refs': {v: R[v] for v in use}}, open(f'{B}/ev.pkl', 'wb'))
        subprocess.run([sys.executable, '-u', os.path.abspath(__file__), '--hear', f'{B}/ev.pkl'], check=True)
        for key, i, it in todo:
            r, v = pickle.load(open(it['out'] + '.pkl', 'rb')); s.open[key]['takes'].append((r, v, it['out']))
        s.keep()
        for it in items:
            for x in ('.wav', '.codes', '.pkl'):
                if os.path.exists(it['out'] + x): os.remove(it['out'] + x)
        log(f"{len(items)} takes, {total / FPS:.0f}s of audio: perform {tg:.0f}s, decode {td:.0f}s, judge {time.time() - t0:.0f}s")
        s.settle()
        for f in sorted(glob.glob(f'{B}/snap/*'), key=os.path.getmtime)[:-80]: os.remove(f)

    def run(s):
        st, idle, errs = s.stamp(), time.time(), 0
        s.say('starting'); threading.Thread(target=s.beat, daemon=True).start()
        while not os.path.exists(s.q + '/STOP'):
            now = s.stamp()
            if now and st and now != st: log('kit changed'); s.eng.stop(); return 3
            try: cfg = {**CFG, **json.load(open(s.q + '/engine.json'))}
            except (OSError, ValueError): cfg = CFG
            try: new = [(ph, j) for ph, j in s.claim(cfg['batch'] - sum(S['job']['exp'] for S in s.open.values())) if (ph, j['id']) not in s.failed]
            except OSError: time.sleep(10); continue
            for ph, j in new: s.open[(ph, j['id'])] = {'job': j, 'takes': []}
            if new and len(s.peers()) > 1:   # give way to an earlier-named worker that claimed the same lines
                s.say('claimed'); time.sleep(8)
                taken = {h for k, p in s.peers().items() if k < s.name for h in p.get('held', [])}
                for ph, j in new:
                    if f"{ph}/{j['id']}" in taken: del s.open[(ph, j['id'])]
            if not s.open:
                s.eng.stop(); s.cur = {}; s.status(phase='idle')
                if time.time() - idle > IDLE: break
                time.sleep(12); continue
            s.say('claimed'); s.keep()
            try: s.round(cfg); errs = 0
            except Exception:
                traceback.print_exc(); s.eng.stop(); errs += 1
                if errs > 2: s.cur = {}; s.status(phase='error', err=traceback.format_exc()[-800:]); return 4
                time.sleep(10)
            idle = time.time()
        s.cur = {}; s.eng.stop(); s.status(phase='stopped')
        return 0


if __name__ == '__main__':
    if sys.argv[1] == '--hear': hear(sys.argv[2])
    else: sys.exit(Worker(*sys.argv[1:4]).run())
