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
    for (const detail of ["low","medium","high"]) {
      const parts=createPresetParts(type,detail);
      assert.ok(parts.length>0 && parts.length<=180, type+" exceeds component limit at "+detail);
      const componentNames=parts.map(part=>part.name);
      assert.equal(new Set(componentNames).size,componentNames.length,type+" has duplicate component names at "+detail);
      assert.ok(componentNames.every(name=>typeof name==="string" && name.length>0),type+" has unnamed components at "+detail);
      for (const p of parts) {
        assert.ok(["cube","rounded_box","sphere","ico_sphere","cylinder","cone","torus","plane"].includes(p.primitive));
        assert.equal(p.position.length,3);
        assert.equal(p.scale.length,3);
        assert.ok(p.scale.every(n=>Number.isFinite(n)&&n>0));
        assert.match(p.color,/^#[0-9a-fA-F]{6}$/);
      }
    }
  });
}

test("high-detail laptop has individual keycaps and functional-looking assemblies",()=>{
  const parts=createPresetParts("laptop","high",{style:"gaming",screen_angle:118});
  const names=new Set(parts.map(part=>part.name));
  assert.ok(parts.length>100 && parts.length<=180);
  assert.ok(parts.filter(part=>part.name.startsWith("keycap_")).length>=65);
  assert.ok(parts.filter(part=>part.name.startsWith("key_legend_")).length>=20);
  for(const name of [
    "unibody_aluminium_chassis","precision_glass_touchpad","display_aluminium_lid",
    "display_front_bezel","edge_to_edge_display_glass","hinge_barrel_-0_78",
    "rear_exhaust_grille","power_fingerprint_key","left_io_port_0","right_io_port_0"
  ]) assert.ok(names.has(name),"missing laptop assembly: "+name);
  assert.ok(parts.every(part=>part.primitive==="rounded_box"||part.primitive==="cylinder"||part.primitive==="sphere"));
  assert.equal(parts.find(part=>part.name==="unibody_aluminium_chassis").color,"#343b49");
});

test("laptop design style and lid angle affect generated model parameters",()=>{
  const silver=createPresetParts("laptop","medium",{style:"ultrabook",screen_angle:100});
  const gaming=createPresetParts("laptop","medium",{style:"gaming",screen_angle:125});
  const silverBody=silver.find(part=>part.name==="unibody_aluminium_chassis");
  const gamingBody=gaming.find(part=>part.name==="unibody_aluminium_chassis");
  const silverScreen=silver.find(part=>part.name==="display_front_bezel");
  const gamingScreen=gaming.find(part=>part.name==="display_front_bezel");
  assert.notEqual(silverBody.color,gamingBody.color);
  assert.notDeepEqual(silverScreen.position,gamingScreen.position);
  assert.notDeepEqual(silverScreen.rotation,gamingScreen.rotation);
});

test("smartphone and monitor presets use reusable bevelled product geometry",()=>{
  const phone=createPresetParts("smartphone","high");
  const monitor=createPresetParts("monitor","high");
  const phoneNames=new Set(phone.map(part=>part.name));
  const monitorNames=new Set(monitor.map(part=>part.name));
  assert.ok(phone.filter(part=>part.primitive==="rounded_box").length>=15);
  assert.ok(monitor.filter(part=>part.primitive==="rounded_box").length>=15);
  for(const name of ["rounded_unibody_frame","edge_to_edge_front_glass","rear_camera_island","rear_camera_ring_0","charging_port"])
    assert.ok(phoneNames.has(name),"missing phone assembly: "+name);
  for(const name of ["monitor_rear_chassis","front_bezel","wide_gamut_display_glass","monitor_stand_neck","rear_vent_strip"])
    assert.ok(monitorNames.has(name),"missing monitor assembly: "+name);
});
