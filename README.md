# MORPHIX — AI 3D Model Engine

![MORPHIX logo](https://threed-modelling-mcp.onrender.com/morphix.svg)

**MORPHIX 1.4.0** is an AI-first procedural mesh-building and vertex-sculpt MCP server. It is designed around a short loop: the AI interprets a brief, creates the complete object, inspects a detailed preview, then makes targeted edits.

MCP endpoint: `https://threed-modelling-mcp.onrender.com/mcp`

## AI-first modeling workflow

1. Call `get_ai_modeling_guide` before creating a model.
2. For a familiar object, use `create_model` and select an appropriate detail level. Do not substitute a single primitive when the user asked for a complete object.
3. For a custom assembly, prepare named components and use `analyze_3d_scene` to check the plan before `build_3d_scene`.
4. For organic surfaces, use `create_sculpted_model` with multiple clay-style strokes in one request.
5. Inspect the inline four-angle model preview. Open the interactive viewer to rotate and zoom the actual GLB on a phone, tablet or desktop.
6. Call `inspect_3d_model` with the returned `model_id` to check the built geometry; use `refine_3d_model` for targeted edits.

The build tools return an inline preview image as well as download links. The inspection tool provides geometry diagnostics for AI verification, but its topology checks are not a substitute for visual review or CAD validation. This makes the preview part of the normal AI workflow rather than an optional text URL.

## Main tools

- `create_model` — generate a complete preset asset: laptop, car, sports car, chair, table, mug, bottle, house, tree, flower, robot, monster, smartphone, monitor, keyboard, mouse, headphones, desk lamp, sofa, bed, bookshelf, rocket, airplane and bicycle.
- `build_3d_scene` — assemble custom multi-part objects from named components.
- `create_sculpted_model` — create an organic base mesh and apply multiple sculpting strokes in one AI call.
- `refine_3d_model` — targeted move, rotate, scale, recolor, material, duplicate, mirror, delete and sculpt operations. Each edit creates a new version; the previous model remains available until expiry.
- `analyze_3d_scene` — estimate geometry cost and flag duplicate component names or low resolution on curved parts before building.
- `inspect_3d_model` — inspect the actual stored model by ID, with per-part bounds, surface area, topology, boundary edges, non-manifold edges and integrity warnings.
- `get_model_preview` — retrieve the detailed four-angle preview and touch-friendly viewer for an earlier model ID.
- `create_3d_primitive` — create one mesh, including curved tubes and rotational lathe profiles.
- `get_ai_modeling_guide` — instruct the AI on planning, building, inspecting and refining.
- `list_model_types`, `list_3d_tools`, `get_integration_status` — discover capabilities and presets.

## Premium product modeling

The laptop preset now builds a multi-part product assembly: precision-rounded unibody and lid, separate display glass and bezel, individually raised keyboard keycaps in a fused mesh, trackpad layers, stereo speaker slots, camera and microphone details, hinges, side I/O, underside ventilation, service panel, feet, fasteners and exterior accents. Low, medium and high settings change actual generated geometry density.

This is still procedural geometry rather than photo-derived CAD: exact brand-specific dimensions, internal electronics, functional circuits, physically accurate hinge mechanics and production-ready manufacturing tolerances are not implied. The model is intended as a detailed editable visual asset.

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

Downloads and stored model IDs expire after one hour or when the service restarts. The service keeps a small rolling cache to control memory use.

## Current limits

MORPHIX is a procedural geometry and vertex-sculpt engine. It is **not** an LLM, neural text-to-3D system, Blender runtime or complete interactive modeling application. The connected AI turns natural-language prompts into MORPHIX tool calls.

The sculpt engine provides vertex-level brushes and symmetry, but does not yet offer voxel remeshing, dynamic topology, multiresolution sculpt layers, UV unwrapping, texture painting, rigging, animation, physics, CAD constraints, automatic retopology or a full PBR render engine. The mobile viewer is for inspecting and manipulating the camera around a model; it is not yet a complete mobile modeling workspace with direct on-screen sculpt brushes.

Current scene limits: 60 parts and 180,000 faces. The premium laptop uses merged detail meshes to preserve the scene-part budget while retaining many visible elements. Use high resolution on prominent forms, not on every small detail.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm test
npm start
```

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
