// Ports the node/edge construction logic Flowise's own canvas UI uses
// (packages/ui/src/utils/genericHelper.js: initNode, createAgentFlowOutputs,
// showHideInputs / _showHideOperation) so nodes built here are structurally
// identical to ones built by hand in the Flowise UI — same input/output
// anchor id formats, same display-flag computation, same edge shape.
import get from 'lodash/get.js';
import isEqual from 'lodash/isEqual.js';
import {
  INodeDefinition,
  INodeParams,
  IReactFlowEdge,
  IReactFlowNode,
  IReactFlowNodeData,
} from './types.js';

// Every AgentFlow v2 input type Flowise treats as an inline param (rendered
// in the node's config panel) rather than a graph connection anchor.
const WHITELIST_TYPES = [
  'asyncOptions',
  'asyncMultiOptions',
  'options',
  'multiOptions',
  'array',
  'datagrid',
  'string',
  'number',
  'boolean',
  'password',
  'json',
  'code',
  'date',
  'file',
  'folder',
  'tabs',
  'conditionFunction',
];

export function generateNodeId(nodeDefName: string): string {
  return `${nodeDefName}_${Math.random().toString(36).slice(2, 8)}`;
}

function initializeDefaultNodeData(params: INodeParams[]): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const param of params) {
    values[param.name] = param.default ?? '';
  }
  return values;
}

function createAgentFlowOutputs(
  nodeDef: INodeDefinition,
  nodeId: string
): Array<{ id: string; label: string; name: string }> {
  if (nodeDef.hideOutput) return [];

  if (nodeDef.outputs?.length) {
    return nodeDef.outputs.map((_, index) => ({
      id: `${nodeId}-output-${index}`,
      label: nodeDef.label,
      name: nodeDef.name,
    }));
  }

  return [
    {
      id: `${nodeId}-output-${nodeDef.name}`,
      label: nodeDef.label,
      name: nodeDef.name,
    },
  ];
}

function applyShowHideOperation(
  inputs: Record<string, unknown>,
  param: INodeParams,
  displayType: 'show' | 'hide'
): void {
  const displayOptions = param[displayType];
  if (!displayOptions) return;

  for (const [path, comparisonValue] of Object.entries(displayOptions)) {
    const groundValue = get(inputs, path, '');

    let matches: boolean;
    if (Array.isArray(comparisonValue)) {
      matches = comparisonValue.includes(groundValue as never);
    } else if (typeof comparisonValue === 'string' && typeof groundValue === 'string') {
      matches = comparisonValue === groundValue || new RegExp(comparisonValue).test(groundValue);
    } else if (typeof comparisonValue === 'object' && comparisonValue !== null) {
      matches = isEqual(comparisonValue, groundValue);
    } else {
      matches = comparisonValue === groundValue;
    }

    if (displayType === 'show' && !matches) param.display = false;
    if (displayType === 'hide' && matches) param.display = false;
  }
}

function computeDisplayFlags(params: INodeParams[], inputs: Record<string, unknown>): INodeParams[] {
  for (const param of params) {
    param.display = true;
    if (param.show) applyShowHideOperation(inputs, param, 'show');
    if (param.hide) applyShowHideOperation(inputs, param, 'hide');
  }
  return params;
}

/**
 * Builds a fully-formed AgentFlow v2 node from a raw component definition
 * (as returned by GET /api/v1/nodes/:name) plus caller-supplied input
 * overrides, matching what the Flowise canvas produces when a node is
 * dragged onto it and configured.
 */
