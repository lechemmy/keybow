/* global KeybowKeys, KeybowConfig, KEYBOW_FIRMWARE */
(function () {
  "use strict";
  const K = KeybowKeys;
  const C = KeybowConfig;
  const STORAGE_KEY = "keybow-configurator:v1";
  const CONFIG_NAME = "keybow_config.json";
  const FIRMWARE_MARKER = "# KEYBOW-CONFIGURATOR-FIRMWARE";

  const $ = (id) => document.getElementById(id);

  let config = loadStored() || C.defaultConfig();
  let layer = 0;
  let selected = 0;
  let clipboard = null;
  let dirHandle = null;

  // ---------------------------------------------------------------- storage

  function loadStored() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? C.normalise(JSON.parse(raw)) : null;
    } catch (e) {
      return null;
    }
  }

  function changed() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch (e) { /* private mode: ignore */ }
    render();
  }

  function setStatus(text, kind) {
    const el = $("status");
    el.textContent = text || "";
    el.className = "status" + (text ? " show " + (kind || "info") : "");
  }

  // ---------------------------------------------------------------- rendering

  function render() {
    if (layer >= config.layers.length) layer = config.layers.length - 1;
    renderTabs();
    renderGrid();
    renderEditor();
    renderSettings();
  }

  function renderTabs() {
    const tabs = $("layer-tabs");
    tabs.innerHTML = "";
    config.layers.forEach((l, i) => {
      const b = document.createElement("button");
      b.className = "layer-tab" + (i === layer ? " active" : "");
      b.innerHTML = '<span class="dot"></span><span></span>';
      b.querySelector(".dot").style.background = l.colour;
      b.querySelector("span:last-child").textContent = i + 1 + ". " + l.name;
      b.onclick = () => { layer = i; render(); };
      tabs.appendChild(b);
    });
    if (config.layers.length < C.MAX_LAYERS) {
      const add = document.createElement("button");
      add.className = "layer-tab";
      add.textContent = "+ Add layer";
      add.id = "btn-add-layer";
      add.onclick = () => {
        config.layers.push(C.blankLayer(config.layers.length));
        layer = config.layers.length - 1;
        changed();
      };
      tabs.appendChild(add);
    }
    $("layer-name").value = config.layers[layer].name;
    $("layer-colour").value = config.layers[layer].colour;
    $("btn-remove-layer").disabled = config.layers.length <= 1;
  }

  function renderGrid() {
    const grid = $("grid");
    grid.innerHTML = "";
    $("device").className = "device rot-" + config.rotation;
    for (let i = 0; i < C.NUM_KEYS; i++) {
      const a = config.layers[layer].keys[i];
      const el = document.createElement("div");
      el.className = "key" + (i === selected ? " selected" : "");
      el.setAttribute("role", "gridcell");
      el.dataset.index = i;
      const colour = C.keyColour(config, layer, i);
      const glow = document.createElement("div");
      glow.className = "glow";
      if (colour) glow.style.background = "radial-gradient(circle at 50% 40%, " + colour + ", " + shade(colour, 0.45) + ")";
      el.appendChild(glow);
      const label = document.createElement("div");
      label.className = "label";
      label.textContent = C.actionLabel(config, a);
      el.appendChild(label);
      const detail = C.actionDetail(config, a);
      if (detail && detail.toLowerCase() !== label.textContent.toLowerCase()) {
        const d = document.createElement("div");
        d.className = "detail";
        d.textContent = detail;
        el.appendChild(d);
      }
      const badge = document.createElement("div");
      badge.className = "badge";
      badge.textContent = "R" + (Math.floor(i / 4) + 1) + "·" + ((i % 4) + 1);
      el.appendChild(badge);
      el.onclick = () => { selected = i; render(); };
      grid.appendChild(el);
    }
  }

  function shade(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f), g = Math.round(((n >> 8) & 255) * f), b = Math.round((n & 255) * f);
    return "rgb(" + r + "," + g + "," + b + ")";
  }

  const HELP = {
    none: "The key does nothing on this layer.",
    key: "Sends the key and its modifiers. They stay down while you hold the Keybow key.",
    media: "Media and system keys: play, volume, brightness and eject.",
    layer: "Tap to switch to that layer. It stays until you switch again.",
    momentary: "Hold to use that layer. Let go to return to where you were.",
    cycle: "Each tap moves to the next layer, then back to the first.",
    transparent: "Uses whatever this key does on the layer you were on. Handy on a hold layer.",
  };

  function renderEditor() {
    const a = currentAction();
    const row = Math.floor(selected / 4) + 1, col = (selected % 4) + 1;
    $("editor-title").textContent = "Row " + row + ", key " + col + " on " + config.layers[layer].name;
    $("action-type").value = a.type;
    $("panel-key").classList.toggle("show", a.type === "key");
    $("panel-media").classList.toggle("show", a.type === "media");
    $("panel-layer").classList.toggle("show", a.type === "layer" || a.type === "momentary");
    $("type-help").textContent = HELP[a.type] || "";

    if (a.type === "key") {
      const { mods, keys } = K.splitCodes(a.codes);
      document.querySelectorAll("#mods input").forEach((box) => {
        box.checked = mods.has(Number(box.value));
        box.parentElement.classList.toggle("on", box.checked);
      });
      $("key-select").value = keys.length ? String(keys[0]) : "";
      $("capture-text").textContent = K.shortcutLabel(a.codes) || "Click here, then press the shortcut";
    }
    if (a.type === "media") $("media-select").value = String(a.code);
    if (a.type === "layer" || a.type === "momentary") {
      fillLayerSelect($("layer-select"));
      $("layer-select").value = String(a.layer);
    }
    $("key-label").value = a.label || "";
    const auto = !a.colour;
    $("key-colour-auto").checked = auto;
    $("key-colour").disabled = auto;
    $("key-colour").value = a.colour || C.keyColour(config, layer, selected) || "#000000";
    $("btn-paste-key").disabled = !clipboard;
  }

  function fillLayerSelect(select) {
    const value = select.value;
    select.innerHTML = "";
    config.layers.forEach((l, i) => {
      const o = document.createElement("option");
      o.value = String(i);
      o.textContent = i + 1 + ". " + l.name;
      select.appendChild(o);
    });
    if (value) select.value = value;
  }

  function renderSettings() {
    $("brightness").value = Math.round(config.brightness * 100);
    $("brightness-value").textContent = Math.round(config.brightness * 100) + "%";
    $("press-colour").value = config.press_colour;
    $("rotation").value = String(config.rotation);
    fillLayerSelect($("start-layer"));
    $("start-layer").value = String(config.start_layer);
  }

  // ---------------------------------------------------------------- editing

  function currentAction() {
    return config.layers[layer].keys[selected];
  }

  function setAction(a) {
    config.layers[layer].keys[selected] = a;
    changed();
  }

  // Keep label and colour when the action changes.
  function withExtras(a) {
    const old = currentAction();
    if (old.colour) a.colour = old.colour;
    return a;
  }

  function buildStaticControls() {
    const mods = $("mods");
    K.MAC_ORDER.forEach((code) => {
      const m = K.MODIFIERS.find((x) => x.code === code);
      const label = document.createElement("label");
      label.title = m.name;
      label.innerHTML = '<input type="checkbox" value="' + code + '">' + m.label + " " + m.name;
      label.querySelector("input").onchange = updateShortcutFromControls;
      mods.appendChild(label);
    });

    const ks = $("key-select");
    const none = document.createElement("option");
    none.value = "";
    none.textContent = "(modifier only)";
    ks.appendChild(none);
    const groups = {};
    K.KEYS.forEach((k) => {
      if (!groups[k.group]) {
        groups[k.group] = document.createElement("optgroup");
        groups[k.group].label = k.group;
        ks.appendChild(groups[k.group]);
      }
      const o = document.createElement("option");
      o.value = String(k.code);
      o.textContent = k.label;
      groups[k.group].appendChild(o);
    });
    ks.onchange = updateShortcutFromControls;

    const ms = $("media-select");
    K.MEDIA.forEach((m) => {
      const o = document.createElement("option");
      o.value = String(m.code);
      o.textContent = m.short + "  " + m.label;
      ms.appendChild(o);
    });
    ms.onchange = () => {
      const a = currentAction();
      setAction(Object.assign({}, a, { code: Number(ms.value) }));
    };

    $("layer-select").onchange = () => {
      const a = currentAction();
      setAction(Object.assign({}, a, { layer: Number($("layer-select").value) }));
    };

    $("action-type").onchange = () => {
      const type = $("action-type").value;
      let a = { type };
      if (type === "key") a.codes = [K.BY_DOM.get("KeyA").code];
      if (type === "media") a.code = K.MEDIA[0].code;
      if (type === "layer" || type === "momentary") a.layer = Math.min(layer + 1, config.layers.length - 1);
      setAction(withExtras(a));
    };

    const cap = $("capture");
    cap.addEventListener("keydown", (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      const result = K.codesFromEvent(ev);
      if (!result) {
        $("capture-text").textContent = "That key can't be sent by the Keybow";
        return;
      }
      if (result.pending) {
        $("capture-text").textContent = K.shortcutLabel(result.pending) + "…";
        return;
      }
      const a = currentAction();
      setAction(Object.assign({}, a, { codes: result.codes }));
      cap.blur();
    });
    cap.addEventListener("focus", () => { $("capture-text").textContent = "Press the shortcut now…"; });
    cap.addEventListener("blur", () => renderEditor());

    $("key-label").oninput = () => {
      const a = Object.assign({}, currentAction());
      const v = $("key-label").value.trim();
      if (v) a.label = v; else delete a.label;
      config.layers[layer].keys[selected] = a;
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)); } catch (e) { /* ignore */ }
      renderGrid();
    };
    $("key-colour-auto").onchange = () => {
      const a = Object.assign({}, currentAction());
      if ($("key-colour-auto").checked) delete a.colour;
      else a.colour = $("key-colour").value;
      setAction(a);
    };
    $("key-colour").oninput = () => {
      setAction(Object.assign({}, currentAction(), { colour: $("key-colour").value }));
    };

    $("btn-copy-key").onclick = () => {
      clipboard = JSON.parse(JSON.stringify(currentAction()));
      setStatus("Key copied. Select another key and press Paste.", "info");
      renderEditor();
    };
    $("btn-paste-key").onclick = () => {
      if (clipboard) setAction(JSON.parse(JSON.stringify(clipboard)));
    };
    $("btn-clear-key").onclick = () => setAction({ type: "none" });

    $("layer-name").oninput = () => {
      config.layers[layer].name = $("layer-name").value.trim() || "Layer " + (layer + 1);
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)); } catch (e) { /* ignore */ }
      renderTabs();
      renderGrid();
      $("layer-name").focus();
    };
    $("layer-colour").oninput = () => {
      config.layers[layer].colour = $("layer-colour").value;
      changed();
    };
    $("btn-remove-layer").onclick = () => {
      if (config.layers.length <= 1) return;
      if (!window.confirm("Remove layer \"" + config.layers[layer].name + "\"? Keys that switch to it will be cleared.")) return;
      C.removeLayer(config, layer);
      layer = Math.max(0, layer - 1);
      changed();
    };

    $("brightness").oninput = () => { config.brightness = Number($("brightness").value) / 100; changed(); };
    $("press-colour").oninput = () => { config.press_colour = $("press-colour").value; changed(); };
    $("rotation").onchange = () => { config.rotation = Number($("rotation").value); changed(); };
    $("start-layer").onchange = () => { config.start_layer = Number($("start-layer").value); changed(); };

    // Arrow keys move the selection when not typing.
    document.addEventListener("keydown", (ev) => {
      const tag = (ev.target.tagName || "").toLowerCase();
      if (["input", "select", "textarea"].includes(tag) || ev.target.id === "capture") return;
      const moves = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 };
      if (moves[ev.key] !== undefined) {
        const next = selected + moves[ev.key];
        if (next >= 0 && next < C.NUM_KEYS) { selected = next; render(); ev.preventDefault(); }
      }
    });
  }

  function updateShortcutFromControls() {
    const codes = [];
    document.querySelectorAll("#mods input").forEach((box) => {
      box.parentElement.classList.toggle("on", box.checked);
      if (box.checked) codes.push(Number(box.value));
    });
    const key = $("key-select").value;
    if (key) codes.push(Number(key));
    if (!codes.length) return;
    setAction(Object.assign({}, currentAction(), { codes }));
  }

  // ---------------------------------------------------------------- files

  function configText() {
    return JSON.stringify(C.normalise(config), null, 1) + "\n";
  }

  function download(name, text) {
    const blob = new Blob([text], { type: name.endsWith(".json") ? "application/json" : "text/x-python" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function saveLayout() {
    const text = configText();
    if (window.showSaveFilePicker) {
      try {
        const handle = await window.showSaveFilePicker({
          suggestedName: "keybow-layout.json",
          types: [{ description: "Keybow layout", accept: { "application/json": [".json"] } }],
        });
        const w = await handle.createWritable();
        await w.write(text);
        await w.close();
        setStatus("Saved " + handle.name + ".", "ok");
        return;
      } catch (e) {
        if (e.name === "AbortError") return;
      }
    }
    download("keybow-layout.json", text);
    setStatus("Layout downloaded as keybow-layout.json.", "ok");
  }

  function openLayout(file) {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        config = C.normalise(JSON.parse(reader.result));
        layer = 0;
        selected = 0;
        changed();
        setStatus("Opened " + file.name + ". Write to Keybow to use it.", "ok");
      } catch (e) {
        setStatus("Couldn't open " + file.name + ": " + e.message, "error");
      }
    };
    reader.readAsText(file);
  }

  // Remember the CIRCUITPY folder between visits (Chrome and Edge only).
  function idb(mode, fn) {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open("keybow-configurator", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("handles");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        try {
          const tx = req.result.transaction("handles", mode);
          const r = fn(tx.objectStore("handles"));
          tx.oncomplete = () => resolve(r && r.result);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        } catch (e) {
          reject(e);
        }
      };
    });
  }

  async function exists(dir, name, kind) {
    try {
      if (kind === "dir") await dir.getDirectoryHandle(name);
      else await dir.getFileHandle(name);
      return true;
    } catch (e) {
      return false;
    }
  }

  async function readText(dir, name) {
    try {
      const f = await (await dir.getFileHandle(name)).getFile();
      return await f.text();
    } catch (e) {
      return null;
    }
  }

  async function writeText(dir, name, text) {
    const handle = await dir.getFileHandle(name, { create: true });
    const w = await handle.createWritable();
    await w.write(text);
    await w.close();
  }

  async function getDrive() {
    if (!dirHandle) {
      try { dirHandle = await idb("readonly", (s) => s.get("circuitpy")); } catch (e) { dirHandle = null; }
    }
    if (dirHandle) {
      try {
        let p = await dirHandle.queryPermission({ mode: "readwrite" });
        if (p !== "granted") p = await dirHandle.requestPermission({ mode: "readwrite" });
        if (p === "granted" && (await exists(dirHandle, "boot_out.txt"))) return dirHandle;
      } catch (e) { /* drive unplugged or handle stale */ }
    }
    setStatus("Choose the CIRCUITPY drive in the window that opens.", "info");
    dirHandle = await window.showDirectoryPicker({ id: "circuitpy", mode: "readwrite" });
    try { await idb("readwrite", (s) => s.put(dirHandle, "circuitpy")); } catch (e) { /* ignore */ }
    return dirHandle;
  }

  async function writeToKeybow() {
    if (!window.showDirectoryPicker) {
      setStatus(
        "This browser can't write to drives directly (Safari and Firefox can't). Use Download files and copy code.py and keybow_config.json onto CIRCUITPY, or open this page in Chrome or Edge.",
        "error"
      );
      return;
    }
    let dir;
    try {
      dir = await getDrive();
    } catch (e) {
      if (e.name === "AbortError") setStatus("", "");
      else setStatus("Couldn't open the drive: " + e.message, "error");
      return;
    }
    try {
      if (!(await exists(dir, "boot_out.txt"))) {
        dirHandle = null;
        setStatus("\"" + dir.name + "\" doesn't look like the CIRCUITPY drive (no boot_out.txt). Nothing was written. Try again and pick CIRCUITPY.", "error");
        return;
      }
      const notes = [];
      if (document.getElementById("write-firmware").checked) {
        const current = await readText(dir, "code.py");
        if (current !== null && !current.includes(FIRMWARE_MARKER) && !(await exists(dir, "code_before_configurator.py"))) {
          await writeText(dir, "code_before_configurator.py", current);
          notes.push("Your old code.py was kept as code_before_configurator.py.");
        }
        if (current !== KEYBOW_FIRMWARE) await writeText(dir, "code.py", KEYBOW_FIRMWARE);
      }
      await writeText(dir, CONFIG_NAME, configText());

      let lib = null;
      try { lib = await dir.getDirectoryHandle("lib"); } catch (e) { lib = null; }
      const missing = [];
      for (const name of ["adafruit_hid", "adafruit_is31fl3731"]) {
        if (!lib || !(await exists(lib, name, "dir"))) missing.push(name);
      }
      if (missing.length) {
        setStatus("Written, but lib/ is missing " + missing.join(" and ") + ". Copy them from the CircuitPython library bundle (see the README) or the keys won't work.", "error");
        return;
      }
      setStatus("Written to " + dir.name + ". The Keybow restarts with the new layout in a second or two. " + notes.join(" "), "ok");
    } catch (e) {
      setStatus("Writing failed: " + e.message, "error");
    }
  }

  function downloadFiles() {
    download("code.py", KEYBOW_FIRMWARE);
    setTimeout(() => download(CONFIG_NAME, configText()), 300);
    setStatus("Downloaded code.py and keybow_config.json. Copy both onto the CIRCUITPY drive, replacing the old ones.", "ok");
  }

  // ---------------------------------------------------------------- start

  function init() {
    buildStaticControls();
    $("btn-new").onclick = () => {
      if (!window.confirm("Start again from the default layout? Unsaved changes will be lost.")) return;
      config = C.defaultConfig();
      layer = 0;
      selected = 0;
      changed();
      setStatus("Started a new layout.", "info");
    };
    $("btn-open").onclick = () => $("file-open").click();
    $("file-open").onchange = (ev) => {
      if (ev.target.files[0]) openLayout(ev.target.files[0]);
      ev.target.value = "";
    };
    $("btn-save").onclick = saveLayout;
    $("btn-download").onclick = downloadFiles;
    $("btn-write").onclick = writeToKeybow;
    if (!window.showDirectoryPicker) {
      $("btn-write").title = "Needs Chrome or Edge. In other browsers use Download files.";
    }
    render();
  }

  init();
})();
