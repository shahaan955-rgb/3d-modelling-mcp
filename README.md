# 3D Modelling MCP

A remote Model Context Protocol server for AI-assisted procedural 3D modelling. It turns a structured scene plan into a multi-part Wavefront OBJ model with a matching MTL material file.

## Main capability: build_3d_scene

AI clients can create a complete object in one tool call by describing its parts. Each part supports:

- Mesh types: cube, UV sphere, icosphere, cylinder, cone, torus and plane.
- Position, rotation (degrees) and non-uniform scale.
- Per-part colour and name.
- Adjustable curved-mesh segments and rings; icosphere subdivision levels.
- Up to 60 parts per scene, with a geometry face safety limit.

The intended AI workflow is: plan the object's silhouette and proportions, decompose it into named components, choose geometry and material colours, then call `build_3d_scene` once. For example, a stylized vehicle can be assembled from a body, cabin, four wheels, windows, lights, bumpers and trim. A character can use separate torso, head, limbs, armour and accessories.

## Tools

- `build_3d_scene` — build a complete multi-part model in one call.
- `create_3d_primitive` — create one detailed primitive.
- `list_3d_tools` — list available tools.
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

## Render deployment

The root `render.yaml` configures a Node web service with `npm install`, `npm start`, and `/health` as its health check. The connected Render service is configured for automatic deployment from `main`.

## Important limitations

This is a procedural mesh generator, not Blender running remotely and not a neural text-to-3D model. The AI client must translate the user's prompt into a structured list of parts and transforms. It can produce useful stylized and hard-surface assets, but it does not provide sculpting brushes, texture painting, UV unwrapping, rigging, animation, physics, photorealistic material maps or automatic topology repair.

It exports OBJ/MTL only. It does not directly control the buttons or scene of a separate Android 3D modelling app. Import the downloaded OBJ manually into an editor that supports OBJ/MTL. A working MCP URL also does not guarantee that a given AI app supports remote MCP or that the user's account is eligible to connect it.

##MAIN PURPOSE OF THE APP AND THE MCP SERVER LINK
As for mobile,s you need a good modelling app that we can connect with our ai,s in custom plugin so this is a app for mobile and also pc here you can make way detailed models using ai without downloading the app here,s the link of the mcp server https://threed-modelling-mcp.onrender.com
paste as the link and done you have a modelling app for ai to make models and which is specially designed for ai,s to make models better and works on mobile 
