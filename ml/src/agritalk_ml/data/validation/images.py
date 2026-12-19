from __future__ import annotations

import hashlib
from collections import defaultdict
from dataclasses import asdict, dataclass
from pathlib import Path

from PIL import Image, UnidentifiedImageError

SUPPORTED_FORMATS = {"JPEG", "PNG", "WEBP"}


@dataclass(frozen=True)
class ImageInspection:
    path: str
    valid: bool
    sha256: str | None
    format: str | None
    width: int | None
    height: int | None
    size_bytes: int
    reason: str | None = None

    def as_dict(self) -> dict[str, object]:
        return asdict(self)


def inspect_image(
    path: Path,
    *,
    max_bytes: int = 10 * 1024 * 1024,
    max_pixels: int = 40_000_000,
) -> ImageInspection:
    try:
        size_bytes = path.stat().st_size
    except OSError:
        return _invalid(path, 0, "unreadable_file")
    if size_bytes == 0:
        return _invalid(path, size_bytes, "empty_file")
    if size_bytes > max_bytes:
        return _invalid(path, size_bytes, "file_too_large")

    try:
        content = path.read_bytes()
        with Image.open(path) as image:
            image_format = image.format
            width, height = image.size
            if image_format not in SUPPORTED_FORMATS:
                return _invalid(path, size_bytes, "unsupported_format", image_format, width, height)
            if width < 1 or height < 1 or width * height > max_pixels:
                return _invalid(path, size_bytes, "invalid_dimensions", image_format, width, height)
            image.verify()
        return ImageInspection(
            path=str(path),
            valid=True,
            sha256=hashlib.sha256(content).hexdigest(),
            format=image_format,
            width=width,
            height=height,
            size_bytes=size_bytes,
        )
    except (OSError, UnidentifiedImageError, Image.DecompressionBombError):
        return _invalid(path, size_bytes, "corrupt_or_undecodable_image")


def exact_duplicate_groups(inspections: list[ImageInspection]) -> list[list[str]]:
    by_hash: dict[str, list[str]] = defaultdict(list)
    for item in inspections:
        if item.valid and item.sha256:
            by_hash[item.sha256].append(item.path)
    return [sorted(paths) for paths in by_hash.values() if len(paths) > 1]


def _invalid(
    path: Path,
    size_bytes: int,
    reason: str,
    image_format: str | None = None,
    width: int | None = None,
    height: int | None = None,
) -> ImageInspection:
    return ImageInspection(
        path=str(path),
        valid=False,
        sha256=None,
        format=image_format,
        width=width,
        height=height,
        size_bytes=size_bytes,
        reason=reason,
    )
