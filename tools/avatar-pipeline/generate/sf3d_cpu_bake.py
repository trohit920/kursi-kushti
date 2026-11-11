"""Run SF3D's run.py with its texture baker on the CPU.

texture_baker was built without nvcc (no CUDA toolkit in WSL), so its kernels exist only for the CPU,
while SF3D passes GPU tensors. This wrapper moves the baker's inputs to the CPU in float32 and returns
results on the caller's device; everything else in SF3D still runs on the GPU. Arguments pass through
to run.py unchanged.
"""

import runpy
import sys

import torch
from texture_baker import TextureBaker

_original_rasterize = TextureBaker.rasterize
_original_interpolate = TextureBaker.interpolate


def _rasterize_on_cpu(self: TextureBaker, uv: torch.Tensor, face_indices: torch.Tensor, resolution: int) -> torch.Tensor:
    """Rasterize on the CPU, returning on uv's device."""
    result = _original_rasterize(self, uv.float().cpu(), face_indices.cpu(), resolution)
    return result.to(uv.device)


def _interpolate_on_cpu(
    self: TextureBaker, attr: torch.Tensor, rast: torch.Tensor, face_indices: torch.Tensor
) -> torch.Tensor:
    """Interpolate on the CPU, returning on attr's device."""
    result = _original_interpolate(self, attr.float().cpu(), rast.float().cpu(), face_indices.cpu())
    return result.to(attr.device)


TextureBaker.rasterize = _rasterize_on_cpu
TextureBaker.interpolate = _interpolate_on_cpu

if __name__ == "__main__":
    sys.path.insert(0, ".")  # run.py imports the sf3d package from its own folder (the cwd)
    sys.argv = ["run.py", *sys.argv[1:]]
    runpy.run_path("run.py", run_name="__main__")
