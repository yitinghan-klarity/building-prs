import {
  IChatFlow,
  IDocumentStore,
  IReactFlowObject,
  IReactFlowNode,
  IReactFlowEdge,
  IAgentConfig,
  IStartNodeConfig,
} from './types.js';

export class FlowiseClient {
  private baseUrl: string;
  private apiKey?: string;

  constructor(baseUrl: string, apiKey?: string) {
    this.baseUrl = baseUrl.replace(/\/$/, ''); // Remove trailing slash
    this.apiKey = apiKey;
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      const errorText = await response.text();
      throw new Error(`API request failed: ${response.status} - ${errorText}`);
    }

    return response.json();
  }

  // ============ Chatflow/Agentflow APIs ============

  async listChatflows(type?: 'CHATFLOW' | 'AGENTFLOW' | 'MULTIAGENT'): Promise<IChatFlow[]> {
    const query = type ? `?type=${type}` : '';
    return this.request<IChatFlow[]>(`/api/v1/chatflows${query}`);
  }

  async getChatflow(id: string): Promise<IChatFlow> {
    return this.request<IChatFlow>(`/api/v1/chatflows/${id}`);
  }

  async createChatflow(chatflow: Partial<IChatFlow>): Promise<IChatFlow> {
    return this.request<IChatFlow>('/api/v1/chatflows', {
      method: 'POST',
      body: JSON.stringify(chatflow),
    });
  }

  async updateChatflow(id: string, chatflow: Partial<IChatFlow>): Promise<IChatFlow> {
    return this.request<IChatFlow>(`/api/v1/chatflows/${id}`, {
      method: 'PUT',
      body: JSON.stringify(chatflow),
    });
  }

  async deleteChatflow(id: string): Promise<void> {
    await this.request(`/api/v1/chatflows/${id}`, {
      method: 'DELETE',
    });
  }

  // ============ Document Store APIs ============

  async listDocumentStores(): Promise<IDocumentStore[]> {
    return this.request<IDocumentStore[]>('/api/v1/document-store/store');
  }

  async getDocumentStore(id: string): Promise<IDocumentStore> {
    return this.request<IDocumentStore>(`/api/v1/document-store/store/${id}`);
  }

  async createDocumentStore(store: Partial<IDocumentStore>): Promise<IDocumentStore> {
    return this.request<IDocumentStore>('/api/v1/document-store/store', {
      method: 'POST',
      body: JSON.stringify(store),
    });
  }

  async updateDocumentStore(id: string, store: Partial<IDocumentStore>): Promise<IDocumentStore> {
    return this.request<IDocumentStore>(`/api/v1/document-store/store/${id}`, {
      method: 'PUT',
      body: JSON.stringify(store),
    });
  }

  async deleteDocumentStore(id: string): Promise<void> {
    await this.request(`/api/v1/document-store/store/${id}`, {
      method: 'DELETE',
    });
  }

  async queryDocumentStore(storeId: string, query: string, topK: number = 4): Promise<any> {
    return this.request('/api/v1/document-store/vectorstore/query', {
      method: 'POST',
      body: JSON.stringify({ storeId, query, topK }),
    });
  }

  // ============ Node/Component APIs ============

  async getNodes(): Promise<any[]> {
    return this.request<any[]>('/api/v1/nodes');
  }

  // ============ Helper methods for building agent flows ============

  generateNodeId(): string {
    return `node_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  generateEdgeId(): string {
    return `edge_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  createStartNode(position: { x: number; y: number }, config?: IStartNodeConfig): IReactFlowNode {
    const nodeId = this.generateNodeId();
    return {
      id: nodeId,
      position,
      type: 'agentFlow',
      data: {
        id: nodeId,
        label: 'Start',
        name: 'startAgentflow',
        type: 'Start',
        version: 1.0,
        inputs: {
          startInput: config?.startInput || [],
        },
        category: 'Agent Flows',
        description: 'Starting point of the agentflow',
        baseClasses: ['Start'],
      },
      width: 100,
      height: 50,
    };
  }

  createAgentNode(
    position: { x: number; y: number },
    config: IAgentConfig
  ): IReactFlowNode {
    const nodeId = this.generateNodeId();
    return {
      id: nodeId,
      position,
      type: 'agentFlow',
      data: {
        id: nodeId,
        label: 'Agent',
        name: 'agentAgentflow',
        type: 'Agent',
        version: 3.2,
        inputs: {
          agentModel: config.agentModel,
          agentModelConfig: config.agentModelConfig || {},
          agentMessages: config.agentMessages || [],
          agentTools: config.agentTools || [],
          agentKnowledgeDocumentStores: config.agentKnowledgeDocumentStores || [],
          agentEnableMemory: config.agentEnableMemory ?? true,
          agentMemoryType: config.agentMemoryType || 'allMessages',
          agentUserMessage: config.agentUserMessage || '',
          agentReturnResponseAs: config.agentReturnResponseAs || 'userMessage',
        },
        category: 'Agent Flows',
        description: 'Dynamically choose and utilize tools during runtime, enabling multi-step reasoning',
        baseClasses: ['Agent'],
      },
      width: 300,
      height: 600,
    };
  }

  createEdge(
    sourceNodeId: string,
    targetNodeId: string,
    sourceHandle: string = 'start',
    targetHandle: string = 'input'
  ): IReactFlowEdge {
    return {
      id: this.generateEdgeId(),
      source: sourceNodeId,
      sourceHandle: `${sourceNodeId}-output-${sourceHandle}`,
      target: targetNodeId,
      targetHandle: `${targetNodeId}-input-${targetHandle}`,
      type: 'buttonedge',
      data: {
        label: '',
      },
    };
  }

  createEmptyAgentFlow(): IReactFlowObject {
    return {
      nodes: [],
      edges: [],
      viewport: {
        x: 0,
        y: 0,
        zoom: 1,
      },
    };
  }

  parseFlowData(flowData: string): IReactFlowObject {
    try {
      return JSON.parse(flowData);
    } catch {
      return this.createEmptyAgentFlow();
    }
  }

  serializeFlowData(flow: IReactFlowObject): string {
    return JSON.stringify(flow);
  }
}
