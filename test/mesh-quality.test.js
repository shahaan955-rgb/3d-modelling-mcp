import test from "node:test";
import assert from "node:assert/strict";
import { analyzeMeshQuality } from "../src/mesh-quality.js";

const tetra={
  vertices:[[0,0,0],[1,0,0],[0,1,0],[0,0,1]],
  faces:[[1,3,2],[1,2,4],[2,3,4],[3,1,4]]
};

test("closed tetrahedron reports consistent manifold topology and volume",()=>{
  const report=analyzeMeshQuality(tetra);
  assert.equal(report.topology.closedManifold,true);
  assert.equal(report.topology.boundaryEdges,0);
  assert.equal(report.topology.nonManifoldEdges,0);
  assert.equal(report.topology.inconsistentWindingEdges,0);
  assert.equal(report.volume,Number((1/6).toFixed(6)));
  assert.equal(report.integrity.invalidFaces,0);
});

test("open triangle reports boundary edges and no closed volume",()=>{
  const report=analyzeMeshQuality({vertices:[[0,0,0],[1,0,0],[0,1,0]],faces:[[1,2,3]]});
  assert.equal(report.topology.boundaryEdges,3);
  assert.equal(report.topology.closedManifold,false);
  assert.equal(report.volume,null);
});

test("invalid indices, repeated vertices and duplicate faces are reported",()=>{
  const report=analyzeMeshQuality({
    vertices:[[0,0,0],[1,0,0],[0,1,0]],
    faces:[[1,2,3],[3,2,1],[1,1,2],[0,2,3]]
  });
  assert.equal(report.integrity.duplicateFaces,1);
  assert.equal(report.integrity.invalidFaces,1);
  assert.equal(report.integrity.degenerateFaces,1);
  assert.ok(report.warnings.length>=3);
});

test("non-manifold shared edges are detected",()=>{
  const report=analyzeMeshQuality({
    vertices:[[0,0,0],[1,0,0],[0,1,0],[0,-1,0],[0,0,1]],
    faces:[[1,2,3],[2,1,4],[1,2,5]]
  });
  assert.equal(report.topology.nonManifoldEdges,1);
  assert.equal(report.topology.closedManifold,false);
});

test("non-finite coordinates are reported without crashing",()=>{
  const report=analyzeMeshQuality({vertices:[[0,0,0],[1,0,0],[0,Infinity,0]],faces:[[1,2,3]]});
  assert.equal(report.integrity.nonFiniteVertices,undefined);
  assert.equal(report.warnings.some(w=>w.includes("non-finite")),true);
  assert.equal(report.integrity.invalidFaces,1);
});
