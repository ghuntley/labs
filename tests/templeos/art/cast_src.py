"""Unpack the shared Rocketbox bodies and clips kept in games/inception/assets
(MIT / CC0, see CREDITS.txt) into a work dir for garb.py."""
import zlib, json, struct, sys, os, shutil
import numpy as np
from PIL import Image

SRC = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../games/inception/assets/')
BODIES = {'man1': 'civ0', 'man2': 'civ2', 'man3': 'wfoe2', 'woman1': 'civ5', 'woman2': 'civ1', 'soldier': 'gunner',
          'winter': 'wbram', 'athlete': 'civ4', 'pale': 'mimic'}
CLIPS = 'walk walkF jog jogF run runF sprint idle idleF idle2 idle3 talk work stun sit guard cross heavy slash slash2 throw hit knock die getup jump fall aim shoot gun cast castHold raise float crouch reach shield bash'.split()

def pack(p):
    b = zlib.decompress(open(SRC + p, 'rb').read()); n = struct.unpack('<I', b[4:8])[0]
    return json.loads(b[8:8 + n]), b[8 + n:]

def body(src):
    m, b = pack(f'cast/{src}.bin'); o, l = m['v']; v = np.frombuffer(b, np.uint8, l, o).reshape(-1, 24)
    o, l = m['i']; idx = np.frombuffer(b, np.uint16, l, o)
    pos = v[:, :6].copy().view(np.int16).reshape(-1, 3) / 32767 * m['sc']
    nrm = v[:, 8:11].copy().view(np.int8) / 127
    return m, v, idx, pos, nrm

def normals(out):
    """normal xy and roughness of each body"""
    for k, s in BODIES.items(): shutil.copy(SRC + f'cast/{s}_n.webp', f'{out}/cast_{k}_n.webp')

if __name__ == '__main__':
    W, OUT = sys.argv[1], sys.argv[2]; os.makedirs(W, exist_ok=True); normals(OUT)
    for k, s in BODIES.items():
        m, v, idx, pos, nrm = body(s)
        np.savez(f'{W}/{k}.npz', pos=pos, nrm=nrm, J=np.array(m['J']).reshape(-1, 3), si=v[:, 16:20], sw=v[:, 20:24] / 255, idx=idx[:m['r'][0]].reshape(-1, 3), eye=np.array(m['eye']))
        im = Image.open(SRC + f'cast/{s}.webp'); im = im.convert('RGBA' if im.mode == 'RGBA' else 'RGB')
        if im.width > 512: im = im.resize((512, im.height * 512 // im.width), Image.LANCZOS)
        im.save(f'{OUT}/cast_{k}.webp', quality=80, method=6)
    # keep only the clips this game plays
    m, b = pack('anim.bin'); NB = len(m['bones'])
    q = np.frombuffer(b, np.int16, m['q'][1], m['q'][0]).reshape(-1, NB * 4); h = np.frombuffer(b, np.int16, m['h'][1], m['h'][0]).reshape(-1, 3)
    clips, Q, H, off = {}, [], [], 0
    for c in CLIPS:
        e = dict(m['clips'][c]); Q.append(q[e['o']:e['o'] + e['n']]); H.append(h[e['o']:e['o'] + e['n']]); e['o'] = off; off += e['n']; clips[c] = e
    Q = np.concatenate(Q).ravel(); H = np.concatenate(H).ravel()
    meta = dict(bones=m['bones'], par=m['par'], clips=clips, q=[0, len(Q)], h=[Q.nbytes, len(H)])
    js = json.dumps(meta, separators=(',', ':')).encode(); js += b' ' * ((-len(js)) % 4)
    open(f'{OUT}/anim.bin', 'wb').write(zlib.compress(b'TOS1' + struct.pack('<I', len(js)) + js + Q.tobytes() + H.tobytes(), 9))
    shutil.copy(SRC + 'MIT-rocketbox.txt', f'{OUT}/MIT-rocketbox.txt')
