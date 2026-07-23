import {
  IChatFlow,
  IDocumentStore,
  IExecution,
  IExecutionListFilters,
  IExecutionListResult,
  INodeDefinition,
  IPredictionRequest,
  IPredictionResponse,
  IReactFlowObject,
  IValidationResult,
} from './types.js';

export class FlowiseClient {
  private baseUrl: string;
  private apiKey?: string;
  private nodeDefinitionCache = new Map<string, INodeDefinition>();
  private nodeListCache: INodeDefinition[] | null = null;

  constructor(baseUrl: string, apiKey?: string) {
    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.apiKey = apiKey;
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (this.apiKey) {
      headers['Authorization'] = `Bearer ${this.apiKey}`;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, { ...options, headers });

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
    await this.request(`/api/v1/chatflows/${id}`, { method: 'DELETE' });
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

  async deleteDocumentStore(id: string): Promise<void> {
    await this.request(`/api/v1/document-store/store/${id}`, { method: 'DELETE' });
  }

  async queryDocumentStore(storeId: string, query: string, topK = 4): Promise<unknown> {
    return this.request('/api/v1/document-store/vectorstore/query', {
      method: 'POST',
      body: JSON.stringify({ storeId, query, topK }),
    });
  }

  // ============ Node definition APIs ============
  // These are the real node schemas Flowise's own canvas reads from
  // (packages/server GET /api/v1/nodes[/:name]) — not a hardcoded guess.

  async listNodeDefinitions(category?: string): Promise<INodeDefinition[]> {
    if (!this.nodeListCache) {
      this.nodeListCache = await this.request<INodeDefinition[]>('/api/v1/nodes');
      for (const def of this.nodeListCache) {
        this.nodeDefinitionCache.set(def.name, def);
      }
    }
    return category ? this.nodeListCache.filter((d) => d.category === category) : this.nodeListCache;
  }

  async getNodeDefinition(name: string): Promise<INodeDefinition> {
    const cached = this.nodeDefinitionCache.get(name);
    if (cached) return cached;
    const def = await this.request<INodeDefinition>(`/api/v1/nodes/${name}`);
    this.nodeDefinitionCache.set(name, def);
    return def;
  }

  // ============ Flow data helpers ============

  createEmptyAgentFlow(): IReactFlowObject {
    return { nodes: [], edges: [], viewport: { x: 0, y: 0, zoom: 1 } };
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

  // ============ Validation & execution ============
  // Real "does this flow actually work" checks — the thing the original
  // implementation had no way to do at all.

  /** Wraps GET /api/v1/validation/:id: required-field, credential and connectivity checks on a saved chatflow. */
  async validateChatflow(id: string): Promise<IValidationResult[]> {
    return this.request<IValidationResult[]>(`/api/v1/validation/${id}`);
  }

  /** Wraps POST /api/v1/prediction/:id: actually runs the chatflow end-to-end. */
  async runPrediction(id: string, req: IPredictionRequest): Promise<IPredictionResponse> {
    return this.request<IPredictionResponse>(`/api/v1/prediction/${id}`, {
      method: 'POST',
      body: JSON.stringify(req),
    });
  }

  /**
   * Wraps GET /api/v1/executions: every run_agent_flow call is persisted
   * here, keyed by sessionId (the same id as the chatId sent to
   * /prediction) — this is how to find the sessionId to continue a
   * conversation, or to list past runs of a flow for debugging.
   */
  async listExecutions(filters: IExecutionListFilters = {}): Promise<IExecutionListResult> {
    const query = new URLSearchParams();
    if (filters.agentflowId) query.set('agentflowId', filters.agentflowId);
    if (filters.sessionId) query.set('sessionId', filters.sessionId);
    if (filters.state) query.set('state', filters.state);
    if (filters.page) query.set('page', String(filters.page));
    if (filters.limit) query.set('limit', String(filters.limit));
    const qs = query.toString();
    return this.request<IExecutionListResult>(`/api/v1/executions${qs ? `?${qs}` : ''}`);
  }

  /** Wraps GET /api/v1/executions/:id: full step-by-step trace of one run (each node's input/output). */
  async getExecution(id: string): Promise<IExecution> {
    return this.request<IExecution>(`/api/v1/executions/${id}`);
  }
}
