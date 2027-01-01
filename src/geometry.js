const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function samplesForAxis(halfExtent, radius, bevelSegments) {
  const core = Math.max(0, halfExtent - radius);
  const values = [];
  const add = value => {
    if (!values.some(existing => Math.abs(existing - value) < 1e-9)) values.push(value);
  };
  for (let i = 0; i <= bevelSegments; i++) {
    add(-halfExtent + (core + halfExtent) * i / bevelSegments);
  }
  add(-core);
  add(0);
  add(core);
  for (let i = 0; i <= bevelSegments; i++) {
    add(core + (halfExtent - core) * i / bevelSegments);
  }
  return values.sort((a, b) => a - b);
}

/**
 * Build a closed, bevelled cuboid. Dimensions are expressed in local model units.
 * Faces share vertices, so the GLB normal builder can produce smooth bevels.
 */
export function roundedBoxMesh(width = 1, height = 1, depth = 1, radius = 0.04, bevelSegments = 3) {
  const dimensions = [width, height, depth].map(value => Number(value));
  if (!dimensions.every(value => Number.isFinite(value) && value > 0)) {
    throw new Error("Rounded-box dimensions must be finite positive numbers.");
  }

  const half = dimensions.map(value => value / 2);
  const maxRadius = Math.min(...half) * 0.48;
  const bevel = clamp(Number(radius) || 0, 0, maxRadius);
  const segments = Math.round(clamp(Number(bevelSegments) || 3, 1, 8));
  const core = half.map(value => value - bevel);
  const axes = half.map(value => samplesForAxis(value, bevel, segments));
  const vertices = [];
  const faces = [];
  const lookup = new Map();

  const roundedPoint = point => {
    const inner = point.map((value, axis) => clamp(value, -core[axis], core[axis]));
    const delta = point.map((value, axis) => value - inner[axis]);
    const length = Math.hypot(...delta);
    if (length < 1e-10 || bevel === 0) return point;
    return inner.map((value, axis) => value + delta[axis] / length * bevel);
  };

  const vertexIndex = point => {
    const rounded = roundedPoint(point);
    const key = rounded.map(value => value.toFixed(8)).join(",");
    if (lookup.has(key)) return lookup.get(key);
    vertices.push(rounded);
    const index = vertices.length;
    lookup.set(key, index);
    return index;
  };

  for (let fixedAxis = 0; fixedAxis < 3; fixedAxis++) {
    const uAxis = (fixedAxis + 1) % 3;
    const vAxis = (fixedAxis + 2) % 3;
    for (const sign of [-1, 1]) {
      const grid = [];
      for (let v = 0; v < axes[vAxis].length; v++) {
        const row = [];
        for (let u = 0; u < axes[uAxis].length; u++) {
          const point = [0, 0, 0];
          point[fixedAxis] = sign * half[fixedAxis];
          point[uAxis] = axes[uAxis][u];
          point[vAxis] = axes[vAxis][v];
          row.push(vertexIndex(point));
        }
        grid.push(row);
      }

      for (let v = 0; v < grid.length - 1; v++) {
        for (let u = 0; u < grid[v].length - 1; u++) {
          let face = [grid[v][u], grid[v][u + 1], grid[v + 1][u + 1], grid[v + 1][u]];
          const a = vertices[face[0] - 1];
          const b = vertices[face[1] - 1];
          const c = vertices[face[2] - 1];
          const ab = b.map((value, i) => value - a[i]);
          const ac = c.map((value, i) => value - a[i]);
          const normal = [
            ab[1] * ac[2] - ab[2] * ac[1],
            ab[2] * ac[0] - ab[0] * ac[2],
            ab[0] * ac[1] - ab[1] * ac[0]
          ];
          const center = face.reduce((sum, index) => {
            const point = vertices[index - 1];
            return sum.map((value, i) => value + point[i] / face.length);
          }, [0, 0, 0]);
          if (normal.reduce((sum, value, i) => sum + value * center[i], 0) < 0) {
            face = face.reverse();
          }
          faces.push(face);
        }
      }
    }
  }

  return { vertices, faces };
}

/**
 * UV sphere without duplicated pole vertices or zero-area pole triangles.
 * Faces use outward winding and share the seam vertices.
 */

