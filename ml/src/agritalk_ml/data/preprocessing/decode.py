from __future__ import annotations

from io import BytesIO

from PIL import Image, ImageOps, UnidentifiedImageError

from agritalk_ml.data.validation.images import SUPPORTED_FORMATS


def decode_rgb(image_bytes: bytes) -> Image.Image:
    """Decode a supported image, apply EXIF orientation, and composite alpha on white."""
    try:
        with Image.open(BytesIO(image_bytes)) as opened:
            if opened.format not in SUPPORTED_FORMATS:
                raise ValueError("Unsupported image format.")
            oriented = ImageOps.exif_transpose(opened)
            if "A" in oriented.getbands():
                rgba = oriented.convert("RGBA")
                background = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
                return Image.alpha_composite(background, rgba).convert("RGB")
            return oriented.convert("RGB")
    except (OSError, UnidentifiedImageError) as error:
        raise ValueError("Image bytes could not be decoded.") from error
