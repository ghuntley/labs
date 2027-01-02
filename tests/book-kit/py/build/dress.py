"""Automatic set dressing. Runs the same solver as the runtime (runtime/build/plan.js)."""
import os, json, subprocess, shutil
from .common import KIT, jdump
from . import props

ALIAS = dict(keep_clear='keepClear', auto_paths='autoPaths', mark_clear='markClear', skip_walls='skipWalls')
KEEP = ('id', 'theme', 'themes', 'era', 'role', 'tags', 'mount', 'place', 'size', 'bounds', 'tris', 'tops', 'colliders', 'clearance', 'solid', 'weight', 'hangY', 'manual', 'only', 'lights')


def plan(desc, items=None):
    """-> {'items': [...], 'marks': {...}, 'paths': [...]}"""
    desc = {ALIAS.get(k, k): v for k, v in desc.items()}
    if items is None:
        items = props.catalog()
        if not items: props.fetch(); props._cat.clear(); items = props.catalog()
    slim = {i: {k: e[k] for k in KEEP if k in e} for i, e in items.items()}
    node = shutil.which('node')
    if not node: raise RuntimeError('dressing needs node on PATH')
    r = subprocess.run([node, os.path.join(KIT, 'tools/build/plan.mjs')], input=jdump(dict(desc=desc, items=slim)), capture_output=True, text=True)
    if r.returncode: raise RuntimeError(r.stderr)
    return json.loads(r.stdout)


def furnish(s, room=None, recipe=None, **k):
    """Furnish a Room (or a layout dict) inside scene `s`. Props already placed are respected. Returns the new placements."""
    lay = dict(room.layout() if hasattr(room, 'layout') else room or s.lay)
    for key in ('blocks', 'keepClear', 'keep_clear', 'paths', 'anchors', 'existing', 'avoid'):
        key2 = ALIAS.get(key, key)
        if key in k: lay[key2] = list(lay.get(key2, [])) + list(k.pop(key))
    lay.update({ALIAS.get(a, a): b for a, b in k.items()})
    if recipe is not None: lay['recipe'] = recipe
    lay.setdefault('seed', s.id)
    lay['marks'] = {**lay.get('marks', {}), **{n: m['pos'] for n, m in s.marks.items()}}
    from shapely.geometry import Polygon, Point
    from .arch import _footprint as footprint
    poly = Polygon(footprint(lay.get('footprint', [-3, -3, 3, 3])))
    ex = list(lay.get('existing', [])); grow = poly.buffer(0.1); late = []
    for it in s.insts:
        p = it.pos; mount = it.info.get('mount', 'floor')
        if not grow.contains(Point(p[0], p[2])) or not -0.3 < p[1] - lay.get('y', 0) < lay.get('height', 3) + 0.3: continue
        e = dict(id=it.id, pos=[float(v) for v in p], yaw=it.yaw, scale=it.scale)
        c = it.o.get('clutter', False if it.o.get('dressed') else None)
        if c is not None: e['clutter'] = c
        if mount == 'floor' and abs(p[1] - lay.get('y', 0)) > 0.3: continue
        (late if mount == 'surface' else ex).append(e)
    ex += late
    lay['existing'] = ex
    res = plan(lay)
    out = []
    for it in res['items']:
        out.append(s.put(it['id'], *it['pos'], yaw=it['yaw'], scale=it.get('scale', 1), detail=it.get('detail', 0), dressed=it.get('layer')))
    for p in res.get('paths', []): s.wear_path(p['points'], p['width'], p.get('y', 0))
    s.data.setdefault('dressing', {})[lay['recipe'] if isinstance(lay.get('recipe'), str) else 'custom'] = res.get('marks', {})
    if not s.lay: s.lay = {a: b for a, b in lay.items() if a not in ('existing',)}
    return out
