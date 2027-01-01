import test from "node:test";
import assert from "node:assert/strict";
import { createPresetParts } from "../src/model-library.js";

test("premium laptop preset creates a complete named product assembly",()=>{
  for(const detail of ["low","medium","high"]){
    const parts=createPresetParts("laptop",detail);
    assert.ok(parts.length>=35&&parts.length<=60);
    assert.ok(parts.some(p=>p.name==="unibody_lower_chassis"));
    assert.ok(parts.some(p=>p.name==="high_resolution_display_glass"));
    assert.ok(parts.some(p=>p.name==="individual_sculpted_keycap_array"));
    assert.ok(parts.some(p=>p.name==="left_right_precision_speaker_grilles"));
    assert.ok(parts.some(p=>p.name==="underside_thermal_vent_array"));
    for(const part of parts){
      assert.ok(part.mesh?.vertices?.length>0,part.name+" must contain explicit geometry");
      assert.ok(part.mesh?.faces?.length>0,part.name+" must contain faces");
      assert.ok(part.mesh.vertices.every(v=>v.length===3&&v.every(Number.isFinite)));
      assert.ok(part.mesh.faces.every(face=>face.length>=3&&face.every(index=>Number.isInteger(index)&&index>0&&index<=part.mesh.vertices.length)),part.name+" contains invalid face indices");
    }
  }
});

test("high laptop detail increases actual geometry instead of only changing a label",()=>{
  const count=detail=>createPresetParts("laptop",detail).reduce((sum,p)=>sum+p.mesh.vertices.length,0);
  assert.ok(count("high")>count("medium"));
  assert.ok(count("medium")>count("low"));
});
