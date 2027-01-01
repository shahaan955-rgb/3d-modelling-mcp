import test from "node:test";
import assert from "node:assert/strict";
import { buildStlText, buildGlbBuffer } from "../src/mesh-exports.js";

const trianglePart={
  name:"triangle",
  color:"#27a8e0",
  position:[0,0,0],
  rotation:[0,0,0],
  scale:[1,1,1],
  material:{metallic:0.2,roughness:0.4},
  mesh:{vertices:[[0,0,0],[1,0,0],[0,1,0]],faces:[[1,2,3]]}
};
const getMesh=part=>part.mesh;
const transform=(point)=>point;

test("STL exporter writes a valid ASCII triangle solid",()=>{
  const stl=buildStlText([trianglePart],getMesh,transform);
  assert.match(stl,/^solid MORPHIX/);
  assert.match(stl,/facet normal/);
  assert.match(stl,/vertex 1\.000000 0\.000000 0\.000000/);
  assert.match(stl,/endsolid MORPHIX/);
});

test("GLB exporter writes a version 2 binary glTF container",()=>{
  const glb=buildGlbBuffer([trianglePart],getMesh,transform);
  assert.equal(glb.readUInt32LE(0),0x46546c67);
  assert.equal(glb.readUInt32LE(4),2);
  assert.equal(glb.readUInt32LE(8),glb.length);
  const jsonLength=glb.readUInt32LE(12);
  assert.equal(glb.readUInt32LE(16),0x4e4f534a);
  const json=JSON.parse(glb.subarray(20,20+jsonLength).toString("utf8").trim());
  assert.equal(json.asset.version,"2.0");
  assert.equal(json.meshes.length,1);
  assert.equal(json.accessors.length,3);
  assert.equal(json.materials[0].name,"triangle");
});
