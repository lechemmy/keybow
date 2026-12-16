"""Tests for the Keybow firmware logic. Run: python3 -m unittest discover tests"""
import importlib.util
import json
import pathlib
import subprocess
import sys
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))

spec = importlib.util.spec_from_file_location("keybow_code", ROOT / "firmware" / "code.py")
fw = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fw)

import build_firmware_js  # noqa: E402


class FakeKeyboard:
    def __init__(self):
        self.down = set()
        self.log = []

    def press(self, *codes):
        self.down.update(codes)
        self.log.append(("press", codes))

    def release(self, *codes):
        self.down.difference_update(codes)
        self.log.append(("release", codes))


class FakeConsumer:
    def __init__(self):
        self.down = None
        self.log = []

    def press(self, code):
        self.down = code
        self.log.append(("press", code))

    def release(self):
        self.down = None
        self.log.append(("release",))


def default_config():
    out = subprocess.check_output(
        ["node", "-e", "process.stdout.write(JSON.stringify(require('./app/config.js').defaultConfig()))"],
        cwd=ROOT,
    )
    return json.loads(out)


def make(config):
    leds = {}
    kb, cc = FakeKeyboard(), FakeConsumer()
    engine = fw.Engine(config, kb, cc, lambda k, c: leds.__setitem__(k, c))
    return engine, kb, cc, leds


class LayoutTests(unittest.TestCase):
    def test_switch_numbering_with_usb_at_top(self):
        # Switch 0 is bottom left, numbers go up each column.
        self.assertEqual(fw.hw_to_visual(0), 12)
        self.assertEqual(fw.hw_to_visual(3), 0)
        self.assertEqual(fw.hw_to_visual(12), 15)
        self.assertEqual(fw.hw_to_visual(15), 3)

    def test_rotations_are_permutations(self):
        for rot in (0, 90, 180, 270):
            self.assertEqual(sorted(fw.hw_to_visual(i, rot) for i in range(16)), list(range(16)))

    def test_rotation_180_flips(self):
        for i in range(16):
            self.assertEqual(fw.hw_to_visual(i, 180), 15 - fw.hw_to_visual(i, 0))

    def test_rotation_90_puts_top_row_on_right(self):
        # The top-left key (switch 3) moves to the top-right corner.
        self.assertEqual(fw.hw_to_visual(3, 90), 3)
        # The top-right key (switch 15) moves to the bottom-right corner.
        self.assertEqual(fw.hw_to_visual(15, 90), 15)

    def test_parse_colour(self):
        self.assertEqual(fw.parse_colour("#ff8000"), (255, 128, 0))
        self.assertEqual(fw.parse_colour("#f80"), (255, 136, 0))
        self.assertEqual(fw.parse_colour("nope", (1, 2, 3)), (1, 2, 3))
        self.assertEqual(fw.parse_colour([300, -5, 7]), (255, 0, 7))


class EngineTests(unittest.TestCase):
    def setUp(self):
        self.config = default_config()
        self.engine, self.kb, self.cc, self.leds = make(self.config)

    def tap(self, key):
        self.engine.press(key)
        self.engine.release(key)

    def test_starts_on_first_layer_with_leds(self):
        self.assertEqual(self.engine.active_layer, 0)
        self.assertEqual(len(self.leds), 16)

    def test_media_key(self):
        self.engine.press(2)  # Play on the Media layer
        self.assertEqual(self.cc.down, 0xCD)
        self.engine.release(2)
        self.assertIsNone(self.cc.down)

    def test_layer_switch_keys(self):
        self.tap(4)
        self.assertEqual(self.engine.active_layer, 1)
        self.engine.press(1)  # Cmd+Z on Shortcuts
        self.assertEqual(self.kb.down, {0xE3, 0x1D})
        self.engine.release(1)
        self.assertEqual(self.kb.down, set())
        self.tap(8)
        self.assertEqual(self.engine.active_layer, 2)
        self.engine.press(1)
        self.assertEqual(self.kb.down, {0x68})  # F13
        self.engine.release(1)
        self.tap(0)
        self.assertEqual(self.engine.active_layer, 0)

    def test_momentary_layer(self):
        self.tap(4)
        self.engine.press(12)
        self.assertEqual(self.engine.active_layer, 3)
        self.engine.press(2)  # Up arrow on Navigation
        self.assertEqual(self.kb.down, {0x52})
        self.engine.release(12)  # let go of the layer key first
        self.assertEqual(self.engine.active_layer, 1)
        self.engine.release(2)  # still releases the arrow, not Cmd+Z
        self.assertEqual(self.kb.down, set())

    def test_tap_layer_while_holding_momentary_sticks(self):
        self.engine.press(12)
        self.tap(8)
        self.engine.release(12)
        self.assertEqual(self.engine.active_layer, 2)

    def test_pressed_key_lights_press_colour(self):
        self.engine.press(5)
        self.assertEqual(self.leds[5], fw.scale((255, 255, 255), 0.5))
        self.engine.release(5)
        self.assertEqual(self.leds[5], fw.scale(fw.parse_colour("#1e6bff"), 0.5))

    def test_layer_keys_show_target_layer_colour(self):
        self.assertEqual(self.leds[4], fw.scale(fw.parse_colour("#18c964"), 0.5))
        self.assertEqual(self.leds[12], fw.scale(fw.parse_colour("#ff8a00"), 0.5))

    def test_transparent_falls_through_to_base_layer(self):
        cfg = default_config()
        cfg["layers"][3]["keys"][1] = {"type": "transparent"}
        engine, kb, cc, _ = make(cfg)
        engine.press(12)
        engine.press(1)  # Prev on the Media layer underneath
        self.assertEqual(cc.down, 0xB6)
        engine.release(1)
        engine.release(12)

    def test_cycle_key_steps_through_layers(self):
        cfg = default_config()
        for layer in cfg["layers"]:
            layer["keys"][3] = {"type": "cycle"}
        engine, _, _, _ = make(cfg)
        seen = []
        for _ in range(4):
            engine.press(3)
            engine.release(3)
            seen.append(engine.active_layer)
        self.assertEqual(seen, [1, 2, 3, 0])

    def test_bad_config_does_not_crash(self):
        engine, kb, cc, leds = make({"layers": [{"keys": [None, {"type": "key", "codes": ["x"]}, {"type": "layer", "layer": 9}]}]})
        for k in range(16):
            engine.press(k)
            engine.release(k)
        self.assertEqual(kb.down, set())
        self.assertEqual(engine.active_layer, 0)

    def test_empty_config_uses_default(self):
        engine, _, _, _ = make({})
        self.assertEqual(len(engine.layers), 1)


