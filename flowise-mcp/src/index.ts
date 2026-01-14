#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ToolSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { FlowiseClient } from './flowise-client.js';
import { IAgentConfig, IReactFlowObject } from './types.js';

// Get configuration from environment variables
const FLOWISE_BASE_URL = process.env.FLOWISE_BASE_URL || 'http://localhost:3000';
const FLOWISE_API_KEY = process.env.FLOWISE_API_KEY;

// Initialize Flowise client
const flowiseClient = new FlowiseClient(FLOWISE_BASE_URL, FLOWISE_API_KEY);

// Define tool schemas
const ListAgentFlowsSchema = z.object({});

const GetAgentFlowSchema = z.object({
  flowId: z.string().describe('The ID of the agent flow to retrieve'),
});

const CreateAgentFlowSchema = z.object({
  name: z.string().describe('Name of the agent flow'),
  agentModel: z.string().describe('The model to use for the agent (e.g., "chatOpenAI", "chatAnthropic", "chatGoogleGenerativeAI")'),
  systemMessage: z.string().optional().describe('Optional system message for the agent'),
  documentStoreIds: z.array(z.string()).optional().describe('Optional array of document store IDs to connect as knowledge bases'),
  documentStoreDescriptions: z.array(z.string()).optional().describe('Optional descriptions for each document store (should match documentStoreIds length)'),
  enableMemory: z.boolean().optional().default(true).describe('Whether to enable conversation memory'),
});

const AddAgentToFlowSchema = z.object({
  flowId: z.string().describe('The ID of the agent flow to modify'),
  agentModel: z.string().describe('The model to use for the new agent'),
  systemMessage: z.string().optional().describe('Optional system message for the agent'),
  documentStoreIds: z.array(z.string()).optional().describe('Optional array of document store IDs to connect'),
  documentStoreDescriptions: z.array(z.string()).optional().describe('Optional descriptions for each document store'),
  connectToNodeId: z.string().optional().describe('Optional node ID to connect this agent to (creates an edge)'),
  position: z.object({
    x: z.number(),
    y: z.number(),
  }).optional().describe('Optional position for the new agent node'),
});

const UpdateAgentFlowSchema = z.object({
  flowId: z.string().describe('The ID of the agent flow to update'),
  name: z.string().optional().describe('New name for the flow'),
  deployed: z.boolean().optional().describe('Whether the flow should be deployed'),
});

const DeleteAgentFlowSchema = z.object({
  flowId: z.string().describe('The ID of the agent flow to delete'),
});

const ListDocumentStoresSchema = z.object({});

const GetDocumentStoreSchema = z.object({
  storeId: z.string().describe('The ID of the document store to retrieve'),
});

const CreateDocumentStoreSchema = z.object({
  name: z.string().describe('Name of the document store'),
  description: z.string().optional().describe('Description of the document store'),
});

const QueryDocumentStoreSchema = z.object({
  storeId: z.string().describe('The ID of the document store to query'),
  query: z.string().describe('The search query'),
  topK: z.number().optional().default(4).describe('Number of results to return'),
});

const DeleteDocumentStoreSchema = z.object({
  storeId: z.string().describe('The ID of the document store to delete'),
});

