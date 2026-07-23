#!/usr/bin/env node
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { z, ZodTypeAny } from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import { FlowiseClient } from './flowise-client.js';
import { buildEdge, buildNode, recomputeDisplayFlags } from './node-builder.js';
import { IReactFlowNode } from './types.js';

const FLOWISE_BASE_URL = process.env.FLOWISE_BASE_URL || 'http://localhost:3000';
const FLOWISE_API_KEY = process.env.FLOWISE_API_KEY;

const flowiseClient = new FlowiseClient(FLOWISE_BASE_URL, FLOWISE_API_KEY);

// ============ Tool schemas ============
// Each tool's inputSchema is generated from its zod schema (zodToJsonSchema)
// so the two never drift apart, unlike the original implementation which
// hand-wrote a parallel JSON Schema for every zod schema.

const schemas = {
  list_agent_flows: z.object({}),

  get_agent_flow: z.object({
    flowId: z.string().describe('The ID of the agent flow to retrieve'),
  }),

  update_agent_flow: z.object({
    flowId: z.string().describe('The ID of the agent flow to update'),
    name: z.string().optional().describe('New name for the flow'),
    deployed: z.boolean().optional().describe('Whether the flow should be deployed'),
  }),

  delete_agent_flow: z.object({
    flowId: z.string().describe('The ID of the agent flow to delete'),
  }),

  list_node_types: z.object({
    category: z
      .string()
      .optional()
      .default('Agent Flows')
      .describe('Filter by node category. Defaults to "Agent Flows" (AgentFlow v2 nodes: Start, Agent, LLM, Condition, Loop, HTTP, ...)'),
  }),

  get_node_type: z.object({
    name: z
      .string()
      .describe('The node type name, e.g. "startAgentflow", "agentAgentflow", "llmAgentflow", "conditionAgentflow". Use list_node_types to discover names.'),
  }),

  create_agent_flow: z.object({
    name: z.string().describe('Name of the agent flow'),
    agentModel: z.string().describe('The model to use for the agent (e.g., "chatOpenAI", "chatAnthropic", "chatGoogleGenerativeAI")'),
    systemMessage: z.string().optional().describe('Optional system message for the agent'),
    documentStoreIds: z.array(z.string()).optional().describe('Optional document store IDs to connect as knowledge bases'),
    documentStoreDescriptions: z.array(z.string()).optional().describe('Optional descriptions for each document store (must match documentStoreIds length)'),
    enableMemory: z.boolean().optional().default(true).describe('Whether to enable conversation memory'),
  }),

  add_node: z.object({
    flowId: z.string().describe('The ID of the agent flow to modify'),
    nodeType: z.string().describe('The node type name, e.g. "llmAgentflow", "conditionAgentflow" (see list_node_types / get_node_type)'),
    inputs: z.record(z.unknown()).optional().describe('Input values keyed by the node\'s input names, as returned by get_node_type'),
    position: z.object({ x: z.number(), y: z.number() }).optional().describe('Canvas position; auto-placed to the right of existing nodes if omitted'),
    connectFromNodeId: z.string().optional().describe('If set, an edge is created from this existing node to the new node'),
    connectFromOutputIndex: z.number().optional().describe('For source nodes with multiple output anchors (e.g. Condition branches), the 0-based index of the branch to connect from — see that node\'s "outputs" in get_node_type for what each index means'),
  }),

  connect_nodes: z.object({
    flowId: z.string().describe('The ID of the agent flow to modify'),
    sourceNodeId: z.string().describe('The node the edge originates from'),
    targetNodeId: z.string().describe('The node the edge connects to'),
    sourceOutputIndex: z.number().optional().describe('For source nodes with multiple output anchors (e.g. Condition branches), the 0-based index of the branch to connect from — see that node\'s "outputs" in get_node_type for what each index means'),
  }),

  update_node: z.object({
    flowId: z.string().describe('The ID of the agent flow to modify'),
    nodeId: z.string().describe('The ID of the node to update'),
    inputs: z.record(z.unknown()).describe('Input values to merge into the node (only the keys provided are changed)'),
  }),

  remove_node: z.object({
    flowId: z.string().describe('The ID of the agent flow to modify'),
    nodeId: z.string().describe('The ID of the node to remove. Any edges touching it are removed too.'),
  }),

  validate_agent_flow: z.object({
    flowId: z.string().describe('The ID of the agent flow to validate (must already be saved)'),
  }),

  run_agent_flow: z.object({
    flowId: z.string().describe('The ID of the agent flow to run'),
    question: z.string().describe('The input message to send to the flow'),
    chatId: z
      .string()
      .optional()
      .describe(
        'Pass the chatId from a previous run_agent_flow result (or from list_executions\' sessionId) to continue that same conversation. Omit to start a new one.'
      ),
    overrideConfig: z.record(z.unknown()).optional().describe('Optional per-node config overrides for this run only'),
  }),

  list_executions: z.object({
    flowId: z.string().optional().describe('Filter to executions of this agent flow'),
    sessionId: z.string().optional().describe('Filter to executions in this conversation/session (== a chatId used in run_agent_flow)'),
    state: z
      .enum(['INPROGRESS', 'FINISHED', 'ERROR', 'TERMINATED', 'TIMEOUT', 'STOPPED'])
      .optional()
      .describe('Filter by execution state'),
    page: z.number().optional().describe('Page number, 1-based'),
    limit: z.number().optional().describe('Results per page'),
  }),

  get_execution: z.object({
    executionId: z.string().describe('The execution id (from list_executions, or a prior run_agent_flow if it surfaces one) to inspect'),
  }),

  list_document_stores: z.object({}),

  get_document_store: z.object({
    storeId: z.string().describe('The ID of the document store to retrieve'),
  }),

  create_document_store: z.object({
    name: z.string().describe('Name of the document store'),
    description: z.string().optional().describe('Description of the document store'),
  }),

  query_document_store: z.object({
    storeId: z.string().describe('The ID of the document store to query'),
    query: z.string().describe('The search query'),
    topK: z.number().optional().default(4).describe('Number of results to return'),
  }),

  delete_document_store: z.object({
    storeId: z.string().describe('The ID of the document store to delete'),
  }),
} satisfies Record<string, ZodTypeAny>;

