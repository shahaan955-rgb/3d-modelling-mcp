# 3d-modelling-mcp

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/shahaan955-rgb/3d-modelling-mcp)

A small remote Model Context Protocol (MCP) server that generates simple 3D primitives as Wavefront OBJ text.

## Tools

- `list_3d_tools` — lists the tools provided by this server.
- `get_integration_status` — explains the current capabilities and limitations.
- `create_obj_primitive` — generates a cube, pyramid, or octahedron as OBJ text.

## Requirements

- Node.js 20 or newer
- A host that can run a Node.js web service

## Run locally

```bash
npm install
npm start
```

The server listens on port `3000` by default, or on the port provided through the `PORT` environment variable.

## Endpoints

- `GET /health` — health check.
- `/mcp` — Streamable HTTP MCP endpoint.

## Deployment

Use the **Deploy to Render** button above, or open the Render Dashboard and choose **New → Blueprint**, then connect this repository. Render reads the root-level `render.yaml` file. Review the proposed service and choose **Deploy Blueprint** to start deployment.

The Blueprint configures a free Node.js web service with `npm install`, `npm start`, and `/health` health checks.

## Limitations

This server generates geometry data; it does not directly control or edit a separate Android 3D modelling app. Import the generated OBJ into an app that supports OBJ files.

A reachable MCP URL does not guarantee that a particular AI app can connect to it. The client must support remote MCP servers and the server's transport and authentication requirements. Gemini Android app support and account eligibility must be checked separately.
