import { Dag } from './types';

export function validateDagGraph(dag: Dag) {
  const nodeIds = new Set(dag.nodes.map(n => n.id));
  for (const node of dag.nodes) {
    for (const nxt of node.next) {
      if (!nodeIds.has(nxt)) throw new Error(`Node ${nxt} referenced by ${node.id} does not exist`);
    }
  }
  // detect cycles using DFS
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const adj = new Map<string, string[]>();
  dag.nodes.forEach(n => adj.set(n.id, n.next));

  function dfs(n: string) {
    if (visiting.has(n)) throw new Error(`Cycle detected at ${n}`);
    if (visited.has(n)) return;
    visiting.add(n);
    (adj.get(n) || []).forEach(dfs);
    visiting.delete(n);
    visited.add(n);
  }

  dag.nodes.forEach(n => dfs(n.id));
}
