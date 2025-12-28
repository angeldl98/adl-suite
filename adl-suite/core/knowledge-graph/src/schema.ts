export interface GraphNode {
  id: string;
  type: string;
  properties?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  from: string;
  to: string;
  label: string;
  properties?: Record<string, unknown>;
}

export interface GraphSchema {
  nodeTypes: string[];
  edgeTypes: string[];
}
