# MORPHIX — AI 3D Model Engine

![MORPHIX logo](https://threed-modelling-mcp.onrender.com/morphix.svg)

**MORPHIX 1.3.0** is an AI-first procedural mesh-building and vertex-sculpt MCP server. It exposes modeling operations designed for an AI agent to translate a natural-language brief into geometry, inspect the result, and make targeted revisions.

Server URL: `https://threed-modelling-mcp.onrender.com/mcp`

## AI-first workflow

1. Call `get_ai_modeling_guide` for the recommended modeling workflow.
2. For an existing object category, use `create_model`; for a custom assembly, prepare named components and optionally call `analyze_3d_scene`.
3. Build the model in one call with `build_3d_scene`, or create organic forms with `create_sculpted_model`.
4. Inspect the geometry preview and geometry counts.
5. Use the returned `model_id` with `refine_3d_model` to change only the parts that need work.
6. Export as GLB, STL, OBJ/MTL, or inspect the SVG geometry preview.

This workflow reduces repeated setup calls: the AI can submit a full set of parts or multiple sculpt strokes together, then do small refinements on the stored model.

## Modeling and sculpting tools

- `create_model` — complete presets: laptop, car, sports car, chair, table, mug, bottle, house, tree, flower, robot, monster, smartphone, monitor, keyboard, mouse, headphones, desk lamp, sofa, bed, bookshelf, rocket, airplane and bicycle.
- `build_3d_scene` — construct a custom multi-part asset with up to 60 named components.
- `create_sculpted_model` — generate an organic base mesh and apply clay-style strokes in the same request.
- `refine_3d_model` — targeted move, rotate, scale, recolor, material, duplicate, mirror, delete and sculpt operations. Each refinement creates a new model version; it does not overwrite the previous one.
- `analyze_3d_scene` — checks part naming, estimates geometry cost and flags basic detail-budget issues before building.
- `create_3d_primitive` — create a single mesh, including rotational lathe profiles and curved tube paths.
- `get_ai_modeling_guide` — gives AI clients the recommended planning, build, preview and refinement workflow.
- `list_model_types`, `list_3d_tools`, `get_integration_status` — discovery and capability information.

### Sculpt brushes

`create_sculpted_model` and `refine_3d_model` support:

- **Clay / Draw:** build surface volume with localized vertex displacement.
- **Inflate:** expand a region along its radial direction.
- **Move / Pull:** shift a local region along a supplied direction.
- **Smooth:** relax local vertices toward their neighbors.
- **Flatten:** move a region toward a specified plane.
- **Crease:** create a narrow indentation.
- **Pinch:** gather a region toward the stroke center.
- **Symmetry:** mirror strokes across X, Y or Z.

Sculpt bases include sphere, head, torso, blob, stone and cube. Detail levels control the base mesh resolution. Curved tube paths are useful for cables, handles, branches, horns, pipes and tentacles. Lathe profiles are useful for bottles, vases, knobs and rotationally symmetric forms.

Brush strokes use local mesh coordinates: `center: [x,y,z]`, `radius`, `strength`, and an optional `direction: [x,y,z]`. Group strokes into one tool call when possible.

## Exports

Every model build returns:

- **GLB** — binary glTF 2.0 with mesh normals and per-part PBR material values.
- **STL** — ASCII triangle mesh for downstream mesh and 3D-printing workflows.
- **OBJ + MTL** — broad compatibility; keep the files together.
- **SVG preview** — lightweight geometry-derived preview, not a photorealistic render.

Model download links are temporary: they expire after one hour or when the service restarts. The returned `model_id` is also stored in memory for the same period.

## Limits and honest scope

MORPHIX is a procedural mesh engine and AI-callable geometry toolset. It is **not** an LLM, neural text-to-3D model, Blender runtime, or full interactive touch-screen modeling app. The connected AI interprets the prompt and chooses tool operations.

The sculpt system performs vertex-based deformation on a triangle mesh. It does not yet include full voxel remeshing, dynamic topology, multiresolution layer stacks, UV unwrapping/texture painting, rigging, animation, or automatic topology repair. The current preview is a lightweight shaded SVG; it is not a full PBR viewport with real-time lighting and reflections. OBJ/MTL material values are basic importer-dependent hints, while GLB stores standard glTF metallic/roughness values.

Scene limits: 60 parts and 180,000 faces. Use higher detail selectively on visible hero surfaces rather than increasing every part's resolution.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

The server listens on port 3000 by default (or the `PORT` environment variable).

## Endpoints

- `GET /health` — version and tool health check.
- `/mcp` — Streamable HTTP MCP endpoint.
- `GET /models/:id.glb`, `GET /models/:id.stl`
- `GET /models/:id.obj`, `GET /models/:id.mtl`
- `GET /models/:id.svg`

## Deployment

The Render service deploys from the GitHub `main` branch. The root `render.yaml` configures the Node web service and `/health` check.
