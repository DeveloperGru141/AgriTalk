from __future__ import annotations

from io import BytesIO

import pytest
from PIL import Image

from agritalk_ml.data.preprocessing.decode import decode_rgb


def test_decodes_supported_image_as_rgb_and_applies_exif_orientation() -> None:
    image = Image.new("RGB", (2, 3), (50, 100, 150))
    exif = Image.Exif()
    exif[274] = 6
    buffer = BytesIO()
    image.save(buffer, format="JPEG", exif=exif)
    decoded = decode_rgb(buffer.getvalue())
    assert decoded.mode == "RGB" and decoded.size == (3, 2)


def test_composites_transparent_png_on_white() -> None:
    image = Image.new("RGBA", (1, 1), (255, 0, 0, 0))
    buffer = BytesIO()
    image.save(buffer, format="PNG")
    decoded = decode_rgb(buffer.getvalue())
    assert decoded.mode == "RGB" and decoded.getpixel((0, 0)) == (255, 255, 255)


def test_rejects_unsupported_and_corrupt_image_bytes() -> None:
    image = Image.new("RGB", (2, 2))
    buffer = BytesIO()
    image.save(buffer, format="GIF")
    with pytest.raises(ValueError, match="Unsupported"):
        decode_rgb(buffer.getvalue())
    with pytest.raises(ValueError, match="could not be decoded"):
        decode_rgb(b"corrupt")