class FirmwareJsTests(unittest.TestCase):
    def test_app_firmware_is_up_to_date(self):
        current = (ROOT / "app" / "firmware.js").read_text(encoding="utf-8")
        self.assertEqual(current, build_firmware_js.render(),
                         "Run python3 tools/build_firmware_js.py after changing firmware/code.py")

    def test_firmware_has_marker(self):
        self.assertTrue((ROOT / "firmware" / "code.py").read_text().startswith("# KEYBOW-CONFIGURATOR-FIRMWARE"))


if __name__ == "__main__":
    unittest.main()


class MainLoopTests(unittest.TestCase):
    """Run main() against fake CircuitPython modules."""

    def run_main(self, with_keypad, tmpdir):
        import os
        import types

        class Stop(Exception):
            pass

        pixels_log = []
        kb = FakeKeyboard()
        board = types.SimpleNamespace(I2C=lambda: None, **{"SW%d" % i: i for i in range(16)})
        script = [(3, True), (3, False)]  # top-left key with USB at top

        mods = {
            "board": board,
            "usb_hid": types.SimpleNamespace(devices=[]),
            "adafruit_hid": types.ModuleType("adafruit_hid"),
            "adafruit_hid.keyboard": types.SimpleNamespace(Keyboard=lambda d: kb),
            "adafruit_hid.consumer_control": types.SimpleNamespace(ConsumerControl=lambda d: FakeConsumer()),
            "adafruit_is31fl3731": types.ModuleType("adafruit_is31fl3731"),
            "adafruit_is31fl3731.keybow2040": types.SimpleNamespace(
                Keybow2040=lambda i2c: types.SimpleNamespace(pixelrgb=lambda *a: pixels_log.append(a))),
        }
        if with_keypad:
            class Events:
                def get_into(self, ev):
                    if not script:
                        raise Stop()
                    ev.key_number, ev.pressed = script.pop(0)
                    return True

            mods["keypad"] = types.SimpleNamespace(
                Keys=lambda pins, **kw: types.SimpleNamespace(events=Events()),
                Event=lambda: types.SimpleNamespace(key_number=0, pressed=False))
        else:
            mods["keypad"] = None  # makes "import keypad" raise ImportError
            states = {}

            class IO:
                def __init__(self, pin):
                    self.pin = pin

                def switch_to_input(self, pull):
                    pass

                @property
                def value(self):
                    return not states.get(self.pin, False)

            ticks = iter(range(1000))
            mods["digitalio"] = types.SimpleNamespace(DigitalInOut=IO, Pull=types.SimpleNamespace(UP=1))

            def fake_monotonic():
                t = next(ticks)
                if t == 1:
                    states[3] = True
                if t == 2:
                    states[3] = False
                if t > 3:
                    raise Stop()
                return float(t)

        cfg = {"layers": [
            {"colour": "#ff0000", "keys": [{"type": "key", "codes": [0xE3, 0x06]}]},
        ]}
        old_mods = {k: sys.modules.get(k) for k in mods}
        old_cwd = os.getcwd()
        old_monotonic = fw.time.monotonic
        sys.modules.update(mods)
        try:
            os.chdir(tmpdir)
            with open("keybow_config.json", "w") as f:
                json.dump(cfg, f)
            if not with_keypad:
                fw.time.monotonic = fake_monotonic
            with self.assertRaises(Stop):
                fw.main()
        finally:
            fw.time.monotonic = old_monotonic
            os.chdir(old_cwd)
            for k, v in old_mods.items():
                if v is None:
                    sys.modules.pop(k, None)
                else:
                    sys.modules[k] = v
        return kb, pixels_log

    def check(self, with_keypad):
        import tempfile
        with tempfile.TemporaryDirectory() as tmp:
            kb, pixels = self.run_main(with_keypad, tmp)
        self.assertIn(("press", (0xE3, 0x06)), kb.log)
        self.assertIn(("release", (0xE3, 0x06)), kb.log)
        # Visual key 0 is switch 3, which is LED x=3, y=0.
        self.assertIn((3, 0, 127, 0, 0), pixels)

    def test_main_with_keypad(self):
        self.check(True)

    def test_main_without_keypad(self):
        self.check(False)
