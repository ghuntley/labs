"""Records with stock audio.cpp, one take at a time.

  python studio.py QUEUE WORKER

QUEUE/jobs/<phase>.json   casting jobs {id, kind: 'cast', text, design, seed} for Qwen3-TTS
QUEUE/out/<phase>/        <id>.flac and <id>.json for each audition
QUEUE/refs/               <voice>.wav and refs.json, written by choose.py
QUEUE/batch/, QUEUE/done/ the same batches and results as batch.py, which is faster where its engine exists

A STOP file in QUEUE ends every worker, STOP<n> just one.
"""
import glob, io, json, os, shutil, subprocess, sys, tarfile, tempfile, time, traceback, urllib.error, urllib.request
import soundfile as sf
import numpy as np
from scipy.signal import resample_poly
import listen as L
import judge

Q, ME = sys.argv[1], sys.argv[2]
H = os.environ.get("STUDIO", "/tmp/s"); W = f"{H}/w"; os.makedirs(W + "/refs", exist_ok=True)
URL = "http://127.0.0.1:8141"
IDLE = float(os.environ.get("STUDIO_IDLE", 1800))
SESSION = {"moe_cpu_expert_layers": 40, "moe_cpu_expert_mmap": True, "fish_drama3.context_length": 1536, "fish_drama3.codec_window_frames": 32,
           "fish_drama3.reuse_reference_prefill": True, "fish_drama3.reuse_prefill": True,
           "fish_drama3.backbone_prefill_cache_mb": 64, "fish_drama3.tower_prefill_cache_mb": 64}
srv = kind = None


def log(*a): print(time.strftime("%H:%M:%S"), *a, flush=True)


def put(path, data):
    tmp = f"{path}.{ME}.tmp"
    with open(tmp, "wb") as f: f.write(data)
    os.replace(tmp, path)


def status(**k):
    try: put(f"{Q}/status/{ME}.json", json.dumps({"t": int(time.time()), **k}).encode())
    except Exception: pass


def halt():
    global srv, kind
    if srv:
        srv.terminate()
        try: srv.wait(20)
        except Exception: srv.kill(); srv.wait()
    srv = kind = None


def start(k):
    global srv, kind
    if kind == k and srv and srv.poll() is None: return
    halt()
    try:
        pid = int(open(f"{W}/srv.pid").read())
        if "audiocpp_server" in open(f"/proc/{pid}/cmdline").read(): os.kill(pid, 9); time.sleep(3)
    except Exception: pass
    if k == "cast": m = {"id": "m", "family": "qwen3_tts", "path": f"{H}/m/qwen.gguf", "task": "vdes", "mode": "offline"}
    else: m = {"id": "m", "family": "fish_drama3", "path": f"{H}/m/v2.gguf", "task": "clon", "mode": "offline", "session_options": SESSION}
    json.dump({"host": "127.0.0.1", "port": 8141, "backend": "cpu", "threads": os.cpu_count(), "lazy_load": False, "ui": False, "models": [m]}, open(f"{W}/srv.json", "w"))
    cmd = [f"{H}/acpp/audiocpp_server", "--config", f"{W}/srv.json", "--no-ui"]
    if "avx512" in open("/proc/cpuinfo").read(): cmd += ["--backend-impl", "optimized_v1"]
    srv = subprocess.Popen(cmd, stdout=open(f"{W}/srv.log", "a"), stderr=subprocess.STDOUT); open(f"{W}/srv.pid", "w").write(str(srv.pid))
    for _ in range(400):
        if srv.poll() is not None: raise RuntimeError("server died: " + open(f"{W}/srv.log").read()[-600:])
        try: urllib.request.urlopen(URL + "/health", timeout=2); kind = k; return
        except Exception: time.sleep(1)
    raise RuntimeError("server did not start")


def gen(body):
    r = urllib.request.Request(URL + "/v1/audio/speech", json.dumps({"model": "m", "response_format": "wav", **body}).encode(), {"Content-Type": "application/json"})
    try: data = urllib.request.urlopen(r, timeout=900).read()
    except urllib.error.HTTPError as e: raise RuntimeError(e.read().decode()[:300])
    a, sr = sf.read(io.BytesIO(data), dtype="float32")
    return (a.mean(1) if a.ndim > 1 else a), sr


REFS, SEEN = {}, {}


def ref(v):
    if v not in REFS:
        p = f"{W}/refs/{v}.wav"; shutil.copyfile(f"{Q}/refs/{v}.wav", p)
        REFS[v] = dict(json.load(open(f"{Q}/refs/refs.json"))[v], path=p, vp=L.identity(L.load(p)))
    return REFS[v]


