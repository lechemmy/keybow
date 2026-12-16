#!/usr/bin/env python3
"""Copy firmware/code.py into app/firmware.js so the app can write it to the Keybow.

Run this after changing firmware/code.py:  python3 tools/build_firmware_js.py
"""
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
SOURCE = ROOT / "firmware" / "code.py"
TARGET = ROOT / "app" / "firmware.js"


def render():
    code = SOURCE.read_text(encoding="utf-8")
    return (
        "// Generated from firmware/code.py by tools/build_firmware_js.py. Do not edit.\n"
        "window.KEYBOW_FIRMWARE = " + json.dumps(code) + ";\n"
    )


if __name__ == "__main__":
    TARGET.write_text(render(), encoding="utf-8")
    print("Wrote", TARGET.relative_to(ROOT))