const toolDescriptions: Record<keyof typeof schemas, string> = {
  list_agent_flows: 'List all agent flows in Flowise',
  get_agent_flow: 'Get full details of an agent flow: every node (id, type, inputs, output anchors) and every edge, so you can see exactly what is built before changing it',
  update_agent_flow: 'Update an agent flow\'s name or deployment status',
  delete_agent_flow: 'Delete an agent flow',
  list_node_types: 'List available AgentFlow v2 node types (name, label, description) fetched live from this Flowise instance\'s /api/v1/nodes — the authoritative list, not a hardcoded guess',
  get_node_type: 'Get the full input schema for a node type (every input name, type, options, defaults, and show/hide conditions) so you know exactly what to pass to add_node',
  create_agent_flow: 'Create a new agent flow with a Start node connected to an Agent node. Convenience wrapper around add_node/connect_nodes for the common case; for anything else (LLM, Condition, Loop, HTTP, ...) use add_node directly.',
  add_node: 'Add a node of any type to an existing agent flow, built from that node\'s real schema (via get_node_type), optionally connecting it from an existing node',
  connect_nodes: 'Create an edge between two existing nodes in a flow',
  update_node: 'Update input values on an existing node in a flow',
  remove_node: 'Remove a node (and its edges) from a flow',
  validate_agent_flow: 'Validate a saved agent flow: checks required inputs, credentials, and node connectivity, and reports issues per node (wraps Flowise\'s own /api/v1/validation endpoint)',
  run_agent_flow: 'Actually execute a saved agent flow end to end with a test input and return the result or the runtime error (wraps /api/v1/prediction) — the real way to confirm a flow works, since validate_agent_flow only checks static structure',
  list_executions: 'List past executions of an agent flow (each run_agent_flow call is persisted as one), filterable by flow, session, or state — use this to find the sessionId/chatId of a past conversation to continue, or to see recent runs for debugging',
  get_execution: 'Get the full step-by-step trace of one execution (every node\'s input and output for that run) for debugging why a flow produced a given result',
  list_document_stores: 'List all document stores',
  get_document_store: 'Get details of a document store',
  create_document_store: 'Create a new empty document store',
  query_document_store: 'Query a document store for relevant documents (vector search)',
  delete_document_store: 'Delete a document store',
};

