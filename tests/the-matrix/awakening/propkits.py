"""Scanned props used by act 1, grouped into one texture atlas per kit so each kit costs a single draw call.
Pure data, shared by scansets.py (which paints the atlas) and scanmesh.py (which places the meshes in Blender).

Entry: name -> (poly haven id, cell size in px, triangle budget, options)
  options: sat, gain, tint (hex, recolours keeping detail), mix (how far tint applies), only/skip (regex on node
  or material names), flat (colour for untextured parts), rough (multiplier), yaw (degrees, to face +Z),
  origin ('base' | 'top' | 'back' | 'keep')
"""
KITS = {
    # Room 303 and the electronics of the ops room.
    'kit_tech': (1024, {
        'bag': ('trashbag', 256, 600, dict(gain=1.0)),
        'laptop': ('classic_laptop', 512, 2600, dict(sat=0.3, gain=0.75)),
        'meter': ('retro_multimeter', 256, 1500, dict(sat=0.5)),
        'radio': ('vintage_radio_transceiver', 512, 2000, dict(sat=0.5, only='(transceiver|dial)$')),
        'scope': ('vintage_spacecraft_instrument', 256, 2500, dict(sat=0.4)),
        'case': ('ammo_box', 256, 900, dict(sat=0.4)),
        'reel': ('filmstrip_projector_8mm', 256, 2500, dict(sat=0.4, skip='schuko|cable|connector')),
    }),
    # Neo's apartment.
    'kit_den': (1024, {
        'tv': ('television_02', 512, 1200, dict(sat=0.5)),
        'tv2': ('Television_01', 256, 1000, dict(sat=0.5)),
        'boombox': ('boombox', 256, 1800, dict(sat=0.5)),
        'board': ('circuit_board', 256, 1200, dict(sat=0.6)),
        'tape': ('cassette_player', 256, 700, dict(sat=0.5)),
        'box': ('cardboard_box_01', 256, 500, dict(sat=0.6)),
        'lamp': ('desk_lamp_arm_01', 256, 1600, dict(sat=0.25, gain=0.8)),
        'shelf': ('wooden_bookshelf_worn', 256, 800, dict(sat=0.6, gain=0.8)),
        'crate': ('plastic_crate_02', 256, 1200, dict(sat=0.25, gain=0.6)),
        'notes': ('binder_notebook', 256, 700, dict(sat=0.5, only='closed')),
    }),
    # Room 1313.
    'kit_salon': (1024, {
        'chandelier': ('Chandelier_03', 512, 9000, dict(sat=0.6, gain=0.8, origin='top')),
        'frame': ('fancy_picture_frame_01', 256, 900, dict(sat=0.6, gain=0.7, origin='back')),
        'mirror': ('ornate_mirror_01', 256, 2000, dict(sat=0.6, gain=0.8, origin='back')),
        'clock': ('mantel_clock_01', 256, 1800, dict(sat=0.6)),
        'console': ('ClassicConsole_01', 256, 2000, dict(sat=0.6)),
        'cabinet': ('GothicCabinet_01', 256, 2500, dict(sat=0.6)),
        'candles': ('brass_candleholders', 256, 2500, dict(sat=0.6, only='03$', drop='flame')),
        'vase': ('brass_vase_01', 256, 900, dict(sat=0.6, gain=0.8)),
        'table': ('round_wooden_table_01', 256, 1500, dict(sat=0.5, gain=0.8)),
        'chair': ('GreenChair_01', 256, 2000, dict(sat=0.5, gain=0.8)),
    }),
    # Metacortex.
    'kit_office': (1024, {
        'clock': ('wall_clock', 256, 800, dict(sat=0.5, origin='back')),
        'plant': ('potted_plant_04', 256, 1500, dict(sat=0.7)),
        'supplies': ('stationery_supplies', 256, 800, dict(sat=0.5, only='pencilcup')),
        'stapler': ('vintage_stapler', 256, 500, dict(sat=0.3, skip='_staple[_s]')),
        'clip': ('clipboard', 256, 500, dict(sat=0.5)),
        'pads': ('office_notepads', 256, 300, dict(sat=0.5, only='yellow_pad')),
        'cctv': ('security_camera_01', 256, 900, dict(sat=0.4, origin='back')),
        'wet': ('WetFloorSign_01', 256, 400, dict(sat=0.6)),
    }),
    # Rooftops, streets and the club.
    'kit_street': (1024, {
        'ac': ('exterior_aircon_unit', 512, 1000, dict(sat=0.5, only='rusted')),
        'util': ('utility_box_01', 256, 900, dict(sat=0.4)),
        'util2': ('utility_box_02', 256, 900, dict(sat=0.4)),
        'bin': ('metal_trash_can', 256, 900, dict(sat=0.5, only='rust', skip='lid')),
        'drum': ('barrel_03', 256, 350, dict(sat=0.3, gain=0.7)),
        'tyre': ('old_tyre', 256, 350, dict(sat=0.5)),
        'lamp': ('hanging_industrial_lamp', 256, 900, dict(sat=0.4, origin='top')),
        'wall_lamp': ('industrial_wall_lamp', 256, 800, dict(sat=0.5, origin='back')),
        'flood': ('security_light', 256, 700, dict(sat=0.5, origin='back')),
        'bag': ('trashbag', 256, 450, dict()),
        'jerry': ('metal_jerrycan_green', 256, 600, dict(sat=0.5)),
        'truck': ('hand_truck', 256, 1000, dict(sat=0.4)),
        'gen': ('portable_generator', 256, 1400, dict(sat=0.4, gain=0.8)),
    }),
}


