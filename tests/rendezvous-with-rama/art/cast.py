# python3 cast.py <outdir> : repacks the locomotion clips already prepared for games/inception,
# with the joints the pressure suit in suit.py was modelled around. Figures come from roster.py.
import sys, os, json, struct, zlib, shutil
import numpy as np

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/inception/assets/')
out = os.path.join(sys.argv[1], 'cast'); os.makedirs(out, exist_ok=True)

def load(p):
    b = zlib.decompress(open(p, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]; m = json.loads(b[8:8 + n])
    return m, lambda t, r: np.frombuffer(b, dtype=t, count=r[1], offset=8 + n + r[0])
def save(p, meta, arrays):
    off = 0; blobs = []
    for k, a in arrays.items():
        a = np.ascontiguousarray(a); bb = a.tobytes(); meta[k] = [off, a.size]; pad = (-len(bb)) % 4; blobs.append(bb + b'\0' * pad); off += len(bb) + pad
    h = json.dumps(meta, separators=(',', ':')).encode(); h += b' ' * ((-len(h)) % 4)
    c = zlib.compressobj(9, zlib.DEFLATED, -15); open(p, 'wb').write(c.compress(b'RMA1' + struct.pack('<I', len(h)) + h + b''.join(blobs)) + c.flush())

am, g = load(SRC + 'anim.bin'); B = am['bones']; NB = len(B)
q = g('<i2', am['q']).reshape(-1, NB * 4); h = g('<i2', am['h']).reshape(-1, 3)
keep = ['walk', 'walkF', 'jog', 'jogF', 'run', 'runF', 'idle', 'idleF', 'idle2', 'idle3', 'talk', 'work', 'sit', 'fall', 'float', 'crouch', 'reach', 'jump', 'land', 'slide', 'raise', 'throw', 'castHold']
clips = {}; Q = []; H = []; o = 0
for k in keep:
    c = dict(am['clips'][k]); Q.append(q[c['o']:c['o'] + c['n']]); H.append(h[c['o']:c['o'] + c['n']]); c['o'] = o; o += c['n']; clips[k] = c
save(os.path.join(out, 'anim.bin'), {'bones': B, 'par': am['par'], 'clips': clips, 'suitJ': load(SRC + 'cast/wvale.bin')[0]['J']}, {'q': np.concatenate(Q).ravel(), 'h': np.concatenate(H).ravel()})

shutil.copy(SRC + 'MIT-rocketbox.txt', os.path.join(out, '..', 'MIT-rocketbox.txt'))
