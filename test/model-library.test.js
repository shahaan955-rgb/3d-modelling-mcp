import test from "node:test";
import assert from "node:assert/strict";
import { createPresetParts, MODEL_TYPES } from "../src/model-library.js";

test("preset catalogue contains a useful range of object types", () => {
  assert.ok(MODEL_TYPES.length >= 20);
  for (const required of ["laptop","car","sports_car","chair","house","monster","robot"]) {
    assert.ok(MODEL_TYPES.includes(required), "missing preset: "+required);
  }
});

for (const type of MODEL_TYPES) {
  test("creates valid non-empty geometry parts for "+type, () => {
    const parts=createPresetParts(type,"medium");
    assert.ok(parts.length>0 && parts.length<=60);
    for (const p of parts) {
      assert.ok(["cube","sphere","ico_sphere","cylinder","cone","torus","plane"].includes(p.primitive));
      assert.equal(p.position.length,3);
      assert.equal(p.scale.length,3);
      assert.ok(p.scale.every(n=>Number.isFinite(n)&&n>0));
      assert.match(p.color,/^#[0-9a-fA-F]{6}$/);
    }
  });
}
