export interface DependencyEdge {
  sourceTaskId: string;
  targetTaskId: string;
}

/**
 * Checks whether adding edge (sourceTaskId -> targetTaskId) creates a directed cycle.
 * Returns the cycle path of task IDs if cyclic, or null if acyclic.
 */
export function findDependencyCycle(
  existingEdges: DependencyEdge[],
  candidate: DependencyEdge,
): string[] | null {
  if (candidate.sourceTaskId === candidate.targetTaskId) {
    return [candidate.sourceTaskId, candidate.targetTaskId];
  }

  // Build adjacency list: source -> targets
  const adj = new Map<string, string[]>();
  for (const e of existingEdges) {
    const list = adj.get(e.sourceTaskId) ?? [];
    list.push(e.targetTaskId);
    adj.set(e.sourceTaskId, list);
  }

  // Cycle exists iff candidate.sourceTaskId is reachable from candidate.targetTaskId
  const path: string[] = [candidate.targetTaskId];
  const visited = new Set<string>();

  function dfs(node: string): string[] | null {
    if (node === candidate.sourceTaskId) {
      return [candidate.sourceTaskId, ...path];
    }
    if (visited.has(node)) return null;
    visited.add(node);

    const neighbors = adj.get(node) ?? [];
    for (const next of neighbors) {
      path.push(next);
      const found = dfs(next);
      if (found) return found;
      path.pop();
    }
    return null;
  }

  return dfs(candidate.targetTaskId);
}