def rest(v):
    r, seen = ref(v), SEEN.get(v, [])
    if not seen: return r["aro"], r["val"]
    w = min(1, len(seen) / 6)
    return tuple(r[k] + w * max(-0.2, min(0.2, sorted(s[n] for s in seen)[len(seen) // 2] - r[k])) for n, k in enumerate(("aro", "val")))


def cast(phase, j):
    start("cast")
    a, sr = gen({"input": j["text"], "instruct": j["design"], "language": "English", "seed": j["seed"], "max_tokens": 400})
    d = f"{Q}/out/{phase}"; os.makedirs(d, exist_ok=True)
    b = io.BytesIO(); sf.write(b, a, sr, format="FLAC", subtype="PCM_16"); put(f"{d}/{j['id']}.flac", b.getvalue())
    put(f"{d}/{j['id']}.json", json.dumps(dict(L.listen(L.to16(a, sr), [j["text"]], keep=True), text=j["text"])).encode())


def line(j, out, everything=False):
    start("drama"); r = ref(j["voice"])
    cap = int(min(800, (j["exp"] * 2.4 + 3) * 21.5)); takes, audio = [], {}
    while todo := judge.upcoming(j, takes, everything):
        for i in todo:
            t = j["takes"][i]; text = t["text"]
            if t.get("mild") and any(judge.overdone(x, j, r) for x in takes): text = t["mild"]
            elif t.get("brisk") and judge.drawn(j, takes): text = t["brisk"]
            opt = {"max_tokens": cap, "text_chunk_size": 600, **{k2: t[k] for k, k2 in (("temp", "temperature"), ("top_p", "top_p")) if k in t}}
            t0 = time.time()
            try: a, sr = gen({"input": text, "voice_ref": r["path"], "reference_text": r["text"], "seed": t["seed"], "options": opt})
            except Exception as e:
                log("failed", j["id"], e); takes.append({"i": i, "ok": False, "score": -100, "miss": 9, "err": str(e)[:200]})
                if srv.poll() is not None: start("drama")
                continue
            o = L.listen(L.to16(a, sr), j["want"], r["vp"])
            o["capped"] = o["dur"] * 21.5 > cap - 4
            o["score"], o["ok"], o["why"] = judge.score(o, j, r, rest(j["voice"])); o.update(i=i, text=text, wall=round(time.time() - t0, 1))
            takes.append(o); audio[i] = (a, sr)
            if o["ok"] and o["speech"] > 2 and not j.get("hot"):
                f = j.get("feel") or {}
                SEEN.setdefault(j["voice"], []).append((o["aro"] - 0.7 * f.get("a", 0), o["val"] - 0.5 * f.get("v", 0)))
            log(j["id"], i, f"{j['voice']}/{j.get('e', '')} acc={o['acc']} sim={o['sim']} mos={o['mos']} miss={o['miss']} {o['speech']}/{j['exp']}s {o['why'] or 'ok'}")
    for t in sorted((x for x in takes if x["i"] in audio), key=lambda x: (x["ok"], x["score"]), reverse=True)[:None if everything else 2]:
        a, sr = audio[t["i"]]
        if t["speech"] >= 0.15: a = a[int(max(0, t["t0"] - 0.1) * sr):int((t["t1"] + 0.3) * sr)]
        sf.write(f"{out}/{j['id']}.{t['i']}.flac", np.clip(resample_poly(a, 24000, sr), -1, 1), 24000, format="FLAC", subtype="PCM_16")
    return takes


def batch(name):
    B = json.load(open(f"{Q}/batch/{name}.json")); n = len(glob.glob(f"{Q}/done/{name}.*.tar"))
    done = set()
    for f in glob.glob(f"{Q}/done/{name}.*.tar"):
        with tarfile.open(f) as t: done |= {json.loads(l).get("id") for l in t.extractfile(f"{name}/log.jsonl")}
    todo = [j for j in B["lines"] if j["id"] not in done]
    for k in range(0, len(todo), 8):
        if stopped(): return
        with tempfile.TemporaryDirectory() as d:
            with open(f"{d}/log.jsonl", "w") as f:
                f.write(json.dumps({"stats": {"by": ME}, "round": n + 1}) + "\n")
                for j in todo[k:k + 8]:
                    status(phase=name, job=j["id"]); put(f"{Q}/done/{name}.claim", f"{ME} {time.time()}".encode())
                    f.write(json.dumps({"id": j["id"], "takes": line(j, d, B.get("all"))}) + "\n")
            b = io.BytesIO()
            with tarfile.open(fileobj=b, mode="w") as t: t.add(d, name)
            put(f"{Q}/done/{name}.{n}.tar", b.getvalue()); n += 1
    put(f"{Q}/done/{name}.fin", ME.encode())


def stopped(): return os.path.exists(f"{Q}/STOP") or os.path.exists(f"{Q}/STOP{ME}")


def taken(name):
    try: who, ts = open(f"{Q}/done/{name}.claim").read().split(); return who != ME and time.time() - float(ts) < 900
    except Exception: return False


def main():
    for d in ("status", "done", "batch"): os.makedirs(f"{Q}/{d}", exist_ok=True)
    idle = done = 0; failed = set()
    while not stopped():
        work = []
        if os.path.exists(f"{H}/m/qwen.gguf"):
            for pf in sorted(glob.glob(f"{Q}/jobs/*.json")):
                ph = os.path.basename(pf)[:-5]
                work += [((ph, j["id"]), lambda ph=ph, j=j: cast(ph, j)) for j in json.load(open(pf)) if j.get("kind") == "cast" and not os.path.exists(f"{Q}/out/{ph}/{j['id']}.json")]
        for bf in sorted(glob.glob(f"{Q}/batch/*.json")):
            n = os.path.basename(bf)[:-5]
            if not os.path.exists(f"{Q}/done/{n}.fin") and not taken(n): work.append(((n,), lambda n=n: batch(n)))
        work = [w for w in work if w[0] not in failed]
        if not work:
            status(phase="idle", done=done); idle += 10; time.sleep(10)
            if idle > IDLE: break
            continue
        key, run = work[0]; idle = 0; status(phase=key[0])
        try: run(); done += 1
        except Exception:
            traceback.print_exc(); failed.add(key)
            if len(failed) > 6: status(err=traceback.format_exc()[-600:]); halt(); sys.exit(4)
    halt(); status(phase="stopped", done=done)


if __name__ == "__main__": main()
