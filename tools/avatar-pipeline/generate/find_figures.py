"""Find the complete figures in each caricature sheet and save labelled previews.

A figure is a connected blob of non-white pixels (after a small dilation so outlines join up) that is tall
enough to be a character and does not touch the left or right edge (edge blobs are cut-off neighbours).
Writes figures.json (bounding boxes per file) and figures_sheet.jpg for a human to pick the front views.
"""

import json
import logging
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

logging.basicConfig(level=logging.INFO, format="%(message)s")
LOG = logging.getLogger("find_figures")

WHITE_LEVEL = 235
"""A pixel with every channel above this counts as paper."""
DILATE_PX = 4
MIN_HEIGHT_FRACTION = 0.45
"""A blob shorter than this fraction of the image height is a label or a stray mark."""
PREVIEW_PX = 220


def complete_figures(rgb: np.ndarray) -> list[tuple[int, int, int, int]]:
    """Bounding boxes (x0, y0, x1, y1) of tall blobs not touching the side edges, left to right."""
    ink = (rgb < WHITE_LEVEL).any(axis=2)
    joined = ndimage.binary_dilation(ink, iterations=DILATE_PX)
    labels, _count = ndimage.label(joined)
    height, width = ink.shape
    boxes = []
    for region in ndimage.find_objects(labels):
        rows, cols = region
        box = (cols.start, rows.start, cols.stop, rows.stop)
        tall = (rows.stop - rows.start) >= MIN_HEIGHT_FRACTION * height
        inside = cols.start > 0 and cols.stop < width
        if tall and inside:
            boxes.append(box)
    return sorted(boxes)


def main(source_dir: Path, out_dir: Path) -> None:
    """Scan every PNG in source_dir and write figures.json and a labelled preview sheet."""
    found: dict[str, list[tuple[int, int, int, int]]] = {}
    previews: list[Image.Image] = []
    for path in sorted(source_dir.glob("*.png")):
        image = Image.open(path).convert("RGB")
        boxes = complete_figures(np.asarray(image))
        found[path.name] = boxes
        LOG.info("%s: %d complete figures %s", path.name, len(boxes), boxes)
        for index, box in enumerate(boxes):
            crop = image.crop(box)
            crop.thumbnail((PREVIEW_PX, PREVIEW_PX))
            tile = Image.new("RGB", (PREVIEW_PX, PREVIEW_PX + 20), "white")
            tile.paste(crop, (0, 20))
            ImageDraw.Draw(tile).text((2, 2), f"{path.stem[:16]} #{index}", fill="red")
            previews.append(tile)
    (out_dir / "figures.json").write_text(json.dumps(found, indent=1))
    columns = 8
    rows = (len(previews) + columns - 1) // columns
    sheet = Image.new("RGB", (columns * PREVIEW_PX, rows * (PREVIEW_PX + 20)), "white")
    for index, tile in enumerate(previews):
        sheet.paste(tile, ((index % columns) * PREVIEW_PX, (index // columns) * (PREVIEW_PX + 20)))
    sheet.save(out_dir / "figures_sheet.jpg", quality=88)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]))
