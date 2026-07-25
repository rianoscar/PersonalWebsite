from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[1]
IMAGE_PATH = ROOT / "video-title-cards" / "opening-title-10-wirosableng-vr-experience.png"
BACKUP_PATH = ROOT / "video-title-cards" / "opening-title-10-wirosableng-vr-experience.original-typo.png"
FONT_PATH = Path("C:/Windows/Fonts/arialbd.ttf")


def main():
    image = Image.open(BACKUP_PATH if BACKUP_PATH.exists() else IMAGE_PATH).convert("RGB")

    if not BACKUP_PATH.exists():
        image.save(BACKUP_PATH)

    draw = ImageDraw.Draw(image)
    title = "WiroSableng VR Experience"
    font = ImageFont.truetype(str(FONT_PATH), 88)

    # Restore the dark title band over the old rasterized text, then redraw the corrected title.
    draw.rectangle((72, 780, 1295, 910), fill=(8, 11, 15))
    draw.text((96, 796), title, font=font, fill=(248, 250, 252))

    image.save(IMAGE_PATH, optimize=True)
    print(IMAGE_PATH)


if __name__ == "__main__":
    main()
