"""Props of the early sets and chapters. blender -b --python build_props.py -- early"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early'))
from propkit import *
from furn import *
import importlib.util

_spec = importlib.util.spec_from_file_location('early_models', os.path.join(os.path.dirname(os.path.abspath(__file__)), '../own/early/models.py'))
_src = open(_spec.origin).read(); _ns = {}
exec(_src[_src.index('MODELS = {'):_src.index('}\n', _src.index('MODELS = {')) + 1], _ns)
for _n in _ns['MODELS']:
    prop(lambda m, n=_n: (scan(m, n), None)[1], name=_n)