function jsonResult(data: unknown, isError = false) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }],
    ...(isError ? { isError: true } : {}),
  };
}

function summarizeNode(node: IReactFlowNode) {
  return {
    id: node.id,
    name: node.data.name,
    label: node.data.label,
    type: node.data.type,
    inputs: node.data.inputs,
    outputAnchors: node.data.outputAnchors,
  };
}

// ============ MCP server ============

const server = new Server(
  { name: 'flowise-mcp', version: '2.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: Object.entries(schemas).map(([name, schema]) => ({
    name,
    description: toolDescriptions[name as keyof typeof schemas],
    inputSchema: zodToJsonSchema(schema, { target: 'openApi3' }),
  })),
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'list_agent_flows': {
        const flows = await flowiseClient.listChatflows('AGENTFLOW');
        return jsonResult(
          flows.map((f) => ({ id: f.id, name: f.name, type: f.type, deployed: f.deployed, updatedDate: f.updatedDate }))
        );
      }

      case 'get_agent_flow': {
        const { flowId } = schemas.get_agent_flow.parse(args);
        const flow = await flowiseClient.getChatflow(flowId);
        const flowData = flowiseClient.parseFlowData(flow.flowData);
        return jsonResult({
          id: flow.id,
          name: flow.name,
          type: flow.type,
          deployed: flow.deployed,
          nodes: flowData.nodes.map(summarizeNode),
          edges: flowData.edges.map((e) => ({ id: e.id, source: e.source, sourceHandle: e.sourceHandle, target: e.target })),
        });
      }

      case 'update_agent_flow': {
        const params = schemas.update_agent_flow.parse(args);
        const update: Record<string, unknown> = {};
        if (params.name) update.name = params.name;
        if (params.deployed !== undefined) update.deployed = params.deployed;
        const updated = await flowiseClient.updateChatflow(params.flowId, update);
        return jsonResult({ success: true, flowId: updated.id, name: updated.name, deployed: updated.deployed });
      }

      case 'delete_agent_flow': {
        const { flowId } = schemas.delete_agent_flow.parse(args);
        await flowiseClient.deleteChatflow(flowId);
        return jsonResult({ success: true, message: `Agent flow ${flowId} deleted` });
      }

      case 'list_node_types': {
        const { category } = schemas.list_node_types.parse(args);
        const defs = await flowiseClient.listNodeDefinitions(category);
        return jsonResult(defs.map((d) => ({ name: d.name, label: d.label, version: d.version, description: d.description })));
      }

      case 'get_node_type': {
        const { name: nodeTypeName } = schemas.get_node_type.parse(args);
        const def = await flowiseClient.getNodeDefinition(nodeTypeName);
        return jsonResult(def);
      }

      case 'create_agent_flow': {
        const params = schemas.create_agent_flow.parse(args);

        const [startDef, agentDef] = await Promise.all([
          flowiseClient.getNodeDefinition('startAgentflow'),
          flowiseClient.getNodeDefinition('agentAgentflow'),
        ]);

        const startNode = buildNode(startDef, { x: 100, y: 200 });

        const agentInputs: Record<string, unknown> = {
          agentModel: params.agentModel,
          agentEnableMemory: params.enableMemory ?? true,
        };
        if (params.systemMessage) {
          agentInputs.agentMessages = [{ role: 'system', content: params.systemMessage }];
        }
        if (params.documentStoreIds?.length) {
          agentInputs.agentKnowledgeDocumentStores = params.documentStoreIds.map((storeId, i) => ({
            documentStore: storeId,
            docStoreDescription: params.documentStoreDescriptions?.[i] ?? '',
            returnSourceDocuments: true,
          }));
        }
        const agentNode = buildNode(agentDef, { x: 450, y: 150 }, agentInputs);

        const flow = flowiseClient.createEmptyAgentFlow();
        flow.nodes.push(startNode, agentNode);
        flow.edges.push(buildEdge(startNode, agentNode));

        const created = await flowiseClient.createChatflow({
          name: params.name,
          flowData: flowiseClient.serializeFlowData(flow),
          type: 'AGENTFLOW',
        });

        return jsonResult({
          success: true,
          flowId: created.id,
          nodes: flow.nodes.map((n) => ({ id: n.id, name: n.data.name })),
        });
      }

      case 'add_node': {
        const params = schemas.add_node.parse(args);

        const chatflow = await flowiseClient.getChatflow(params.flowId);
        const flowData = flowiseClient.parseFlowData(chatflow.flowData);

        const nodeDef = await flowiseClient.getNodeDefinition(params.nodeType);
        const maxX = Math.max(0, ...flowData.nodes.map((n) => n.position.x));
        const position = params.position ?? { x: maxX + 400, y: 150 };
        const newNode = buildNode(nodeDef, position, params.inputs ?? {});
        flowData.nodes.push(newNode);

        if (params.connectFromNodeId) {
          const sourceNode = flowData.nodes.find((n) => n.id === params.connectFromNodeId);
          if (!sourceNode) {
            throw new Error(`connectFromNodeId "${params.connectFromNodeId}" not found in flow ${params.flowId}`);
          }
          flowData.edges.push(buildEdge(sourceNode, newNode, { outputIndex: params.connectFromOutputIndex }));
        }

        await flowiseClient.updateChatflow(params.flowId, { flowData: flowiseClient.serializeFlowData(flowData) });

        return jsonResult({ success: true, flowId: params.flowId, newNode: summarizeNode(newNode) });
      }

      case 'connect_nodes': {
        const params = schemas.connect_nodes.parse(args);
        const chatflow = await flowiseClient.getChatflow(params.flowId);
        const flowData = flowiseClient.parseFlowData(chatflow.flowData);

        const sourceNode = flowData.nodes.find((n) => n.id === params.sourceNodeId);
        const targetNode = flowData.nodes.find((n) => n.id === params.targetNodeId);
        if (!sourceNode) throw new Error(`sourceNodeId "${params.sourceNodeId}" not found`);
        if (!targetNode) throw new Error(`targetNodeId "${params.targetNodeId}" not found`);

        const edge = buildEdge(sourceNode, targetNode, { outputIndex: params.sourceOutputIndex });
        flowData.edges.push(edge);

        await flowiseClient.updateChatflow(params.flowId, { flowData: flowiseClient.serializeFlowData(flowData) });
        return jsonResult({ success: true, edge: { id: edge.id, source: edge.source, target: edge.target } });
      }

      case 'update_node': {
        const params = schemas.update_node.parse(args);
        const chatflow = await flowiseClient.getChatflow(params.flowId);
        const flowData = flowiseClient.parseFlowData(chatflow.flowData);

        const node = flowData.nodes.find((n) => n.id === params.nodeId);
        if (!node) throw new Error(`nodeId "${params.nodeId}" not found in flow ${params.flowId}`);

        node.data.inputs = { ...node.data.inputs, ...params.inputs };
        recomputeDisplayFlags(node);

        await flowiseClient.updateChatflow(params.flowId, { flowData: flowiseClient.serializeFlowData(flowData) });
        return jsonResult({ success: true, node: summarizeNode(node) });
      }

      case 'remove_node': {
        const params = schemas.remove_node.parse(args);
        const chatflow = await flowiseClient.getChatflow(params.flowId);
        const flowData = flowiseClient.parseFlowData(chatflow.flowData);

        flowData.nodes = flowData.nodes.filter((n) => n.id !== params.nodeId);
        flowData.edges = flowData.edges.filter((e) => e.source !== params.nodeId && e.target !== params.nodeId);

        await flowiseClient.updateChatflow(params.flowId, { flowData: flowiseClient.serializeFlowData(flowData) });
        return jsonResult({ success: true, remainingNodes: flowData.nodes.length });
      }

      case 'validate_agent_flow': {
        const { flowId } = schemas.validate_agent_flow.parse(args);
        const results = await flowiseClient.validateChatflow(flowId);
        const withIssues = results.filter((r) => r.issues?.length);
        return jsonResult({
          flowId,
          valid: withIssues.length === 0,
          issueCount: withIssues.reduce((sum, r) => sum + r.issues.length, 0),
          nodesWithIssues: withIssues,
        });
      }

      case 'run_agent_flow': {
        const params = schemas.run_agent_flow.parse(args);
        const result = await flowiseClient.runPrediction(params.flowId, {
          question: params.question,
          chatId: params.chatId,
          overrideConfig: params.overrideConfig,
        });
        return jsonResult({ success: true, flowId: params.flowId, result });
      }

      case 'list_executions': {
        const params = schemas.list_executions.parse(args);
        const { data, total } = await flowiseClient.listExecutions({
          agentflowId: params.flowId,
          sessionId: params.sessionId,
          state: params.state,
          page: params.page,
          limit: params.limit,
        });
        return jsonResult({
          total,
          executions: data.map((e) => ({
            id: e.id,
            agentflowId: e.agentflowId,
            sessionId: e.sessionId,
            state: e.state,
            createdDate: e.createdDate,
            updatedDate: e.updatedDate,
          })),
        });
      }

      case 'get_execution': {
        const { executionId } = schemas.get_execution.parse(args);
        const execution = await flowiseClient.getExecution(executionId);
        let executionData: unknown = execution.executionData;
        try {
          executionData = JSON.parse(execution.executionData);
        } catch {
          // leave as raw string if it isn't JSON
        }
        return jsonResult({
          id: execution.id,
          agentflowId: execution.agentflowId,
          sessionId: execution.sessionId,
          state: execution.state,
          executionData,
        });
      }

      case 'list_document_stores': {
        const stores = await flowiseClient.listDocumentStores();
        return jsonResult(
          stores.map((s) => ({ id: s.id, name: s.name, description: s.description, status: s.status }))
        );
      }

      case 'get_document_store': {
        const { storeId } = schemas.get_document_store.parse(args);
        const store = await flowiseClient.getDocumentStore(storeId);
        return jsonResult(store);
      }

      case 'create_document_store': {
        const params = schemas.create_document_store.parse(args);
        const store = await flowiseClient.createDocumentStore(params);
        return jsonResult({ success: true, storeId: store.id, name: store.name, status: store.status });
      }

      case 'query_document_store': {
        const params = schemas.query_document_store.parse(args);
        const results = await flowiseClient.queryDocumentStore(params.storeId, params.query, params.topK);
        return jsonResult(results);
      }

      case 'delete_document_store': {
        const { storeId } = schemas.delete_document_store.parse(args);
        await flowiseClient.deleteDocumentStore(storeId);
        return jsonResult({ success: true, message: `Document store ${storeId} deleted` });
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (error) {
    return jsonResult({ success: false, error: error instanceof Error ? error.message : String(error) }, true);
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Flowise MCP server running on stdio');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
