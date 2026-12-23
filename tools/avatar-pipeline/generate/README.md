# Avatar art to 3D model

These scripts turn the commissioned caricature drawings into the raw 3D meshes that `../build-avatar.mjs` then optimises into `public/models/<id>.glb`. The drawings, Python environments, model weights and the Hugging Face token stay in a working folder outside the repo, set by `NETA_ART_ROOT` (default `/mnt/d/poc/neta-art` inside WSL, which is `D:\poc\neta-art` on Windows).

## Steps
1. **Find figures:** `python find_figures.py <drawings-dir> <work-dir>` writes `figures.json` and a labelled preview sheet. Pick each fighter's front view from the sheet.
2. **Prepare inputs:** `python prep.py <drawings-dir> <work-dir>/figures.json <work-dir>/inputs` cuts each chosen figure onto a transparent square and removes the drawn ground shadow. It also recolours Scarf Anna's scarf to black and red, because a striped orange-white-green scarf reads as the national flag. The fighter list lives in `CHOICES`. This step needs numpy, scipy and pillow.
3. **Install SF3D (once, in WSL Ubuntu, which supplies the C++ compiler):** `bash install_wsl.sh`. It clones Stability AI's stable-fast-3d into `$NETA_ART_ROOT/sf3d` first; do that by hand. It installs PyTorch 2.4.1 (CUDA 12.1), SF3D's requirements, and its two compiled parts.
   - pip's temporary files go to WSL's `/tmp`, because Windows antivirus locked them on the D: mount.
   - `gpytoolbox` is pinned to 0.3.3, the first release with a Python 3.12 build.
4. **Accept the model's terms:** accept the SF3D terms at huggingface.co/stabilityai/stable-fast-3d, then put a read token at `$NETA_ART_ROOT/.hf-cache/token/hf_token.txt`. Never commit it.
5. **Generate:** `bash run_sf3d.sh <out-dir> <inputs>/<id>.png ...` writes `<out-dir>/<n>/mesh.glb`.
   - `sf3d_cpu_bake.py` runs SF3D's texture baker on the CPU, because without nvcc the baker is built for CPU only.
   - About 6 GB of GPU memory, under a minute per fighter once the model is loaded.
6. **Check:** `viewer.html` shows meshes from four angles. Serve the folder that contains the repo and open `/<repo-folder>/tools/avatar-pipeline/generate/viewer.html?m=<path>`. It loads three.js from the game's `node_modules`.

## Licence
SF3D is under the Stability AI Community License: free under US$1M annual revenue, worldwide. It requires registering with Stability AI for commercial use and showing "Powered by Stability AI"; see `NOTICE` and the About screen. Hunyuan3D was ruled out because its licence excludes South Korea. TRELLIS was ruled out by GPU memory and its non-commercial rasteriser. SPAR3D was tested and came out flatter on these drawings.
