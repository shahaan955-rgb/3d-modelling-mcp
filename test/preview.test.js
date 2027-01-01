import test from "node:test";
import assert from "node:assert/strict";
import { renderDetailedPreview } from "../src/preview.js";

const part={
  name:"test_cube",color:"#3978c8",position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],
  mesh:{vertices:[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
    faces:[[1,4,3,2],[5,6,7,8],[1,2,6,5],[2,3,7,6],[3,4,8,7],[4,1,5,8]]}
};
test("detailed preview contains isometric, front, side and top panels",()=>{
  const svg=renderDetailedPreview([part],"test cube",p=>p.mesh,p=>p);
  assert.match(svg,/ISOMETRIC/);
  assert.match(svg,/FRONT/);
  assert.match(svg,/SIDE/);
  assert.match(svg,/TOP/);
  assert.match(svg,/test cube/);
  assert.match(svg,/source faces/);
  assert.ok(svg.length>1500);
});
test("preview safely escapes a model title",()=>{
  const svg=renderDetailedPreview([part],'<script>alert(1)</script>',p=>p.mesh,p=>p);
  assert.doesNotMatch(svg,/<script>/);
  assert.match(svg,/&lt;script&gt;/);
});