/**
 * Extrude a simple 2D polygon outline symmetrically along Z.
 * Concave outlines are triangulated with ear clipping; the returned solid is
 * closed and uses shared vertices on every side/cap edge.
 */
export function extrudePolygonMesh(outline, depth = 1) {
  if (!Array.isArray(outline) || outline.length < 3 || outline.length > 128) {
    throw new Error("Extrusion outline must contain between 3 and 128 points.");
  }
  const height = Number(depth);
  if (!Number.isFinite(height) || height <= 0) {
    throw new Error("Extrusion depth must be finite and positive.");
  }
  const points = outline.map(point => {
    if (!Array.isArray(point) || point.length !== 2 || !point.every(Number.isFinite)) {
      throw new Error("Extrusion outline points must be finite [x,y] pairs.");
    }
    return [Number(point[0]), Number(point[1])];
  });
  for (let i = 0; i < points.length; i++) {
    const next = points[(i + 1) % points.length];
    if (Math.hypot(points[i][0] - next[0], points[i][1] - next[1]) < 1e-9) {
      throw new Error("Extrusion outline cannot contain zero-length edges.");
    }
  }

  const signedArea = points.reduce((sum, point, i) => {
    const next = points[(i + 1) % points.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0) / 2;
  if (Math.abs(signedArea) < 1e-9) throw new Error("Extrusion outline area is too small.");
  const polygon = signedArea > 0 ? points : [...points].reverse();
  const cross2 = (a, b, c) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const inTriangle = (point, a, b, c) => {
    const ab = cross2(a, b, point), bc = cross2(b, c, point), ca = cross2(c, a, point);
    return ab >= -1e-9 && bc >= -1e-9 && ca >= -1e-9;
  };
  const remaining = polygon.map((_, index) => index);
  const triangles = [];
  let guard = polygon.length * polygon.length;
  while (remaining.length > 3 && guard-- > 0) {
    let clipped = false;
    for (let cursor = 0; cursor < remaining.length; cursor++) {
      const prev = remaining[(cursor - 1 + remaining.length) % remaining.length];
      const curr = remaining[cursor];
      const next = remaining[(cursor + 1) % remaining.length];
      const a = polygon[prev], b = polygon[curr], c = polygon[next];
      if (cross2(a, b, c) <= 1e-9) continue;
      let containsOther = false;
      for (const candidate of remaining) {
        if (candidate === prev || candidate === curr || candidate === next) continue;
        if (inTriangle(polygon[candidate], a, b, c)) {
          containsOther = true;
          break;
        }
      }
      if (containsOther) continue;
      triangles.push([prev, curr, next]);
      remaining.splice(cursor, 1);
      clipped = true;
      break;
    }
    if (!clipped) throw new Error("Extrusion outline must be a simple, non-self-intersecting polygon.");
  }
  if (remaining.length !== 3) throw new Error("Could not triangulate extrusion outline.");
  triangles.push([...remaining]);

  const half = height / 2;
  const vertices = [
    ...polygon.map(([x, y]) => [x, y, -half]),
    ...polygon.map(([x, y]) => [x, y, half])
  ];
  const count = polygon.length;
  const faces = [];
  for (const [a, b, c] of triangles) {
    faces.push([c + 1, b + 1, a + 1]);
    faces.push([a + count + 1, b + count + 1, c + count + 1]);
  }
  for (let i = 0; i < count; i++) {
    const next = (i + 1) % count;
    faces.push([i + 1, next + 1, next + count + 1, i + count + 1]);
  }
  return { vertices, faces };
}

export function uvSphereMesh(radius = 0.5, segments = 32, rings = 16) {
  const r = Number(radius);
  if (!Number.isFinite(r) || r <= 0) throw new Error("Sphere radius must be finite and positive.");
  const slices = Math.round(clamp(Number(segments) || 32, 8, 128));
  const stacks = Math.round(clamp(Number(rings) || 16, 4, 128));
  const vertices = [[0, r, 0]];
  const faces = [];

  for (let row = 1; row < stacks; row++) {
    const phi = Math.PI * row / stacks;
    for (let column = 0; column < slices; column++) {
      const theta = 2 * Math.PI * column / slices;
      vertices.push([
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta)
      ]);
    }
  }

  const bottom = vertices.push([0, -r, 0]);
  const firstRing = 2;
  const lastRing = 2 + (stacks - 2) * slices;

  for (let column = 0; column < slices; column++) {
    const next = (column + 1) % slices;
    faces.push([1, firstRing + next, firstRing + column]);
  }

  for (let row = 0; row < stacks - 2; row++) {
    const current = firstRing + row * slices;
    const nextRing = current + slices;
    for (let column = 0; column < slices; column++) {
      const next = (column + 1) % slices;
      const a = current + column;
      const b = nextRing + column;
      const c = nextRing + next;
      const d = current + next;
      faces.push([a, c, b], [a, d, c]);
    }
  }

  for (let column = 0; column < slices; column++) {
    const next = (column + 1) % slices;
    faces.push([lastRing + column, lastRing + next, bottom]);
  }

  return { vertices, faces };
}

/** Return structural and geometric diagnostics without mutating the mesh. */
export function validateMesh(mesh, epsilon = 1e-10) {
  const vertices = Array.isArray(mesh?.vertices) ? mesh.vertices : [];
  const faces = Array.isArray(mesh?.faces) ? mesh.faces : [];
  let nonFiniteVertices = 0;
  let invalidIndices = 0;
  let degenerateFaces = 0;
  let degenerateTriangles = 0;
  let triangles = 0;
  let duplicateFaces = 0;
  const seenFaces = new Set();
  const edgeUses = new Map();
  let finiteCount = 0;
  const boundsMin = [Infinity, Infinity, Infinity];
  const boundsMax = [-Infinity, -Infinity, -Infinity];

  for (const point of vertices) {
    if (!Array.isArray(point) || point.length !== 3 || !point.every(Number.isFinite)) {
      nonFiniteVertices++;
    } else {
      finiteCount++;
      for (let axis = 0; axis < 3; axis++) {
        boundsMin[axis] = Math.min(boundsMin[axis], point[axis]);
        boundsMax[axis] = Math.max(boundsMax[axis], point[axis]);
      }
    }
  }

  const triangleArea2 = (a, b, c) => {
    const ab = b.map((value, i) => value - a[i]);
    const ac = c.map((value, i) => value - a[i]);
    const cross = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0]
    ];
    return Math.hypot(...cross);
  };

  for (const face of faces) {
    if (!Array.isArray(face) || face.length < 3) {
      degenerateFaces++;
      continue;
    }
    const unique = new Set(face);
    const invalid = face.some(index => !Number.isInteger(index) || index < 1 || index > vertices.length ||
      !Array.isArray(vertices[index - 1]) || vertices[index - 1].length !== 3 ||
      !vertices[index - 1].every(Number.isFinite));
    if (invalid) {
      invalidIndices++;
      continue;
    }
    if (unique.size < 3) degenerateFaces++;
    const key = [...face].sort((a, b) => a - b).join(":");
    if (seenFaces.has(key)) duplicateFaces++;
    seenFaces.add(key);

    for (let i = 0; i < face.length; i++) {
      const a = face[i], b = face[(i + 1) % face.length];
      const edge = a < b ? a + ":" + b : b + ":" + a;
      edgeUses.set(edge, (edgeUses.get(edge) || 0) + 1);
    }

    for (let i = 1; i < face.length - 1; i++) {
      triangles++;
      if (triangleArea2(vertices[face[0] - 1], vertices[face[i] - 1], vertices[face[i + 1] - 1]) <= epsilon) {
        degenerateTriangles++;
      }
    }
  }

  const bounds = finiteCount ? [0, 1, 2].map(axis => ({min: boundsMin[axis], max: boundsMax[axis]})) : [];

  let boundaryEdges = 0;
  let nonManifoldEdges = 0;
  for (const count of edgeUses.values()) {
    if (count === 1) boundaryEdges++;
    else if (count > 2) nonManifoldEdges++;
  }

  return {
    vertices: vertices.length,
    faces: faces.length,
    triangles,
    nonFiniteVertices,
    invalidIndices,
    degenerateFaces,
    degenerateTriangles,
    duplicateFaces,
    boundaryEdges,
    nonManifoldEdges,
    bounds,
    valid: nonFiniteVertices === 0 && invalidIndices === 0
  };
}
