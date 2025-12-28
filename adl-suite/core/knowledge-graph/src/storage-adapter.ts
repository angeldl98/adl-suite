// Interfaces para backends de grafo (SQL / Neo4j-like)
export interface SqlGraphAdapter {
  queryNodes(query: string): Promise<unknown[]>;
  queryEdges(query: string): Promise<unknown[]>;
}

export interface NeoGraphAdapter {
  runCypher(cypher: string, params?: Record<string, unknown>): Promise<unknown>;
}
