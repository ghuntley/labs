"""Imports every module of models so that they register themselves."""
import importlib
for mod in ('furniture', 'rooms', 'fittings', 'small', 'hero', 'under', 'held', 'clutter'):
    try: importlib.import_module(mod)
    except ModuleNotFoundError as e:
        if e.name != mod: raise
