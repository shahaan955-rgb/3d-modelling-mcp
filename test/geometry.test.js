import test from "node:test";
import assert from "node:assert/strict";
import { roundedBoxMesh, validateMesh } from "../src/geometry.js";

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
