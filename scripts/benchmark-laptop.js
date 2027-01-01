import { performance } from "node:perf_hooks";
import { createPresetParts } from "../src/model-library.js";
import { roundedBoxMesh, uvSphereMesh, validateMesh } from "../src/geometry.js";
import { buildGlbBuffer, buildStlText } from "../src/mesh-exports.js";
import { renderDetailedPreview } from "../src/preview.js";

function sphereMesh(radius = 0.5, segments = 32, rings = 16) {
  return uvSphereMesh(radius, segments, rings);
}

function cylinderMesh(radius = 0.5, height = 1, segments = 32) {
  const vertices = [], faces = [], half = height / 2;
  for (const y of [-half, half]) {
    for (let i = 0; i < segments; i++) {
      const angle = Math.PI * 2 * i / segments;
      vertices.push([radius * Math.cos(angle), y, radius * Math.sin(angle)]);
    }
  }
  const bottom = vertices.push([0, -half, 0]);
  const top = vertices.push([0, half, 0]);
  for (let i = 0; i < segments; i++) {
    const next = (i + 1) % segments;
    faces.push(
      [i + 1, next + 1, segments + next + 1, segments + i + 1],
      [bottom, next + 1, i + 1],
      [top, segments + i + 1, segments + next + 1]
    );
  }
  return { vertices, faces };
}

function makeMesh(part) {
  if (part.primitive === "rounded_box") {
    return roundedBoxMesh(part.width, part.height, part.depth, part.bevel_radius, part.bevel_segments);
  }
  if (part.primitive === "sphere") return sphereMesh(0.5, part.segments || 32, part.rings || 16);
  if (part.primitive === "cylinder") {
    return cylinderMesh(0.5, 1, part.segments || 32);
  }
  throw new Error("Unsupported laptop benchmark primitive: " + part.primitive);
}

function transformPoint(point, part) {
  let [x, y, z] = point;
  const scale = part.scale || [1, 1, 1];
  x *= scale[0]; y *= scale[1]; z *= scale[2];
  const rotation = (part.rotation || [0, 0, 0]).map(value => value * Math.PI / 180);
  let cosine = Math.cos(rotation[0]), sine = Math.sin(rotation[0]);
  [y, z] = [y * cosine - z * sine, y * sine + z * cosine];
  cosine = Math.cos(rotation[1]); sine = Math.sin(rotation[1]);
  [x, z] = [x * cosine + z * sine, -x * sine + z * cosine];
  cosine = Math.cos(rotation[2]); sine = Math.sin(rotation[2]);
  [x, y] = [x * cosine - y * sine, x * sine + y * cosine];
  const position = part.position || [0, 0, 0];
  return [x + position[0], y + position[1], z + position[2]];
}

if (global.gc) global.gc();
const startMemory = process.memoryUsage();
const totalStart = performance.now();

const presetStart = performance.now();
const sourceParts = createPresetParts("laptop", "high", {
  style: process.env.MORPHIX_LAPTOP_STYLE || "ultrabook",
  screen_angle: 110
});
const presetMs = performance.now() - presetStart;

const meshStart = performance.now();
const parts = sourceParts.map(part => ({ ...part, mesh: makeMesh(part) }));
const reports = parts.map(part => validateMesh(part.mesh));
const invalidParts = reports.map((report, index) => report.valid ? null : parts[index].name).filter(Boolean);
if (invalidParts.length) {
  throw new Error("Invalid laptop meshes: " + invalidParts.join(", "));
}
const meshMs = performance.now() - meshStart;

const exportStart = performance.now();
const glb = buildGlbBuffer(parts, part => part.mesh, transformPoint);
const stl = buildStlText(parts, part => part.mesh, transformPoint);
const exportMs = performance.now() - exportStart;

const previewStart = performance.now();
const preview = renderDetailedPreview(parts, "MORPHIX 1.4 Laptop Benchmark", part => part.mesh, transformPoint);
const previewMs = performance.now() - previewStart;

const finished = performance.now();
if (global.gc) global.gc();
const endMemory = process.memoryUsage();
const vertices = reports.reduce((sum, report) => sum + report.vertices, 0);
const faces = reports.reduce((sum, report) => sum + report.faces, 0);
const triangles = reports.reduce((sum, report) => sum + report.triangles, 0);
const summary = {
  model: "laptop",
  style: process.env.MORPHIX_LAPTOP_STYLE || "ultrabook",
  detail: "high",
  parts: parts.length,
  vertices,
  faces,
  triangles,
  glbBytes: glb.length,
  stlBytes: Buffer.byteLength(stl),
  previewBytes: Buffer.byteLength(preview),
  invalidParts: invalidParts.length,
  degenerateTriangles: reports.reduce((sum, report) => sum + report.degenerateTriangles, 0),
  generationMs: Number((finished - totalStart).toFixed(2)),
  stagesMs: {
    presetPlanning: Number(presetMs.toFixed(2)),
    geometryAndValidation: Number(meshMs.toFixed(2)),
    glbAndStlExport: Number(exportMs.toFixed(2)),
    fourAnglePreview: Number(previewMs.toFixed(2))
  },
  heapDeltaBytes: endMemory.heapUsed - startMemory.heapUsed,
  rssDeltaBytes: endMemory.rss - startMemory.rss,
  externalDeltaBytes: endMemory.external - startMemory.external,
  within60SecondTarget: finished - totalStart <= 60000
};
console.log(JSON.stringify(summary, null, 2));
if (summary.invalidParts > 0 || summary.degenerateTriangles > 0) {
  throw new Error("Laptop benchmark failed mesh integrity checks.");
}
if (!summary.within60SecondTarget) {
  throw new Error("High-detail laptop generation exceeded the 60-second target.");
}
