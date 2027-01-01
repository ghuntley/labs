#!/bin/sh
# Rebuilds engine/freeflow.wasm from this crate.
# Needs Rust with the wasm32 target: rustup target add wasm32-unknown-unknown
set -eu
cd "$(dirname "$0")"
out="${CARGO_TARGET_DIR:-${TMPDIR:-/tmp}/freeflow-target}"
CARGO_TARGET_DIR="$out" cargo build --release --target wasm32-unknown-unknown
cp "$out/wasm32-unknown-unknown/release/freeflow.wasm" ../freeflow.wasm
chmod 644 ../freeflow.wasm
rm -f Cargo.lock
if command -v node >/dev/null; then node consts.mjs; fi
ls -l ../freeflow.wasm
