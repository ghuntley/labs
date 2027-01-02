# blender -b --python cast.py
# Converts Microsoft Rocketbox avatars (MIT) and their motion capture into compact glTF.
import bpy, bmesh, sys, os, json, glob, math
import numpy as np
from mathutils import Vector, Matrix, Quaternion

SRC = os.environ.get('COT_SRC', '/tmp/src'); WORK = os.environ.get('COT_WORK', '/tmp/work') + '/cast'
os.makedirs(WORK, exist_ok=True)
cfg = json.load(open(f'{SRC}/cast.json'))
BODY = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'MJaw'] + [f'{s} {b}' for s in 'LR' for b in ('Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0')]
FING = [f'{s} Finger{f}' for s in 'LR' for f in ('0', '01', '02', '1', '11', '12', '2', '21', '22', '3', '31', '32', '4', '41', '42')]
KEEP = {'Bip01 ' + b for b in BODY + FING}
clean = lambda n: n.replace('Bip01 ', '').replace(' ', '_')

def imp(path):
    before = set(bpy.data.objects); acts = set(bpy.data.actions)
    bpy.ops.import_scene.fbx(filepath=path, use_anim=True, ignore_leaf_bones=False)
    return [o for o in bpy.data.objects if o not in before], [a for a in bpy.data.actions if a not in acts]

def load_img(p, n):
    im = bpy.data.images.load(p); im.scale(n, n)
    a = np.empty(n*n*4, np.float32); im.pixels.foreach_get(a); bpy.data.images.remove(im)
    return a.reshape(n, n, 4)

def save_img(a, p):
    h, w, _ = a.shape; im = bpy.data.images.new(os.path.basename(p), w, h, alpha=True)
    im.pixels.foreach_set(a.astype(np.float32).ravel()); im.filepath_raw = p; im.file_format = 'PNG'; im.save()
    return im

