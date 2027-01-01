import test from "node:test";
import assert from "node:assert/strict";
import { createPresetParts, MODEL_TYPES, resolvePresetType } from "../src/model-library.js";

test("preset catalogue contains a useful range of object types", () => {
  assert.ok(MODEL_TYPES.length >= 20);
  for (const required of ["laptop","car","sports_car","chair","house","air_cooler","water_cooler","refrigerator","washing_machine","smartphone","monster","robot"]) {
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
      assert.ok(parts.every(part=>typeof part.group==="string" && part.group.length>0),type+" has ungrouped components at "+detail);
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

test("AI-first house preset contains architectural assemblies",()=>{
  const parts=createPresetParts("house","high");
  const names=new Set(parts.map(part=>part.name));
  assert.ok(parts.length>=70 && parts.length<=180);
  for(const name of [
    "reinforced_foundation","front_outer_pier_-1","front_window_sill_wall_-1","door_header","rear_wall","entrance_door",
    "front_window_glass_-0_91","side_window_header_-1","pitched_roof_panel_-1","roof_ridge_cap",
    "brick_chimney","porch_canopy"
  ]) assert.ok(names.has(name),"missing architectural component: "+name);
});

test("AI-first appliance presets contain their defining assemblies",()=>{
  const cooler=createPresetParts("air_cooler","high");
  const water=createPresetParts("water_cooler","high");
  const fridge=createPresetParts("refrigerator","high");
  const washer=createPresetParts("washing_machine","high");
  for(const list of [cooler,water,fridge,washer]) {
    assert.ok(list.length>=15 && list.length<=180);
    assert.equal(new Set(list.map(part=>part.name)).size,list.length);
  }
  const coolerNames=new Set(cooler.map(part=>part.name));
  for(const name of ["evaporative_honeycomb_pad","fan_rotor_hub","fan_blade_0","air_direction_louver_0","lower_water_reservoir","digital_control_display","swivel_caster_-0_64_-0_38"])
    assert.ok(coolerNames.has(name),"missing air cooler component: "+name);
  const waterNames=new Set(water.map(part=>part.name));
  for(const name of ["water_bottle","water_tap_-0_2","water_tap_0_2","drip_tray_frame","lower_storage_door"])
    assert.ok(waterNames.has(name),"missing water cooler component: "+name);
  const fridgeNames=new Set(fridge.map(part=>part.name));
  for(const name of ["upper_fresh_food_door","lower_freezer_door","door_vertical_handle_-0_59","interior_shelf_-0_22"])
    assert.ok(fridgeNames.has(name),"missing refrigerator component: "+name);
  const washerNames=new Set(washer.map(part=>part.name));
  for(const name of ["washer_outer_cabinet","washer_door_outer_ring","washer_door_glass","washer_inner_drum","detergent_drawer"])
    assert.ok(washerNames.has(name),"missing washing machine component: "+name);
});

test("AI natural-language asset routing resolves common object names and respects explicit types",()=>{
  const cases=[
    ["Design a portable desert air cooler with a blue cabinet","air_cooler"],
    ["Create a water dispenser with two taps","water_cooler"],
    ["Build a modern house with a gabled roof","house"],
    ["Make a two-door fridge","refrigerator"],
    ["Create a front load washer","washing_machine"],
    ["Design a premium mobile phone","smartphone"],
    ["Make me a thin laptop","laptop"],
    ["Create an ergonomic office chair","chair"]
  ];
  for(const [prompt,expected] of cases)
    assert.equal(resolvePresetType(prompt),expected,prompt);
  assert.equal(resolvePresetType("a custom castle with towers"),null);
  assert.equal(resolvePresetType("a custom castle","air_cooler"),"air_cooler");
});

test("architectural and appliance components carry semantic PBR material values",()=>{
  const house=createPresetParts("house","high");
  const cooler=createPresetParts("air_cooler","high");
  const glass=house.find(part=>part.name==="front_window_glass_-0_91");
  const door=house.find(part=>part.name==="entrance_door");
  const fan=cooler.find(part=>part.name==="fan_rotor_hub");
  const pad=cooler.find(part=>part.name==="evaporative_honeycomb_pad");
  assert.ok(glass.material && Number.isFinite(glass.material.roughness));
  assert.ok(door.material && Number.isFinite(door.material.roughness));
  assert.ok(fan.material && fan.material.metallic>0.4);
  assert.ok(pad.material && Number.isFinite(pad.material.metallic));
});
