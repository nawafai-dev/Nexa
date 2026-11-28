#!/usr/bin/env python3
"""Build Nexa web brand assets from the approved transparent lockup."""
from pathlib import Path
import sys
from PIL import Image, ImageDraw

NAVY = "#102A56"
MIST = "#F5F7FC"
BORDER = "#DCE3F0"
CYAN = "#00CFE8"


def contain(image: Image.Image, width: int, height: int) -> Image.Image:
    ratio = min(width / image.width, height / image.height)
    return image.resize(
        (max(1, round(image.width * ratio)), max(1, round(image.height * ratio))),
        Image.Resampling.LANCZOS,
    )


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("Usage: build-brand-assets.py SOURCE_LOGO OUTPUT_PUBLIC_DIR")

    source = Path(sys.argv[1])
    public = Path(sys.argv[2])
    brand = public / "brand"
    brand.mkdir(parents=True, exist_ok=True)

    logo = Image.open(source).convert("RGBA")
    alpha_box = logo.getchannel("A").getbbox()
    if not alpha_box:
        raise SystemExit("The approved logo has no visible alpha content")
    lockup = logo.crop(alpha_box)
    lockup.save(brand / "nexa-logo-lockup.png", optimize=True)

    # The approved mark occupies the left portion of the extra-wide lockup.
    mark_box = (max(0, alpha_box[0] - 24), max(0, alpha_box[1] - 24), min(logo.width, 600), min(logo.height, 640))
    mark = logo.crop(mark_box)
    mark_alpha_box = mark.getchannel("A").getbbox()
    if not mark_alpha_box:
        raise SystemExit("The approved logo mark could not be isolated")
    mark = mark.crop(mark_alpha_box)
    mark.save(brand / "nexa-mark.png", optimize=True)

    icon = contain(mark, 512, 512)
    icon_canvas = Image.new("RGBA", (512, 512), (0, 0, 0, 0))
    icon_canvas.alpha_composite(icon, ((512 - icon.width) // 2, (512 - icon.height) // 2))
    icon_canvas.save(public / "icon-512.png", optimize=True)
    icon_canvas.resize((192, 192), Image.Resampling.LANCZOS).save(public / "icon-192.png", optimize=True)
    icon_canvas.resize((180, 180), Image.Resampling.LANCZOS).save(public / "apple-touch-icon.png", optimize=True)
    icon_canvas.save(public / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])

    og = Image.new("RGBA", (1200, 630), NAVY)
    draw = ImageDraw.Draw(og)
    draw.rounded_rectangle((82, 78, 1118, 552), radius=32, fill=MIST, outline=BORDER, width=2)
    og_lockup = contain(lockup, 780, 270)
    og.alpha_composite(og_lockup, ((1200 - og_lockup.width) // 2, 175))
    draw.rounded_rectangle((412, 479, 788, 487), radius=4, fill=CYAN)
    og.convert("RGB").save(public / "og-nexa.png", quality=92, optimize=True)


if __name__ == "__main__":
    main()
