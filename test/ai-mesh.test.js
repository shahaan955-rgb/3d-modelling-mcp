import test from "node:test";
import assert from "node:assert/strict";
import { createSculptMesh, sculptMesh, meshQuality } from "../src/ai-mesh.js";

test("sculpt bases create usable manifold-style triangle meshes",()=>{
  for(const base of ["sphere","head","torso","blob","stone","cube"]){
    const mesh=createSculptMesh(base,"medium");
    assert.ok(mesh.vertices.length>500);
    assert.ok(mesh.faces.length>900);
    assert.ok(mesh.vertices.every(p=>p.length===3&&p.every(Number.isFinite)));
    assert.ok(mesh.faces.every(f=>f.length===3&&f.every(i=>i>0&&i<=mesh.vertices.length)));
  }
});

test("clay and move brushes change geometry without mutating the source",()=>{
  const source=createSculptMesh("sphere","low");
  const before=source.vertices.map(p=>[...p]);
  const result=sculptMesh(source,[
    {brush:"clay",center:[0,0,1],radius:0.8,strength:0.25},
    {brush:"move",center:[0,0.2,1],direction:[0,1,0],radius:0.65,strength:0.12}
  ],"x");
  assert.notDeepEqual(result.vertices,before);
  assert.deepEqual(source.vertices,before);
});

test("all supported sculpt brushes run and quality reports bounds",()=>{
  const mesh=createSculptMesh("blob","low");
  const brushes=["clay","draw","inflate","move","pull","smooth","flatten","crease","pinch"];
  const result=sculptMesh(mesh,brushes.map((brush)=>({
    brush,center:[0,0,1],direction:[0,1,0],radius:0.7,strength:0.05
  })),"none");
  const quality=meshQuality(result);
  assert.ok(quality.vertices>0&&quality.faces>0&&quality.triangles>0);
  assert.equal(quality.degenerateFaces,0);
  assert.equal(quality.dimensions.length,3);
});

test("invalid brush names fail clearly",()=>{
  assert.throws(()=>sculptMesh(createSculptMesh("sphere","low"),[{brush:"unknown"}]),/Unsupported sculpt brush/);
});
