// Flowise API Types

export interface IReactFlowNode {
  id: string;
  position: {
    x: number;
    y: number;
  };
  type: string;
  data: INodeData;
  width?: number;
  height?: number;
  selected?: boolean;
  dragging?: boolean;
  parentNode?: string;
}

export interface IReactFlowEdge {
  source: string;
  sourceHandle: string;
  target: string;
  targetHandle: string;
  type: string;
  id: string;
  data?: {
    label: string;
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

export interface INodeData {
  id: string;
  label: string;
  name: string;
  type: string;
  version?: number;
  inputs: Record<string, any>;
  inputAnchors?: any[];
  inputParams?: any[];
  outputAnchors?: any[];
  outputs?: Record<string, any>;
  category?: string;
  description?: string;
  baseClasses?: string[];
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

export interface IDocumentStoreLoader {
  id: string;
  loaderId: string;
  loaderName: string;
  loaderConfig: Record<string, any>;
  splitterId?: string;
  splitterName?: string;
  splitterConfig?: Record<string, any>;
  totalChunks?: number;
  totalChars?: number;
  status?: string;
  storeId?: string;
  files?: any[];
  source?: string;
  credential?: string;
}

// Agent node configuration
export interface IAgentConfig {
  agentModel: string;
  agentModelConfig?: Record<string, any>;
  agentMessages?: Array<{
    role: 'system' | 'assistant' | 'developer' | 'user';
    content: string;
  }>;
  agentTools?: Array<{
    agentSelectedTool: string;
    agentSelectedToolConfig?: Record<string, any>;
    agentSelectedToolRequiresHumanInput?: boolean;
  }>;
  agentKnowledgeDocumentStores?: Array<{
    documentStore: string;
    docStoreDescription: string;
    returnSourceDocuments?: boolean;
  }>;
  agentEnableMemory?: boolean;
  agentMemoryType?: 'allMessages' | 'windowSize' | 'conversationSummary' | 'conversationSummaryBuffer';
  agentUserMessage?: string;
  agentReturnResponseAs?: 'userMessage' | 'assistantMessage';
}

// Start node configuration
export interface IStartNodeConfig {
  startInput?: Array<{
    startLabel: string;
    startName: string;
    startType: 'string' | 'number' | 'boolean' | 'options' | 'json' | 'file';
  }>;
}
