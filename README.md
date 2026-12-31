# 3d-modelling-mcp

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

Deploy this repository as a Node.js web service. Use `npm install` as the install command and `npm start` as the start command. After deployment, check the service's `/health` endpoint and configure a compatible MCP client with the HTTPS `/mcp` URL.

## Limitations

This server generates geometry data; it does not directly control or edit a separate Android 3D modelling app. Import the generated OBJ into an app that supports OBJ files.

A reachable MCP URL does not guarantee that a particular AI app can connect to it. The client must support remote MCP servers and the server's transport and authentication requirements. Gemini Android app support and account eligibility must be checked separately.
