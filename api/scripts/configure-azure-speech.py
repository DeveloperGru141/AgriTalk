#!/usr/bin/env python3
"""Safely write local Azure Speech credentials to ignored api/.env.local."""

import os
import re
import tempfile
from getpass import getpass
from pathlib import Path

API_DIR = Path(__file__).resolve().parents[1]
ENV_FILE = API_DIR / ".env.local"


def main() -> None:
    key = getpass("Azure Speech resource key (input hidden): ").strip()
    region = input("Azure Speech region (for example eastus): ").strip()
    if not key:
        raise SystemExit("No key entered; local configuration was not changed.")
    if not re.fullmatch(r"[a-z0-9]+(?:[a-z0-9-]*[a-z0-9])?", region):
        raise SystemExit("Region must be the Azure region slug shown on the Speech resource.")

    existing = ENV_FILE.read_text() if ENV_FILE.exists() else ""
    values = {
        "AZURE_SPEECH_KEY": key,
        "AZURE_SPEECH_REGION": region,
    }
    lines = existing.splitlines()
    seen: set[str] = set()
    output: list[str] = []
    for line in lines:
        name = line.split("=", 1)[0] if "=" in line and not line.lstrip().startswith("#") else ""
        if name in values:
            if name not in seen:
                output.append(f"{name}={values[name]}")
                seen.add(name)
        else:
            output.append(line)
    for name, value in values.items():
        if name not in seen:
            output.append(f"{name}={value}")

    content = "\n".join(output).rstrip("\n") + "\n"
    fd, temp_name = tempfile.mkstemp(prefix=".env.local.", dir=API_DIR, text=True)
    try:
        os.fchmod(fd, 0o600)
        with os.fdopen(fd, "w") as temp_file:
            temp_file.write(content)
        os.replace(temp_name, ENV_FILE)
        os.chmod(ENV_FILE, 0o600)
    finally:
        if os.path.exists(temp_name):
            os.unlink(temp_name)

    print("Azure Speech credentials saved to ignored api/.env.local (permissions 0600).")


if __name__ == "__main__":
    main()