// Create the MCP server
const server = new Server(
  {
    name: 'flowise-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

// List available tools
server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'list_agent_flows',
        description: 'List all agent flows in Flowise',
        inputSchema: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
      {
        name: 'get_agent_flow',
        description: 'Get details of a specific agent flow by ID',
        inputSchema: {
          type: 'object',
          properties: {
            flowId: {
              type: 'string',
              description: 'The ID of the agent flow to retrieve',
            },
          },
          required: ['flowId'],
        },
      },
      {
        name: 'create_agent_flow',
        description: 'Create a new agent flow with a Start node and an Agent node. The agent can be connected to document stores for knowledge retrieval.',
        inputSchema: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Name of the agent flow',
            },
            agentModel: {
              type: 'string',
              description: 'The model to use for the agent (e.g., "chatOpenAI", "chatAnthropic", "chatGoogleGenerativeAI")',
            },
            systemMessage: {
              type: 'string',
              description: 'Optional system message for the agent',
            },
            documentStoreIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional array of document store IDs to connect as knowledge bases',
            },
            documentStoreDescriptions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional descriptions for each document store',
            },
            enableMemory: {
              type: 'boolean',
              description: 'Whether to enable conversation memory',
              default: true,
            },
          },
          required: ['name', 'agentModel'],
        },
      },
      {
        name: 'add_agent_to_flow',
        description: 'Add a new agent node to an existing agent flow. Can optionally connect to document stores and other nodes.',
        inputSchema: {
          type: 'object',
          properties: {
            flowId: {
              type: 'string',
              description: 'The ID of the agent flow to modify',
            },
            agentModel: {
              type: 'string',
              description: 'The model to use for the new agent',
            },
            systemMessage: {
              type: 'string',
              description: 'Optional system message for the agent',
            },
            documentStoreIds: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional array of document store IDs to connect',
            },
            documentStoreDescriptions: {
              type: 'array',
              items: { type: 'string' },
              description: 'Optional descriptions for each document store',
            },
            connectToNodeId: {
              type: 'string',
              description: 'Optional node ID to connect this agent to',
            },
            position: {
              type: 'object',
              properties: {
                x: { type: 'number' },
                y: { type: 'number' },
              },
              description: 'Optional position for the new agent node',
            },
          },
          required: ['flowId', 'agentModel'],
        },
      },
      {
        name: 'update_agent_flow',
        description: 'Update an existing agent flow (name, deployment status, etc.)',
        inputSchema: {
          type: 'object',
          properties: {
            flowId: {
              type: 'string',
              description: 'The ID of the agent flow to update',
            },
            name: {
              type: 'string',
              description: 'New name for the flow',
            },
            deployed: {
              type: 'boolean',
              description: 'Whether the flow should be deployed',
            },
          },
          required: ['flowId'],
        },
      },
      {
        name: 'delete_agent_flow',
        description: 'Delete an agent flow by ID',
        inputSchema: {
          type: 'object',
          properties: {
            flowId: {
              type: 'string',
              description: 'The ID of the agent flow to delete',
            },
          },
          required: ['flowId'],
        },
      },
      {
        name: 'list_document_stores',
        description: 'List all document stores in Flowise',
        inputSchema: {
          type: 'object',
          properties: {},
          required: [],
        },
      },
      {
        name: 'get_document_store',
        description: 'Get details of a specific document store by ID',
        inputSchema: {
          type: 'object',
          properties: {
            storeId: {
              type: 'string',
              description: 'The ID of the document store to retrieve',
            },
          },
          required: ['storeId'],
        },
      },
      {
        name: 'create_document_store',
        description: 'Create a new empty document store. After creation, you can add documents via the Flowise UI.',
        inputSchema: {
          type: 'object',
          properties: {
            name: {
              type: 'string',
              description: 'Name of the document store',
            },
            description: {
              type: 'string',
              description: 'Description of the document store',
            },
          },
          required: ['name'],
        },
      },
      {
        name: 'query_document_store',
        description: 'Query a document store to search for relevant documents. The document store must have been upserted with documents first.',
        inputSchema: {
          type: 'object',
          properties: {
            storeId: {
              type: 'string',
              description: 'The ID of the document store to query',
            },
            query: {
              type: 'string',
              description: 'The search query',
            },
            topK: {
              type: 'number',
              description: 'Number of results to return',
              default: 4,
            },
          },
          required: ['storeId', 'query'],
        },
      },
      {
        name: 'delete_document_store',
        description: 'Delete a document store by ID',
        inputSchema: {
          type: 'object',
          properties: {
            storeId: {
              type: 'string',
              description: 'The ID of the document store to delete',
            },
          },
          required: ['storeId'],
        },
      },
    ],
  };
});

