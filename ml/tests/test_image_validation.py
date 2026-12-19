from __future__ import annotations

from pathlib import Path

from PIL import Image

from agritalk_ml.data.validation.images import exact_duplicate_groups, inspect_image


def save_rgb(path: Path, color: tuple[int, int, int] = (30, 100, 20)) -> None:
    Image.new("RGB", (24, 12), color).save(path, format="JPEG")


def test_validates_jpeg_metadata_and_sha256(tmp_path: Path) -> None:
    path = tmp_path / "leaf.jpg"
    save_rgb(path)
    result = inspect_image(path)
    assert result.valid and result.format == "JPEG"
    assert result.width == 24 and result.height == 12
    assert result.sha256 is not None and len(result.sha256) == 64


def test_rejects_empty_corrupt_oversize_and_unsupported_images(tmp_path: Path) -> None:
    empty = tmp_path / "empty.jpg"
    empty.write_bytes(b"")
    corrupt = tmp_path / "corrupt.jpg"
    corrupt.write_bytes(b"not an image")
    big = tmp_path / "big.jpg"
    save_rgb(big)
    gif = tmp_path / "leaf.gif"
    Image.new("RGB", (4, 4)).save(gif, format="GIF")
    assert inspect_image(empty).reason == "empty_file"
    assert inspect_image(corrupt).reason == "corrupt_or_undecodable_image"
    assert inspect_image(big, max_bytes=1).reason == "file_too_large"
    assert inspect_image(gif).reason == "unsupported_format"


def test_rejects_images_over_pixel_limit(tmp_path: Path) -> None:
    path = tmp_path / "large-dimensions.jpg"
    save_rgb(path)
    result = inspect_image(path, max_pixels=100)
    assert not result.valid and result.reason == "invalid_dimensions"


def test_groups_only_exact_duplicates_that_pass_validation(tmp_path: Path) -> None:
    first = tmp_path / "first.jpg"
    second = tmp_path / "copy.jpg"
    corrupt = tmp_path / "corrupt.jpg"
    save_rgb(first)
    second.write_bytes(first.read_bytes())
    corrupt.write_bytes(b"bad")
    results = [inspect_image(item) for item in (first, second, corrupt)]
    assert exact_duplicate_groups(results) == [sorted([str(first), str(second)])]