def avatar(key, name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    d = glob.glob(f'{SRC}/rb/Assets/Avatars/*/{name}')[0]
    objs, acts = imp(f'{d}/Export/{name}.fbx')
    arm = next(o for o in objs if o.type == 'ARMATURE'); mesh = next(o for o in objs if o.type == 'MESH')
    for o in objs:
        if o.type == 'EMPTY': bpy.data.objects.remove(o)
    arm.animation_data_clear()
    for pb in arm.pose.bones: pb.matrix_basis = Matrix()
    bpy.context.view_layer.update()
    # fold facial bones into head / jaw
    vg = mesh.vertex_groups
    for b in arm.data.bones:
        if b.name in KEEP or b.name not in vg: continue
        p = b.parent
        while p and p.name not in KEEP: p = p.parent
        tgt = vg.get(p.name) or vg.new(name=p.name); src = vg[b.name]
        for v in mesh.data.vertices:
            for g in v.groups:
                if g.group == src.index and g.weight > 0: tgt.add([v.index], g.weight, 'ADD')
        vg.remove(src)
    bpy.context.view_layer.objects.active = arm; bpy.ops.object.mode_set(mode='EDIT')
    for b in list(arm.data.edit_bones):
        if b.name not in KEEP: arm.data.edit_bones.remove(b)
    bpy.ops.object.mode_set(mode='OBJECT')

    me = mesh.data; me.calc_loop_triangles()
    W = mesh.matrix_world
    gname = {g.index: g.name for g in vg}
    def dom(v):
        return gname[max(v.groups, key=lambda g: g.weight).group] if v.groups else ''
    doms = [dom(v) for v in me.vertices]
    N = 1024
    # per-texel region map: 1 = hand, 0.5 = lower leg/foot... store height and hand flag
    hand = np.zeros((N, N), np.float32); hgt = np.zeros((N, N), np.float32); cov = np.zeros((N, N), np.float32)
    uvl = me.uv_layers[0].data
    mats = [m.name for m in me.materials]
    print(key, mats)
    for t in me.loop_triangles:
        if 'body' not in mats[t.material_index]: continue
        uv = np.array([uvl[l].uv[:] for l in t.loops])*N
        isH = np.mean([('Hand' in doms[i] or 'Finger' in doms[i]) for i in t.vertices])
        z = np.mean([(W @ me.vertices[i].co).z for i in t.vertices])
        x0, y0 = np.maximum(np.floor(uv.min(0)).astype(int)-1, 0); x1, y1 = np.minimum(np.ceil(uv.max(0)).astype(int)+1, N-1)
        if x1 < x0 or y1 < y0: continue
        ys, xs = np.mgrid[y0:y1+1, x0:x1+1] + 0.5
        a, b, c = uv
        den = (b[1]-c[1])*(a[0]-c[0]) + (c[0]-b[0])*(a[1]-c[1])
        if abs(den) < 1e-9: continue
        w0 = ((b[1]-c[1])*(xs-c[0]) + (c[0]-b[0])*(ys-c[1]))/den; w1 = ((c[1]-a[1])*(xs-c[0]) + (a[0]-c[0])*(ys-c[1]))/den; w2 = 1-w0-w1
        ins = (w0 > -0.15) & (w1 > -0.15) & (w2 > -0.15)
        hand[y0:y1+1, x0:x1+1][ins] = isH; hgt[y0:y1+1, x0:x1+1][ins] = z; cov[y0:y1+1, x0:x1+1][ins] = 1
    for i, mn in enumerate(mats):
        part = mn.split('_', 1)[1] if '_' in mn else mn
        part = part.split('.')[0]
        cf = sorted(glob.glob(f'{d}/Textures/*_{part}_color*.tga'))
        nf = sorted(glob.glob(f'{d}/Textures/*_{part}_normal*.tga'))
        if not cf:
            print('no tex for', mn); continue
        size = 1024 if part == 'body' else 512 if part == 'head' else 256
        col = load_img(cf[0], size)
        mat = bpy.data.materials.new(part); mat.use_nodes = True
        nt = mat.node_tree; bsdf = nt.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = 0.7
        if part == 'body':
            rgb = col[..., :3]; r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
            lum = rgb @ np.array([0.3, 0.59, 0.11], np.float32)
            skin = ((r > g) & (g > b*0.95) & (r-b > 0.08) & (r > 0.25) & ((r-g) < 0.35)).astype(np.float32)
            keep = (hand > 0.5).astype(np.float32)
            if key in ('eva', 'marine'): keep = np.zeros_like(keep)
            keep = np.maximum(keep, ((hgt < 0.1) & (cov > 0) & (lum < 0.3)).astype(np.float32))  # shoes
            cloth = 1-keep
            # flatten each garment's base tone so one tint reads as a single suit
            def blur(x, k=24):
                c = np.cumsum(np.cumsum(np.pad(x, ((k+1, k), (k+1, k)), mode='edge'), 0), 1)
                return (c[2*k+1:, 2*k+1:]-c[:-2*k-1, 2*k+1:]-c[2*k+1:, :-2*k-1]+c[:-2*k-1, :-2*k-1])/((2*k+1)**2)
            wsum = blur(cloth*cov)+1e-3; base = blur(lum*cloth*cov)/wsum
            det = np.clip(lum/(base+0.04), 0.4, 1.6)
            suit = np.clip(0.55*(0.35+0.65*det)*(0.85+0.3*np.clip(base*2, 0, 1)), 0, 1)
            # seams and a chest band by height
            suit = suit*np.where((hgt < 0.98) & (cov > 0), 0.82, 1.0)
            out = rgb*(1-cloth[..., None]) + suit[..., None]*cloth[..., None]
            col = np.dstack([out, np.ones_like(lum)])
            orm = np.dstack([np.ones_like(lum), 0.55+0.3*cloth, cloth*0.0, np.ones_like(lum)])
            orm[..., 0] = cloth  # occlusion slot carries the tint mask
            oi = save_img(orm[::2, ::2].copy(), f'{WORK}/{key}_body_m.png'); oi.colorspace_settings.name = 'Non-Color'
            tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = oi
            sep = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(tn.outputs[0], sep.inputs[0])
            nt.links.new(sep.outputs[1], bsdf.inputs['Roughness']); nt.links.new(sep.outputs[2], bsdf.inputs['Metallic'])
            grp = bpy.data.node_groups.get('glTF Material Output')
            if not grp:
                grp = bpy.data.node_groups.new('glTF Material Output', 'ShaderNodeTree'); grp.interface.new_socket('Occlusion', in_out='INPUT', socket_type='NodeSocketFloat')
            gn = nt.nodes.new('ShaderNodeGroup'); gn.node_tree = grp; nt.links.new(sep.outputs[0], gn.inputs[0])
        else:
            if part != 'opacity': col[..., 3] = 1
        ci = save_img(col, f'{WORK}/{key}_{part}.png')
        tn = nt.nodes.new('ShaderNodeTexImage'); tn.image = ci; nt.links.new(tn.outputs[0], bsdf.inputs['Base Color'])
        if part == 'opacity': nt.links.new(tn.outputs[1], bsdf.inputs['Alpha'])
        if nf and part in ('body', 'head'):
            ni = save_img(load_img(nf[0], 512 if part == 'body' else 256), f'{WORK}/{key}_{part}_n.png'); ni.colorspace_settings.name = 'Non-Color'
            t2 = nt.nodes.new('ShaderNodeTexImage'); t2.image = ni; nm = nt.nodes.new('ShaderNodeNormalMap')
            nt.links.new(t2.outputs[0], nm.inputs[1]); nt.links.new(nm.outputs[0], bsdf.inputs['Normal'])
        me.materials[i] = mat
    for b in arm.data.bones: b.name = clean(b.name)
    arm.name = 'root'; mesh.name = 'body'
    bpy.ops.export_scene.gltf(filepath=f'{WORK}/{key}.glb', export_format='GLB', export_animations=False, export_yup=True, export_morph=False)

def anims():
    """Sample world-space bone rotations (glTF axes) for every clip."""
    C = Matrix.Rotation(-math.pi/2, 4, 'X')
    names = BODY + FING
    meta = {'bones': [clean('Bip01 '+b) for b in names], 'clips': {}}; blob = []
    off = 0
    for clip, src in cfg['anims'].items():
        bpy.ops.wm.read_factory_settings(use_empty=True)
        f = glob.glob(f'{SRC}/rb/Assets/Animations/*/{src}.max.fbx')[0]
        objs, acts = imp(f)
        arm = next(o for o in objs if o.type == 'ARMATURE')
        act = arm.animation_data.action; f0, f1 = map(int, act.frame_range)
        sc = bpy.context.scene; fps = sc.render.fps / sc.render.fps_base
        loop = clip in ('walk', 'run', 'fwalk', 'frun')
        n = f1-f0
        if not loop: n = min(n, int(fps*7))
        cnt = max(8, int(round(n/fps*(20 if loop else 10))))
        Q = np.zeros((cnt+1, len(names), 4), np.float32); T = np.zeros((cnt+1, 3), np.float32)
        for k in range(cnt+1):
            fr = f0 + n*k/cnt; sc.frame_set(int(fr), subframe=fr-int(fr))
            M = arm.matrix_world
            for i, b in enumerate(names):
                pb = arm.pose.bones.get('Bip01 '+b)
                W = C @ (M @ pb.matrix)
                q = W.to_quaternion().normalized(); Q[k, i] = (q.x, q.y, q.z, q.w)
                if i == 0: T[k] = W.translation
        # remove drift so clips stay in place
        drift = T[-1]-T[0]; speed = float(np.hypot(drift[0], drift[2])/(n/fps))
        ramp = np.linspace(0, 1, cnt+1)[:, None]
        if loop: T[:, [0, 2]] -= ramp*drift[[0, 2]]
        T[:, [0, 2]] -= T[:, [0, 2]].mean(0)
        meta['clips'][clip] = {'n': cnt+1, 'dur': n/fps, 'off': off, 'loop': loop, 'speed': speed}
        arr = np.concatenate([T, Q.reshape(cnt+1, -1)], 1).astype('<f4'); blob.append(arr.tobytes()); off += arr.nbytes
        print('clip', clip, n, fps, round(speed, 2), T[0])
    json.dump(meta, open(f'{WORK}/anims.json', 'w')); open(f'{WORK}/anims.raw', 'wb').write(b''.join(blob))

if __name__ == '__main__':
    which = sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
    for k, n in cfg['cast'].items():
        if not which or k in which: avatar(k, n)
    if not which or 'anims' in which: anims()
