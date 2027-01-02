"""The animation library is built by anim/build.py. See that file for the steps."""
import os, runpy, sys
d = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'anim')
sys.path.insert(0, d); sys.argv = [os.path.join(d, 'build.py')]
runpy.run_path(sys.argv[0], run_name='__main__')
