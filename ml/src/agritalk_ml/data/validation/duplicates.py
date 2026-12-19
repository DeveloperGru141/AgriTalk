from __future__ import annotations

from collections import defaultdict
from collections.abc import Mapping
from io import BytesIO

from PIL import Image, ImageOps


def difference_hash(image_bytes: bytes) -> int:
    """Return a 64-bit dHash after EXIF correction; intended for near-duplicate grouping."""
    with Image.open(BytesIO(image_bytes)) as opened:
        image = (
            ImageOps.exif_transpose(opened).convert("L").resize((9, 8), Image.Resampling.LANCZOS)
        )
        flatten = getattr(image, "get_flattened_data", image.getdata)
        pixels = list(flatten())
    value = 0
    for row in range(8):
        for column in range(8):
            value = (value << 1) | int(pixels[row * 9 + column] > pixels[row * 9 + column + 1])
    return value


def near_duplicate_groups(
    image_hashes: Mapping[str, int],
    *,
    max_hamming_distance: int = 4,
) -> list[list[str]]:
    """Group similar images using four-band candidate lookup and union-find."""
    if max_hamming_distance < 0 or max_hamming_distance > 64:
        raise ValueError("max_hamming_distance must be between 0 and 64.")
    paths = sorted(image_hashes)
    parents = list(range(len(paths)))
    members_by_band: list[dict[int, list[int]]] = [defaultdict(list) for _ in range(4)]

    def find(index: int) -> int:
        while parents[index] != index:
            parents[index] = parents[parents[index]]
            index = parents[index]
        return index

    for current, path in enumerate(paths):
        value = image_hashes[path]
        candidates: set[int] = set()
        for band in range(4):
            shift = band * 16
            key = (value >> shift) & 0xFFFF
            candidates.update(members_by_band[band][key])
        for previous in candidates:
            if (image_hashes[paths[previous]] ^ value).bit_count() <= max_hamming_distance:
                left, right = find(previous), find(current)
                if left != right:
                    parents[right] = left
        for band in range(4):
            key = (value >> (band * 16)) & 0xFFFF
            members_by_band[band][key].append(current)

    groups: dict[int, list[str]] = defaultdict(list)
    for index, path in enumerate(paths):
        groups[find(index)].append(path)
    return [sorted(group) for group in groups.values() if len(group) > 1]
