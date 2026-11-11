#!/usr/bin/env bash
# Builds the SF3D environment inside WSL, with the venv and every cache on D: (mounted at /mnt/d).
set -euo pipefail
ROOT="${NETA_ART_ROOT:-/mnt/d/poc/neta-art}"  # working folder for art, envs and caches (outside the repo)
export PIP_CACHE_DIR="$ROOT/.pip-cache"
export TMPDIR=/tmp/neta-art-pip  # WSL-native: Windows antivirus locks temp files on /mnt/d mid-download
mkdir -p "$TMPDIR"
trap 'rm -rf "$TMPDIR"' EXIT
[ -x "$ROOT/.venv-wsl/bin/python" ] || python3 -m venv "$ROOT/.venv-wsl"
PY="$ROOT/.venv-wsl/bin/python"
"$PY" -m pip install -q --upgrade pip==24.3.1 setuptools==75.6.0 wheel==0.45.1
"$PY" -m pip install -q torch==2.4.1 torchvision==0.19.1 --index-url https://download.pytorch.org/whl/cu121
cd "$ROOT/sf3d"  # requirements.txt names its parts by relative path
grep -v -e "^./" -e "^gpytoolbox" requirements.txt > "$TMPDIR/req-remote.txt"  # local parts need torch, built below
echo "gpytoolbox==0.3.3" >> "$TMPDIR/req-remote.txt"  # 0.2.0 has no Python 3.12 wheel
"$PY" -m pip install -q -r "$TMPDIR/req-remote.txt"
"$PY" -m pip install -q --no-build-isolation "$ROOT/sf3d/texture_baker/" "$ROOT/sf3d/uv_unwrapper/"
"$PY" -c "import torch, texture_baker, uv_unwrapper; print('torch', torch.__version__, 'cuda', torch.cuda.is_available(), torch.cuda.get_device_name(0))"
echo INSTALL_DONE
