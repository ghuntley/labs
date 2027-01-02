"""Builds games/shrek/assets/anim/clips.bin from three freely licensed motion libraries.
   python3 tests/shrek/anim/build.py /tmp/mocap [--sheet out.png]
Format: zlib('SHA1' | u32 json length | json | int16 rotations | int16 hips | uint8 grip), delta coded per channel."""
import sys, os, json, struct, zlib
import numpy as np
from scipy.spatial.transform import Rotation as Rot
from scipy.ndimage import gaussian_filter1d, uniform_filter1d
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sources import *

cache = sys.argv[1] if len(sys.argv) > 1 else '/tmp/mocap'
U1, U2 = Ual(f'{cache}/UAL1_Standard.glb'), Ual(f'{cache}/UAL2_Standard.glb')
RB, FF = Rocket(f'{cache}/npz'), Freeflow()
out = {}


def put(name, c, loop=False, hit=None, v=None, grip=None):
    if grip is not None: c.grip = np.full((len(c), 4), float(grip))
    m = {'d': round(float(c.dur), 4), 'l': int(loop)}
    if hit is not None: m['h'] = round(float(hit), 3)
    if v is not None: m['v'] = round(float(v), 3)
    out[name] = (c, m)


def shift(c, d):
    d = np.asarray(d, float)
    return Clip(c.W, c.root - d, {k: p - d for k, p in c.P.items()}, c.fps, c.grip)


def activity(c):
    pts = np.stack([c.P[b] - c.P['hips'] for b in ('handL', 'handR', 'head')], 1)
    return np.r_[0, np.linalg.norm(np.diff(pts, axis=0), axis=2).sum(1)] * c.fps