// Handle tool calls
server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'list_agent_flows': {
        const flows = await flowiseClient.listChatflows('AGENTFLOW');
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                flows.map((f) => ({
                  id: f.id,
                  name: f.name,
                  type: f.type,
                  deployed: f.deployed,
                  createdDate: f.createdDate,
                  updatedDate: f.updatedDate,
                })),
                null,
                2
              ),
            },
          ],
        };
      }

      case 'get_agent_flow': {
        const { flowId } = GetAgentFlowSchema.parse(args);
        const flow = await flowiseClient.getChatflow(flowId);
        const flowData = flowiseClient.parseFlowData(flow.flowData);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  id: flow.id,
                  name: flow.name,
                  type: flow.type,
                  deployed: flow.deployed,
                  nodes: flowData.nodes.map((n) => ({
                    id: n.id,
                    name: n.data.name,
                    label: n.data.label,
                    type: n.data.type,
                  })),
                  edges: flowData.edges.map((e) => ({
                    id: e.id,
                    source: e.source,
                    target: e.target,
                  })),
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'create_agent_flow': {
        const params = CreateAgentFlowSchema.parse(args);

        // Create the flow structure
        const flow = flowiseClient.createEmptyAgentFlow();

        // Create Start node
        const startNode = flowiseClient.createStartNode({ x: 100, y: 200 });
        flow.nodes.push(startNode);

        // Build agent configuration
        const agentConfig: IAgentConfig = {
          agentModel: params.agentModel,
          agentMessages: params.systemMessage
            ? [{ role: 'system', content: params.systemMessage }]
            : [],
          agentEnableMemory: params.enableMemory ?? true,
          agentMemoryType: 'allMessages',
          agentReturnResponseAs: 'userMessage',
        };

        // Add document stores if provided
        if (params.documentStoreIds && params.documentStoreIds.length > 0) {
          agentConfig.agentKnowledgeDocumentStores = params.documentStoreIds.map(
            (storeId, index) => ({
              documentStore: storeId,
              docStoreDescription: params.documentStoreDescriptions?.[index] || '',
              returnSourceDocuments: true,
            })
          );
        }

        // Create Agent node
        const agentNode = flowiseClient.createAgentNode({ x: 400, y: 150 }, agentConfig);
        flow.nodes.push(agentNode);

        // Create edge from Start to Agent
        const edge = flowiseClient.createEdge(startNode.id, agentNode.id, 'start', 'input');
        flow.edges.push(edge);

        // Create the chatflow
        const newFlow = await flowiseClient.createChatflow({
          name: params.name,
          flowData: flowiseClient.serializeFlowData(flow),
          type: 'AGENTFLOW',
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `Agent flow "${params.name}" created successfully`,
                  flowId: newFlow.id,
                  nodes: flow.nodes.map((n) => ({
                    id: n.id,
                    name: n.data.name,
                    type: n.data.type,
                  })),
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'add_agent_to_flow': {
        const params = AddAgentToFlowSchema.parse(args);

        // Get existing flow
        const existingFlow = await flowiseClient.getChatflow(params.flowId);
        const flowData = flowiseClient.parseFlowData(existingFlow.flowData);

        // Calculate position for new node
        const maxX = Math.max(...flowData.nodes.map((n) => n.position.x), 0);
        const position = params.position || { x: maxX + 400, y: 150 };

        // Build agent configuration
        const agentConfig: IAgentConfig = {
          agentModel: params.agentModel,
          agentMessages: params.systemMessage
            ? [{ role: 'system', content: params.systemMessage }]
            : [],
          agentEnableMemory: true,
          agentMemoryType: 'allMessages',
          agentReturnResponseAs: 'userMessage',
        };

        // Add document stores if provided
        if (params.documentStoreIds && params.documentStoreIds.length > 0) {
          agentConfig.agentKnowledgeDocumentStores = params.documentStoreIds.map(
            (storeId, index) => ({
              documentStore: storeId,
              docStoreDescription: params.documentStoreDescriptions?.[index] || '',
              returnSourceDocuments: true,
            })
          );
        }

        // Create new Agent node
        const agentNode = flowiseClient.createAgentNode(position, agentConfig);
        flowData.nodes.push(agentNode);

        // Create edge if connectToNodeId is specified
        if (params.connectToNodeId) {
          const edge = flowiseClient.createEdge(
            params.connectToNodeId,
            agentNode.id,
            'output',
            'input'
          );
          flowData.edges.push(edge);
        }

        // Update the flow
        await flowiseClient.updateChatflow(params.flowId, {
          flowData: flowiseClient.serializeFlowData(flowData),
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: 'Agent node added successfully',
                  flowId: params.flowId,
                  newNodeId: agentNode.id,
                  totalNodes: flowData.nodes.length,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'update_agent_flow': {
        const params = UpdateAgentFlowSchema.parse(args);
        const updateData: Partial<typeof params> = {};
        if (params.name) updateData.name = params.name;
        if (params.deployed !== undefined) updateData.deployed = params.deployed;

        const updatedFlow = await flowiseClient.updateChatflow(params.flowId, updateData);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: 'Agent flow updated successfully',
                  flowId: updatedFlow.id,
                  name: updatedFlow.name,
                  deployed: updatedFlow.deployed,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'delete_agent_flow': {
        const { flowId } = DeleteAgentFlowSchema.parse(args);
        await flowiseClient.deleteChatflow(flowId);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `Agent flow ${flowId} deleted successfully`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'list_document_stores': {
        const stores = await flowiseClient.listDocumentStores();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                stores.map((s) => ({
                  id: s.id,
                  name: s.name,
                  description: s.description,
                  status: s.status,
                  createdDate: s.createdDate,
                  updatedDate: s.updatedDate,
                })),
                null,
                2
              ),
            },
          ],
        };
      }

      case 'get_document_store': {
        const { storeId } = GetDocumentStoreSchema.parse(args);
        const store = await flowiseClient.getDocumentStore(storeId);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  id: store.id,
                  name: store.name,
                  description: store.description,
                  status: store.status,
                  vectorStoreConfig: store.vectorStoreConfig
                    ? JSON.parse(store.vectorStoreConfig)
                    : null,
                  embeddingConfig: store.embeddingConfig
                    ? JSON.parse(store.embeddingConfig)
                    : null,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'create_document_store': {
        const params = CreateDocumentStoreSchema.parse(args);
        const store = await flowiseClient.createDocumentStore({
          name: params.name,
          description: params.description,
        });

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `Document store "${params.name}" created successfully`,
                  storeId: store.id,
                  name: store.name,
                  description: store.description,
                  status: store.status,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      case 'query_document_store': {
        const params = QueryDocumentStoreSchema.parse(args);
        const results = await flowiseClient.queryDocumentStore(
          params.storeId,
          params.query,
          params.topK
        );

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(results, null, 2),
            },
          ],
        };
      }

      case 'delete_document_store': {
        const { storeId } = DeleteDocumentStoreSchema.parse(args);
        await flowiseClient.deleteDocumentStore(storeId);

        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                {
                  success: true,
                  message: `Document store ${storeId} deleted successfully`,
                },
                null,
                2
              ),
            },
          ],
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    return {
      content: [
        {
          type: 'text',
          text: JSON.stringify(
            {
              success: false,
              error: errorMessage,
            },
            null,
            2
          ),
        },
      ],
      isError: true,
    };
  }
});

// Start the server
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Flowise MCP server running on stdio');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
