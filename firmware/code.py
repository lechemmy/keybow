# KEYBOW-CONFIGURATOR-FIRMWARE
# Keybow 2040 firmware generated for the Keybow Configurator.
#
# This file never needs editing: it reads its layout from keybow_config.json
# on the CIRCUITPY drive. Use the configurator app to change keys, layers and
# colours, then write both files to the drive.
#
# Needs these libraries in CIRCUITPY/lib:
#   adafruit_hid/            (from the Adafruit CircuitPython bundle)
#   adafruit_is31fl3731/     (from the Adafruit CircuitPython bundle)

import json
import time

FIRMWARE_VERSION = 1
CONFIG_FILE = "keybow_config.json"
NUM_KEYS = 16
MAX_KEYS_PER_ACTION = 6
NONE_ACTION = {"type": "none"}


# ---------------------------------------------------------------------------
# Layout helpers (pure Python, no hardware needed)
# ---------------------------------------------------------------------------

def hw_to_visual(hw_index, rotation=0):
    """Map a switch number (SW0..SW15) to a grid position.

    Grid positions count from the top-left key, row by row (0..15), as seen
    with the USB-C port at the top when rotation is 0. Switch 0 is the bottom
    left key, and switch numbers go up each column.
    """
    col = hw_index // 4
    row = 3 - (hw_index % 4)
    for _ in range((rotation // 90) % 4):
        # Turning the board 90 degrees clockwise moves the USB port to the right.
        row, col = col, 3 - row
    return row * 4 + col


def parse_colour(value, fallback=(0, 0, 0)):
    if value is None:
        return fallback
    if isinstance(value, str):
        text = value.lstrip("#")
        if len(text) == 3:
            text = "".join(ch * 2 for ch in text)
        if len(text) != 6:
            return fallback
        try:
            return (int(text[0:2], 16), int(text[2:4], 16), int(text[4:6], 16))
        except ValueError:
            return fallback
    if isinstance(value, (list, tuple)) and len(value) == 3:
        return tuple(max(0, min(255, int(v))) for v in value)
    return fallback


def scale(colour, brightness):
    return tuple(int(c * brightness) for c in colour)


DEFAULT_CONFIG = {
    "version": 1,
    "brightness": 0.5,
    "rotation": 0,
    "press_colour": "#ffffff",
    "layers": [
        {"name": "Layer 1", "colour": "#ff2020", "keys": [NONE_ACTION] * NUM_KEYS},
    ],
}


class Engine:
    """Turns key presses into HID reports and LED colours.

    The engine knows nothing about the hardware: it is given a keyboard,
    a consumer control device and a function that sets one LED, so it can be
    tested on a normal computer.
    """

    def __init__(self, config, keyboard, consumer, set_led):
        self.keyboard = keyboard
        self.consumer = consumer
        self.set_led = set_led
        self.load(config)

    # -- configuration ------------------------------------------------------

    def load(self, config):
        layers = config.get("layers") or DEFAULT_CONFIG["layers"]
        self.layers = []
        for layer in layers:
            keys = list(layer.get("keys") or [])
            keys = (keys + [NONE_ACTION] * NUM_KEYS)[:NUM_KEYS]
            self.layers.append({
                "name": layer.get("name", ""),
                "colour": parse_colour(layer.get("colour"), (255, 255, 255)),
                "keys": [k if isinstance(k, dict) else NONE_ACTION for k in keys],
            })
        self.brightness = max(0.0, min(1.0, float(config.get("brightness", 0.5))))
        self.press_colour = parse_colour(config.get("press_colour"), (255, 255, 255))
        self.rotation = int(config.get("rotation", 0)) % 360
        start = int(config.get("start_layer", 0))
        self.base_layer = start if 0 <= start < len(self.layers) else 0
        self.momentary = []      # stack of (visual index, layer) held right now
        self.held = {}           # visual index -> action captured at press time
        self.led_cache = [None] * NUM_KEYS
        self.refresh_leds()

    # -- layer state --------------------------------------------------------

    @property
    def active_layer(self):
        if self.momentary:
            return self.momentary[-1][1]
        return self.base_layer

    def _valid_layer(self, layer):
        return isinstance(layer, int) and 0 <= layer < len(self.layers)

    def resolve(self, layer, key):
        """Return the action for a key on a layer, following 'transparent'."""
        action = self.layers[layer]["keys"][key]
        if action.get("type") == "transparent":
            if layer != self.base_layer:
                action = self.layers[self.base_layer]["keys"][key]
            if action.get("type") == "transparent" and self.base_layer != 0:
                action = self.layers[0]["keys"][key]
            if action.get("type") == "transparent":
                action = NONE_ACTION
        return action

    # -- key events ---------------------------------------------------------

    def press(self, key):
        action = self.resolve(self.active_layer, key)
        self.held[key] = action
        kind = action.get("type")
        if kind == "key":
            codes = [c for c in action.get("codes", []) if isinstance(c, int)]
            if codes:
                self.keyboard.press(*codes[:MAX_KEYS_PER_ACTION])
        elif kind == "media":
            code = action.get("code")
            if isinstance(code, int):
                if hasattr(self.consumer, "press"):
                    self.consumer.press(code)
                else:  # adafruit_hid older than 5.x can only tap
                    self.consumer.send(code)
        elif kind == "layer":
            if self._valid_layer(action.get("layer")):
                self.base_layer = action["layer"]
                # A tap while a temporary layer is held still sticks after release.
        elif kind == "cycle":
            self.base_layer = (self.base_layer + 1) % len(self.layers)
        elif kind == "momentary":
            if self._valid_layer(action.get("layer")):
                self.momentary.append((key, action["layer"]))
        self.refresh_leds()

    def release(self, key):
        action = self.held.pop(key, NONE_ACTION)
        kind = action.get("type")
        if kind == "key":
            codes = [c for c in action.get("codes", []) if isinstance(c, int)]
            if codes:
                self.keyboard.release(*codes[:MAX_KEYS_PER_ACTION])
        elif kind == "media" and hasattr(self.consumer, "release"):
            self.consumer.release()
        elif kind == "momentary":
            self.momentary = [m for m in self.momentary if m[0] != key]
        self.refresh_leds()

    def release_all(self):
        for key in list(self.held):
            self.release(key)

    # -- LEDs ---------------------------------------------------------------

    def key_colour(self, layer, key):
        action = self.layers[layer]["keys"][key]
        if action.get("type") == "transparent":
            action = self.resolve(layer, key)
        colour = action.get("colour")
        if colour is not None:
            return parse_colour(colour)
        kind = action.get("type")
        if kind in ("layer", "momentary") and self._valid_layer(action.get("layer")):
            return self.layers[action["layer"]]["colour"]
        if kind in (None, "none"):
            return (0, 0, 0)
        return self.layers[layer]["colour"]

    def refresh_leds(self):
        layer = self.active_layer
        for key in range(NUM_KEYS):
            if key in self.held:
                colour = self.press_colour
            else:
                colour = self.key_colour(layer, key)
            colour = scale(colour, self.brightness)
            if self.led_cache[key] != colour:
                self.led_cache[key] = colour
                self.set_led(key, colour)


def load_config(path=CONFIG_FILE):
    try:
        with open(path, "r") as f:
            return json.load(f), None
    except OSError:
        return DEFAULT_CONFIG, "missing"
    except ValueError:
        return DEFAULT_CONFIG, "invalid"


# ---------------------------------------------------------------------------
# Hardware
# ---------------------------------------------------------------------------

class PolledKeys:
    """Fallback for CircuitPython 6, which has no keypad module."""

    def __init__(self, pins):
        import digitalio
        self.inputs = []
        for pin in pins:
            io = digitalio.DigitalInOut(pin)
            io.switch_to_input(pull=digitalio.Pull.UP)
            self.inputs.append(io)
        self.state = [False] * len(pins)
        self.changed_at = [0.0] * len(pins)

    def poll(self):
        """Yield (key_number, pressed) for each debounced change."""
        now = time.monotonic()
        for i, io in enumerate(self.inputs):
            pressed = not io.value
            if pressed != self.state[i] and now - self.changed_at[i] > 0.02:
                self.state[i] = pressed
                self.changed_at[i] = now
                yield i, pressed


def main():
    import board
    import usb_hid
    from adafruit_hid.keyboard import Keyboard
    from adafruit_hid.consumer_control import ConsumerControl
    from adafruit_is31fl3731.keybow2040 import Keybow2040

    pixels = Keybow2040(board.I2C())
    switch_pins = [getattr(board, "SW%d" % i) for i in range(NUM_KEYS)]

    config, problem = load_config()
    if problem:
        print("keybow_config.json is %s, using a blank layout" % problem)

    rotation = int(config.get("rotation", 0)) % 360
    to_visual = [hw_to_visual(i, rotation) for i in range(NUM_KEYS)]
    to_hw = [0] * NUM_KEYS
    for hw, vis in enumerate(to_visual):
        to_hw[vis] = hw

    def set_led(visual_key, colour):
        hw = to_hw[visual_key]
        pixels.pixelrgb(hw % 4, hw // 4, colour[0], colour[1], colour[2])

    if problem:
        # Flash all keys red three times so a broken config is obvious.
        for _ in range(3):
            for i in range(NUM_KEYS):
                pixels.pixelrgb(i % 4, i // 4, 80, 0, 0)
            time.sleep(0.15)
            for i in range(NUM_KEYS):
                pixels.pixelrgb(i % 4, i // 4, 0, 0, 0)
            time.sleep(0.15)

    keyboard = Keyboard(usb_hid.devices)
    consumer = ConsumerControl(usb_hid.devices)
    engine = Engine(config, keyboard, consumer, set_led)
    print("Keybow configurator firmware v%d ready, %d layer(s)" % (
        FIRMWARE_VERSION, len(engine.layers)))

    def handle(key_number, pressed):
        key = to_visual[key_number]
        try:
            if pressed:
                engine.press(key)
            else:
                engine.release(key)
        except Exception as error:  # keep the keypad alive whatever happens
            print("Error handling key", key, error)
            try:
                keyboard.release_all()
            except Exception:
                pass

    try:
        import keypad
    except ImportError:
        keypad = None

    if keypad:
        switches = keypad.Keys(switch_pins, value_when_pressed=False, pull=True)
        event = keypad.Event()
        while True:
            if switches.events.get_into(event):
                handle(event.key_number, event.pressed)
    else:
        switches = PolledKeys(switch_pins)
        while True:
            for key_number, pressed in switches.poll():
                handle(key_number, pressed)


if __name__ == "__main__":
    main()
