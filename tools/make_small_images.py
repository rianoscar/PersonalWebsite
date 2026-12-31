"""Make the smaller copies of the project images that cards and thumbnails use.

Run from the repository root after adding or replacing a project image:
    python tools/make_small_images.py

public/assets/projects/<folder>/<name>.webp
  -> public/assets/projects-small/400/<folder>/<name>.webp
  -> public/assets/projects-small/960/<folder>/<name>.webp  (wide images only)
"""
from pathlib import Path

from PIL import Image

SOURCE = Path("public/assets/projects")
TARGET = Path("public/assets/projects-small")

for path in sorted(SOURCE.rglob("*.webp")):
    with Image.open(path) as image:
        for width in (400, 960):
            if image.width <= width:
                continue
            out = TARGET / str(width) / path.relative_to(SOURCE)
            out.parent.mkdir(parents=True, exist_ok=True)
            height = round(image.height * width / image.width)
            image.convert("RGB").resize((width, height), Image.Resampling.LANCZOS).save(
                out, "WEBP", quality=78, method=5
            )
