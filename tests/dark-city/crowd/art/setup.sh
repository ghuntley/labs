#!/bin/sh
# Tools the crowd baker needs.
npm i --prefix "${DC_NODE:-/tmp/crowd-node}" meshoptimizer@1.3.0
pip install numpy scipy numba pillow trimesh embreex
