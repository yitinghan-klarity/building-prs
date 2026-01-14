# Flowise MCP Server

An MCP (Model Context Protocol) server for Flowise that enables AI assistants to create and manage agent flows and document stores.

## Features

- **Agent Flow Management**
  - List all agent flows
  - Get agent flow details
  - Create new agent flows with agents connected to document stores
  - Add agents to existing flows
  - Update agent flow settings
  - Delete agent flows

- **Document Store Management**
  - List all document stores
  - Get document store details
  - Create new document stores
  - Query document stores (vector search)
  - Delete document stores

## Installation

```bash
cd flowise-mcp
pnpm install
pnpm build
```

## Configuration

Set the following environment variables:

| Variable | Description | Default |
|----------|-------------|---------|
| `FLOWISE_BASE_URL` | Base URL of your Flowise instance | `http://localhost:3000` |
| `FLOWISE_API_KEY` | API key for authentication (optional) | - |

## Usage with Claude Desktop

Add to your Claude Desktop configuration (`~/Library/Application Support/Claude/claude_desktop_config.json` on macOS or `%APPDATA%\Claude\claude_desktop_config.json` on Windows):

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

## Available Tools

### Agent Flow Tools

#### `list_agent_flows`
List all agent flows in Flowise.

#### `get_agent_flow`
Get details of a specific agent flow.
- `flowId` (required): The ID of the agent flow

#### `create_agent_flow`
Create a new agent flow with a Start node and an Agent node.
- `name` (required): Name of the agent flow
- `agentModel` (required): The model to use (e.g., "chatOpenAI", "chatAnthropic")
- `systemMessage` (optional): System message for the agent
- `documentStoreIds` (optional): Array of document store IDs to connect
- `documentStoreDescriptions` (optional): Descriptions for each document store
- `enableMemory` (optional): Enable conversation memory (default: true)

#### `add_agent_to_flow`
Add a new agent node to an existing flow.
- `flowId` (required): The ID of the agent flow
- `agentModel` (required): The model to use
- `systemMessage` (optional): System message
- `documentStoreIds` (optional): Document store IDs to connect
- `documentStoreDescriptions` (optional): Descriptions for stores
- `connectToNodeId` (optional): Node ID to connect to
- `position` (optional): Position for the new node

#### `update_agent_flow`
Update an existing agent flow.
- `flowId` (required): The ID of the agent flow
- `name` (optional): New name
- `deployed` (optional): Deployment status

#### `delete_agent_flow`
Delete an agent flow.
- `flowId` (required): The ID of the agent flow

### Document Store Tools

#### `list_document_stores`
List all document stores.

#### `get_document_store`
Get details of a document store.
- `storeId` (required): The ID of the document store

#### `create_document_store`
Create a new empty document store.
- `name` (required): Name of the store
- `description` (optional): Description

#### `query_document_store`
Query a document store for relevant documents.
- `storeId` (required): The ID of the document store
- `query` (required): The search query
- `topK` (optional): Number of results (default: 4)

#### `delete_document_store`
Delete a document store.
- `storeId` (required): The ID of the document store

## Example Usage

Here are some example prompts you can use with an AI assistant:

1. "Create a new agent flow called 'Customer Support Bot' using chatOpenAI with a system message that says 'You are a helpful customer support agent'"

2. "List all my document stores and create a new agent flow that uses the 'Product FAQ' document store"

3. "Add another agent to my existing flow that specializes in technical support"

4. "Query my 'Company Policies' document store for information about vacation days"

## Development

```bash
# Install dependencies
pnpm install

# Run in development mode
pnpm dev

# Build for production
pnpm build

# Start production server
pnpm start
```

## License

MIT