def busiest(c, sec, calm=False):
    n = int(sec * c.fps)
    if len(c) <= n + 2: return c
    a = uniform_filter1d(activity(c), n, mode='constant')
    a[:n // 2] = np.inf if calm else -1; a[len(c) - n // 2 - 1:] = np.inf if calm else -1
    i = int(np.argmin(a) if calm else np.argmax(a)) - n // 2
    return c.cut(max(0, i), max(0, i) + n)


def attend(c, most=.3):
    """Keep a speaker's attention on the listener."""
    W = dict(c.W)
    f = W['head'] @ [0, 0, 1.]; y = np.arctan2(f[:, 0], f[:, 2])
    fix = most * np.tanh((y - np.median(y)) / most) - y
    W['neck'] = Rot.from_euler('y', fix[:, None] * .5).as_matrix() @ W['neck']
    W['head'] = Rot.from_euler('y', fix[:, None]).as_matrix() @ W['head']
    f = W['head'] @ [0, 0, 1.]; p = np.arcsin(np.clip(f[:, 1], -1, 1))
    side = norm(np.stack([f[:, 2], 0 * p, -f[:, 0]], 1))
    lift = (p - .22 * np.tanh((p - np.median(p) * .6) / .22))[:, None] * side
    W['neck'] = Rot.from_rotvec(lift * .5).as_matrix() @ W['neck']
    W['head'] = Rot.from_rotvec(lift).as_matrix() @ W['head']
    return Clip(W, c.root, c.P, c.fps, c.grip)


def centre(c, keep=.4, face=True):
    if face: c = c.yaw(-c.facing())
    m = c.root.mean(0) * [1, 0, 1]
    c = shift(c, m); c.root = c.root * [keep, 1, keep]
    return c


# ------------------------------------------------------------------ Rocketbox
def cycle(c):
    """Start every gait where the left foot is furthest forward."""
    n = len(c) - 1; i = int(np.argmax((c.P['footL'] - c.P['hips'])[:n, 2]))
    idx = (np.arange(n + 1) + i) % n
    return c.map(lambda v: v[idx])


def gait(name, src):
    c = RB.clip(src); d = c.root[-1] - c.root[0]
    c = c.yaw(-np.arctan2(d[0], d[2])); d = c.root[-1] - c.root[0]
    t = np.linspace(0, 1, len(c))[:, None]
    c = shift(c, (c.root[0] + t * d) * [1, 0, 1])
    put(name, cycle(c), True, v=np.linalg.norm(d[[0, 2]]) / c.dur)


def talk(name, src, sec=9, fps=10, calm=False, look=True, keep=.4):
    c = centre(busiest(RB.clip(src), sec, calm), keep)
    if look: c = attend(c)
    put(name, c.rate(fps).loop(int(fps)), True)


def once(name, src, t0=0, t1=None, fps=15, keep=.4):
    put(name, centre(RB.clip(src).sec(t0, t1), keep).rate(fps))


for n, s in {'walk': 'm_walk_fast_01', 'stroll': 'm_walk_neutral_01', 'trudge': 'm_walk_slow_01', 'strut': 'm_walk_cool_01', 'swagger': 'm_walk_cool_02',
             'funny': 'm_walk_funny_01', 'funny2': 'm_walk_funny_02', 'reel': 'm_walk_drunk', 'limp': 'm_walk_bruised',
             'jog': 'm_run_slow_01', 'run': 'm_run_neutral', 'sprint': 'm_run_fast_01', 'scamper': 'm_run_funny_02',
             'walkF': 'f_walk_fast_01', 'strollF': 'f_walk_neutral_01', 'strutF': 'f_walk_self-assured', 'jogF': 'f_run_slow_01', 'runF': 'f_run_neutral',
             'sprintF': 'f_run_fast_01', 'scamperF': 'f_run_funny_01'}.items(): gait(n, s)

for n, s in {'idle': 'm_idle_neutral_01', 'idle2': 'm_idle_neutral_02', 'idle3': 'm_idle_neutral_03', 'idleF': 'f_idle_neutral_01', 'idle2F': 'f_idle_neutral_02',
             'listen': 'm_gestic_listen_neutral_01', 'listenF': 'f_gestic_listen_neutral_01', 'wait': 'm_idle_waiting_01', 'waitF': 'f_idle_waiting_01'}.items(): talk(n, s, 8, 8, calm=True)
for n, s in {'say': 'm_gestic_talk_neutral_01', 'say2': 'm_gestic_talk_neutral_02', 'sayCalm': 'm_gestic_talk_relaxed_01', 'sayAngry': 'm_gestic_talk_angry_01',
             'sayAngry2': 'm_gestic_talk_angry_02', 'saySad': 'm_gestic_talk_sad_01', 'sayExcited': 'm_gestic_talk_excited_01', 'sayExcited2': 'm_gestic_talk_excited_02',
             'sayNervous': 'm_gestic_talk_nervous_01', 'sayProud': 'm_gestic_talk_self_assured_01', 'sayCool': 'm_gestic_talk_cool', 'host': 'm_moderate_01', 'host2': 'm_moderate_02',
             'sayF': 'f_gestic_talk_neutral_01', 'say2F': 'f_gestic_talk_neutral_02', 'sayCalmF': 'f_gestic_talk_relaxed_01', 'sayAngryF': 'f_gestic_talk_angry_01',
             'saySadF': 'f_gestic_talk_sad_01', 'sayExcitedF': 'f_gestic_talk_excited_01', 'sayNervousF': 'f_gestic_talk_nervous_01', 'sayProudF': 'f_gestic_talk_self-assured_01',
             'seethe': 'm_idle_angry_01', 'fret': 'm_idle_nervous_01', 'mourn': 'm_gestic_listen_sad_01', 'glare': 'm_gestic_listen_angry_01',
             'laugh': 'm_gestic_laugh_loud', 'laughBig': 'm_gestic_laugh_extreme', 'chuckle': 'm_gestic_laugh_low', 'laughF': 'f_gestic_laugh_loud',
             'think': 'm_gestic_thoughtful_01', 'thinkF': 'f_gestic_thoughtful_01', 'present': 'm_gestic_presentation_right_01',
             'sit': 'm_sit_chair_idle_neutral_01', 'lounge': 'm_sit_chair_idle_relaxed_01', 'sitF': 'f_sit_chair_idle_neutral_01',
             'table': 'm_sit_table_idle_neutral_01', 'tableF': 'f_sit_table_idle_neutral_01', 'read': 'm_documents_idle', 'mug': 'm_drink_idle'}.items(): talk(n, s, 7, 10)
for n, s in {'dizzy': 'm_idle_drunk_01', 'work': 'm_work_mid', 'bench': 'm_work_table', 'hunker': 'm_crouch_idle', 'eavesdrop': 'm_listen_door',
             'clap': 'm_claphands_01', 'cheer': 'm_cheer_01', 'cheer2': 'm_cheer_04', 'cheerF': 'f_cheer_01', 'trolley': 'm_trolley_idle'}.items(): talk(n, s, 5, 12, look=False)
for n, s in {'danceA': 'm_dancing_silly', 'danceB': 'm_dancing_cool', 'danceC': 'm_dancing_aggressive', 'danceD': 'm_dancing_neutral',
             'danceAF': 'f_dancing_silly', 'danceBF': 'f_dancing_affective', 'danceDF': 'f_dancing_neutral'}.items(): talk(n, s, 7, 15, look=False, keep=.6)
for n, s in {'shrug': 'm_gestic_shrug_01', 'shrugF': 'f_gestic_shrug_01', 'cough': 'm_idle_cough_01', 'wave': 'm_wave_01',
             'cheerOnce': 'm_cheer_03', 'cheerOnceF': 'f_cheer_03', 'look': 'm_idle_look_around_01', 'invite': 'm_invite_sit', 'sitSay': 'm_sit_chair_gestic_shrug_01',
             'tableSay': 'm_sit_table_gestic_shrug_01'}.items(): once(n, s)
once('dust', 'm_idle_dust_01', .5, 4.5); once('scratch', 'm_idle_scratch_head_01', .5, 4); once('shake', 'm_idle_shake_arms_01', .3, 3.2)
once('stretch', 'm_idle_stretch_arms_01', .6, 5.6); once('hair', 'f_idle_touch_hair_01', .5, 4); once('yawn', 'm_idle_yawn_01', 1.2, 6.5)
c = RB.clip('m_run_stop'); put('skid', shift(c, c.root * [1, 0, 1]).rate(20))


# ------------------------------------------------------------------ Quaternius
def lib(src): return (U1 if src in U1.anims else U2).clip(src)


def contact(c, limb, lim=None):
    rel = c.P[limb] - c.P['hips']; vel = np.linalg.norm(np.gradient(rel, axis=0), axis=1)
    lim = lim or len(c); pk = int(np.argmax(vel[:lim]))
    return min(len(c) - 1, pk + 1) / c.fps


def inplace(c, keep=.3, anchor=0):
    r = c.root.copy(); r[:, [0, 2]] = (r[:, [0, 2]] - r[anchor, [0, 2]]) * keep
    return Clip(c.W, r, c.P, c.fps, c.grip)


def ual(name, src, t0=0, t1=None, loop=False, limb=None, hit=None, then=None, keep=1, fps=30, grip=None, mirror=False, mid=False):
    c = lib(src); lim = len(c)
    if then: c = c.then(lib(then))
    c = c.sec(t0, t1)
    if mirror: c = c.mirror(); limb = limb and swap(limb)
    if limb and hit is None: hit = contact(c, limb, lim)
    if mid: c = shift(c, c.root.mean(0) * [1, 0, 1])
    if keep != 1: c = inplace(c, keep)
    if fps != 30: c = c.rate(fps)
    put(name, c, loop, hit, grip=grip)


def ugait(name, src, grip=None):
    c = lib(src); sp = []
    for s in 'LR':
        f = c.P['foot' + s]; v = np.gradient(f[:, 2]) * c.fps; low = f[:, 1] < f[:, 1].min() + .04
        sp.append(-np.median(v[low]))
    put(name, cycle(shift(c, c.root.mean(0) * [1, 0, 1])), True, v=np.mean(sp), grip=grip)


ugait('sneak', 'Crouch_Fwd_Loop', .4); ugait('formal', 'Walk_Formal_Loop', .3); ugait('carryWalk', 'Walk_Carry_Loop', .6)
ugait('lurch', 'Zombie_Walk_Fwd_Loop', .5); ugait('dash', 'Sprint_Loop', .7); out['dash'][1]['v'] = 7.5
L = dict(loop=True, fps=15)
ual('ready', 'Idle_Loop', **L); ual('crouch', 'Crouch_Idle_Loop', grip=.4, mid=True, **L); ual('danceU', 'Dance_Loop', loop=True, fps=20)
ual('swordIdle', 'Sword_Idle', **L); ual('shieldIdle', 'Idle_Shield_Loop', **L); ual('torch', 'Idle_Torch_Loop', **L); ual('lantern', 'Idle_Lantern_Loop', **L)
ual('fold', 'Idle_FoldArms_Loop', **L); ual('no', 'Idle_No_Loop', **L); ual('rail', 'Idle_Rail_Loop', mid=True, **L); ual('lurchIdle', 'Zombie_Idle_Loop', **L)
ual('push', 'Push_Loop', mid=True, **L); ual('drive', 'Driving_Loop', mid=True, **L); ual('sitU', 'Sitting_Idle_Loop', mid=True, **L); ual('sitTalk', 'Sitting_Talking_Loop', mid=True, **L)
ual('kneel', 'Fixing_Kneeling', **L); ual('chopLoop', 'TreeChopping_Loop', loop=True, fps=24); ual('castHold', 'Spell_Simple_Idle_Loop', **L)
ual('air', 'Jump_Loop', **L); ual('airNinja', 'NinjaJump_Idle_Loop', **L); ual('slide', 'Slide_Loop', **L)
ual('swim', 'Swim_Fwd_Loop', loop=True, fps=20); ual('tread', 'Swim_Idle_Loop', **L); ual('aim', 'Pistol_Idle_Loop', **L)
ual('jump', 'Jump_Start', .1, .8); ual('jumpNinja', 'NinjaJump_Start', .05, .7); ual('land', 'Jump_Land', 0, .7); ual('landNinja', 'NinjaJump_Land', 0, .9)
ual('roll', 'Roll', .05, 1.2); ual('fallDown', 'Death01', .25, 2.2, keep=.5, fps=24); ual('knock', 'Hit_Knockback', keep=.6); ual('getup', 'LayToIdle', keep=.6, fps=24)
ual('hitA', 'Hit_Chest'); ual('hitB', 'Hit_Head'); ual('stagger', 'Idle_Shield_Break')
ual('sitDown', 'Sitting_Enter', fps=20); ual('standUp', 'Sitting_Exit', fps=20)
for n in ('sitDown', 'standUp'):
    c, m = out[n]; out[n] = (shift(c, np.array([0, 0, c.root[-1 if n == 'sitDown' else 0, 2]])), m)
ual('use', 'Interact', .1, 1.5, hit=.5, fps=20); ual('take', 'PickUp_Table', hit=.4); ual('open', 'Chest_Open', hit=.6, fps=20)
ual('eat', 'Consume', fps=20); ual('harvest', 'Farm_Harvest', fps=20); ual('plant', 'Farm_PlantSeed', fps=20); ual('call', 'Idle_Rail_Call', fps=15, mid=True)
ual('jab', 'Punch_Jab', .08, .7, hit=.14); ual('cross', 'Punch_Cross', .08, .85, hit=.2); ual('hook', 'Melee_Hook', then='Melee_Hook_Rec', hit=.3)
ual('throw', 'OverhandThrow', .05, 1.1, hit=.3); ual('cast', 'Spell_Simple_Shoot', hit=.1)
ual('cutA', 'Sword_Regular_A', then='Sword_Regular_A_Rec', hit=.26, keep=.2); ual('cutB', 'Sword_Regular_B', then='Sword_Regular_B_Rec', hit=.25, keep=.2)
ual('cutC', 'Sword_Regular_C', .4, 1.5, hit=.3, keep=.08); ual('chop', 'Sword_Attack', .1, .85, hit=.32, keep=.4)
ual('thrust', 'Sword_Dash_RM', 0, 1.2, hit=.3, keep=.06); ual('bash', 'Shield_OneShot', limb='handL'); ual('charge', 'Shield_Dash_RM', 0, 1.0, hit=.3, keep=.15)
ual('parry', 'Sword_Block', 0, 1.0, hit=.2); ual('claw', 'Zombie_Scratch', .2, 1.5, hit=.42); ual('shoot', 'Pistol_Shoot', hit=.05)

# ------------------------------------------------------------------ ACCAD
for n, s in {'jabR': 'jabR', 'hookR': 'hookR', 'uppercut': 'uppercut', 'backfist': 'backfist', 'bodyBlow': 'bodyBlow', 'kick': 'frontKick', 'pushKick': 'pushKick',
             'roundhouse': 'roundhouseR', 'lowKick': 'lowRound', 'sideKick': 'sideKickR', 'spinKick': 'spinKick', 'crescent': 'crescent', 'axeKick': 'axeKick',
             'doubleKick': 'highKick', 'capoeira': 'capoeira', 'block': 'block', 'duck': 'duck', 'taunt': 'taunt', 'victory': 'victory'}.items():
    c, h = FF.clip(s)
    if n in ('taunt', 'victory'): c = c.rate(20)
    put(n, c, hit=h)
put('stance', FF.clip('stance')[0].rate(20), True)


# ------------------------------------------------------------------ write
def save(path):
    qs, hs, gs, meta, off = [], [], [], {}, 0
    for n, (c, m) in out.items():
        q = c.local()
        for f in range(1, len(q)): q[f][(q[f] * q[f - 1]).sum(1) < 0] *= -1
        meta[n] = {'o': off, 'n': len(q), **m}; off += len(q)
        qs.append(q); hs.append(c.root); gs.append(c.grip)
    delta = lambda a: np.diff(a.astype(np.int32), axis=0, prepend=0).astype('<i2').T.tobytes()
    q = np.round(np.concatenate(qs).reshape(off, -1) * 8192)
    h = np.round(np.concatenate(hs) * 4096)
    g = np.round(np.clip(np.concatenate(gs), 0, 1) * 255).astype('u1')
    j = json.dumps({'bones': BONES, 'frames': off, 'clips': meta}, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, 'wb').write(zlib.compress(b'SHA1' + struct.pack('<I', len(j)) + j + delta(q) + delta(h) + g.tobytes(), 9))
    print(len(meta), 'clips', off, 'frames', os.path.getsize(path) // 1024, 'K')


def sheet(path, names):
    from PIL import Image, ImageDraw
    S, N = 110, 6; cols = 3
    im = Image.new('RGB', (cols * N * S, -(-len(names) // cols) * S), 'white'); d = ImageDraw.Draw(im)
    V = Rot.from_euler('yx', [-35, 12], degrees=True).as_matrix()
    for k, n in enumerate(names):
        c, m = out[n]; P = fk(c.W, c.root); ox, oy = (k % cols) * N * S, (k // cols) * S
        for i in range(N):
            f = int(i * (len(c) - 1) / (N - 1)) if 'h' not in m or i != 2 else int(m['h'] * c.fps)
            pr = lambda p: (lambda q: (ox + i * S + S / 2 + q[0] * 42, oy + S - 10 - q[1] * 42))(V @ p)
            d.line([pr(np.array([0, 0, 0.])), pr(np.array([0, 0, .6]))], fill='green', width=2)
            for b in BONES[1:]:
                a = 'neck' if b.startswith('clav') else PAR[b]
                d.line([pr(P[a][f]), pr(P[b][f])], fill='blue' if b.endswith('L') else 'red' if b.endswith('R') else 'black', width=2)
            h = P['head'][f] + c.W['head'][f] @ [0, .1, 0]; x, y = pr(h); d.ellipse([x - 5, y - 5, x + 5, y + 5], outline='black')
            d.line([(x, y), pr(h + c.W['head'][f] @ [0, 0, .25])], fill='orange', width=2)
        d.text((ox + 2, oy + 2), f"{n} {m}", fill='black')
    im.save(path)


if __name__ == '__main__':
    save(f'{REPO}/games/shrek/assets/anim/clips.bin')
    for n, (c, m) in out.items(): print(n, m, c.root.mean(0).round(2))
    if '--sheet' in sys.argv:
        base = sys.argv[sys.argv.index('--sheet') + 1]; names = list(out)
        for i in range(0, len(names), 36): sheet(f'{base}{i // 36}.png', names[i:i + 36])