def layout(kit):
    """{name: (x, y, size)} in pixels of the kit's atlas, largest first, on a 128 px grid."""
    S, items = KITS[kit]; G = 128; n = S // G; used = [[False] * n for _ in range(n)]; out = {}
    for name, (_, px, *_r) in sorted(items.items(), key=lambda kv: -kv[1][1]):
        k = px // G
        for j in range(n - k + 1):
            for i in range(n - k + 1):
                if not any(used[j + b][i + a] for a in range(k) for b in range(k)):
                    for a in range(k):
                        for b in range(k): used[j + b][i + a] = True
                    out[name] = (i * G, j * G, px); break
            if name in out: break
        assert name in out, f'{kit}: no room for {name}'
    return out


def materials(pid, opts):
    """Textured materials of a scanned model that survive its filters: [(index, dict(c, n, orm, rough, metal, base))]."""
    import json, os, re, scans
    path = scans.model(pid); j = json.load(open(path)); d = os.path.dirname(path)
    img = lambda t: os.path.join(d, j['images'][j['textures'][t['index']]['source']]['uri']) if t else None
    used = set()
    for nd in j['nodes']:
        if 'mesh' not in nd or not keep(nd.get('name', ''), opts, 'node'): continue
        for p in j['meshes'][nd['mesh']]['primitives']: used.add(p.get('material', 0))
    out = []
    for i, m in enumerate(j.get('materials', [])):
        if i not in used or not keep(m.get('name', ''), opts, 'mat'): continue
        p = m.get('pbrMetallicRoughness', {})
        out.append((i, dict(name=m.get('name', ''), c=img(p.get('baseColorTexture')), n=img(m.get('normalTexture')), orm=img(p.get('metallicRoughnessTexture')),
                            rough=p.get('roughnessFactor', 1), metal=p.get('metallicFactor', 1), base=p.get('baseColorFactor', [1, 1, 1, 1]))))
    return out


def keep(name, opts, kind):
    import re
    if kind == 'node':
        if opts.get('only') and not re.search(opts['only'], name): return False
        return not (opts.get('skip') and re.search(opts['skip'], name))
    return not re.search(opts.get('drop', 'glass'), name)


def cells(kit):
    """{(name, material index): (u0, v0, u1, v1)} in bottom-up UVs. Several materials of one model share its cell."""
    S, items = KITS[kit]; out = {}
    for name, (x, y, px) in layout(kit).items():
        pid, _, _, o = items[name]; mats = materials(pid, o)
        tex = [m for m in mats if m[1]['c']]; flat = [m for m in mats if not m[1]['c']]
        imgs = list(dict.fromkeys(m['c'] for _, m in tex))
        k = 1
        while k * k < len(imgs): k += 1
        sub = px // k
        for mi, m in tex:
            i = imgs.index(m['c']); out[(name, mi)] = (x + (i % k) * sub, y + (i // k) * sub, sub, sub)
        # Untextured parts take a small patch in the corner of the cell.
        for i, (mi, _) in enumerate(flat): out[(name, mi)] = (x + px - 12 - i * 12, y + px - 12, 12, 12)
    return out
