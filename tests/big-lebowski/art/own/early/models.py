"""Poly Haven (CC0) models used in the early sets. /tmp/bl/env/bin/python own/early/models.py"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
import extkit

MODELS = {
    'early_lounge': ('mid_century_lounge_chair', 3000),
    'early_leatherchair': ('modern_arm_chair_01', 1800),
    'early_chesterfield': ('sofa_02', 3500),
    'early_couch': ('sofa_03', 3500),
    'early_crt': ('television_02', 900),
    'early_pillows': ('throw_pillows_01', 900),
    'early_boombox': ('boombox', 1200),
    'early_walkman': ('portable_cassette_player', 500),
    'early_stove': ('electric_stove', 1200),
    'early_darts': ('dartboard', 600),
    'early_box': ('cardboard_box_01', 300),
    'early_trashbag': ('trashbag', 600),
    'early_crate': ('plastic_crate_01', 900),
    'early_horse': ('horse_statue_01', 2500),
    'early_lion': ('lion_head', 2000),
    'early_chand': ('Chandelier_03', 4000),
    'early_lantern': ('lantern_chandelier_01', 2000),
    'early_mantelclock': ('mantel_clock_01', 800),
    'early_halltable': ('gallinera_table', 1500),
    'early_hallchair': ('gallinera_chair', 1500),
    'early_hanglamp': ('hanging_industrial_lamp', 700),
    'early_indtable': ('industrial_coffee_table', 600),
    'early_ladder': ('wooden_ladder', 600),
    'early_rack': ('worn_metal_rack', 1200),
    'early_cart': ('industrial_storage_cart', 1500),
    'early_spray': ('spray_paint_bottles', 800),
    'early_barrel': ('barrel_03', 600),
    'early_wetsign': ('WetFloorSign_01', 400),
    'early_boulder': ('namaqualand_boulder_02', 1500),
    'early_boulder2': ('namaqualand_boulder_05', 1200),
    'early_rocks': ('namaqualand_rocks_01', 1000),
    'early_trashcan': ('metal_trash_can', 900),
    'early_monobloc': ('plastic_monobloc_chair_01', 900),
    'early_gnome': ('garden_gnome', 900),
    'early_barrier': ('concrete_road_barrier', 500),
    'early_ottoman': ('Ottoman_01', 700),
}


def strip_keys():
    """Some downloads carry shape keys, which stop the importer decimating them."""
    import json, glob
    for a, *_ in MODELS.values():
        for f in glob.glob(f'{extkit.SRC}/phm/{a}/*.gltf'):
            J = json.load(open(f)); hit = False
            for me in J.get('meshes', []):
                me.pop('weights', None)
                for pr in me['primitives']:
                    if pr.pop('targets', None): hit = True
            for k in ('animations', 'skins'):
                if J.pop(k, None): hit = True
            for n in J.get('nodes', []): n.pop('skin', None); n.pop('weights', None)
            if hit: json.dump(J, open(f, 'w'))


if __name__ == '__main__':
    run = extkit.subprocess.run
    def hook(*a, **k): strip_keys(); return run(*a, **k)
    extkit.subprocess.run = hook
    extkit.models('early', MODELS, cell=256)
