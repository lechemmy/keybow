// Configuration model shared by the app and the tests.
// The firmware (firmware/code.py) reads the same JSON, so keep the two in step.
(function (root) {
  "use strict";
  const K = typeof module !== "undefined" && module.exports ? require("./keys.js") : root.KeybowKeys;

  const NUM_KEYS = 16;
  const MAX_LAYERS = 8;
  const CONFIG_VERSION = 1;
  const ACTION_TYPES = ["none", "key", "media", "layer", "momentary", "cycle", "transparent"];

  const CMD = 0xe3, SHIFT = 0xe1, OPT = 0xe2, CTRL = 0xe0;
  const hid = (dom) => K.BY_DOM.get(dom).code;

  const none = () => ({ type: "none" });
  const key = (...parts) => ({ type: "key", codes: parts.map((p) => (typeof p === "string" ? hid(p) : p)) });
  const media = (code, label) => ({ type: "media", code, label });
  const toLayer = (layer) => ({ type: "layer", layer });
  const hold = (layer) => ({ type: "momentary", layer });
  const labelled = (action, label) => Object.assign(action, { label });

  // The layout Chris asked for: the first key of rows 1-3 switches to layers
  // 1-3, and the first key of row 4 holds layer 4 while pressed.
  function defaultConfig() {
    const switchKeys = { 0: toLayer(0), 4: toLayer(1), 8: toLayer(2), 12: hold(3) };
    const fill = (rest) => {
      const keys = [];
      let i = 0;
      for (let k = 0; k < NUM_KEYS; k++) {
        if (switchKeys[k]) keys.push(Object.assign({}, switchKeys[k]));
        else keys.push(rest[i++] || none());
      }
      return keys;
    };
    return {
      version: CONFIG_VERSION,
      brightness: 0.5,
      rotation: 0,
      start_layer: 0,
      press_colour: "#ffffff",
      layers: [
        {
          name: "Media",
          colour: "#1e6bff",
          keys: fill([
            media(0xb6, "Prev"), media(0xcd, "Play"), media(0xb5, "Next"),
            media(0xe2, "Mute"), media(0xea, "Vol −"), media(0xe9, "Vol +"),
            media(0x70, "Bright −"), media(0x6f, "Bright +"), labelled(key(CTRL, "ArrowUp"), "Mission Ctrl"),
            labelled(key(CMD, "Space"), "Spotlight"), labelled(key(CMD, SHIFT, "Digit4"), "Screenshot"), labelled(key(CTRL, CMD, "KeyQ"), "Lock"),
          ]),
        },
        {
          name: "Shortcuts",
          colour: "#18c964",
          keys: fill([
            labelled(key(CMD, "KeyZ"), "Undo"), labelled(key(CMD, SHIFT, "KeyZ"), "Redo"), labelled(key(CMD, "KeyS"), "Save"),
            labelled(key(CMD, "KeyC"), "Copy"), labelled(key(CMD, "KeyX"), "Cut"), labelled(key(CMD, "KeyV"), "Paste"),
            labelled(key(CMD, "KeyF"), "Find"), labelled(key(CMD, "KeyT"), "New tab"), labelled(key(CMD, "KeyW"), "Close tab"),
            labelled(key(CMD, "Tab"), "Last app"), labelled(key(CMD, SHIFT, "BracketLeft"), "Prev tab"), labelled(key(CMD, SHIFT, "BracketRight"), "Next tab"),
          ]),
        },
        {
          name: "F13–F24",
          colour: "#a23bff",
          keys: fill(Array.from({ length: 12 }, (_, i) => key("F" + (13 + i)))),
        },
        {
          name: "Navigation",
          colour: "#ff8a00",
          keys: fill([
            key("Home"), key("ArrowUp"), key("PageUp"),
            key("ArrowLeft"), key("ArrowDown"), key("ArrowRight"),
            key("End"), key("Delete"), key("PageDown"),
            labelled(key(OPT, "ArrowLeft"), "Word ←"), key("Escape"), labelled(key(OPT, "ArrowRight"), "Word →"),
          ]),
        },
      ],
    };
  }

  function blankLayer(index) {
    const palette = ["#1e6bff", "#18c964", "#a23bff", "#ff8a00", "#ff3b5c", "#00c2d1", "#ffd400", "#ffffff"];
    return {
      name: "Layer " + (index + 1),
      colour: palette[index % palette.length],
      keys: Array.from({ length: NUM_KEYS }, none),
    };
  }

  const HEX = /^#[0-9a-fA-F]{6}$/;

  function cleanAction(a, layerCount) {
    if (!a || typeof a !== "object" || !ACTION_TYPES.includes(a.type)) return none();
    const out = { type: a.type };
    if (a.type === "key") {
      out.codes = (Array.isArray(a.codes) ? a.codes : [])
        .filter((c) => Number.isInteger(c) && c >= 0 && c <= 0xff)
        .slice(0, 6);
      if (!out.codes.length) return none();
    } else if (a.type === "media") {
      if (!Number.isInteger(a.code)) return none();
      out.code = a.code;
    } else if (a.type === "layer" || a.type === "momentary") {
      const l = Number(a.layer);
      out.layer = Number.isInteger(l) && l >= 0 && l < layerCount ? l : 0;
    }
    if (typeof a.label === "string" && a.label.trim()) out.label = a.label.trim().slice(0, 24);
    if (typeof a.colour === "string" && HEX.test(a.colour)) out.colour = a.colour.toLowerCase();
    return out;
  }

  // Check and tidy a config loaded from a file or local storage.
  function normalise(input) {
    if (!input || typeof input !== "object" || !Array.isArray(input.layers) || !input.layers.length) {
      throw new Error("This file is not a Keybow configuration.");
    }
    const layers = input.layers.slice(0, MAX_LAYERS);
    const count = layers.length;
    const num = (v, lo, hi, d) => (typeof v === "number" && v >= lo && v <= hi ? v : d);
    return {
      version: CONFIG_VERSION,
      brightness: num(input.brightness, 0, 1, 0.5),
      rotation: [0, 90, 180, 270].includes(input.rotation) ? input.rotation : 0,
      start_layer: Number.isInteger(input.start_layer) && input.start_layer < count ? input.start_layer : 0,
      press_colour: HEX.test(input.press_colour || "") ? input.press_colour.toLowerCase() : "#ffffff",
      layers: layers.map((l, i) => {
        const keys = Array.isArray(l.keys) ? l.keys.slice(0, NUM_KEYS) : [];
        while (keys.length < NUM_KEYS) keys.push(none());
        return {
          name: typeof l.name === "string" && l.name.trim() ? l.name.trim().slice(0, 32) : "Layer " + (i + 1),
          colour: HEX.test(l.colour || "") ? l.colour.toLowerCase() : blankLayer(i).colour,
          keys: keys.map((a) => cleanAction(a, count)),
        };
      }),
    };
  }

  // After removing a layer, fix up every key that points at a layer.
  function removeLayer(config, index) {
    if (config.layers.length <= 1) return config;
    config.layers.splice(index, 1);
    for (const layer of config.layers) {
      layer.keys = layer.keys.map((a) => {
        if (a.type !== "layer" && a.type !== "momentary") return a;
        if (a.layer === index) return none();
        if (a.layer > index) return Object.assign({}, a, { layer: a.layer - 1 });
        return a;
      });
    }
    if (config.start_layer >= config.layers.length) config.start_layer = 0;
    return config;
  }

  // What a key does on a layer, following "transparent" down to the base.
  function resolve(config, layer, keyIndex) {
    let a = config.layers[layer].keys[keyIndex];
    if (a.type === "transparent") a = layer !== 0 ? config.layers[0].keys[keyIndex] : none();
    if (a.type === "transparent") a = none();
    return a;
  }

  // Mirrors Engine.key_colour in the firmware.
  function keyColour(config, layer, keyIndex) {
    let a = config.layers[layer].keys[keyIndex];
    if (a.type === "transparent") a = resolve(config, layer, keyIndex);
    if (a.colour) return a.colour;
    if ((a.type === "layer" || a.type === "momentary") && config.layers[a.layer]) return config.layers[a.layer].colour;
    if (a.type === "none") return null;
    return config.layers[layer].colour;
  }

  function actionLabel(config, a) {
    if (a.label) return a.label;
    switch (a.type) {
      case "key": return K.shortcutLabel(a.codes);
      case "media": return (K.MEDIA_BY_CODE.get(a.code) || { label: "Media" }).label;
      case "layer": return "→ " + (config.layers[a.layer] ? config.layers[a.layer].name : "?");
      case "momentary": return "Hold " + (config.layers[a.layer] ? config.layers[a.layer].name : "?");
      case "cycle": return "Next layer";
      case "transparent": return "(as base)";
      default: return "";
    }
  }

  function actionDetail(config, a) {
    switch (a.type) {
      case "key": return a.label ? K.shortcutLabel(a.codes) : "";
      case "media": return a.label ? (K.MEDIA_BY_CODE.get(a.code) || { label: "" }).label : "";
      case "layer": return "switch layer";
      case "momentary": return "while held";
      case "cycle": return "cycle layers";
      default: return "";
    }
  }

  const api = {
    NUM_KEYS, MAX_LAYERS, CONFIG_VERSION, ACTION_TYPES,
    defaultConfig, blankLayer, normalise, removeLayer, resolve, keyColour, actionLabel, actionDetail,
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.KeybowConfig = api;
})(typeof window !== "undefined" ? window : globalThis);
