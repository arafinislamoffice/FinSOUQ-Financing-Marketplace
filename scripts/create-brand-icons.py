"""Create the website icons from the background-removed, user-supplied symbol."""
from base64 import b64encode
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageChops, ImageOps

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / "artifacts/finsouq/public"
source = Image.open(ROOT / "attached_assets/finsouq-symbol-transparent.png").convert("RGBA")
# Keep the removed background (including the central hole) transparent, and remove
# the JPEG's pale edge pixels so the symbol has no white halo on dark surfaces.
alpha = ImageChops.multiply(source.getchannel("A"), ImageOps.invert(source.convert("L")))
bounds = alpha.point(lambda value: 255 if value > 80 else 0).getbbox()
if not bounds:
    raise ValueError("The symbol is empty")
symbol = Image.new("RGBA", source.size, (0, 0, 0, 0))
symbol.putalpha(alpha)
symbol = symbol.crop(bounds)
symbol.thumbnail((896, 896), Image.Resampling.LANCZOS)
canvas = Image.new("RGBA", (1024, 1024), (0, 0, 0, 0))
# Equal breathing room, without stretching the original symbol.
symbol = ImageOps.contain(symbol, (896, 896), Image.Resampling.LANCZOS)
canvas.alpha_composite(symbol, ((1024 - symbol.width) // 2, (1024 - symbol.height) // 2))
canvas.save(PUBLIC / "finsouq-symbol.png", optimize=True)

for size in (16, 32, 48, 192, 512):
    canvas.resize((size, size), Image.Resampling.LANCZOS).save(
        PUBLIC / f"finsouq-icon-{size}.png", optimize=True
    )
canvas.save(PUBLIC / "finsouq.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (256, 256)])
canvas.save(PUBLIC / "favicon.ico", format="ICO", sizes=[(16, 16), (32, 32), (48, 48), (64, 64), (256, 256)])

# Apple home-screen icons do not support transparency: use the brand's yellow tile.
apple = Image.new("RGBA", (180, 180), "#FFCC00")
apple.alpha_composite(canvas.resize((180, 180), Image.Resampling.LANCZOS))
apple.convert("RGB").save(PUBLIC / "apple-touch-icon.png", optimize=True)

buffer = BytesIO()
canvas.resize((512, 512), Image.Resampling.LANCZOS).save(buffer, format="PNG", optimize=True)
encoded = b64encode(buffer.getvalue()).decode("ascii")
svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'
    f'<image width="512" height="512" href="data:image/png;base64,{encoded}"/></svg>'
)
(PUBLIC / "finsouq-icon.svg").write_text(svg)
(PUBLIC / "favicon.svg").write_text(svg)
# Replace the old F-shaped sign-in icon as well, leaving the full wordmark alone.
(PUBLIC / "logo.svg").write_text(svg)
print("Created transparent symbol, SVG/ICO/PNG favicons, and Apple touch icon.")
