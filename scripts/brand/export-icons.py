#!/usr/bin/env python3
"""Write every Persi logo file on spec-weave.com from the persi.dev brand files.

Masters, copied byte for byte from the persi-site repository (origin/main):
  persi-app-icon-512.png       <- public/icons/icon-512.png (the Persi app icon)
  persi-app-icon-256.png       <- public/brand/app-icon-256.png
  persi-mark-header-light.svg  <- public/brand/mark-header-light.svg (the mark persi.dev shows in its header)
  persi-mark-header-dark.svg   <- public/brand/mark-header-dark.svg
To change the logo, copy the new files from persi-site over these four and rerun
`python3 scripts/brand/export-icons.py`. Do not edit the outputs by hand.
Needs Pillow. The share card (og-persi.jpg) is rendered separately: see the header
comment in docs-site/marketing/og-persi.html.
"""
import base64
import hashlib
import io
import re
import shutil
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
BRAND = ROOT / "scripts/brand"
ICON_512 = BRAND / "persi-app-icon-512.png"
ICON_256 = BRAND / "persi-app-icon-256.png"
MARK_LIGHT = BRAND / "persi-mark-header-light.svg"
MARK_DARK = BRAND / "persi-mark-header-dark.svg"
MASTERS = (ICON_512, ICON_256, MARK_LIGHT, MARK_DARK)
# Files that link the outputs; each link gets ?v=<master hash> so browsers drop cached icons.
LINKERS = (
    "docs-site/docusaurus.config.ts",
    "docs-site/static/site.webmanifest",
    "contrib/subscription-switch/public/index.html",
    "README.md",
    "docs-site/static/connect/return/index.html",
)
ICON_LINK = re.compile(
    r"(favicon\.ico|favicon-\d+x\d+\.png|apple-touch-icon\.png|site\.webmanifest|img/logo(?:-dark)?\.svg|/mark\.png)(\?v=[0-9A-Za-z-]+)?"
)


def tile() -> Image.Image:
    """The app icon's rounded tile without the transparent margin and drop shadow around it."""
    icon = Image.open(ICON_512).convert("RGBA")
    box = icon.getchannel("A").point(lambda v: 255 if v > 250 else 0).getbbox()
    side = max(box[2] - box[0], box[3] - box[1])
    return icon.crop((box[0], box[1], box[0] + side, box[1] + side))


def full_bleed(image: Image.Image) -> Image.Image:
    """Fill the tile's transparent corners with its own blurred edge colors.

    Apple and Android mask touch icons themselves, and iOS paints transparent pixels black.
    """
    side = image.width
    grown = image.resize((int(side * 1.4),) * 2, Image.LANCZOS)
    inset = (grown.width - side) // 2
    under = grown.crop((inset, inset, inset + side, inset + side)).filter(ImageFilter.GaussianBlur(side / 24))
    ground = Image.new("RGBA", image.size, (40, 16, 106, 255))  # #28106A, the tile's darkest stop
    ground.alpha_composite(under)
    ground.alpha_composite(image)
    return ground


def sized(image: Image.Image, size: int) -> Image.Image:
    return image.resize((size, size), Image.LANCZOS)


def save_png(image: Image.Image, rel: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def main() -> None:
    site = "docs-site/static"
    shutil.copyfile(MARK_LIGHT, ROOT / f"{site}/img/logo.svg")
    shutil.copyfile(MARK_DARK, ROOT / f"{site}/img/logo-dark.svg")
    shutil.copyfile(ICON_256, ROOT / f"{site}/img/studio/persi-icon.png")

    square = tile()
    for size in (16, 32, 48):
        save_png(sized(square, size), f"{site}/favicon-{size}x{size}.png")
    ico_sizes = [(16, 16), (32, 32), (48, 48)]
    frames = [sized(square, size) for size, _ in ico_sizes]
    frames[-1].save(ROOT / f"{site}/favicon.ico", sizes=ico_sizes, append_images=frames[:-1])
    bleed = full_bleed(square)
    save_png(sized(bleed, 180).convert("RGB"), f"{site}/apple-touch-icon.png")
    save_png(sized(bleed, 192), f"{site}/img/favicon-192x192.png")
    save_png(sized(bleed, 512), f"{site}/img/favicon-512x512.png")

    # The Switch page shows its mark in a header with a light and a dark theme: the tile works on both.
    save_png(sized(square, 64), "contrib/subscription-switch/public/mark.png")

    # The local dashboard has no public dir; its favicon is a 64 px tile inlined in index.html.
    buffer = io.BytesIO()
    sized(square, 64).save(buffer, format="PNG", optimize=True)
    data_uri = "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()
    dashboard = ROOT / "src/dashboard/client/index.html"
    html = re.sub(
        r'<link rel="icon"[^\n]*',
        lambda _: f'<link rel="icon" type="image/png" href="{data_uri}" />',
        dashboard.read_text(), count=1,
    )
    dashboard.write_text(html)

    version = hashlib.sha256(b"".join(path.read_bytes() for path in MASTERS)).hexdigest()[:8]
    for rel in LINKERS:
        path = ROOT / rel
        path.write_text(ICON_LINK.sub(lambda m: f"{m.group(1)}?v={version}", path.read_text()))
    print(f"Wrote the Persi icons, cache key {version}")


if __name__ == "__main__":
    main()
