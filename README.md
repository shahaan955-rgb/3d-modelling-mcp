# MORPHIX — AI 3D Model Engine

![MORPHIX logo](https://threed-modelling-mcp.onrender.com/morphix.svg)

**MORPHIX 1.5.0** is an AI-first procedural mesh-building and vertex-sculpt MCP server. It is designed around a short loop: the AI interprets a brief, creates the complete object, inspects a detailed preview, then makes targeted edits.

MCP endpoint: `https://threed-modelling-mcp.onrender.com/mcp`

## AI-first modeling workflow

1. Call `get_ai_modeling_guide` before creating a model.
2. For a familiar object, use `create_model` and select an appropriate detail level. Do not substitute a single primitive when the user asked for a complete object.
3. For a custom assembly, prepare named components and use `analyze_3d_scene` to check the plan before `build_3d_scene`.
4. For organic surfaces, use `create_sculpted_model` with multiple clay-style strokes in one request.
5. Inspect the inline four-angle model preview. Open the interactive viewer to rotate and zoom the actual GLB on a phone, tablet or desktop.
6. Use the returned `model_id` with `refine_3d_model` to change specific parts without rebuilding the entire scene.

The build tools return an inline preview image as well as download links. This makes the preview part of the normal AI workflow rather than an optional text URL.

## Main tools

- `get_modeling_catalog` — return AI-readable categories and descriptions of every complete-object recipe.
- `generate_asset` — one-call natural-language router for complete presets such as a laptop, phone, house, air cooler, water dispenser, refrigerator or washing machine.
- `create_model` — generate a complete preset asset in one call. The upgraded laptop supports ultrabook, workstation and gaming styles, a configurable screen angle, individual rounded keycaps and legends, touchpad, layered display, dual hinges, I/O ports, speaker slots, vents and underside feet. The house preset includes independently named walls, foundation, windows, shutters, gabled roof panels, tiles, chimney and porch. Appliance presets include an evaporative air cooler, water dispenser, refrigerator and front-load washing machine. Other presets include cars, furniture, robots, phones, monitors, keyboards and more.
- `build_3d_scene` — assemble custom multi-part objects from named components.
- `create_sculpted_model` — create an organic base mesh and apply multiple sculpting strokes in one AI call.
- `get_model_structure` — inspect semantic assembly groups and exact component names before editing.
- `refine_3d_model` — targeted move, rotate, scale, recolor, material, duplicate, mirror, delete and sculpt operations. Each edit creates a new version; the previous model remains available until expiry.
- `analyze_3d_scene` — estimate geometry cost and flag duplicate component names, invalid mesh data, degenerate triangles and low resolution on curved parts before building.
- `validate_3d_model` — inspect a stored model's mesh integrity, including invalid indices, non-finite vertices, degenerate triangles, duplicate faces, boundary edges and non-manifold edges.
- `get_model_preview` — retrieve the detailed four-angle preview and touch-friendly viewer for an earlier model ID.
- `create_3d_primitive` — create one mesh, including bevelled rounded boxes, concave polygon extrusions, curved tubes and rotational lathe profiles.
- `get_ai_modeling_guide` — instruct the AI on planning, building, inspecting and refining.
- `list_model_types`, `list_3d_tools`, `get_integration_status` — discover capabilities and presets.

## AI-first modelling catalogue (1.5.0)

MORPHIX 1.4 adds a reusable bevelled rounded-box geometry primitive and a mesh-integrity validator. The laptop preset is now a multi-part product assembly rather than a few large blocks: it includes an aluminium-style chassis, separately modelled rounded keycaps, selected key legends, a recessed touchpad, layered bezel/glass/display surfaces, a configurable lid opening angle with dual hinges, side I/O details, speaker slots, cooling vents, rubber feet and service fasteners. Select `style` as `ultrabook`, `workstation` or `gaming`; optional `body_color` and `accent_color` values accept six-digit hex colours. The screen-angle parameter is constrained to 95–135 degrees. The smartphone and monitor presets now use the same bevelled geometry system for rounded unibody frames, camera assemblies, layered screens, display bezels, stands and vents. `create_model` defaults to high detail and reports the measured end-to-end generation, validation, preview and export duration; the actual result depends on server load and model complexity.

For an AI agent, one `create_model` call can generate each complete preset, without asking the model to manually place every primitive. The catalogue includes:

- **Architecture:** house with separate facade walls, window and door assemblies, gabled roof panels and tiles, porch, foundation and chimney.
- **Appliances:** air cooler with evaporative pad, guarded fan, outlet louvers, water reservoir, control panel and casters; water dispenser; refrigerator; front-load washing machine.
- **Electronics:** detailed laptop variants, smartphone and monitor.
- **Vehicles, furniture, characters and household objects:** the remaining reusable presets.

The new `get_modeling_catalog` tool gives the AI a description of every preset and its main assemblies; `generate_asset` accepts a natural-language brief and routes common object names to a complete preset in one call. Generated components are assigned semantic groups and material-aware PBR defaults. GLB exports preserve the hierarchy as parent nodes, and `get_model_structure` returns exact component names for AI-directed refinement. The new `extrude` primitive builds closed solid geometry from convex or concave 2D profiles, making architectural outlines and custom panels easier to construct. `validate_3d_model` reports structural diagnostics; boundary edges can be intentional for open surfaces and should be interpreted in context.

The laptop benchmark remains a repeatable high-detail performance baseline. Its timings are measured on the CI runner, not assumed to match every deployment.

## Sculpting

Sculpt tools support **clay, draw, inflate, move, pull, smooth, flatten, crease and pinch** brushes with X/Y/Z symmetry.

Available starting meshes: sphere, head, torso, blob, stone and cube. Brush strokes can be grouped into one call. Each stroke has a local-space center, radius, strength and optional direction.

- Clay/draw build volume.
- Inflate expands a surface region.
- Move/pull shifts a region in a chosen direction.
- Smooth relaxes vertices toward neighboring vertices.
- Flatten pushes vertices toward a defined plane.
- Crease indents a region; pinch gathers it toward the stroke center.

Curved tube paths are useful for handles, branches, cables, pipes and tentacles. Lathe profiles are useful for bottles, vases, knobs and rotationally symmetric objects.

## Detailed preview and mobile viewer

Every model build produces a high-resolution four-angle SVG preview: isometric, front, side and top. Build responses also include this preview inline when the AI client supports MCP image content.

Each build also returns a touch-friendly viewer URL. The viewer loads the actual GLB and supports rotate, pan and zoom gestures on mobile and desktop, plus auto-rotation, reset view and fullscreen. It uses Google's `model-viewer` web component from the official hosted CDN; the viewer therefore needs an internet connection to load that component.

## Exports

Every built model returns:

- **GLB** — binary glTF 2.0 with mesh normals and glTF metallic/roughness material values.
- **STL** — ASCII triangle mesh for downstream mesh workflows.
- **OBJ + MTL** — broad compatibility; keep the files together.
- **SVG** — high-resolution multi-angle geometry preview.

Downloads and stored model IDs expire after one hour or when the service restarts. The service retains the two most recent models to bound memory use; generating additional models can evict the oldest cached model.

## Current limits

MORPHIX is a procedural geometry and vertex-sculpt engine. It is **not** an LLM, neural text-to-3D system, Blender runtime or complete interactive modeling application. The connected AI turns natural-language prompts into MORPHIX tool calls.

The sculpt engine provides vertex-level brushes and symmetry, but does not yet offer voxel remeshing, dynamic topology, multiresolution sculpt layers, UV unwrapping, texture painting, rigging, animation, physics, CAD constraints, automatic retopology or a full PBR render engine. The mobile viewer is for inspecting and manipulating the camera around a model; it is not yet a complete mobile modeling workspace with direct on-screen sculpt brushes.

Current scene limits: 180 parts and 180,000 faces. These limits are safety boundaries, not a recommendation to fill every model with unnecessary geometry. Use high resolution on prominent forms, not on every small detail.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm test
npm run benchmark:laptop
npm start
```

The laptop benchmark reports real preset, geometry/validation, GLB/STL export and four-angle preview timings, plus mesh counts and memory delta. GitHub Actions runs it alongside the test suite.

The server listens on port 3000 by default (or the `PORT` environment variable).

## Endpoints

- `GET /health` — version and tool health check.
- `/mcp` — Streamable HTTP MCP endpoint.
- `GET /viewer/:id` — interactive mobile-friendly GLB viewer.
- `GET /models/:id.glb`, `GET /models/:id.stl`
- `GET /models/:id.obj`, `GET /models/:id.mtl`
- `GET /models/:id.svg` — four-angle preview.

## Deployment

The Render service deploys from GitHub `main`; the root `render.yaml` configures the Node web service and `/health` check.
