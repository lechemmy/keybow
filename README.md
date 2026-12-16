# Keybow 2040 Configurator

A small app for your Mac that lets you lay out the 16 keys of a
[Pimoroni Keybow 2040](https://shop.pimoroni.com/products/keybow-2040), then writes
the layout straight to the keypad. The Keybow keeps working on its own afterwards:
the app only needs to be open while you change things.

- Set any key to any Mac key or shortcut (⌘ ⌥ ⌃ ⇧, F1–F24, arrows and so on),
  either by pressing the shortcut or by picking it from a list.
- Media and system keys: play/pause, next/previous, volume, mute, screen brightness, eject.
- Up to 8 layers ("pages"), each with its own name and LED colour.
- Any key can switch layer on a tap, hold a layer only while pressed, or cycle to the next layer.
- Per-key LED colours, a colour for keys while pressed, and overall brightness.
- Save and open layouts as `.json` files, so you can keep several and swap between them.

Tested on a real Keybow 2040 running the stock Pimoroni CircuitPython setup, driven from a Mac.

## How it works

There are two halves, and they talk through two files on the CIRCUITPY drive.

1. **The app** (`app/`) is a web page that runs in your browser. Everything you change
   (keys, layers, colours, settings) is held as one layout, which the page keeps in the
   browser's storage so it's still there next time you open it.
2. When you click **Write to Keybow**, the app writes two files to CIRCUITPY:
   - `keybow_config.json`: your layout.
   - `code.py`: the Keybow program. It's the same every time, so after the first write
     only the layout really changes.
3. **The Keybow** runs CircuitPython, which restarts `code.py` whenever a file on the drive
   changes. On start, `code.py` reads `keybow_config.json`, lights the keys for the start
   layer, and then acts as a USB keyboard and media controller. The Mac sees it as an
   ordinary keyboard, so nothing needs installing and the app can be closed.

While the Keybow runs, it keeps track of the current layer. A "switch to layer" key
changes it until another switch; a "layer while held" key puts a layer on top until you
let go, then you're back where you were. Each key press remembers what it sent, so letting
go always releases the right key even if the layer changed in between. Keys light in
their layer's colour (or their own colour), layer keys light in the colour of the layer
they go to, keys set to do nothing stay dark, and any key shows the "colour while pressed"
while you hold it.

## What's in here

| Path | What it is |
| --- | --- |
| `app/` | The configurator. Plain HTML and JavaScript, nothing to install. |
| `firmware/code.py` | The program that runs on the Keybow. It reads `keybow_config.json`. |
| `tools/build_firmware_js.py` | Copies `firmware/code.py` into the app (run it after changing the firmware). |
| `tests/` | Tests for the firmware logic and the app's config code. |

## One-time setup on the Keybow

Your Keybow should show up on the Mac as a drive called **CIRCUITPY**.

1. **Check the CircuitPython version.** Open `boot_out.txt` on CIRCUITPY. The first line
   shows the version, such as `Adafruit CircuitPython 9.2.1`. Any version from 7 up is
   best; version 6 works too, using a slower fallback for reading keys. If you want to
   update, get the latest `.uf2` from
   [circuitpython.org/board/pimoroni_keybow2040](https://circuitpython.org/board/pimoroni_keybow2040/),
   hold the BOOTSEL button while plugging the Keybow in, and drag the file onto the
   `RPI-RP2` drive.
2. **Check the libraries.** Open the `lib` folder on CIRCUITPY. It needs these two folders:
   - `adafruit_hid`
   - `adafruit_is31fl3731`

   The stock Pimoroni setup usually has both already. If either is missing, download the
   library bundle that matches your CircuitPython major version from
   [circuitpython.org/libraries](https://circuitpython.org/libraries), unzip it, and copy
   those two folders from the bundle's `lib` folder into `CIRCUITPY/lib`.
   The app checks for them and tells you if one is missing.

You don't need Pimoroni's `pmk` or `keybow2040` library for this firmware, but leaving
them in `lib` does no harm.

## Using the app

1. Open `app/index.html` in **Chrome** or **Edge** (double-click it, or drag it onto a
   browser window). No server or install is needed.
2. Click a key on the picture of the Keybow and choose what it does in the panel on the right.
   - **Keyboard shortcut:** click the dashed box and press the shortcut, or tick the
     modifiers and pick the key from the list. Use the list for shortcuts that the
     browser or macOS grabs first, such as ⌘Q, ⌘W, ⌘Tab or ⌘Space.
   - **Media / system key:** volume, playback, brightness and eject.
   - **Switch to layer (on press):** tap to move to a layer. It stays there.
   - **Layer while held:** the layer is active only while you hold the key.
   - **Next layer (cycle):** each tap moves to the next layer.
   - **Same as the layer underneath:** on a hold layer, the key keeps doing what it did
     on the layer you came from.
3. Use the tabs above the keypad to move between layers, add or remove them, rename them
   and set their colour. Keys that switch layer light up in the colour of the layer they
   go to, unless you give them their own colour.
4. Click **Write to Keybow** and choose the CIRCUITPY drive the first time. The app writes
   `code.py` and `keybow_config.json`, and the Keybow restarts with the new layout in a
   second or two. Chrome remembers the drive, so next time it may only ask for permission.
   The first time, your existing `code.py` is kept as `code_before_configurator.py`.

Your work is kept in the browser automatically. Use **Save…** to keep a layout as a
file and **Open…** to load one again, then **Write to Keybow** to use it.

### Safari or Firefox

These browsers can't write to drives. Use **Download files**, then copy the downloaded
`code.py` and `keybow_config.json` onto CIRCUITPY, replacing the ones there.

### The default layout

The app starts with four layers. On every layer, the first key of each row controls the layers:

| | Row 1 key 1 | Row 2 key 1 | Row 3 key 1 | Row 4 key 1 |
| --- | --- | --- | --- | --- |
| Does | Go to **Media** | Go to **Shortcuts** | Go to **F13–F24** | Hold for **Navigation** |

- **Media:** previous, play/pause, next, mute, volume, brightness, Mission Control,
  Spotlight, screenshot and lock screen.
- **Shortcuts:** undo, redo, save, copy, cut, paste, find, new tab, close tab, last app,
  previous and next tab.
- **F13–F24:** twelve keys that no Mac app uses, ready to assign in System Settings →
  Keyboard → Keyboard Shortcuts, or in apps such as Shortcuts, Raycast, Alfred or Keyboard Maestro.
- **Navigation (while held):** arrows, Home/End, Page Up/Down, forward delete, Esc, and
  word left/right.

Change any of it: these are only a starting point.

## Notes and limits

- Keys are sent as a standard USB keyboard, so they follow the keyboard layout set on
  the Mac. A shortcut recorded on a UK keyboard sends the same physical key.
- The Mac-only keys on Apple keyboards (Globe/fn, Launchpad, Dictation) can't be sent by a
  USB keypad. Use their shortcuts instead, such as ⌃↑ for Mission Control.
- If `keybow_config.json` is missing or broken, all keys flash red three times at startup
  and the keypad does nothing until a good file is written.
- **USB port position** in Device settings tells the Keybow which way round you hold it,
  so the top-left key in the app is always the top-left key in front of you.
- To see what the Keybow is doing, connect to its serial console (for example with
  `screen /dev/tty.usbmodem* 115200`), where it prints errors and startup messages.

## Developing

```sh
python3 -m unittest discover tests        # firmware logic, with fake hardware
node --test tests/*.test.js               # app config and key tables
python3 tools/build_firmware_js.py        # after editing firmware/code.py
```

The config format is plain JSON, shared by `app/config.js` and `firmware/code.py`:

```json
{
  "version": 1,
  "brightness": 0.5,
  "rotation": 0,
  "start_layer": 0,
  "press_colour": "#ffffff",
  "layers": [
    {
      "name": "Media",
      "colour": "#1e6bff",
      "keys": [
        { "type": "layer", "layer": 0 },
        { "type": "media", "code": 182, "label": "Prev" },
        { "type": "key", "codes": [227, 6], "label": "Copy", "colour": "#ff0000" }
      ]
    }
  ]
}
```

Keys are listed row by row from the top-left, as you look at the keypad. `codes` are USB
HID keyboard usage codes (modifiers are 224–231), and media `code`s are HID consumer
control codes.
