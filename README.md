# MORPHIX — AI 3D Model Engine

![MORPHIX logo](https://threed-modelling-mcp.onrender.com/morphix.svg)

**MORPHIX** is an AI-first procedural 3D modelling MCP server. Its MCP server metadata advertises the display name, description, website and scalable logo icon where supported by the AI client.

A remote Model Context Protocol server for AI-assisted procedural 3D modelling. It turns a structured scene plan into a multi-part Wavefront OBJ model with a matching MTL material file.

## Main capabilities

### `create_model`

Create a complete preset model in one MCP call. Supported presets include laptop, car, sports_car, chair, table, mug, bottle, house, tree, flower, robot, monster, smartphone, monitor, keyboard, mouse, headphones, desk_lamp, sofa, bed, bookshelf, rocket, airplane and bicycle. Choose `low`, `medium` or `high` detail. The preset builder creates named multi-part geometry, not a generic placeholder cube.

### `get_ai_modeling_guide`

Returns the modelling playbook for AI agents: brief analysis, silhouette and component planning, layered detailing, geometry budgets, validation and iterative refinement. Agents should call this first before generating a custom model.

### AI-oriented material controls

Each custom scene part can include `material` settings: `metallic` (0–1), `roughness` (0.02–1), `opacity` (0.05–1), and `emissive` (hex colour). These are mapped to classic OBJ/MTL specular, shininess, opacity and emission hints. Importer support varies; this is not a full PBR renderer and does not create true reflections or HDRI lighting.

### `list_model_types`

Discover the built-in model presets.

### Geometry-derived preview

Every generated scene now includes an SVG preview produced by projecting the actual generated mesh faces. It is a lightweight shaded preview, not a Blender photorealistic render.

## Main capability: build_3d_scene

AI clients can create a complete object in one tool call by describing its parts. Each part supports:

- Mesh types: cube, UV sphere, icosphere, cylinder, cone, torus and plane.
- Position, rotation (degrees) and non-uniform scale.
- Per-part colour and name.
- Adjustable curved-mesh segments and rings; icosphere subdivision levels.
- Up to 60 parts per scene, with a geometry face safety limit.

The intended AI workflow is: call `get_ai_modeling_guide`, plan the object's silhouette and proportions, decompose it into named components, choose geometry and material settings, call `build_3d_scene`, inspect the preview and revise where needed. For example, a stylized vehicle can be assembled from a body, cabin, four wheels, windows, lights, bumpers and trim. A character can use separate torso, head, limbs, armour and accessories.

## Tools

- `build_3d_scene` — build a complete multi-part model in one call.
- `create_3d_primitive` — create one detailed primitive.
- `create_model` — generate a complete predefined multi-part object.
- `list_model_types` — discover available object presets.
- `list_3d_tools` — list available tools.
- `get_ai_modeling_guide` — return the AI-first modelling playbook.
- `get_integration_status` — explain capabilities and limitations.

## Downloads

The model builder returns an OBJ link and a matching MTL link. Download both files and keep them in the same folder when importing the OBJ so the editor can load the colours/materials. Links are temporary (up to one hour) and are lost if the service restarts.

## Run locally

Requires Node.js 20 or newer.

```bash
npm install
npm start
```

The server listens on port 3000 by default (or the `PORT` environment variable).

## Endpoints

- `GET /health` — health and version check.
- `/mcp` — Streamable HTTP MCP endpoint.
- `GET /models/:id.obj` and `GET /models/:id.mtl` — temporary model downloads.
- `GET /models/:id.svg` — geometry-derived SVG preview.

## Using MORPHIX from an AI client

MORPHIX is designed to be connected as a remote MCP server by compatible AI clients on mobile or desktop. Server URL: `https://threed-modelling-mcp.onrender.com/mcp`. A client must support remote Streamable HTTP MCP connections; client-side support determines whether the server logo is displayed.

## Render deployment

The root `render.yaml` configures a Node web service with `npm install`, `npm start`, and `/health` as its health check. The connected Render service is configured for automatic deployment from `main`.

## Important limitations

This is a procedural mesh generator, not Blender running remotely and not a neural text-to-3D model. The AI client must translate the user's prompt into a structured list of parts and transforms. It can produce useful stylized and hard-surface assets, but it does not provide sculpting brushes, texture painting, UV unwrapping, rigging, animation, physics, photorealistic material maps or automatic topology repair.

It currently exports OBJ/MTL plus a lightweight SVG preview. It does not yet export GLB, STL or BLEND. It does not directly control the buttons or scene of a separate Android 3D modelling app. Import the downloaded OBJ manually into an editor that supports OBJ/MTL. A working MCP URL also does not guarantee that a given AI app supports remote MCP or that the user's account is eligible to connect it.
