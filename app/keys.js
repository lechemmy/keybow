// Key tables: USB HID usage codes, their names, and browser key codes.
// Works in the browser (window.KeybowKeys) and in Node (module.exports) for tests.
(function (root) {
  "use strict";

  // Modifiers. Codes are HID usages 0xE0-0xE7.
  const MODIFIERS = [
    { id: "ctrl", code: 0xe0, label: "⌃", name: "Control" },
    { id: "shift", code: 0xe1, label: "⇧", name: "Shift" },
    { id: "opt", code: 0xe2, label: "⌥", name: "Option" },
    { id: "cmd", code: 0xe3, label: "⌘", name: "Command" },
  ];
  // Right-hand modifiers map onto the same checkboxes.
  const RIGHT_MODIFIERS = { 0xe4: 0xe0, 0xe5: 0xe1, 0xe6: 0xe2, 0xe7: 0xe3 };

  // [browser KeyboardEvent.code, HID usage, short label, group]
  const KEY_ROWS = [];
  const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  for (let i = 0; i < 26; i++) KEY_ROWS.push(["Key" + letters[i], 0x04 + i, letters[i], "Letters"]);
  const digits = "1234567890";
  for (let i = 0; i < 10; i++) KEY_ROWS.push(["Digit" + digits[i], 0x1e + i, digits[i], "Numbers"]);
  KEY_ROWS.push(
    ["Enter", 0x28, "Return", "Editing"],
    ["Escape", 0x29, "Esc", "Editing"],
    ["Backspace", 0x2a, "Delete ⌫", "Editing"],
    ["Tab", 0x2b, "Tab", "Editing"],
    ["Space", 0x2c, "Space", "Editing"],
    ["Delete", 0x4c, "Fwd Del ⌦", "Editing"],
    ["Insert", 0x49, "Insert", "Editing"],
    ["CapsLock", 0x39, "Caps Lock", "Editing"],
    ["Minus", 0x2d, "-", "Symbols"],
    ["Equal", 0x2e, "=", "Symbols"],
    ["BracketLeft", 0x2f, "[", "Symbols"],
    ["BracketRight", 0x30, "]", "Symbols"],
    ["Backslash", 0x31, "\\", "Symbols"],
    ["Semicolon", 0x33, ";", "Symbols"],
    ["Quote", 0x34, "'", "Symbols"],
    ["Backquote", 0x35, "`", "Symbols"],
    ["Comma", 0x36, ",", "Symbols"],
    ["Period", 0x37, ".", "Symbols"],
    ["Slash", 0x38, "/", "Symbols"],
    ["IntlBackslash", 0x64, "§ / `", "Symbols"],
    ["ArrowRight", 0x4f, "→", "Navigation"],
    ["ArrowLeft", 0x50, "←", "Navigation"],
    ["ArrowDown", 0x51, "↓", "Navigation"],
    ["ArrowUp", 0x52, "↑", "Navigation"],
    ["Home", 0x4a, "Home", "Navigation"],
    ["End", 0x4d, "End", "Navigation"],
    ["PageUp", 0x4b, "Page Up", "Navigation"],
    ["PageDown", 0x4e, "Page Down", "Navigation"]
  );
  for (let i = 1; i <= 12; i++) KEY_ROWS.push(["F" + i, 0x3a + i - 1, "F" + i, "Function keys"]);
  for (let i = 13; i <= 24; i++) KEY_ROWS.push(["F" + i, 0x68 + i - 13, "F" + i, "Function keys"]);
  KEY_ROWS.push(
    ["NumLock", 0x53, "Clear", "Keypad"],
    ["NumpadDivide", 0x54, "Pad /", "Keypad"],
    ["NumpadMultiply", 0x55, "Pad *", "Keypad"],
    ["NumpadSubtract", 0x56, "Pad -", "Keypad"],
    ["NumpadAdd", 0x57, "Pad +", "Keypad"],
    ["NumpadEnter", 0x58, "Pad Enter", "Keypad"]
  );
  for (let i = 1; i <= 9; i++) KEY_ROWS.push(["Numpad" + i, 0x59 + i - 1, "Pad " + i, "Keypad"]);
  KEY_ROWS.push(
    ["Numpad0", 0x62, "Pad 0", "Keypad"],
    ["NumpadDecimal", 0x63, "Pad .", "Keypad"],
    ["NumpadEqual", 0x67, "Pad =", "Keypad"],
    ["PrintScreen", 0x46, "Print Scr", "Other"],
    ["ScrollLock", 0x47, "Scroll Lock", "Other"],
    ["Pause", 0x48, "Pause", "Other"],
    ["ContextMenu", 0x65, "Menu", "Other"]
  );

  const KEYS = KEY_ROWS.map(([dom, code, label, group]) => ({ dom, code, label, group }));
  const BY_CODE = new Map(KEYS.map((k) => [k.code, k]));
  const BY_DOM = new Map(KEYS.map((k) => [k.dom, k]));
  // Browsers report modifier keys by side.
  const DOM_MODIFIERS = {
    ControlLeft: 0xe0, ControlRight: 0xe0, ShiftLeft: 0xe1, ShiftRight: 0xe1,
    AltLeft: 0xe2, AltRight: 0xe2, MetaLeft: 0xe3, MetaRight: 0xe3, OSLeft: 0xe3, OSRight: 0xe3,
  };

  // Consumer control (media) codes, as used by adafruit_hid ConsumerControlCode.
  const MEDIA = [
    { code: 0xcd, label: "Play / Pause", short: "⏯" },
    { code: 0xb5, label: "Next track", short: "⏭" },
    { code: 0xb6, label: "Previous track", short: "⏮" },
    { code: 0xb3, label: "Fast forward", short: "⏩" },
    { code: 0xb4, label: "Rewind", short: "⏪" },
    { code: 0xb7, label: "Stop", short: "⏹" },
    { code: 0xe2, label: "Mute", short: "🔇" },
    { code: 0xe9, label: "Volume up", short: "🔊" },
    { code: 0xea, label: "Volume down", short: "🔉" },
    { code: 0x6f, label: "Brightness up", short: "☀︎+" },
    { code: 0x70, label: "Brightness down", short: "☀︎−" },
    { code: 0xb8, label: "Eject", short: "⏏" },
  ];
  const MEDIA_BY_CODE = new Map(MEDIA.map((m) => [m.code, m]));

  function isModifier(code) {
    return code >= 0xe0 && code <= 0xe7;
  }

  // Split a list of HID codes into a modifier set and the main keys.
  function splitCodes(codes) {
    const mods = new Set();
    const keys = [];
    for (const c of codes || []) {
      if (isModifier(c)) mods.add(RIGHT_MODIFIERS[c] || c);
      else keys.push(c);
    }
    return { mods, keys };
  }

  // Order modifiers the way macOS menus show them: ⌃ ⌥ ⇧ ⌘
  const MAC_ORDER = [0xe0, 0xe2, 0xe1, 0xe3];

  function shortcutLabel(codes) {
    const { mods, keys } = splitCodes(codes);
    let text = MAC_ORDER.filter((m) => mods.has(m))
      .map((m) => MODIFIERS.find((x) => x.code === m).label)
      .join("");
    const names = keys.map((c) => (BY_CODE.get(c) ? BY_CODE.get(c).label : "0x" + c.toString(16)));
    if (!names.length && mods.size) {
      // A bare modifier, such as Command on its own.
      return MAC_ORDER.filter((m) => mods.has(m))
        .map((m) => MODIFIERS.find((x) => x.code === m).name)
        .join("+");
    }
    return text + names.join("+");
  }

  // Turn a browser keydown into HID codes, or null if it is only a modifier.
  function codesFromEvent(ev) {
    const key = BY_DOM.get(ev.code);
    const mods = [];
    if (ev.ctrlKey) mods.push(0xe0);
    if (ev.altKey) mods.push(0xe2);
    if (ev.shiftKey) mods.push(0xe1);
    if (ev.metaKey) mods.push(0xe3);
    if (!key) {
      if (DOM_MODIFIERS[ev.code] !== undefined) return { pending: mods };
      return null;
    }
    return { codes: mods.concat([key.code]) };
  }

  const api = {
    MODIFIERS, KEYS, BY_CODE, BY_DOM, DOM_MODIFIERS, MEDIA, MEDIA_BY_CODE, MAC_ORDER,
    isModifier, splitCodes, shortcutLabel, codesFromEvent,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KeybowKeys = api;
})(typeof window !== "undefined" ? window : globalThis);
