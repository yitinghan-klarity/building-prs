# Flowise MCP Server

An MCP (Model Context Protocol) server for Flowise that lets AI assistants build, inspect,
validate, and run AgentFlow v2 flows and document stores.

## Design

Earlier versions of this server hardcoded the JSON shape of a "Start" and "Agent" node by
hand. That shape didn't actually match what Flowise's AgentFlow v2 engine expects (wrong
edge handle format, wrong node input schema, no way to add any node type besides those two),
so flows built by this server often didn't work when opened in the Flowise UI, and there was
no way to tell whether a built flow actually ran.

This version fixes both problems:

- **Node/edge construction is generic and schema-driven.** [src/node-builder.ts](src/node-builder.ts)
  ports the exact algorithm Flowise's own canvas uses
  (`packages/ui/src/utils/genericHelper.js`: `initNode`, `createAgentFlowOutputs`,
  `showHideInputs`) to build a node from its real component definition
  (`GET /api/v1/nodes/:name`) plus supplied input values — so any AgentFlow v2 node type can
  be built, not just Start/Agent, and the resulting `sourceHandle`/`targetHandle`/edge `id`
  format is identical to what the UI itself produces.
- **Execution checking exists.** `validate_agent_flow` wraps Flowise's own
  `GET /api/v1/validation/:id` (required inputs, credentials, connectivity), and
  `run_agent_flow` wraps `POST /api/v1/prediction/:id` to actually execute the flow end to
  end and surface the real result or runtime error.

## Installation

```bash
cd flowise-mcp
npm install
npm run build
```

## Configuration

| Variable | Description | Default |
|----------|-------------|---------|
| `FLOWISE_BASE_URL` | Base URL of your Flowise instance | `http://localhost:3000` |
| `FLOWISE_API_KEY` | API key for authentication (optional) | - |

## Usage with Claude Desktop

1. Build the server first (see [Installation](#installation)) so `dist/index.js` exists.
2. Open Claude Desktop's config file and add an entry under `mcpServers`:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - Linux: `~/.config/Claude/claude_desktop_config.json`

```json
{
  "mcpServers": {
    "flowise": {
      "command": "node",
      "args": ["/path/to/flowise-mcp/dist/index.js"],
      "env": {
        "FLOWISE_BASE_URL": "http://localhost:3000",
        "FLOWISE_API_KEY": "your-api-key-here"
      }
    }
  }
}
```

Replace `/path/to/flowise-mcp` with the absolute path to this directory, and `FLOWISE_API_KEY`
with your real key (or drop that line if your Flowise instance doesn't need one).

3. Restart Claude Desktop. The Flowise tools should then show up under the 🔌 icon in a new chat.

## Available Tools

### Discovery

- **`list_node_types`** — list AgentFlow v2 node types (name, label, description), fetched
  live from `/api/v1/nodes`. Defaults to the "Agent Flows" category.
- **`get_node_type`** — full input schema for a node type (every input name, type, options,
  defaults, show/hide conditions), so you know exactly what `add_node` expects.

### Building flows

- **`create_agent_flow`** — convenience wrapper: creates a new flow with a Start node
  connected to an Agent node (model, system message, memory, optional document store
  knowledge).
- **`add_node`** — add a node of *any* type to an existing flow, built from its real schema,
  optionally connected from an existing node.
- **`connect_nodes`** — create an edge between two existing nodes (handles branching nodes
  like Condition via `sourceOutputIndex`).
- **`update_node`** — merge new input values into an existing node.
- **`remove_node`** — remove a node and any edges touching it.

### Inspecting and managing flows

- **`list_agent_flows`**, **`get_agent_flow`**, **`update_agent_flow`**, **`delete_agent_flow`**

### Validating and running flows

- **`validate_agent_flow`** — static checks (required inputs, credentials, connectivity) via
  Flowise's own validation endpoint.
- **`run_agent_flow`** — actually executes the flow with a test input and returns the result
  or the runtime error. Use this after building/editing a flow to confirm it really works,
  not just that it looks structurally valid.

### Document stores

- **`list_document_stores`**, **`get_document_store`**, **`create_document_store`**,
  **`query_document_store`**, **`delete_document_store`**

## Typical workflow

1. `list_node_types` / `get_node_type` to see what's available and what inputs a node needs.
2. `create_agent_flow` for a simple Start→Agent flow, or `add_node` + `connect_nodes` to
   build up anything more complex node by node.
3. `validate_agent_flow` to catch missing required fields/credentials before running.
4. `run_agent_flow` with a real test question to confirm the flow actually produces a
   correct result end to end.
5. `update_node` / `add_node` / `connect_nodes` to fix issues, then re-validate and re-run.

## Development

```bash
npm install
npm run dev     # run with tsx, no build step
npm run build   # compile to dist/
npm start       # run compiled server
```

## License

MIT
