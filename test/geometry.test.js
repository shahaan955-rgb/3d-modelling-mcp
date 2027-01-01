import test from "node:test";
import assert from "node:assert/strict";
import { roundedBoxMesh, uvSphereMesh, extrudePolygonMesh, validateMesh } from "../src/geometry.js";
import { buildGlbBuffer, buildStlText } from "../src/mesh-exports.js";
import { createPresetParts } from "../src/model-library.js";

test("rounded box produces a finite closed bevelled mesh with expected bounds",()=>{
  const mesh=roundedBoxMesh(2,1,1.5,0.12,4);
  const report=validateMesh(mesh);
  assert.ok(mesh.vertices.length>100);
  assert.ok(mesh.faces.length>100);
  assert.equal(report.valid,true);
  assert.equal(report.nonFiniteVertices,0);
  assert.equal(report.invalidIndices,0);
  assert.equal(report.boundaryEdges,0);
  assert.equal(report.nonManifoldEdges,0);
  assert.equal(report.degenerateTriangles,0);
  assert.ok(Math.abs(report.bounds[0].min+1)<1e-6);
  assert.ok(Math.abs(report.bounds[0].max-1)<1e-6);
  assert.ok(Math.abs(report.bounds[1].min+0.5)<1e-6);
  assert.ok(Math.abs(report.bounds[1].max-0.5)<1e-6);
});

test("rounded box supports zero bevel and rejects invalid dimensions",()=>{
  const cube=roundedBoxMesh(1,1,1,0,2);
  assert.equal(validateMesh(cube).valid,true);
  assert.throws(()=>roundedBoxMesh(1,0,1,0.1,3),/finite positive/);
});

test("mesh validator catches invalid indices and non-finite coordinates",()=>{
  const report=validateMesh({
    vertices:[[0,0,0],[1,0,0],[0,1,0],[Number.NaN,0,0]],
    faces:[[1,2,3],[1,2,9]]
  });
  assert.equal(report.valid,false);
  assert.equal(report.nonFiniteVertices,1);
  assert.equal(report.invalidIndices,1);
  assert.ok(report.degenerateTriangles>=0);
});

test("high-detail laptop rounded components all pass mesh integrity checks",()=>{
  const parts=createPresetParts("laptop","high",{style:"workstation",screen_angle:112});
  const rounded=parts.filter(part=>part.primitive==="rounded_box");
  assert.ok(rounded.length>=150);
  for(const part of rounded){
    const mesh=roundedBoxMesh(part.width,part.height,part.depth,part.bevel_radius,part.bevel_segments);
    const report=validateMesh(mesh);
    assert.equal(report.valid,true,part.name+" has invalid geometry");
    assert.equal(report.boundaryEdges,0,part.name+" has open edges");
    assert.equal(report.nonManifoldEdges,0,part.name+" has non-manifold edges");
    assert.equal(report.degenerateTriangles,0,part.name+" has zero-area triangles");
  }
});

test("bevelled product geometry survives GLB and STL export",()=>{
  const mesh=roundedBoxMesh(1.8,0.12,1.1,0.05,4);
  const part={
    name:"precision_chassis",color:"#aeb8c4",position:[0,0,0],rotation:[0,0,0],scale:[1,1,1],
    material:{metallic:0.82,roughness:0.27},mesh
  };
  const glb=buildGlbBuffer([part],item=>item.mesh,point=>point);
  assert.equal(glb.readUInt32LE(0),0x46546c67);
  const jsonLength=glb.readUInt32LE(12);
  const json=JSON.parse(glb.subarray(20,20+jsonLength).toString("utf8").trim());
  assert.equal(json.meshes.length,1);
  assert.equal(json.materials[0].pbrMetallicRoughness.metallicFactor,0.82);
  assert.equal(json.materials[0].pbrMetallicRoughness.roughnessFactor,0.27);
  const stl=buildStlText([part],item=>item.mesh,point=>point);
  assert.match(stl,/solid MORPHIX/);
  assert.match(stl,/endsolid MORPHIX/);
  assert.ok((stl.match(/facet normal/g)||[]).length>100);
});

test("UV sphere has shared pole vertices, closed edges and no degenerate triangles",()=>{
  const sphere=uvSphereMesh(0.5,32,16);
  const report=validateMesh(sphere);
  assert.equal(report.valid,true);
  assert.equal(report.boundaryEdges,0);
  assert.equal(report.nonManifoldEdges,0);
  assert.equal(report.degenerateTriangles,0);
  assert.equal(report.triangles,960);
  assert.equal(report.vertices,482);
});

test("polygon extrusion creates closed solids from convex and concave outlines",()=>{
  const square=extrudePolygonMesh([[-1,-1],[1,-1],[1,1],[-1,1]],0.5);
  const squareReport=validateMesh(square);
  assert.equal(square.vertices.length,8);
  assert.equal(squareReport.valid,true);
  assert.equal(squareReport.boundaryEdges,0);
  assert.equal(squareReport.nonManifoldEdges,0);
  assert.equal(squareReport.degenerateTriangles,0);
  assert.equal(squareReport.triangles,12);

  const concave=extrudePolygonMesh([[0,0],[2,0],[2,1],[1,1],[1,2],[0,2]],0.8);
  const concaveReport=validateMesh(concave);
  assert.equal(concave.vertices.length,12);
  assert.equal(concaveReport.valid,true);
  assert.equal(concaveReport.boundaryEdges,0);
  assert.equal(concaveReport.nonManifoldEdges,0);
  assert.equal(concaveReport.degenerateTriangles,0);
  assert.equal(concaveReport.triangles,20);
});

test("polygon extrusion handles reversed outlines and rejects malformed shapes",()=>{
  const clockwise=extrudePolygonMesh([[0,2],[1,2],[1,1],[2,1],[2,0],[0,0]],1);
  const report=validateMesh(clockwise);
  assert.equal(report.valid,true);
  assert.equal(report.boundaryEdges,0);
  assert.equal(report.nonManifoldEdges,0);
  assert.throws(()=>extrudePolygonMesh([[0,0],[1,1],[0,1],[1,0]],1),/simple|triangulate|area/i);
  assert.throws(()=>extrudePolygonMesh([[0,0],[1,0],[1,1]],0),/positive/);
});