export function buildNode(
  nodeDef: INodeDefinition,
  position: { x: number; y: number },
  inputOverrides: Record<string, unknown> = {}
): IReactFlowNode {
  const nodeId = generateNodeId(nodeDef.name);

  const inputParams: INodeParams[] = [];
  const inputAnchors: INodeParams[] = [];
  for (const rawInput of nodeDef.inputs ?? []) {
    const input: INodeParams = { ...rawInput, id: `${nodeId}-input-${rawInput.name}-${rawInput.type}` };
    if (WHITELIST_TYPES.includes(rawInput.type)) {
      inputParams.push(input);
    } else {
      inputAnchors.push(input);
    }
  }

  if (nodeDef.credential) {
    inputParams.unshift({
      ...nodeDef.credential,
      id: `${nodeId}-input-${nodeDef.credential.name}-${nodeDef.credential.type}`,
    });
  }

  const defaultInputs = initializeDefaultNodeData(nodeDef.inputs ?? []);
  const inputs = { ...defaultInputs, ...inputOverrides };

  computeDisplayFlags(inputParams, inputs);
  computeDisplayFlags(inputAnchors, inputs);

  const outputAnchors = createAgentFlowOutputs(nodeDef, nodeId);
  const outputs = nodeDef.outputs?.length
    ? initializeDefaultNodeData(outputAnchors as unknown as INodeParams[])
    : {};

  const data: IReactFlowNodeData = {
    id: nodeId,
    label: nodeDef.label,
    name: nodeDef.name,
    version: nodeDef.version,
    type: nodeDef.type,
    category: nodeDef.category,
    color: nodeDef.color,
    description: nodeDef.description,
    baseClasses: nodeDef.baseClasses,
    hideInput: nodeDef.hideInput,
    hideOutput: nodeDef.hideOutput,
    inputParams,
    inputAnchors,
    inputs,
    outputAnchors,
    outputs,
    credential: nodeDef.credential ? '' : undefined,
  };

  return {
    id: nodeId,
    position,
    type: 'agentFlow',
    data,
    width: 300,
  };
}

/** Re-applies show/hide display flags after a node's inputs are edited in place. */
export function recomputeDisplayFlags(node: IReactFlowNode): void {
  computeDisplayFlags(node.data.inputParams, node.data.inputs);
  computeDisplayFlags(node.data.inputAnchors, node.data.inputs);
}

/**
 * Picks the anchor a new edge should originate from. Most AgentFlow v2 nodes
 * expose exactly one output anchor. Branching nodes (Condition,
 * ConditionAgent) expose one per branch, indexed in the same order as the
 * node definition's `outputs` array (see get_node_type) — note that Flowise
 * itself gives every branch anchor the same label/name, so index is the
 * only way to tell branches apart; there is no name to match on.
 */
export function resolveOutputAnchor(
  node: IReactFlowNode,
  opts: { outputIndex?: number } = {}
): { id: string; label: string; name: string } {
  const anchors = node.data.outputAnchors;
  if (!anchors.length) {
    throw new Error(`Node ${node.id} (${node.data.name}) has no output anchors to connect from`);
  }
  if (opts.outputIndex !== undefined) {
    const anchor = anchors[opts.outputIndex];
    if (!anchor) throw new Error(`Node ${node.id} has no output at index ${opts.outputIndex}`);
    return anchor;
  }
  return anchors[0];
}

/**
 * Builds an edge matching Flowise's real AgentFlow v2 shape: `targetHandle`
 * is the bare target node id (not `${id}-input-...`), `type` is
 * `'agentFlow'` (not `'buttonedge'`), and `id` is the concatenation of
 * source/sourceHandle/target/targetHandle exactly as the canvas produces it.
 */
export function buildEdge(
  sourceNode: IReactFlowNode,
  targetNode: IReactFlowNode,
  opts: { outputIndex?: number } = {}
): IReactFlowEdge {
  const sourceAnchor = resolveOutputAnchor(sourceNode, opts);
  const sourceHandle = sourceAnchor.id;
  const targetHandle = targetNode.id;

  return {
    id: `${sourceNode.id}-${sourceHandle}-${targetNode.id}-${targetHandle}`,
    source: sourceNode.id,
    sourceHandle,
    target: targetNode.id,
    targetHandle,
    type: 'agentFlow',
    data: {
      sourceColor: sourceNode.data.color,
      targetColor: targetNode.data.color,
      isHumanInput: false,
    },
  };
}
