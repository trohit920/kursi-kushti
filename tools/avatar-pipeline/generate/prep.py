"""Turn the chosen caricature figures into clean image-to-3D inputs.

Each figure is cropped from its sheet, the paper around it is made transparent by flood-filling near-white
pixels from the border (white clothes stay, because the ink outline closes them off), and the result is
centred on a square canvas. Scarf Anna's striped scarf is recoloured to the game's black and red so it
cannot read as the national flag.
"""

import json
import logging
import sys
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

logging.basicConfig(level=logging.INFO, format="%(message)s")
LOG = logging.getLogger("prep")

PAPER_LEVEL = 225
"""Every channel above this, and connected to the border, is paper."""
CANVAS_PX = 1024
CLOSE_PX = 6
"""Gaps in the ink outline up to about twice this many pixels are bridged before filling the inside."""
FILL_FRACTION = 0.86
SHADOW_BAND_FRACTION = 0.08
"""The drawn ground shadow sits in the bottom of the figure box, below the shoes."""
SHADOW_MIN_LEVEL = 140
SHADOW_MAX_SPREAD = 20
"""Shadow pixels are light and grey: every channel above the level, channels within the spread."""
"""The figure's longer side fills this much of the canvas."""

# Sheet file, figure index from find_figures.py (left to right), game fighter id.
CHOICES = [
    ("Camera_Saheb_v2.png", 0, "camera"),  # concept_03 from the 2026-11-11 redraw
    ("Cyber_Babu.png", 0, "cyber"),
    ("Gavel_Saheb.png", 0, "gavel"),
    ("Lal_Topi_Akhil.png", 0, "akhil"),
    ("Maya_Behen.png", 0, "maya"),
    ("Mitron_Mody.png", 0, "mody"),
    ("Muffler_Kejri.png", 0, "kejri"),
    ("Palti_Babu.png", 0, "palti"),
    ("Scarf_Anna.png", 0, "anna"),
    ("Shaw_Saheb.png", 0, "shaw"),
    ("Tez_Bhaiya.png", 0, "tez"),
    ("Yatra_Rahool.png", 0, "rahool"),
]

SCARF_ID = "anna"
SATURATION_MIN = 0.35
"""Only strongly coloured pixels are stripes; skin is less saturated than the scarf's dyes."""
SCARF_REACH_PX = 14
"""How far sideways from a green stripe an orange pixel can be and still count as scarf."""
DMK_RED = np.array([196, 28, 36], dtype=np.float32)
DMK_BLACK = np.array([28, 24, 26], dtype=np.float32)


def cut_out(rgb: np.ndarray) -> np.ndarray:
    """RGBA whose alpha is the figure's silhouette: ink closed over small outline gaps, then filled."""
    ink = ~(rgb > PAPER_LEVEL).all(axis=2)
    closed = ndimage.binary_closing(ink, iterations=CLOSE_PX)
    silhouette = ndimage.binary_fill_holes(closed)
    alpha = np.where(silhouette, 255, 0).astype(np.uint8)
    return np.dstack([rgb, alpha])


def drop_ground_shadow(rgba: np.ndarray) -> np.ndarray:
    """Make the light-grey ground shadow under the feet transparent; dark shoes and ink stay."""
    out = rgba.copy()
    band_top = int(out.shape[0] * (1 - SHADOW_BAND_FRACTION))
    band = out[band_top:]
    rgb = band[..., :3].astype(np.int16)
    grey = (rgb.min(axis=2) > SHADOW_MIN_LEVEL) & ((rgb.max(axis=2) - rgb.min(axis=2)) < SHADOW_MAX_SPREAD)
    band[..., 3] = np.where(grey, 0, band[..., 3])
    LOG.info("shadow: %d pixels cleared", int(grey.sum()))
    return out


def hue_saturation(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """Hue in degrees and saturation in 0..1 per pixel."""
    image = Image.fromarray(rgb.astype(np.uint8)).convert("HSV")
    hsv = np.asarray(image).astype(np.float32)
    return hsv[..., 0] * 360.0 / 255.0, hsv[..., 1] / 255.0


def recolour_scarf(rgba: np.ndarray) -> np.ndarray:
    """Recolour the scarf: green stripes become black, and orange only next to them becomes red.

    Green appears nowhere else on this figure, so the green stripes locate the scarf; widening that area
    sideways covers the orange stripes between them without reaching the face or hands.
    """
    out = rgba.copy()
    hue, saturation = hue_saturation(out[..., :3])
    strong = (saturation > SATURATION_MIN) & (out[..., 3] > 0)
    green = strong & (hue >= 70) & (hue <= 170)
    scarf = ndimage.binary_dilation(green, structure=np.ones((3, 1 + 2 * SCARF_REACH_PX)), iterations=1)
    orange = strong & (hue >= 10) & (hue <= 50) & scarf
    shade = out[..., :3].astype(np.float32).mean(axis=2, keepdims=True) / 255.0
    out[..., :3] = np.where(orange[..., None], DMK_RED * (0.55 + 0.45 * shade), out[..., :3])
    out[..., :3] = np.where(green[..., None], DMK_BLACK + 40 * shade, out[..., :3])
    LOG.info("scarf: %d orange and %d green pixels recoloured", int(orange.sum()), int(green.sum()))
    return out


def centre_on_canvas(rgba: np.ndarray) -> Image.Image:
    """Scale the figure so its longer side fills FILL_FRACTION of a square transparent canvas."""
    figure = Image.fromarray(rgba, "RGBA")
    scale = FILL_FRACTION * CANVAS_PX / max(figure.size)
    figure = figure.resize((round(figure.width * scale), round(figure.height * scale)), Image.LANCZOS)
    canvas = Image.new("RGBA", (CANVAS_PX, CANVAS_PX), (0, 0, 0, 0))
    canvas.paste(figure, ((CANVAS_PX - figure.width) // 2, (CANVAS_PX - figure.height) // 2), figure)
    return canvas


def main(source_dir: Path, figures_json: Path, out_dir: Path) -> None:
    """Write one <id>.png input per chosen figure."""
    boxes = json.loads(figures_json.read_text())
    out_dir.mkdir(parents=True, exist_ok=True)
    for sheet, index, fighter in CHOICES:
        x0, y0, x1, y1 = boxes[sheet][index]
        rgb = np.asarray(Image.open(source_dir / sheet).convert("RGB"))[y0:y1, x0:x1]
        rgba = drop_ground_shadow(cut_out(rgb))
        if fighter == SCARF_ID:
            rgba = recolour_scarf(rgba)
        centre_on_canvas(rgba).save(out_dir / f"{fighter}.png")
        LOG.info("%s <- %s #%d", fighter, sheet, index)


if __name__ == "__main__":
    main(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]))
