// Flowise API types.
//
// These mirror the real shapes used by Flowise's AgentFlow v2 engine
// (packages/components/src/Interface.ts and packages/ui/src/utils/genericHelper.js),
// not a guessed/simplified subset.

export interface INodeOptionsValue {
  label: string;
  name: string;
  description?: string;
}

export interface INodeParams {
  label: string;
  name: string;
  type: string;
  default?: unknown;
  description?: string;
  options?: INodeOptionsValue[];
  optional?: boolean;
  list?: boolean;
  array?: INodeParams[];
  show?: Record<string, unknown>;
  hide?: Record<string, unknown>;
  loadMethod?: string;
  loadConfig?: boolean;
  // Populated once a node is instantiated onto the canvas.
  id?: string;
  display?: boolean;
  [key: string]: unknown;
}

export interface INodeOutputsValue {
  label: string;
  name: string;
  baseClasses?: string[];
  description?: string;
  isAnchor?: boolean;
  hidden?: boolean;
}

/** Raw component definition as returned by GET /api/v1/nodes/:name */
export interface INodeDefinition {
  label: string;
  name: string;
  version: number;
  type: string;
  category: string;
  icon?: string;
  color?: string;
  description?: string;
  baseClasses: string[];
  hideInput?: boolean;
  hideOutput?: boolean;
  inputs?: INodeParams[];
  outputs?: INodeOutputsValue[];
  credential?: INodeParams;
}

export interface IReactFlowNodeData {
  id: string;
  label: string;
  name: string;
  version: number;
  type: string;
  category: string;
  color?: string;
  description?: string;
  baseClasses: string[];
  hideInput?: boolean;
  hideOutput?: boolean;
  inputParams: INodeParams[];
  inputAnchors: INodeParams[];
  inputs: Record<string, unknown>;
  outputAnchors: Array<{ id: string; label: string; name: string }>;
  outputs: Record<string, unknown>;
  credential?: string;
}

export interface IReactFlowNode {
  id: string;
  position: { x: number; y: number };
  type: 'agentFlow';
  data: IReactFlowNodeData;
  width?: number;
  height?: number;
}

export interface IReactFlowEdge {
  id: string;
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  type: 'agentFlow';
  data?: {
    sourceColor?: string;
    targetColor?: string;
    isHumanInput?: boolean;
  };
}

export interface IReactFlowObject {
  nodes: IReactFlowNode[];
  edges: IReactFlowEdge[];
  viewport: {
    x: number;
    y: number;
    zoom: number;
  };
}

export interface IChatFlow {
  id: string;
  name: string;
  flowData: string;
  type?: 'CHATFLOW' | 'AGENTFLOW' | 'MULTIAGENT' | 'ASSISTANT';
  deployed?: boolean;
  isPublic?: boolean;
  createdDate?: Date;
  updatedDate?: Date;
}

export interface IDocumentStore {
  id: string;
  name: string;
  description?: string;
  loaders?: string;
  status: string;
  vectorStoreConfig?: string | null;
  embeddingConfig?: string | null;
  recordManagerConfig?: string | null;
  createdDate?: Date;
  updatedDate?: Date;
}

// ============ Validation (GET /api/v1/validation/:id) ============

export interface IValidationIssue {
  type: string;
  message: string;
}

export interface IValidationResult {
  id: string;
  label: string;
  name: string;
  issues: string[];
}

// ============ Prediction (POST /api/v1/prediction/:id) ============

export interface IPredictionRequest {
  question: string;
  overrideConfig?: Record<string, unknown>;
  chatId?: string;
  history?: Array<{ role: string; content: string }>;
}

export interface IPredictionResponse {
  text?: string;
  question?: string;
  chatId?: string;
  chatMessageId?: string;
  agentReasoning?: unknown[];
  [key: string]: unknown;
}

// ============ Executions (GET /api/v1/executions[/:id]) ============
// Every run_agent_flow call is persisted as an Execution, keyed by
// sessionId (== the chatId passed to /prediction). This is how a caller
// finds the sessionId to continue a conversation, and how it inspects the
// full step-by-step trace of a past run for debugging.

export type ExecutionState = 'INPROGRESS' | 'FINISHED' | 'ERROR' | 'TERMINATED' | 'TIMEOUT' | 'STOPPED';

export interface IExecution {
  id: string;
  executionData: string;
  state: ExecutionState;
  agentflowId: string;
  sessionId: string;
  action?: string;
  createdDate: Date;
  updatedDate: Date;
  stoppedDate?: Date;
}

export interface IExecutionListFilters {
  agentflowId?: string;
  sessionId?: string;
  state?: ExecutionState;
  page?: number;
  limit?: number;
}

export interface IExecutionListResult {
  data: IExecution[];
  total: number;
}
