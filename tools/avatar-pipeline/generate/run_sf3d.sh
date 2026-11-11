#!/usr/bin/env bash
# Runs SF3D on prepared inputs. Usage: run_sf3d.sh <out-dir> <image.png> [image.png ...]
# Model, token and background-removal weights all stay on D: (mounted at /mnt/d).
set -euo pipefail
ROOT="${NETA_ART_ROOT:-/mnt/d/poc/neta-art}"  # working folder for art, envs and caches (outside the repo)
export HF_HOME="$ROOT/.hf-cache"
export HF_TOKEN_PATH="$ROOT/.hf-cache/token/hf_token.txt"
export U2NET_HOME="$ROOT/.u2net"
OUT="$1"; shift
cd "$ROOT/sf3d"
"$ROOT/.venv-wsl/bin/python" "$(dirname "$(readlink -f "$0")")/sf3d_cpu_bake.py" "$@" --output-dir "$OUT" --texture-resolution 1024 --remesh_option triangle --target_vertex_count 12000
