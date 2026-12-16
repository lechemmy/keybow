// Run: node --test tests/
const test = require("node:test");
const assert = require("node:assert");
const K = require("../app/keys.js");
const C = require("../app/config.js");

test("default layout matches the requested layer keys", () => {
  const c = C.defaultConfig();
  assert.strictEqual(c.layers.length, 4);
  for (const layer of c.layers) {
    assert.deepStrictEqual(layer.keys[0], { type: "layer", layer: 0 });
    assert.deepStrictEqual(layer.keys[4], { type: "layer", layer: 1 });
    assert.deepStrictEqual(layer.keys[8], { type: "layer", layer: 2 });
    assert.deepStrictEqual(layer.keys[12], { type: "momentary", layer: 3 });
    assert.strictEqual(layer.keys.length, 16);
  }
});

test("normalise keeps a valid config unchanged", () => {
  const c = C.defaultConfig();
  assert.deepStrictEqual(C.normalise(JSON.parse(JSON.stringify(c))), c);
});

test("normalise repairs bad input", () => {
  const c = C.normalise({ layers: [{ keys: [{ type: "bogus" }, { type: "key", codes: [] }, { type: "layer", layer: 7 }] }], brightness: 5 });
  assert.strictEqual(c.brightness, 0.5);
  assert.strictEqual(c.layers[0].keys.length, 16);
  assert.strictEqual(c.layers[0].keys[0].type, "none");
  assert.strictEqual(c.layers[0].keys[1].type, "none");
  assert.strictEqual(c.layers[0].keys[2].layer, 0);
  assert.throws(() => C.normalise({}));
});

test("removing a layer fixes keys that point at layers", () => {
  const c = C.defaultConfig();
  C.removeLayer(c, 1);
  assert.strictEqual(c.layers.length, 3);
  assert.strictEqual(c.layers[0].keys[4].type, "none");
  assert.deepStrictEqual(c.layers[0].keys[8], { type: "layer", layer: 1 });
  assert.deepStrictEqual(c.layers[0].keys[12], { type: "momentary", layer: 2 });
});

test("shortcut labels use Mac symbols in menu order", () => {
  const z = K.BY_DOM.get("KeyZ").code;
  assert.strictEqual(K.shortcutLabel([0xe3, 0xe1, z]), "⇧⌘Z");
  assert.strictEqual(K.shortcutLabel([0xe0, 0xe2, K.BY_DOM.get("ArrowUp").code]), "⌃⌥↑");
  assert.strictEqual(K.shortcutLabel([0xe3]), "Command");
});

test("browser key events become HID codes", () => {
  assert.deepStrictEqual(K.codesFromEvent({ code: "KeyC", metaKey: true }), { codes: [0xe3, 0x06] });
  assert.deepStrictEqual(K.codesFromEvent({ code: "F13" }), { codes: [0x68] });
  assert.deepStrictEqual(K.codesFromEvent({ code: "ShiftLeft", shiftKey: true }), { pending: [0xe1] });
  assert.strictEqual(K.codesFromEvent({ code: "Fn" }), null);
});

test("HID codes are unique and in range", () => {
  const codes = K.KEYS.map((k) => k.code);
  assert.strictEqual(new Set(codes).size, codes.length);
  for (const c of codes) assert.ok(c > 0 && c < 0xe0);
  assert.strictEqual(K.BY_DOM.get("F24").code, 0x73);
  assert.strictEqual(K.BY_DOM.get("F12").code, 0x45);
  assert.strictEqual(K.BY_DOM.get("Digit0").code, 0x27);
});

test("key colours follow the firmware rules", () => {
  const c = C.defaultConfig();
  assert.strictEqual(C.keyColour(c, 0, 4), c.layers[1].colour);
  assert.strictEqual(C.keyColour(c, 0, 1), c.layers[0].colour);
  c.layers[0].keys[1] = { type: "none" };
  assert.strictEqual(C.keyColour(c, 0, 1), null);
});
